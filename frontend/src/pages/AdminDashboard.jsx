import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getStats, getAdminAnalytics, getUsers, updateUser, deleteUserAdmin, getAllDocuments, deleteDocumentAdmin, bulkDeleteDocuments, bulkUpdateDocumentsVisibility, getAdminSettings, updateAdminSettings, getAdminReports, updateAdminReportStatus, getAdminAudit, exportAdminData, getAdminCreditOrders, reviewAdminCreditOrder, broadcastAdmin, getAdminSellers, updateAdminSeller, getAdminSellerPayouts, updateAdminSellerPayout, getAdminFinance } from "../api/admin";
import { Users, FileText, Download, MessageCircle, Shield, Trash2, Search, Settings, BookOpen, MailCheck, MailX, RefreshCw, Lock, Globe2, Flag, Check, X, History, BarChart3, HardDrive, Pencil, Coins, Save, RotateCcw, Wallet, Plus, Smartphone, FolderTree, Mail, Loader2, Eye, Home, User, CircleDollarSign } from "lucide-react";
import { Card, Button, Input, Select, Pagination, Toggle, Skeleton, FieldError } from "../components/ui";
import CategoryManager from "../components/categories/CategoryManager";
import AdminDocumentCard from "../components/documents/AdminDocumentCard";
import WorkspaceLayout from "../components/layout/WorkspaceLayout";
import { logout } from "../api/auth";
import { APP_VERSION } from "../config/version";
import toast from "react-hot-toast";
import { formatDate, formatSize } from "../utils/format";
import { formatDocumentTitle } from "../utils/document";
import { useTranslation } from "react-i18next";
import { useSiteSettings } from "../context/SiteSettingsContext";
import { useAuth } from "../context/AuthContext";
import { useConfirm } from "../context/ConfirmContext";
import { DOCUMENTS_PER_PAGE } from "../utils/pagination";
import useSeo from "../hooks/useSeo";
import useDialog from "../hooks/useDialog";
import { useLiveVersion } from "../context/LiveUpdatesContext";
import { applyServerFieldErrors, isEmail } from "../utils/validation";

const AUDIT_PER_PAGE = 30;
const USERS_PER_PAGE = 10;

const userRoleLabel = (role, t) => (role === "admin" ? t("admin.adminRole") : t("admin.memberRole"));

const settingsKey = (value) => JSON.stringify({
  siteName: String(value?.siteName ?? "").trim(),
  siteTagline: String(value?.siteTagline ?? "").trim(),
  contactEmail: String(value?.contactEmail ?? "").trim().toLowerCase(),
  creditsInitiaux: Number(value?.creditsInitiaux) || 0,
  creditsParUpload: Number(value?.creditsParUpload) || 0,
  maxUploadSizeMb: Number(value?.maxUploadSizeMb) || 0,
  minDocumentPrice: Number(value?.minDocumentPrice) || 0,
  minPayout: Number(value?.minPayout) || 0,
  maxPayout: Number(value?.maxPayout) || 0,
  commissionRate: Number(value?.commissionRate) || 0,
  payoutDelayHours: Number(value?.payoutDelayHours) || 0,
  featuredCostCredits: Number(value?.featuredCostCredits) || 0,
  featuredDurationDays: Number(value?.featuredDurationDays) || 0,
  allowRegistrations: Boolean(value?.allowRegistrations),
  publicBrowsing: Boolean(value?.publicBrowsing),
  creditPacks: Array.isArray(value?.creditPacks) ? value.creditPacks : [],
  tMoneyNumber: String(value?.tMoneyNumber ?? "").trim(),
  moovNumber: String(value?.moovNumber ?? "").trim(),
  beneficiaryName: String(value?.beneficiaryName ?? "").trim()
});

export default function AdminDashboard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const { refreshSettings } = useSiteSettings();
  const { user: currentUser, setUser } = useAuth();
  const [stats, setStats] = useState({ users: 0, documents: 0, downloads: 0, comments: 0 });
  const [analytics, setAnalytics] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [analyticsDays, setAnalyticsDays] = useState(30);
  const [analyticsRefresh, setAnalyticsRefresh] = useState(0);
  const [activityMetric, setActivityMetric] = useState("documents");
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState([]);
  const [docs, setDocs] = useState([]);
  const [reports, setReports] = useState([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [creditOrders, setCreditOrders] = useState([]);
  const [creditOrdersLoading, setCreditOrdersLoading] = useState(false);
  const [sellers, setSellers] = useState([]);
  const [sellersLoading, setSellersLoading] = useState(false);
  const [sellerActionId, setSellerActionId] = useState(null);
  const [sellerPayouts, setSellerPayouts] = useState([]);
  const [sellerPayoutsLoading, setSellerPayoutsLoading] = useState(false);
  const [payoutActionId, setPayoutActionId] = useState(null);
  const [finance, setFinance] = useState(null);
  const [creditOrdersFilter, setCreditOrdersFilter] = useState("pending");
  const [reviewingOrderId, setReviewingOrderId] = useState(null);
  const [docsPage, setDocsPage] = useState(1);
  const [docsVisibilityFilter, setDocsVisibilityFilter] = useState("all");
  const [docsCategoryFilter, setDocsCategoryFilter] = useState("all");
  const [docsSort, setDocsSort] = useState("recent");
  const [selectedDocIds, setSelectedDocIds] = useState([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [busyVisibilityId, setBusyVisibilityId] = useState(null);
  const [audit, setAudit] = useState([]);
  const [auditPage, setAuditPage] = useState(1);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditRefresh, setAuditRefresh] = useState(0);
  const [activeTab, setActiveTab] = useState("overview");
  const [broadcastSubject, setBroadcastSubject] = useState("");
  const [broadcastMessage, setBroadcastMessage] = useState("");
  const [broadcastFiles, setBroadcastFiles] = useState([]);
  const [broadcastLoading, setBroadcastLoading] = useState(false);
  const [searchUser, setSearchUser] = useState("");
  const [usersPage, setUsersPage] = useState(1);
  const [editUserId, setEditUserId] = useState(null);
  const [editDisplayName, setEditDisplayName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editRole, setEditRole] = useState("user");
  const [editEmailVerified, setEditEmailVerified] = useState("non");
  const [editCredits, setEditCredits] = useState(0);
  const [editSaving, setEditSaving] = useState(false);
  const [editFieldErrors, setEditFieldErrors] = useState({});
  const [settingsFieldErrors, setSettingsFieldErrors] = useState({});
  const [broadcastFieldErrors, setBroadcastFieldErrors] = useState({});
  const [searchDoc, setSearchDoc] = useState("");
  const [settings, setSettings] = useState({
    siteName: "Archivia",
    siteTagline: "Plateforme de documents",
    contactEmail: "",
    creditsInitiaux: 0,
    creditsParUpload: 2,
    maxUploadSizeMb: 10,
    minDocumentPrice: 500,
    minPayout: 5000,
    maxPayout: 500000,
    commissionRate: 0.1,
    payoutDelayHours: 48,
    featuredCostCredits: 10,
    featuredDurationDays: 30,
    allowRegistrations: true,
    publicBrowsing: true,
    creditPacks: [],
    tMoneyNumber: "",
    moovNumber: "",
    beneficiaryName: ""
  });
  const [savedSettings, setSavedSettings] = useState(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const settingsDirty = savedSettings !== null && settingsKey(settings) !== settingsKey(savedSettings);
  const liveVersion = useLiveVersion(["admin", "documents", "users", "settings"]);

  useSeo({
    title: t("admin.title"),
    description: t("admin.desc"),
    noIndex: true
  });

  useEffect(() => {
    loadData();
  }, [liveVersion]);

  useEffect(() => {
    let cancelled = false;
    setAnalyticsLoading(true);
    getAdminAnalytics({ days: analyticsDays })
      .then((res) => {
        if (!cancelled) setAnalytics(res.data.analytics);
      })
      .catch(() => {
        if (!cancelled) toast.error(t("admin.statsLoadError"));
      })
      .finally(() => {
        if (!cancelled) setAnalyticsLoading(false);
      });
    return () => { cancelled = true; };
  }, [analyticsDays, analyticsRefresh, liveVersion]);

  const loadSellers = async () => {
    setSellersLoading(true);
    try {
      const res = await getAdminSellers();
      setSellers(res.data.sellers || []);
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("admin.loadError"));
    } finally {
      setSellersLoading(false);
    }
  };

  const loadSellerPayouts = async () => {
    setSellerPayoutsLoading(true);
    try {
      const [res, financeRes] = await Promise.all([
        getAdminSellerPayouts(),
        getAdminFinance().catch(() => null)
      ]);
      setSellerPayouts(res.data.payouts || []);
      setFinance(financeRes?.data || null);
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("admin.loadError"));
    } finally {
      setSellerPayoutsLoading(false);
    }
  };

  const handleSellerStatus = async (seller, status) => {
    setSellerActionId(seller.user_id);
    try {
      const res = await updateAdminSeller(seller.user_id, { status });
      setSellers((prev) => prev.map((item) => (item.user_id === seller.user_id ? { ...item, ...res.data.seller } : item)));
      toast.success("Statut vendeur mis à jour");
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("admin.loadError"));
    } finally {
      setSellerActionId(null);
    }
  };

  const handleSellerBadge = async (seller) => {
    setSellerActionId(seller.user_id);
    try {
      const res = await updateAdminSeller(seller.user_id, {
        status: seller.status || "pending",
        verifiedBadge: !seller.verified_badge
      });
      setSellers((prev) => prev.map((item) => (item.user_id === seller.user_id ? { ...item, ...res.data.seller } : item)));
      toast.success(res.data.seller.verified_badge ? "Badge vérifié accordé" : "Badge vérifié retiré");
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("admin.loadError"));
    } finally {
      setSellerActionId(null);
    }
  };

  const handlePayoutStatus = async (payout, status) => {
    setPayoutActionId(payout.id);
    try {
      const res = await updateAdminSellerPayout(payout.id, { status });
      setSellerPayouts((prev) => prev.map((item) => (item.id === payout.id ? { ...item, ...res.data.payout } : item)));
      toast.success(status === "approved" ? "Retrait approuvé" : "Retrait annulé");
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("admin.loadError"));
    } finally {
      setPayoutActionId(null);
    }
  };

  useEffect(() => {
    if (activeTab === "sellers") loadSellers();
    if (activeTab === "sellerPayouts") loadSellerPayouts();
  }, [activeTab]);

  const loadData = async () => {
    setLoading(true);
    setCreditOrdersLoading(true);
    try {
      const [statsRes, usersRes, docsRes, settingsRes, reportsRes, ordersRes] = await Promise.all([
        getStats(),
        getUsers(),
        getAllDocuments(),
        getAdminSettings().catch(() => null),
        getAdminReports().catch(() => null),
        getAdminCreditOrders().catch(() => null)
      ]);
      setStats(statsRes.data.stats);
      setUsers(usersRes.data.users || []);
      setDocs(docsRes.data.documents || []);
      setReports(reportsRes?.data?.reports || []);
      setCreditOrders(ordersRes?.data?.orders || []);
      if (settingsRes?.data?.settings) {
        setSettings(settingsRes.data.settings);
        setSavedSettings(settingsRes.data.settings);
      }
    } catch (err) {
      toast.error(t("admin.loadError"));
    } finally {
      setLoading(false);
      setReportsLoading(false);
      setCreditOrdersLoading(false);
    }
  };

  const handleUpdateUser = async (id, data) => {
    try {
      await updateUser(id, data);
      toast.success(t("admin.userUpdated"));
      await loadData();
      return true;
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("admin.updateError"));
      return false;
    }
  };

  const handleToggleVerified = (target) => {
    handleUpdateUser(target.id, { email_verified: !target.email_verified });
  };

  const closeEditUser = () => {
    if (editSaving) return;
    setEditUserId(null);
  };
  const editUserDialogRef = useDialog(closeEditUser, Boolean(editUserId));

  const handleSubmitEditUser = async (e) => {
    e.preventDefault();
    if (!editUserId) return;
    const target = users.find((u) => u.id === editUserId);
    if (!target) {
      toast.error(t("admin.userNotFound"));
      setEditUserId(null);
      return;
    }
    const displayName = editDisplayName.trim();
    const email = editEmail.trim();
    const credits = Number(editCredits);
    const nextErrors = {};
    if (!displayName) nextErrors.display_name = t("common.requiredField");
    else if (displayName.length < 2 || displayName.length > 60) nextErrors.display_name = t("admin.displayNameInvalid");
    if (!email) nextErrors.email = t("common.requiredField");
    else if (!isEmail(email) || email.length > 254) nextErrors.email = t("common.invalidEmail");
    if (!Number.isInteger(credits) || credits < 0 || credits > 1000000) nextErrors.credits = t("admin.creditsInvalid");
    setEditFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setEditSaving(true);
    const updated = await handleUpdateUser(editUserId, {
      display_name: displayName,
      email,
      role: editRole,
      credits,
      email_verified: editEmailVerified === "oui",
    });
    setEditSaving(false);
    if (updated) setEditUserId(null);
  };

  const handleDeleteUser = async (target) => {
    if (target.id === currentUser?.id) {
      toast.error(t("admin.cannotDeleteSelf"));
      return;
    }
    if (!(await confirm({ message: t("admin.deleteUserConfirm", { name: target.display_name }), confirmLabel: t("common.delete") }))) return;
    try {
      await deleteUserAdmin(target.id);
      if (editUserId === target.id) setEditUserId(null);
      toast.success(t("admin.userDeleted"));
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("admin.deleteError"));
    }
  };

  const handleReportStatus = async (report, status) => {
    try {
      await updateAdminReportStatus(report.id, status);
      setReports((list) => list.map((item) => item.id === report.id ? { ...item, status, resolved_at: status === "pending" ? null : new Date().toISOString() } : item));
      toast.success(status === "resolved" ? t("admin.reportResolved") : status === "dismissed" ? t("admin.reportDismissed") : t("admin.reportReopened"));
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("admin.reportUpdateError"));
    }
  };

  const handleReviewCreditOrder = async (order, status) => {
    let note = "";
    if (status === "rejected") {
      note = window.prompt(t("admin.orderRejectPrompt"), "");
      if (note === null) return;
    } else if (!(await confirm({ message: t("admin.orderApproveConfirm", { reference: order.reference, credits: order.credits }), confirmLabel: t("common.confirm"), tone: "primary" }))) {
      return;
    }
    setReviewingOrderId(order.id);
    try {
      await reviewAdminCreditOrder(order.id, { status, note });
      toast.success(status === "approved" ? t("admin.orderApproved") : t("admin.orderRejected"));
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("admin.orderReviewError"));
    } finally {
      setReviewingOrderId(null);
    }
  };

  const handleBroadcast = async () => {
    const subject = broadcastSubject.trim();
    const message = broadcastMessage.trim();
    const nextErrors = {};
    if (!subject) nextErrors.subject = t("common.requiredField");
    else if (subject.length > 120) nextErrors.subject = t("common.fieldTooLong");
    if (!message) nextErrors.message = t("common.requiredField");
    else if (message.length > 10000) nextErrors.message = t("admin.messageTooLong");
    setBroadcastFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setBroadcastLoading(true);
    try {
      const formData = new FormData();
      formData.append("subject", subject);
      formData.append("message", message);
      broadcastFiles.forEach((file) => formData.append("attachments", file));
      const res = await broadcastAdmin(formData);
      toast.success(t("admin.broadcastSent", { sent: res.data.sent, total: res.data.total }));
      setBroadcastSubject("");
      setBroadcastMessage("");
      setBroadcastFiles([]);
      setBroadcastFieldErrors({});
    } catch (err) {
      if (!applyServerFieldErrors(err, setBroadcastFieldErrors)) {
        toast.error(err.response?.data?.error?.message || t("admin.broadcastError"));
      }
    } finally {
      setBroadcastLoading(false);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    const siteName = String(settings.siteName ?? "").trim();
    const siteTagline = String(settings.siteTagline ?? "").trim();
    const contactEmail = String(settings.contactEmail ?? "").trim();
    const creditsInitiaux = Number(settings.creditsInitiaux);
    const creditsParUpload = Number(settings.creditsParUpload);
    const maxUploadSizeMb = Number(settings.maxUploadSizeMb);
    const minDocumentPrice = Number(settings.minDocumentPrice);
    const minPayout = Number(settings.minPayout);
    const maxPayout = Number(settings.maxPayout);
    const commissionRate = Number(settings.commissionRate);
    const payoutDelayHours = Number(settings.payoutDelayHours);
    const featuredCostCredits = Number(settings.featuredCostCredits);
    const featuredDurationDays = Number(settings.featuredDurationDays);
    const tMoneyNumber = String(settings.tMoneyNumber ?? "").trim();
    const moovNumber = String(settings.moovNumber ?? "").trim();
    const beneficiaryName = String(settings.beneficiaryName ?? "").trim();
    if (!siteName) nextErrors.siteName = t("common.requiredField");
    else if (siteName.length > 60) nextErrors.siteName = t("admin.siteNameInvalid");
    if (siteTagline.length > 120) nextErrors.siteTagline = t("common.fieldTooLong");
    if (!contactEmail) nextErrors.contactEmail = t("common.requiredField");
    else if (!isEmail(contactEmail)) nextErrors.contactEmail = t("common.invalidEmail");
    if (!Number.isInteger(creditsInitiaux) || creditsInitiaux < 0 || creditsInitiaux > 1000) {
      nextErrors.creditsInitiaux = t("admin.creditsRangeInvalid");
    }
    if (!Number.isInteger(creditsParUpload) || creditsParUpload < 0 || creditsParUpload > 1000) {
      nextErrors.creditsParUpload = t("admin.creditsRangeInvalid");
    }
    if (!Number.isInteger(maxUploadSizeMb) || maxUploadSizeMb < 1 || maxUploadSizeMb > 100) {
      nextErrors.maxUploadSizeMb = t("admin.maxUploadInvalid");
    }
    if (!Number.isInteger(minDocumentPrice) || minDocumentPrice < 0 || minDocumentPrice > 100000000) {
      nextErrors.minDocumentPrice = t("admin.amountInvalid");
    }
    if (!Number.isInteger(minPayout) || minPayout < 0 || minPayout > 100000000) {
      nextErrors.minPayout = t("admin.amountInvalid");
    }
    if (!Number.isInteger(maxPayout) || maxPayout < 0 || maxPayout > 100000000) {
      nextErrors.maxPayout = t("admin.amountInvalid");
    } else if (maxPayout > 0 && minPayout > maxPayout) {
      nextErrors.maxPayout = t("admin.payoutBoundsInvalid");
    }
    if (!Number.isFinite(commissionRate) || commissionRate < 0 || commissionRate > 0.5) {
      nextErrors.commissionRate = t("admin.commissionInvalid");
    }
    if (!Number.isInteger(payoutDelayHours) || payoutDelayHours < 0 || payoutDelayHours > 720) {
      nextErrors.payoutDelayHours = t("admin.payoutDelayInvalid");
    }
    if (!Number.isInteger(featuredCostCredits) || featuredCostCredits < 0 || featuredCostCredits > 100000) {
      nextErrors.featuredCostCredits = t("admin.creditsRangeInvalid");
    }
    if (!Number.isInteger(featuredDurationDays) || featuredDurationDays < 1 || featuredDurationDays > 365) {
      nextErrors.featuredDurationDays = t("admin.featuredDurationInvalid");
    }
    if (!/^[0-9+() .-]{0,30}$/.test(tMoneyNumber)) nextErrors.tMoneyNumber = t("admin.phoneInvalid");
    if (!/^[0-9+() .-]{0,30}$/.test(moovNumber)) nextErrors.moovNumber = t("admin.phoneInvalid");
    if (beneficiaryName.length > 80) nextErrors.beneficiaryName = t("common.fieldTooLong");
    const packs = Array.isArray(settings.creditPacks) ? settings.creditPacks : [];
    if (packs.length > 8) nextErrors.creditPacks = t("admin.packsInvalid");
    packs.forEach((pack, index) => {
      const label = String(pack.label ?? "").trim();
      const credits = Number(pack.credits);
      const bonus = pack.bonus === undefined || pack.bonus === "" ? 0 : Number(pack.bonus);
      const price = Number(pack.price);
      if (!label) nextErrors[`packLabel-${index}`] = t("common.requiredField");
      else if (label.length > 40) nextErrors[`packLabel-${index}`] = t("common.fieldTooLong");
      if (!Number.isInteger(credits) || credits < 1 || credits > 100000) nextErrors[`packCredits-${index}`] = t("admin.creditsRangeInvalid");
      if (!Number.isInteger(bonus) || bonus < 0 || bonus > 100000) nextErrors[`packBonus-${index}`] = t("admin.creditsRangeInvalid");
      if (!Number.isInteger(price) || price < 0 || price > 100000000) nextErrors[`packPrice-${index}`] = t("admin.priceInvalid");
    });
    setSettingsFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setSavingSettings(true);
    try {
      const res = await updateAdminSettings({
        siteName,
        siteTagline,
        contactEmail,
        creditsInitiaux,
        creditsParUpload,
        maxUploadSizeMb,
        minDocumentPrice,
        minPayout,
        maxPayout,
        commissionRate,
        payoutDelayHours,
        featuredCostCredits,
        featuredDurationDays,
        allowRegistrations: Boolean(settings.allowRegistrations),
        publicBrowsing: Boolean(settings.publicBrowsing),
        creditPacks: settings.creditPacks,
        tMoneyNumber,
        moovNumber,
        beneficiaryName
      });
      setSettings(res.data.settings);
      setSavedSettings(res.data.settings);
      setSettingsFieldErrors({});
      await refreshSettings();
      toast.success(t("admin.settingsSaved"));
    } catch (err) {
      if (!applyServerFieldErrors(err, setSettingsFieldErrors)) {
        toast.error(err.response?.data?.error?.message || t("admin.saveError"));
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const handleResetSettings = () => {
    if (savedSettings) setSettings(savedSettings);
    else {
      setSettings({
        siteName: "Archivia",
        siteTagline: "Plateforme de documents",
        contactEmail: "",
        creditsInitiaux: 0,
        creditsParUpload: 2,
        maxUploadSizeMb: 10,
        minDocumentPrice: 500,
        minPayout: 5000,
        maxPayout: 500000,
        commissionRate: 0.1,
        payoutDelayHours: 48,
        featuredCostCredits: 10,
        featuredDurationDays: 30,
        allowRegistrations: true,
        publicBrowsing: true,
        creditPacks: [],
        tMoneyNumber: "",
        moovNumber: "",
        beneficiaryName: ""
      });
    }
  };

  const updateCreditPack = (index, field, value) => {
    setSettings((current) => ({
      ...current,
      creditPacks: (current.creditPacks || []).map((pack, packIndex) => (
        packIndex === index ? { ...pack, [field]: value } : pack
      ))
    }));
    const key = `pack${field.charAt(0).toUpperCase()}${field.slice(1)}-${index}`;
    setSettingsFieldErrors((current) => {
      if (!current[key] && !current.creditPacks) return current;
      const next = { ...current };
      delete next[key];
      delete next.creditPacks;
      return next;
    });
  };

  const addCreditPack = () => {
    setSettings((current) => ({
      ...current,
      creditPacks: [
        ...(current.creditPacks || []),
        {
          id: `pack-${Date.now().toString(36)}`,
          label: t("admin.defaultPackLabel"),
          credits: 10,
          price: 500
        }
      ]
    }));
    setSettingsFieldErrors((current) => ({ ...current, creditPacks: "" }));
  };

  const removeCreditPack = (index) => {
    setSettings((current) => ({
      ...current,
      creditPacks: (current.creditPacks || []).filter((_, packIndex) => packIndex !== index)
    }));
    setSettingsFieldErrors((current) => {
      const next = {};
      for (const [key, value] of Object.entries(current)) {
        if (!key.startsWith("pack") || key === "creditPacks") next[key] = value;
      }
      return next;
    });
  };

  const handleDeleteDoc = async (doc) => {
    if (!(await confirm({ message: t("admin.deleteDocConfirm", { title: formatDocumentTitle(doc.title, t) }), confirmLabel: t("common.delete") }))) return;
    try {
      await deleteDocumentAdmin(doc.id);
      toast.success(t("admin.docDeleted"));
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("admin.deleteError"));
    }
  };

  const toggleDocSelection = (id) => {
    setSelectedDocIds((prev) => prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]);
  };

  const handleBulkVisibility = async (visibility) => {
    if (selectedDocIds.length === 0) return;
    if (visibility === "public") {
      const locked = docs.filter((doc) => selectedDocIds.includes(doc.id) && doc.visibility === "private");
      if (locked.length > 0) {
        toast.error(t("admin.privateCannotBePublic", { count: locked.length }));
        return;
      }
    }
    setBulkBusy(true);
    try {
      const res = await bulkUpdateDocumentsVisibility(selectedDocIds, visibility);
      toast.success(t("admin.bulkVisibilityDone", { count: res.data.updated, visibility: visibility === "public" ? t("admin.public") : t("admin.private") }));
      setSelectedDocIds([]);
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("admin.bulkUpdateError"));
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedDocIds.length === 0) return;
    if (!(await confirm({ message: t("admin.bulkDeleteConfirm", { count: selectedDocIds.length }), confirmLabel: t("common.delete") }))) return;
    setBulkBusy(true);
    try {
      const res = await bulkDeleteDocuments(selectedDocIds);
      toast.success(t("admin.bulkDeleteDone", { count: res.data.deleted }));
      setSelectedDocIds([]);
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("admin.bulkDeleteError"));
    } finally {
      setBulkBusy(false);
    }
  };

  const handleToggleDocVisibility = async (doc) => {
    if (doc.visibility === "private") {
      toast.error(t("admin.privateCannotBePublic", { count: 1 }));
      return;
    }
    const visibility = doc.visibility === "private" ? "public" : "private";
    setBusyVisibilityId(doc.id);
    try {
      await bulkUpdateDocumentsVisibility([doc.id], visibility);
      setDocs((current) => current.map((item) => (
        item.id === doc.id ? { ...item, visibility } : item
      )));
      toast.success(t("admin.visibilityUpdated"));
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("admin.visibilityUpdateError"));
    } finally {
      setBusyVisibilityId(null);
    }
  };

  const handleExport = async (type) => {
    try {
      const res = await exportAdminData(type);
      const url = URL.createObjectURL(new Blob([res.data], { type: "text/csv;charset=utf-8;" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `archives-${type}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success(t("admin.exportDone"));
    } catch {
      toast.error(t("admin.exportError"));
    }
  };

  useEffect(() => {
    if (activeTab !== "audit") return undefined;
    let cancelled = false;
    setAuditLoading(true);
    getAdminAudit({ page: auditPage, limit: AUDIT_PER_PAGE })
      .then((res) => {
        if (cancelled) return;
        setAudit(res.data.entries || []);
        setAuditTotal(res.data.total || 0);
      })
      .catch(() => {
        if (!cancelled) toast.error(t("admin.auditLoadError"));
      })
      .finally(() => {
        if (!cancelled) setAuditLoading(false);
      });
    return () => { cancelled = true; };
  }, [activeTab, auditPage, auditRefresh, liveVersion]);

  const cards = [
    { title: t("admin.statsUsers"), value: stats.users, icon: Users, color: "text-blue-600 bg-blue-100" },
    { title: t("admin.statsDocs"), value: stats.documents, icon: FileText, color: "text-green-700 bg-green-100" },
    { title: t("admin.statsDownloads"), value: stats.downloads, icon: Download, color: "text-purple-600 bg-purple-100" },
    { title: t("admin.statsComments"), value: stats.comments, icon: MessageCircle, color: "text-orange-600 bg-orange-100" },
  ];

  const activityMetrics = [
    { id: "documents", label: t("admin.statsDocs"), color: "bg-emerald-500" },
    { id: "users", label: t("admin.statsUsers"), color: "bg-blue-500" },
    { id: "downloads", label: t("admin.statsDownloads"), color: "bg-purple-500" },
    { id: "comments", label: t("admin.statsComments"), color: "bg-orange-500" }
  ];
  const activeMetric = activityMetrics.find((metric) => metric.id === activityMetric) || activityMetrics[0];
  const activityMax = Math.max(1, ...(analytics?.series || []).map((point) => Number(point[activeMetric.id]) || 0));
  const activityTotal = analytics?.totals || { users: 0, documents: 0, downloads: 0, comments: 0 };

  const userSearchTerm = searchUser.trim().toLowerCase();
  const filteredUsers = users.filter((u) => {
    if (!userSearchTerm) return true;
    return [u.display_name, u.email, userRoleLabel(u.role, t)]
      .some((value) => String(value ?? "").toLowerCase().includes(userSearchTerm));
  });

  const usersTotalPages = Math.max(1, Math.ceil(filteredUsers.length / USERS_PER_PAGE));
  const currentUsersPage = Math.min(usersPage, usersTotalPages);
  const pagedUsers = filteredUsers.slice(
    (currentUsersPage - 1) * USERS_PER_PAGE,
    currentUsersPage * USERS_PER_PAGE
  );

  const docCategories = [...new Set(docs.map((doc) => doc.category).filter(Boolean))]
    .sort((a, b) => String(a).localeCompare(String(b), "fr"));
  const publicDocsCount = docs.filter((doc) => doc.visibility !== "private").length;
  const privateDocsCount = docs.length - publicDocsCount;
  const docsFiltersActive = Boolean(searchDoc.trim()) || docsVisibilityFilter !== "all" || docsCategoryFilter !== "all" || docsSort !== "recent";

  const filteredDocs = docs
    .filter((doc) => {
      const query = searchDoc.trim().toLowerCase();
      const matchesQuery = !query || [
        doc.title,
        doc.author_name,
        doc.category,
        doc.original_filename,
        ...(Array.isArray(doc.tags) ? doc.tags : [])
      ].some((value) => String(value || "").toLowerCase().includes(query));
      const matchesVisibility = docsVisibilityFilter === "all" || doc.visibility === docsVisibilityFilter;
      const matchesCategory = docsCategoryFilter === "all" || doc.category === docsCategoryFilter;
      return matchesQuery && matchesVisibility && matchesCategory;
    })
    .sort((a, b) => {
      if (docsSort === "title") return String(a.title).localeCompare(String(b.title), "fr");
      if (docsSort === "downloads") return (b.download_count || 0) - (a.download_count || 0);
      if (docsSort === "popular") return (b.view_count || 0) - (a.view_count || 0);
      if (docsSort === "oldest") return new Date(a.created_at) - new Date(b.created_at);
      return new Date(b.created_at) - new Date(a.created_at);
    });

  const docsTotalPages = Math.max(1, Math.ceil(filteredDocs.length / DOCUMENTS_PER_PAGE));
  const currentDocsPage = Math.min(docsPage, docsTotalPages);
  const pagedDocs = filteredDocs.slice(
    (currentDocsPage - 1) * DOCUMENTS_PER_PAGE,
    currentDocsPage * DOCUMENTS_PER_PAGE
  );
  const pageDocIds = pagedDocs.map((doc) => doc.id);
  const filteredDocIds = filteredDocs.map((doc) => doc.id);
  const allPageDocsSelected = pageDocIds.length > 0 && pageDocIds.every((id) => selectedDocIds.includes(id));
  const allFilteredDocsSelected = filteredDocIds.length > 0 && filteredDocIds.every((id) => selectedDocIds.includes(id));

  const resetDocsFilters = () => {
    setSearchDoc("");
    setDocsVisibilityFilter("all");
    setDocsCategoryFilter("all");
    setDocsSort("recent");
    setDocsPage(1);
  };

  useEffect(() => {
    if (docsPage > docsTotalPages) setDocsPage(docsTotalPages);
  }, [docsPage, docsTotalPages]);

  const goToDocsPage = (p) => {
    setDocsPage(p);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  useEffect(() => {
    if (usersPage > usersTotalPages) setUsersPage(usersTotalPages);
  }, [usersPage, usersTotalPages]);

  const goToUsersPage = (p) => {
    setUsersPage(p);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const pendingReports = reports.filter((report) => report.status === "pending").length;
  const pendingCreditOrders = creditOrders.filter((order) => order.status === "pending").length;
  const visibleCreditOrders = creditOrdersFilter === "all"
    ? creditOrders
    : creditOrders.filter((order) => order.status === creditOrdersFilter);
  const reportReasonLabels = {
    spam: t("admin.reasonSpam"),
    inappropriate: t("admin.reasonInappropriate"),
    copyright: t("admin.reasonCopyright"),
    misleading: t("admin.reasonMisleading"),
    other: t("admin.reasonOther")
  };
  const auditActionLabels = {
    "settings.update": t("admin.auditSettings"),
    "user.update": t("admin.auditUserUpdate"),
    "user.delete": t("admin.auditUserDelete"),
    "document.delete": t("admin.auditDocDelete"),
    "document.bulk_delete": t("admin.auditBulkDelete"),
    "document.bulk_visibility": t("admin.auditBulkVisibility"),
    "report.update": t("admin.auditReportUpdate"),
    "credit_order.approve": t("admin.auditOrderApprove"),
    "credit_order.reject": t("admin.auditOrderReject")
  };
  const auditDetailLabels = {
    siteName: t("admin.siteNameShort"),
    contactEmail: t("admin.contactShort"),
    creditsInitiaux: t("admin.initialCredits"),
    creditsParUpload: t("admin.creditsPerUpload"),
    maxUploadSizeMb: t("admin.maxUploadShort"),
    role: t("admin.role"),
    credits: t("admin.credits"),
    email_verified: t("admin.emailVerified"),
    display_name: t("admin.name"),
    status: t("admin.status"),
    visibility: t("admin.visibility"),
    count: t("admin.count"),
    titles: t("admin.documents"),
    reference: t("admin.reference"),
    amount: t("admin.amount"),
    operator: t("admin.operator"),
    note: t("admin.note"),
    user_email: t("admin.email")
  };
  const formatAuditDetails = (details) => {
    if (!details || typeof details !== "object") return "";
    return Object.entries(details)
      .filter(([, value]) => value !== undefined && value !== null && value !== "")
      .map(([key, value]) => {
        const label = auditDetailLabels[key] || key;
        if (Array.isArray(value)) return `${label}${t("admin.detailSeparator")}${value.join(", ")}`;
        if (typeof value === "object") return `${label}${t("admin.detailSeparator")}${JSON.stringify(value)}`;
        return `${label}${t("admin.detailSeparator")}${value}`;
      })
      .join(" · ");
  };

  useEffect(() => {
    if (!editUserId) return;
    const user = users.find((u) => u.id === editUserId);
    if (user) {
      setEditDisplayName(user.display_name);
      setEditEmail(user.email);
      setEditRole(user.role || "user");
      setEditCredits(user.credits || 0);
      setEditEmailVerified(user.email_verified ? "oui" : "non");
      setEditSaving(false);
      setEditFieldErrors({});
    }
  }, [editUserId]);

  const tabs = [
    { id: "overview", label: t("admin.overview"), icon: Shield },
    { id: "users", label: t("admin.users"), icon: Users },
    { id: "documents", label: t("admin.documents"), icon: BookOpen },
    { id: "categories", label: t("admin.categories"), icon: FolderTree },
    { id: "reports", label: t("admin.reports"), icon: Flag, badge: pendingReports },
    { id: "orders", label: t("admin.orders"), icon: Wallet, badge: pendingCreditOrders },
    { id: "sellers", label: t("admin.sellers"), icon: Users },
    { id: "sellerPayouts", label: t("admin.sellerPayouts"), icon: Coins },
    { id: "audit", label: t("admin.audit"), icon: History },
    { id: "settings", label: t("admin.settings"), icon: Settings },
    { id: "broadcast", label: t("admin.broadcast"), icon: Mail }
  ];

  const tabById = Object.fromEntries(tabs.map((tab) => [tab.id, tab]));
  const adminGroups = [
    { title: t("admin.groupPilotage"), ids: ["overview", "users"] },
    { title: t("admin.groupModeration"), ids: ["documents", "categories", "reports"] },
    { title: t("admin.groupCommerce"), ids: ["orders", "sellers", "sellerPayouts"] },
    { title: t("admin.groupSystem"), ids: ["audit", "settings", "broadcast"] }
  ].map((group) => ({
    title: group.title,
    items: group.ids.map((id) => tabById[id]).filter(Boolean)
  }));

  const activeTabMeta = tabById[activeTab] || tabs[0];

  const refreshData = () => {
    loadData();
    setAnalyticsRefresh((value) => value + 1);
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
    navigate("/");
  };

  const adminIdentity = (
    <div className="flex items-center gap-3 pr-8 lg:pr-0">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-50 text-base font-bold text-primary-700 dark:bg-primary-500/10 dark:text-primary-100">
        {currentUser?.avatar_url ? (
          <img
            src={currentUser.avatar_url}
            alt={currentUser?.display_name || t("admin.title")}
            className="h-full w-full object-cover"
          />
        ) : (
          (currentUser?.display_name || currentUser?.email || "A").charAt(0).toUpperCase()
        )}
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
          {currentUser?.display_name || t("admin.title")}
        </p>
        <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700 dark:bg-red-950/40 dark:text-red-300">
          <Shield className="h-3 w-3" />
          {t("admin.adminRole")}
        </span>
        <p className="mt-0.5 truncate text-[11px] text-slate-400 dark:text-slate-500">{currentUser?.email}</p>
      </div>
    </div>
  );

  const adminIdentityCompact = (
    <div
      className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-50 text-base font-bold text-primary-700 dark:bg-primary-500/10 dark:text-primary-100"
      title={currentUser?.display_name || currentUser?.email || t("admin.title")}
    >
      {currentUser?.avatar_url ? (
        <img
          src={currentUser.avatar_url}
          alt={currentUser?.display_name || t("admin.title")}
          className="h-full w-full object-cover"
        />
      ) : (
        (currentUser?.display_name || currentUser?.email || "A").charAt(0).toUpperCase()
      )}
    </div>
  );

  const adminHeader = {
    eyebrow: t("admin.title"),
    title: activeTabMeta.label,
    description: t("admin.subtitle"),
    actions: (
      <Button variant="secondary" onClick={refreshData} disabled={loading || analyticsLoading} className="shrink-0">
        <RefreshCw className={`h-4 w-4 ${loading || analyticsLoading ? "animate-spin" : ""}`} />
        <span className="hidden sm:inline">{t("admin.refresh")}</span>
      </Button>
    )
  };

  return (
    <WorkspaceLayout
      identity={adminIdentity}
      identityCompact={adminIdentityCompact}
      groups={adminGroups}
      activeId={activeTab}
      onSelect={setActiveTab}
      onLogout={handleLogout}
      version={`v${APP_VERSION}`}
      topLink={{ href: "/", label: t("nav.home"), icon: Home }}
      topLinks={[{ href: "/profile", label: t("nav.mySpace"), icon: User }]}
      menuLabel={t("nav.openMenu")}
      closeLabel={t("common.close")}
      logoutLabel={t("nav.logout")}
      header={adminHeader}
    >
      <div className="space-y-4">
      {activeTab === "overview" && (
        <>
          <div className="mb-8 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 sm:gap-6 lg:grid-cols-4">
            {cards.map((card) => (
              <Card key={card.title} className="p-4 sm:p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mb-1">{card.title}</p>
                    <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">{loading ? "..." : card.value}</p>
                  </div>
                  <div className={`p-3 rounded-lg ${card.color}`}>
                    <card.icon className="w-6 h-6" />
                  </div>
                </div>
              </Card>
            ))}
          </div>
          <Card className="mb-6 p-4 sm:p-6">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-semibold">
                  <BarChart3 className="h-5 w-5 text-primary-600 dark:text-primary-100" />
                  {t("admin.recent")}
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t("admin.analyticsSubtitle")}</p>
              </div>
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
                {[7, 30, 90].map((days) => (
                  <button
                    key={days}
                    onClick={() => setAnalyticsDays(days)}
                    className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      analyticsDays === days ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm" : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                    }`}
                  >
                    {days} {t("admin.daysShort")}
                  </button>
                ))}
              </div>
            </div>

            <div className="mb-4 flex flex-wrap gap-2">
              {activityMetrics.map((metric) => (
                <button
                  key={metric.id}
                  onClick={() => setActivityMetric(metric.id)}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    activityMetric === metric.id ? "bg-slate-900 text-white" : "bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${metric.color}`} />
                  {metric.label}
                </button>
              ))}
            </div>

            {analyticsLoading ? (
              <div className="flex h-40 items-center justify-center text-sm text-slate-500 dark:text-slate-400">{t("common.loading")}</div>
            ) : (
              <>
                <div className="flex h-40 items-end gap-[2px] sm:gap-1">
                  {(analytics?.series || []).map((point) => {
                    const value = Number(point[activeMetric.id]) || 0;
                    const height = value > 0 ? Math.max(4, Math.round((value / activityMax) * 100)) : 0;
                    return (
                      <div
                        key={point.date}
                        title={`${formatDate(point.date)}${t("admin.detailSeparator")}${value} ${activeMetric.label.toLowerCase()}`}
                        className="group flex h-full min-w-0 flex-1 items-end"
                      >
                        <div
                          style={{ height: `${height}%` }}
                          className={`w-full rounded-t ${activeMetric.color} opacity-80 transition-opacity group-hover:opacity-100`}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="mt-2 flex justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>{analytics?.series?.[0] ? formatDate(analytics.series[0].date) : "—"}</span>
                  <span>{analytics?.series?.length ? formatDate(analytics.series[analytics.series.length - 1].date) : "—"}</span>
                </div>
              </>
            )}

            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 dark:border-slate-700 pt-4 sm:grid-cols-4">
              {[
                { label: t("admin.newUsers"), value: activityTotal.users, color: "text-blue-600" },
                { label: t("admin.newDocs"), value: activityTotal.documents, color: "text-emerald-600" },
                { label: t("admin.statsDownloads"), value: activityTotal.downloads, color: "text-purple-600" },
                { label: t("admin.statsComments"), value: activityTotal.comments, color: "text-orange-600" }
              ].map((item) => (
                <div key={item.label}>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{item.label}</p>
                  <p className={`text-xl font-bold ${item.color}`}>{analyticsLoading ? "…" : item.value}</p>
                </div>
              ))}
            </div>
          </Card>

          <Card className="mb-6 p-5 sm:p-6">
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-semibold">
                  <Eye className="h-5 w-5 text-primary-600 dark:text-primary-100" />
                  {t("admin.audience")}
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t("admin.audienceSubtitle")}</p>
              </div>
              <div className="sm:text-right">
                <p className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">{t("admin.pageviews")}</p>
                <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                  {analyticsLoading ? "…" : analytics?.audience?.totalPageviews || 0}
                </p>
              </div>
            </div>

            {analyticsLoading ? (
              <p className="py-4 text-sm text-slate-500 dark:text-slate-400">{t("common.loading")}</p>
            ) : !analytics?.audience?.totalPageviews ? (
              <p className="py-4 text-sm text-slate-500 dark:text-slate-400">{t("admin.noAudienceYet")}</p>
            ) : (
              <div className="grid grid-cols-1 gap-6 border-t border-slate-100 pt-4 dark:border-slate-700 lg:grid-cols-3">
                <div>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t("admin.topPages")}</h3>
                  <div className="space-y-1.5">
                    {(analytics.audience.topPages || []).map((page) => (
                      <div key={page.path} className="flex items-center justify-between gap-3 text-sm">
                        <span className="truncate text-slate-700 dark:text-slate-300" title={page.path}>{page.path}</span>
                        <span className="shrink-0 font-medium text-slate-900 dark:text-slate-100">{page.views}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t("admin.devices")}</h3>
                  <div className="space-y-1.5">
                    {(analytics.audience.devices || []).map((item) => (
                      <div key={item.device} className="flex items-center justify-between gap-3 text-sm">
                        <span className="text-slate-700 dark:text-slate-300">
                          {item.device === "mobile" ? t("admin.deviceMobile") : item.device === "tablet" ? t("admin.deviceTablet") : t("admin.deviceDesktop")}
                        </span>
                        <span className="shrink-0 font-medium text-slate-900 dark:text-slate-100">{item.views}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t("admin.referrers")}</h3>
                  <div className="space-y-1.5">
                    {(analytics.audience.referrers || []).length === 0 ? (
                      <p className="text-sm text-slate-500 dark:text-slate-400">{t("admin.directTraffic")}</p>
                    ) : (
                      analytics.audience.referrers.map((item) => (
                        <div key={item.host} className="flex items-center justify-between gap-3 text-sm">
                          <span className="truncate text-slate-700 dark:text-slate-300" title={item.host}>{item.host}</span>
                          <span className="shrink-0 font-medium text-slate-900 dark:text-slate-100">{item.views}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </Card>

          <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="p-5 sm:p-6">
              <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold">
                <BarChart3 className="h-5 w-5 text-primary-600 dark:text-primary-100" />
                {t("admin.topDocs")}
              </h2>
              {analyticsLoading ? (
                <p className="py-4 text-sm text-slate-500 dark:text-slate-400">{t("common.loading")}</p>
              ) : (analytics?.topDocuments || []).length === 0 ? (
                <p className="py-4 text-sm text-slate-500 dark:text-slate-400">{t("admin.noDocsYet")}</p>
              ) : (
                <div className="space-y-2">
                  {analytics.topDocuments.map((doc, index) => (
                    <Link
                      key={doc.id}
                      to={`/documents/${doc.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-900"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-400">
                        {index + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{formatDocumentTitle(doc.title, t)}</p>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">{doc.author_name}</p>
                      </div>
                      <div className="shrink-0 text-right text-xs text-slate-500 dark:text-slate-400">
                        <p>{doc.view_count || 0} {t("admin.viewsShort")}</p>
                        <p>{doc.download_count || 0} {t("admin.downloadsShort")}</p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-5 sm:p-6">
              <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold">
                <HardDrive className="h-5 w-5 text-primary-600 dark:text-primary-100" />
                {t("admin.storageModeration")}
              </h2>
              {analyticsLoading ? (
                <p className="py-4 text-sm text-slate-500 dark:text-slate-400">{t("common.loading")}</p>
              ) : (
                <div className="space-y-4">
                  <div>
                    <p className="text-sm text-slate-500 dark:text-slate-400">{t("admin.storageUsed")}</p>
                    <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">{formatSize(analytics?.storage?.totalBytes || 0)}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t("admin.storageSummary", { count: analytics?.storage?.documents || 0, size: formatSize(analytics?.storage?.averageBytes || 0) })}
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-3 border-t border-slate-100 dark:border-slate-700 pt-4">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{t("admin.publicPlural")}</p>
                      <p className="text-lg font-semibold text-teal-700 dark:text-teal-300">{analytics?.storage?.publicDocuments || 0}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{t("admin.privatePlural")}</p>
                      <p className="text-lg font-semibold text-slate-700 dark:text-slate-300">{analytics?.storage?.privateDocuments || 0}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{t("admin.reports")}</p>
                      <p className={`text-lg font-semibold ${analytics?.pendingReports > 0 ? "text-red-600" : "text-slate-700 dark:text-slate-300"}`}>
                        {analytics?.pendingReports || 0}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">{t("admin.recentUsers")}</h2>
                <button type="button" onClick={() => setActiveTab("users")} className="inline-flex min-h-11 items-center text-xs font-medium text-teal-700 hover:underline dark:text-teal-300">
                  {t("admin.viewAll")}
                </button>
              </div>
              <div className="divide-y divide-slate-50 dark:divide-slate-800">
                {!loading && users.length === 0 && (
                  <p className="py-4 text-sm text-slate-500 dark:text-slate-400">{t("admin.noUsersYet")}</p>
                )}
                {users.slice(0, 5).map(u => (
                  <div key={u.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-50 text-xs font-semibold text-teal-700 dark:bg-teal-950/40 dark:text-teal-300">
                        {(u.display_name || "?").charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{u.display_name}</p>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">{u.email}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${u.role === "admin" ? "bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-100" : "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300"}`}>
                        {userRoleLabel(u.role, t)}
                      </span>
                      <button type="button" onClick={() => { setActiveTab("users"); setEditUserId(u.id); }} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700" aria-label={`${t("admin.edit")} ${u.display_name}`}>
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" onClick={() => handleDeleteUser(u)} disabled={u.id === currentUser?.id} className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-red-300 dark:hover:bg-red-950/40" aria-label={`${t("admin.delete")} ${u.display_name}`}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
            <Card className="p-5 sm:p-6">
              <h2 className="text-lg font-semibold mb-4">{t("admin.recentDocs")}</h2>
              <div className="space-y-3">
                {!loading && docs.length === 0 && (
                  <p className="text-sm text-slate-500 dark:text-slate-400 py-4">{t("admin.noDocsYet")}</p>
                )}
                {docs.slice(0, 5).map(d => (
                  <div key={d.id} className="flex items-center justify-between py-2 border-b border-slate-50 dark:border-slate-800 last:border-0">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-slate-900 dark:text-slate-100 truncate">{formatDocumentTitle(d.title, t)}</p>
                      <p className="text-sm text-slate-500 dark:text-slate-400">{d.author_name}</p>
                    </div>
                    <span className="shrink-0 pl-3 text-xs text-slate-500 dark:text-slate-400">{formatDate(d.created_at)}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </>
      )}

      {activeTab === "users" && (
        <>
          <Card className="p-4 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-semibold sm:text-xl">
                  <Users className="h-5 w-5" />
                  {t("admin.usersManagement")}
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  {t("admin.usersShown", { count: filteredUsers.length, total: users.length })}
                </p>
              </div>
              <Button variant="secondary" onClick={loadData} disabled={loading}>
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                {t("admin.refresh")}
              </Button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
                <Input
                  type="search"
                  placeholder={t("admin.searchUserPlaceholder")}
                  value={searchUser}
                  onChange={(e) => { setSearchUser(e.target.value); setUsersPage(1); }}
                  className="pl-9"
                  aria-label={t("admin.searchUser")}
                />
              </div>
              <Button variant="secondary" onClick={() => { setSearchUser(""); setUsersPage(1); }}>
                {t("admin.reset")}
              </Button>
            </div>

            <div className="mt-5 hidden">
              <table className="w-full min-w-[860px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                    <th className="px-3 py-3 font-semibold">{t("admin.user")}</th>
                    <th className="px-3 py-3 font-semibold">{t("admin.role")}</th>
                    <th className="px-3 py-3 font-semibold">{t("admin.credits")}</th>
                    <th className="px-3 py-3 font-semibold">{t("admin.uploads")}</th>
                    <th className="px-3 py-3 font-semibold">{t("admin.downloads")}</th>
                    <th className="px-3 py-3 font-semibold">{t("admin.status")}</th>
                    <th className="px-3 py-3 font-semibold">{t("admin.registeredAt")}</th>
                    <th className="px-3 py-3 text-right font-semibold">{t("admin.actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {pagedUsers.map((u) => (
                    <tr key={u.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/60">
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-50 text-sm font-semibold text-teal-700 dark:bg-teal-950/40 dark:text-teal-300">
                            {(u.display_name || "?").charAt(0).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <Link to={`/authors/${u.id}`} className="truncate font-medium text-teal-700 hover:underline dark:text-teal-300">{u.display_name}</Link>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${u.role === "admin" ? "bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-100" : "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200"}`}>
                          {u.role === "admin" && <Shield className="h-3 w-3" />}
                          {userRoleLabel(u.role, t)}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-slate-700 dark:text-slate-300">{u.credits}</td>
                      <td className="px-3 py-3 text-slate-700 dark:text-slate-300">{u.uploads || 0}</td>
                      <td className="px-3 py-3 text-slate-700 dark:text-slate-300">{u.downloads || 0}</td>
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => handleToggleVerified(u)}
                          title={u.email_verified ? t("admin.markUnverified") : t("admin.markVerified")}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${u.email_verified ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-900/40" : "bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-900/40"}`}
                        >
                          {u.email_verified ? <MailCheck className="h-3 w-3" /> : <MailX className="h-3 w-3" />}
                          {u.email_verified ? t("admin.verified") : t("admin.unverified")}
                        </button>
                      </td>
                      <td className="px-3 py-3 text-slate-600 dark:text-slate-400">{formatDate(u.created_at)}</td>
                      <td className="px-3 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <button type="button" onClick={() => setEditUserId(u.id)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700">
                            <Pencil className="h-3.5 w-3.5" /> {t("admin.edit")}
                          </button>
                          <button type="button" onClick={() => handleDeleteUser(u)} disabled={u.id === currentUser?.id} title={u.id === currentUser?.id ? t("admin.cannotDeleteSelf") : t("admin.delete")} className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40">
                            <Trash2 className="h-3.5 w-3.5" /> {t("admin.delete")}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {pagedUsers.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-3 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                        {users.length === 0 ? t("admin.noUsersYet") : t("admin.noUsersMatch")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {pagedUsers.map((u) => (
                <article key={u.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                  <div className="flex items-start justify-between gap-2">
                    <Link to={`/authors/${u.id}`} className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-50 text-sm font-semibold text-teal-700 dark:bg-teal-950/40 dark:text-teal-300">
                        {(u.display_name || "?").charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-teal-700 hover:underline dark:text-teal-300">{u.display_name}</p>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">{u.email}</p>
                      </div>
                    </Link>
                    <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-medium ${u.role === "admin" ? "bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-100" : "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200"}`}>
                      {userRoleLabel(u.role, t)}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                    <button type="button" onClick={() => handleToggleVerified(u)} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ${u.email_verified ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"}`}>
                      {u.email_verified ? <MailCheck className="h-3 w-3" /> : <MailX className="h-3 w-3" />}
                      {u.email_verified ? t("admin.verified") : t("admin.unverified")}
                    </button>
                    <span>{t("admin.creditsCount", { count: u.credits })}</span>
                    <span>{t("admin.uploadsCount", { count: u.uploads || 0 })}</span>
                    <span>{t("admin.downloadsCount", { count: u.downloads || 0 })}</span>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button type="button" onClick={() => setEditUserId(u.id)} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200">
                      <Pencil className="h-3.5 w-3.5" /> {t("admin.edit")}
                    </button>
                    <button type="button" onClick={() => handleDeleteUser(u)} disabled={u.id === currentUser?.id} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 disabled:opacity-40 dark:border-red-900 dark:text-red-300">
                      <Trash2 className="h-3.5 w-3.5" /> {t("admin.delete")}
                    </button>
                  </div>
                </article>
              ))}
              {pagedUsers.length === 0 && (
                <p className="col-span-full rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  {users.length === 0 ? t("admin.noUsersYet") : t("admin.noUsersMatch")}
                </p>
              )}
            </div>

            <div className="mt-4 space-y-3 md:hidden hidden">
              {pagedUsers.map((u) => (
                <article key={u.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link to={`/authors/${u.id}`} className="truncate font-semibold text-teal-700 hover:underline dark:text-teal-300">{u.display_name}</Link>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">{u.email}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-medium ${u.role === "admin" ? "bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-100" : "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200"}`}>
                      {userRoleLabel(u.role, t)}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                    <button type="button" onClick={() => handleToggleVerified(u)} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ${u.email_verified ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"}`}>
                      {u.email_verified ? <MailCheck className="h-3 w-3" /> : <MailX className="h-3 w-3" />}
                      {u.email_verified ? t("admin.verified") : t("admin.unverified")}
                    </button>
                    <span>{t("admin.creditsCount", { count: u.credits })}</span>
                    <span>{t("admin.uploadsCount", { count: u.uploads || 0 })}</span>
                    <span>{t("admin.downloadsCount", { count: u.downloads || 0 })}</span>
                    <span>{t("admin.registeredOn", { date: formatDate(u.created_at) })}</span>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button type="button" onClick={() => setEditUserId(u.id)} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200">
                      <Pencil className="h-3.5 w-3.5" /> {t("admin.edit")}
                    </button>
                    <button type="button" onClick={() => handleDeleteUser(u)} disabled={u.id === currentUser?.id} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 disabled:opacity-40 dark:border-red-900 dark:text-red-300">
                      <Trash2 className="h-3.5 w-3.5" /> {t("admin.delete")}
                    </button>
                  </div>
                </article>
              ))}
              {pagedUsers.length === 0 && (
                <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  {users.length === 0 ? t("admin.noUsersYet") : t("admin.noUsersMatch")}
                </p>
              )}
            </div>

            {usersTotalPages > 1 && (
              <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-4 dark:border-slate-700 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t("admin.pageOf", { current: currentUsersPage, total: usersTotalPages })}
                </p>
                <Pagination page={currentUsersPage} totalPages={usersTotalPages} onPageChange={goToUsersPage} />
              </div>
            )}
          </Card>

          {editUserId && (
            <div
              className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
              onMouseDown={(e) => { if (e.target === e.currentTarget) closeEditUser(); }}
            >
              <div
                ref={editUserDialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="edit-user-title"
                tabIndex={-1}
                className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl focus:outline-none dark:bg-slate-800 sm:rounded-2xl sm:p-6"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 id="edit-user-title" className="text-lg font-semibold text-slate-900 dark:text-slate-100">{t("admin.editUser")}</h3>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t("admin.editUserDesc")}</p>
                  </div>
                  <button type="button" onClick={closeEditUser} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700" aria-label={t("common.close")}>
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <form className="mt-5 space-y-4" onSubmit={handleSubmitEditUser} noValidate>
                  <div>
                    <label htmlFor="edit-user-name" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">{t("admin.fullName")}</label>
                    <Input
                      id="edit-user-name"
                      value={editDisplayName || ""}
                      onChange={(e) => {
                        setEditDisplayName(e.target.value);
                        setEditFieldErrors((x) => ({ ...x, display_name: "" }));
                      }}
                      minLength={2}
                      maxLength={60}
                      aria-invalid={Boolean(editFieldErrors.display_name)}
                      aria-describedby={editFieldErrors.display_name ? "edit-user-name-error" : undefined}
                      required
                    />
                    <FieldError id="edit-user-name-error" message={editFieldErrors.display_name} />
                  </div>
                  <div>
                    <label htmlFor="edit-user-email" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">{t("admin.emailAddress")}</label>
                    <Input
                      id="edit-user-email"
                      type="email"
                      value={editEmail || ""}
                      onChange={(e) => {
                        setEditEmail(e.target.value);
                        setEditFieldErrors((x) => ({ ...x, email: "" }));
                      }}
                      maxLength={254}
                      aria-invalid={Boolean(editFieldErrors.email)}
                      aria-describedby={editFieldErrors.email ? "edit-user-email-error" : undefined}
                      required
                    />
                    <FieldError id="edit-user-email-error" message={editFieldErrors.email} />
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="edit-user-role" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">{t("admin.role")}</label>
                      <Select id="edit-user-role" value={editRole || "user"} onChange={(e) => setEditRole(e.target.value)}>
                        <option value="user">{t("admin.memberRole")}</option>
                        <option value="admin">{t("admin.adminRole")}</option>
                      </Select>
                    </div>
                    <div>
                      <label htmlFor="edit-user-credits" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">{t("admin.credits")}</label>
                      <Input
                        id="edit-user-credits"
                        type="number"
                        min={0}
                        max={1000000}
                        step={1}
                        value={editCredits}
                        onChange={(e) => {
                          setEditCredits(e.target.value);
                          setEditFieldErrors((x) => ({ ...x, credits: "" }));
                        }}
                        aria-invalid={Boolean(editFieldErrors.credits)}
                        aria-describedby={editFieldErrors.credits ? "edit-user-credits-error" : undefined}
                        required
                      />
                      <FieldError id="edit-user-credits-error" message={editFieldErrors.credits} />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                    <input type="checkbox" checked={editEmailVerified === "oui"} onChange={(e) => setEditEmailVerified(e.target.checked ? "oui" : "non")} className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500 dark:border-slate-600" />
                    {t("admin.emailVerified")}
                  </label>
                  {editUserId === currentUser?.id && editRole !== "admin" && (
                    <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                      {t("admin.cannotRemoveOwnAdmin")}
                    </p>
                  )}
                  <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                    <Button type="button" variant="secondary" onClick={closeEditUser} disabled={editSaving}>{t("admin.cancel")}</Button>
                    <Button type="submit" disabled={editSaving || (editUserId === currentUser?.id && editRole !== "admin")}>
                      {editSaving ? t("common.saving") : t("admin.save")}
                    </Button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </>
      )}

      {activeTab === "documents" && (
        <Card className="p-4 sm:p-6">
          <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-semibold sm:text-xl">
                <BookOpen className="h-5 w-5 text-teal-600 dark:text-teal-400" />
                {t("admin.docsManagement", { total: docs.length })}
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("admin.docsManagementDesc")}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                  {t("admin.docsShown", { count: filteredDocs.length, total: docs.length })}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-700 dark:bg-teal-900/40 dark:text-teal-300">
                  <Globe2 className="h-3 w-3" />
                  {t("admin.publicDocsCount", { count: publicDocsCount })}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                  <Lock className="h-3 w-3" />
                  {t("admin.privateDocsCount", { count: privateDocsCount })}
                </span>
              </div>
            </div>
            <button
              onClick={() => handleExport("documents")}
              className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
            >
              <Download className="h-4 w-4" />
              {t("admin.exportCsv")}
            </button>
          </div>

          <div className="mb-4 grid grid-cols-1 gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative sm:col-span-2 lg:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
              <Input
                placeholder={t("admin.searchDoc")}
                value={searchDoc}
                onChange={(e) => { setSearchDoc(e.target.value); setDocsPage(1); }}
                className="pl-9"
              />
            </div>
            <Select
              value={docsVisibilityFilter}
              onChange={(e) => { setDocsVisibilityFilter(e.target.value); setDocsPage(1); }}
              aria-label={t("admin.filterVisibility")}
            >
              <option value="all">{t("admin.filterVisibility")} : {t("admin.all")}</option>
              <option value="public">{t("admin.filterVisibility")} : {t("admin.public")}</option>
              <option value="private">{t("admin.filterVisibility")} : {t("admin.private")}</option>
            </Select>
            <Select
              value={docsCategoryFilter}
              onChange={(e) => { setDocsCategoryFilter(e.target.value); setDocsPage(1); }}
              aria-label={t("admin.filterCategory")}
            >
              <option value="all">{t("admin.filterCategory")} : {t("admin.all")}</option>
              {docCategories.map((category) => (
                <option key={category} value={category}>{t("admin.filterCategory")} : {category}</option>
              ))}
            </Select>
            <div className="flex gap-2 sm:col-span-2 lg:col-span-1">
              <Select
                value={docsSort}
                onChange={(e) => { setDocsSort(e.target.value); setDocsPage(1); }}
                aria-label={t("admin.sortBy")}
                className="flex-1"
              >
                <option value="recent">{t("admin.sortRecent")}</option>
                <option value="oldest">{t("admin.sortOldest")}</option>
                <option value="popular">{t("admin.sortPopular")}</option>
                <option value="downloads">{t("admin.sortDownloaded")}</option>
                <option value="title">{t("admin.sortTitle")}</option>
              </Select>
              <button
                type="button"
                onClick={resetDocsFilters}
                disabled={!docsFiltersActive}
                title={t("admin.clearFilters")}
                aria-label={t("admin.clearFilters")}
                className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mb-5 flex flex-col gap-3 rounded-xl border border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={allPageDocsSelected}
                  onChange={() => {
                    setSelectedDocIds((prev) => allPageDocsSelected
                      ? prev.filter((id) => !pageDocIds.includes(id))
                      : [...new Set([...prev, ...pageDocIds])]);
                  }}
                  className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-primary-600 dark:text-primary-100"
                />
                {t("admin.selectPage")}
              </label>
              <button
                type="button"
                onClick={() => {
                  setSelectedDocIds((prev) => allFilteredDocsSelected
                    ? prev.filter((id) => !filteredDocIds.includes(id))
                    : [...new Set([...prev, ...filteredDocIds])]);
                }}
                disabled={filteredDocIds.length === 0}
                className="inline-flex min-h-11 items-center text-xs font-medium text-teal-700 hover:underline disabled:opacity-40 dark:text-teal-300"
              >
                {t("admin.selectAllFiltered", { count: filteredDocIds.length })}
              </button>
            </div>
            {selectedDocIds.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{selectedDocIds.length} {t("admin.selected")}</span>
                <button
                  onClick={() => handleBulkVisibility("public")}
                  disabled={bulkBusy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-teal-700 dark:text-teal-300 ring-1 ring-teal-200 dark:ring-teal-800 hover:bg-teal-50 dark:hover:bg-teal-950/40 disabled:opacity-50"
                >
                  <Globe2 className="h-3.5 w-3.5" />
                  {t("admin.public")}
                </button>
                <button
                  onClick={() => handleBulkVisibility("private")}
                  disabled={bulkBusy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 ring-1 ring-slate-200 dark:ring-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  <Lock className="h-3.5 w-3.5" />
                  {t("admin.private")}
                </button>
                <button
                  onClick={handleBulkDelete}
                  disabled={bulkBusy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {bulkBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                  {t("admin.delete")}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDocIds([])}
                  disabled={bulkBusy}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <X className="h-3.5 w-3.5" />
                  {t("admin.clearSelection")}
                </button>
              </div>
            ) : (
              <span className="text-xs text-slate-500 dark:text-slate-400">{t("admin.bulkHint")}</span>
            )}
          </div>
          {loading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, index) => (
                <div key={index} className="overflow-hidden rounded-2xl border border-slate-100 bg-white p-3 dark:border-slate-700 dark:bg-slate-800">
                  <Skeleton className="h-32 w-full rounded-xl" />
                  <Skeleton className="mt-4 h-4 w-4/5" />
                  <Skeleton className="mt-2 h-3 w-2/5" />
                  <Skeleton className="mt-3 h-12 w-full" />
                  <Skeleton className="mt-3 h-10 w-full rounded-xl" />
                </div>
              ))}
            </div>
          ) : filteredDocs.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-14 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-700">
                <BookOpen className="h-7 w-7 text-slate-500 dark:text-slate-400" />
              </div>
              <p className="font-medium text-slate-700 dark:text-slate-200">
                {docsFiltersActive ? t("admin.noResults") : t("admin.noDocs")}
              </p>
              {docsFiltersActive && (
                <button
                  type="button"
                  onClick={resetDocsFilters}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {t("admin.clearFilters")}
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {pagedDocs.map((doc) => (
                <AdminDocumentCard
                  key={doc.id}
                  doc={doc}
                  selected={selectedDocIds.includes(doc.id)}
                  onToggleSelect={toggleDocSelection}
                  onToggleVisibility={handleToggleDocVisibility}
                  onDelete={handleDeleteDoc}
                  visibilityBusy={busyVisibilityId === doc.id}
                />
              ))}
            </div>
          )}
          {docsTotalPages > 1 && (
            <div className="mt-6">
              <Pagination page={currentDocsPage} totalPages={docsTotalPages} onPageChange={goToDocsPage} />
            </div>
          )}
        </Card>
      )}

      {activeTab === "categories" && <CategoryManager />}

      {activeTab === "reports" && (
        <Card className="p-4 sm:p-6">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-semibold sm:text-xl">
                <Flag className="h-5 w-5 text-red-600" />
                {t("admin.reportsPending", { total: pendingReports })}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t("admin.reportsSubtitle")}</p>
            </div>
            <Button variant="secondary" onClick={loadData} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              {t("admin.refresh")}
            </Button>
          </div>

          {reportsLoading ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">{t("common.loading")}</div>
          ) : reports.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">{t("admin.noReportsYet")}</div>
          ) : (
            <div className="space-y-3">
              {reports.map((report) => {
                const targetDocId = report.document_id || report.comment_document_id;
                const statusStyles = report.status === "pending"
                  ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300"
                  : report.status === "resolved"
                    ? "bg-green-50 dark:bg-green-950/40 text-green-700 dark:text-green-300"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400";
                const statusLabel = report.status === "pending" ? t("admin.pending") : report.status === "resolved" ? t("admin.resolved") : t("admin.dismissed");
                return (
                  <article key={report.id} className="rounded-xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusStyles}`}>{statusLabel}</span>
                          <span className="rounded-full bg-red-50 dark:bg-red-950/40 px-2.5 py-0.5 text-xs font-medium text-red-700 dark:text-red-300">
                            {reportReasonLabels[report.reason] || report.reason}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">{formatDate(report.created_at)}</span>
                        </div>
                        <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {report.document_id ? t("admin.reportedDocument") : t("admin.reportedComment")}
                          {targetDocId && (
                            <>
                              {" · "}
                              <Link to={`/documents/${targetDocId}`} target="_blank" rel="noreferrer" className="font-medium text-primary-600 dark:text-primary-100 hover:underline">
                                {report.document_title || t("admin.viewDocument")}
                              </Link>
                            </>
                          )}
                        </p>
                        {report.comment_content && (
                          <p className="mt-1 line-clamp-2 rounded-lg bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-700 dark:text-slate-300">
                            « {report.comment_content} »
                            {report.comment_author_name && <span className="text-slate-500 dark:text-slate-400"> — {report.comment_author_name}</span>}
                          </p>
                        )}
                        {report.details && (
                          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                            <span className="font-medium text-slate-700 dark:text-slate-300">{t("admin.details")}</span> {report.details}
                          </p>
                        )}
                        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                          {t("admin.reportedBy", { name: report.reporter_name, email: report.reporter_email })}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {report.status === "pending" ? (
                          <>
                            <button
                              onClick={() => handleReportStatus(report, "resolved")}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-green-700 px-3 py-2 text-xs font-medium text-white hover:bg-green-800"
                            >
                              <Check className="h-3.5 w-3.5" />
                              {t("admin.resolved")}
                            </button>
                            <button
                              onClick={() => handleReportStatus(report, "dismissed")}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                            >
                              <X className="h-3.5 w-3.5" />
                              {t("admin.dismiss")}
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={() => handleReportStatus(report, "pending")}
                            className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-900"
                          >
                            {t("admin.reopen")}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {activeTab === "orders" && (
        <Card className="p-4 sm:p-6">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-semibold sm:text-xl">
                <Wallet className="h-5 w-5 text-teal-700 dark:text-teal-300" />
                {t("admin.creditOrdersTitle", { count: pendingCreditOrders })}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t("admin.creditOrdersSubtitle")}</p>
            </div>
            <Button variant="secondary" onClick={loadData} disabled={loading || creditOrdersLoading}>
              <RefreshCw className={`h-4 w-4 ${loading || creditOrdersLoading ? "animate-spin" : ""}`} />
              {t("admin.refresh")}
            </Button>
          </div>

          <div className="mb-4 flex flex-wrap gap-2">
            {["pending", "approved", "rejected", "awaiting_payment", "all"].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setCreditOrdersFilter(value)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${creditOrdersFilter === value
                  ? "bg-teal-700 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"}`}
              >
                {t(`admin.orderFilter.${value}`)}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">{t("common.loading")}</div>
          ) : visibleCreditOrders.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">{t("admin.noCreditOrders")}</div>
          ) : (
            <div className="space-y-3">
              {visibleCreditOrders.map((order) => {
                const statusTone = order.status === "approved"
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
                  : order.status === "rejected"
                    ? "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300"
                    : order.status === "pending"
                      ? "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"
                      : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300";
                return (
                  <article key={order.id} className="rounded-xl border border-slate-100 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusTone}`}>
                            {t(`creditsPage.status.${order.status}`, { defaultValue: order.status })}
                          </span>
                          <code className="text-xs text-slate-500 dark:text-slate-400">{order.reference}</code>
                          <span className="text-xs text-slate-500 dark:text-slate-400">{formatDate(order.created_at)}</span>
                        </div>
                        <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {order.pack_label} · {order.credits} {t("admin.credits")} · {new Intl.NumberFormat("fr-FR").format(order.amount)} FCFA
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {order.user_name} ({order.user_email}) · {order.operator === "tmoney" ? "T-Money" : "Moov Money"}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                          <span>{t("admin.orderTransaction")} : <span className="font-mono font-medium text-slate-800 dark:text-slate-200">{order.transaction_id || "—"}</span></span>
                          {order.payer_name && <span>{t("admin.orderPayer")} : {order.payer_name}</span>}
                          {order.reviewer_name && <span>{t("admin.orderReviewedBy", { name: order.reviewer_name })}</span>}
                        </div>
                        {order.admin_note && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{order.admin_note}</p>}
                      </div>

                      {order.status === "pending" && (
                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleReviewCreditOrder(order, "approved")}
                            disabled={reviewingOrderId === order.id}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                          >
                            <Check className="h-3.5 w-3.5" />
                            {t("admin.orderApprove")}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewCreditOrder(order, "rejected")}
                            disabled={reviewingOrderId === order.id}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                          >
                            <X className="h-3.5 w-3.5" />
                            {t("admin.orderReject")}
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {activeTab === "sellers" && (
        <Card className="p-4 sm:p-6">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-semibold sm:text-xl">
                <Users className="h-5 w-5 text-teal-700 dark:text-teal-300" />
                Vendeurs
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Validez les demandes et gérez les comptes vendeurs.</p>
            </div>
            <Button variant="secondary" onClick={loadSellers} disabled={sellersLoading}>
              <RefreshCw className={`h-4 w-4 ${sellersLoading ? "animate-spin" : ""}`} />
              {t("admin.refresh")}
            </Button>
          </div>

          {sellersLoading ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">{t("common.loading")}</div>
          ) : sellers.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">Aucun vendeur pour le moment.</div>
          ) : (
            <div className="space-y-3">
              {sellers.map((seller) => {
                const statusTone = seller.status === "approved"
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
                  : seller.status === "rejected"
                    ? "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300"
                    : "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300";
                return (
                  <article key={seller.user_id} className="rounded-xl border border-slate-100 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusTone}`}>
                            {seller.status || "pending"}
                          </span>
                          {seller.verified_badge && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-700 dark:bg-teal-500/10 dark:text-teal-300">
                              <Shield className="h-3 w-3" />
                              {t("admin.verifiedSellerBadge")}
                            </span>
                          )}
                          <span className="text-xs text-slate-500 dark:text-slate-400">{formatDate(seller.created_at)}</span>
                        </div>
                        <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {seller.display_name} <span className="font-normal text-slate-500 dark:text-slate-400">({seller.email})</span>
                        </p>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                          <span>Mobile Money : <span className="font-mono font-medium text-slate-800 dark:text-slate-200">{seller.msisdn || "—"}</span></span>
                          <span>Réseau : {seller.network || "—"}</span>
                          <span>Pays : {seller.country || "—"}</span>
                          <span>KYC : {seller.kyc_status || "—"}</span>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSellerBadge(seller)}
                          disabled={sellerActionId === seller.user_id}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium disabled:opacity-50 ${
                            seller.verified_badge
                              ? "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-200"
                              : "bg-teal-50 text-teal-800 hover:bg-teal-100 dark:bg-teal-500/10 dark:text-teal-300"
                          }`}
                        >
                          <Shield className="h-3.5 w-3.5" />
                          {seller.verified_badge ? t("admin.removeVerifiedBadge") : t("admin.grantVerifiedBadge")}
                        </button>
                        {seller.status !== "approved" && (
                          <button
                            type="button"
                            onClick={() => handleSellerStatus(seller, "approved")}
                            disabled={sellerActionId === seller.user_id}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Approuver
                          </button>
                        )}
                        {seller.status !== "rejected" && (
                          <button
                            type="button"
                            onClick={() => handleSellerStatus(seller, "rejected")}
                            disabled={sellerActionId === seller.user_id}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                          >
                            <X className="h-3.5 w-3.5" />
                            Rejeter
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {activeTab === "sellerPayouts" && (
        <Card className="p-4 sm:p-6">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-semibold sm:text-xl">
                <Coins className="h-5 w-5 text-teal-700 dark:text-teal-300" />
                Retraits vendeurs
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Approuvez ou annulez les demandes de retrait.</p>
            </div>
            <Button variant="secondary" onClick={loadSellerPayouts} disabled={sellerPayoutsLoading}>
              <RefreshCw className={`h-4 w-4 ${sellerPayoutsLoading ? "animate-spin" : ""}`} />
              {t("admin.refresh")}
            </Button>
          </div>

          {finance && (
            <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: t("admin.financeGross"), value: finance.gross, tone: "border-slate-200 dark:border-slate-700" },
                { label: t("admin.financePlatformFees", { rate: Math.round((finance.commissionRate || 0) * 100) }), value: finance.platformFees, tone: "border-teal-200 dark:border-teal-900" },
                { label: t("admin.financeProviderFees"), value: finance.providerFees, tone: "border-amber-200 dark:border-amber-900" },
                { label: t("admin.financeNetMargin"), value: finance.netMargin, tone: "border-emerald-200 dark:border-emerald-900" }
              ].map((item) => (
                <div key={item.label} className={`rounded-xl border bg-white p-3 dark:bg-slate-800 ${item.tone}`}>
                  <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{item.label}</p>
                  <p className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100">
                    {new Intl.NumberFormat("fr-FR").format(Number(item.value) || 0)} FCFA
                  </p>
                </div>
              ))}
            </div>
          )}
          {finance && (
            <p className="mb-4 rounded-xl border border-sky-100 bg-sky-50 px-3 py-2 text-xs text-sky-800 dark:border-sky-500/20 dark:bg-sky-500/10 dark:text-sky-200">
              {t("admin.financeFeeMode", { mode: finance.saspayFeeMode || "—" })}
              {" · "}
              {t("admin.financePayouts", {
                paid: new Intl.NumberFormat("fr-FR").format(finance.payoutsPaid || 0),
                reserved: new Intl.NumberFormat("fr-FR").format(finance.payoutsReserved || 0),
                count: finance.payoutsActive || 0
              })}
            </p>
          )}
          {finance && finance.saspayFeeMode === "DEDUCTED" && Number(finance.providerFees) > 0 && (
            <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200">
              {t("admin.financeDeductedWarning", {
                fees: new Intl.NumberFormat("fr-FR").format(finance.providerFees || 0)
              })}
            </p>
          )}

          {sellerPayoutsLoading ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">{t("common.loading")}</div>
          ) : sellerPayouts.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">Aucun retrait pour le moment.</div>
          ) : (
            <div className="space-y-3">
              {sellerPayouts.map((payout) => {
                const statusTone = payout.status === "paid"
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
                  : payout.status === "cancelled" || payout.status === "failed"
                    ? "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300"
                    : payout.status === "processing" || payout.status === "approved"
                      ? "bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300"
                      : "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300";
                const actionable = payout.status === "requested" || payout.status === "approved";
                const ledgerBalance = Number(payout.ledger_balance) || 0;
                const availableLedger = Number(payout.available_ledger) || 0;
                const reservedBalance = Number(payout.reserved_balance) || 0;
                const currentReserved = ["requested", "approved", "processing"].includes(payout.status) ? Number(payout.amount) || 0 : 0;
                const availableBalance = Math.max(0, availableLedger - reservedBalance - currentReserved);
                const pendingClearance = Math.max(0, ledgerBalance - availableLedger);
                return (
                  <article key={payout.id} className="rounded-xl border border-slate-100 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusTone}`}>
                            {payout.status}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">{formatDate(payout.created_at)}</span>
                        </div>
                        <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {new Intl.NumberFormat("fr-FR").format(payout.amount)} FCFA
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {payout.display_name} ({payout.email})
                        </p>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                          <span>Référence : <span className="font-mono">{payout.id.slice(0, 8)}</span></span>
                          {payout.paid_at && <span>Payé le : {formatDate(payout.paid_at)}</span>}
                          {payout.failure_reason && <span>Motif : {payout.failure_reason}</span>}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600 dark:bg-slate-900/50 dark:text-slate-300">
                          <span>{t("admin.sellerLedger")} : <strong>{new Intl.NumberFormat("fr-FR").format(ledgerBalance)} FCFA</strong></span>
                          <span>{t("admin.sellerAvailable")} : <strong className={availableBalance >= Number(payout.amount) ? "text-emerald-700 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}>{new Intl.NumberFormat("fr-FR").format(availableBalance)} FCFA</strong></span>
                          <span>{t("admin.sellerReserved")} : <strong>{new Intl.NumberFormat("fr-FR").format(reservedBalance)} FCFA</strong></span>
                          {pendingClearance > 0 && (
                            <span>{t("admin.sellerPendingClearance")} : <strong className="text-amber-700 dark:text-amber-400">{new Intl.NumberFormat("fr-FR").format(pendingClearance)} FCFA</strong></span>
                          )}
                          <span>{t("admin.sellerActivePayouts")} : <strong>{payout.active_payouts || 0}</strong></span>
                        </div>
                      </div>
                      {actionable && (
                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handlePayoutStatus(payout, "approved")}
                            disabled={payoutActionId === payout.id}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Approuver
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePayoutStatus(payout, "cancelled")}
                            disabled={payoutActionId === payout.id}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                          >
                            <X className="h-3.5 w-3.5" />
                            Annuler
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {activeTab === "audit" && (
        <Card className="p-4 sm:p-6">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-semibold sm:text-xl">
                <History className="h-5 w-5 text-primary-600 dark:text-primary-100" />
                {t("admin.auditLog")}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t("admin.auditSubtitle")}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleExport("audit")}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900"
              >
                <Download className="h-4 w-4" />
                {t("admin.exportCsv")}
              </button>
              <Button variant="secondary" onClick={() => setAuditRefresh((value) => value + 1)} disabled={auditLoading}>
                <RefreshCw className={`h-4 w-4 ${auditLoading ? "animate-spin" : ""}`} />
                {t("admin.refresh")}
              </Button>
            </div>
          </div>

          {auditLoading ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">{t("common.loading")}</div>
          ) : audit.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">{t("admin.noAuditYet")}</div>
          ) : (
            <div className="space-y-3">
              {audit.map((entry) => {
                const details = formatAuditDetails(entry.details);
                const tone = entry.action.includes("delete")
                  ? "bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300"
                  : entry.action.includes("update")
                    ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300"
                    : "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300";
                return (
                  <article key={entry.id} className="rounded-xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-4">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${tone}`}>
                            {auditActionLabels[entry.action] || entry.action}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">{formatDate(entry.created_at)}</span>
                        </div>
                        <p className="mt-2 text-sm text-slate-900 dark:text-slate-100">
                          {t("admin.by")} <span className="font-medium">{entry.admin_name || t("admin.deletedAdmin")}</span>
                          {entry.admin_email && <span className="text-slate-500 dark:text-slate-400"> ({entry.admin_email})</span>}
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {t("admin.targetLabel")}{entry.target_type || "—"}
                          {entry.target_id && <span className="ml-1 font-mono">{String(entry.target_id).slice(0, 8)}…</span>}
                        </p>
                        {details && <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{details}</p>}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          {auditTotal > AUDIT_PER_PAGE && (
            <div className="mt-6">
              <Pagination
                page={auditPage}
                totalPages={Math.max(1, Math.ceil(auditTotal / AUDIT_PER_PAGE))}
                onPageChange={(page) => { setAuditPage(page); window.scrollTo({ top: 0, behavior: "smooth" }); }}
              />
            </div>
          )}
        </Card>
      )}

      {activeTab === "broadcast" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <h2 className="mb-4 text-xl font-semibold text-slate-900 dark:text-slate-100">Message global</h2>
          <div className="space-y-4">
            <div>
              <label htmlFor="broadcast-subject" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">{t("admin.broadcastSubject")}</label>
              <input
                id="broadcast-subject"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100"
                value={broadcastSubject}
                onChange={(e) => {
                  setBroadcastSubject(e.target.value);
                  setBroadcastFieldErrors((x) => ({ ...x, subject: "" }));
                }}
                maxLength={120}
                aria-invalid={Boolean(broadcastFieldErrors.subject)}
                aria-describedby={broadcastFieldErrors.subject ? "broadcast-subject-error" : undefined}
              />
              <FieldError id="broadcast-subject-error" message={broadcastFieldErrors.subject} />
            </div>
            <div>
              <label htmlFor="broadcast-message" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">{t("admin.broadcastMessage")}</label>
              <textarea
                id="broadcast-message"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100"
                rows={6}
                value={broadcastMessage}
                onChange={(e) => {
                  setBroadcastMessage(e.target.value);
                  setBroadcastFieldErrors((x) => ({ ...x, message: "" }));
                }}
                maxLength={10000}
                aria-invalid={Boolean(broadcastFieldErrors.message)}
                aria-describedby={broadcastFieldErrors.message ? "broadcast-message-error" : undefined}
              />
              <FieldError id="broadcast-message-error" message={broadcastFieldErrors.message} />
            </div>
            <input
              type="file"
              multiple
              onChange={(e) => setBroadcastFiles(Array.from(e.target.files || []))}
              className="block w-full text-sm text-slate-600 dark:text-slate-300"
            />
            <Button
              onClick={handleBroadcast}
              disabled={broadcastLoading}
            >
              {broadcastLoading ? t("admin.broadcasting") : t("admin.broadcastSend")}
            </Button>
          </div>
        </div>
      )}

      {activeTab === "settings" && (
        <div className="space-y-5 sm:space-y-6">
          <Card className="p-4 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <h2 className="flex items-center gap-2 text-lg font-semibold sm:text-xl">
                  <Settings className="h-5 w-5 shrink-0" />
                  {t("admin.siteSettings")}
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  {t("admin.settingsIntro")}
                </p>
              </div>
              {settingsDirty && (
                <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  {t("admin.unsavedChanges")}
                </span>
              )}
            </div>
          </Card>

          <form onSubmit={handleSaveSettings} className="space-y-5 sm:space-y-6" noValidate>
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              <Card className="p-4 sm:p-6">
                <div className="mb-5 flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-500/10 dark:text-teal-300">
                    <Globe2 className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-slate-900 dark:text-slate-100">{t("admin.siteIdentity")}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t("admin.siteIdentityDesc")}</p>
                  </div>
                </div>
                <div className="space-y-4">
                  <div>
                    <label htmlFor="settings-site-name" className="mb-1 block text-sm text-slate-600 dark:text-slate-400">{t("admin.siteName")}</label>
                    <Input
                      id="settings-site-name"
                      value={settings.siteName}
                      onChange={(e) => {
                        setSettings({ ...settings, siteName: e.target.value });
                        setSettingsFieldErrors((x) => ({ ...x, siteName: "" }));
                      }}
                      maxLength={60}
                      aria-invalid={Boolean(settingsFieldErrors.siteName)}
                      aria-describedby={settingsFieldErrors.siteName ? "settings-site-name-error" : undefined}
                      required
                    />
                    <FieldError id="settings-site-name-error" message={settingsFieldErrors.siteName} />
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("admin.charCount", { count: String(settings.siteName || "").length, max: 60 })}</p>
                  </div>
                  <div>
                    <label htmlFor="settings-site-tagline" className="mb-1 block text-sm text-slate-600 dark:text-slate-400">{t("admin.shortDescription")}</label>
                    <Input
                      id="settings-site-tagline"
                      value={settings.siteTagline || ""}
                      onChange={(e) => {
                        setSettings({ ...settings, siteTagline: e.target.value });
                        setSettingsFieldErrors((x) => ({ ...x, siteTagline: "" }));
                      }}
                      maxLength={120}
                      placeholder={t("admin.siteTaglinePlaceholder")}
                      aria-invalid={Boolean(settingsFieldErrors.siteTagline)}
                      aria-describedby={settingsFieldErrors.siteTagline ? "settings-site-tagline-error" : undefined}
                    />
                    <FieldError id="settings-site-tagline-error" message={settingsFieldErrors.siteTagline} />
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("admin.charCount", { count: String(settings.siteTagline || "").length, max: 120 })}</p>
                  </div>
                  <div>
                    <label htmlFor="settings-contact-email" className="mb-1 block text-sm text-slate-600 dark:text-slate-400">{t("admin.contactEmailLabel")}</label>
                    <Input
                      id="settings-contact-email"
                      type="email"
                      value={settings.contactEmail || ""}
                      onChange={(e) => {
                        setSettings({ ...settings, contactEmail: e.target.value });
                        setSettingsFieldErrors((x) => ({ ...x, contactEmail: "" }));
                      }}
                      aria-invalid={Boolean(settingsFieldErrors.contactEmail)}
                      aria-describedby={settingsFieldErrors.contactEmail ? "settings-contact-email-error" : undefined}
                      required
                    />
                    <FieldError id="settings-contact-email-error" message={settingsFieldErrors.contactEmail} />
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("admin.contactEmailHint")}</p>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900/40">
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{t("admin.preview")}</p>
                    <p className="mt-1 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{settings.siteName || t("admin.siteName")}</p>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">{settings.siteTagline || t("admin.shortDescription")}</p>
                  </div>
                </div>
              </Card>

              <Card className="p-4 sm:p-6">
                <div className="mb-5 flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">
                    <HardDrive className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-slate-900 dark:text-slate-100">{t("admin.filesSection")}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t("admin.filesSectionDesc")}</p>
                  </div>
                </div>
                <div>
                  <label htmlFor="settings-max-upload" className="mb-1 block text-sm text-slate-600 dark:text-slate-400">{t("admin.maxFileSize")}</label>
                  <Input
                    id="settings-max-upload"
                    type="number"
                    min="1"
                    max="100"
                    value={settings.maxUploadSizeMb}
                    onChange={(e) => {
                      setSettings({ ...settings, maxUploadSizeMb: e.target.value });
                      setSettingsFieldErrors((x) => ({ ...x, maxUploadSizeMb: "" }));
                    }}
                    aria-invalid={Boolean(settingsFieldErrors.maxUploadSizeMb)}
                    aria-describedby={settingsFieldErrors.maxUploadSizeMb ? "settings-max-upload-error" : undefined}
                    required
                  />
                  <FieldError id="settings-max-upload-error" message={settingsFieldErrors.maxUploadSizeMb} />
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {t("admin.maxUploadHint")}
                  </p>
                  <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-400">
                    <span>1 {t("admin.mb")}</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{settings.maxUploadSizeMb || 0} {t("admin.mb")}</span>
                    <span>100 {t("admin.mb")}</span>
                  </div>
                </div>
              </Card>

              <Card className="p-4 sm:p-6">
                <div className="mb-5 flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                    <Coins className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-slate-900 dark:text-slate-100">{t("admin.credits")}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t("admin.creditsSectionDesc")}</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="settings-credits-initial" className="mb-1 block text-sm text-slate-600 dark:text-slate-400">{t("admin.initialCredits")}</label>
                    <Input
                      id="settings-credits-initial"
                      type="number"
                      min="0"
                      max="1000"
                      value={settings.creditsInitiaux}
                      onChange={(e) => {
                        setSettings({ ...settings, creditsInitiaux: e.target.value });
                        setSettingsFieldErrors((x) => ({ ...x, creditsInitiaux: "" }));
                      }}
                      aria-invalid={Boolean(settingsFieldErrors.creditsInitiaux)}
                      aria-describedby={settingsFieldErrors.creditsInitiaux ? "settings-credits-initial-error" : undefined}
                      required
                    />
                    <FieldError id="settings-credits-initial-error" message={settingsFieldErrors.creditsInitiaux} />
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("admin.initialCreditsHint")}</p>
                  </div>
                  <div>
                    <label htmlFor="settings-credits-upload" className="mb-1 block text-sm text-slate-600 dark:text-slate-400">{t("admin.creditsPerUpload")}</label>
                    <Input
                      id="settings-credits-upload"
                      type="number"
                      min="0"
                      max="1000"
                      value={settings.creditsParUpload}
                      onChange={(e) => {
                        setSettings({ ...settings, creditsParUpload: e.target.value });
                        setSettingsFieldErrors((x) => ({ ...x, creditsParUpload: "" }));
                      }}
                      aria-invalid={Boolean(settingsFieldErrors.creditsParUpload)}
                      aria-describedby={settingsFieldErrors.creditsParUpload ? "settings-credits-upload-error" : undefined}
                      required
                    />
                    <FieldError id="settings-credits-upload-error" message={settingsFieldErrors.creditsParUpload} />
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("admin.creditsPerUploadHint")}</p>
                  </div>
                </div>
                <div className="mt-4 rounded-xl border border-amber-100 bg-amber-50/60 p-3 text-xs text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200">
                  {t("admin.creditsSummary", { initial: Number(settings.creditsInitiaux) || 0, upload: Number(settings.creditsParUpload) || 0 })}
                </div>
              </Card>

              <Card className="p-4 sm:p-6">
                <div className="mb-5 flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                    <CircleDollarSign className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-slate-900 dark:text-slate-100">{t("admin.revenueSection")}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t("admin.revenueSectionDesc")}</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="settings-commission" className="mb-1 block text-sm text-slate-600 dark:text-slate-400">{t("admin.commissionRate")}</label>
                    <Input
                      id="settings-commission"
                      type="number"
                      min="0"
                      max="0.5"
                      step="0.01"
                      value={settings.commissionRate}
                      onChange={(e) => {
                        setSettings({ ...settings, commissionRate: e.target.value });
                        setSettingsFieldErrors((x) => ({ ...x, commissionRate: "" }));
                      }}
                      aria-invalid={Boolean(settingsFieldErrors.commissionRate)}
                      aria-describedby={settingsFieldErrors.commissionRate ? "settings-commission-error" : "settings-commission-hint"}
                      required
                    />
                    <FieldError id="settings-commission-error" message={settingsFieldErrors.commissionRate} />
                    <p id="settings-commission-hint" className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("admin.commissionRateHint")}</p>
                  </div>
                  <div>
                    <label htmlFor="settings-min-doc-price" className="mb-1 block text-sm text-slate-600 dark:text-slate-400">{t("admin.minDocumentPrice")}</label>
                    <Input
                      id="settings-min-doc-price"
                      type="number"
                      min="0"
                      max="100000000"
                      step="1"
                      value={settings.minDocumentPrice}
                      onChange={(e) => {
                        setSettings({ ...settings, minDocumentPrice: e.target.value });
                        setSettingsFieldErrors((x) => ({ ...x, minDocumentPrice: "" }));
                      }}
                      aria-invalid={Boolean(settingsFieldErrors.minDocumentPrice)}
                      aria-describedby={settingsFieldErrors.minDocumentPrice ? "settings-min-doc-price-error" : "settings-min-doc-price-hint"}
                      required
                    />
                    <FieldError id="settings-min-doc-price-error" message={settingsFieldErrors.minDocumentPrice} />
                    <p id="settings-min-doc-price-hint" className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("admin.minDocumentPriceHint")}</p>
                  </div>
                  <div>
                    <label htmlFor="settings-min-payout" className="mb-1 block text-sm text-slate-600 dark:text-slate-400">{t("admin.minPayout")}</label>
                    <Input
                      id="settings-min-payout"
                      type="number"
                      min="0"
                      max="100000000"
                      step="1"
                      value={settings.minPayout}
                      onChange={(e) => {
                        setSettings({ ...settings, minPayout: e.target.value });
                        setSettingsFieldErrors((x) => ({ ...x, minPayout: "" }));
                      }}
                      aria-invalid={Boolean(settingsFieldErrors.minPayout)}
                      aria-describedby={settingsFieldErrors.minPayout ? "settings-min-payout-error" : "settings-min-payout-hint"}
                      required
                    />
                    <FieldError id="settings-min-payout-error" message={settingsFieldErrors.minPayout} />
                    <p id="settings-min-payout-hint" className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("admin.minPayoutHint")}</p>
                  </div>
                  <div>
                    <label htmlFor="settings-max-payout" className="mb-1 block text-sm text-slate-600 dark:text-slate-400">{t("admin.maxPayout")}</label>
                    <Input
                      id="settings-max-payout"
                      type="number"
                      min="0"
                      max="100000000"
                      step="1"
                      value={settings.maxPayout}
                      onChange={(e) => {
                        setSettings({ ...settings, maxPayout: e.target.value });
                        setSettingsFieldErrors((x) => ({ ...x, maxPayout: "" }));
                      }}
                      aria-invalid={Boolean(settingsFieldErrors.maxPayout)}
                      aria-describedby={settingsFieldErrors.maxPayout ? "settings-max-payout-error" : "settings-max-payout-hint"}
                      required
                    />
                    <FieldError id="settings-max-payout-error" message={settingsFieldErrors.maxPayout} />
                    <p id="settings-max-payout-hint" className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("admin.maxPayoutHint")}</p>
                  </div>
                  <div>
                    <label htmlFor="settings-payout-delay" className="mb-1 block text-sm text-slate-600 dark:text-slate-400">{t("admin.payoutDelayHours")}</label>
                    <Input
                      id="settings-payout-delay"
                      type="number"
                      min="0"
                      max="720"
                      step="1"
                      value={settings.payoutDelayHours}
                      onChange={(e) => {
                        setSettings({ ...settings, payoutDelayHours: e.target.value });
                        setSettingsFieldErrors((x) => ({ ...x, payoutDelayHours: "" }));
                      }}
                      aria-invalid={Boolean(settingsFieldErrors.payoutDelayHours)}
                      aria-describedby={settingsFieldErrors.payoutDelayHours ? "settings-payout-delay-error" : "settings-payout-delay-hint"}
                      required
                    />
                    <FieldError id="settings-payout-delay-error" message={settingsFieldErrors.payoutDelayHours} />
                    <p id="settings-payout-delay-hint" className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("admin.payoutDelayHint")}</p>
                  </div>
                  <div>
                    <label htmlFor="settings-featured-cost" className="mb-1 block text-sm text-slate-600 dark:text-slate-400">{t("admin.featuredCostCredits")}</label>
                    <Input
                      id="settings-featured-cost"
                      type="number"
                      min="0"
                      max="100000"
                      step="1"
                      value={settings.featuredCostCredits}
                      onChange={(e) => {
                        setSettings({ ...settings, featuredCostCredits: e.target.value });
                        setSettingsFieldErrors((x) => ({ ...x, featuredCostCredits: "" }));
                      }}
                      aria-invalid={Boolean(settingsFieldErrors.featuredCostCredits)}
                      aria-describedby={settingsFieldErrors.featuredCostCredits ? "settings-featured-cost-error" : "settings-featured-cost-hint"}
                      required
                    />
                    <FieldError id="settings-featured-cost-error" message={settingsFieldErrors.featuredCostCredits} />
                    <p id="settings-featured-cost-hint" className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("admin.featuredCostHint")}</p>
                  </div>
                  <div>
                    <label htmlFor="settings-featured-days" className="mb-1 block text-sm text-slate-600 dark:text-slate-400">{t("admin.featuredDurationDays")}</label>
                    <Input
                      id="settings-featured-days"
                      type="number"
                      min="1"
                      max="365"
                      step="1"
                      value={settings.featuredDurationDays}
                      onChange={(e) => {
                        setSettings({ ...settings, featuredDurationDays: e.target.value });
                        setSettingsFieldErrors((x) => ({ ...x, featuredDurationDays: "" }));
                      }}
                      aria-invalid={Boolean(settingsFieldErrors.featuredDurationDays)}
                      aria-describedby={settingsFieldErrors.featuredDurationDays ? "settings-featured-days-error" : undefined}
                      required
                    />
                    <FieldError id="settings-featured-days-error" message={settingsFieldErrors.featuredDurationDays} />
                  </div>
                </div>
              </Card>

              <Card className="p-4 sm:p-6 xl:col-span-2">
                <div className="mb-5 flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-500/10 dark:text-teal-300">
                    <Wallet className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-slate-900 dark:text-slate-100">{t("admin.mobileMoneySection")}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t("admin.mobileMoneySectionDesc")}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="settings-tmoney" className="mb-1 flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400">
                      <Smartphone className="h-3.5 w-3.5" />
                      {t("admin.tMoneyNumber")}
                    </label>
                    <Input
                      id="settings-tmoney"
                      value={settings.tMoneyNumber || ""}
                      onChange={(e) => {
                        setSettings({ ...settings, tMoneyNumber: e.target.value });
                        setSettingsFieldErrors((x) => ({ ...x, tMoneyNumber: "" }));
                      }}
                      placeholder={t("admin.mobileMoneyPlaceholder")}
                      maxLength={30}
                      aria-invalid={Boolean(settingsFieldErrors.tMoneyNumber)}
                      aria-describedby={settingsFieldErrors.tMoneyNumber ? "settings-tmoney-error" : undefined}
                    />
                    <FieldError id="settings-tmoney-error" message={settingsFieldErrors.tMoneyNumber} />
                  </div>
                  <div>
                    <label htmlFor="settings-moov" className="mb-1 flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400">
                      <Smartphone className="h-3.5 w-3.5" />
                      {t("admin.moovNumber")}
                    </label>
                    <Input
                      id="settings-moov"
                      value={settings.moovNumber || ""}
                      onChange={(e) => {
                        setSettings({ ...settings, moovNumber: e.target.value });
                        setSettingsFieldErrors((x) => ({ ...x, moovNumber: "" }));
                      }}
                      placeholder={t("admin.mobileMoneyPlaceholder")}
                      maxLength={30}
                      aria-invalid={Boolean(settingsFieldErrors.moovNumber)}
                      aria-describedby={settingsFieldErrors.moovNumber ? "settings-moov-error" : undefined}
                    />
                    <FieldError id="settings-moov-error" message={settingsFieldErrors.moovNumber} />
                  </div>
                  <div>
                    <label htmlFor="settings-beneficiary" className="mb-1 block text-sm text-slate-600 dark:text-slate-400">{t("admin.beneficiaryName")}</label>
                    <Input
                      id="settings-beneficiary"
                      value={settings.beneficiaryName || ""}
                      onChange={(e) => {
                        setSettings({ ...settings, beneficiaryName: e.target.value });
                        setSettingsFieldErrors((x) => ({ ...x, beneficiaryName: "" }));
                      }}
                      placeholder={t("admin.beneficiaryPlaceholder")}
                      maxLength={80}
                      aria-invalid={Boolean(settingsFieldErrors.beneficiaryName)}
                      aria-describedby={settingsFieldErrors.beneficiaryName ? "settings-beneficiary-error" : undefined}
                    />
                    <FieldError id="settings-beneficiary-error" message={settingsFieldErrors.beneficiaryName} />
                  </div>
                </div>

                <div className="mt-6 flex flex-col gap-2 border-t border-slate-100 pt-5 dark:border-slate-700 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{t("admin.creditPacks")}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t("admin.creditPacksDesc")}</p>
                  </div>
                  <button
                    type="button"
                    onClick={addCreditPack}
                    disabled={(settings.creditPacks || []).length >= 8}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-teal-200 px-3 py-2 text-xs font-medium text-teal-700 hover:bg-teal-50 disabled:opacity-40 dark:border-teal-800 dark:text-teal-300 dark:hover:bg-teal-500/10"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {t("admin.addCreditPack")}
                  </button>
                </div>

                <div className="mt-3 space-y-2">
                  {(settings.creditPacks || []).length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      {t("admin.noCreditPacks")}
                    </p>
                  ) : (
                    (settings.creditPacks || []).map((pack, index) => (
                      <div key={`${pack.id}-${index}`} className="grid grid-cols-1 gap-2 rounded-xl border border-slate-100 p-3 dark:border-slate-700 sm:grid-cols-[1.4fr_0.6fr_0.6fr_0.9fr_auto] sm:items-end">
                        <div>
                          <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{t("admin.packLabel")}</label>
                          <Input
                            value={pack.label || ""}
                            onChange={(e) => updateCreditPack(index, "label", e.target.value)}
                            maxLength={40}
                            aria-invalid={Boolean(settingsFieldErrors[`packLabel-${index}`])}
                            aria-describedby={settingsFieldErrors[`packLabel-${index}`] ? `pack-label-${index}-error` : undefined}
                            required
                          />
                          <FieldError id={`pack-label-${index}-error`} message={settingsFieldErrors[`packLabel-${index}`]} />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{t("admin.packCredits")}</label>
                          <Input
                            type="number"
                            min="1"
                            max="100000"
                            step="1"
                            value={pack.credits}
                            onChange={(e) => updateCreditPack(index, "credits", e.target.value)}
                            aria-invalid={Boolean(settingsFieldErrors[`packCredits-${index}`])}
                            aria-describedby={settingsFieldErrors[`packCredits-${index}`] ? `pack-credits-${index}-error` : undefined}
                            required
                          />
                          <FieldError id={`pack-credits-${index}-error`} message={settingsFieldErrors[`packCredits-${index}`]} />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{t("admin.packBonus")}</label>
                          <Input
                            type="number"
                            min="0"
                            max="100000"
                            step="1"
                            value={pack.bonus ?? 0}
                            onChange={(e) => updateCreditPack(index, "bonus", e.target.value)}
                            aria-invalid={Boolean(settingsFieldErrors[`packBonus-${index}`])}
                            aria-describedby={settingsFieldErrors[`packBonus-${index}`] ? `pack-bonus-${index}-error` : undefined}
                          />
                          <FieldError id={`pack-bonus-${index}-error`} message={settingsFieldErrors[`packBonus-${index}`]} />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{t("admin.packPrice")}</label>
                          <Input
                            type="number"
                            min="0"
                            max="100000000"
                            step="1"
                            value={pack.price}
                            onChange={(e) => updateCreditPack(index, "price", e.target.value)}
                            aria-invalid={Boolean(settingsFieldErrors[`packPrice-${index}`])}
                            aria-describedby={settingsFieldErrors[`packPrice-${index}`] ? `pack-price-${index}-error` : undefined}
                            required
                          />
                          <FieldError id={`pack-price-${index}-error`} message={settingsFieldErrors[`packPrice-${index}`]} />
                        </div>
                        <button
                          type="button"
                          onClick={() => removeCreditPack(index)}
                          className="inline-flex h-[42px] items-center justify-center rounded-lg px-3 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                          title={t("admin.removeCreditPack")}
                          aria-label={t("admin.removeCreditPack")}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))
                  )}
                  <FieldError id="credit-packs-error" message={settingsFieldErrors.creditPacks} />
                </div>
              </Card>

              <Card className="p-4 sm:p-6">
                <div className="mb-5 flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300">
                    <Lock className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-slate-900 dark:text-slate-100">{t("admin.accessSection")}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t("admin.accessSectionDesc")}</p>
                  </div>
                </div>
                <div className="space-y-4">
                  <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-700">
                    <Toggle
                      checked={Boolean(settings.allowRegistrations)}
                      onChange={(e) => setSettings({ ...settings, allowRegistrations: e.target.checked })}
                      label={t("admin.allowRegistrations")}
                      description={t("admin.allowRegistrationsDesc")}
                    />
                  </div>
                  <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-700">
                    <Toggle
                      checked={Boolean(settings.publicBrowsing)}
                      onChange={(e) => setSettings({ ...settings, publicBrowsing: e.target.checked })}
                      label={t("admin.publicBrowsing")}
                      description={t("admin.publicBrowsingDesc")}
                    />
                  </div>
                </div>
              </Card>
            </div>

            <div className="sticky bottom-3 z-10">
              <Card className="flex flex-col gap-3 p-3 shadow-lg sm:flex-row sm:items-center sm:justify-between sm:p-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {settingsDirty ? t("admin.unsavedChangesNotice") : t("admin.allSaved")}
                </p>
                <div className="flex flex-col gap-2 min-[420px]:flex-row">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handleResetSettings}
                    disabled={!settingsDirty || savingSettings}
                  >
                    <RotateCcw className="h-4 w-4" />
                    {t("admin.reset")}
                  </Button>
                  <Button type="submit" disabled={!settingsDirty || savingSettings}>
                    <Save className="h-4 w-4" />
                    {savingSettings ? t("common.saving") : t("admin.save")}
                  </Button>
                </div>
              </Card>
            </div>
          </form>
        </div>
      )}
      </div>
    </WorkspaceLayout>
  );
}
