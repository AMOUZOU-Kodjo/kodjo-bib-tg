import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { PDFDocument, PDFName, PDFHexString, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const OUT = process.env.OUT_DIR
  ? path.resolve(process.env.OUT_DIR)
  : path.resolve(DIR, "../..");
const CHROME = process.env.CHROME_PATH || chromium.executablePath();

const a4 = { width: 595.28, height: 841.89 };
const color = {
  green: rgb(0.051, 0.231, 0.212),
  gray: rgb(0.482, 0.533, 0.506),
  gold: rgb(0.776, 0.631, 0.357),
  light: rgb(0.855, 0.886, 0.867)
};

function inlineFonts(html) {
  return html.replace(/url\('fonts\/([^']+)'\)/g, (match, file) => {
    const fontPath = path.join(DIR, "fonts", file);
    if (!fs.existsSync(fontPath)) return match;
    const b64 = fs.readFileSync(fontPath).toString("base64");
    const mime = file.endsWith(".ttf") ? "font/ttf" : "font/woff2";
    return `url(data:${mime};base64,${b64})`;
  });
}

async function render(browser, htmlPath, pdfPath, options = {}) {
  const page = await browser.newPage();
  const html = inlineFonts(fs.readFileSync(htmlPath, "utf8"));
  await page.setContent(html, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.emulateMedia({ media: "print" });
  await page.pdf({
    path: pdfPath,
    format: "A4",
    printBackground: true,
    ...options
  });
  await page.close();
}

async function pageTexts(pdfPath) {
  const data = new Uint8Array(fs.readFileSync(pdfPath));
  const task = getDocument({ data, disableFontFace: true, useSystemFonts: true });
  const pdf = await task.promise;
  const texts = [];
  for (let i = 1; i <= pdf.numPages; i += 1) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    texts.push(content.items.map((item) => item.str).join(" ").replace(/\s+/g, " ").trim());
  }
  await task.destroy();
  return texts;
}

function findPartPages(texts) {
  const pages = {};
  for (let part = 1; part <= 10; part += 1) {
    const needle = `PARTIE${String(part).padStart(2, "0")}`;
    const index = texts.findIndex((text) => text.replace(/\s+/g, "").toUpperCase().includes(needle));
    if (index === -1) throw new Error(`Partie ${part} introuvable`);
    pages[part] = index + 1; // index 0 => body page 1
  }
  return pages;
}

function drawTracked(page, text, { x, y, size, font, color: c, tracking = 0 }) {
  let cursor = x;
  for (const ch of text) {
    page.drawText(ch, { x: cursor, y, size, font, color: c });
    cursor += font.widthOfTextAtSize(ch, size) + tracking;
  }
}

function trackedWidth(text, font, size, tracking = 0) {
  let width = 0;
  for (const ch of text) width += font.widthOfTextAtSize(ch, size) + tracking;
  return Math.max(0, width - tracking);
}

const pad2 = (n) => String(n).padStart(2, "0");

async function main() {
  fs.mkdirSync(OUT, { recursive: true });

  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--no-sandbox", "--font-render-hinting=none", "--disable-lcd-text"]
  });

  const coverPdf = path.join(DIR, "cover.pdf");
  await render(browser, path.join(DIR, "cover.html"), coverPdf, {
    margin: { top: 0, bottom: 0, left: 0, right: 0 }
  });

  const bodyDraft = path.join(DIR, "body-draft.pdf");
  const margins = { top: "24mm", bottom: "22mm", left: "20mm", right: "20mm" };
  await render(browser, path.join(DIR, "body.html"), bodyDraft, { margin: margins });

  const draftTexts = await pageTexts(bodyDraft);
  const partPages = findPartPages(draftTexts);
  console.log("Parties (pages corps):", partPages);

  let bodyHtml = fs.readFileSync(path.join(DIR, "body.html"), "utf8");
  for (let part = 1; part <= 10; part += 1) {
    const absolute = partPages[part] + 1; // + cover
    bodyHtml = bodyHtml.replaceAll(`@@P${pad2(part)}@@`, pad2(absolute));
  }
  const finalHtmlPath = path.join(DIR, "body-final.html");
  fs.writeFileSync(finalHtmlPath, bodyHtml);

  const bodyPdf = path.join(DIR, "body.pdf");
  await render(browser, finalHtmlPath, bodyPdf, { margin: margins });
  await browser.close();

  const finalTexts = await pageTexts(bodyPdf);
  const check = findPartPages(finalTexts);
  for (let part = 1; part <= 10; part += 1) {
    if (check[part] !== partPages[part]) {
      throw new Error(`Pagination instable pour la partie ${part}: ${partPages[part]} -> ${check[part]}`);
    }
  }
  const contactPage = finalTexts.findIndex((text) => text.replace(/\s+/g, "").toUpperCase().includes("CONTACTETMENTIONS")) + 1;
  if (!contactPage) throw new Error("Page de contact introuvable");

  const outDoc = await PDFDocument.create();
  outDoc.registerFontkit(fontkit);
  outDoc.setTitle("ARCHIVIA — Paiements, crédits et revenus vendeurs");
  outDoc.setAuthor("ARCHIVIA");
  outDoc.setSubject("Guide des paiements, des crédits, des ventes et des retraits sur la plateforme Archivia");
  outDoc.setKeywords(["ARCHIVIA", "crédits", "paiements", "Mobile Money", "SasPay", "vendeurs", "retraits", "FCFA"]);
  outDoc.setCreator("ARCHIVIA");
  outDoc.setProducer("ARCHIVIA");
  outDoc.catalog.set(PDFName.of("Lang"), PDFHexString.fromText("fr-FR"));

  const coverDoc = await PDFDocument.load(fs.readFileSync(coverPdf));
  const bodyDoc = await PDFDocument.load(fs.readFileSync(bodyPdf));
  const coverPages = await outDoc.copyPages(coverDoc, coverDoc.getPageIndices());
  coverPages.forEach((page) => outDoc.addPage(page));
  const bodyPages = await outDoc.copyPages(bodyDoc, bodyDoc.getPageIndices());
  bodyPages.forEach((page) => outDoc.addPage(page));

  const fontRegular = await outDoc.embedFont(fs.readFileSync(path.join(DIR, "fonts/Inter-400.ttf")), { subset: true });
  const fontSemi = await outDoc.embedFont(fs.readFileSync(path.join(DIR, "fonts/Inter-600.ttf")), { subset: true });

  const total = outDoc.getPageCount();
  const left = 56.69;
  const right = a4.width - 56.69;
  const headerRuleY = 782;
  const footerRuleY = 50;

  for (let i = 1; i < total; i += 1) {
    const page = outDoc.getPage(i);
    const pageNumber = i + 1;

    page.drawLine({ start: { x: left, y: headerRuleY }, end: { x: right, y: headerRuleY }, thickness: 0.4, color: color.light });
    page.drawText("Paiements, crédits et revenus vendeurs", {
      x: left,
      y: headerRuleY + 8,
      size: 6.3,
      font: fontRegular,
      color: color.gray
    });
    const headerRight = "Édition décembre 2026";
    page.drawText(headerRight, {
      x: right - fontRegular.widthOfTextAtSize(headerRight, 6.3),
      y: headerRuleY + 8,
      size: 6.3,
      font: fontRegular,
      color: color.gray
    });

    page.drawLine({ start: { x: left, y: footerRuleY }, end: { x: right, y: footerRuleY }, thickness: 0.4, color: color.light });
    drawTracked(page, "ARCHIVIA", {
      x: left,
      y: footerRuleY - 14,
      size: 6.1,
      font: fontSemi,
      color: color.gold,
      tracking: 1.5
    });
    const brandWidth = trackedWidth("ARCHIVIA", fontSemi, 6.1, 1.5);
    page.drawText("· GUIDE FINANCIER", {
      x: left + brandWidth + 6,
      y: footerRuleY - 14,
      size: 5.9,
      font: fontRegular,
      color: color.gray
    });

    const pageLabel = `${pad2(pageNumber)} / ${pad2(total)}`;
    page.drawText(pageLabel, {
      x: right - fontSemi.widthOfTextAtSize(pageLabel, 6.8),
      y: footerRuleY - 14,
      size: 6.8,
      font: fontSemi,
      color: color.green
    });
  }

  // Signets (sommaires) vers les débuts de parties.
  const outlineEntries = [
    { title: "Sommaire", page: 2 },
    ...Object.entries(partPages).map(([part, bodyPage]) => ({
      title: `${part} · ${[
        "Le modèle économique d’Archivia",
        "Comptes et vérification",
        "Crédits : le fonctionnement complet",
        "Acheter des crédits",
        "Acheter un document",
        "Vendre et être payé",
        "Options et services",
        "Sécurité, litiges et remboursements",
        "Récapitulatif des montants",
        "Questions fréquentes"
      ][Number(part) - 1]}`,
      page: bodyPage + 1
    })),
    { title: "Contact et mentions", page: contactPage + 1 }
  ];

  const ctx = outDoc.context;
  const outlinesRef = ctx.nextRef();
  const itemRefs = outlineEntries.map(() => ctx.nextRef());
  outlineEntries.forEach((entry, index) => {
    const dict = {
      Title: PDFHexString.fromText(entry.title),
      Parent: outlinesRef,
      Dest: [outDoc.getPage(entry.page - 1).ref, PDFName.of("Fit")]
    };
    if (index > 0) dict.Prev = itemRefs[index - 1];
    if (index < itemRefs.length - 1) dict.Next = itemRefs[index + 1];
    ctx.assign(itemRefs[index], ctx.obj(dict));
  });
  ctx.assign(
    outlinesRef,
    ctx.obj({
      Type: "Outlines",
      First: itemRefs[0],
      Last: itemRefs[itemRefs.length - 1],
      Count: itemRefs.length
    })
  );
  outDoc.catalog.set(PDFName.of("Outlines"), outlinesRef);

  const target = path.join(OUT, "archivia-paiements-credits.pdf");
  fs.writeFileSync(target, await outDoc.save({ useObjectStreams: true }));
  console.log(`PDF: ${target} (${total} pages, ${(fs.statSync(target).size / 1024).toFixed(0)} Ko)`);
  console.log("TOC:", {
    ...Object.fromEntries(Object.entries(partPages).map(([k, v]) => [k, v + 1])),
    contact: contactPage + 1
  });

  // Rendu de contrôle en images.
  const previewDir = path.join(DIR, "preview");
  fs.rmSync(previewDir, { recursive: true, force: true });
  fs.mkdirSync(previewDir, { recursive: true });
  const { createCanvas } = await import("@napi-rs/canvas");
  const previewTask = getDocument({ data: new Uint8Array(fs.readFileSync(target)), disableFontFace: true });
  const pdf = await previewTask.promise;
  for (let i = 1; i <= pdf.numPages; i += 1) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 1.4 });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const c = canvas.getContext("2d");
    await page.render({ canvasContext: c, viewport, background: "#ffffff" }).promise;
    fs.writeFileSync(path.join(previewDir, `page-${pad2(i)}.png`), canvas.toBuffer("image/png"));
  }
  await previewTask.destroy();
  console.log("Aperçus:", previewDir);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
