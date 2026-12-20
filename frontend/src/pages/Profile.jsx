import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import {
  User, Mail, Shield, Coins, AlertCircle, FileText,
  Upload, X, Check, History, Copy, Globe2, Link2, Lock,
  RotateCw, Share2, Bookmark, Bell, Trash2, PenLine, Loader2,
  Camera, CheckCircle2, Settings2, Download, ShoppingBag,
  Store, ChevronDown, ChevronRight, LayoutDashboard, Home, Search, Sparkles, BookOpen,
  RotateCcw
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSiteSettings } from "../context/SiteSettingsContext";
import { useConfirm } from "../context/ConfirmContext";
import { getMyDocuments, getMyCredits, getMyFavorites, updateMyProfile, uploadMyAvatar, deleteMyAvatar, updateNotificationPreferences, deleteMyAccount, exportMyData, getMyTrash } from "../api/users";
import { getSellerDashboard } from "../api/sellers";
import { SALES_ENABLED } from "../config/features";
import { formatDocumentTitle } from "../utils/document";
import { getPushConfig, subscribePush, unsubscribePush } from "../api/notifications";
import { isNativePushAvailable } from "../push/nativePush";
import {
  updateDocument, deleteDocument, getDocumentShareLink,
  createDocumentShareLink, disableDocumentShare, restoreDocument, deleteDocumentPermanently
} from "../api/documents";
import { improveDescription } from "../api/ai";
import { formatDate } from "../utils/format";
import { Skeleton, EmptyState, Pagination, SkeletonCard, FieldError } from "../components/ui";
import { DocumentCard } from "../components/documents/DocumentCard";
import { DOCUMENTS_PER_PAGE } from "../utils/pagination";
import { findCategoryByName } from "../utils/categories";
import useCategories from "../hooks/useCategories";
import useSeo from "../hooks/useSeo";
import useDialog from "../hooks/useDialog";
import { applyServerFieldErrors } from "../utils/validation";
import { useLiveVersion } from "../context/LiveUpdatesContext";
import WorkspaceLayout from "../components/layout/WorkspaceLayout";
import RecommendationProfileForm from "../components/profile/RecommendationProfileForm";
import { logout, getMySessions, logoutOtherSessions } from "../api/auth";
import { APP_VERSION } from "../config/version";
import { buildWorkspaceGroups } from "../config/workspaceNav";

const PROFILE_TAB_IDS = ["overview", "documents", "favorites", "settings", "credits", "danger", ...(SALES_ENABLED ? ["seller"] : [])];

// Les préférences de notification sont gérées dans Paramètres. Les anciens
// liens `?tab=notifications` continuent donc à ouvrir cet onglet.
function resolveProfileTab(tab) {
  const requested = tab === "notifications" ? "settings" : tab;
  return PROFILE_TAB_IDS.includes(requested) ? requested : "overview";
}

function EditDocumentModal({ doc, onClose, onSaved }) {
  const { t } = useTranslation();
  const { categories } = useCategories();
  const dialogRef = useDialog(onClose);
  const [title, setTitle] = useState(doc.title || "");
  const [description, setDescription] = useState(doc.description || "");
  const [category, setCategory] = useState(doc.category || "");
  const [categoryId, setCategoryId] = useState(doc.category_id || "");
  const [tags, setTags] = useState((doc.tags || []).join(", "));
  const [visibility, setVisibility] = useState(doc.visibility || "public");
  const [saving, setSaving] = useState(false);
  const [improving, setImproving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const visibilityChanged = visibility !== (doc.visibility || "public");

  useEffect(() => {
    if (categoryId) return;
    const match = findCategoryByName(categories, doc.category);
    if (match) setCategoryId(match.id);
  }, [categories, doc.category, categoryId]);

  const handleImproveDescription = async () => {
    if (!description.trim()) return toast.error(t("profile.improveNeedDesc"));
    setImproving(true);
    try {
      const res = await improveDescription({
        description: description.trim(),
        title: title.trim() || doc.title,
        category: category.trim() || doc.category
      });
      setDescription(res.data?.description || description);
      toast.success(t("profile.improved"));
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("document.improveError"));
    } finally {
      setImproving(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    const tagCount = tags.split(",").map((tag) => tag.trim()).filter(Boolean).length;
    const nextErrors = {};
    if (!title.trim()) nextErrors.title = t("profile.titleRequired");
    else if (title.trim().length > 200) nextErrors.title = t("profile.titleTooLong");
    if (tagCount > 5) nextErrors.tags = t("profile.maxTags");
    if (description.trim().length > 5000) nextErrors.description = t("profile.descriptionTooLong");
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setSaving(true);
    try {
      const res = await updateDocument(doc.id, {
        title: title.trim(),
        description: description.trim(),
        category: category.trim(),
        categoryId: categoryId || null,
        tags: tags.split(",").map((tag) => tag.trim()).filter(Boolean),
        visibility
      });
      toast.success(t("profile.updated"));
      onSaved({
        id: doc.id,
        title: res.data.document.title,
        description: res.data.document.description,
        category: res.data.document.category,
        category_id: res.data.document.category_id,
        tags: res.data.document.tags || [],
        visibility: res.data.document.visibility,
        shareEnabled: res.data.document.share_enabled
      });
      onClose();
    } catch (err) {
      if (!applyServerFieldErrors(err, setFieldErrors)) {
        toast.error(err.response?.data?.error?.message || t("profile.updateError"));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-doc-modal-title"
        tabIndex={-1}
        className="relative w-full sm:max-w-lg bg-white dark:bg-slate-800 rounded-t-2xl sm:rounded-2xl shadow-2xl p-5 sm:p-6 max-h-[90dvh] overflow-y-auto focus:outline-none"
      >
        <div className="flex items-center justify-between gap-3 mb-5">
          <h2 id="edit-doc-modal-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">{t("profile.editDoc")}</h2>
          <button onClick={onClose} className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={t("common.close")}>
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="edit-title" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t("profile.docTitle")}</label>
            <input
              id="edit-title"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setFieldErrors((x) => ({ ...x, title: "" }));
              }}
              maxLength={200}
              aria-invalid={Boolean(fieldErrors.title)}
              aria-describedby={fieldErrors.title ? "edit-title-error" : undefined}
              className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-transparent"
              required
            />
            <FieldError id="edit-title-error" message={fieldErrors.title} />
          </div>
          <div>
            <label htmlFor="edit-category" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t("profile.category")}</label>
            <select
              id="edit-category"
              value={categoryId}
              onChange={(e) => {
                const nextId = e.target.value;
                const selected = categories
                  .flatMap((root) => [root, ...(root.children || [])])
                  .find((item) => String(item.id) === String(nextId));
                setCategoryId(nextId);
                setCategory(selected?.name || "");
              }}
              className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-transparent bg-white dark:bg-slate-800"
            >
              <option value="">{t("upload.selectCategory")}</option>
              {categories.map((root) => (
                <optgroup key={root.id} label={root.name}>
                  <option value={root.id}>{root.name}</option>
                  {(root.children || []).map((child) => (
                    <option key={child.id} value={child.id}>{child.name}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="edit-tags" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t("profile.tags")}</label>
            <input
              id="edit-tags"
              value={tags}
              onChange={(e) => {
                setTags(e.target.value);
                setFieldErrors((x) => ({ ...x, tags: "" }));
              }}
              maxLength={240}
              aria-invalid={Boolean(fieldErrors.tags)}
              aria-describedby={fieldErrors.tags ? "edit-tags-error" : undefined}
              className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-transparent"
              placeholder={t("upload.tagsPlaceholder")}
            />
            <FieldError id="edit-tags-error" message={fieldErrors.tags} />
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("upload.tagsHint")}</p>
          </div>
          <div>
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">{t("profile.visibility")}</span>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setVisibility("public")}
                aria-pressed={visibility === "public"}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors ${
                  visibility === "public"
                    ? "border-teal-600 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200 ring-1 ring-teal-600"
                    : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600"
                }`}
              >
                <Globe2 className="w-4 h-4" />
                {t("profile.public")}
              </button>
              <button
                type="button"
                onClick={() => setVisibility("private")}
                aria-pressed={visibility === "private"}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors ${
                  visibility === "private"
                    ? "border-teal-600 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200 ring-1 ring-teal-600"
                    : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600"
                }`}
              >
                <Lock className="w-4 h-4" />
                {t("profile.private")}
              </button>
            </div>
            {visibilityChanged && (
              <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">{t("profile.visibilityShareHint")}</p>
            )}
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="edit-description" className="block text-sm font-medium text-slate-700 dark:text-slate-300">{t("profile.description")}</label>
              <button
                type="button"
                onClick={handleImproveDescription}
                disabled={improving || saving || !description.trim()}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-teal-700 transition-colors hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-60 dark:text-teal-300 dark:hover:bg-teal-950/40"
              >
                {improving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PenLine className="h-3.5 w-3.5" />}
                {improving ? t("document.improving") : t("document.improve")}
              </button>
            </div>
            <textarea
              id="edit-description"
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setFieldErrors((x) => ({ ...x, description: "" }));
              }}
              rows={5}
              maxLength={2000}
              aria-invalid={Boolean(fieldErrors.description)}
              aria-describedby={fieldErrors.description ? "edit-description-error" : undefined}
              className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-transparent resize-y"
              placeholder={t("profile.descPlaceholder")}
            />
            <FieldError id="edit-description-error" message={fieldErrors.description} />
          </div>
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-end">
            <button type="button" onClick={onClose} className="w-full rounded-lg bg-slate-100 dark:bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 sm:w-auto">
              {t("common.cancel")}
            </button>
            <button type="submit" disabled={saving} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50 sm:w-auto">
              <Check className="w-4 h-4" />
              {saving ? t("common.loading") : t("common.save")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ShareDocumentModal({ doc, onClose, onChanged }) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const dialogRef = useDialog(onClose);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [enabled, setEnabled] = useState(Boolean(doc.shareEnabled));
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getDocumentShareLink(doc.id)
      .then((res) => {
        if (!active) return;
        setEnabled(Boolean(res.data.enabled));
        setUrl(res.data.url || "");
      })
      .catch((err) => {
        if (!active) return;
        setError(err.response?.data?.error?.message || t("profile.shareLoadError"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [doc.id]);

  const createLink = async (rotate = false) => {
    if (rotate && !(await confirm({ message: t("profile.rotateConfirm"), confirmLabel: t("common.confirm"), tone: "primary" }))) return;
    setBusy(true);
    setError("");
    try {
      const res = await createDocumentShareLink(doc.id, rotate);
      setEnabled(true);
      setUrl(res.data.url);
      onChanged({ id: doc.id, shareEnabled: true });
      toast.success(rotate ? t("profile.linkRegenerated") : t("profile.linkEnabled"));
    } catch (err) {
      const message = err.response?.data?.error?.message || t("profile.linkError");
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const revokeLink = async () => {
    if (!(await confirm({ message: t("profile.revokeConfirm"), confirmLabel: t("common.confirm") }))) return;
    setBusy(true);
    setError("");
    try {
      await disableDocumentShare(doc.id);
      setEnabled(false);
      setUrl("");
      onChanged({ id: doc.id, shareEnabled: false });
      toast.success(t("profile.linkRevoked"));
    } catch (err) {
      const message = err.response?.data?.error?.message || t("profile.revokeError");
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t("profile.copied"));
    } catch {
      toast.error(t("profile.copyError"));
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-doc-modal-title"
        tabIndex={-1}
        className="relative w-full sm:max-w-lg bg-white dark:bg-slate-800 rounded-t-2xl sm:rounded-2xl shadow-2xl p-5 sm:p-6 max-h-[90dvh] overflow-y-auto focus:outline-none"
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div className="flex min-w-0 items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-teal-50 dark:bg-teal-950/40 flex items-center justify-center shrink-0">
              <Share2 className="w-5 h-5 text-teal-700 dark:text-teal-300" />
            </div>
            <div className="min-w-0">
              <h2 id="share-doc-modal-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">{t("profile.shareDoc")}</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 line-clamp-1">{formatDocumentTitle(doc.title, t)}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={t("common.close")}>
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-4 mb-5">
          <p className="text-sm text-slate-700 dark:text-slate-300">
            {t("profile.shareWarning1")}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("profile.shareWarning2")}</p>
        </div>

        {loading ? (
          <div className="space-y-3 py-2" aria-busy="true">
            <Skeleton className="h-11 w-full rounded-xl" />
            <Skeleton className="h-11 w-full rounded-xl" />
            <Skeleton className="h-10 w-32 rounded-lg" />
          </div>
        ) : error && !url ? (
          <div className="space-y-4">
            <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
            <button onClick={() => createLink(false)} disabled={busy} className="w-full px-4 py-2.5 rounded-lg text-sm font-medium bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50">
              {t("profile.retry")}
            </button>
          </div>
        ) : enabled && url ? (
          <div className="space-y-4">
            <div>
              <label htmlFor="share-url" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t("profile.shareLink")}</label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative min-w-0 flex-1">
                  <Link2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 dark:text-slate-400" />
                  <input
                    id="share-url"
                    value={url}
                    readOnly
                    onFocus={(e) => e.target.select()}
                    className="w-full pl-9 pr-3 py-2.5 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-xs font-mono text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <button onClick={copyLink} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800 sm:w-auto">
                  <Copy className="w-4 h-4" />
                  {t("profile.copy")}
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button onClick={() => createLink(true)} disabled={busy} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50">
                <RotateCw className="w-4 h-4" />
                {t("profile.regenerate")}
              </button>
              <button onClick={revokeLink} disabled={busy} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-red-600 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/40 disabled:opacity-50">
                <X className="w-4 h-4" />
                {t("profile.disableShare")}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-400">{t("profile.noActiveLink")}</p>
            <button onClick={() => createLink(false)} disabled={busy} className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50">
              <Share2 className="w-4 h-4" />
              {busy ? t("profile.creating") : t("profile.createLink")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function PreferenceToggle({ label, description, checked, onChange, disabled = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex w-full items-start justify-between gap-3 rounded-xl border border-slate-100 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/60 px-3.5 py-3 text-left transition-colors hover:border-slate-200 dark:hover:border-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span className="min-w-0">
        <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">{label}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-slate-500 dark:text-slate-400">{description}</span>
      </span>
      <span className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${checked ? "bg-teal-600" : "bg-slate-300 dark:bg-slate-600"}`}>
        <span className={`inline-block h-5 w-5 rounded-full bg-white dark:bg-slate-800 shadow transition-transform ${checked ? "translate-x-5" : "translate-x-0.5"}`} />
      </span>
    </button>
  );
}

export default function Profile() {
  const { t } = useTranslation();
  const nativePush = isNativePushAvailable();
  const confirm = useConfirm();
  const { user, setUser } = useAuth();
  const { creditsParUpload } = useSiteSettings();
  const navigate = useNavigate();
  const liveVersion = useLiveVersion(["documents", "favorites", "user", "downloads"]);
  const [docs, setDocs] = useState([]);
  const [docsLoading, setDocsLoading] = useState(true);
  const [docsPage, setDocsPage] = useState(1);
  const [docsQuery, setDocsQuery] = useState("");
  const [docsSort, setDocsSort] = useState("recent");
  const [favorites, setFavorites] = useState([]);
  const [favoritesLoading, setFavoritesLoading] = useState(true);
  const [favoritesPage, setFavoritesPage] = useState(1);
  const [favoritesTotal, setFavoritesTotal] = useState(0);
  const [credits, setCredits] = useState(user?.credits || 0);
  const [history, setHistory] = useState([]);
  const [creditsLoading, setCreditsLoading] = useState(true);
  const [name, setName] = useState(user?.display_name || "");
  const [savingName, setSavingName] = useState(false);
  const [nameFieldErrors, setNameFieldErrors] = useState({});
  const [editingDoc, setEditingDoc] = useState(null);
  const [sharingDoc, setSharingDoc] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [prefs, setPrefs] = useState({
    notify_email: user?.notify_email ?? true,
    notify_new_documents: user?.notify_new_documents ?? true,
    notify_document_updates: user?.notify_document_updates ?? true
  });
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [pushSupported, setPushSupported] = useState(false);
  const [pushConfig, setPushConfig] = useState({ enabled: false, publicKey: null });
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteFieldErrors, setDeleteFieldErrors] = useState({});
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [seller, setSeller] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [revokingSessions, setRevokingSessions] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [trash, setTrash] = useState([]);
  const [trashOpen, setTrashOpen] = useState(false);
  const [trashBusy, setTrashBusy] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(() => resolveProfileTab(searchParams.get("tab")));
  const avatarInputRef = useRef(null);

  const hasRecoProfile = Boolean(
    user?.profile_type ||
    user?.education_level ||
    user?.learning_goal ||
    user?.field_of_study ||
    (user?.interests?.length ?? 0) > 0
  );

  useSeo({
    title: t("profile.title"),
    description: t("profile.seoDesc"),
    noIndex: true
  });

  useEffect(() => {
    setName(user?.display_name || "");
  }, [user?.display_name]);

  useEffect(() => {
    const next = resolveProfileTab(searchParams.get("tab"));
    setActiveTab((current) => (current === next ? current : next));
  }, [searchParams]);

  // Les liens de la sidebar changent de section : on remonte le panneau.
  useEffect(() => {
    const panel = document.getElementById("workspace-panel");
    if (panel) panel.scrollTo({ top: 0 });
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== "settings" || !user?.id) return;
    let active = true;
    setSessionsLoading(true);
    getMySessions({ limit: 5 })
      .then((res) => { if (active) setSessions(res.data.sessions || []); })
      .catch(() => { if (active) setSessions([]); })
      .finally(() => { if (active) setSessionsLoading(false); });
    return () => { active = false; };
  }, [activeTab, user?.id]);

  useEffect(() => {
    if (activeTab !== "documents" || !user?.id) return;
    let active = true;
    getMyTrash()
      .then((res) => { if (active) setTrash(res.data.documents || []); })
      .catch(() => { if (active) setTrash([]); });
    return () => { active = false; };
  }, [activeTab, user?.id, docs.length]);

  useEffect(() => {
    setPrefs({
      notify_email: user?.notify_email ?? true,
      notify_new_documents: user?.notify_new_documents ?? true,
      notify_document_updates: user?.notify_document_updates ?? true
    });
  }, [user?.notify_email, user?.notify_new_documents, user?.notify_document_updates]);

  useEffect(() => {
    if (!user) return;
    const supported = !nativePush && import.meta.env.PROD && "serviceWorker" in navigator && "PushManager" in window && "Notification" in navigator;
    setPushSupported(supported);
    if (!supported) return;
    let active = true;
    getPushConfig()
      .then((res) => {
        if (active) setPushConfig(res.data || { enabled: false, publicKey: null });
      })
      .catch(() => {});
    navigator.serviceWorker.ready
      .then((registration) => registration.pushManager.getSubscription())
      .then((subscription) => {
        if (active) setPushEnabled(Boolean(subscription));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, nativePush]);

  useEffect(() => {
    getMyDocuments()
      .then((res) => setDocs(res.data.documents || []))
      .catch(() => toast.error(t("profile.loadDocsError")))
      .finally(() => setDocsLoading(false));

    getMyCredits()
      .then((res) => {
        setCredits(res.data.credits || 0);
        setHistory(res.data.history || []);
        setUser((current) => (current
          ? {
            ...current,
            credits: res.data.credits || 0,
            ...(typeof res.data.paidCredits === "number" ? { paid_credits: res.data.paidCredits } : {})
          }
          : current));
      })
      .catch(() => toast.error(t("profile.loadCreditsError")))
      .finally(() => setCreditsLoading(false));
  }, [setUser, liveVersion]);

  useEffect(() => {
    if (!SALES_ENABLED || !user?.id) return undefined;
    let active = true;
    getSellerDashboard()
      .then((res) => {
        if (active) setSeller(res.data?.seller || null);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.id, liveVersion]);

  useEffect(() => {
    let active = true;
    setFavoritesLoading(true);
    getMyFavorites({ page: favoritesPage, limit: DOCUMENTS_PER_PAGE })
      .then((res) => {
        if (!active) return;
        setFavorites(res.data.documents || []);
        setFavoritesTotal(res.data.total || 0);
      })
      .catch(() => {
        if (active) toast.error(t("profile.loadFavsError"));
      })
      .finally(() => {
        if (active) setFavoritesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [favoritesPage, liveVersion]);

  const saveName = async (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    const nextErrors = {};
    if (!trimmed) nextErrors.displayName = t("profile.nameRequired");
    else if (trimmed.length < 2 || trimmed.length > 60) nextErrors.displayName = t("profile.nameMin");
    setNameFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setSavingName(true);
    try {
      const res = await updateMyProfile({ displayName: trimmed });
      setUser((current) => (current ? { ...current, display_name: res.data.user.display_name } : current));
      setName(res.data.user.display_name);
      setNameFieldErrors({});
      toast.success(t("profile.nameUpdated"));
    } catch (err) {
      if (!applyServerFieldErrors(err, setNameFieldErrors)) {
        toast.error(err.response?.data?.error?.message || t("profile.nameError"));
      }
    } finally {
      setSavingName(false);
    }
  };

  const onAvatarSelected = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/jpg", "image/pjpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error(t("profile.avatarInvalidType"));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error(t("profile.avatarTooLarge"));
      return;
    }
    setAvatarBusy(true);
    try {
      const res = await uploadMyAvatar(file);
      setUser((current) => (current ? { ...current, ...res.data.user } : current));
      toast.success(t("profile.avatarUpdated"));
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("profile.avatarError"));
    } finally {
      setAvatarBusy(false);
    }
  };

  const removeAvatar = async () => {
    if (!user?.avatar_url || avatarBusy) return;
    if (!(await confirm({ message: t("profile.avatarRemoveConfirm"), confirmLabel: t("common.delete") }))) return;
    setAvatarBusy(true);
    try {
      const res = await deleteMyAvatar();
      setUser((current) => (current ? { ...current, ...res.data.user } : current));
      toast.success(t("profile.avatarRemoved"));
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("profile.avatarError"));
    } finally {
      setAvatarBusy(false);
    }
  };

  const currentPrefs = {
    notify_email: user?.notify_email ?? true,
    notify_new_documents: user?.notify_new_documents ?? true,
    notify_document_updates: user?.notify_document_updates ?? true
  };
  const prefsChanged = Object.keys(prefs).some((key) => prefs[key] !== currentPrefs[key]);

  const savePreferences = async () => {
    setSavingPrefs(true);
    try {
      const res = await updateNotificationPreferences({
        notifyEmail: prefs.notify_email,
        notifyNewDocuments: prefs.notify_new_documents,
        notifyDocumentUpdates: prefs.notify_document_updates
      });
      setUser((current) => (current ? { ...current, ...res.data.user } : current));
      setPrefs({
        notify_email: res.data.user.notify_email,
        notify_new_documents: res.data.user.notify_new_documents,
        notify_document_updates: res.data.user.notify_document_updates
      });
      toast.success(t("profile.prefsSaved"));
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("profile.prefsError"));
    } finally {
      setSavingPrefs(false);
    }
  };

  const togglePush = async (next) => {
    if (pushBusy) return;
    setPushBusy(true);
    try {
      if (!next) {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) {
          await unsubscribePush({ endpoint: subscription.endpoint });
          await subscription.unsubscribe();
        }
        setPushEnabled(false);
        toast.success(t("profile.pushOff"));
        return;
      }

      if (Notification.permission === "denied") {
        toast.error(t("profile.pushBlocked"));
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        toast.error(t("profile.pushDenied"));
        return;
      }

      let currentConfig = pushConfig;
      if (!currentConfig.enabled) {
        const res = await getPushConfig();
        currentConfig = res.data || { enabled: false, publicKey: null };
        setPushConfig(currentConfig);
      }
      if (!currentConfig.enabled || !currentConfig.publicKey) {
        toast.error(t("profile.pushNotConfigured"));
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(currentConfig.publicKey)
        });
      }
      const raw = subscription.toJSON();
      await subscribePush({ endpoint: raw.endpoint, keys: raw.keys });
      setPushEnabled(true);
      toast.success(t("profile.pushOn"));
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("profile.pushError"));
    } finally {
      setPushBusy(false);
    }
  };

  const removeDoc = async (doc) => {
    if (!(await confirm({ message: t("profile.deleteConfirm", { title: doc.title }), confirmLabel: t("common.delete") }))) return;
    setDeletingId(doc.id);
    try {
      await deleteDocument(doc.id);
      setDocs((list) => list.filter((d) => d.id !== doc.id));
      toast.success(t("profile.deleted"));
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("profile.deleteError"));
    } finally {
      setDeletingId(null);
    }
  };

  const refreshTrash = async () => {
    const res = await getMyTrash();
    setTrash(res.data.documents || []);
  };

  const restoreTrashDoc = async (doc) => {
    setTrashBusy(doc.id);
    try {
      await restoreDocument(doc.id);
      await Promise.all([
        refreshTrash(),
        getMyDocuments().then((res) => setDocs(res.data.documents || [])).catch(() => {})
      ]);
      toast.success(t("profile.trashRestored"));
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("profile.trashRestoreError"));
    } finally {
      setTrashBusy(null);
    }
  };

  const purgeTrashDoc = async (doc) => {
    if (!(await confirm({
      message: t("profile.trashPurgeConfirm", { title: doc.title }),
      confirmLabel: t("common.delete")
    }))) return;
    setTrashBusy(doc.id);
    try {
      await deleteDocumentPermanently(doc.id);
      await refreshTrash();
      toast.success(t("profile.trashPurged"));
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("profile.trashPurgeError"));
    } finally {
      setTrashBusy(null);
    }
  };

  const onDocSaved = (updated) => {
    setDocs((list) => list.map((d) => (d.id === updated.id ? { ...d, ...updated } : d)));
  };

  const revokeOtherSessions = async () => {
    if (!(await confirm({
      message: t("profile.sessionsRevokeConfirm"),
      confirmLabel: t("common.confirm"),
      tone: "primary"
    }))) return;
    setRevokingSessions(true);
    try {
      await logoutOtherSessions();
      const res = await getMySessions({ limit: 5 });
      setSessions(res.data.sessions || []);
      toast.success(t("profile.sessionsRevoked"));
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("profile.sessionsRevokeError"));
    } finally {
      setRevokingSessions(false);
    }
  };

  const downloadExport = async () => {
    setExporting(true);
    try {
      const res = await exportMyData();
      const blob = res.data instanceof Blob ? res.data : new Blob([res.data], { type: "application/zip" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `archivia-export-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success(t("profile.exportReady"));
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("profile.exportError"));
    } finally {
      setExporting(false);
    }
  };

  const removeAccount = async (e) => {
    e.preventDefault();
    if (!deletePassword) {
      setDeleteFieldErrors({ password: t("profile.passwordRequired") });
      return;
    }
    setDeleteFieldErrors({});
    if (!(await confirm({ message: t("profile.deleteAccountConfirm"), confirmLabel: t("common.delete") }))) return;
    setDeletingAccount(true);
    try {
      await deleteMyAccount({ password: deletePassword });
      setUser(null);
      toast.success(t("profile.accountDeleted"));
      navigate("/");
    } catch (err) {
      if (!applyServerFieldErrors(err, setDeleteFieldErrors)) {
        toast.error(err.response?.data?.error?.message || t("profile.deleteAccountError"));
      }
    } finally {
      setDeletingAccount(false);
    }
  };

  const filteredDocs = useMemo(() => {
    const query = docsQuery.trim().toLowerCase();
    const source = query
      ? docs.filter((doc) =>
          [doc.title, doc.author_name, doc.category, doc.parent_category, ...(doc.tags || [])]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(query)
        )
      : docs;
    const sorted = [...source];
    if (docsSort === "views") sorted.sort((a, b) => (b.view_count || 0) - (a.view_count || 0));
    else if (docsSort === "downloads") sorted.sort((a, b) => (b.download_count || 0) - (a.download_count || 0));
    else sorted.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
    return sorted;
  }, [docs, docsQuery, docsSort]);

  const docsTotalPages = Math.max(1, Math.ceil(filteredDocs.length / DOCUMENTS_PER_PAGE));
  const favoritesTotalPages = Math.max(1, Math.ceil(favoritesTotal / DOCUMENTS_PER_PAGE));
  const currentDocsPage = Math.min(docsPage, docsTotalPages);
  const pagedDocs = filteredDocs.slice(
    (currentDocsPage - 1) * DOCUMENTS_PER_PAGE,
    currentDocsPage * DOCUMENTS_PER_PAGE
  );

  useEffect(() => {
    setDocsPage(1);
  }, [docsQuery, docsSort]);

  useEffect(() => {
    if (docsPage > docsTotalPages) setDocsPage(docsTotalPages);
  }, [docsPage, docsTotalPages]);

  const goToDocsPage = (p) => {
    setDocsPage(p);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const goToFavoritesPage = (p) => {
    setFavoritesPage(p);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const selectTab = (id) => {
    setActiveTab(id);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (id === "overview") next.delete("tab");
      else next.set("tab", id);
      return next;
    });
    const panel = document.getElementById("workspace-panel");
    if (panel) panel.scrollTo({ top: 0, behavior: "smooth" });
  };

  const sellerStatus = seller?.status || null;
  const sellerStatusLabel = sellerStatus === "approved"
    ? t("seller.statusApproved")
    : sellerStatus === "pending"
      ? t("seller.statusPending")
      : sellerStatus === "rejected"
        ? t("seller.statusRejected")
        : null;

  const handleLogout = async () => {
    await logout();
    setUser(null);
    navigate("/");
  };

  const navGroups = buildWorkspaceGroups(t, {
    salesEnabled: SALES_ENABLED,
    isAdmin: user?.role === "admin",
    emailVerified: user?.email_verified,
    badges: { documents: docs.length, favorites: favoritesTotal, credits }
  });

  const tabMeta = {
    overview: { title: t("profile.tabOverview"), description: t("profile.overviewDesc") },
    documents: { title: t("profile.myDocs"), description: t("profile.docsTotal", { count: docs.length }) },
    favorites: { title: t("profile.readingList"), description: t("profile.favoritesCount", { count: favoritesTotal }) },
    settings: { title: t("profile.accountSettings"), description: t("profile.accountSettingsDesc") },
    credits: { title: t("profile.credits"), description: t("profile.creditsSummary", { count: creditsParUpload }) },
    seller: { title: t("profile.sellerCardTitle"), description: t("profile.sellerCardDesc") },
    danger: { title: t("profile.dangerZone"), description: t("profile.deleteAccountDesc") }
  };

  const headerActions = activeTab === "credits" ? (
    <Link to="/credits" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-teal-800">
      <Coins className="h-4 w-4" />
      {t("profile.buyCredits")}
    </Link>
  ) : activeTab === "documents" || activeTab === "overview" ? (
    <Link to="/upload" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-teal-800">
      <Upload className="h-4 w-4" />
      {t("nav.upload")}
    </Link>
  ) : null;

  const header = {
    eyebrow: t("profile.myAccount"),
    title: tabMeta[activeTab]?.title || t("profile.title"),
    description: tabMeta[activeTab]?.description,
    actions: headerActions
  };

  const identity = (
    <div className="flex items-center gap-3 pr-8 lg:pr-0">
      <div className="relative shrink-0">
        <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-teal-50 text-base font-bold text-teal-800 dark:bg-teal-950/40 dark:text-teal-200">
          {user?.avatar_url ? (
            <img src={user.avatar_url} alt={t("profile.avatarAlt", { name: user?.display_name || "" })} className="h-full w-full object-cover" />
          ) : (
            (user?.display_name || user?.email || "?").charAt(0).toUpperCase()
          )}
        </div>
        <button
          type="button"
          onClick={() => avatarInputRef.current?.click()}
          disabled={avatarBusy}
          className="absolute -bottom-1 -right-1 inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-teal-700 text-white shadow transition hover:bg-teal-800 disabled:opacity-60 dark:border-slate-900"
          aria-label={t("profile.changePhoto")}
        >
          {avatarBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Camera className="h-3 w-3" />}
        </button>
        <input
          ref={avatarInputRef}
          type="file"
          accept="image/jpeg,image/jpg,image/png,image/webp"
          className="hidden"
          onChange={onAvatarSelected}
        />
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{user?.display_name || t("profile.title")}</p>
        <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px]">
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <Shield className="h-3 w-3" />
            {user?.role === "admin" ? t("profile.roleAdmin") : t("profile.roleUser")}
          </span>
          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ${user?.account_type === "seller" ? "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}>
            {user?.account_type === "seller" ? <Store className="h-3 w-3" /> : <BookOpen className="h-3 w-3" />}
            {user?.account_type === "seller" ? t("profile.accountTypeSeller") : t("profile.accountTypeUser")}
          </span>
          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ${user?.email_verified ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"}`}>
            {user?.email_verified ? <CheckCircle2 className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
            {user?.email_verified ? t("profile.verified") : t("profile.unverified")}
          </span>
        </div>
        <p className="mt-0.5 truncate text-[11px] text-slate-400 dark:text-slate-500">{user?.email}</p>
        {user?.avatar_url && (
          <button
            type="button"
            onClick={removeAvatar}
            disabled={avatarBusy}
            className="mt-1 text-[11px] font-medium text-red-500 underline-offset-2 hover:underline disabled:opacity-60 dark:text-red-400"
          >
            {t("profile.removePhoto")}
          </button>
        )}
      </div>
    </div>
  );

  const identityCompact = (
    <div
      className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-teal-50 text-base font-bold text-teal-800 dark:bg-teal-950/40 dark:text-teal-200"
      title={user?.display_name || user?.email || ""}
    >
      {user?.avatar_url ? (
        <img
          src={user.avatar_url}
          alt={t("profile.avatarAlt", { name: user?.display_name || "" })}
          className="h-full w-full object-cover"
        />
      ) : (
        (user?.display_name || user?.email || "?").charAt(0).toUpperCase()
      )}
    </div>
  );

  const topLink = { href: "/", label: t("nav.home"), icon: Home };

  return (
    <WorkspaceLayout
      identity={identity}
      identityCompact={identityCompact}
      groups={navGroups}
      activeId={activeTab}
      onSelect={selectTab}
      onLogout={handleLogout}
      version={`v${APP_VERSION}`}
      topLink={topLink}
      menuLabel={t("nav.openMenu")}
      closeLabel={t("common.close")}
      logoutLabel={t("nav.logout")}
      header={header}
    >
      <div className="space-y-4">

          {activeTab === "overview" && (
            <>
              <div className="grid grid-cols-3 gap-3">
                <button type="button" onClick={() => selectTab("documents")} aria-label={t("profile.statDocumentsAria")} className="rounded-2xl border border-slate-100 bg-white p-3 text-center shadow-sm transition-colors hover:border-teal-200 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-teal-800">
                  <p className="text-xl font-bold text-slate-900 dark:text-slate-100">{docs.length}</p>
                  <p className="mt-0.5 text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{t("profile.documentsStat")}</p>
                </button>
                <button type="button" onClick={() => selectTab("favorites")} aria-label={t("profile.statFavoritesAria")} className="rounded-2xl border border-slate-100 bg-white p-3 text-center shadow-sm transition-colors hover:border-teal-200 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-teal-800">
                  <p className="text-xl font-bold text-slate-900 dark:text-slate-100">{favoritesTotal}</p>
                  <p className="mt-0.5 text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{t("profile.favoritesStat")}</p>
                </button>
                <button type="button" onClick={() => selectTab("credits")} aria-label={t("profile.statCreditsAria")} className="rounded-2xl border border-slate-100 bg-white p-3 text-center shadow-sm transition-colors hover:border-teal-200 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-teal-800">
                  <p className="text-xl font-bold text-slate-900 dark:text-slate-100">{credits}</p>
                  <p className="mt-0.5 text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{t("profile.creditsStat")}</p>
                </button>
              </div>
            {!hasRecoProfile && (
              <section className="rounded-2xl border border-teal-100 bg-teal-50/70 p-4 dark:border-teal-900/40 dark:bg-teal-950/20">
                <div className="flex items-start gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-teal-700 shadow-sm dark:bg-slate-800 dark:text-teal-300">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-bold text-slate-900 dark:text-slate-100">{t("profile.recoCalloutTitle")}</h2>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {t("profile.recoCalloutDesc")}
                    </p>
                    <button
                      type="button"
                      onClick={() => selectTab("settings")}
                      className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-teal-800"
                    >
                      {t("profile.recoCalloutCta")}
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </section>
            )}
            <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-5">
              <div className="flex items-start gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300">
                  <LayoutDashboard className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-bold text-slate-900 dark:text-slate-100">{t("profile.quickAccess")}</h2>
                  <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">{t("profile.overviewDesc")}</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Link to="/downloads" className="group flex items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2.5 transition-colors hover:border-teal-200 hover:bg-teal-50/50 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-teal-800 dark:hover:bg-teal-950/20">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-teal-700 shadow-sm dark:bg-slate-800 dark:text-teal-300">
                    <Download className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900 dark:text-slate-100">{t("profile.quickDownloads")}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400 transition-transform group-hover:translate-x-0.5" />
                </Link>
                {SALES_ENABLED && (
                  <Link to="/mes-achats" className="group flex items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2.5 transition-colors hover:border-teal-200 hover:bg-teal-50/50 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-teal-800 dark:hover:bg-teal-950/20">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-teal-700 shadow-sm dark:bg-slate-800 dark:text-teal-300">
                      <ShoppingBag className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900 dark:text-slate-100">{t("profile.quickPurchases")}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                )}
                {SALES_ENABLED && (
                  <Link to="/vendeur" className="group flex items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2.5 transition-colors hover:border-teal-200 hover:bg-teal-50/50 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-teal-800 dark:hover:bg-teal-950/20">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-teal-700 shadow-sm dark:bg-slate-800 dark:text-teal-300">
                      <Store className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900 dark:text-slate-100">{t("profile.quickSeller")}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                )}
                <Link to="/credits" className="group flex items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2.5 transition-colors hover:border-teal-200 hover:bg-teal-50/50 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-teal-800 dark:hover:bg-teal-950/20">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-teal-700 shadow-sm dark:bg-slate-800 dark:text-teal-300">
                    <Coins className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900 dark:text-slate-100">{t("profile.quickCredits")}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
            </section>
            </>
          )}

          {activeTab === "documents" && (
          <section id="profile-documents" className="scroll-mt-36 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" strokeWidth={1.75} />
                <input
                  type="search"
                  value={docsQuery}
                  onChange={(event) => setDocsQuery(event.target.value)}
                  placeholder={t("documents.searchPlaceholder")}
                  aria-label={t("documents.searchPlaceholder")}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-sm text-slate-900 shadow-sm transition-colors placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                {docsQuery && (
                  <button
                    type="button"
                    onClick={() => setDocsQuery("")}
                    aria-label={t("documents.clearSearch")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs font-medium text-slate-500 dark:text-slate-400">{t("common.sortBy")}</span>
                {[
                  { value: "recent", label: t("documents.sortRecent") },
                  { value: "views", label: t("documents.sortViews") },
                  { value: "downloads", label: t("documents.sortDownloads") }
                ].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setDocsSort(option.value)}
                    aria-pressed={docsSort === option.value}
                    className={`inline-flex min-h-9 items-center rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      docsSort === option.value
                        ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            {docsLoading ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {Array.from({ length: 6 }).map((_, index) => <SkeletonCard key={index} />)}
              </div>
            ) : docs.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-800/40">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-white text-teal-700 shadow-sm dark:bg-slate-800 dark:text-teal-300">
                  <FileText className="h-6 w-6" />
                </div>
                <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">{t("profile.noDocs")}</p>
                <Link
                  to="/upload"
                  className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-teal-800"
                >
                  <Upload className="h-4 w-4" />
                  {t("profile.uploadFirstCta")}
                </Link>
              </div>
            ) : filteredDocs.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-800/40">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-white text-slate-500 shadow-sm dark:bg-slate-800 dark:text-slate-300">
                  <Search className="h-6 w-6" />
                </div>
                <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">{t("documents.none")}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("documents.noneDesc")}</p>
                <button
                  type="button"
                  onClick={() => setDocsQuery("")}
                  className="mt-4 inline-flex items-center text-sm font-medium text-teal-700 hover:underline dark:text-teal-300"
                >
                  {t("documents.clearSearch")}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {pagedDocs.map((doc) => (
                  <DocumentCard
                    key={doc.id}
                    doc={doc}
                    onEdit={() => setEditingDoc(doc)}
                    onDelete={() => removeDoc(doc)}
                    onShare={() => setSharingDoc(doc)}
                    deleting={deletingId === doc.id}
                  />
                ))}
              </div>
            )}
            {docsTotalPages > 1 && (
              <Pagination page={currentDocsPage} totalPages={docsTotalPages} onPageChange={goToDocsPage} />
            )}

            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-5">
              <button
                type="button"
                onClick={() => setTrashOpen((open) => !open)}
                aria-expanded={trashOpen}
                className="flex w-full items-center justify-between gap-3 text-left"
              >
                <span className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
                  <Trash2 className="h-4 w-4" />
                  {t("profile.trashTitle")}
                  {trash.length > 0 && (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-200">{trash.length}</span>
                  )}
                </span>
                <ChevronDown className={`h-4 w-4 text-slate-500 transition-transform ${trashOpen ? "rotate-180" : ""}`} />
              </button>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("profile.trashDesc")}</p>
              {trashOpen && (
                <div className="mt-3 space-y-2">
                  {trash.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t("profile.trashEmpty")}</p>
                  ) : trash.map((doc) => (
                    <div key={doc.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 dark:border-slate-700 px-3 py-2">
                      <span className="min-w-0 text-sm text-slate-700 dark:text-slate-200">
                        <span className="block truncate font-medium">{doc.title}</span>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                          {t("profile.trashRestoreUntil", { date: formatDate(doc.restore_until) })}
                        </span>
                      </span>
                      <span className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => restoreTrashDoc(doc)}
                          disabled={trashBusy === doc.id}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 disabled:opacity-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          {t("profile.trashRestore")}
                        </button>
                        <button
                          type="button"
                          onClick={() => purgeTrashDoc(doc)}
                          disabled={trashBusy === doc.id}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 dark:border-red-900/50 dark:text-red-300 dark:hover:bg-red-950/30 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {t("profile.trashPurge")}
                        </button>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
          )}

          {activeTab === "favorites" && (
          <section id="profile-reading-list" className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm p-5 sm:p-6">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-slate-100">
                  <Bookmark className="h-4 w-4 text-amber-600" />
                  {t("profile.readingList")}
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {t("profile.favoritesCount", { count: favoritesTotal })}
                </p>
              </div>
            </div>

            {favoritesLoading ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {Array.from({ length: 6 }).map((_, index) => <SkeletonCard key={index} />)}
              </div>
            ) : favorites.length === 0 ? (
              <div className="py-4">
                <EmptyState message={t("profile.readingListEmpty")} icon={Bookmark} />
                <div className="text-center">
                  <Link to="/documents" className="inline-flex min-h-11 items-center text-sm font-medium text-teal-700 dark:text-teal-300 hover:underline">
                    {t("profile.browseLibrary")}
                  </Link>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {favorites.map((doc) => (
                  <DocumentCard key={doc.id} doc={doc} />
                ))}
              </div>
            )}
            {favoritesTotalPages > 1 && (
              <div className="mt-5">
                <Pagination page={favoritesPage} totalPages={favoritesTotalPages} onPageChange={goToFavoritesPage} />
              </div>
            )}
          </section>
          )}

          {activeTab === "seller" && SALES_ENABLED && (
            <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-6">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                  <Store className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-bold text-slate-900 dark:text-slate-100">{t("profile.sellerCardTitle")}</h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {seller ? t("profile.sellerCardDesc") : t("profile.sellerCardIntro")}
                  </p>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between gap-3">
                {sellerStatusLabel ? (
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                    sellerStatus === "approved"
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                      : sellerStatus === "pending"
                        ? "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                        : "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300"
                  }`}>
                    <Store className="h-3.5 w-3.5" />
                    {sellerStatusLabel}
                  </span>
                ) : (
                  <span className="text-xs text-slate-500 dark:text-slate-400">{t("profile.sellerCardNone")}</span>
                )}
                <Link
                  to="/vendeur"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 hover:underline dark:text-teal-300"
                >
                  {seller ? t("profile.sellerCardManage") : t("profile.sellerCardApply")}
                  <ChevronRight className="h-4 w-4" />
                </Link>
              </div>
            </section>
          )}

          {activeTab === "settings" && (
          <section id="profile-settings" className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm p-5 sm:p-6">
            <div className="mb-5 flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300">
                <Settings2 className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h2 className="font-bold text-slate-900 dark:text-slate-100">{t("profile.accountSettings")}</h2>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{t("profile.accountSettingsDesc")}</p>
              </div>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-400"><Mail className="w-4 h-4" />{t("profile.email")}</span>
                {user?.email_verified ? (
                  <span className="px-2.5 py-0.5 bg-green-50 dark:bg-green-950/40 text-green-700 dark:text-green-300 rounded-full text-xs font-medium">{t("profile.verified")}</span>
                ) : (
                  <span className="px-2.5 py-0.5 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 rounded-full text-xs font-medium">{t("profile.unverified")}</span>
                )}
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-400"><Shield className="w-4 h-4" />{t("profile.role")}</span>
                <span className="text-slate-900 dark:text-slate-100 font-medium">{user?.role === "admin" ? t("profile.roleAdmin") : t("profile.roleUser")}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-400"><Coins className="w-4 h-4" />{t("profile.credits")}</span>
                <span className="text-slate-900 dark:text-slate-100 font-semibold">{credits}</span>
              </div>
            </div>

            <div className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-700">
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{t("profile.sessionsTitle")}</h3>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{t("profile.sessionsDesc")}</p>
              {sessionsLoading ? (
                <p className="mt-3 text-xs text-slate-500">{t("common.loading")}</p>
              ) : sessions.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {sessions.map((session) => (
                    <li key={session.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 dark:border-slate-700 px-3 py-2 text-xs">
                      <span className="min-w-0 text-slate-600 dark:text-slate-300">
                        {formatDate(session.created_at)}
                        {session.user_agent ? <span className="block truncate text-slate-500 dark:text-slate-400">{session.user_agent}</span> : null}
                      </span>
                      {session.current ? (
                        <span className="rounded-full bg-teal-50 px-2 py-0.5 font-medium text-teal-700 dark:bg-teal-950/40 dark:text-teal-300">{t("profile.sessionCurrent")}</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
              <button
                type="button"
                onClick={revokeOtherSessions}
                disabled={revokingSessions}
                className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 disabled:opacity-50"
              >
                <Lock className="h-4 w-4" />
                {revokingSessions ? t("common.loading") : t("profile.sessionsRevoke")}
              </button>
            </div>

            <div className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-700">
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{t("profile.exportTitle")}</h3>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{t("profile.exportDesc")}</p>
              <button
                type="button"
                onClick={downloadExport}
                disabled={exporting}
                className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                {exporting ? t("profile.exporting") : t("profile.exportButton")}
              </button>
            </div>

            <form onSubmit={saveName} className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-700" noValidate>
              <label htmlFor="profile-name" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t("profile.displayName")}</label>
              <div className="flex gap-2">
                <div className="relative min-w-0 flex-1">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 dark:text-slate-400" />
                  <input
                    id="profile-name"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      setNameFieldErrors((x) => ({ ...x, displayName: "", display_name: "" }));
                    }}
                    maxLength={60}
                    aria-invalid={Boolean(nameFieldErrors.displayName || nameFieldErrors.display_name)}
                    aria-describedby={nameFieldErrors.displayName || nameFieldErrors.display_name ? "profile-name-error" : undefined}
                    className="w-full pl-9 pr-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-transparent"
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingName || name.trim() === user?.display_name}
                  className="shrink-0 rounded-lg bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-40"
                >
                  {savingName ? "..." : t("common.save")}
                </button>
              </div>
              <FieldError id="profile-name-error" message={nameFieldErrors.displayName || nameFieldErrors.display_name} />
            </form>

            <RecommendationProfileForm />

            <div className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-700">
              <div className="mb-4">
                <h3 className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100">
                  <Bell className="h-4 w-4 text-teal-700 dark:text-teal-300" />
                  {t("profile.notifications")}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {t("profile.notifyIntro")}
                </p>
              </div>
              <div className="space-y-2.5">
                <PreferenceToggle
                  label={t("profile.receiveEmails")}
                  description={t("profile.notifyAllDesc")}
                  checked={prefs.notify_email}
                  onChange={(value) => setPrefs((current) => ({ ...current, notify_email: value }))}
                />
                <PreferenceToggle
                  label={t("profile.notifyNewDocs")}
                  description={t("profile.notifyNewDocsDesc")}
                  checked={prefs.notify_new_documents}
                  disabled={!prefs.notify_email}
                  onChange={(value) => setPrefs((current) => ({ ...current, notify_new_documents: value }))}
                />
                <PreferenceToggle
                  label={t("profile.notifyPrivate")}
                  description={t("profile.notifyPrivateDesc")}
                  checked={prefs.notify_document_updates}
                  disabled={!prefs.notify_email}
                  onChange={(value) => setPrefs((current) => ({ ...current, notify_document_updates: value }))}
                />
                {nativePush && (
                  <div className="rounded-lg border border-teal-100 bg-teal-50 dark:border-teal-900/40 dark:bg-teal-900/20 px-3 py-2.5 text-sm text-teal-900 dark:text-teal-100">
                    {t("profile.nativePushInfo")}
                  </div>
                )}
                {!nativePush && pushSupported && (
                  <>
                    {!pushConfig.enabled && (
                      <p className="text-xs leading-relaxed text-amber-700 dark:text-amber-300">
                        {t("profile.pushNotConfigured")}
                      </p>
                    )}
                    <PreferenceToggle
                      label={t("profile.pushNotifications")}
                      description={t("profile.pushDescription")}
                      checked={pushEnabled}
                      disabled={pushBusy}
                      onChange={togglePush}
                    />
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={savePreferences}
                disabled={savingPrefs || !prefsChanged}
                className="mt-4 w-full rounded-lg bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-40"
              >
                {savingPrefs ? t("common.loading") : t("profile.savePrefs")}
              </button>
            </div>

            {!user?.email_verified && (
              <div className="mt-5 p-4 bg-amber-50 dark:bg-amber-950/40 border border-amber-100 rounded-xl">
                <div className="flex items-start gap-2 mb-3">
                  <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-amber-800 dark:text-amber-200">{t("profile.verifyEmailHint")}</p>
                </div>
                <Link to="/verify-email" state={{ email: user?.email }} className="inline-flex items-center gap-1.5 text-sm font-medium text-amber-900 dark:text-amber-100 hover:underline">
                  {t("profile.verifyEmail")}
                </Link>
              </div>
            )}
          </section>
          )}

          {activeTab === "credits" && (
          <section id="profile-credits" className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <History className="w-4 h-4 text-teal-700 dark:text-teal-300" />
                {t("profile.credits")}
              </h2>
              <span className="text-2xl font-bold text-teal-700 dark:text-teal-300">{credits}</span>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
              {t("profile.creditsSummary", { count: creditsParUpload })}
            </p>
            <Link
              to="/credits"
              className="mb-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800"
            >
              <Coins className="h-4 w-4" />
              {t("profile.buyCredits")}
            </Link>

            {creditsLoading ? (
              <div className="space-y-2 py-2" aria-busy="true">
                {[0, 1, 2].map((key) => (
                  <div key={key} className="flex items-center justify-between gap-3 py-2.5">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-4 w-12" />
                  </div>
                ))}
              </div>
            ) : history.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-2">{t("profile.noCreditsHistory")}</p>
            ) : (
              <ul className="max-h-72 overflow-y-auto -mx-1 px-1">
                {history.map((item) => (
                  <li key={item.id} className="flex items-start justify-between gap-3 py-2.5 border-b border-slate-50 dark:border-slate-800 last:border-0">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{t(`profile.reason.${item.reason}`, { defaultValue: item.reason })}</p>
                      {item.document_title && (
                        item.document_id ? (
                          <Link to={`/documents/${item.document_id}`} className="text-xs text-teal-700 dark:text-teal-300 hover:underline line-clamp-1">
                            {item.document_title}
                          </Link>
                        ) : (
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">{item.document_title}</p>
                        )
                      )}
                      <p className="text-xs text-slate-500 dark:text-slate-400">{formatDate(item.created_at)}</p>
                    </div>
                    <span className={`text-sm font-semibold shrink-0 ${item.delta > 0 ? "text-emerald-700 dark:text-emerald-300" : "text-red-600 dark:text-red-400"}`}>
                      {item.delta > 0 ? `+${item.delta}` : item.delta}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          )}

          {activeTab === "danger" && (
          <details open className="group rounded-2xl border border-red-100 bg-white p-5 shadow-sm dark:border-red-900 dark:bg-slate-800 sm:p-6">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-2 font-bold text-red-700 dark:text-red-300">
                <Trash2 className="h-4 w-4" />
                {t("profile.dangerZone")}
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 text-red-400 transition-transform group-open:rotate-180" />
            </summary>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {t("profile.deleteAccountDesc")}
            </p>
            <form onSubmit={removeAccount} className="mt-4 space-y-3" noValidate>
              <div>
                <label htmlFor="delete-account-password" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {t("profile.deleteAccountPassword")}
                </label>
                <input
                  id="delete-account-password"
                  type="password"
                  autoComplete="current-password"
                  value={deletePassword}
                  onChange={(e) => {
                    setDeletePassword(e.target.value);
                    setDeleteFieldErrors((x) => ({ ...x, password: "" }));
                  }}
                  disabled={deletingAccount}
                  aria-invalid={Boolean(deleteFieldErrors.password)}
                  aria-describedby={deleteFieldErrors.password ? "delete-account-password-error" : undefined}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-transparent disabled:opacity-60"
                  required
                />
                <FieldError id="delete-account-password-error" message={deleteFieldErrors.password} />
              </div>
              <button
                type="submit"
                disabled={deletingAccount}
                className="w-full rounded-lg bg-red-600 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-40"
              >
                {deletingAccount ? t("profile.deleting") : t("profile.deleteAccount")}
              </button>
            </form>
          </details>
          )}
      </div>

      {editingDoc && (
        <EditDocumentModal
          doc={editingDoc}
          onClose={() => setEditingDoc(null)}
          onSaved={onDocSaved}
        />
      )}

      {sharingDoc && (
        <ShareDocumentModal
          doc={sharingDoc}
          onClose={() => setSharingDoc(null)}
          onChanged={onDocSaved}
        />
      )}
    </WorkspaceLayout>
  );
}
