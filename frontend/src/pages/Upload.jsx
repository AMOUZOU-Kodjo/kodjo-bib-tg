import { useState, useRef } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { uploadDocument, suggestDocumentCategory, checkDocumentDuplicate } from "../api/documents";
import { generateDescription, suggestMetadata } from "../api/ai";
import toast from "react-hot-toast";
import { UploadCloud, FileText, X, CheckCircle2, Globe2, Lock, Lightbulb, Tag, PenLine, ArrowRight, ArrowLeft, AlertTriangle, Coins, Send, Loader2 } from "lucide-react";
import { Input, Button, FieldError, PageBackLink, SpamProtection, useSpamProtection } from "../components/ui";
import { useSiteSettings } from "../context/SiteSettingsContext";
import { useAuth } from "../context/AuthContext";
import WhatsAppPublishButton from "../components/documents/WhatsAppPublishButton";
import { TELEGRAM_CHANNEL_URL } from "../config/links";
import { formatCategoryName } from "../utils/document";
import { findCategoryByName } from "../utils/categories";
import useCategories from "../hooks/useCategories";
import useSeo from "../hooks/useSeo";
import { applyServerFieldErrors } from "../utils/validation";

const ALLOWED_EXTENSIONS = new Set([".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".txt"]);
const ALLOWED_ACCEPT = Array.from(ALLOWED_EXTENSIONS).join(",");

function formatFileSize(bytes, t) {
  if (!bytes) return "";
  const kb = bytes / 1024;
  if (kb < 1024) return t("upload.sizeKb", { value: kb.toFixed(1) });
  return t("upload.sizeMb", { value: (kb / 1024).toFixed(1) });
}

async function hashFile(file) {
  if (!globalThis.crypto?.subtle) return null;
  const digest = await globalThis.crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export default function Upload({ selling = false }) {
  const { maxUploadSizeMb, minDocumentPrice, creditsParUpload } = useSiteSettings();
  const { user, setUser } = useAuth();
  const { t } = useTranslation();
  useSeo({
    title: t(selling ? "upload.sellSeoTitle" : "upload.seoTitle"),
    description: t(selling ? "upload.sellSeoDesc" : "upload.seoDesc"),
    noIndex: true
  });
  const { categories } = useCategories();
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [tags, setTags] = useState("");
  const [step, setStep] = useState(selling ? "form" : "choice");
  const [visibility, setVisibility] = useState(selling ? "public" : "");
  const [price, setPrice] = useState("");
  const [sellerWhatsapp, setSellerWhatsapp] = useState("");
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [dragActive, setDragActive] = useState(false);
  const [suggestedCategory, setSuggestedCategory] = useState(null);
  const [suggestionApplied, setSuggestionApplied] = useState(false);
  const [createdDoc, setCreatedDoc] = useState(null);
  const [generatingDesc, setGeneratingDesc] = useState(false);
  const [suggestingMeta, setSuggestingMeta] = useState(false);
  const [duplicateInfo, setDuplicateInfo] = useState(null);
  const [checkingDuplicate, setCheckingDuplicate] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const spamGuard = useSpamProtection();
  const inputRef = useRef(null);
  const fileCheckIdRef = useRef(0);
  const uploadCredits = Math.max(0, Number(creditsParUpload) || 0);
  const paidCredits = Math.max(0, Number(user?.paid_credits) || 0);

  const chooseVisibility = (next) => {
    if (next === "private" && paidCredits < 1) {
      setStep("blocked");
      return;
    }
    setVisibility(next);
    setStep("form");
  };

  const handleSuggestMetadata = async () => {
    if (!file && !title.trim()) {
      toast.error(t("upload.toastMetaNeed"));
      return;
    }
    setSuggestingMeta(true);
    try {
      const res = await suggestMetadata({
        filename: file?.name,
        title: title.trim() || undefined,
        category: category || undefined,
        description: description.trim() || undefined
      });
      const meta = res.data || {};
      if (meta.title && !title.trim()) setTitle(meta.title);
      const suggestedMatch = meta.category ? findCategoryByName(categories, meta.category) : null;
      if (suggestedMatch) {
        setCategory(suggestedMatch.name);
        setCategoryId(suggestedMatch.id);
        setSuggestedCategory(suggestedMatch.name);
        setSuggestionApplied(true);
      }
      if (Array.isArray(meta.tags) && meta.tags.length && !tags.trim()) {
        setTags(meta.tags.join(", "));
      }
      toast.success(t("upload.toastMetaDone"));
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("upload.toastMetaErr"));
    } finally {
      setSuggestingMeta(false);
    }
  };

  const handleGenerateDescription = async () => {
    if (!file && !title.trim()) {
      toast.error(t("upload.toastDescNeed"));
      return;
    }
    setGeneratingDesc(true);
    try {
      const res = await generateDescription({
        filename: file?.name,
        title: title.trim() || undefined,
        category: category || undefined
      });
      if (res.data?.description) {
        setDescription(String(res.data.description).trim());
        toast.success(t("upload.toastDescDone"));
      }
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("upload.toastDescErr"));
    } finally {
      setGeneratingDesc(false);
    }
  };

  const handleFile = async (selectedFile) => {
    if (!selectedFile) return;
    const extension = `.${selectedFile.name.split(".").pop()?.toLowerCase() || ""}`;
    if (!ALLOWED_EXTENSIONS.has(extension)) {
      toast.error(t("upload.toastFormat"));
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    setFile(selectedFile);
    setFieldErrors((x) => ({ ...x, file: "" }));
    setSuggestedCategory(null);
    setSuggestionApplied(false);
    if (!title) {
      const nameWithoutExt = selectedFile.name.replace(/\.[^/.]+$/, "");
      setTitle(nameWithoutExt);
    }
    const checkId = ++fileCheckIdRef.current;
    setDuplicateInfo(null);
    setCheckingDuplicate(true);
    hashFile(selectedFile)
      .then((hash) => (hash ? checkDocumentDuplicate(hash) : null))
      .then((res) => {
        if (checkId !== fileCheckIdRef.current || !res) return;
        setDuplicateInfo(res.data || null);
      })
      .catch(() => {
        if (checkId === fileCheckIdRef.current) setDuplicateInfo(null);
      })
      .finally(() => {
        if (checkId === fileCheckIdRef.current) setCheckingDuplicate(false);
      });
    try {
      const res = await suggestDocumentCategory(selectedFile.name);
      const suggested = res.data?.suggestedCategory;
      if (suggested && !category) {
        setSuggestedCategory(suggested);
      }
    } catch (err) {
      // Ignorer silencieusement
    }
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!selling && visibility === "private" && paidCredits < 1) {
      setStep("blocked");
      return;
    }
    const tagCount = tags.split(",").map((tag) => tag.trim()).filter(Boolean).length;
    const nextErrors = {};
    if (!file) nextErrors.file = t("upload.toastFileReq");
    else if (file.size > maxUploadSizeMb * 1024 * 1024) nextErrors.file = t("upload.toastTooLarge", { max: maxUploadSizeMb });
    if (!title.trim()) nextErrors.title = t("upload.toastTitleReq");
    else if (title.trim().length > 200) nextErrors.title = t("upload.titleTooLong");
    if (description.trim().length > 5000) nextErrors.description = t("upload.descriptionTooLong");
    if (tagCount > 5) nextErrors.tags = t("upload.toastMaxTags");
    if (selling && !price.trim()) nextErrors.price = t("upload.priceRequired");
    else if (selling && (!Number.isFinite(Number(price)) || Number(price) < 0)) nextErrors.price = t("upload.priceInvalid");
    else if (selling && Number(price) > 0 && Number(price) < Number(minDocumentPrice || 0)) {
      nextErrors.price = t("upload.priceMinimum", { min: minDocumentPrice });
    }
    if (selling && !sellerWhatsapp.trim()) nextErrors.sellerWhatsapp = t("upload.whatsappRequired");
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    if (duplicateInfo?.duplicate) {
      return toast.error(
        duplicateInfo.document?.title
          ? t("upload.duplicateBlocked", { title: duplicateInfo.document.title })
          : t("upload.duplicateBlockedGeneric")
      );
    }
    const formData = new FormData();
    formData.append("file", file);
    formData.append("title", title.trim());
    if (description.trim()) formData.append("description", description.trim());
    if (categoryId) formData.append("categoryId", categoryId);
    if (category) formData.append("category", category);
    if (tags.trim()) formData.append("tags", tags.trim());
    formData.append("visibility", selling ? "public" : visibility);
    if (price.trim()) formData.append("price", price.trim());
    if (sellerWhatsapp.trim()) formData.append("sellerWhatsapp", sellerWhatsapp.trim());
    formData.append("website", spamGuard.spam.website);
    if (spamGuard.spam.turnstileToken) formData.append("turnstileToken", spamGuard.spam.turnstileToken);
    setLoading(true);
    setProgress(0);
    try {
      const { data } = await uploadDocument(formData, setProgress);
      setProgress(100);
      if (typeof data.credits === "number") {
        setUser((current) => (current
          ? {
            ...current,
            credits: data.credits,
            ...(typeof data.paidCredits === "number" ? { paid_credits: data.paidCredits } : {})
          }
          : current));
      }
      const savedBytes = (data.compression?.originalSize || 0) - (data.compression?.finalSize || 0);
      const savedPercent = data.compression?.originalSize
        ? Math.round((savedBytes / data.compression.originalSize) * 100)
        : 0;
      toast.success(
        data.compression?.background
          ? t("upload.toastBackgroundCompression")
          : visibility === "private"
          ? t("upload.toastPrivateDone")
          : savedBytes > 0
          ? t("upload.toastSaved", { size: formatFileSize(savedBytes, t), percent: savedPercent })
          : t("upload.toastDone")
      );
      setCreatedDoc(data.document || null);
      fileCheckIdRef.current += 1;
      setDuplicateInfo(null);
      setCheckingDuplicate(false);
      setFile(null);
      setTitle("");
      setDescription("");
      setCategory("");
      setCategoryId("");
      setTags("");
      setVisibility("public");
      setFieldErrors({});
      spamGuard.reset();
      if (inputRef.current) inputRef.current.value = "";
    } catch (err) {
      const apiError = err.response?.data?.error;
      if (apiError?.code === "DUPLICATE_DOCUMENT") {
        setDuplicateInfo({
          duplicate: true,
          document: apiError.document || null
        });
        toast.error(
          apiError.document?.title
            ? t("upload.duplicateBlocked", { title: apiError.document.title })
            : t("upload.duplicateBlockedGeneric")
        );
      } else if (apiError?.code === "INSUFFICIENT_CREDITS") {
        setStep("blocked");
      } else if (!applyServerFieldErrors(err, setFieldErrors)) {
        toast.error(apiError?.message || t("upload.toastError"));
      }
      spamGuard.reset();
    } finally {
      setLoading(false);
      setProgress(0);
    }
  };

  if (!selling && step === "choice") {
    return (
      <div className="mx-auto max-w-3xl pb-4 sm:pb-8">
        <div className="mb-6 sm:mb-8">
          <h1 className="mb-2 text-2xl font-bold text-slate-900 dark:text-slate-100 sm:text-3xl md:text-4xl">
            {t("upload.chooseTitle")}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 sm:text-base">
            {t("upload.chooseSubtitle")}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => chooseVisibility("public")}
            className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition-all hover:border-teal-400 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-teal-600"
          >
            <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300">
              <Globe2 className="h-6 w-6" />
            </span>
            <span className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {t("upload.choosePublicTitle")}
            </span>
            <span className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {t("upload.choosePublicDesc")}
            </span>
            <span className="mt-4 flex flex-col gap-2 text-sm text-slate-600 dark:text-slate-300">
              <span className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                {t("upload.choosePublicPerk", { count: uploadCredits })}
              </span>
              <span className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                {t("upload.publicNote")}
              </span>
            </span>
            <span className="mt-auto inline-flex items-center gap-2 pt-5 text-sm font-semibold text-teal-700 dark:text-teal-300">
              {t("upload.choosePublicCta")}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => chooseVisibility("private")}
            className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition-all hover:border-amber-400 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-amber-600"
          >
            <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
              <Lock className="h-6 w-6" />
            </span>
            <span className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {t("upload.choosePrivateTitle")}
            </span>
            <span className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {t("upload.choosePrivateDesc")}
            </span>
            <span className="mt-4 flex flex-col gap-2 text-sm text-slate-600 dark:text-slate-300">
              <span className="flex items-start gap-2">
                <Coins className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                {t("upload.choosePrivateCost")}
              </span>
              <span className="flex items-start gap-2">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                {t("upload.choosePrivateNoReward")}
              </span>
            </span>
            <span className={`mt-4 inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold ${
              paidCredits < 1
                ? "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
                : "bg-slate-100 text-slate-700 dark:bg-slate-700/60 dark:text-slate-200"
            }`}>
              {paidCredits < 1 && <AlertTriangle className="h-4 w-4" />}
              {paidCredits < 1
                ? t("upload.choosePrivateInsufficient")
                : t("upload.choosePrivateBalance", { count: paidCredits })}
            </span>
            <span className="mt-auto inline-flex items-center gap-2 pt-5 text-sm font-semibold text-amber-700 dark:text-amber-300">
              {t("upload.choosePrivateCta")}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </span>
          </button>
        </div>

        <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
          {t("upload.chooseNote")}
        </p>
      </div>
    );
  }

  if (!selling && step === "blocked") {
    return (
      <div className="mx-auto max-w-2xl pb-4 sm:pb-8">
        <div className="overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-sm dark:border-amber-500/30 dark:bg-slate-800">
          <div className="border-b border-amber-100 bg-amber-50/70 p-5 sm:p-6 dark:border-amber-500/20 dark:bg-amber-500/10">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                  {t("upload.blockedTitle")}
                </h1>
                <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                  {t("upload.blockedDesc")}
                </p>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-700 dark:bg-slate-900/40">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {t("upload.blockedAvailable")}
                </p>
                <p className="mt-1 text-3xl font-bold text-slate-900 dark:text-slate-100">{paidCredits}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t("upload.blockedCreditUnit")}</p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
                <p className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                  {t("upload.blockedRequired")}
                </p>
                <p className="mt-1 text-3xl font-bold text-amber-800 dark:text-amber-200">1</p>
                <p className="text-xs text-amber-700 dark:text-amber-300">{t("upload.blockedCreditUnit")}</p>
              </div>
            </div>

            <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">
              {t("upload.blockedHint")}
            </p>

            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <Link
                to="/credits"
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800"
              >
                <Coins className="h-4 w-4" />
                {t("upload.blockedBuy")}
              </Link>
              <button
                type="button"
                onClick={() => chooseVisibility("public")}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Globe2 className="h-4 w-4" />
                {t("upload.blockedPublic")}
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <button
                type="button"
                onClick={() => setStep("choice")}
                className="inline-flex items-center gap-1.5 font-medium text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              >
                <ArrowLeft className="h-4 w-4" />
                {t("upload.blockedBack")}
              </button>
              <Link to="/offres" className="font-medium text-teal-700 hover:text-teal-800 dark:text-teal-300 dark:hover:text-teal-200">
                {t("upload.blockedOffers")}
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl pb-4 sm:pb-8">
      <PageBackLink
        to={selling ? "/vendeur" : "/profile"}
        label={selling ? t("seller.title") : t("nav.myProfile")}
        className="mb-3"
      />
      <div className="mb-5 flex flex-col gap-3 sm:mb-8 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="mb-1.5 text-xl font-bold text-slate-900 dark:text-slate-100 sm:text-3xl md:text-4xl">{selling ? t("upload.sellTitle") : t("upload.title")}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 sm:text-base">{selling ? t("upload.sellSubtitle") : t("upload.subtitle")}</p>
        </div>
        {selling && (
          <Link
            to="/vendeur"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-4 py-2 text-sm font-medium text-teal-700 transition-colors hover:bg-teal-100 dark:border-teal-900/50 dark:bg-teal-950/30 dark:text-teal-300 dark:hover:bg-teal-900/40"
          >
            {t("upload.sellerDashboardLink")}
            <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>

      {createdDoc && (
        <div className="mb-6 rounded-2xl border border-teal-100 dark:border-teal-900 bg-teal-50 dark:bg-teal-950/40 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-teal-600" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-teal-900 dark:text-teal-100">{t("upload.deposited")}</p>
              <p className="truncate text-sm text-teal-800 dark:text-teal-200">{createdDoc.title}</p>
            </div>
            <button
              type="button"
              onClick={() => setCreatedDoc(null)}
              aria-label={t("upload.close")}
              className="rounded-lg p-1 text-teal-700 dark:text-teal-300 transition-colors hover:bg-teal-100 dark:hover:bg-teal-900/40"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <Link
              to={`/documents/${createdDoc.id}`}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800"
            >
              {t("upload.viewDoc")}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <WhatsAppPublishButton
              doc={createdDoc}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#25D366] bg-white dark:bg-slate-800 px-4 py-2.5 text-sm font-semibold text-emerald-700 transition-colors hover:bg-[#25D366]/10 disabled:cursor-not-allowed disabled:opacity-50 dark:text-emerald-300"
            />
          </div>
          <p className="mt-3 text-xs text-teal-700 dark:text-teal-300">
            {createdDoc.visibility === "public"
              ? t("upload.publicTelegram")
              : t("upload.privateTelegram")}
          </p>
          <a
            href={TELEGRAM_CHANNEL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-300 hover:text-teal-800 dark:hover:text-teal-200"
          >
            <Send className="h-3.5 w-3.5" />
            {t("upload.seeChannel")}
          </a>
        </div>
      )}

      <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 overflow-hidden">
        <form onSubmit={submit} className="divide-y divide-slate-100 dark:divide-slate-700" noValidate>
          <div className="p-4 sm:p-6 md:p-8">
            <label className="block text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">{t("upload.file")}</label>
            <div
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
              className={`relative rounded-xl border-2 border-dashed p-5 text-center transition-all sm:p-8 ${
                dragActive
                  ? "border-teal-500 bg-teal-50/50 dark:bg-teal-950/40"
                  : file
                  ? "border-teal-200 dark:border-teal-800 bg-teal-50/30 dark:bg-teal-950/40"
                  : "border-slate-200 dark:border-slate-700 hover:border-teal-400 hover:bg-slate-50/50 dark:hover:bg-slate-900/50"
              }`}
            >
              <input
                ref={inputRef}
                type="file"
                accept={ALLOWED_ACCEPT}
                onChange={(e) => handleFile(e.target.files?.[0])}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
              {file ? (
                <div className="flex items-center justify-between gap-3 text-left">
                  <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-100 dark:bg-teal-900/40 sm:h-12 sm:w-12">
                      <FileText className="w-6 h-6 text-teal-700 dark:text-teal-300" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900 dark:text-slate-100">{file.name}</p>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        {formatFileSize(file.size, t)}
                        {file.type && ` • ${file.type.split("/")[1]?.toUpperCase()}`}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                    e.stopPropagation();
                    fileCheckIdRef.current += 1;
                    setFile(null);
                    setSuggestedCategory(null);
                    setSuggestionApplied(false);
                    setDuplicateInfo(null);
                    setCheckingDuplicate(false);
                    if (inputRef.current) inputRef.current.value = "";
                  }}
                    className="shrink-0 rounded-lg p-2 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="w-5 h-5 text-slate-500 dark:text-slate-400" />
                  </button>
                </div>
              ) : (
                <>
                  <UploadCloud className="w-12 h-12 text-slate-500 dark:text-slate-400 mx-auto mb-3" />
                  <p className="text-slate-900 dark:text-slate-100 font-medium mb-1">
                    {t("upload.drop")}
                  </p>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mb-3">{t("upload.orClick")}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t("upload.maxSize", { max: maxUploadSizeMb })}</p>
                </>
              )}
            </div>
            <FieldError id="upload-file-error" message={fieldErrors.file} />
            {file && checkingDuplicate && (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{t("upload.duplicateChecking")}</p>
            )}
            {file && (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) && (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{t("upload.pdfCompressionNote")}</p>
            )}
            {file && duplicateInfo?.duplicate && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm dark:border-amber-900 dark:bg-amber-950/40">
                <p className="font-semibold text-amber-900 dark:text-amber-100">{t("upload.duplicateTitle")}</p>
                <p className="mt-1 text-amber-800 dark:text-amber-200">
                  {duplicateInfo.document?.title
                    ? t("upload.duplicateDesc", { title: duplicateInfo.document.title })
                    : t("upload.duplicateGenericDesc")}
                </p>
                {duplicateInfo.document?.id && (
                  <Link
                    to={`/documents/${duplicateInfo.document.id}`}
                    className="mt-2 inline-flex font-semibold text-amber-900 underline dark:text-amber-100"
                  >
                    {t("upload.duplicateView")}
                  </Link>
                )}
              </div>
            )}
          </div>

          <div className="space-y-6 p-4 sm:p-6 md:p-8">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{t("upload.titleLabel")}</label>
                <button
                  type="button"
                  onClick={handleSuggestMetadata}
                  disabled={suggestingMeta || loading}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-teal-700 transition-colors hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-60 dark:text-teal-300 dark:hover:bg-teal-950/40"
                >
                  {suggestingMeta ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Lightbulb className="h-3.5 w-3.5" />}
                  {suggestingMeta ? t("upload.suggesting") : t("upload.suggestAi")}
                </button>
              </div>
              <Input
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setFieldErrors((x) => ({ ...x, title: "" }));
                }}
                placeholder={t("upload.titlePlaceholder")}
                aria-invalid={Boolean(fieldErrors.title)}
                aria-describedby={fieldErrors.title ? "upload-title-error" : undefined}
                required
              />
              <FieldError id="upload-title-error" message={fieldErrors.title} />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">{t("upload.category")}</label>
                <select
                value={categoryId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  const selected = categories
                    .flatMap((root) => [root, ...(root.children || [])])
                    .find((item) => String(item.id) === String(nextId));
                  setCategoryId(nextId);
                  setCategory(selected?.name || "");
                  if (nextId) {
                    setSuggestedCategory(null);
                    setSuggestionApplied(false);
                  }
                }}
                className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent bg-white dark:bg-slate-800"
              >
                <option value="">{t("upload.selectCategory")}</option>
                {categories.map((root) => (
                  <optgroup key={root.id} label={formatCategoryName(root.name, t)}>
                    <option value={root.id}>{formatCategoryName(root.name, t)}</option>
                    {(root.children || []).map((child) => (
                      <option key={child.id} value={child.id}>
                        {formatCategoryName(child.name, t)}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              {suggestedCategory && !categoryId && !suggestionApplied && (
                <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-teal-50 dark:bg-teal-950/40 px-3 py-2 text-xs text-teal-800 dark:text-teal-200">
                  <Tag className="w-4 h-4" />
                  <span>
                    {t("upload.autoSuggestion")} <strong>{suggestedCategory}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const selected = findCategoryByName(categories, suggestedCategory);
                      setCategory(suggestedCategory);
                      setCategoryId(selected?.id || "");
                      setSuggestionApplied(true);
                      setSuggestedCategory(null);
                    }}
                    className="ml-auto rounded-md bg-teal-700 px-2.5 py-1 text-white hover:bg-teal-800"
                  >
                    Appliquer
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSuggestedCategory(null);
                      setSuggestionApplied(false);
                    }}
                    className="rounded-md px-2.5 py-1 text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/40"
                  >
                    Ignorer
                  </button>
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">{t("upload.tags")}</label>
              <Input
                value={tags}
                onChange={(e) => {
                  setTags(e.target.value);
                  setFieldErrors((x) => ({ ...x, tags: "" }));
                }}
                placeholder={t("upload.tagsPlaceholder")}
                aria-invalid={Boolean(fieldErrors.tags)}
                aria-describedby={fieldErrors.tags ? "upload-tags-error" : undefined}
                maxLength={240}
              />
              <FieldError id="upload-tags-error" message={fieldErrors.tags} />
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("upload.tagsHint")}</p>
            </div>

            {!selling && (
              <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700 dark:bg-slate-900/40">
                <div className="flex items-start gap-3">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    visibility === "private"
                      ? "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300"
                      : "bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300"
                  }`}>
                    {visibility === "private" ? <Lock className="h-5 w-5" /> : <Globe2 className="h-5 w-5" />}
                  </span>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {t("upload.chosenVisibility")}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {visibility === "private" ? t("upload.private") : t("upload.public")}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {visibility === "private" ? t("upload.privateNote") : t("upload.publicNote")}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStep("choice")}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {t("upload.changeVisibility")}
                </button>
              </div>
            )}
            {selling && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 dark:border-amber-900/50 dark:bg-amber-950/20">
                <h3 className="mb-3 text-sm font-bold text-amber-900 dark:text-amber-200">{t("upload.saleInfo")}</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">{t("upload.price")} <span className="text-red-500">*</span></label>
                    <Input type="number" min={minDocumentPrice || 0} step="0.01" value={price} onChange={(e) => { setPrice(e.target.value); setFieldErrors((x) => ({ ...x, price: "" })); }} aria-invalid={Boolean(fieldErrors.price)} aria-describedby={fieldErrors.price ? "upload-price-error" : (Number(minDocumentPrice) > 0 ? "upload-price-hint" : undefined)} placeholder={t("upload.pricePlaceholder")} />
                    <FieldError id="upload-price-error" message={fieldErrors.price} />
                    {Number(minDocumentPrice) > 0 && (
                      <p id="upload-price-hint" className="mt-1 text-xs text-amber-700 dark:text-amber-300">{t("upload.priceMinHint", { min: minDocumentPrice })}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">{t("upload.sellerWhatsapp")} <span className="text-red-500">*</span></label>
                    <Input type="text" value={sellerWhatsapp} onChange={(e) => { setSellerWhatsapp(e.target.value); setFieldErrors((x) => ({ ...x, sellerWhatsapp: "" })); }} aria-invalid={Boolean(fieldErrors.sellerWhatsapp)} aria-describedby={fieldErrors.sellerWhatsapp ? "upload-whatsapp-error" : undefined} placeholder={t("upload.sellerWhatsappPlaceholder")} />
                    <FieldError id="upload-whatsapp-error" message={fieldErrors.sellerWhatsapp} />
                  </div>
                </div>
                <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">{t("upload.saleHint")}</p>
              </div>
            )}

            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{t("upload.description")}</label>
                <button
                  type="button"
                  onClick={handleGenerateDescription}
                  disabled={generatingDesc || loading}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-teal-700 transition-colors hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-60 dark:text-teal-300 dark:hover:bg-teal-950/40"
                >
                  {generatingDesc ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PenLine className="h-3.5 w-3.5" />}
                  {generatingDesc ? t("upload.generating") : t("upload.generateAi")}
                </button>
              </div>
              <textarea
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  setFieldErrors((x) => ({ ...x, description: "" }));
                }}
                aria-invalid={Boolean(fieldErrors.description)}
                aria-describedby={fieldErrors.description ? "upload-description-error" : undefined}
                className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent"
                rows={5}
                placeholder={t("upload.descPlaceholder")}
              />
              <FieldError id="upload-description-error" message={fieldErrors.description} />
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t("upload.optional")}</p>
            </div>
          </div>

          <div className="bg-slate-50/50 dark:bg-slate-900/50 p-4 sm:p-6 md:p-8">
            {loading && (
              <div className="mb-4">
                <div className="mb-1 flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
                  <span>{progress < 100 ? t("upload.sending") : t("upload.processing")}</span>
                  <span>{progress}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={progress}>
                  <div className="h-full rounded-full bg-teal-600 transition-all duration-300" style={{ width: `${progress}%` }} />
                </div>
              </div>
            )}
            <SpamProtection {...spamGuard.spamProps} />
            <Button
              type="submit"
              className="flex w-full items-center justify-center gap-2 sm:w-auto sm:px-8"
              disabled={loading || checkingDuplicate || Boolean(duplicateInfo?.duplicate)}
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  {t("upload.submitting")}
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-5 h-5" />
                  {t("upload.submit")}
                </>
              )}
            </Button>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-3">
              {visibility === "private"
                ? t("upload.privateNote")
                : t("upload.publicNote")}
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
