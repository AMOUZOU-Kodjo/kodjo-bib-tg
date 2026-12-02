const loaders = [
  { key: "documents", test: (path) => path === "/documents", load: () => import("../pages/Documents") },
  { key: "document-detail", test: (path) => path.startsWith("/documents/"), load: () => import("../pages/DocumentDetail") },
  { key: "news", test: (path) => path === "/actualites", load: () => import("../pages/News") },
  { key: "user-article", test: (path) => path.startsWith("/actualites/article-utilisateur"), load: () => import("../pages/UserArticle") },
  { key: "news-article", test: (path) => path.startsWith("/actualites/article"), load: () => import("../pages/NewsArticle") },
  { key: "author", test: (path) => path.startsWith("/authors/"), load: () => import("../pages/Author") }
];

const loaded = new Set();

export function prefetchRoute(to) {
  if (!to) return;
  const path = String(to).split("#")[0].split("?")[0];
  const entry = loaders.find((candidate) => candidate.test(path));
  if (!entry || loaded.has(entry.key)) return;
  loaded.add(entry.key);
  entry.load().catch(() => loaded.delete(entry.key));
}

export function prefetchHandlers(to) {
  return {
    onMouseEnter: () => prefetchRoute(to),
    onFocus: () => prefetchRoute(to),
    onTouchStart: () => prefetchRoute(to)
  };
}
