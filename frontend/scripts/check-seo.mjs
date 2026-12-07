/*
 * Contrôle des balises SEO générées dans `dist/`.
 *
 * Vérifie, pour chaque page pré-rendue, que le titre et la description
 * respectent les limites, que les titres sont uniques et que l'image
 * d'aperçu 1200 × 630 est bien déclarée.
 *
 * Usage : node scripts/check-seo.mjs (après `npm run build`)
 */

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const DIST = path.resolve(process.cwd(), "dist");
const MAX_TITLE = 59;
const MAX_DESCRIPTION = 154;

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? walk(full) : full;
    })
  );
  return files.flat();
}

function match(html, pattern) {
  const found = html.match(pattern);
  return found ? found[1].trim() : "";
}

function routeOf(file) {
  const relative = path.relative(DIST, file).split(path.sep).join("/");
  return relative === "index.html" ? "/" : `/${relative.replace(/\/index\.html$/, "")}`;
}

const files = (await walk(DIST)).filter((file) => file.endsWith(`${path.sep}index.html`));
const errors = [];
const titles = new Map();

for (const file of files) {
  const route = routeOf(file);
  const html = await readFile(file, "utf8");

  const title = match(html, /<title>([\s\S]*?)<\/title>/i);
  const description = match(html, /<meta\s+name="description"\s+content="([^"]*)"/i);
  const imageWidth = match(html, /<meta\s+property="og:image:width"\s+content="([^"]*)"/i);
  const imageHeight = match(html, /<meta\s+property="og:image:height"\s+content="([^"]*)"/i);
  const canonical = match(html, /<link\s+rel="canonical"\s+href="([^"]*)"/i);

  if (!title) errors.push(`${route}: titre manquant`);
  else if (title.length > MAX_TITLE) errors.push(`${route}: titre trop long (${title.length} > ${MAX_TITLE})`);

  if (!description) errors.push(`${route}: description manquante`);
  else if (description.length > MAX_DESCRIPTION) {
    errors.push(`${route}: description trop longue (${description.length} > ${MAX_DESCRIPTION})`);
  }

  if (imageWidth !== "1200" || imageHeight !== "630") {
    errors.push(`${route}: image Open Graph non conforme (${imageWidth || "?"} × ${imageHeight || "?"})`);
  }
  if (!canonical) errors.push(`${route}: lien canonique manquant`);

  if (title) {
    if (titles.has(title)) errors.push(`${route}: titre identique à ${titles.get(title)}`);
    else titles.set(title, route);
  }
}

if (!files.length) errors.push("aucune page pré-rendue trouvée dans dist/");

if (errors.length) {
  console.error("SEO: contrôle échoué");
  for (const error of errors) console.error(`  - ${error}`);
  process.exitCode = 1;
} else {
  console.log(`seo: ${files.length} pages contrôlées (titres, descriptions, image 1200 × 630, canonical)`);
}
