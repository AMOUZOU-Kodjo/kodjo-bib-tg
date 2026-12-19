import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Download } from "lucide-react";
import { getMyDownloads } from "../api/users";
import { DocumentCard } from "../components/documents/DocumentCard";
import useSeo from "../hooks/useSeo";
import { SkeletonCard, Pagination } from "../components/ui";
import { DOCUMENTS_PER_PAGE } from "../utils/pagination";
import { useLiveVersion } from "../context/LiveUpdatesContext";

export default function MyDownloads() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [downloads, setDownloads] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const liveVersion = useLiveVersion(["downloads", "documents"]);

  useSeo({
    title: t("downloads.title"),
    description: t("downloads.seoDesc"),
    url: `${window.location.origin}/downloads`,
    noIndex: true
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    getMyDownloads({ page, limit: DOCUMENTS_PER_PAGE })
      .then((res) => {
        if (!active) return;
        const data = res.data?.downloads || [];
        setDownloads(Array.isArray(data) ? data : []);
        setTotal(res.data?.total ?? (Array.isArray(data) ? data.length : 0));
      })
      .catch((err) => {
        if (!active) return;
        if (err.response?.status === 401) {
          navigate("/login?next=/downloads");
          return;
        }
        setError(err.response?.data?.error?.message || t("downloads.error"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [navigate, t, page, liveVersion]);

  const totalPages = Math.max(1, Math.ceil(total / DOCUMENTS_PER_PAGE));
  const goToPage = (nextPage) => {
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="space-y-4">
      <header className="space-y-1">
        <div className="flex items-center gap-2">
          <Download className="h-5 w-5 text-teal-600 dark:text-teal-400" />
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 sm:text-3xl">{t("downloads.title")}</h1>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400 sm:text-sm">
          {t("downloads.desc")}
        </p>
      </header>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 min-[360px]:grid-cols-2 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 xl:grid-cols-6">
          {Array.from({ length: 12 }).map((_, index) => (
            <SkeletonCard key={index} />
          ))}
        </div>
      ) : downloads.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <Download className="mb-3 h-10 w-10 text-slate-400 dark:text-slate-500" />
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{t("downloads.emptyTitle")}</h2>
          <p className="mt-1 max-w-md text-sm text-slate-600 dark:text-slate-400">
            {t("downloads.emptyDesc")}
          </p>
          <Link
            to="/documents"
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800"
          >
            {t("home.secondaryCta")}
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 min-[360px]:grid-cols-2 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 xl:grid-cols-6">
          {downloads.map((doc) => (
            <DocumentCard key={doc.id} doc={doc} />
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="mt-6">
          <Pagination page={page} totalPages={totalPages} onPageChange={goToPage} />
        </div>
      )}
    </div>
  );
}
