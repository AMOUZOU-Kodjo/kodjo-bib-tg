import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { getDocuments } from "../api/documents";
import { enhanceSearch } from "../api/ai";
import { DocumentCard } from "../components/documents/DocumentCard";
import { Search, SearchCheck, FileText, Tag, Loader2, X, AlertCircle } from "lucide-react";
import { Input, SkeletonCard, EmptyState, Pagination, Reveal } from "../components/ui";
import { formatCategoryName } from "../utils/document";
import { findCategoryByName, findCategoryBySlug } from "../utils/categories";
import useCategories from "../hooks/useCategories";
import useSeo from "../hooks/useSeo";
import { useLiveVersion } from "../context/LiveUpdatesContext";

const CATALOG_DOCUMENTS_PER_PAGE = 12;
const RECENT_SEARCHES_KEY = "archivia-recent-searches";
const MAX_RECENT_SEARCHES = 5;

function readRecentSearches() {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === "string").slice(0, MAX_RECENT_SEARCHES) : [];
  } catch {
    return [];
  }
}

export default function Documents({ forSale = false }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { t } = useTranslation();
  const categoryParam = searchParams.get("category") || "";
  const tagParam = searchParams.get("tag") || "";
  const pageParam = Number(searchParams.get("page")) || 1;
  const qParam = searchParams.get("q") || "";
  const sortParam = searchParams.get("sort");
  const validSorts = ["recent", "likes", "views", "downloads"];

  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState(qParam);
  const [sort, setSort] = useState(validSorts.includes(sortParam) ? sortParam : "recent");
  const { categories } = useCategories();
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(pageParam);
  const [enhancing, setEnhancing] = useState(false);
  const [recentSearches, setRecentSearches] = useState(readRecentSearches);
  const documentsVersion = useLiveVersion(["documents"]);

  const rememberSearch = useCallback((term) => {
    const value = term.trim();
    if (!value) return;
    setRecentSearches((prev) => {
      const next = [value, ...prev.filter((item) => item.toLowerCase() !== value.toLowerCase())].slice(0, MAX_RECENT_SEARCHES);
      try {
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      } catch {
        /* stockage indisponible */
      }
      return next;
    });
  }, []);

  useSeo({
    title: forSale ? t("documents.onSaleTitle") : t("documents.title"),
    description: forSale
      ? t("documents.onSaleSeoDesc", { count: total })
      : t("documents.seoDesc", { count: total }),
    url: `${window.location.origin}${forSale ? "/en-vente" : "/documents"}`
  });

  useEffect(() => {
    setSearch(qParam);
  }, [qParam]);

  useEffect(() => {
    const term = search.trim();
    if (term === qParam) return undefined;
    const timer = setTimeout(() => {
      const next = new URLSearchParams(searchParams);
      if (term) next.set("q", term);
      else next.delete("q");
      next.set("page", "1");
      setSearchParams(next, { replace: true });
      setPage(1);
      if (term) rememberSearch(term);
    }, 350);
    return () => clearTimeout(timer);
  }, [search, qParam, searchParams, setSearchParams, rememberSearch]);

  useEffect(() => {
    setPage(pageParam);
  }, [pageParam]);

  useEffect(() => {
    setSort(validSorts.includes(sortParam) ? sortParam : "recent");
  }, [sortParam]);

  useEffect(() => {
    setLoading(true);
    setError("");
    getDocuments({ q: qParam || undefined, category: categoryParam || undefined, tag: tagParam || undefined, sort, page, limit: CATALOG_DOCUMENTS_PER_PAGE, forSale: forSale ? true : undefined })
      .then((res) => {
        setDocs(res.data.documents || []);
        if (res.data.total !== undefined) setTotal(res.data.total);
      })
      .catch((err) => {
        setDocs([]);
        setTotal(0);
        setError(err.response?.data?.error?.message || t("common.error"));
      })
      .finally(() => setLoading(false));
  }, [qParam, categoryParam, tagParam, sort, page, documentsVersion, forSale, reloadKey]);

  const applySearchParam = (next) => {
    const trimmed = search.trim();
    if (trimmed) next.set("q", trimmed);
    else next.delete("q");
    return next;
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const next = applySearchParam(new URLSearchParams(searchParams));
    next.set("page", "1");
    setSearchParams(next);
    setPage(1);
    rememberSearch(search);
  };

  const clearSearch = () => {
    setSearch("");
    const next = new URLSearchParams(searchParams);
    next.delete("q");
    next.set("page", "1");
    setSearchParams(next);
    setPage(1);
  };

  const applyRecentSearch = (term) => {
    setSearch(term);
    const next = new URLSearchParams(searchParams);
    next.set("q", term);
    next.set("page", "1");
    setSearchParams(next);
    setPage(1);
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      /* stockage indisponible */
    }
  };

  const handleEnhanceSearch = async () => {
    if (!search.trim() || enhancing) return;
    setEnhancing(true);
    try {
      const res = await enhanceSearch({ q: search.trim() });
      const improved = res.data?.query?.trim();
      if (improved) {
        setSearch(improved);
        const next = new URLSearchParams(searchParams);
        next.set("q", improved);
        next.set("page", "1");
        setSearchParams(next);
        setPage(1);
        rememberSearch(improved);
        toast.success(t("documents.aiImproved"));
      }
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("documents.aiFailed"));
    } finally {
      setEnhancing(false);
    }
  };

  const setCategory = (cat) => {
    const next = applySearchParam(new URLSearchParams(searchParams));
    if (cat) next.set("category", cat);
    else next.delete("category");
    next.set("page", "1");
    setSearchParams(next);
    setPage(1);
  };

  const setTag = (tag) => {
    const next = applySearchParam(new URLSearchParams(searchParams));
    if (tag) next.set("tag", tag);
    else next.delete("tag");
    next.set("page", "1");
    setSearchParams(next);
    setPage(1);
  };

  const goToPage = (p) => {
    const next = new URLSearchParams(searchParams);
    next.set("page", String(p));
    setSearchParams(next);
    setPage(p);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const featured = useMemo(() => (page === 1 ? docs.slice(0, 6) : []), [docs, page]);
  const list = useMemo(() => (page === 1 ? docs.slice(6) : docs), [docs, page]);
  const totalPages = Math.max(1, Math.ceil(total / CATALOG_DOCUMENTS_PER_PAGE));
  const selectedCategory = useMemo(
    () => findCategoryBySlug(categories, categoryParam) || findCategoryByName(categories, categoryParam),
    [categories, categoryParam]
  );

  const sortOptions = [
    { value: "recent", label: t("documents.sortRecent") },
    { value: "views", label: t("documents.sortViews") },
    { value: "downloads", label: t("documents.sortDownloads") }
  ];

  return (
    <div>
      <div className="mb-6 pt-1 sm:mb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-400">
          {forSale ? t("nav.onSale") : t("footer.catalog")}
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 sm:text-4xl">
          {forSale ? t("documents.onSaleTitle") : t("documents.title")}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400 sm:text-base">
          {forSale ? t("documents.onSaleCount", { count: total }) : t("documents.count", { count: total })}
        </p>
      </div>

      <div className="sticky top-[113px] z-30 -mx-4 mb-8 border-y border-slate-200 bg-white px-4 py-3 sm:top-[117px] sm:-mx-6 sm:px-6 lg:top-[113px] lg:-mx-8 lg:px-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-4">
          <form onSubmit={handleSearchSubmit} className="w-full lg:max-w-sm">
            <label htmlFor="catalog-search" className="sr-only">{t("documents.searchPlaceholder")}</label>
            <div className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" strokeWidth={1.75} />
                <Input
                  id="catalog-search"
                  type="search"
                  placeholder={t("documents.searchPlaceholder")}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-11 rounded-xl border-slate-200 bg-slate-50 pl-9 pr-9 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:ring-teal-600/20 sm:h-10 sm:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900"
                />
                {search && (
                  <button
                    type="button"
                    onClick={clearSearch}
                    aria-label={t("documents.clearSearch")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={handleEnhanceSearch}
                disabled={!search.trim() || enhancing}
                className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                title={t("documents.aiImprove")}
                aria-label={t("documents.aiImprove")}
              >
                {enhancing ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} /> : <SearchCheck className="h-4 w-4 text-teal-700 dark:text-teal-400" strokeWidth={1.75} />}
                <span className="hidden sm:inline">IA</span>
              </button>
            </div>
          </form>

          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 lg:justify-end">
            <span className="mr-1 text-xs font-medium text-slate-500 dark:text-slate-400">{t("common.sortBy")}</span>
            {sortOptions.map((opt) => {
              const active = sort === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    const next = applySearchParam(new URLSearchParams(searchParams));
                    next.set("sort", opt.value);
                    next.set("page", "1");
                    setSearchParams(next);
                    setPage(1);
                  }}
                  aria-pressed={active}
                  className={`inline-flex min-h-11 items-center rounded-full px-4 py-2 text-sm transition-colors ${
                    active
                      ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {!search.trim() && recentSearches.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-xs text-slate-500 dark:text-slate-400">{t("documents.recentSearches")}</span>
            {recentSearches.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => applyRecentSearch(term)}
                className="text-sm text-slate-600 underline decoration-slate-300 underline-offset-4 transition-colors hover:text-slate-900 hover:decoration-slate-500 dark:text-slate-400 dark:decoration-slate-700 dark:hover:text-slate-200"
              >
                {term}
              </button>
            ))}
            <button
              type="button"
              onClick={clearRecentSearches}
              className="text-xs text-slate-500 transition-colors hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
            >
              {t("documents.clearRecent")}
            </button>
          </div>
        )}

        {(categoryParam || tagParam) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800/80">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t("documents.activeFilters")}</span>
            {categoryParam && (
              <button
                type="button"
                onClick={() => setCategory("")}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {selectedCategory ? formatCategoryName(selectedCategory.name, t) : formatCategoryName(categoryParam, t)}
                <X className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            )}
            {tagParam && (
              <button
                type="button"
                onClick={() => setTag("")}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Tag className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>#{formatCategoryName(tagParam, t)}</span>
                <X className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            )}
          </div>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 min-[360px]:grid-cols-2 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 xl:grid-cols-6">
          {Array.from({ length: 12 }).map((_, index) => <SkeletonCard key={index} />)}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-100 bg-red-50/60 px-5 py-10 text-center dark:border-red-900/40 dark:bg-red-950/20">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-white text-red-600 shadow-sm dark:bg-slate-800 dark:text-red-300">
            <AlertCircle className="h-6 w-6" />
          </div>
          <p className="mt-3 text-sm font-medium text-red-700 dark:text-red-300">{error}</p>
          <button
            type="button"
            onClick={() => setReloadKey((value) => value + 1)}
            className="mt-4 inline-flex items-center justify-center rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800"
          >
            {t("common.retry")}
          </button>
        </div>
      ) : docs.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={forSale ? t("documents.onSaleNone") : t("documents.none")}
          description={forSale ? t("documents.onSaleNoneDesc") : t("documents.noneDesc")}
        />
      ) : (
        <>
          {page === 1 && featured.length > 0 && (
            <Reveal>
              <section className="mb-10">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 sm:text-2xl">{t("documents.featured")}</h2>
                </div>
                <div className="grid grid-cols-1 gap-4 min-[360px]:grid-cols-2 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 xl:grid-cols-6">
                  {featured.map((doc) => <DocumentCard key={doc.id} doc={doc} />)}
                </div>
              </section>
            </Reveal>
          )}

          {list.length > 0 && (
            <section>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 sm:text-2xl">{t("documents.results")}</h2>
              </div>
              <div className="grid grid-cols-1 gap-4 min-[360px]:grid-cols-2 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 xl:grid-cols-6">
                {list.map((doc) => <DocumentCard key={doc.id} doc={doc} />)}
              </div>
            </section>
          )}

          <Pagination page={page} totalPages={totalPages} onPageChange={goToPage} />
        </>
      )}
    </div>
  );
}
