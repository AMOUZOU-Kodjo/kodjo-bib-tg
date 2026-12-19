import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Download, FileText, Loader2, Receipt } from "lucide-react";
import toast from "react-hot-toast";
import { getMyPurchases } from "../api/users";
import { downloadDocument } from "../api/documents";
import useSeo from "../hooks/useSeo";
import { Button, Pagination, SkeletonCard } from "../components/ui";
import { DOCUMENTS_PER_PAGE } from "../utils/pagination";
import { formatDate } from "../utils/format";
import { formatDocumentTitle } from "../utils/document";
import { useLiveVersion } from "../context/LiveUpdatesContext";

function formatAmount(value) {
  return `${new Intl.NumberFormat("fr-FR").format(Number(value) || 0)} FCFA`;
}

export default function MyPurchases() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [purchases, setPurchases] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState(null);
  const [error, setError] = useState("");
  const liveVersion = useLiveVersion(["documents", "downloads"]);

  useSeo({
    title: t("purchases.title"),
    description: t("purchases.seoDesc"),
    url: `${window.location.origin}/mes-achats`,
    noIndex: true
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getMyPurchases({ page, limit: DOCUMENTS_PER_PAGE })
      .then((res) => {
        if (!active) return;
        const data = res.data?.purchases || [];
        setPurchases(Array.isArray(data) ? data : []);
        setTotal(res.data?.total ?? (Array.isArray(data) ? data.length : 0));
      })
      .catch((err) => {
        if (!active) return;
        if (err.response?.status === 401) {
          navigate("/login?next=/mes-achats");
          return;
        }
        setError(err.response?.data?.error?.message || t("common.error"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [navigate, page, liveVersion, t]);

  const totalPages = Math.max(1, Math.ceil(total / DOCUMENTS_PER_PAGE));

  const handleDownload = async (purchase) => {
    setDownloadingId(purchase.id);
    try {
      const res = await downloadDocument(purchase.id);
      const link = document.createElement("a");
      link.href = res.data.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success(t("document.downloadStarted"));
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("common.error"));
    } finally {
      setDownloadingId(null);
    }
  };

  const goToPage = (nextPage) => {
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="space-y-4">
      <header className="space-y-1">
        <div className="flex items-center gap-2">
          <Receipt className="h-5 w-5 text-teal-600 dark:text-teal-400" />
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 sm:text-3xl">{t("purchases.title")}</h1>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400 sm:text-sm">
          {t("purchases.desc")}
        </p>
      </header>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <SkeletonCard key={index} />
          ))}
        </div>
      ) : purchases.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <Receipt className="mb-3 h-10 w-10 text-slate-400 dark:text-slate-500" />
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{t("purchases.emptyTitle")}</h2>
          <p className="mt-1 max-w-md text-sm text-slate-600 dark:text-slate-400">
            {t("purchases.emptyDesc")}
          </p>
          <Link
            to="/en-vente"
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800"
          >
            {t("purchases.browseCta")}
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {purchases.map((purchase) => {
            const status = purchase.order?.status || "approved";
            const isPaid = status === "approved";
            return (
              <article
                key={purchase.purchaseId}
                className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <div className="mb-3 flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-500/10 dark:text-teal-300">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <Link
                      to={`/documents/${purchase.id}`}
                      className="line-clamp-2 text-sm font-semibold text-slate-900 hover:text-teal-700 dark:text-slate-100 dark:hover:text-teal-300"
                    >
                      {formatDocumentTitle(purchase.title, t)}
                    </Link>
                    <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                      {purchase.author_name || t("purchases.unknownAuthor")}
                    </p>
                  </div>
                </div>

                <div className="mb-3 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                  <div className="flex items-center justify-between">
                    <span>{t("purchases.purchasedOn")}</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">{formatDate(purchase.purchasedAt)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>{t("purchases.amount")}</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">{formatAmount(purchase.order?.amount ?? purchase.price)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>{t("purchases.status")}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        isPaid
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
                          : "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"
                      }`}
                    >
                      {isPaid ? t("purchases.paid") : status}
                    </span>
                  </div>
                </div>

                <Button
                  type="button"
                  onClick={() => handleDownload(purchase)}
                  disabled={downloadingId === purchase.id || !isPaid}
                  className="mt-auto w-full"
                >
                  {downloadingId === purchase.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  {downloadingId === purchase.id ? t("purchases.downloading") : t("common.download")}
                </Button>
              </article>
            );
          })}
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
