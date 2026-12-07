import {
  SITE_ORIGIN,
  apiBase,
  clampDescription,
  clampTitle,
  isCrawler,
  serveIndexWithMeta
} from "../_lib/seo.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function fetchDocumentMeta(context) {
  const { params, env } = context;
  const id = String(params.id || "");
  if (!UUID_RE.test(id)) return null;

  const response = await fetch(`${apiBase(env)}/documents/${encodeURIComponent(id)}`, {
    headers: { accept: "application/json" },
    cf: { cacheTtl: 300, cacheEverything: true }
  });
  if (!response.ok) return null;

  const data = await response.json();
  const doc = data && data.document;
  if (!doc || !doc.title) return null;

  const description =
    doc.description ||
    `Consultez et téléchargez « ${doc.title} » sur Archives de Documents.`;

  return {
    title: clampTitle(doc.title),
    description: clampDescription(description),
    url: `${SITE_ORIGIN}/documents/${id}`,
    type: "article",
    noIndex: doc.visibility === "private",
    imageAlt: `${doc.title} — Archivia`
  };
}

export async function onRequest(context) {
  const crawler = isCrawler(context.request.headers.get("user-agent"));
  return serveIndexWithMeta(context, crawler ? () => fetchDocumentMeta(context) : null);
}
