import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Download, ExternalLink, FileText, Lock, X } from "lucide-react";
import { fetchDocumentViewBlob } from "../../api/documents";
import { useAuth } from "../../context/AuthContext";
import { formatCategoryName, getCategoryColor } from "../../utils/document";
import { formatDate, formatSize } from "../../utils/format";
import PdfPreview from "./PdfPreview";
import SimplePreview, { supportsSimplePreview } from "./SimplePreview";

function PreviewContent({ mimeType, url, title, compact }) {
  const { t } = useTranslation();
  if (mimeType === "application/pdf") {
    return <PdfPreview src={url} title={title} compact={compact} />;
  }
  if (mimeType?.startsWith("image/")) {
    return <img src={url} alt={t("document.previewFrameTitle")} className="h-full w-full object-contain" />;
  }
  if (mimeType?.startsWith("video/")) {
    return <video src={url} controls className="h-full w-full object-contain" />;
  }
  if (mimeType?.startsWith("audio/")) {
    return <audio src={url} controls className="w-full" />;
  }
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-sm text-gray-500 dark:text-slate-400">
      <FileText className="h-10 w-10" />
      <p>{t("document.previewUnsupported")}</p>
    </div>
  );
}

export default function QuickPreviewModal({ doc, onClose }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [blobUrl, setBlobUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState(false);
  const canFetchFull = Boolean(user?.email_verified);
  const isPublic = doc.visibility === "public";
  const simplePreview = supportsSimplePreview(doc.mime_type, doc.original_filename);

  useEffect(() => {
    if (!canFetchFull || simplePreview) return;
    let active = true;
    let url = null;
    setBlobUrl(null);
    setLoading(true);
    setSlow(false);
    setError(false);
    const slowTimer = setTimeout(() => {
      if (!active) return;
      setSlow(true);
      setLoading(false);
    }, 12000);
    fetchDocumentViewBlob(doc.id)
      .then((response) => {
        if (!active) return;
        url = URL.createObjectURL(response.data);
        setBlobUrl(url);
        setSlow(false);
        setError(false);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        clearTimeout(slowTimer);
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      clearTimeout(slowTimer);
      if (url) URL.revokeObjectURL(url);
    };
  }, [doc.id, canFetchFull, simplePreview]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center overflow-hidden p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={t("document.quickPreviewAria", { title: doc.title })}
    >
      <button
        type="button"
        aria-label={t("document.closePreview")}
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-slate-950/70 backdrop-blur-sm"
      />

      <div className="relative flex max-h-[92vh] w-full min-w-0 max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-white shadow-2xl dark:bg-slate-900">
        <header className="flex items-start gap-3 border-b border-gray-100 px-4 py-3 dark:border-slate-700 sm:px-5">
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium text-white ${getCategoryColor(doc.category)}`}>
                {doc.category ? formatCategoryName(doc.category, t) : t("document.fallback")}
              </span>
              {doc.visibility === "private" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-gray-900/80 px-2.5 py-0.5 text-[11px] font-medium text-white">
                  <Lock className="h-3 w-3" />
                  {t("common.private")}
                </span>
              )}
            </div>
            <h2 className="truncate text-base font-semibold text-gray-900 dark:text-slate-100 sm:text-lg">{doc.title}</h2>
            <p className="truncate text-xs text-gray-500 dark:text-slate-400">
              {doc.author_name}
              {doc.size_bytes ? ` · ${formatSize(doc.size_bytes)}` : ""}
              {doc.created_at ? ` · ${formatDate(doc.created_at)}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="rounded-lg p-2 text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="relative min-h-[240px] min-w-0 flex-1 overflow-hidden bg-gray-50 dark:bg-slate-950">
          {simplePreview && canFetchFull ? (
            <div className="h-[58vh] max-h-[640px] min-h-0 min-w-0">
              <SimplePreview doc={doc} enabled={canFetchFull} compact />
            </div>
          ) : blobUrl ? (
            <div className="h-[58vh] max-h-[640px] min-h-0 min-w-0">
              <PreviewContent mimeType={doc.mime_type} url={blobUrl} title={doc.title} compact />
            </div>
          ) : (
            <div className="relative h-[46vh] max-h-[520px] min-h-[220px]">
              {doc.thumbnail ? (
                <img src={doc.thumbnail} alt={doc.title} className="h-full w-full object-cover object-top" />
              ) : (
                <div className="flex h-full items-center justify-center bg-gradient-to-br from-gray-900 via-gray-800 to-teal-900">
                  <FileText className="h-12 w-12 text-white/70" />
                </div>
              )}

              {!canFetchFull ? (
                isPublic ? (
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-transparent p-4 sm:p-5">
                    <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-sm text-white/90">
                        {doc.thumbnail
                          ? t("document.previewFirstPageLogin")
                          : t("document.previewLogin")}
                      </p>
                      <Link
                        to={user ? "/verify-email" : "/login"}
                        onClick={onClose}
                        className="shrink-0 rounded-lg bg-teal-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-teal-600"
                      >
                        {user ? t("document.verifyEmailBtn") : t("common.login")}
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/70 px-6 text-center backdrop-blur-sm">
                    <Lock className="h-8 w-8 text-white/80" />
                    <p className="max-w-sm text-sm text-white/90">
                      {user
                        ? t("document.verifyEmailToPreview")
                        : t("document.loginVerifiedToPreview")}
                    </p>
                    <Link
                      to={user ? "/verify-email" : "/login"}
                      onClick={onClose}
                      className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-teal-600"
                    >
                      {user ? t("document.verifyEmailBtn") : t("common.login")}
                    </Link>
                  </div>
                )
              ) : loading && !slow ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/40 backdrop-blur-[1px]">
                  <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/70 border-t-transparent" />
                  <p className="text-xs text-white/90">{t("document.loadingFullPreview")}</p>
                </div>
              ) : slow || error ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/70 px-6 text-center backdrop-blur-sm">
                  <FileText className="h-8 w-8 text-white/80" />
                  <p className="max-w-sm text-sm text-white/90">
                    {slow
                      ? t("document.previewSlow")
                      : t("document.previewError")}
                  </p>
                  <Link
                    to={`/documents/${doc.id}`}
                    onClick={onClose}
                    className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-teal-600"
                  >
                    {t("document.openDocument")}
                  </Link>
                </div>
              ) : null}
            </div>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-4 py-3 dark:border-slate-700 sm:px-5">
          <p className="truncate text-xs text-gray-500 dark:text-slate-400">
            {doc.description || t("document.noDescriptionProvided")}
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <Link
              to={`/documents/${doc.id}`}
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ExternalLink className="h-4 w-4" />
              {t("document.fullDetails")}
            </Link>
            <Link
              to={`/documents/${doc.id}`}
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-teal-700"
            >
              <Download className="h-4 w-4" />
              {t("common.open")}
            </Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
