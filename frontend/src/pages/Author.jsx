import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { BadgeCheck, BookOpen, Calendar, FileText, Store, UserCheck, UserPlus } from "lucide-react";
import { getAuthor, getAuthorDocuments, toggleFollow } from "../api/users";
import { useAuth } from "../context/AuthContext";
import { DocumentCard } from "../components/documents/DocumentCard";
import { EmptyState, PageBackLink, Pagination, SkeletonCard } from "../components/ui";
import { formatDate } from "../utils/format";
import { DOCUMENTS_PER_PAGE } from "../utils/pagination";
import useSeo from "../hooks/useSeo";
import { useLiveVersion } from "../context/LiveUpdatesContext";

const DOCS_GRID = "grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5";

export default function Author() {
  const { id } = useParams();
  const { user } = useAuth();
  const { t } = useTranslation();
  const [author, setAuthor] = useState(null);
  const [docs, setDocs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [docsLoading, setDocsLoading] = useState(true);
  const [followingBusy, setFollowingBusy] = useState(false);
  const liveVersion = useLiveVersion(["documents", "users"]);

  useSeo({
    title: author ? t("author.seoTitle", { name: author.display_name }) : t("author.seoFallbackTitle"),
    description: author ? t("author.seoDesc", { name: author.display_name }) : t("author.seoFallbackDesc"),
    url: `${window.location.origin}/authors/${id}`
  });

  useEffect(() => {
    setLoading(true);
    setAuthor(null);
    getAuthor(id)
      .then((res) => setAuthor(res.data.author))
      .catch((err) => {
        toast.error(err.response?.data?.error?.message || t("author.notFoundToast"));
      })
      .finally(() => setLoading(false));
  }, [id, t, liveVersion]);

  useEffect(() => {
    let active = true;
    setDocsLoading(true);
    getAuthorDocuments(id, { page, limit: DOCUMENTS_PER_PAGE })
      .then((res) => {
        if (!active) return;
        setDocs(res.data.documents || []);
        setTotal(res.data.total || 0);
      })
      .catch(() => {
        if (active) setDocs([]);
      })
      .finally(() => {
        if (active) setDocsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, page, liveVersion]);

  const totalPages = Math.max(1, Math.ceil(total / DOCUMENTS_PER_PAGE));

  const goToPage = (nextPage) => {
    setPage(Math.min(Math.max(1, nextPage), totalPages));
  };

  const follow = async () => {
    if (!user) return;
    if (!user.email_verified) {
      toast.error(t("author.verifyToFollow"));
      return;
    }
    setFollowingBusy(true);
    try {
      const res = await toggleFollow(id);
      setAuthor((current) => ({
        ...current,
        is_following: res.data.following,
        follower_count: res.data.follower_count
      }));
      toast.success(res.data.following ? t("author.followed") : t("author.unfollowed"));
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("author.followError"));
    } finally {
      setFollowingBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
        <div className={DOCS_GRID}>
          {Array.from({ length: 10 }).map((_, index) => (
            <SkeletonCard key={index} />
          ))}
        </div>
      </div>
    );
  }

  if (!author) {
    return <EmptyState message={t("author.notFound")} icon={FileText} />;
  }

  const docCountLabel = t(author.document_count > 1 ? "author.docCount_plural" : "author.docCount");
  const followerCountLabel = t(author.follower_count > 1 ? "author.followers_plural" : "author.followers");
  const isSeller = Boolean(author.is_seller);

  return (
    <div className="space-y-4">
      <PageBackLink to="/documents" label={t("document.backToCatalog")} />
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="h-1 bg-gradient-to-r from-teal-700 via-emerald-600 to-teal-600" aria-hidden="true" />
        <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-teal-50 text-lg font-bold text-teal-700 ring-1 ring-teal-100 dark:bg-teal-950/40 dark:text-teal-300 dark:ring-teal-900/60 sm:h-16 sm:w-16 sm:text-xl">
              {author.avatar_url ? (
                <img
                  src={author.avatar_url}
                  alt={t("author.profilePhotoAlt", { name: author.display_name })}
                  className="h-full w-full object-cover"
                />
              ) : (
                (author.display_name || "?").charAt(0).toUpperCase()
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-teal-700 dark:text-teal-300">
                {isSeller ? t("author.profileLabelSeller") : t("author.profileLabel")}
              </p>
              <h1 className="flex items-center gap-2 truncate text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-2xl">
                {author.display_name}
                {author.verified_badge && (
                  <BadgeCheck className="h-5 w-5 shrink-0 text-teal-600 dark:text-teal-400" aria-label={t("document.verifiedAuthor")} title={t("document.verifiedAuthor")} />
                )}
              </h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  {author.document_count} {docCountLabel}
                </span>
                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                <span>
                  {author.follower_count} {followerCountLabel}
                </span>
                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("author.memberSince", { date: formatDate(author.created_at) })}
                </span>
                {isSeller && (
                  <>
                    <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-300">
                      <Store className="h-3.5 w-3.5" aria-hidden="true" />
                      {author.seller_since
                        ? t("author.sellerSince", { date: formatDate(author.seller_since) })
                        : t("author.profileLabelSeller")}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="shrink-0">
            {author.is_self ? (
              <Link
                to="/profile"
                className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 sm:w-auto"
              >
                {t("author.myProfile")}
              </Link>
            ) : user ? (
              <button
                type="button"
                onClick={follow}
                disabled={followingBusy || !user.email_verified}
                aria-pressed={author.is_following}
                className={`inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto ${
                  author.is_following
                    ? "border border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-200 dark:hover:bg-teal-900/40"
                    : "bg-teal-700 text-white hover:bg-teal-800"
                }`}
              >
                {author.is_following ? <UserCheck className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                {author.is_following ? t("author.following") : t("author.follow")}
              </button>
            ) : (
              <Link
                to="/login"
                className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-teal-800 sm:w-auto"
              >
                <UserPlus className="h-4 w-4" />
                {t("author.loginToFollow")}
              </Link>
            )}
          </div>
        </div>
      </section>

      <section aria-labelledby="author-publications" className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2
            id="author-publications"
            className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100"
          >
            {t("author.publications")}
          </h2>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {total} {t(total > 1 ? "author.docCount_plural" : "author.docCount")}
          </span>
        </div>

        {docsLoading ? (
          <div className={DOCS_GRID}>
            {Array.from({ length: 10 }).map((_, index) => (
              <SkeletonCard key={index} />
            ))}
          </div>
        ) : docs.length === 0 ? (
          <EmptyState message={t("author.noPublicDocs")} icon={FileText} />
        ) : (
          <div className={DOCS_GRID}>
            {docs.map((doc) => (
              <DocumentCard key={doc.id} doc={doc} />
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <div className="pt-3">
            <Pagination page={page} totalPages={totalPages} onPageChange={goToPage} />
          </div>
        )}
      </section>
    </div>
  );
}
