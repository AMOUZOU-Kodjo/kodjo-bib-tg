import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { applySeller, getSellerDashboard, requestSellerPayout } from "../api/sellers";
import { useTranslation } from "react-i18next";
import {
  Wallet,
  Download,
  Coins,
  ShieldCheck,
  Clock,
  XCircle,
  ArrowRight,
  Store,
  TrendingUp,
  Trophy,
  Banknote,
  CircleDollarSign,
  CheckCircle2,
  BarChart3,
  Sparkles
} from "lucide-react";
import { featureDocument } from "../api/documents";
import { Button, Input, Select, FieldError, SpamProtection, useSpamProtection } from "../components/ui";
import { toast } from "react-hot-toast";
import { formatDate } from "../utils/format";
import { formatDocumentTitle } from "../utils/document";
import useSeo from "../hooks/useSeo";
import { applyServerFieldErrors } from "../utils/validation";

const NETWORKS = [
  { value: "togocel", labelKey: "seller.networkTogocel" },
  { value: "moov_tg", labelKey: "seller.networkMoov" }
];

const STATUS_META = {
  pending: { titleKey: "seller.pendingTitle", descKey: "seller.pendingDesc", icon: Clock, tone: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200" },
  rejected: { titleKey: "seller.rejectedTitle", descKey: "seller.rejectedDesc", icon: XCircle, tone: "border-red-200 bg-red-50 text-red-900 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200" },
  approved: { titleKey: "seller.approvedTitle", descKey: "seller.approvedDesc", icon: ShieldCheck, tone: "border-teal-200 bg-teal-50 text-teal-900 dark:border-teal-900/50 dark:bg-teal-950/30 dark:text-teal-200" }
};

const PAYOUT_STATUS = {
  pending: { labelKey: "seller.payoutPending", tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" },
  requested: { labelKey: "seller.payoutRequested", tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" },
  approved: { labelKey: "seller.payoutApproved", tone: "bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300" },
  processing: { labelKey: "seller.payoutProcessing", tone: "bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300" },
  paid: { labelKey: "seller.payoutPaid", tone: "bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300" },
  failed: { labelKey: "seller.payoutFailed", tone: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300" },
  cancelled: { labelKey: "seller.payoutCancelled", tone: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300" }
};

const formatAmount = (value) => `${new Intl.NumberFormat("fr-FR").format(Number(value) || 0)} FCFA`;

function StatCard({ icon: Icon, tone, label, value, hint, hintTone = "text-slate-500 dark:text-slate-400" }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
        <span className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${tone}`}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">{value}</p>
      {hint && <p className={`mt-1 text-xs font-medium ${hintTone}`}>{hint}</p>}
    </div>
  );
}

export default function SellerDashboard() {
  const { user } = useAuth();
  const { t, i18n } = useTranslation();
  useSeo({ title: t("seller.seoTitle"), description: t("seller.seoDesc"), noIndex: true });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState("");
  const [requesting, setRequesting] = useState(false);
  const [network, setNetwork] = useState("togocel");
  const [msisdn, setMsisdn] = useState("");
  const [country, setCountry] = useState("TG");
  const [applying, setApplying] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [featuringId, setFeaturingId] = useState(null);
  const applySpamGuard = useSpamProtection();
  const payoutSpamGuard = useSpamProtection();

  const load = async () => {
    setLoading(true);
    try {
      const res = await getSellerDashboard();
      setData(res.data);
      if (res.data.seller) {
        setNetwork(res.data.seller.network || "togocel");
        setMsisdn(res.data.seller.msisdn || "");
        setCountry(res.data.seller.country || "TG");
      }
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("common.error"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const submitApplication = async (event) => {
    event.preventDefault();
    const phone = msisdn.replace(/[\s().-]/g, "");
    const nextErrors = {};
    if (!["togocel", "moov_tg"].includes(network)) nextErrors.network = t("seller.networkRequired");
    if (!msisdn.trim()) nextErrors.msisdn = t("seller.msisdnRequired");
    else if (!/^\+?\d{8,15}$/.test(phone)) nextErrors.msisdn = t("seller.msisdnInvalid");
    if (!/^[A-Za-z]{2}$/.test(country.trim())) nextErrors.country = t("seller.countryInvalid");
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setApplying(true);
    try {
      await applySeller({
        network,
        msisdn: msisdn.trim(),
        country: country.trim().toUpperCase(),
        ...applySpamGuard.spam
      });
      toast.success(t("seller.applySuccess"));
      applySpamGuard.reset();
      await load();
    } catch (err) {
      if (!applyServerFieldErrors(err, setFieldErrors)) {
        toast.error(err.response?.data?.error?.message || t("seller.applyError"));
      }
      applySpamGuard.reset();
    } finally {
      setApplying(false);
    }
  };

  const requestPayout = async () => {
    const value = Number(amount);
    if (!amount.trim()) {
      setFieldErrors({ amount: t("seller.amountRequired") });
      return;
    }
    if (!Number.isFinite(value) || value <= 0) {
      setFieldErrors({ amount: t("seller.invalidAmount") });
      return;
    }
    if (hasPendingPayout) {
      toast.error(t("seller.payoutPendingBlocked"));
      return;
    }
    if (minPayout > 0 && value < minPayout) {
      setFieldErrors({ amount: t("seller.payoutMinimum", { min: minPayout }) });
      return;
    }
    if (maxPayout > 0 && value > maxPayout) {
      setFieldErrors({ amount: t("seller.payoutMaximum", { max: maxPayout }) });
      return;
    }
    if (value > availableBalance) {
      setFieldErrors({ amount: t("seller.payoutTooHigh", { amount: formatAmount(availableBalance) }) });
      return;
    }
    setFieldErrors({});
    setRequesting(true);
    try {
      await requestSellerPayout({ amount: value, ...payoutSpamGuard.spam });
      toast.success(t("seller.payoutSuccess"));
      setAmount("");
      payoutSpamGuard.reset();
      await load();
    } catch (err) {
      if (!applyServerFieldErrors(err, setFieldErrors)) {
        toast.error(err.response?.data?.error?.message || t("common.error"));
      }
      payoutSpamGuard.reset();
    } finally {
      setRequesting(false);
    }
  };

  const requestFeature = async (doc) => {
    setFeaturingId(doc.id);
    try {
      const res = await featureDocument(doc.id);
      toast.success(t("seller.featureSuccess", { days: res.data.durationDays }));
      await load();
    } catch (err) {
      if (!applyServerFieldErrors(err, setFieldErrors)) {
        toast.error(err.response?.data?.error?.message || t("common.error"));
      }
    } finally {
      setFeaturingId(null);
    }
  };

  // Seules les commandes réellement payées comptent comme ventes : les
  // commandes en attente ou échouées restent affichées à part.
  const completedSales = useMemo(
    () => (data?.sales || []).filter((sale) => sale.status === "approved"),
    [data]
  );

  const last7Days = useMemo(() => {
    const formatter = new Intl.DateTimeFormat(i18n.language?.startsWith("en") ? "en-US" : "fr-FR", { weekday: "short" });
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const date = new Date(today);
      date.setDate(today.getDate() - offset);
      const label = formatter.format(date).replace(".", "");
      days.push({
        key: date.toISOString().slice(0, 10),
        date,
        total: 0,
        label: label.charAt(0).toUpperCase() + label.slice(1)
      });
    }
    for (const sale of completedSales) {
      const when = new Date(sale.paid_at || sale.created_at);
      if (Number.isNaN(when.getTime())) continue;
      when.setHours(0, 0, 0, 0);
      const day = days.find((item) => item.date.getTime() === when.getTime());
      if (day) day.total += Number(sale.seller_share_xof || 0);
    }
    return days;
  }, [completedSales, i18n.language]);

  const topDocuments = useMemo(() => {
    const map = new Map();
    for (const sale of completedSales) {
      const current = map.get(sale.document_id) || { id: sale.document_id, title: sale.title, total: 0, count: 0 };
      current.total += Number(sale.seller_share_xof || 0);
      current.count += 1;
      map.set(sale.document_id, current);
    }
    return [...map.values()].sort((a, b) => b.total - a.total).slice(0, 3);
  }, [completedSales]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-44 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800" />
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-24 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800" />
          ))}
        </div>
        <div className="grid gap-3 lg:grid-cols-3">
          <div className="h-56 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800 lg:col-span-2" />
          <div className="h-56 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800" />
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
        {t("common.error")}
      </div>
    );
  }

  const seller = data.seller;
  const isApproved = seller?.status === "approved";
  const isRejected = seller?.status === "rejected";
  const canApply = (!seller || isRejected) && user?.email_verified;
  const statusMeta = seller ? STATUS_META[seller.status] : null;
  const StatusIcon = statusMeta?.icon;
  const networkLabel = seller?.network === "moov_tg" ? t("seller.networkMoov") : t("seller.networkTogocel");
  const statusLabel = !seller
    ? t("seller.statusNone")
    : seller.status === "approved"
      ? t("seller.statusApproved")
      : seller.status === "rejected"
        ? t("seller.statusRejected")
        : t("seller.statusPending");
  const statusPillTone = !seller
    ? "bg-white/10 text-white ring-1 ring-white/25"
    : seller.status === "approved"
      ? "bg-emerald-400/20 text-emerald-50 ring-1 ring-emerald-200/40"
      : seller.status === "rejected"
        ? "bg-red-400/20 text-red-50 ring-1 ring-red-200/40"
        : "bg-amber-400/20 text-amber-50 ring-1 ring-amber-200/40";

  const payouts = data.payouts || [];
  const paidPayoutsTotal = payouts
    .filter((payout) => payout.status === "paid")
    .reduce((sum, payout) => sum + Number(payout.amount || 0), 0);
  const activePayoutStatuses = ["requested", "approved", "processing"];
  const pendingPayouts = payouts.filter((payout) => activePayoutStatuses.includes(payout.status)).length;
  const hasPendingPayout = Boolean(data.hasPendingPayout) || pendingPayouts > 0;
  const pendingPayout = data.pendingPayout || payouts.find((payout) => activePayoutStatuses.includes(payout.status)) || null;
  // Le solde affiché et retirable exclut les montants déjà réservés par un
  // retrait en attente, pour éviter qu'un vendeur ne demande deux fois.
  const availableBalance = Number(data.availableBalance ?? data.balance ?? 0);
  const reservedBalance = Number(data.reservedBalance || 0);
  const pendingClearance = Number(data.pendingClearanceBalance || 0);
  const payoutDelayHours = Number(data.payoutDelayHours || 0);
  const commissionRate = Number(data.commissionRate || 0);
  const minPayout = Number(data.minPayout || 0);
  const maxPayout = Number(data.maxPayout || 0);
  const featuredCostCredits = Number(data.featuredCostCredits || 0);
  const featuredDurationDays = Number(data.featuredDurationDays || 0);
  const sellerDocuments = data.documents || [];

  const salesCount = Number(data.salesCount ?? completedSales.length);
  const pendingSales = Number(data.pendingSales || 0);
  const salesTotal = Number(
    data.salesTotal ?? completedSales.reduce((sum, sale) => sum + Number(sale.seller_share_xof || 0), 0)
  );
  const averageSale = salesCount > 0 ? salesTotal / salesCount : 0;
  const weekTotal = last7Days.reduce((sum, day) => sum + day.total, 0);
  const weekMax = Math.max(...last7Days.map((day) => day.total), 1);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Bandeau principal : solde, ventes, revenus et accès rapide */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-teal-900 via-teal-800 to-emerald-700 px-5 py-5 text-white shadow-sm sm:px-6 sm:py-6">
        <div className="pointer-events-none absolute -right-16 -top-24 h-56 w-56 rounded-full bg-white/10 blur-2xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-24 right-24 h-48 w-48 rounded-full bg-emerald-400/20 blur-3xl" aria-hidden="true" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-teal-100/80">
              {t("seller.dashboardEyebrow")}
            </p>
            <h1 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">{t("seller.title")}</h1>
            <p className="mt-1.5 max-w-md text-sm text-teal-50/90">{t("seller.subtitle")}</p>
            <div className="mt-4 flex flex-wrap items-end gap-x-8 gap-y-3">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-teal-100/70">{t("seller.availableBalance")}</p>
                <p className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">{formatAmount(availableBalance)}</p>
                {reservedBalance > 0 && (
                  <p className="mt-1 text-[11px] text-teal-100/75">{t("seller.reservedHint", { amount: formatAmount(reservedBalance) })}</p>
                )}
                {pendingClearance > 0 && (
                  <p className="mt-1 text-[11px] text-teal-100/75">
                    {t("seller.pendingClearanceHint", { amount: formatAmount(pendingClearance), hours: payoutDelayHours })}
                  </p>
                )}
              </div>
              <div className="flex gap-6">
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-teal-100/70">{t("seller.paidSales")}</p>
                  <p className="mt-1 text-lg font-semibold">{salesCount}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-teal-100/70">{t("seller.totalEarned")}</p>
                  <p className="mt-1 text-lg font-semibold">{formatAmount(salesTotal)}</p>
                </div>
              </div>
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
            <span className={`inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${statusPillTone}`}>
              {isApproved ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
              {statusLabel}
            </span>
            <Link
              to="/vendre"
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-teal-800 shadow-sm transition-colors hover:bg-teal-50"
            >
              <Store className="h-4 w-4" />
              {t("seller.sellDocument")}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {!user?.email_verified && (
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900 sm:flex-row sm:items-center sm:justify-between dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          <div>
            <h2 className="text-sm font-semibold">{t("seller.verifyEmailTitle")}</h2>
            <p className="mt-1 text-sm">{t("seller.verifyEmailDesc")}</p>
          </div>
          <Link
            to="/verify-email"
            state={{ email: user?.email }}
            className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg bg-amber-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-amber-800"
          >
            {t("seller.verifyEmailAction")}
          </Link>
        </div>
      )}

      {canApply && (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_260px]">
          <form onSubmit={submitApplication} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-700 dark:bg-slate-900" noValidate>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {isRejected ? t("seller.resubmit") : t("seller.onboardingTitle")}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("seller.onboardingDesc")}</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-900 dark:text-slate-100">{t("seller.network")}</label>
                <Select value={network} onChange={(event) => { setNetwork(event.target.value); setFieldErrors((x) => ({ ...x, network: "" })); }} aria-invalid={Boolean(fieldErrors.network)} aria-describedby={fieldErrors.network ? "seller-network-error" : undefined} required>
                  {NETWORKS.map((item) => (
                    <option key={item.value} value={item.value}>{t(item.labelKey)}</option>
                  ))}
                </Select>
                <FieldError id="seller-network-error" message={fieldErrors.network} />
              </div>
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-900 dark:text-slate-100">{t("seller.msisdn")}</label>
                <Input
                  type="tel"
                  value={msisdn}
                  onChange={(event) => { setMsisdn(event.target.value); setFieldErrors((x) => ({ ...x, msisdn: "" })); }}
                  placeholder={t("seller.msisdnPlaceholder")}
                  aria-invalid={Boolean(fieldErrors.msisdn)}
                  aria-describedby={fieldErrors.msisdn ? "seller-msisdn-error" : undefined}
                  required
                />
                <FieldError id="seller-msisdn-error" message={fieldErrors.msisdn} />
              </div>
            </div>
            <div className="mt-4 max-w-[10rem]">
              <label className="mb-2 block text-sm font-semibold text-slate-900 dark:text-slate-100">{t("seller.country")}</label>
              <Input
                value={country}
                onChange={(event) => { setCountry(event.target.value); setFieldErrors((x) => ({ ...x, country: "" })); }}
                maxLength={2}
                aria-invalid={Boolean(fieldErrors.country)}
                aria-describedby={fieldErrors.country ? "seller-country-error" : undefined}
                required
              />
              <FieldError id="seller-country-error" message={fieldErrors.country} />
            </div>
            <SpamProtection {...applySpamGuard.spamProps} />
            <Button type="submit" className="mt-4" disabled={applying}>
              {applying ? t("seller.applying") : t("seller.apply")}
            </Button>
          </form>

          <aside className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-700 dark:bg-slate-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{t("seller.howItWorks")}</h2>
            <ol className="mt-3 space-y-3">
              {[
                { icon: Store, title: t("seller.step1Title"), desc: t("seller.step1Desc") },
                { icon: ShieldCheck, title: t("seller.step2Title"), desc: t("seller.step2Desc") },
                { icon: Wallet, title: t("seller.step3Title"), desc: t("seller.step3Desc") }
              ].map((step, index) => (
                <li key={step.title} className="flex gap-3">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300">
                    <step.icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{index + 1}. {step.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{step.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </aside>
        </div>
      )}

      {seller && statusMeta && !isApproved && (
        <div className={`rounded-2xl border p-4 sm:p-5 ${statusMeta.tone}`}>
          <div className="flex items-start gap-3">
            <StatusIcon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold">{t(statusMeta.titleKey)}</h2>
              <p className="mt-1 text-sm">{t(statusMeta.descKey)}</p>
              <p className="mt-2 text-sm">
                {t("seller.payoutDetails")} : {networkLabel} · <span className="font-mono">{seller.msisdn}</span> · {seller.country}
              </p>
              <p className="mt-1 text-xs opacity-80">
                {t("seller.status")} : {statusLabel} · {formatDate(seller.updated_at || seller.created_at)}
              </p>
            </div>
          </div>
        </div>
      )}

      {isApproved && (
        <>
          {/* Statistiques clés */}
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <StatCard
              icon={Download}
              tone="bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300"
              label={t("seller.paidSales")}
              value={salesCount}
              hint={pendingSales > 0 ? t("seller.pendingSales", { count: pendingSales }) : t("seller.noPendingSales")}
              hintTone={pendingSales > 0 ? "text-amber-600 dark:text-amber-400" : undefined}
            />
            <StatCard
              icon={TrendingUp}
              tone="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
              label={t("seller.totalEarned")}
              value={formatAmount(salesTotal)}
            />
            <StatCard
              icon={CircleDollarSign}
              tone="bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300"
              label={t("seller.averageOrder")}
              value={formatAmount(averageSale)}
            />
            <StatCard
              icon={Banknote}
              tone="bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300"
              label={t("seller.paidOut")}
              value={formatAmount(paidPayoutsTotal)}
              hint={pendingPayouts > 0 ? t("seller.pendingPayoutsHint", { count: pendingPayouts }) : undefined}
              hintTone="text-amber-600 dark:text-amber-400"
            />
          </div>

          {/* Revenus 7 jours + meilleures ventes */}
          <div className="grid gap-3 lg:grid-cols-3">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:col-span-2 dark:border-slate-700 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <BarChart3 className="h-4 w-4 text-teal-700 dark:text-teal-300" aria-hidden="true" />
                  {t("seller.weekRevenue")}
                </h2>
                <span className="rounded-full bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-700 dark:bg-teal-950/40 dark:text-teal-300">
                  {formatAmount(weekTotal)}
                </span>
              </div>
              <div className="mt-4 flex h-32 items-end gap-1.5 sm:gap-2.5">
                {last7Days.map((day) => (
                  <div key={day.key} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                    <div className="flex w-full flex-1 items-end" title={formatAmount(day.total)}>
                      <div
                        className={`w-full rounded-t-md transition-colors ${
                          day.total > 0
                            ? "bg-teal-600 dark:bg-teal-500"
                            : "bg-slate-100 dark:bg-slate-800"
                        }`}
                        style={{ height: `${Math.max(6, Math.round((day.total / weekMax) * 100))}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500">{day.label}</span>
                  </div>
                ))}
              </div>
              {weekTotal === 0 && (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{t("seller.weekEmpty")}</p>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-700 dark:bg-slate-900">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Trophy className="h-4 w-4 text-amber-500" aria-hidden="true" />
                {t("seller.topDocuments")}
              </h2>
              {topDocuments.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{t("seller.topEmpty")}</p>
              ) : (
                <ol className="mt-3 space-y-2.5">
                  {topDocuments.map((doc, index) => (
                    <li key={doc.id} className="flex items-center gap-2.5">
                      <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {index + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{formatDocumentTitle(doc.title, t)}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">×{doc.count}</p>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-teal-700 dark:text-teal-300">{formatAmount(doc.total)}</span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>

          {/* Mise en avant payante */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-700 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Sparkles className="h-4 w-4 text-amber-500" aria-hidden="true" />
                {t("seller.featureTitle")}
              </h2>
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                {t("seller.featureCost", { cost: featuredCostCredits, days: featuredDurationDays })}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("seller.featureDesc")}</p>
            {sellerDocuments.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-slate-200 px-3 py-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                {t("seller.featureEmpty")}
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {sellerDocuments.map((doc) => {
                  const active = doc.featured_until && new Date(doc.featured_until) > new Date();
                  return (
                    <li key={doc.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{formatDocumentTitle(doc.title, t)}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {formatAmount(doc.price)} ·{" "}
                          {active
                            ? t("seller.featureActiveUntil", { date: formatDate(doc.featured_until) })
                            : t("seller.featureInactive")}
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        onClick={() => requestFeature(doc)}
                        disabled={featuringId === doc.id}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {featuringId === doc.id
                          ? t("seller.featureProcessing")
                          : active
                            ? t("seller.featureExtend", { cost: featuredCostCredits })
                            : t("seller.featureAction", { cost: featuredCostCredits })}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Demande de retrait */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-700 dark:bg-slate-900">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <Banknote className="h-4 w-4 text-teal-700 dark:text-teal-300" aria-hidden="true" />
                  {t("seller.payoutTitle")}
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("seller.payoutDesc")}</p>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {t("seller.availableBalance")} : <span className="font-semibold text-slate-900 dark:text-slate-100">{formatAmount(availableBalance)}</span>
                  {minPayout > 0 && <> · {t("seller.minPayoutHint", { amount: formatAmount(minPayout) })}</>}
                  {maxPayout > 0 && <> · {t("seller.maxPayoutHint", { amount: formatAmount(maxPayout) })}</>}
                </p>
                {payoutDelayHours > 0 && (
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {t("seller.payoutDelayHint", { hours: payoutDelayHours })}
                  </p>
                )}
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {networkLabel} · <span className="font-mono">{seller?.msisdn}</span>
                </p>
                {hasPendingPayout && (
                  <p className="mt-3 inline-flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                    <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {pendingPayout
                      ? t("seller.payoutPendingNotice", { amount: formatAmount(pendingPayout.amount) })
                      : t("seller.payoutPendingBlocked")}
                  </p>
                )}
              </div>
              <div className="w-full sm:max-w-sm">
                <div className="flex gap-2">
                  <Input
                    value={amount}
                    onChange={(event) => { setAmount(event.target.value); setFieldErrors((x) => ({ ...x, amount: "" })); }}
                    placeholder={minPayout > 0 ? t("seller.payoutAmountMin", { min: minPayout }) : t("seller.payoutAmount")}
                    inputMode="numeric"
                    max={availableBalance}
                    disabled={hasPendingPayout}
                    aria-invalid={Boolean(fieldErrors.amount)}
                    aria-describedby={fieldErrors.amount ? "seller-amount-error" : undefined}
                  />
                  <Button onClick={requestPayout} disabled={requesting || hasPendingPayout}>
                    {requesting ? t("seller.payoutRequesting") : t("seller.payoutRequest")}
                  </Button>
                </div>
                <SpamProtection {...payoutSpamGuard.spamProps} />
                <FieldError id="seller-amount-error" message={fieldErrors.amount} />
              </div>
            </div>
          </section>

          {/* Historiques */}
          <div className="grid gap-3 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-700 dark:bg-slate-900">
              <h2 className="flex items-center justify-between gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t("seller.recentSales")}
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {completedSales.length}
                </span>
              </h2>
              {completedSales.length === 0 ? (
                <p className="mt-3 rounded-xl border border-dashed border-slate-200 px-3 py-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  {t("seller.noSales")}
                </p>
              ) : (
                <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                  {completedSales.map((sale) => (
                    <li key={sale.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{formatDocumentTitle(sale.title, t)}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{formatDate(sale.paid_at || sale.created_at)}</p>
                      </div>
                      <span className="shrink-0 text-sm font-semibold text-teal-700 dark:text-teal-300">
                        +{formatAmount(sale.seller_share_xof)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-700 dark:bg-slate-900">
              <h2 className="flex items-center justify-between gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t("seller.recentPayouts")}
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {payouts.length}
                </span>
              </h2>
              {payouts.length === 0 ? (
                <p className="mt-3 rounded-xl border border-dashed border-slate-200 px-3 py-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  {t("seller.noPayouts")}
                </p>
              ) : (
                <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                  {payouts.map((payout) => {
                    const meta = PAYOUT_STATUS[payout.status];
                    return (
                      <li key={payout.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div>
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{formatAmount(payout.amount)}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">{formatDate(payout.paid_at || payout.created_at)}</p>
                        </div>
                        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${meta ? meta.tone : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}>
                          {meta ? t(meta.labelKey) : payout.status}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </>
      )}

      {seller && isApproved && (
        <p className="flex items-center gap-2 text-xs text-slate-400 dark:text-slate-500">
          <Coins className="h-3.5 w-3.5" aria-hidden="true" />
          {commissionRate > 0
            ? t("seller.footerNoteWithRate", { rate: Math.round(commissionRate * 100) })
            : t("seller.footerNote")}
        </p>
      )}
    </div>
  );
}
