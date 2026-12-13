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
const SITE_ORIGIN = "https://biblio-archivia.me";

const PUBLIC_ROUTES = [
  "/",
  "/documents",
  "/actualites",
  "/a-propos",
  "/offres",
  "/contact",
  "/mentions-legales",
  "/confidentialite",
  "/cgu"
];

const PRIVATE_ROUTES = [
  "/admin",
  "/profile",
  "/upload",
  "/vendre",
  "/vendeur",
  "/verify-email",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/notifications",
  "/favorites",
  "/downloads",
  "/credits",
  "/mes-achats",
  "/share"
];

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

// --- robots.txt -----------------------------------------------------------
let robots = "";
try {
  robots = await readFile(path.join(DIST, "robots.txt"), "utf8");
} catch {
  errors.push("robots.txt: fichier manquant");
}

const disallowRules = [...robots.matchAll(/^Disallow:\s*(\S+)/gim)].map((found) => found[1]);
const isBlocked = (route) =>
  disallowRules.some((rule) => rule === "/" || (rule && route.startsWith(rule)));

if (robots) {
  const declaredSitemap = robots.match(/^Sitemap:\s*(\S+)/im);
  const expectedSitemap = `${SITE_ORIGIN}/sitemap.xml`;
  if (!declaredSitemap) {
    errors.push("robots.txt: adresse du sitemap manquante");
  } else if (declaredSitemap[1] !== expectedSitemap) {
    errors.push(`robots.txt: sitemap inattendu (${declaredSitemap[1]}), attendu ${expectedSitemap}`);
  }

  for (const route of PUBLIC_ROUTES) {
    if (isBlocked(route)) errors.push(`robots.txt: page publique bloquée ${route}`);
  }
  for (const route of PRIVATE_ROUTES) {
    if (!isBlocked(route)) errors.push(`robots.txt: page privée non bloquée ${route}`);
  }
}

// --- sitemap.xml ----------------------------------------------------------
let sitemap = "";
try {
  sitemap = await readFile(path.join(DIST, "sitemap.xml"), "utf8");
} catch {
  errors.push("sitemap.xml: fichier manquant");
}

if (sitemap) {
  if (!sitemap.trimStart().startsWith("<?xml") || !sitemap.includes("</urlset>")) {
    errors.push("sitemap.xml: contenu XML invalide");
  }

  const locations = new Set(
    [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((found) => found[1].replace(/&amp;/g, "&"))
  );

  for (const route of PUBLIC_ROUTES) {
    if (!locations.has(`${SITE_ORIGIN}${route}`)) errors.push(`sitemap.xml: page publique manquante ${route}`);
  }

  // La page /en-vente n'existe que si la vente est activée au build.
  if (files.some((file) => routeOf(file) === "/en-vente")) {
    if (!locations.has(`${SITE_ORIGIN}/en-vente`)) errors.push("sitemap.xml: page publique manquante /en-vente");
    if (isBlocked("/en-vente")) errors.push("robots.txt: page publique bloquée /en-vente");
  }

  for (const route of PRIVATE_ROUTES) {
    if (locations.has(`${SITE_ORIGIN}${route}`)) errors.push(`sitemap.xml: page privée présente ${route}`);
  }
}

if (errors.length) {
  console.error("SEO: contrôle échoué");
  for (const error of errors) console.error(`  - ${error}`);
  process.exitCode = 1;
} else {
  console.log(
    `seo: ${files.length} pages, sitemap (${PUBLIC_ROUTES.length} pages publiques) et robots.txt contrôlés`
  );
}
