/*
 * Helpers partagés par les Cloudflare Pages Functions qui personnalisent les
 * balises SEO / Open Graph / Twitter Card des pages dynamiques.
 *
 * Le site est une SPA : le HTML initial est toujours `dist/index.html`. Pour les
 * crawlers sociaux (Facebook, X, LinkedIn, WhatsApp, Telegram…) qui n'exécutent
 * pas JavaScript, on réécrit le <head> à la volée avant de renvoyer la page.
 */

export const SITE_ORIGIN = "https://biblio-archivia.me";
export const SITE_NAME = "Archivia";
export const OG_IMAGE = `${SITE_ORIGIN}/og-image-v2.png`;
export const OG_IMAGE_WIDTH = "1200";
export const OG_IMAGE_HEIGHT = "630";
export const OG_IMAGE_ALT = "Aperçu de la bibliothèque Archivia";
export const DEFAULT_TITLE = "Archivia — Bibliothèque et partage de documents";
export const DEFAULT_DESCRIPTION =
  "Plateforme collaborative gratuite pour archiver, classer et partager des documents.";

const TITLE_SUFFIX = " — Archivia";
const MAX_TITLE_LENGTH = 59;
const MAX_DESCRIPTION_LENGTH = 154;

export function clampTitle(title) {
  if (!title) return DEFAULT_TITLE;
  const full = `${title}${TITLE_SUFFIX}`;
  if (full.length <= MAX_TITLE_LENGTH) return full;
  const maxBase = MAX_TITLE_LENGTH - TITLE_SUFFIX.length - 1;
  return `${String(title).slice(0, maxBase).trimEnd()}…${TITLE_SUFFIX}`.slice(0, MAX_TITLE_LENGTH);
}

export function clampDescription(description) {
  const value = String(description || DEFAULT_DESCRIPTION).replace(/\s+/g, " ").trim();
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
  if (!content) return html;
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

/**
 * Réécrit le <head> de `index.html` avec les métadonnées de la page.
 */
export function injectSeo(html, meta) {
  const image = meta.image || OG_IMAGE;
  const imageAlt = meta.imageAlt || OG_IMAGE_ALT;
  const robots = meta.noIndex ? "noindex, nofollow" : "index, follow, max-image-preview:large";

  let next = setTitle(html, meta.title || DEFAULT_TITLE);
  next = setMeta(next, "name", "description", meta.description || DEFAULT_DESCRIPTION);
  next = setMeta(next, "name", "robots", robots);

  next = setMeta(next, "property", "og:type", meta.type || "website");
  next = setMeta(next, "property", "og:site_name", SITE_NAME);
  next = setMeta(next, "property", "og:locale", "fr_FR");
  next = setMeta(next, "property", "og:locale:alternate", "en_US");
  next = setMeta(next, "property", "og:title", meta.title);
  next = setMeta(next, "property", "og:description", meta.description);
  next = setMeta(next, "property", "og:url", meta.url);
  next = setMeta(next, "property", "og:image", image);
  next = setMeta(next, "property", "og:image:secure_url", image);
  next = setMeta(next, "property", "og:image:type", "image/png");
  next = setMeta(next, "property", "og:image:width", OG_IMAGE_WIDTH);
  next = setMeta(next, "property", "og:image:height", OG_IMAGE_HEIGHT);
  next = setMeta(next, "property", "og:image:alt", imageAlt);

  next = setMeta(next, "name", "twitter:card", "summary_large_image");
  next = setMeta(next, "name", "twitter:title", meta.title);
  next = setMeta(next, "name", "twitter:description", meta.description);
  next = setMeta(next, "name", "twitter:image", image);
  next = setMeta(next, "name", "twitter:image:alt", imageAlt);

  if (meta.url) next = setCanonical(next, meta.url);
  return next;
}

const CRAWLERS = [
  "facebookexternalhit",
  "facebot",
  "twitterbot",
  "linkedinbot",
  "whatsapp",
  "telegrambot",
  "slackbot",
  "discordbot",
  "pinterest",
  "embedly",
  "quora link preview",
  "outbrain",
  "vkshare",
  "w3c_validator",
  "googlebot",
  "bingbot",
  "applebot",
  "yandexbot",
  "duckduckbot",
  "baiduspider",
  "redditbot",
  "mastodon"
];

export function isCrawler(userAgent) {
  const ua = String(userAgent || "").toLowerCase();
  return ua.length > 0 && CRAWLERS.some((bot) => ua.includes(bot));
}

function indexAsset(context) {
  const { request, env, next } = context;
  const url = new URL("/index.html", request.url);
  if (env && env.ASSETS && typeof env.ASSETS.fetch === "function") {
    return env.ASSETS.fetch(url);
  }
  return next();
}

/**
 * Renvoie `index.html` en remplaçant le <head> par les métadonnées fournies.
 * En cas d'erreur (API indisponible, réponse inattendue…), la page générique
 * est servie telle quelle : le rendu React reste inchangé.
 */
export async function serveIndexWithMeta(context, buildMeta) {
  const response = await indexAsset(context);
  if (!buildMeta) return response;

  try {
    const meta = await buildMeta();
    if (!meta) return response;

    const html = await response.text();
    const headers = new Headers(response.headers);
    headers.delete("content-length");
    headers.delete("content-encoding");
    headers.set("content-type", "text/html; charset=UTF-8");
    headers.set("cache-control", "public, max-age=0, must-revalidate");
    return new Response(injectSeo(html, meta), {
      status: response.status === 404 ? 200 : response.status,
      headers
    });
  } catch {
    return response;
  }
}

export function apiBase(env) {
  const configured = (env && (env.API_BASE_URL || env.VITE_API_URL)) || "https://archivia.onrender.com/api";
  return String(configured).replace(/\/+$/, "");
}
