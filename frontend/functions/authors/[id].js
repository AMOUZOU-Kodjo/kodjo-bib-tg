import {
  SITE_ORIGIN,
  apiBase,
  clampDescription,
  clampTitle,
  isCrawler,
  serveIndexWithMeta
} from "../_lib/seo.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function fetchAuthorMeta(context) {
  const { params, env } = context;
  const id = String(params.id || "");
  if (!UUID_RE.test(id)) return null;

  const response = await fetch(`${apiBase(env)}/users/${encodeURIComponent(id)}/public`, {
    headers: { accept: "application/json" },
    cf: { cacheTtl: 300, cacheEverything: true }
  });
  if (!response.ok) return null;

  const data = await response.json();
  const author = data && data.author;
  if (!author || !author.display_name) return null;

  const name = author.display_name;
  const description = `Découvrez les documents et publications de ${name} sur Archivia.`;

  return {
    title: clampTitle(`${name} — Auteur`),
    description: clampDescription(description),
    url: `${SITE_ORIGIN}/authors/${id}`,
    type: "profile",
    imageAlt: `${name} — Archivia`
  };
}

export async function onRequest(context) {
  const crawler = isCrawler(context.request.headers.get("user-agent"));
  return serveIndexWithMeta(context, crawler ? () => fetchAuthorMeta(context) : null);
}
