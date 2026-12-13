/*
 * Pré-rendu des balises SEO / Open Graph / Twitter Card des routes statiques.
 *
 * Le site est une SPA : sans ce script, un crawler social qui n'exécute pas
 * JavaScript ne verrait que les balises de l'accueil dans index.html.
 * On génère donc, pour chaque route connue, un fichier
 * `dist/<route>/index.html` identique à l'application mais avec un <head>
 * personnalisé. Cloudflare Pages sert ce fichier avant le fallback SPA.
 *
 * Les pages dynamiques de documents et d'auteurs (/documents/:id,
 * /authors/:id) sont traitées à la requête par les Cloudflare Pages Functions
 * (`frontend/functions`), qui injectent les métadonnées du document ou de
 * l'auteur pour les crawlers. Les articles et liens de partage passent déjà par
 * les URLs serveur dédiées du backend (/share/...).
 */

import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const TITLE_SUFFIX = " — Archivia";
const MAX_TITLE_LENGTH = 59;
const MAX_DESCRIPTION_LENGTH = 154;
const SITE_ORIGIN = "https://biblio-archivia.me";
const OG_IMAGE = `${SITE_ORIGIN}/og-image-v2.png`;
const OG_IMAGE_WIDTH = "1200";
const OG_IMAGE_HEIGHT = "630";
const OG_IMAGE_ALT = "Aperçu de la bibliothèque Archivia";

const ROUTES = [
  { path: "/", title: "home.seoTitle", description: "home.seoDesc" },
  { path: "/documents", title: "documents.title", description: "documents.seoDesc", count: true },
  { path: "/actualites", title: "news.seoTitle", description: "news.seoDesc" },
  { path: "/a-propos", title: "about.seoTitle", description: "about.seoDesc" },
  { path: "/offres", title: "offers.seoTitle", description: "offers.seoDesc" },
  { path: "/contact", title: "contact.seoTitle", description: "contact.seoDesc" },
  { path: "/mentions-legales", title: "legal.mentions.title", description: "legal.mentions.seoDesc" },
  { path: "/confidentialite", title: "legal.privacy.title", description: "legal.privacy.seoDesc" },
  { path: "/cgu", title: "legal.terms.title", description: "legal.terms.seoDesc" },
  { path: "/login", title: "auth.seoLoginTitle", description: "auth.seoLoginDesc", noIndex: true },
  { path: "/register", title: "auth.seoRegisterTitle", description: "auth.seoRegisterDesc", noIndex: true },
  { path: "/verify-email", title: "auth.seoVerifyTitle", description: "auth.seoVerifyDesc", noIndex: true },
  { path: "/forgot-password", title: "auth.seoForgotTitle", description: "auth.seoForgotDesc", noIndex: true },
  { path: "/reset-password", title: "auth.seoResetTitle", description: "auth.seoResetDesc", noIndex: true },
  { path: "/upload", title: "upload.seoTitle", description: "upload.seoDesc", noIndex: true },
  { path: "/profile", title: "profile.title", description: "profile.seoDesc", noIndex: true },
  { path: "/credits", title: "creditsPage.title", description: "creditsPage.seoDesc", noIndex: true },
  { path: "/favorites", title: "favorites.title", description: "favorites.seoDesc", noIndex: true },
  { path: "/downloads", title: "downloads.title", description: "downloads.seoDesc", noIndex: true },
  { path: "/notifications", title: "notifications.title", description: "notifications.seoDesc", noIndex: true },
  { path: "/admin", title: "admin.title", description: "admin.desc", noIndex: true }
];

const SALES_ROUTES = [
  { path: "/en-vente", title: "documents.onSaleTitle", description: "documents.onSaleSeoDesc", count: true },
  { path: "/vendre", title: "upload.sellSeoTitle", description: "upload.sellSeoDesc", noIndex: true },
  { path: "/vendeur", title: "seller.seoTitle", description: "seller.seoDesc", noIndex: true },
  { path: "/mes-achats", title: "purchases.title", description: "purchases.seoDesc", noIndex: true }
];

// Pages publiques qui doivent toujours figurer dans le sitemap, même si le
// backend n'est pas joignable pendant le build (repli statique complet).
const SITEMAP_PUBLIC_ROUTES = [
  { path: "/", changefreq: "daily", priority: "1.0" },
  { path: "/documents", changefreq: "daily", priority: "0.9" },
  { path: "/actualites", changefreq: "hourly", priority: "0.7" },
  { path: "/a-propos", changefreq: "monthly", priority: "0.5" },
  { path: "/offres", changefreq: "monthly", priority: "0.6" },
  { path: "/contact", changefreq: "monthly", priority: "0.5" },
  { path: "/mentions-legales", changefreq: "yearly", priority: "0.3" },
  { path: "/confidentialite", changefreq: "yearly", priority: "0.3" },
  { path: "/cgu", changefreq: "yearly", priority: "0.3" }
];

const SITEMAP_SALES_ROUTES = [
  { path: "/en-vente", changefreq: "daily", priority: "0.8" }
];

function readKey(dictionary, key) {
  return key.split(".").reduce((value, part) => (value == null ? value : value[part]), dictionary);
}

function clampTitle(title) {
  if (!title) return `Archivia — Bibliothèque et partage de documents`;
  const full = `${title}${TITLE_SUFFIX}`;
  if (full.length <= MAX_TITLE_LENGTH) return full;
  const maxBase = MAX_TITLE_LENGTH - TITLE_SUFFIX.length - 1;
  return `${String(title).slice(0, maxBase).trimEnd()}…${TITLE_SUFFIX}`.slice(0, MAX_TITLE_LENGTH);
}

function clampDescription(description) {
  const value = String(description || "").replace(/\s+/g, " ").trim();
  if (value.length <= MAX_DESCRIPTION_LENGTH) return value;
  return `${value.slice(0, MAX_DESCRIPTION_LENGTH - 1).trimEnd()}…`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function setMeta(html, attribute, key, content) {
  const tagPattern = new RegExp(`<meta\\s+[^>]*${attribute}="${escapeRegExp(key)}"[^>]*>`, "i");
  const tag = `<meta ${attribute}="${key}" content="${escapeHtml(content)}" />`;
  if (!tagPattern.test(html)) return html.replace("</head>", `    ${tag}\n  </head>`);
  return html.replace(tagPattern, () => tag);
}

function setTitle(html, title) {
  return html.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${escapeHtml(title)}</title>`);
}

function setCanonical(html, url) {
  const tag = `<link rel="canonical" href="${escapeHtml(url)}" />`;
  const pattern = /<link\s+[^>]*rel="canonical"[^>]*>/i;
  if (!pattern.test(html)) return html.replace("</head>", () => `    ${tag}\n  </head>`);
  return html.replace(pattern, () => tag);
}

function withSeo(html, page) {
  const url = `${SITE_ORIGIN}${page.path === "/" ? "/" : page.path}`;
  let next = setTitle(html, page.title);
  next = setMeta(next, "name", "description", page.description);
  next = setMeta(next, "name", "robots", page.noIndex ? "noindex, nofollow" : "index, follow, max-image-preview:large");

  next = setMeta(next, "property", "og:site_name", "Archivia");
  next = setMeta(next, "property", "og:locale", "fr_FR");
  next = setMeta(next, "property", "og:locale:alternate", "en_US");
  next = setMeta(next, "property", "og:title", page.title);
  next = setMeta(next, "property", "og:description", page.description);
  next = setMeta(next, "property", "og:url", url);
  next = setMeta(next, "property", "og:type", "website");
  next = setMeta(next, "property", "og:image", OG_IMAGE);
  next = setMeta(next, "property", "og:image:secure_url", OG_IMAGE);
  next = setMeta(next, "property", "og:image:type", "image/png");
  next = setMeta(next, "property", "og:image:width", OG_IMAGE_WIDTH);
  next = setMeta(next, "property", "og:image:height", OG_IMAGE_HEIGHT);
  next = setMeta(next, "property", "og:image:alt", OG_IMAGE_ALT);

  next = setMeta(next, "name", "twitter:card", "summary_large_image");
  next = setMeta(next, "name", "twitter:title", page.title);
  next = setMeta(next, "name", "twitter:description", page.description);
  next = setMeta(next, "name", "twitter:image", OG_IMAGE);
  next = setMeta(next, "name", "twitter:image:alt", OG_IMAGE_ALT);

  next = setCanonical(next, url);
  return next;
}

function sitemapEntry(base, page, today) {
  return `  <url>
    <loc>${escapeHtml(`${base}${page.path}`)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${page.changefreq}</changefreq>
    <priority>${page.priority}</priority>
  </url>`;
}

/**
 * Garantit que le sitemap contient toutes les pages publiques statiques.
 * Le sitemap du backend (documents + auteurs + pages statiques) est récupéré
 * au build ; cette fonction le complète si une page manque, et le crée de
 * zéro si aucun sitemap n'a pu être récupéré.
 */
async function ensureSitemap(outDir, salesEnabled, log) {
  const file = path.join(outDir, "sitemap.xml");
  const today = new Date().toISOString().slice(0, 10);
  const routes = salesEnabled
    ? [...SITEMAP_PUBLIC_ROUTES, ...SITEMAP_SALES_ROUTES]
    : SITEMAP_PUBLIC_ROUTES;

  let xml;
  try {
    xml = await readFile(file, "utf8");
  } catch {
    xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
</urlset>
`;
  }

  const missing = routes.filter(
    (route) => !xml.includes(`<loc>${escapeHtml(`${SITE_ORIGIN}${route.path}`)}</loc>`)
  );
  if (!missing.length) return 0;

  const entries = missing.map((route) => sitemapEntry(SITE_ORIGIN, route, today)).join("\n");
  const next = xml.includes("</urlset>")
    ? xml.replace("</urlset>", () => `${entries}\n</urlset>`)
    : `${xml}\n${entries}`;

  await writeFile(file, next, "utf8");
  log(`seo: ${missing.length} page(s) publique(s) ajoutée(s) au sitemap`);
  return missing.length;
}

/**
 * Préchargement de l'image héros de l'accueil (élément LCP), uniquement sur
 * cette page. Les fichiers sont générés par Vite avec un hash : on retrouve
 * leurs noms dans dist/assets après le build.
 */
async function homePreloads(outDir) {
  try {
    const files = await readdir(path.join(outDir, "assets"));
    const find = (width) =>
      files.find((file) => new RegExp(`^hero-${width}-[A-Za-z0-9_-]+\\.webp$`).test(file));
    const [small, medium, large] = [640, 960, 1280].map(find);
    const url = (file) => `/assets/${file}`;
    const links = [];

    if (small && medium && large) {
      links.push(
        `<link rel="preload" as="image" href="${url(medium)}" imagesrcset="${url(small)} 640w, ${url(medium)} 960w, ${url(large)} 1280w" imagesizes="(min-width: 1024px) 40vw, 100vw" fetchpriority="high" />`
      );
    }
    return links.length ? `\n    ${links.join("\n    ")}` : "";
  } catch {
    return "";
  }
}

export async function prerenderSeo({ outDir = path.resolve(process.cwd(), "dist"), salesEnabled = false, log = console.log } = {}) {
  const templatePath = path.join(outDir, "index.html");
  const dictionaryPath = path.resolve(process.cwd(), "src/i18n/locales/fr.json");

  const [template, dictionary] = await Promise.all([
    readFile(templatePath, "utf8"),
    readFile(dictionaryPath, "utf8").then((raw) => JSON.parse(raw))
  ]);

  const routes = salesEnabled ? [...ROUTES, ...SALES_ROUTES] : ROUTES;
  let written = 0;

  for (const route of routes) {
    const rawTitle = readKey(dictionary, route.title);
    const rawDescription = readKey(dictionary, route.description);
    const description = route.count
      ? String(rawDescription || "").replace("{{count}}", "Tous les")
      : rawDescription;

    const page = {
      ...route,
      title: clampTitle(rawTitle),
      description: clampDescription(description)
    };

    let html = withSeo(template, page);

    if (route.path === "/") {
      const preload = await homePreloads(outDir);
      if (preload) html = html.replace("</head>", () => `${preload}\n  </head>`);
      await writeFile(templatePath, html, "utf8");
    } else {
      const targetDir = path.join(outDir, ...route.path.split("/").filter(Boolean));
      await mkdir(targetDir, { recursive: true });
      await writeFile(path.join(targetDir, "index.html"), html, "utf8");
    }
    written += 1;
  }

  log(`seo: ${written} pages pré-rendues (titres, descriptions, Open Graph, Twitter Card)`);
  await ensureSitemap(outDir, salesEnabled, log);
  return written;
}
