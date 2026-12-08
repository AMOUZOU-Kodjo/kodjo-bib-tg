import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, BookOpen, CalendarDays, ExternalLink, FlaskConical, Newspaper, RefreshCw, Users } from "lucide-react";
import { getNews, getScienceNews, getWorldNews, getResearchNews } from "../api/news";
import client from "../api/client";
import { Pagination } from "../components/ui";
import useSeo from "../hooks/useSeo";
import useDialog from "../hooks/useDialog";
import { prefetchHandlers } from "../utils/prefetch";
import { useAuth } from "../context/AuthContext";
import { Reveal, SkeletonCard, SpamProtection, useSpamProtection } from "../components/ui";

const CATEGORY_SLUGS = [
  "all",
  "litterature",
  "sciences",
  "education",
  "art",
  "societe",
  "politique",
  "sante",
  "sport",
  "divertissement",
  "philosophie",
  "histoire"
];

const PAGE_SIZE = 12;

function formatNewsDate(value, locale = "fr") {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

function NewsCard({ article, isFavorite, onToggleFavorite }) {
  const { t, i18n } = useTranslation();
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = Boolean(article.image) && !imageFailed;
  const articlePath = String(article.url || "").startsWith("/")
    ? article.url
    : `/actualites/article?url=${encodeURIComponent(article.url)}`;

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition-colors hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-slate-600">
      <Link to={articlePath} state={{ article }} className="block aspect-[16/9] overflow-hidden bg-slate-100 dark:bg-slate-800" {...prefetchHandlers(articlePath)}>
        {showImage ? (
          <img
            src={article.image}
            alt={t("news.imageAlt", { title: article.title })}
            width="1200"
            height="675"
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <Newspaper className="h-10 w-10 text-slate-400 dark:text-slate-500" strokeWidth={1.5} />
          </div>
        )}
      </Link>
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium text-teal-700 dark:text-teal-400">
            {article.source}
          </span>
          {article.publishedAt && (
            <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
              <CalendarDays className="h-3.5 w-3.5" strokeWidth={1.75} />
              {formatNewsDate(article.publishedAt, i18n.resolvedLanguage)}
            </span>
          )}
          <button
            type="button"
            onClick={() => onToggleFavorite(article.url)}
            aria-label={isFavorite ? t("news.removeFavorite") : t("news.addFavorite")}
            aria-pressed={isFavorite}
            className={`ml-auto inline-flex h-11 w-11 items-center justify-center rounded-md transition-colors ${isFavorite ? "text-amber-500" : "text-slate-400 hover:text-amber-500 dark:text-slate-500"}`}
          >
            <span aria-hidden="true">{isFavorite ? "★" : "☆"}</span>
          </button>
        </div>
        <h2 className="mb-2 line-clamp-2 text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          <Link to={articlePath} state={{ article }} className="transition-colors hover:text-teal-700 dark:hover:text-teal-300">
            {article.title}
          </Link>
        </h2>
        {article.description && (
          <p className="mb-4 line-clamp-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {article.description}
          </p>
        )}
        <Link to={articlePath} state={{ article }} className="mt-auto inline-flex min-h-11 items-center gap-1.5 py-1 text-sm font-medium text-teal-700 transition-colors hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300">
          {t("news.readMore")}
          <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 ease-out group-hover:translate-x-0.5" strokeWidth={1.75} />
        </Link>
      </div>
    </article>
  );
}

function PublicationCard({ publication }) {
  const { t, i18n } = useTranslation();
  const authors = publication.authors?.filter(Boolean) || [];

  return (
    <article className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-slate-600">
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
          <FlaskConical className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" strokeWidth={1.75} />
          {t("news.publicationBadge")}
        </span>
        {publication.publishedAt && (
          <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
            <CalendarDays className="h-3.5 w-3.5" strokeWidth={1.75} />
            {formatNewsDate(publication.publishedAt, i18n.resolvedLanguage)}
          </span>
        )}
      </div>
      <h3 className="mb-2 line-clamp-3 text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
        <a href={publication.url} target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-teal-700 dark:hover:text-teal-300">
          {publication.title}
        </a>
      </h3>
      {authors.length > 0 && (
        <p className="mb-2 inline-flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-400">
          <Users className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
          <span className="line-clamp-2">{authors.join(", ")}</span>
        </p>
      )}
      <p className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
        <BookOpen className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
        <span className="line-clamp-1">{publication.source}</span>
      </p>
      {publication.description && (
        <p className="mb-4 line-clamp-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          {publication.description}
        </p>
      )}
      <a
        href={publication.url}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-auto inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 transition-colors hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300"
      >
        {t("news.openPublication")}
        <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
      </a>
    </article>
  );
}

function categoryLabel(t, slug) {
  if (slug === "all") return t("news.allCategories");
  return t(`news.categories.${slug}`, { defaultValue: slug });
}

export default function News() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [articles, setArticles] = useState([]);
  const [sources, setSources] = useState([]);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);

  const selectedCategory = searchParams.get("category") || "all";
  const [favorites, setFavorites] = useState(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem("archivia_news_favorites") || "[]"));
    } catch {
      return new Set();
    }
  });
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [selectedSource, setSelectedSource] = useState("all");
  const [showPublish, setShowPublish] = useState(false);
  const [publishTitle, setPublishTitle] = useState("");
  const [publishContent, setPublishContent] = useState("");
  const [publishCategory, setPublishCategory] = useState("societe");
  const [publishing, setPublishing] = useState(false);
  const [publishImage, setPublishImage] = useState(null);
  const spamGuard = useSpamProtection();
  const publishDialogRef = useDialog(() => setShowPublish(false), showPublish);

  useSeo({
    title: t("news.seoTitle"),
    description: t("news.seoDesc"),
    url: `${window.location.origin}/actualites${selectedCategory !== "all" ? `?category=${selectedCategory}` : ""}`
  });

  const load = async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const params = refresh ? { refresh: 1 } : undefined;
      const [togoRes, scienceRes, worldRes, researchRes, userRes] = await Promise.all([
        getNews(params),
        getScienceNews(params),
        getWorldNews(params).catch(() => ({ data: { articles: [], sources: [] } })),
        getResearchNews(params).catch(() => ({ data: { articles: [], sources: [] } })),
        client.get("/news/user-articles").catch(() => ({ data: { articles: [] } }))
      ]);
      const togoArticles = togoRes.data.articles || [];
      const scienceArticles = scienceRes.data.articles || [];
      const publications = scienceRes.data.publications || [];
      const worldArticles = worldRes.data.articles || [];
      const researchArticles = researchRes.data.articles || [];
      const userArticles = userRes.data.articles || [];
      const merged = [...togoArticles, ...scienceArticles, ...publications, ...worldArticles, ...researchArticles, ...userArticles];
      const seen = new Set();
      const unique = merged.filter((item) => {
        const key = item.id || item.url;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }).sort((a, b) => new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0));

      setArticles(unique);
      const sourceMap = new Map();
      for (const src of [...(togoRes.data.sources || []), ...(scienceRes.data.sources || []), ...(worldRes.data.sources || []), ...(researchRes.data.sources || [])]) {
        sourceMap.set(src.name, src);
      }
      setSources(Array.from(sourceMap.values()));
      setUpdatedAt(togoRes.data.updatedAt || scienceRes.data.updatedAt || null);
      setPage(1);
    } catch {
      setError(t("news.error"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    let result = articles;
    if (selectedCategory !== "all") {
      result = result.filter((item) => item.category === selectedCategory);
    }
    if (selectedSource !== "all") {
      result = result.filter((item) => item.source === selectedSource);
    }
    if (showFavoritesOnly) {
      result = result.filter((item) => favorites.has(item.url));
    }
    return result;
  }, [articles, selectedCategory, selectedSource, showFavoritesOnly, favorites]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const counts = useMemo(() => {
    const result = { all: articles.length };
    for (const slug of CATEGORY_SLUGS) {
      if (slug === "all") continue;
      result[slug] = articles.filter((item) => item.category === slug).length;
    }
    return result;
  }, [articles]);

  const changeCategory = (slug) => {
    if (slug === "all") setSearchParams({}, { replace: true });
    else setSearchParams({ category: slug }, { replace: true });
    setPage(1);
  };

  const toggleFavorite = (url) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(url)) next.delete(url);
      else next.add(url);
      try {
        localStorage.setItem("archivia_news_favorites", JSON.stringify(Array.from(next)));
      } catch {}
      return next;
    });
  };

  return (
    <div>
      <div className="mb-6 pt-1 sm:mb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-400">
          {t("news.badge")}
        </p>
        <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <h1 className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 sm:text-4xl">
              {t("news.title")}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400 sm:text-base">
              {t("news.subtitle")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {user && (
              <button
                type="button"
                onClick={() => setShowPublish(true)}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-medium text-white transition-colors hover:bg-teal-800"
              >
                <span aria-hidden="true">✎</span>
                {t("news.publishArticle")}
              </button>
            )}
            <button
              type="button"
              onClick={() => load(true)}
              disabled={loading || refreshing}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} strokeWidth={1.75} />
              {t("news.refresh")}
            </button>
          </div>
        </div>
      </div>

      <div className="sticky top-[113px] z-30 -mx-4 mb-8 border-y border-slate-200 bg-white px-4 py-3 sm:top-[117px] sm:-mx-6 sm:px-6 lg:top-[113px] lg:-mx-8 lg:px-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3">
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
            {CATEGORY_SLUGS.map((slug) => {
              const count = counts[slug] || 0;
              const active = selectedCategory === slug;
              if (slug !== "all" && count === 0) return null;
              return (
                <button
                  key={slug}
                  type="button"
                  onClick={() => changeCategory(slug)}
                  aria-pressed={active}
                  className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm transition-colors ${
                    active
                      ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  }`}
                >
                  <span>{categoryLabel(t, slug)}</span>
                  {slug !== "all" && (
                    <span className={`text-xs tabular-nums ${active ? "text-white/70 dark:text-slate-600" : "text-slate-500 dark:text-slate-400"}`}>
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800/80">
            <label htmlFor="news-source" className="sr-only">{t("news.allSources")}</label>
            <select
              id="news-source"
              value={selectedSource}
              onChange={(e) => { setSelectedSource(e.target.value); setPage(1); }}
              className="h-11 rounded-lg border border-slate-200 bg-slate-50 px-3 text-base text-slate-700 transition-colors focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">{t("news.allSources")}</option>
              {sources.map((source) => (
                <option key={source.name} value={source.name}>{source.name}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => { setShowFavoritesOnly((v) => !v); setPage(1); }}
              aria-pressed={showFavoritesOnly}
              className={`inline-flex h-11 items-center gap-1.5 rounded-lg px-4 text-sm font-medium transition-colors ${
                showFavoritesOnly
                  ? "bg-amber-50 text-amber-700 ring-1 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              }`}
            >
              <span aria-hidden="true">{showFavoritesOnly ? "★" : "☆"}</span>
              {t("news.favoritesOnly")}
            </button>
            {updatedAt && (
              <p className="ml-auto text-xs text-slate-500 dark:text-slate-400">
                {t("news.updated", { date: formatNewsDate(updatedAt, i18n.resolvedLanguage) })}
              </p>
            )}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => <SkeletonCard key={index} />)}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300">
          {error}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400">
          {t("news.empty")}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {paginated.map((item, index) => (
              <Reveal key={item.id || item.url} delay={Math.min(index * 40, 240)}>
                {item.kind === "publication" || item.external ? (
                  <PublicationCard publication={item} />
                ) : (
                  <NewsCard article={item} isFavorite={favorites.has(item.url)} onToggleFavorite={toggleFavorite} />
                )}
              </Reveal>
            ))}
          </div>
          <div className="mt-8">
            <Pagination page={currentPage} totalPages={totalPages} onPageChange={setPage} />
          </div>
        </>
      )}

      {sources.length > 0 && (
        <div className="mt-10 border-t border-slate-200 pt-6 dark:border-slate-800">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">{t("news.sources")}</p>
          <div className="flex flex-wrap gap-2">
            {sources.map((source) => (
              <a key={source.name} href={source.site} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-full border border-slate-200 px-3.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:text-white">
                {source.name}
              </a>
            ))}
          </div>
          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">{t("news.disclaimer")}</p>
        </div>
      )}
      {showPublish && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div
            ref={publishDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="publish-article-title"
            tabIndex={-1}
            className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
          >
            <h2 id="publish-article-title" className="mb-4 text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">{t("news.publishArticle")}</h2>
            <input
              aria-label={t("news.articleTitle")}
              type="text"
              value={publishTitle}
              onChange={(e) => setPublishTitle(e.target.value)}
              placeholder={t("news.articleTitle")}
              className="mb-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 sm:text-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
            />
            <select
              aria-label={t("news.categories.societe")}
              value={publishCategory}
              onChange={(e) => setPublishCategory(e.target.value)}
              className="mb-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 sm:text-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
            >
              {["litterature","sciences","education","art","societe","politique","sante","sport","divertissement","philosophie","histoire"].map((slug) => (
                <option key={slug} value={slug}>{t(`news.categories.${slug}`)}</option>
              ))}
            </select>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setPublishImage(e.target.files?.[0] || null)}
              className="mb-3 w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-slate-700 hover:file:bg-slate-200 dark:text-slate-300 dark:file:bg-slate-800 dark:file:text-slate-200"
            />
            <textarea
              aria-label={t("news.articleContent")}
              value={publishContent}
              onChange={(e) => setPublishContent(e.target.value)}
              placeholder={t("news.articleContent")}
              rows={8}
              className="mb-4 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 sm:text-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
            />
            <SpamProtection {...spamGuard.spamProps} />
            <div className="mb-4 flex justify-end gap-2">
              <button type="button" onClick={() => { spamGuard.reset(); setShowPublish(false); }} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800">
                {t("common.cancel")}
              </button>
              <button
                type="button"
                disabled={publishing}
                onClick={async () => {
                  setPublishing(true);
                  try {
                    let imageUrl = null;
                    if (publishImage) {
                      const formData = new FormData();
                      formData.append("image", publishImage);
                      formData.append("website", spamGuard.spam.website);
                      const uploadRes = await client.post("/news/user-articles/image", formData, {
                        headers: { "Content-Type": "multipart/form-data" }
                      });
                      imageUrl = uploadRes.data.url;
                    }
                    await client.post("/news/user-articles", { title: publishTitle, content: publishContent, category: publishCategory, imageUrl, ...spamGuard.spam });
                    spamGuard.reset();
                    setShowPublish(false);
                    setPublishTitle("");
                    setPublishContent("");
                    setPublishImage(null);
                    await load(true);
                  } catch {
                    alert(t("news.publishError"));
                    spamGuard.reset();
                  } finally {
                    setPublishing(false);
                  }
                }}
                className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-50"
              >
                {t("news.publish")}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
