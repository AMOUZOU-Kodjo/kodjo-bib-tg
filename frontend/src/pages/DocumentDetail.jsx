import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useParams, Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  getDocument, getDocumentRecommendations, viewDocument, downloadDocument, likeDocument,
  fetchDocumentViewBlob, getDocumentShareLink, createDocumentShareLink,
  toggleFavorite, purchaseDocument, getDocumentPurchaseStatus
} from "../api/documents";
import { summarizeDocument, translateText } from "../api/ai";
import { useAuth } from "../context/AuthContext";
import toast from "react-hot-toast";
import { FileText, Heart, Eye, Download, Calendar, User, Share2, Mail, Lock, Shield, Bookmark, AlignLeft, Loader2, Languages, MessageCircle, CreditCard, ChevronRight, ChevronDown, Tag } from "lucide-react";
import { formatSize, formatDate } from "../utils/format";
import { PageBackLink, ReadingProgress } from "../components/ui";
import ContactModal from "../components/contact/ContactModal";
import CommentsSection from "../components/comments/CommentsSection";
import { DocumentCard } from "../components/documents/DocumentCard";
import SimplePreview, { supportsSimplePreview } from "../components/documents/SimplePreview";
import WhatsAppPublishButton from "../components/documents/WhatsAppPublishButton";
import ReportModal from "../components/reports/ReportModal";
import ShareModal from "../components/documents/ShareModal";
import { getCategoryColor, formatCategoryName, formatDocumentTitle } from "../utils/document";
import useSeo from "../hooks/useSeo";
import useDialog from "../hooks/useDialog";
import { getPublicShareUrl } from "../api/share";
import { SALES_ENABLED } from "../config/features";
import { useLiveVersion } from "../context/LiveUpdatesContext";

const PdfPreview = lazy(() => import("../components/documents/PdfPreview"));

// Au-delà de cette taille, on évite de télécharger tout le fichier à l'ouverture
// de la page : l'aperçu est chargé explicitement, avec un délai plus long.
const LARGE_PREVIEW_BYTES = 20 * 1024 * 1024;

export default function DocumentDetail() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [doc, setDoc] = useState(null);
  const [loading, setLoading] = useState(true);
  const [related, setRelated] = useState([]);
  const [showPreview, setShowPreview] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewBlob, setPreviewBlob] = useState(null);
  const [previewMediaUrl, setPreviewMediaUrl] = useState(null);
  const previewMediaUrlRef = useRef(null);
  const [contactOpen, setContactOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareExpiry, setShareExpiry] = useState("30d");
  const [thumbnailFailed, setThumbnailFailed] = useState(false);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const creditsDialogRef = useDialog(() => setCreditsOpen(false), creditsOpen);
  const [summary, setSummary] = useState("");
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [translation, setTranslation] = useState("");
  const [translationLang, setTranslationLang] = useState("");
  const [translationLoading, setTranslationLoading] = useState(false);
  const [purchased, setPurchased] = useState(false);
  const [purchasing, setPurchasing] = useState(false);
  const autoPreviewDocRef = useRef(null);
  const liveVersionRef = useRef(0);
  const documentsVersion = useLiveVersion("documents");
  const { user, setUser } = useAuth();
  const simplePreviewDoc = supportsSimplePreview(doc?.mime_type, doc?.original_filename);

  const setMediaPreviewUrl = useCallback((url) => {
    if (previewMediaUrlRef.current) URL.revokeObjectURL(previewMediaUrlRef.current);
    previewMediaUrlRef.current = url;
    setPreviewMediaUrl(url);
  }, []);

  const seoOrigin = typeof window !== "undefined" ? window.location.origin : "https://biblio-archivia.me";
  const displayTitle = doc ? formatDocumentTitle(doc.title, t) : "";
  useSeo({
    title: doc ? displayTitle : t("document.seoTitleFallback"),
    description: doc?.description || (doc ? t("document.seoDesc", { title: displayTitle }) : t("document.seoDescFallback")),
    url: doc ? `${seoOrigin}/documents/${doc.id}` : undefined,
    type: "article",
    noIndex: doc?.visibility === "private",
    jsonLd: doc ? {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "DigitalDocument",
          "name": displayTitle,
          "description": doc.description || undefined,
          "image": doc.thumbnail || undefined,
          "url": `${seoOrigin}/documents/${doc.id}`,
          "datePublished": doc.created_at,
          "dateModified": doc.created_at,
          "author": { "@type": "Person", "name": doc.author_name || "Auteur inconnu" },
          "publisher": {
            "@type": "Organization",
            "name": "Archivia",
            "logo": { "@type": "ImageObject", "url": `${seoOrigin}/logo.png` }
          },
          "encodingFormat": doc.mime_type || undefined,
          "contentSize": doc.size_bytes || undefined,
          "inLanguage": "fr"
        },
        {
          "@type": "BreadcrumbList",
          "itemListElement": [
            { "@type": "ListItem", "position": 1, "name": "Accueil", "item": `${seoOrigin}/` },
            { "@type": "ListItem", "position": 2, "name": "Documents", "item": `${seoOrigin}/documents` },
            ...(doc.category ? [{
              "@type": "ListItem",
              "position": 3,
              "name": doc.category,
              "item": `${seoOrigin}/documents?category=${encodeURIComponent(doc.category_slug || doc.category)}`
            }] : []),
            {
              "@type": "ListItem",
              "position": doc.category ? 4 : 3,
              "name": displayTitle,
              "item": `${seoOrigin}/documents/${doc.id}`
            }
          ]
        }
      ]
    } : null
  });

  useEffect(() => {
    setLoading(true);
    setShowPreview(false);
    setPreviewLoading(false);
    autoPreviewDocRef.current = null;
    setThumbnailFailed(false);
    setDescriptionExpanded(false);
    setShareOpen(false);
    setReportOpen(false);
    setCreditsOpen(false);
    setSummary("");
    setSummaryLoading(false);
    setTranslation("");
    setTranslationLang("");
    setTranslationLoading(false);
    setPreviewBlob(null);
    setMediaPreviewUrl(null);
    getDocument(id)
      .then((res) => {
        setDoc(res.data.document);
        getDocumentRecommendations(id, { limit: 5 })
          .then((r) => {
            setRelated((r.data.documents || []).filter((d) => d.id !== id).slice(0, 5));
          })
          .catch(() => setRelated([]));
      })
      .catch(() => toast.error(t("document.notFoundToast")))
      .finally(() => setLoading(false));
    viewDocument(id).catch(() => {});
  }, [id, setMediaPreviewUrl]);

  useEffect(() => {
    if (liveVersionRef.current === documentsVersion) return undefined;
    liveVersionRef.current = documentsVersion;
    let active = true;
    getDocument(id)
      .then((res) => {
        if (active) setDoc(res.data.document);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [id, documentsVersion]);

  useEffect(() => () => {
    if (previewMediaUrlRef.current) URL.revokeObjectURL(previewMediaUrlRef.current);
  }, []);

  useEffect(() => {
    if (!previewLoading) return;
    const timer = setTimeout(() => setPreviewLoading(false), 15000);
    return () => clearTimeout(timer);
  }, [previewLoading]);

  const promptLogin = useCallback((message) => {
    toast.error(message);
    navigate("/login", { state: { from: location } });
  }, [navigate, location]);

  const loadPreview = useCallback(async () => {
    if (!user) {
      promptLogin(t("document.loginToPreview"));
      return;
    }
    if (!user.email_verified) {
      toast.error(t("document.verifyToPreview"));
      return;
    }
    if (simplePreviewDoc) {
      setPreviewLoading(false);
      setShowPreview(true);
      return;
    }
    setPreviewBlob(null);
    setPreviewLoading(true);
    setShowPreview(true);
    try {
      const res = await fetchDocumentViewBlob(id);
      setPreviewBlob(res.data);
      const isPdf = doc?.mime_type === "application/pdf" || doc?.original_filename?.toLowerCase().endsWith(".pdf");
      // Les PDF sont lus directement depuis les octets : aucune URL de fichier
      // n'est exposée. Les autres médias ont besoin d'une URL interne.
      setMediaPreviewUrl(isPdf ? null : URL.createObjectURL(res.data));
    } catch (err) {
      const timedOut = err.code === "ECONNABORTED" || !err.response;
      toast.error(timedOut ? t("document.previewTimeout") : err.response?.data?.error?.message || t("document.previewLoadError"));
      setShowPreview(false);
    } finally {
      setPreviewLoading(false);
    }
  }, [doc?.mime_type, doc?.original_filename, id, promptLogin, setMediaPreviewUrl, simplePreviewDoc, t, user]);

  const previewAction = () => {
    if (!user) {
      promptLogin(t("document.loginToPreview"));
      return;
    }
    if (!user.email_verified) {
      navigate("/verify-email");
      return;
    }
    loadPreview();
  };

  useEffect(() => {
    const paid = SALES_ENABLED && Number(doc?.price) > 0;
    if (!doc?.id || !user || !paid) {
      setPurchased(false);
      return;
    }
    let active = true;
    getDocumentPurchaseStatus(doc.id)
      .then((res) => {
        if (active) setPurchased(Boolean(res.data?.purchased));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [doc?.id, user?.id]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("provider") !== "saspay") return;
    let active = true;
    let attempts = 0;
    const poll = async () => {
      if (!active) return;
      attempts += 1;
      try {
        const res = await getDocumentPurchaseStatus(id);
        if (res.data?.purchased) {
          setPurchased(true);
          return;
        }
      } catch {}
      if (attempts < 10) window.setTimeout(poll, 2000);
    };
    poll();
    return () => {
      active = false;
    };
  }, [location.search, id]);

  useEffect(() => {
    if (!doc?.id || !user?.email_verified) return;
    if (Number(doc.size_bytes) > LARGE_PREVIEW_BYTES) return;
    const previewKey = `${doc.id}:${user.id || "anon"}`;
    if (autoPreviewDocRef.current === previewKey) return;
    autoPreviewDocRef.current = previewKey;
    loadPreview();
  }, [doc?.id, doc?.size_bytes, loadPreview, user?.email_verified, user?.id]);

  const download = async () => {
    if (isPaid && !doc.isOwner && user?.role !== "admin" && !purchased) {
      toast.error(t("document.paidDownloadBlocked"));
      return;
    }
    if (!user) {
      promptLogin(t("document.loginToDownload"));
      return;
    }
    try {
      const res = await downloadDocument(id);
      if (typeof res.data.credits === "number") {
        setUser((current) => (current
          ? {
            ...current,
            credits: res.data.credits,
            ...(typeof res.data.paid_credits === "number" ? { paid_credits: res.data.paid_credits } : {})
          }
          : current));
      }
      const link = document.createElement("a");
      link.href = res.data.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success(res.data.charged ? t("document.downloadCharged") : t("document.downloadStarted"));
    } catch (err) {
      if (err.response?.data?.error?.code === "INSUFFICIENT_CREDITS") {
        setCreditsOpen(true);
      } else {
        toast.error(err.response?.data?.error?.message || t("document.downloadError"));
      }
    }
  };

  const like = async () => {
    if (!user) {
      promptLogin(t("document.loginToLike"));
      return;
    }
    const previous = { likedByMe: doc.likedByMe, like_count: doc.like_count || 0 };
    const optimistic = !previous.likedByMe;
    setDoc((d) => ({ ...d, likedByMe: optimistic, like_count: Math.max(0, (d.like_count || 0) + (optimistic ? 1 : -1)) }));
    try {
      const res = await likeDocument(id);
      setDoc((d) => ({ ...d, likedByMe: res.data.liked, like_count: Math.max(0, previous.like_count + (res.data.liked ? 1 : 0) - (previous.likedByMe ? 1 : 0)) }));
    } catch (err) {
      setDoc((d) => ({ ...d, ...previous }));
      toast.error(err.response?.data?.error?.message || t("document.likeError"));
    }
  };

  const favorite = async () => {
    if (!user) {
      promptLogin(t("document.loginToFavorite"));
      return;
    }
    try {
      const res = await toggleFavorite(id);
      setDoc((d) => ({ ...d, favoritedByMe: res.data.favorited }));
      toast.success(res.data.favorited ? t("document.favAdded") : t("document.favRemoved"));
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("document.favError"));
    }
  };

  const handleSummarize = async () => {
    if (summary || summaryLoading) return;
    setSummaryLoading(true);
    try {
      const res = await summarizeDocument({
        title: doc?.title,
        description: doc?.description,
        category: doc?.category,
        filename: doc?.original_filename
      });
      setSummary(res.data?.summary || "");
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("document.summaryError"));
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleTranslate = async (target) => {
    const source = summary || doc?.description || doc?.title || "";
    if (!source.trim()) return;
    if (translationLoading || (translation && translationLang === target)) return;
    setTranslationLoading(true);
    try {
      const res = await translateText({ text: source, target });
      setTranslation(res.data?.translation || "");
      setTranslationLang(target);
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("document.translateError"));
    } finally {
      setTranslationLoading(false);
    }
  };

  const openReport = () => {
    if (!user) {
      promptLogin(t("document.loginToReport"));
      return;
    }
    if (!user.email_verified) {
      toast.error(t("document.verifyToReport"));
      return;
    }
    setReportOpen(true);
  };

  const share = async () => {
    if (doc.visibility === "public") {
      try {
        await navigator.clipboard.writeText(getPublicShareUrl(doc.id));
        toast.success(t("share.copied"));
      } catch {
        toast.error(t("share.copyError"));
      }
      return;
    }
    if (!user) {
      promptLogin(t("document.loginToShare"));
      return;
    }
    if (!user.email_verified) {
      toast.error(t("document.verifyToShare"));
      return;
    }
    try {
      const res = doc.shareEnabled
        ? await getDocumentShareLink(doc.id, shareExpiry)
        : await createDocumentShareLink(doc.id, { expiresIn: shareExpiry });
      const shareUrl = res?.data?.url || window.location.href;
      if (res?.data?.url) {
        setDoc((current) => ({ ...current, shareEnabled: true }));
      }
      await navigator.clipboard.writeText(shareUrl);
      toast.success(t("share.copied"));
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("share.copyError"));
    }
  };

  const openContact = () => {
    if (!user) {
      promptLogin(t("document.loginToContact"));
      return;
    }
    if (!user.email_verified) {
      toast.error(t("document.verifyToContact"));
      return;
    }
    setContactOpen(true);
  };

  const hasPreviewContent = showPreview && Boolean(previewBlob || previewMediaUrl);
  const previewSrc = showPreview ? previewMediaUrl : null;

  if (loading) {
    return (
      <div className="py-8" aria-busy="true" aria-label={t("common.loading")}>
        <div className="animate-pulse">
          <div className="h-4 w-64 max-w-full rounded bg-slate-200 dark:bg-slate-700" />
          <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-8">
            <div className="h-72 rounded-2xl bg-slate-200 dark:bg-slate-700" />
            <div className="space-y-4">
              <div className="h-10 w-3/4 rounded-lg bg-slate-200 dark:bg-slate-700" />
              <div className="h-64 rounded-2xl bg-slate-200 dark:bg-slate-700" />
              <div className="h-40 rounded-2xl bg-slate-200 dark:bg-slate-700" />
            </div>
          </div>
        </div>
      </div>
    );
  }
  if (!doc) {
    return (
      <div className="mx-auto max-w-xl py-20 text-center">
        <FileText className="mx-auto h-12 w-12 text-slate-300 dark:text-slate-600" aria-hidden="true" />
        <h1 className="mt-4 text-xl font-semibold text-slate-900 dark:text-slate-100">{t("document.notFound")}</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t("document.notFoundToast")}</p>
        <Link to="/documents" className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800">
          {t("document.backToCatalog")}
        </Link>
      </div>
    );
  }

  const isAdmin = user?.role === "admin" && !doc.isOwner;
  const showViewCount = doc.visibility !== "private" && !doc.isOwner;
  const isPdfDoc = doc.mime_type === "application/pdf" || doc.original_filename?.toLowerCase().endsWith(".pdf");
  const isPaid = SALES_ENABLED && Number(doc.price) > 0;
  const canDownloadPaid = !isPaid || doc.isOwner || user?.role === "admin" || purchased;
  const isLargeDoc = Number(doc.size_bytes) > LARGE_PREVIEW_BYTES;
  const previewLabel = !user
    ? t("document.loginToPreview")
    : !user.email_verified
      ? t("document.verifyEmailBtn")
      : isLargeDoc
        ? t("document.loadLargePreview", { size: formatSize(doc.size_bytes) })
        : t("document.loadPreview");

  return (
    <div className="py-4 sm:py-8">
      <ReadingProgress />

      <PageBackLink to="/documents" label={t("document.backToCatalog")} className="mb-3 sm:hidden" />

      <nav aria-label={t("legal.breadcrumb")} className="mb-4 hidden flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 sm:mb-6 sm:flex sm:text-sm">
        <Link to="/" className="inline-flex min-h-11 items-center py-1 transition-colors hover:text-slate-900 dark:hover:text-slate-200">{t("nav.home")}</Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <Link to="/documents" className="inline-flex min-h-11 items-center py-1 transition-colors hover:text-slate-900 dark:hover:text-slate-200">{t("nav.catalog")}</Link>
        {doc.category && (
          <>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <Link to={`/documents?category=${encodeURIComponent(doc.category_slug || doc.category)}`} className="inline-flex min-h-11 items-center py-1 transition-colors hover:text-slate-900 dark:hover:text-slate-200">{formatCategoryName(doc.category, t)}</Link>
          </>
        )}
        <ChevronRight className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span className="line-clamp-1 font-medium text-slate-900 dark:text-slate-200">{displayTitle}</span>
      </nav>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-8">
        <aside className="order-2 lg:order-1">
          <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-5 lg:sticky lg:top-24">
            {canDownloadPaid ? (
              <button onClick={download} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-6 py-3 font-semibold text-white transition-colors hover:bg-teal-800">
                <Download className="h-5 w-5" />
                {user ? t("common.download") : t("document.loginToDownload")}
              </button>
            ) : isPaid && user && !user?.email_verified ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-center text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                {t("document.verifyEmail")}
              </div>
            ) : isPaid ? (
              <button
                onClick={async () => {
                  setPurchasing(true);
                  try {
                    const res = await purchaseDocument(id, { method: "checkout" });
                    if (res.data.checkoutUrl) window.location.assign(res.data.checkoutUrl);
                    else toast.success(t("creditsPage.checkoutReady"));
                  } catch (err) {
                    toast.error(err.response?.data?.error?.message || t("creditsPage.checkoutError"));
                  } finally {
                    setPurchasing(false);
                  }
                }}
                disabled={purchasing}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-6 py-3 font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-50"
              >
                <CreditCard className="h-5 w-5" />
                {purchasing ? t("common.loading") : `${t("document.order")} · ${Number(doc.price).toLocaleString("fr-FR")} FCFA`}
              </button>
            ) : doc.seller_whatsapp ? (
              <a
                href={`https://wa.me/${String(doc.seller_whatsapp).replace(/[^0-9]/g, "")}?text=${encodeURIComponent(`Bonjour, je suis intéressé par "${displayTitle}" au prix de ${Number(doc.price).toLocaleString("fr-FR")} FCFA.\nAperçu: ${getPublicShareUrl(doc.id)}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0b7a52] px-6 py-3 font-semibold text-white transition-colors hover:bg-[#096b48]"
              >
                <MessageCircle className="h-5 w-5" />
                {t("document.order")}
              </a>
            ) : (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-center text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                {t("document.paidDownloadBlocked")}
              </div>
            )}

            <button
              onClick={previewAction}
              disabled={previewLoading}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-teal-200 bg-white px-6 py-2.5 font-medium text-teal-700 transition-colors hover:bg-teal-50 disabled:opacity-50 dark:border-teal-800 dark:bg-slate-800 dark:text-teal-300 dark:hover:bg-slate-900"
            >
              <FileText className="h-4 w-4" />
              {previewLoading ? t("common.loading") : showPreview ? t("document.refreshPreview") : previewLabel}
            </button>

            {doc.visibility !== "public" && user?.email_verified && (
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">{t("document.shareExpiry")}</span>
                <select
                  value={shareExpiry}
                  onChange={(event) => setShareExpiry(event.target.value)}
                  className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <option value="24h">{t("document.expiry24h")}</option>
                  <option value="7d">{t("document.expiry7d")}</option>
                  <option value="30d">{t("document.expiry30d")}</option>
                </select>
                <span className="mt-1 block text-[11px] text-slate-500 dark:text-slate-400">{t("document.shareExpiryHint")}</span>
              </label>
            )}

            <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 dark:border-slate-700">
              <button
                type="button"
                onClick={like}
                aria-pressed={Boolean(doc.likedByMe)}
                className={`flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-xs font-medium transition-colors ${
                  doc.likedByMe
                    ? "border-red-200 bg-red-50 text-red-600 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
                }`}
              >
                <Heart className={`h-4 w-4 ${doc.likedByMe ? "fill-current" : ""}`} />
                <span>{t("document.actionLike")}{doc.like_count > 0 ? ` ${doc.like_count}` : ""}</span>
              </button>
              <button
                type="button"
                onClick={share}
                disabled={doc.visibility !== "public" && !user?.email_verified}
                className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
              >
                <Share2 className="h-4 w-4" />
                <span>{t("document.actionShare")}</span>
              </button>
              <button
                type="button"
                onClick={favorite}
                className={`flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-xs font-medium transition-colors ${
                  doc.favoritedByMe
                    ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
                }`}
              >
                <Bookmark className={`h-4 w-4 ${doc.favoritedByMe ? "fill-current" : ""}`} />
                <span>{t("document.actionFavorite")}</span>
              </button>
            </div>

            {!doc.isOwner && (
              <button onClick={openContact} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-teal-200 bg-white px-6 py-2.5 font-medium text-teal-700 transition-colors hover:bg-teal-50 dark:border-teal-800 dark:bg-slate-800 dark:text-teal-300 dark:hover:bg-slate-900">
                <Mail className="h-4 w-4" />
                {t("document.contactAuthor")}
              </button>
            )}

            <div className="flex flex-col items-center gap-1.5 pt-1">
              {doc.visibility === "public" && (
                <button type="button" onClick={() => setShareOpen(true)} className="text-xs text-slate-500 underline-offset-2 transition-colors hover:text-teal-700 hover:underline dark:text-slate-400">
                  {t("document.shareOnSocial")}
                </button>
              )}
              {(doc.isOwner || user?.role === "admin") && (
                <WhatsAppPublishButton doc={doc} className="flex w-full items-center justify-center gap-2 rounded-xl text-xs font-medium text-emerald-700 transition-colors disabled:cursor-not-allowed disabled:opacity-50 dark:text-emerald-300" />
              )}
              {!doc.isOwner && (
                <button type="button" onClick={openReport} className="text-xs text-slate-400 transition-colors hover:text-red-600 dark:text-slate-500">
                  {t("document.reportDocument")}
                </button>
              )}
            </div>
          </div>
        </aside>

        <main className="order-1 min-w-0 lg:order-2">
          <header className="mb-5">
            <h1 className="text-balance text-xl font-bold leading-tight text-slate-900 dark:text-slate-100 sm:text-3xl lg:text-4xl">{displayTitle}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {t("document.by")}{" "}
                <Link to={`/authors/${doc.owner_id}`} className="font-medium text-teal-700 hover:underline dark:text-teal-300">{doc.author_name}</Link>
              </p>
              {doc.visibility === "private" && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-xs font-medium text-white">
                  <Lock className="h-3 w-3" />
                  {t("document.privateDoc")}
                </span>
              )}
              {isAdmin && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 dark:border-blue-900/50 dark:bg-blue-950/40 dark:text-blue-300">
                  <Shield className="h-3 w-3" />
                  {t("document.adminView")}
                </span>
              )}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {doc.category && (
                <Link to={`/documents?category=${encodeURIComponent(doc.category_slug || doc.category)}`} className={`inline-flex min-h-11 items-center rounded-full px-3.5 py-1 text-sm text-white ${getCategoryColor(doc.category)}`}>
                  {formatCategoryName(doc.category, t)}
                </Link>
              )}
              {(doc.tags || []).map((tag) => (
                <Link
                  key={tag}
                  to={`/documents?tag=${encodeURIComponent(tag)}`}
                  className="inline-flex min-h-11 items-center rounded-full border border-slate-200 bg-white px-3.5 py-1 text-sm text-slate-700 transition-colors hover:bg-slate-50 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-teal-300"
                >
                  #{tag}
                </Link>
              ))}
            </div>
          </header>

          <section className="mb-6 overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-5 sm:px-6 sm:pt-6">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 sm:text-xl">{t("document.previewTitle")}</h2>
              {doc.size_bytes && (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {formatSize(doc.size_bytes)} · {doc.mime_type?.split("/")[1]?.toUpperCase() || "DOC"}
                </span>
              )}
            </div>
            {isLargeDoc && !showPreview && (
              <p className="mx-5 mt-3 rounded-lg border border-sky-100 bg-sky-50 px-3 py-2 text-xs text-sky-800 dark:border-sky-900/40 dark:bg-sky-950/30 dark:text-sky-200">
                {t("document.largePreviewHint", { size: formatSize(doc.size_bytes) })}
              </p>
            )}
            {showPreview && isPaid && !canDownloadPaid && (
              <p className="mx-5 mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                {t("document.previewLimited")}
              </p>
            )}
            <div className="p-5 sm:p-6">
              <div className={hasPreviewContent && isPdfDoc ? "relative" : "relative overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800"}>
                {showPreview ? (
                  <>
                    {!hasPreviewContent && !simplePreviewDoc && doc.thumbnail && (
                      <img
                        src={doc.thumbnail}
                        alt={t("document.thumbnailAlt", { title: displayTitle })}
                        width="480"
                        height="640"
                        className="h-[65vh] min-h-[380px] w-full object-cover object-top md:h-[900px]"
                      />
                    )}
                    {simplePreviewDoc ? (
                      <SimplePreview doc={doc} enabled={showPreview} />
                    ) : hasPreviewContent ? (
                      isPdfDoc ? (
                        <Suspense fallback={(
                          <div className="flex min-h-[320px] flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                            <div className="h-7 w-7 animate-spin rounded-full border-2 border-teal-600 border-t-transparent" />
                            {t("document.loadingFullPreview")}
                          </div>
                        )}>
                          <PdfPreview file={previewBlob} title={displayTitle} />
                        </Suspense>
                      ) : doc.mime_type?.startsWith("image/") ? (
                        <img
                          src={previewSrc}
                          alt={t("document.thumbnailAlt", { title: displayTitle })}
                          className="max-h-[75vh] w-full bg-slate-50 object-contain md:max-h-[900px]"
                        />
                      ) : (
                        <object
                          data={previewSrc}
                          type={doc.mime_type || "application/octet-stream"}
                          className="h-[65vh] min-h-[380px] w-full md:h-[900px]"
                          aria-label={displayTitle}
                        >
                          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                            <FileText className="h-10 w-10 text-slate-500 dark:text-slate-400" />
                            <p className="text-sm text-slate-600 dark:text-slate-400">{t("document.previewFrameError")}</p>
                          </div>
                        </object>
                      )
                    ) : null}
                  </>
                ) : (
                  <button type="button" onClick={previewAction} disabled={previewLoading} className="group relative block w-full text-left">
                    {doc.thumbnail && !thumbnailFailed ? (
                      <img
                        src={doc.thumbnail}
                        alt={t("document.thumbnailAlt", { title: displayTitle })}
                        width="480"
                        height="640"
                        className="aspect-[16/10] w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.01]"
                        decoding="async"
                        onError={() => setThumbnailFailed(true)}
                      />
                    ) : (
                      <div className="flex aspect-[16/10] flex-col items-center justify-center gap-3 bg-gradient-to-br from-slate-50 to-teal-50 text-slate-500 dark:from-slate-800 dark:to-slate-900 dark:text-slate-400">
                        <FileText className="h-12 w-12" />
                        <span className="text-sm">{t("document.clickToPreview")}</span>
                      </div>
                    )}
                    <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                    {doc.category && (
                      <span className={`pointer-events-none absolute left-4 top-4 rounded-full px-3 py-1 text-xs font-medium text-white shadow-sm ${getCategoryColor(doc.category)}`}>
                        {formatCategoryName(doc.category, t)}
                      </span>
                    )}
                    <span className="pointer-events-none absolute right-4 top-4 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-slate-900 shadow-sm">
                      {isPaid ? `${Number(doc.price).toLocaleString("fr-FR")} FCFA` : t("document.free")}
                    </span>
                    <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <span className="inline-flex items-center gap-2 rounded-full bg-white/95 px-5 py-3 text-sm font-semibold text-slate-900 shadow-lg transition-transform group-hover:scale-105">
                        <FileText className="h-4 w-4 text-teal-700" />
                        {previewLabel}
                      </span>
                    </span>
                  </button>
                )}
                {previewLoading && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/80 text-sm text-slate-600 dark:bg-slate-800/80 dark:text-slate-400" aria-live="polite">
                    <div className="h-7 w-7 animate-spin rounded-full border-2 border-teal-600 border-t-transparent" />
                    {t("document.loadingFullPreview")}
                  </div>
                )}
              </div>
            </div>
          </section>

          <section className="mb-6 rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 shadow-sm sm:p-6">
            <h2 className="mb-4 text-lg font-bold text-slate-900 dark:text-slate-100 sm:text-xl">{t("document.info")}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-50 dark:bg-teal-950/40">
                  <User className="w-5 h-5 text-teal-700 dark:text-teal-300" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm text-slate-500 dark:text-slate-400">{t("document.author")}</p>
                  <Link to={`/authors/${doc.owner_id}`} className="inline-flex min-h-11 items-center py-0.5 font-medium text-teal-700 dark:text-teal-300 break-words hover:underline">
                    {doc.author_name}
                  </Link>
                </div>
              </div>
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 dark:bg-blue-950/40">
                  <FileText className="w-5 h-5 text-blue-700 dark:text-blue-300" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm text-slate-500 dark:text-slate-400">{t("document.category")}</p>
                  <p className="font-medium text-slate-900 dark:text-slate-100">{doc.category ? formatCategoryName(doc.category, t) : "-"}</p>
                </div>
              </div>
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 dark:bg-emerald-950/40">
                  <Tag className="h-5 w-5 text-emerald-700 dark:text-emerald-300" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm text-slate-500 dark:text-slate-400">{t("document.availability")}</p>
                  <p className="font-medium text-slate-900 dark:text-slate-100">
                    {isPaid ? `${t("document.forSale")} · ${Number(doc.price).toLocaleString("fr-FR")} FCFA` : t("document.free")}
                  </p>
                </div>
              </div>
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-50 dark:bg-amber-950/40">
                  <Calendar className="h-5 w-5 text-amber-700 dark:text-amber-300" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm text-slate-500 dark:text-slate-400">{t("document.added")}</p>
                  <p className="font-medium text-slate-900 dark:text-slate-100">{formatDate(doc.created_at)}</p>
                </div>
              </div>
              {showViewCount && (
                <>
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-50 dark:bg-sky-950/40">
                      <Eye className="h-5 w-5 text-sky-700 dark:text-sky-300" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm text-slate-500 dark:text-slate-400">{t("document.viewsLabel")}</p>
                      <p className="font-medium text-slate-900 dark:text-slate-100">{doc.view_count || 0}</p>
                    </div>
                  </div>
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-50 dark:bg-teal-950/40">
                      <Download className="h-5 w-5 text-teal-700 dark:text-teal-300" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm text-slate-500 dark:text-slate-400">{t("document.downloadsLabel")}</p>
                      <p className="font-medium text-slate-900 dark:text-slate-100">{doc.download_count || 0}</p>
                    </div>
                  </div>
                </>
              )}
            </div>
          </section>

          {(doc.description || doc.title || summary || summaryLoading || translation) && (
            <section className="mb-6 rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 shadow-sm sm:p-6">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 sm:text-xl">{t("document.about")}</h2>
                <div className="flex flex-wrap items-center gap-2">
                  {!summary && !summaryLoading && (doc.description || doc.title) && (
                    <button
                      type="button"
                      onClick={handleSummarize}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-800 transition-colors hover:bg-teal-100 dark:border-teal-900/50 dark:bg-teal-950/30 dark:text-teal-200 dark:hover:bg-teal-950/50"
                    >
                      <AlignLeft className="h-3.5 w-3.5" />
                      {t("document.aiSummary")}
                    </button>
                  )}
                  {(doc.description || summary || doc.title) && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleTranslate("en")}
                        disabled={translationLoading}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        {translationLoading && translationLang !== "fr" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Languages className="h-3.5 w-3.5" />}
                        EN
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTranslate("fr")}
                        disabled={translationLoading}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        {translationLoading && translationLang === "fr" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Languages className="h-3.5 w-3.5" />}
                        FR
                      </button>
                    </>
                  )}
                </div>
              </div>
              {summaryLoading && (
                <div className="mb-3 flex items-center gap-2 text-sm text-teal-700 dark:text-teal-300">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {t("document.generatingSummary")}
                </div>
              )}
              {summary && (
                <div className="mb-4 rounded-xl border border-teal-100 bg-teal-50/70 p-4 dark:border-teal-900/40 dark:bg-teal-950/20">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-teal-700 dark:text-teal-300">{t("document.aiSummary")}</p>
                  <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">{summary}</p>
                </div>
              )}
              {translation && (
                <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/40">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">{t("document.translation", { lang: translationLang.toUpperCase() })}</p>
                  <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">{translation}</p>
                </div>
              )}
              {doc.description ? (
                <div>
                  <p className={`whitespace-pre-wrap leading-relaxed text-slate-700 dark:text-slate-300 ${descriptionExpanded ? "" : "line-clamp-5"}`}>{doc.description}</p>
                  {(doc.description || "").length > 350 && (
                    <button
                      type="button"
                      onClick={() => setDescriptionExpanded((value) => !value)}
                      className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-teal-700 transition-colors hover:underline dark:text-teal-300"
                      aria-expanded={descriptionExpanded}
                    >
                      {descriptionExpanded ? t("document.readLess") : t("document.readMore")}
                      <ChevronDown className={`h-4 w-4 transition-transform ${descriptionExpanded ? "rotate-180" : ""}`} aria-hidden="true" />
                    </button>
                  )}
                </div>
              ) : !summary && !summaryLoading ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">{t("document.noDescription")}</p>
              ) : null}
            </section>
          )}

          <div className="mt-6">
            <CommentsSection
              documentId={doc.id}
              initialCount={doc.comment_count || 0}
              isOwner={doc.isOwner}
            />
          </div>
        </main>
      </div>

      <ContactModal
        open={contactOpen}
        onClose={() => setContactOpen(false)}
        documentId={doc.id}
        documentTitle={displayTitle}
        authorName={doc.author_name}
      />

      {reportOpen && (
        <ReportModal
          documentId={doc.id}
          targetLabel={displayTitle}
          onClose={() => setReportOpen(false)}
        />
      )}

      {shareOpen && (
        <ShareModal
          url={getPublicShareUrl(doc.id)}
          title={displayTitle}
          description={doc.description}
          onClose={() => setShareOpen(false)}
        />
      )}

      {creditsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            ref={creditsDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="credits-dialog-title"
            tabIndex={-1}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl focus:outline-none dark:bg-slate-800"
          >
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300">
              <Download className="h-5 w-5" />
            </div>
            <h2 id="credits-dialog-title" className="text-lg font-semibold text-slate-900 dark:text-slate-100">{t("document.insufficientCredits")}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">
              {t("document.creditsInfo")}
            </p>
            <div className="mt-6 flex flex-col gap-2">
              <Link
                to="/credits"
                className="inline-flex items-center justify-center rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800"
              >
                {t("document.buyCredits")}
              </Link>
              <Link
                to="/upload"
                className="inline-flex items-center justify-center rounded-xl border border-teal-200 px-4 py-2.5 text-sm font-medium text-teal-700 transition-colors hover:bg-teal-50 dark:border-teal-800 dark:text-teal-300 dark:hover:bg-teal-500/10"
              >
                {t("document.uploadDocument")}
              </Link>
              <button
                type="button"
                onClick={() => setCreditsOpen(false)}
                className="inline-flex items-center justify-center rounded-xl px-4 py-2 text-sm font-medium text-slate-500 transition-colors hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-900"
              >
                {t("common.close")}
              </button>
            </div>
          </div>
        </div>
      )}

      {related.length > 0 && (
        <section>
          <h2 className="mb-5 text-lg font-bold text-slate-900 dark:text-slate-100 sm:text-xl md:text-2xl">{t("document.recommendedForYou")}</h2>
          <div className="mt-5 grid grid-cols-1 gap-4 min-[360px]:grid-cols-2 sm:gap-5 lg:grid-cols-5">
            {related.map((item) => (
              <DocumentCard key={item.id} doc={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
