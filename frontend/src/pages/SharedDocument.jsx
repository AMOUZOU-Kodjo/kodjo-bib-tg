import { useEffect, useState } from "react";
import { Link, useNavigate, useLocation, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { ArrowRight, Calendar, Compass, Copy, Download, ExternalLink, FileText, Lock, MessageCircle, ShoppingBag, User } from "lucide-react";
import { getSharedDocument, downloadSharedDocument, getSharedFileUrl, getPublicShareUrl } from "../api/share";
import { getDocumentRecommendations, getRecommendedDocuments } from "../api/documents";
import { useAuth } from "../context/AuthContext";
import { formatSize, formatDate } from "../utils/format";
import { getCategoryColor, formatCategoryName, formatDocumentTitle } from "../utils/document";
import { DocumentCard } from "../components/documents/DocumentCard";
import { PageBackLink, Spinner } from "../components/ui";
import useSeo from "../hooks/useSeo";

export default function SharedDocument() {
  const { t } = useTranslation();
  const { token } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [doc, setDoc] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [thumbnailFailed, setThumbnailFailed] = useState(false);
  const [fullPreview, setFullPreview] = useState(false);
  const displayTitle = doc ? formatDocumentTitle(doc.title, t) : "";

  useSeo({
    title: doc ? displayTitle : t("share.pageTitle"),
    description: doc?.description || (doc ? t("share.seoDesc", { title: displayTitle }) : t("share.seoDescFallback")),
    type: "article",
    noIndex: true
  });

  useEffect(() => {
    const referrer = document.createElement("meta");
    referrer.name = "referrer";
    referrer.content = "no-referrer";
    document.head.appendChild(referrer);
    return () => referrer.remove();
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setRelated([]);
    setFullPreview(false);
    setThumbnailFailed(false);
    getSharedDocument(token)
      .then((res) => {
        if (!active) return;
        const sharedDoc = res.data.document;
        setDoc(sharedDoc);
        getDocumentRecommendations(sharedDoc.id, { limit: 3 })
          .then((relatedRes) => {
            if (!active) return;
            const items = (relatedRes.data.documents || [])
              .filter((item) => item.id !== sharedDoc.id)
              .slice(0, 3);
            setRelated(items);
          })
          .catch(() => {
            // Document privé ou accès restreint : on retombe sur le flux global.
            getRecommendedDocuments({ limit: 3 })
              .then((fallbackRes) => {
                if (active) setRelated((fallbackRes.data.documents || []).slice(0, 3));
              })
              .catch(() => {
                if (active) setRelated([]);
              });
          });
      })
      .catch((err) => {
        if (!active) return;
        setError(err.response?.data?.error?.message || t("share.invalidLink"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, t]);

  const copyLink = async () => {
    try {
      const url = doc?.visibility === "public" ? getPublicShareUrl(doc.id) : window.location.href;
      await navigator.clipboard.writeText(url);
      toast.success(t("share.copied"));
    } catch {
      toast.error(t("share.copyError"));
    }
  };

  const download = async () => {
    if (!user) {
      navigate("/login", { state: { from: location } });
      return;
    }
    setDownloading(true);
    try {
      const res = await downloadSharedDocument(token);
      const link = document.createElement("a");
      link.href = res.data.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success(t("share.downloadStarted"));
    } catch (err) {
      if (err.response?.status === 401) {
        navigate("/login", { state: { from: location } });
        return;
      }
      toast.error(err.response?.data?.error?.message || t("share.downloadError"));
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return <div className="flex justify-center py-20"><Spinner size="lg" /></div>;
  }

  if (error || !doc) {
    return (
      <div className="max-w-lg mx-auto text-center py-20">
        <div className="w-14 h-14 rounded-full bg-red-50 dark:bg-red-950/40 flex items-center justify-center mx-auto mb-4">
          <Lock className="w-7 h-7 text-red-500" />
        </div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 mb-2">{t("share.unavailable")}</h1>
        <p className="text-slate-600 dark:text-slate-400 mb-6">{error || t("share.expired")}</p>
        <PageBackLink to="/" label={t("share.backHome")} className="mx-auto justify-center" />
      </div>
    );
  }

  const fileUrl = getSharedFileUrl(token);
  const canPreview = doc.mime_type === "application/pdf" || doc.mime_type?.startsWith("image/");

  return (
    <div className="mx-auto max-w-5xl">
      <PageBackLink to="/" label={t("share.backHome")} className="mb-3" />
      <div className="mx-auto mb-4 flex w-fit items-center gap-2 rounded-full bg-slate-900 px-3 py-1 text-xs font-medium text-white sm:mx-0">
        <Lock className="w-3.5 h-3.5" />
        {t("share.badge")}
      </div>

      <div className="mb-10 grid grid-cols-1 gap-6 lg:grid-cols-[320px_1fr] lg:gap-8">
        <aside>
          <div className="mx-auto mb-4 w-full max-w-[240px] overflow-hidden rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm sm:max-w-[280px] lg:max-w-none">
            <div className="relative aspect-[3/4] bg-slate-100 dark:bg-slate-800">
              {doc.thumbnail && !thumbnailFailed ? (
                <img
                  src={doc.thumbnail}
                  alt={t("document.thumbnailAlt", { title: displayTitle })}
                  width="480"
                  height="640"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                  onError={() => setThumbnailFailed(true)}
                />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 bg-gradient-to-br from-slate-50 dark:from-slate-900 via-white dark:via-slate-800 to-teal-50 dark:to-slate-900">
                  <FileText className="w-12 h-12 text-teal-700 dark:text-teal-300 mb-3" />
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 line-clamp-4">{displayTitle}</p>
                  <p className="mt-3 text-[11px] uppercase tracking-widest text-slate-500 dark:text-slate-400">{doc.original_filename?.split(".").pop() || "DOC"}</p>
                </div>
              )}
            </div>
          </div>

          {doc.canDownload === false ? (
            <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              <p className="font-semibold">{t("share.paidTitle")}</p>
              <p className="mt-1 text-xs">{t("share.paidHint")}</p>
              {doc.price != null && (
                <p className="mt-2 text-lg font-bold">{Number(doc.price).toLocaleString("fr-FR")} FCFA</p>
              )}
              <Link
                to={`/documents/${doc.id}`}
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 font-semibold text-white hover:bg-teal-800"
              >
                <ShoppingBag className="w-4 h-4" />
                {t("share.buyOnSite")}
              </Link>
              {doc.seller_whatsapp && (
                <a
                  href={`https://wa.me/${String(doc.seller_whatsapp).replace(/[^0-9]/g, "")}?text=${encodeURIComponent(`Bonjour, je suis intéressé par "${displayTitle}" au prix de ${Number(doc.price || 0).toLocaleString("fr-FR")} FCFA.\nAperçu: ${getPublicShareUrl(doc.id)}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#25D366] bg-white px-4 py-2.5 font-semibold text-emerald-700 hover:bg-[#25D366]/10 dark:bg-slate-800 dark:text-emerald-300"
                >
                  <MessageCircle className="w-4 h-4" />
                  {t("document.order")}
                </a>
              )}
            </div>
          ) : (
            <button
              onClick={download}
              disabled={downloading}
              className="w-full flex items-center justify-center gap-2 bg-teal-700 text-white px-6 py-3 rounded-xl font-medium hover:bg-teal-800 transition-colors mb-3 disabled:opacity-50"
            >
              <Download className="w-5 h-5" />
              {downloading ? t("share.preparing") : user ? t("share.download") : t("share.loginToDownload")}
            </button>
          )}
          <button
            onClick={copyLink}
            className="w-full flex items-center justify-center gap-2 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-6 py-2.5 rounded-xl font-medium hover:bg-slate-50 dark:hover:bg-slate-900 border border-slate-200 dark:border-slate-700 transition-colors"
          >
            <Copy className="w-4 h-4" />
            {t("share.copyLink")}
          </button>
          <Link
            to="/documents"
            className="mt-3 w-full flex items-center justify-center gap-2 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-6 py-2.5 rounded-xl font-medium hover:bg-slate-50 dark:hover:bg-slate-900 border border-slate-200 dark:border-slate-700 transition-colors"
          >
            <Compass className="w-4 h-4" />
            {t("share.explore")}
          </Link>

          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {t("share.warning")}
          </p>
        </aside>

        <main>
          <header className="mb-6">
            <h1 className="mb-3 text-xl font-bold text-slate-900 dark:text-slate-100 sm:text-2xl md:text-3xl lg:text-4xl">{displayTitle}</h1>
            <div className="flex flex-wrap items-center gap-3">
              {doc.category && (
                <Link
                  to={`/documents?category=${encodeURIComponent(doc.category)}`}
                  className={`px-3 py-1 rounded-full text-sm text-white transition-opacity hover:opacity-90 ${getCategoryColor(doc.category)}`}
                >
                  {formatCategoryName(doc.category, t)}
                </Link>
              )}
            </div>
          </header>

          <section className="mb-6 rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 shadow-sm sm:p-6">
            <h2 className="mb-4 text-lg font-bold text-slate-900 dark:text-slate-100 sm:text-xl">{t("share.info")}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-50 dark:bg-teal-950/40">
                  <User className="w-5 h-5 text-teal-700 dark:text-teal-300" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm text-slate-500 dark:text-slate-400">{t("share.sharedBy")}</p>
                  {doc.owner_id ? (
                    <Link to={`/authors/${doc.owner_id}`} className="font-medium text-teal-700 dark:text-teal-300 break-words hover:underline">
                      {doc.author_name}
                    </Link>
                  ) : (
                    <p className="font-medium text-slate-900 dark:text-slate-100 break-words">{doc.author_name}</p>
                  )}
                </div>
              </div>
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800">
                  <FileText className="w-5 h-5 text-slate-600 dark:text-slate-400" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm text-slate-500 dark:text-slate-400">{t("share.file")}</p>
                  <p className="font-medium text-slate-900 dark:text-slate-100 break-all">{doc.original_filename}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{formatSize(doc.size_bytes)}</p>
                </div>
              </div>
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-50 dark:bg-amber-950/40">
                  <Calendar className="w-5 h-5 text-amber-700 dark:text-amber-300" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm text-slate-500 dark:text-slate-400">{t("share.added")}</p>
                  <p className="font-medium text-slate-900 dark:text-slate-100">{formatDate(doc.created_at)}</p>
                </div>
              </div>
            </div>
            {doc.description && (
              <p className="mt-5 text-slate-700 dark:text-slate-300 whitespace-pre-line">{doc.description}</p>
            )}
          </section>

          <section className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 shadow-sm sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 sm:text-xl">{t("share.preview")}</h2>
              {canPreview && fullPreview && (
                <button
                  onClick={() => setFullPreview(false)}
                  className="text-sm font-medium text-teal-700 hover:underline dark:text-teal-300"
                >
                  {t("share.collapsePreview")}
                </button>
              )}
            </div>
            {canPreview ? (
              fullPreview ? (
                <iframe
                  src={fileUrl}
                  title={displayTitle}
                  referrerPolicy="no-referrer"
                  className="h-[60vh] min-h-[360px] w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 sm:h-[70vh]"
                />
              ) : (
                <div className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
                  {doc.thumbnail && !thumbnailFailed ? (
                    <img
                      src={doc.thumbnail}
                      alt={t("document.thumbnailAlt", { title: displayTitle })}
                      referrerPolicy="no-referrer"
                      className="h-[60vh] min-h-[360px] w-full object-cover object-top sm:h-[70vh]"
                      onError={() => setThumbnailFailed(true)}
                    />
                  ) : (
                    <div className="flex h-[40vh] min-h-[240px] flex-col items-center justify-center gap-3 px-6 text-center">
                      <FileText className="h-12 w-12 text-slate-500 dark:text-slate-400" />
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        {t("share.previewUnavailable")}
                      </p>
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-2 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-transparent p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                    <p className="text-sm text-white/90">{t("share.firstPage")}</p>
                    <button
                      onClick={() => setFullPreview(true)}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/60 bg-white/15 px-4 py-2 text-sm font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/25"
                    >
                      <ExternalLink className="h-4 w-4" />
                      {t("share.showDocument")}
                    </button>
                  </div>
                </div>
              )
            ) : (
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {t("share.noPreview")}
              </p>
            )}
          </section>
        </main>
      </div>

      {related.length > 0 && (
        <section className="mt-10">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 sm:text-xl">
              {t("share.recommendedTitle")}
            </h2>
            <Link
              to="/documents"
              className="inline-flex items-center gap-1 text-sm font-medium text-teal-700 hover:underline dark:text-teal-300"
            >
              {t("common.seeAll")}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 min-[360px]:grid-cols-2 sm:gap-5 lg:grid-cols-3">
            {related.map((item) => (
              <DocumentCard key={item.id} doc={item} />
            ))}
          </div>
        </section>
      )}

      <section className="mt-10 overflow-hidden rounded-3xl bg-gradient-to-br from-teal-700 via-teal-800 to-slate-900 p-6 text-white shadow-lg sm:p-8">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-200">Archivia</p>
            <h2 className="mt-2 text-xl font-bold sm:text-2xl">{t("share.exploreTitle")}</h2>
            <p className="mt-2 text-sm text-teal-50/80">{t("share.exploreHint")}</p>
          </div>
          <Link
            to="/documents"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-teal-800 transition-colors hover:bg-teal-50"
          >
            {t("share.explore")}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
