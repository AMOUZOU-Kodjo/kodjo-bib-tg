import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import {
  User, Mail, Shield, Coins, AlertCircle, FileText,
  Upload, X, Check, History, Copy, Globe2, Link2, Lock,
  RotateCw, Share2, Bookmark, Bell, Trash2, PenLine, Loader2,
  Camera, CalendarDays, CheckCircle2, Settings2, Download, ShoppingBag,
  Store, ChevronDown, ChevronRight, LayoutDashboard
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSiteSettings } from "../context/SiteSettingsContext";
import { useConfirm } from "../context/ConfirmContext";
import { getMyDocuments, getMyCredits, getMyFavorites, updateMyProfile, uploadMyAvatar, deleteMyAvatar, updateNotificationPreferences, deleteMyAccount } from "../api/users";
import { getSellerDashboard } from "../api/sellers";
import { SALES_ENABLED } from "../config/features";
import { getPushConfig, subscribePush, unsubscribePush } from "../api/notifications";
import {
  updateDocument, deleteDocument, getDocumentShareLink,
  createDocumentShareLink, disableDocumentShare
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

const PROFILE_TAB_IDS = ["overview", "documents", "favorites", "settings", "notifications", "credits", "danger", ...(SALES_ENABLED ? ["seller"] : [])];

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
              <p className="text-sm text-slate-500 dark:text-slate-400 line-clamp-1">{doc.title}</p>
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
  const confirm = useConfirm();
  const { user, setUser } = useAuth();
  const { creditsParUpload } = useSiteSettings();
  const navigate = useNavigate();
  const liveVersion = useLiveVersion(["documents", "favorites", "user", "downloads"]);
  const [docs, setDocs] = useState([]);
  const [docsLoading, setDocsLoading] = useState(true);
  const [docsPage, setDocsPage] = useState(1);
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
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(() => {
    const tab = searchParams.get("tab");
    return PROFILE_TAB_IDS.includes(tab) ? tab : "overview";
  });
  const avatarInputRef = useRef(null);

  useSeo({
    title: t("profile.title"),
    description: t("profile.seoDesc"),
    noIndex: true
  });

  useEffect(() => {
    setName(user?.display_name || "");
  }, [user?.display_name]);

  useEffect(() => {
    const tab = searchParams.get("tab") || "overview";
    const next = PROFILE_TAB_IDS.includes(tab) ? tab : "overview";
    setActiveTab((current) => (current === next ? current : next));
  }, [searchParams]);

  useEffect(() => {
    setPrefs({
      notify_email: user?.notify_email ?? true,
      notify_new_documents: user?.notify_new_documents ?? true,
      notify_document_updates: user?.notify_document_updates ?? true
    });
  }, [user?.notify_email, user?.notify_new_documents, user?.notify_document_updates]);

  useEffect(() => {
    if (!user) return;
    const supported = import.meta.env.PROD && "serviceWorker" in navigator && "PushManager" in window && "Notification" in navigator;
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
  }, [user]);

  useEffect(() => {
    getMyDocuments()
      .then((res) => setDocs(res.data.documents || []))
      .catch(() => toast.error(t("profile.loadDocsError")))
      .finally(() => setDocsLoading(false));

    getMyCredits()
      .then((res) => {
        setCredits(res.data.credits || 0);
        setHistory(res.data.history || []);
        setUser((current) => (current ? { ...current, credits: res.data.credits || 0 } : current));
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

  const onDocSaved = (updated) => {
    setDocs((list) => list.map((d) => (d.id === updated.id ? { ...d, ...updated } : d)));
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

  const docsTotalPages = Math.max(1, Math.ceil(docs.length / DOCUMENTS_PER_PAGE));
  const favoritesTotalPages = Math.max(1, Math.ceil(favoritesTotal / DOCUMENTS_PER_PAGE));
  const currentDocsPage = Math.min(docsPage, docsTotalPages);
  const pagedDocs = docs.slice(
    (currentDocsPage - 1) * DOCUMENTS_PER_PAGE,
    currentDocsPage * DOCUMENTS_PER_PAGE
  );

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
    if (!window.matchMedia("(min-width: 1024px)").matches) return;
    const target = document.getElementById("profile-content");
    if (!target) return;
    const top = target.getBoundingClientRect().top + window.scrollY - 120;
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  };

  const sellerStatus = seller?.status || null;
  const sellerStatusLabel = sellerStatus === "approved"
    ? t("seller.statusApproved")
    : sellerStatus === "pending"
      ? t("seller.statusPending")
      : sellerStatus === "rejected"
        ? t("seller.statusRejected")
        : null;

  const tabs = [
    { id: "overview", label: t("profile.tabOverview"), icon: LayoutDashboard },
    { id: "documents", label: t("profile.myDocs"), icon: FileText, badge: docs.length },
    { id: "favorites", label: t("profile.readingList"), icon: Bookmark, badge: favoritesTotal },
    { id: "settings", label: t("profile.accountSettings"), icon: Settings2 },
    { id: "notifications", label: t("profile.notifications"), icon: Bell },
    { id: "credits", label: t("profile.credits"), icon: Coins },
    ...(SALES_ENABLED ? [{ id: "seller", label: t("profile.sellerCardTitle"), icon: Store }] : []),
    { id: "danger", label: t("profile.dangerZone"), icon: Trash2 }
  ];

  return (
    <div className="mx-auto max-w-7xl pb-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start">
        <aside className="hidden overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800 lg:fixed lg:left-[max(2rem,calc(50%_-_40rem_+_2rem))] lg:top-[125px] lg:z-20 lg:block lg:max-h-[calc(100vh-140px)] lg:w-[260px] lg:overflow-y-auto">
          <div className="border-b border-slate-100 p-4 dark:border-slate-700">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-teal-50 text-base font-bold text-teal-800 dark:bg-teal-950/40 dark:text-teal-200">
                {user?.avatar_url ? (
                  <img src={user.avatar_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  (user?.display_name || user?.email || "?").charAt(0).toUpperCase()
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{user?.display_name || t("profile.title")}</p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user?.email}</p>
              </div>
            </div>
          </div>
          <nav className="space-y-1 p-2" aria-label={t("profile.sectionNav")}>
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => selectTab(tab.id)}
                  aria-current={active ? "page" : undefined}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                    active
                      ? "bg-teal-700 text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-slate-100"
                  }`}
                >
                  <tab.icon className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{tab.label}</span>
                  {typeof tab.badge === "number" && tab.badge > 0 && (
                    <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${active ? "bg-teal-800 text-white" : "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-200"}`}>
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
          <div className="border-t border-slate-100 p-3 dark:border-slate-700">
            <Link to="/upload" className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-teal-200 bg-white px-3 py-2.5 text-sm font-medium text-teal-700 transition-colors hover:bg-teal-50 dark:border-teal-800 dark:bg-slate-800 dark:text-teal-300 dark:hover:bg-slate-700">
              <Upload className="h-4 w-4" />
              {t("nav.upload")}
            </Link>
          </div>
        </aside>

        <div id="profile-content" className="min-w-0 space-y-6 lg:col-start-2">
          <section aria-labelledby="profile-hero-title" className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-teal-950 via-teal-800 to-emerald-800 px-5 py-6 text-white shadow-xl shadow-teal-950/10 sm:px-8 sm:py-8">
            <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-28 left-1/3 h-56 w-56 rounded-full bg-emerald-300/10 blur-3xl" />
            <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex min-w-0 items-center gap-4 sm:gap-5">
                <div className="relative shrink-0">
                  <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl border-4 border-white/25 bg-white/15 text-2xl font-bold shadow-lg backdrop-blur sm:h-24 sm:w-24 sm:text-3xl">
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
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    disabled={avatarBusy}
                    className="absolute -bottom-2 -right-2 inline-flex h-11 w-11 items-center justify-center rounded-full border-2 border-teal-900 bg-white text-teal-800 shadow-lg transition hover:bg-teal-50 disabled:opacity-60"
                    aria-label={t("profile.changePhoto")}
                  >
                    {avatarBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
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
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-100/75">{t("profile.myAccount")}</p>
                  <h1 id="profile-hero-title" className="mt-1 truncate text-2xl font-bold sm:text-3xl">{user?.display_name || t("profile.title")}</h1>
                  <p className="mt-1 truncate text-sm text-teal-50/85">{user?.email}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium ${user?.email_verified ? "bg-emerald-400/15 text-emerald-100" : "bg-amber-300/15 text-amber-100"}`}>
                      {user?.email_verified ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
                      {user?.email_verified ? t("profile.verified") : t("profile.unverified")}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 font-medium text-teal-50">
                      <Shield className="h-3.5 w-3.5" />
                      {user?.role === "admin" ? t("profile.roleAdmin") : t("profile.roleUser")}
                    </span>
                    {SALES_ENABLED && sellerStatusLabel && (
                      <button
                        type="button"
                        onClick={() => selectTab("seller")}
                        className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 font-medium text-teal-50 transition-colors hover:bg-white/20"
                      >
                        <Store className="h-3.5 w-3.5" />
                        {sellerStatusLabel}
                      </button>
                    )}
                    {user?.created_at && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-teal-50/90">
                        <CalendarDays className="h-3.5 w-3.5" />
                        {t("profile.memberSince", { date: formatDate(user.created_at) })}
                      </span>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-teal-100/80">
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      disabled={avatarBusy}
                      className="inline-flex min-h-11 items-center font-medium text-white underline-offset-4 hover:underline disabled:opacity-60"
                    >
                      {user?.avatar_url ? t("profile.changePhoto") : t("profile.uploadPhoto")}
                    </button>
                    {user?.avatar_url && (
                      <button
                        type="button"
                        onClick={removeAvatar}
                        disabled={avatarBusy}
                        className="inline-flex min-h-11 items-center font-medium text-red-100 underline-offset-4 hover:underline disabled:opacity-60"
                      >
                        {t("profile.removePhoto")}
                      </button>
                    )}
                    <span>{t("profile.avatarHint")}</span>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => selectTab("settings")}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-semibold text-teal-800 shadow-sm transition-colors hover:bg-teal-50"
                    >
                      <Settings2 className="h-4 w-4" />
                      {t("profile.editProfile")}
                    </button>
                    <Link
                      to="/upload"
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/15"
                    >
                      <Upload className="h-4 w-4" />
                      {t("nav.upload")}
                    </Link>
                    {SALES_ENABLED && (
                      <Link
                        to="/vendeur"
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/15"
                      >
                        <Store className="h-4 w-4" />
                        {t("profile.quickSeller")}
                      </Link>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 sm:min-w-[320px] sm:gap-3">
                <button
                  type="button"
                  onClick={() => selectTab("documents")}
                  aria-label={t("profile.statDocumentsAria")}
                  className="rounded-2xl bg-white/10 px-3 py-3 text-center backdrop-blur transition-colors hover:bg-white/20"
                >
                  <p className="text-xl font-bold sm:text-2xl">{docs.length}</p>
                  <p className="mt-0.5 text-xs font-medium uppercase tracking-wide text-teal-50">{t("profile.documentsStat")}</p>
                </button>
                <button
                  type="button"
                  onClick={() => selectTab("favorites")}
                  aria-label={t("profile.statFavoritesAria")}
                  className="rounded-2xl bg-white/10 px-3 py-3 text-center backdrop-blur transition-colors hover:bg-white/20"
                >
                  <p className="text-xl font-bold sm:text-2xl">{favoritesTotal}</p>
                  <p className="mt-0.5 text-xs font-medium uppercase tracking-wide text-teal-50">{t("profile.favoritesStat")}</p>
                </button>
                <button
                  type="button"
                  onClick={() => selectTab("credits")}
                  aria-label={t("profile.statCreditsAria")}
                  className="rounded-2xl bg-white/10 px-3 py-3 text-center backdrop-blur transition-colors hover:bg-white/20"
                >
                  <p className="text-xl font-bold sm:text-2xl">{credits}</p>
                  <p className="mt-0.5 text-xs font-medium uppercase tracking-wide text-teal-50">{t("profile.creditsStat")}</p>
                </button>
              </div>
            </div>
          </section>

          <nav
            aria-label={t("profile.sectionNav")}
            className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:hidden"
          >
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => selectTab(tab.id)}
                aria-current={activeTab === tab.id ? "page" : undefined}
                className={`flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                  activeTab === tab.id
                    ? "bg-teal-700 text-white shadow-sm"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
                }`}
              >
                <tab.icon className="h-4 w-4" />
                {tab.label}
              </button>
            ))}
          </nav>

          {activeTab === "overview" && (
            <div className="space-y-6">
              <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-6">
                <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-slate-100">
                  <LayoutDashboard className="h-4 w-4 text-teal-700 dark:text-teal-300" />
                  {t("profile.quickAccess")}
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("profile.overviewDesc")}</p>
                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Link to="/downloads" className="group flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 transition-colors hover:border-teal-200 hover:bg-teal-50/50 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-teal-800 dark:hover:bg-teal-950/20">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-teal-700 shadow-sm dark:bg-slate-800 dark:text-teal-300">
                      <Download className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900 dark:text-slate-100">{t("profile.quickDownloads")}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                  {SALES_ENABLED && (
                    <Link to="/mes-achats" className="group flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 transition-colors hover:border-teal-200 hover:bg-teal-50/50 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-teal-800 dark:hover:bg-teal-950/20">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-teal-700 shadow-sm dark:bg-slate-800 dark:text-teal-300">
                        <ShoppingBag className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900 dark:text-slate-100">{t("profile.quickPurchases")}</span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400 transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  )}
                  {SALES_ENABLED && (
                    <Link to="/vendeur" className="group flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 transition-colors hover:border-teal-200 hover:bg-teal-50/50 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-teal-800 dark:hover:bg-teal-950/20">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-teal-700 shadow-sm dark:bg-slate-800 dark:text-teal-300">
                        <Store className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900 dark:text-slate-100">{t("profile.quickSeller")}</span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400 transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  )}
                  <Link to="/credits" className="group flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 transition-colors hover:border-teal-200 hover:bg-teal-50/50 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-teal-800 dark:hover:bg-teal-950/20">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-teal-700 shadow-sm dark:bg-slate-800 dark:text-teal-300">
                      <Coins className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900 dark:text-slate-100">{t("profile.quickCredits")}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </div>
              </section>

              <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-6">
                <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-slate-100">
                  <User className="h-4 w-4 text-teal-700 dark:text-teal-300" />
                  {t("profile.accountSettings")}
                </h2>
                <div className="mt-4 space-y-3 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-400"><Mail className="h-4 w-4" />{t("profile.email")}</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${user?.email_verified ? "bg-green-50 text-green-700 dark:bg-green-950/40 dark:text-green-300" : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"}`}>
                      {user?.email_verified ? t("profile.verified") : t("profile.unverified")}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-400"><Shield className="h-4 w-4" />{t("profile.role")}</span>
                    <span className="font-medium text-slate-900 dark:text-slate-100">{user?.role === "admin" ? t("profile.roleAdmin") : t("profile.roleUser")}</span>
                  </div>
                  {user?.created_at && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-400"><CalendarDays className="h-4 w-4" />{t("profile.memberSince", { date: formatDate(user.created_at) })}</span>
                    </div>
                  )}
                  {SALES_ENABLED && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-400"><Store className="h-4 w-4" />{t("profile.sellerCardTitle")}</span>
                      <span className="font-medium text-slate-900 dark:text-slate-100">{sellerStatusLabel || t("profile.sellerCardNone")}</span>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => selectTab("settings")}
                  className="mt-5 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-teal-700 hover:underline dark:text-teal-300"
                >
                  {t("profile.editProfile")}
                  <ChevronRight className="h-4 w-4" />
                </button>
              </section>
            </div>
          )}

          {activeTab === "documents" && (
          <section id="profile-documents" className="scroll-mt-36 bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3 mb-5 sm:gap-4">
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">{t("profile.myDocs")}</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">{t("profile.docsTotal", { count: docs.length })}</p>
              </div>
              <Link to="/upload" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 sm:px-4">
                <Upload className="w-4 h-4" />
                {t("nav.upload")}
              </Link>
            </div>

            {docsLoading ? (
              <div className="grid grid-cols-1 gap-4 min-[360px]:grid-cols-2">
                {[0, 1].map((key) => <SkeletonCard key={key} />)}
              </div>
            ) : docs.length === 0 ? (
              <div className="py-4">
                <EmptyState message={t("profile.noDocs")} icon={FileText} />
                <div className="text-center">
                  <Link to="/upload" className="inline-flex min-h-11 items-center text-sm font-medium text-teal-700 dark:text-teal-300 hover:underline">
                    {t("profile.uploadFirstCta")}
                  </Link>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-4">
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
              <div className="mt-5">
                <Pagination page={currentDocsPage} totalPages={docsTotalPages} onPageChange={goToDocsPage} />
              </div>
            )}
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
              <div className="grid grid-cols-1 gap-4 min-[360px]:grid-cols-2">
                {[0, 1].map((key) => <SkeletonCard key={key} />)}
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
              <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-4">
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

          {activeTab === "notifications" && (
          <section className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm p-5 sm:p-6">
            <div className="mb-4">
              <h2 className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100">
                <Bell className="h-4 w-4 text-teal-700 dark:text-teal-300" />
                {t("profile.notifications")}
              </h2>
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
              {pushSupported && pushConfig.enabled && (
                <PreferenceToggle
                  label={t("profile.pushNotifications")}
                  description={t("profile.pushDescription")}
                  checked={pushEnabled}
                  disabled={pushBusy}
                  onChange={togglePush}
                />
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
    </div>
  );
}
