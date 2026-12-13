import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { applySeller, getSellerDashboard, requestSellerPayout } from "../api/sellers";
import { useTranslation } from "react-i18next";
import { Wallet, Download, Coins, ShieldCheck, Clock, XCircle, ArrowRight, Store } from "lucide-react";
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
  processing: { labelKey: "seller.payoutProcessing", tone: "bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300" },
  paid: { labelKey: "seller.payoutPaid", tone: "bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300" },
  failed: { labelKey: "seller.payoutFailed", tone: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300" },
  cancelled: { labelKey: "seller.payoutCancelled", tone: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300" }
};

export default function SellerDashboard() {
  const { user } = useAuth();
  const { t } = useTranslation();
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

  if (loading) return <div className="p-8 text-center">{t("common.loading")}</div>;
  if (!data) return <div className="p-8 text-center">{t("common.error")}</div>;

  const seller = data.seller;
  const isApproved = seller?.status === "approved";
  const isRejected = seller?.status === "rejected";
  const statusMeta = seller ? STATUS_META[seller.status] : null;
  const StatusIcon = statusMeta?.icon;
  const canApply = (!seller || isRejected) && user?.email_verified;
  const networkLabel = seller?.network === "moov_tg" ? t("seller.networkMoov") : t("seller.networkTogocel");
  const statusLabel = seller?.status === "approved"
    ? t("seller.statusApproved")
    : seller?.status === "rejected"
      ? t("seller.statusRejected")
      : t("seller.statusPending");
  // Filet de sécurité si l'API renvoie encore des commandes non payées :
  // seules les commandes approuvées sont de vraies ventes.
  const completedSales = (data.sales || []).filter((sale) => sale.status === "approved");
  const salesCount = Number(data.salesCount ?? completedSales.length);
  const pendingSales = Number(data.pendingSales || 0);
  const salesTotal = Number(
    data.salesTotal ?? completedSales.reduce((sum, sale) => sum + Number(sale.seller_share_xof || 0), 0)
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t("seller.title")}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("seller.subtitle")}</p>
        </div>
        <Link
          to="/vendre"
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-4 py-2 text-sm font-medium text-teal-700 transition-colors hover:bg-teal-100 dark:border-teal-900/50 dark:bg-teal-950/30 dark:text-teal-300 dark:hover:bg-teal-900/40"
        >
          <Store className="h-4 w-4" />
          {t("seller.sellDocument")}
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {!user?.email_verified && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          <h2 className="font-semibold">{t("seller.verifyEmailTitle")}</h2>
          <p className="mt-1 text-sm">{t("seller.verifyEmailDesc")}</p>
          <Link
            to="/verify-email"
            state={{ email: user?.email }}
            className="mt-3 inline-flex items-center gap-2 rounded-lg bg-amber-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-amber-800"
          >
            {t("seller.verifyEmailAction")}
          </Link>
        </div>
      )}

      {canApply && (
        <form onSubmit={submitApplication} className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800" noValidate>
          <h2 className="text-lg font-semibold">{isRejected ? t("seller.resubmit") : t("seller.onboardingTitle")}</h2>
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
      )}

      {seller && statusMeta && (
        <div className={`rounded-2xl border p-5 ${statusMeta.tone}`}>
          <div className="flex items-start gap-3">
            <StatusIcon className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-semibold">{t(statusMeta.titleKey)}</h2>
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

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
          <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400"><Wallet className="h-4 w-4" /> {t("seller.balance")}</div>
          <div className="mt-2 text-2xl font-bold">{Number(data.balance || 0).toLocaleString("fr-FR")} FCFA</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
          <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400"><Download className="h-4 w-4" /> {t("seller.paidSales")}</div>
          <div className="mt-2 text-2xl font-bold">{salesCount}</div>
          {pendingSales > 0 ? (
            <p className="mt-1 text-xs font-medium text-amber-600 dark:text-amber-400">
              {t("seller.pendingSales", { count: pendingSales })}
            </p>
          ) : (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t("seller.salesRevenue", { amount: salesTotal.toLocaleString("fr-FR") })}
            </p>
          )}
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
          <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400"><Coins className="h-4 w-4" /> {t("seller.payouts")}</div>
          <div className="mt-2 text-2xl font-bold">{data.payouts?.length || 0}</div>
        </div>
      </div>

      {isApproved ? (
        <div className="rounded-xl border p-4 space-y-3 dark:border-slate-700">
          <h2 className="text-lg font-semibold">{t("seller.payoutTitle")}</h2>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input value={amount} onChange={(event) => { setAmount(event.target.value); setFieldErrors((x) => ({ ...x, amount: "" })); }} placeholder={t("seller.payoutAmount")} inputMode="numeric" aria-invalid={Boolean(fieldErrors.amount)} aria-describedby={fieldErrors.amount ? "seller-amount-error" : undefined} />
            <Button onClick={requestPayout} disabled={requesting}>
              {requesting ? t("seller.payoutRequesting") : t("seller.payoutRequest")}
            </Button>
          </div>
          <SpamProtection {...payoutSpamGuard.spamProps} />
          <FieldError id="seller-amount-error" message={fieldErrors.amount} />
        </div>
      ) : seller ? (
        <p className="rounded-xl border border-dashed border-slate-200 p-4 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          {t("seller.payoutUnavailable")}
        </p>
      ) : null}

      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
        <h2 className="mb-2 text-lg font-semibold">{t("seller.recentSales")}</h2>
        <div className="text-sm">
          {completedSales.map((sale) => (
            <div key={sale.id} className="flex items-center justify-between gap-3 border-b border-slate-100 py-2.5 last:border-0 dark:border-slate-700">
              <div className="min-w-0">
                <p className="truncate font-medium text-slate-900 dark:text-slate-100">{formatDocumentTitle(sale.title, t)}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{formatDate(sale.paid_at || sale.created_at)}</p>
              </div>
              <span className="shrink-0 font-semibold text-teal-700 dark:text-teal-300">
                +{Number(sale.seller_share_xof).toLocaleString("fr-FR")} FCFA
              </span>
            </div>
          ))}
          {completedSales.length === 0 && <p className="py-1 text-slate-500 dark:text-slate-400">{t("seller.noSales")}</p>}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
        <h2 className="mb-2 text-lg font-semibold">{t("seller.recentPayouts")}</h2>
        <div className="text-sm">
          {(data.payouts || []).map((payout) => {
            const meta = PAYOUT_STATUS[payout.status];
            return (
              <div key={payout.id} className="flex items-center justify-between gap-3 border-b border-slate-100 py-2.5 last:border-0 dark:border-slate-700">
                <div>
                  <p className="font-medium text-slate-900 dark:text-slate-100">{Number(payout.amount).toLocaleString("fr-FR")} FCFA</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{formatDate(payout.paid_at || payout.created_at)}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${meta ? meta.tone : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}>
                  {meta ? t(meta.labelKey) : payout.status}
                </span>
              </div>
            );
          })}
          {(!data.payouts || data.payouts.length === 0) && <p className="py-1 text-slate-500 dark:text-slate-400">{t("seller.noPayouts")}</p>}
        </div>
      </div>
    </div>
  );
}
