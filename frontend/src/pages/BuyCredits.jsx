import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import {
  Check,
  Clock,
  Coins,
  Copy,
  CreditCard,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  XCircle
} from "lucide-react";
import { Card, Button, Input, FieldError, PageBackLink } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useSiteSettings } from "../context/SiteSettingsContext";
import {
  cancelCreditOrder,
  confirmSasPayOtp,
  createCreditOrder,
  createSasPayCheckout,
  createSasPaySoftPay,
  getMyCreditOrders,
  getMyCredits,
  getSasPayPaymentStatus,
  getSasPayRates,
  retrySasPayPayment,
  submitCreditOrder
} from "../api/users";
import { formatDate } from "../utils/format";
import useSeo from "../hooks/useSeo";
import { applyServerFieldErrors } from "../utils/validation";

const statusStyles = {
  awaiting_payment: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300",
  processing: "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300",
  pending: "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300",
  approved: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300",
  rejected: "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300",
  cancelled: "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
};

const statusIcons = {
  awaiting_payment: Clock,
  processing: Loader2,
  pending: Clock,
  approved: Check,
  rejected: XCircle,
  cancelled: XCircle
};

export default function BuyCredits() {
  const { t, i18n } = useTranslation();
  const { user, setUser } = useAuth();
  const { creditPacks, tMoneyNumber, moovNumber, beneficiaryName, refreshSettings } = useSiteSettings();
  const [credits, setCredits] = useState(user?.credits || 0);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedPackId, setSelectedPackId] = useState("");
  const [operator, setOperator] = useState("tmoney");
  const [activeOrder, setActiveOrder] = useState(null);
  const [transactionId, setTransactionId] = useState("");
  const [payerName, setPayerName] = useState(user?.display_name || "");
  const [creating, setCreating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [searchParams] = useSearchParams();
  const [paymentMethod, setPaymentMethod] = useState("saspay");
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [phone, setPhone] = useState("");
  const [prepaymentOtp, setPrepaymentOtp] = useState("");
  const [postOtp, setPostOtp] = useState("");
  const [saspayRates, setSaspayRates] = useState([]);
  const [softpayLoading, setSoftpayLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const pollRef = useRef(null);

  useSeo({
    title: t("creditsPage.title"),
    description: t("creditsPage.seoDesc"),
    noIndex: true
  });

  const packs = Array.isArray(creditPacks) ? creditPacks : [];
  const selectedPack = useMemo(
    () => packs.find((pack) => pack.id === selectedPackId) || packs[0] || null,
    [packs, selectedPackId]
  );
  const number = operator === "tmoney" ? tMoneyNumber : moovNumber;
  const isOnlineOrder = activeOrder?.payment_provider === "saspay";
  const isCheckoutOrder = isOnlineOrder && Boolean(activeOrder.checkout_session_id);
  const isSoftPayOrder = isOnlineOrder && Boolean(activeOrder.saspay_payment_id) && !activeOrder.checkout_session_id;
  const activeRate = saspayRates.find((rate) => rate.network === activeOrder?.saspay_network);
  const selectedRate = saspayRates.find((rate) => rate.network === (operator === "tmoney" ? "togocel" : "moov_tg"));
  const howKeys =
    paymentMethod === "saspay"
      ? ["onlineHow1", "onlineHow2", "onlineHow3"]
      : paymentMethod === "softpay"
        ? ["softpayHow1", "softpayHow2", "softpayHow3", "softpayHow4"]
        : ["how1", "how2", "how3", "how4"];
  const currency = i18n.resolvedLanguage === "en" ? "en-US" : "fr-FR";
  const formatPrice = (value) => `${new Intl.NumberFormat(currency).format(Number(value) || 0)} FCFA`;

  const loadOrders = async () => {
    const [ordersRes, creditsRes] = await Promise.all([getMyCreditOrders(), getMyCredits()]);
    setOrders(ordersRes.data.orders || []);
    setCredits(creditsRes.data.credits || 0);
    setUser((current) => (current
      ? {
        ...current,
        credits: creditsRes.data.credits || 0,
        ...(typeof creditsRes.data.paidCredits === "number" ? { paid_credits: creditsRes.data.paidCredits } : {})
      }
      : current));
    return ordersRes.data.orders || [];
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    loadOrders()
      .then((list) => {
        if (!active) return;
        const returnedId = searchParams.get("order");
        const returned = returnedId
          ? list.find((order) => order.id === returnedId && order.payment_provider === "saspay")
          : null;
        const resumable = returned || list.find((order) =>
          order.payment_provider === "saspay"
            ? ["awaiting_payment", "processing"].includes(order.status) ||
              (Boolean(order.saspay_network) && order.status === "rejected")
            : order.status === "awaiting_payment"
        );
        if (resumable) {
          setActiveOrder(resumable);
          setOperator(resumable.operator);
        }
      })
      .catch(() => {
        if (active) toast.error(t("creditsPage.loadError"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    refreshSettings();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedPackId && packs.length > 0) setSelectedPackId(packs[0].id);
  }, [packs, selectedPackId]);

  useEffect(() => {
    if (!tMoneyNumber && moovNumber) setOperator("moov");
  }, [tMoneyNumber, moovNumber]);

  useEffect(() => {
    if (paymentMethod !== "softpay" && !isSoftPayOrder) return undefined;
    let active = true;
    getSasPayRates()
      .then((response) => {
        if (active) setSaspayRates(response.data.rates || []);
      })
      .catch(() => {
        if (active) toast.error(t("creditsPage.ratesError"));
      });
    return () => {
      active = false;
    };
  }, [paymentMethod, isSoftPayOrder]);

  useEffect(() => {
    if (pollRef.current) clearInterval(pollRef.current);
    const isOnline = activeOrder?.payment_provider === "saspay";
    if (!isOnline || !["awaiting_payment", "processing"].includes(activeOrder.status)) return undefined;
    let active = true;
    const poll = async () => {
      try {
        const response = await getSasPayPaymentStatus(activeOrder.id);
        if (!active) return;
        const updated = response.data.order;
        setActiveOrder(updated);
        await loadOrders();
        if (["approved", "rejected", "cancelled"].includes(updated.status)) {
          toast.success(
            updated.status === "approved"
              ? t("creditsPage.paymentSuccess", { credits: updated.credits })
              : t("creditsPage.paymentFailed")
          );
          if (pollRef.current) clearInterval(pollRef.current);
        }
      } catch {
        if (active) toast.error(t("creditsPage.paymentCheckError"));
      }
    };
    pollRef.current = setInterval(poll, 5000);
    poll();
    return () => {
      active = false;
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [activeOrder?.id, activeOrder?.status, activeOrder?.payment_provider]);

  const copyReference = async () => {
    if (!activeOrder) return;
    try {
      await navigator.clipboard.writeText(activeOrder.reference);
      toast.success(t("creditsPage.referenceCopied"));
    } catch {
      toast.error(t("creditsPage.copyError"));
    }
  };

  const startOrder = async () => {
    const nextErrors = {};
    if (!selectedPack) nextErrors.packId = t("creditsPage.packRequired");
    if (paymentMethod === "manual" && !number) nextErrors.operator = t("creditsPage.operatorUnavailable");
    if (paymentMethod === "softpay" && !phone.trim()) nextErrors.phone = t("creditsPage.phoneRequired");
    else if (paymentMethod === "softpay" && selectedRate?.otpRequired && !prepaymentOtp.trim()) {
      nextErrors.prepaymentOtp = t("creditsPage.otpRequired");
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    let createdOrder = null;
    setCreating(true);
    try {
      if (paymentMethod === "saspay" || paymentMethod === "softpay") {
        if (!user?.email_verified) {
          toast.error(t("creditsPage.verifyForOnline"));
          return;
        }
        createdOrder = (await createCreditOrder({
          packId: selectedPack.id,
          operator,
          paymentProvider: "saspay"
        })).data.order;

        if (paymentMethod === "saspay") {
          const checkout = await createSasPayCheckout(createdOrder.id, { feeChargeMode: "ADD_ON" });
          setActiveOrder(checkout.data.order || createdOrder);
          toast.success(t("creditsPage.checkoutReady"));
          if (checkout.data.checkoutUrl) window.location.assign(checkout.data.checkoutUrl);
        } else {
          const softpay = await createSasPaySoftPay(createdOrder.id, {
            phone,
            operator,
            otp: prepaymentOtp,
            feeChargeMode: "ADD_ON"
          });
          setActiveOrder(softpay.data.order || createdOrder);
          setPhone(softpay.data.order?.customer_phone || phone);
          toast.success(softpay.data.checkoutUrl ? t("creditsPage.softpayRedirect") : t("creditsPage.softpaySent"));
          if (softpay.data.checkoutUrl) window.location.assign(softpay.data.checkoutUrl);
        }
        setTransactionId("");
        setPostOtp("");
        await loadOrders();
      } else {
        const res = await createCreditOrder({ packId: selectedPack.id, operator });
        setActiveOrder(res.data.order);
        setTransactionId("");
        toast.success(t("creditsPage.orderCreated"));
        await loadOrders();
      }
    } catch (err) {
      const details = err.response?.data?.error;
      if (createdOrder && paymentMethod === "softpay") {
        setActiveOrder(createdOrder);
        await loadOrders().catch(() => {});
      }
      if (!applyServerFieldErrors(err, setFieldErrors)) {
        toast.error(details?.message || t("creditsPage.orderError"));
      }
    } finally {
      setCreating(false);
    }
  };

  const refreshPaymentStatus = async () => {
    if (!activeOrder) return;
    setCheckoutLoading(true);
    try {
      const response = await getSasPayPaymentStatus(activeOrder.id);
      setActiveOrder(response.data.order);
      await loadOrders();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("creditsPage.paymentCheckError"));
    } finally {
      setCheckoutLoading(false);
    }
  };

  const resumeOrder = async (order) => {
    setActiveOrder(order);
    setOperator(order.operator);
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (
      order.payment_provider !== "saspay" ||
      !order.checkout_session_id ||
      !["awaiting_payment", "processing"].includes(order.status)
    ) return;
    try {
      const response = await createSasPayCheckout(order.id);
      if (response.data.checkoutUrl) window.location.assign(response.data.checkoutUrl);
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("creditsPage.checkoutError"));
    }
  };

  const resumeSoftPay = async (otp) => {
    if (!activeOrder) return;
    if (!otp.trim()) {
      setFieldErrors({ prepaymentOtp: t("creditsPage.otpRequired") });
      return;
    }
    if (!/^\d{4,8}$/.test(otp.trim())) {
      setFieldErrors({ prepaymentOtp: t("creditsPage.otpInvalid") });
      return;
    }
    setFieldErrors({});
    setSoftpayLoading(true);
    try {
      const response = await createSasPaySoftPay(activeOrder.id, {
        phone: activeOrder.customer_phone || phone,
        operator: activeOrder.operator,
        otp,
        feeChargeMode: "ADD_ON"
      });
      setActiveOrder(response.data.order);
      toast.success(response.data.checkoutUrl ? t("creditsPage.softpayRedirect") : t("creditsPage.softpaySent"));
      await loadOrders();
      if (response.data.checkoutUrl) window.location.assign(response.data.checkoutUrl);
    } catch (err) {
      if (!applyServerFieldErrors(err, setFieldErrors)) {
        toast.error(err.response?.data?.error?.message || t("creditsPage.softpayError"));
      }
    } finally {
      setSoftpayLoading(false);
    }
  };

  const confirmOtp = async (event) => {
    event.preventDefault();
    if (!activeOrder) return;
    if (!postOtp.trim()) {
      setFieldErrors({ postOtp: t("creditsPage.otpRequired") });
      return;
    }
    if (!/^\d{4,8}$/.test(postOtp.trim())) {
      setFieldErrors({ postOtp: t("creditsPage.otpInvalid") });
      return;
    }
    setFieldErrors({});
    setSoftpayLoading(true);
    try {
      const response = await confirmSasPayOtp(activeOrder.id, postOtp);
      setActiveOrder(response.data.order);
      setPostOtp("");
      toast.success(t("creditsPage.otpConfirmed"));
      await loadOrders();
    } catch (err) {
      if (!applyServerFieldErrors(err, setFieldErrors)) {
        toast.error(err.response?.data?.error?.message || t("creditsPage.otpError"));
      }
    } finally {
      setSoftpayLoading(false);
    }
  };

  const retryOnlinePayment = async () => {
    if (!activeOrder) return;
    setSoftpayLoading(true);
    try {
      const response = await retrySasPayPayment(activeOrder.id);
      setActiveOrder(response.data.order);
      toast.success(t("creditsPage.paymentRetried"));
      await loadOrders();
      if (response.data.checkoutUrl) window.location.assign(response.data.checkoutUrl);
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("creditsPage.retryError"));
    } finally {
      setSoftpayLoading(false);
    }
  };

  const confirmPayment = async (event) => {
    event.preventDefault();
    if (!activeOrder) return;
    const nextErrors = {};
    if (!transactionId.trim()) nextErrors.transactionId = t("creditsPage.transactionRequired");
    else if (transactionId.trim().length < 4 || transactionId.trim().length > 80) {
      nextErrors.transactionId = t("creditsPage.transactionInvalid");
    }
    if (payerName.trim().length > 80) nextErrors.payerName = t("creditsPage.payerTooLong");
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setSubmitting(true);
    try {
      const res = await submitCreditOrder(activeOrder.id, { transactionId, payerName });
      setActiveOrder(res.data.order);
      setTransactionId("");
      setFieldErrors({});
      toast.success(t("creditsPage.submitted"));
      await loadOrders();
    } catch (err) {
      if (!applyServerFieldErrors(err, setFieldErrors)) {
        toast.error(err.response?.data?.error?.message || t("creditsPage.submitError"));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const cancelActiveOrder = async () => {
    if (!activeOrder) return;
    setCancelling(true);
    try {
      await cancelCreditOrder(activeOrder.id);
      setActiveOrder(null);
      setTransactionId("");
      toast.success(t("creditsPage.orderCancelled"));
      await loadOrders();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("creditsPage.cancelError"));
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl">
      <PageBackLink to="/profile" label={t("creditsPage.backToProfile")} className="mb-3" />
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2.5 text-xl font-bold text-slate-900 dark:text-slate-100 sm:text-3xl">
            <Coins className="h-6 w-6 text-amber-500 sm:h-7 sm:w-7" />
            {t("creditsPage.title")}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600 dark:text-slate-400 sm:mt-2 sm:text-base">
            {t("creditsPage.subtitle")}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-100 bg-amber-50 px-5 py-3 text-center dark:border-amber-500/20 dark:bg-amber-500/10">
          <p className="text-xs font-medium uppercase tracking-wide text-amber-700 dark:text-amber-300">{t("creditsPage.balance")}</p>
          <p className="text-2xl font-bold text-amber-800 dark:text-amber-200">{credits}</p>
        </div>
      </div>

      {loading ? (
        <Card className="flex items-center justify-center gap-3 p-10 text-sm text-slate-500 dark:text-slate-400">
          <RefreshCw className="h-4 w-4 animate-spin" />
          {t("common.loading")}
        </Card>
      ) : activeOrder ? (
        <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <Card className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-teal-700 dark:text-teal-300">{t("creditsPage.paymentStep")}</p>
                <h2 className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">{t("creditsPage.payTitle")}</h2>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[activeOrder.status] || statusStyles.pending}`}>
                {t(`creditsPage.status.${activeOrder.status}`, { defaultValue: activeOrder.status })}
              </span>
            </div>

            <ol className="mt-5 space-y-4">
              <li className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white">1</span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{t("creditsPage.payAmount")}</p>
                  <p className="mt-1 text-2xl font-bold text-teal-700 dark:text-teal-300">{formatPrice(activeOrder.amount)}</p>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    {activeOrder.credits} {t("creditsPage.credits")} · {activeOrder.pack_label}
                  </p>
                </div>
              </li>
              {isOnlineOrder ? (
                <li className="flex gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white">2</span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {isSoftPayOrder ? t("creditsPage.softpayStepTitle") : t("creditsPage.onlineStepTitle")}
                    </p>
                    <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">
                      {isSoftPayOrder ? t("creditsPage.softpayStepDesc") : t("creditsPage.onlineStepDesc")}
                    </p>
                    {isSoftPayOrder && (
                      <p className="mt-2 flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-100">
                        <Smartphone className="h-4 w-4 text-teal-700 dark:text-teal-300" />
                        {activeOrder.saspay_network === "togocel" ? "Togocel Money" : "Moov Money"} · {activeOrder.customer_phone || phone}
                      </p>
                    )}
                    {activeOrder.provider_instructions && (
                      <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                        {activeOrder.provider_instructions}
                      </p>
                    )}
                    {activeOrder.checkout_url && (
                      <a
                        href={activeOrder.checkout_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-3 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800"
                      >
                        <CreditCard className="h-4 w-4" />
                        {t("creditsPage.openCheckout")}
                      </a>
                    )}
                    {activeOrder.provider_status && (
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                        {t(`creditsPage.providerStatus.${activeOrder.provider_status}`, { defaultValue: activeOrder.provider_status })}
                      </p>
                    )}
                  </div>
                </li>
              ) : (
                <>
                  <li className="flex gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white">2</span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{t("creditsPage.sendTo")}</p>
                      <p className="mt-1 flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-slate-100">
                        <Smartphone className="h-4 w-4 text-teal-700 dark:text-teal-300" />
                        {activeOrder.operator === "tmoney" ? "T-Money" : "Moov Money"} · {activeOrder.operator === "tmoney" ? tMoneyNumber : moovNumber}
                      </p>
                      {beneficiaryName && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{beneficiaryName}</p>}
                    </div>
                  </li>
                  <li className="flex gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white">3</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{t("creditsPage.referenceLabel")}</p>
                      <div className="mt-2 flex items-center gap-2 rounded-xl border border-dashed border-teal-300 bg-teal-50/60 px-3 py-2 dark:border-teal-700 dark:bg-teal-500/10">
                        <code className="min-w-0 flex-1 break-all font-mono text-sm font-semibold text-teal-800 dark:text-teal-200">{activeOrder.reference}</code>
                        <button type="button" onClick={copyReference} className="rounded-lg p-1.5 text-teal-700 hover:bg-teal-100 dark:text-teal-300 dark:hover:bg-teal-500/20" aria-label={t("creditsPage.copyReference")}>
                          <Copy className="h-4 w-4" />
                        </button>
                      </div>
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{t("creditsPage.referenceHint")}</p>
                    </div>
                  </li>
                </>
              )}
            </ol>
          </Card>

          <Card className="p-5 sm:p-6">
            {isOnlineOrder ? (
              <div>
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">
                  {activeOrder.status === "approved" ? <Check className="h-6 w-6" /> : ["rejected", "cancelled"].includes(activeOrder.status) ? <XCircle className="h-6 w-6" /> : <Loader2 className="h-6 w-6 animate-spin" />}
                </div>
                <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {t(`creditsPage.state.${activeOrder.status}`, { defaultValue: t("creditsPage.state.pending") })}
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">
                  {activeOrder.status === "approved"
                    ? t("creditsPage.paymentSuccess", { credits: activeOrder.credits })
                    : ["rejected", "cancelled"].includes(activeOrder.status)
                      ? t("creditsPage.paymentFailed")
                      : t("creditsPage.paymentPending")}
                </p>
                {activeOrder.admin_note && (
                  <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600 dark:bg-slate-900/60 dark:text-slate-300">
                    {activeOrder.admin_note}
                  </p>
                )}
                {isSoftPayOrder && !activeOrder.saspay_payment_id && (
                  <form onSubmit={(event) => { event.preventDefault(); resumeSoftPay(prepaymentOtp); }} className="mt-4 space-y-3" noValidate>
                    <label htmlFor="prepayment-otp" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                      {t("creditsPage.prepaymentOtpLabel")}
                    </label>
                    <Input
                      id="prepayment-otp"
                      value={prepaymentOtp}
                      onChange={(event) => {
                        setPrepaymentOtp(event.target.value);
                        setFieldErrors((x) => ({ ...x, prepaymentOtp: "" }));
                      }}
                      placeholder={t("creditsPage.otpPlaceholder")}
                      inputMode="numeric"
                      maxLength={12}
                      aria-invalid={Boolean(fieldErrors.prepaymentOtp)}
                      aria-describedby={fieldErrors.prepaymentOtp ? "prepayment-otp-error" : undefined}
                      required
                    />
                    <FieldError id="prepayment-otp-error" message={fieldErrors.prepaymentOtp} />
                    <Button type="submit" disabled={softpayLoading} className="w-full">
                      {softpayLoading ? t("creditsPage.sendingPayment") : t("creditsPage.resendSoftpay")}
                    </Button>
                  </form>
                )}
                {isSoftPayOrder && activeOrder.saspay_payment_id && ["awaiting_payment", "processing"].includes(activeOrder.status) && (
                  <form onSubmit={confirmOtp} className="mt-4 space-y-3" noValidate>
                    <label htmlFor="post-otp" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                      {t("creditsPage.postOtpLabel")}
                    </label>
                    <Input
                      id="post-otp"
                      value={postOtp}
                      onChange={(event) => {
                        setPostOtp(event.target.value);
                        setFieldErrors((x) => ({ ...x, postOtp: "" }));
                      }}
                      placeholder={t("creditsPage.otpPlaceholder")}
                      inputMode="numeric"
                      pattern="\d{4,8}"
                      minLength={4}
                      maxLength={8}
                      aria-invalid={Boolean(fieldErrors.postOtp)}
                      aria-describedby={fieldErrors.postOtp ? "post-otp-error" : undefined}
                      required
                    />
                    <FieldError id="post-otp-error" message={fieldErrors.postOtp} />
                    <Button type="submit" disabled={softpayLoading} className="w-full">
                      {softpayLoading ? t("creditsPage.confirmingOtp") : t("creditsPage.confirmOtp")}
                    </Button>
                  </form>
                )}
                {isSoftPayOrder && (activeOrder.provider_status === "FAILED" || activeOrder.status === "rejected") && (
                  <button
                    type="button"
                    onClick={retryOnlinePayment}
                    disabled={softpayLoading}
                    className="mt-3 inline-flex w-full items-center justify-center rounded-xl border border-amber-200 px-4 py-2.5 text-sm font-medium text-amber-800 hover:bg-amber-50 disabled:opacity-50 dark:border-amber-700 dark:text-amber-200 dark:hover:bg-amber-500/10"
                  >
                    <RefreshCw className={`mr-2 h-4 w-4 ${softpayLoading ? "animate-spin" : ""}`} />
                    {softpayLoading ? t("creditsPage.retryingPayment") : t("creditsPage.retryPayment")}
                  </button>
                )}
                {activeOrder.checkout_url && ["awaiting_payment", "processing"].includes(activeOrder.status) && (
                  <a
                    href={activeOrder.checkout_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800"
                  >
                    <CreditCard className="mr-2 h-4 w-4" />
                    {t("creditsPage.openCheckout")}
                  </a>
                )}
                {["awaiting_payment", "processing"].includes(activeOrder.status) ? (
                  <div className="mt-3 space-y-2">
                    <button
                      type="button"
                      onClick={refreshPaymentStatus}
                      disabled={checkoutLoading}
                      className="inline-flex w-full items-center justify-center rounded-xl border border-teal-200 px-4 py-2.5 text-sm font-medium text-teal-700 hover:bg-teal-50 disabled:opacity-50 dark:border-teal-800 dark:text-teal-300 dark:hover:bg-teal-500/10"
                    >
                      <RefreshCw className={`mr-2 h-4 w-4 ${checkoutLoading ? "animate-spin" : ""}`} />
                      {checkoutLoading ? t("creditsPage.checkingPayment") : t("creditsPage.checkPayment")}
                    </button>
                    <button
                      type="button"
                      onClick={cancelActiveOrder}
                      disabled={cancelling}
                      className="w-full text-center text-xs font-medium text-red-600 hover:text-red-700 disabled:opacity-50 dark:text-red-400 dark:hover:text-red-300"
                    >
                      {cancelling ? t("creditsPage.cancelling") : t("creditsPage.cancelOrder")}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => { setActiveOrder(null); setTransactionId(""); }}
                    className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800"
                  >
                    {t("creditsPage.newOrder")}
                  </button>
                )}
              </div>
            ) : activeOrder.status === "awaiting_payment" ? (
              <form onSubmit={confirmPayment} className="space-y-4" noValidate>
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{t("creditsPage.confirmTitle")}</h2>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t("creditsPage.confirmDesc")}</p>
                </div>
                <div>
                  <label htmlFor="credit-transaction" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                    {t("creditsPage.transactionLabel")}
                  </label>
                  <Input
                    id="credit-transaction"
                    value={transactionId}
                    onChange={(event) => {
                      setTransactionId(event.target.value);
                      setFieldErrors((x) => ({ ...x, transactionId: "" }));
                    }}
                    placeholder={t("creditsPage.transactionPlaceholder")}
                    minLength={4}
                    maxLength={80}
                    aria-invalid={Boolean(fieldErrors.transactionId)}
                    aria-describedby={fieldErrors.transactionId ? "credit-transaction-error" : undefined}
                    required
                  />
                  <FieldError id="credit-transaction-error" message={fieldErrors.transactionId} />
                </div>
                <div>
                  <label htmlFor="credit-payer" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                    {t("creditsPage.payerLabel")}
                  </label>
                  <Input
                    id="credit-payer"
                    value={payerName}
                    onChange={(event) => {
                      setPayerName(event.target.value);
                      setFieldErrors((x) => ({ ...x, payerName: "" }));
                    }}
                    placeholder={t("creditsPage.payerPlaceholder")}
                    maxLength={80}
                    aria-invalid={Boolean(fieldErrors.payerName)}
                    aria-describedby={fieldErrors.payerName ? "credit-payer-error" : undefined}
                  />
                  <FieldError id="credit-payer-error" message={fieldErrors.payerName} />
                </div>
                <Button type="submit" disabled={submitting} className="w-full">
                  {submitting ? t("creditsPage.submitting") : t("creditsPage.submit")}
                </Button>
                <button
                  type="button"
                  onClick={cancelActiveOrder}
                  disabled={cancelling}
                  className="w-full text-center text-xs font-medium text-red-600 hover:text-red-700 disabled:opacity-50 dark:text-red-400 dark:hover:text-red-300"
                >
                  {cancelling ? t("creditsPage.cancelling") : t("creditsPage.cancelOrder")}
                </button>
              </form>
            ) : (
              <div>
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                  {activeOrder.status === "approved" ? <Check className="h-6 w-6" /> : activeOrder.status === "rejected" ? <XCircle className="h-6 w-6" /> : <Clock className="h-6 w-6" />}
                </div>
                <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {t(`creditsPage.state.${activeOrder.status}`, { defaultValue: t("creditsPage.state.pending") })}
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">
                  {activeOrder.status === "approved"
                    ? t("creditsPage.approvedDesc", { credits: activeOrder.credits })
                    : activeOrder.status === "rejected"
                      ? t("creditsPage.rejectedDesc")
                      : t("creditsPage.pendingDesc")}
                </p>
                {activeOrder.admin_note && (
                  <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600 dark:bg-slate-900/60 dark:text-slate-300">
                    {activeOrder.admin_note}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => { setActiveOrder(null); setTransactionId(""); }}
                  className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800"
                >
                  {t("creditsPage.newOrder")}
                </button>
              </div>
            )}
          </Card>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.35fr_0.65fr]">
          <Card className="p-5 sm:p-6">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{t("creditsPage.choosePack")}</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t("creditsPage.choosePackDesc")}</p>
            {packs.length === 0 ? (
              <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200">
                {t("creditsPage.noPacks")}
              </div>
            ) : (
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {packs.map((pack) => {
                  const active = selectedPack?.id === pack.id;
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      onClick={() => {
                        setSelectedPackId(pack.id);
                        setFieldErrors((x) => ({ ...x, packId: "" }));
                      }}
                      className={`rounded-2xl border p-4 text-left transition ${active
                        ? "border-teal-500 bg-teal-50 ring-2 ring-teal-500/20 dark:border-teal-400 dark:bg-teal-500/10"
                        : "border-slate-200 bg-white hover:border-teal-300 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-teal-700"}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{pack.label}</p>
                          <p className="mt-1 text-2xl font-bold text-teal-700 dark:text-teal-300">
                            {Number(pack.credits) + Number(pack.bonus || 0)}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {t("creditsPage.credits")}
                            {Number(pack.bonus) > 0 && (
                              <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                                +{pack.bonus} {t("creditsPage.bonus")}
                              </span>
                            )}
                          </p>
                        </div>
                        {active && <ShieldCheck className="h-5 w-5 text-teal-700 dark:text-teal-300" />}
                      </div>
                      <p className="mt-3 text-lg font-semibold text-slate-900 dark:text-slate-100">{formatPrice(pack.price)}</p>
                    </button>
                  );
                })}
              </div>
            )}
            <FieldError id="credit-pack-error" message={fieldErrors.packId} />

            <div className="mt-6">
              <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-300">{t("creditsPage.paymentMethodLabel")}</p>
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  { value: "saspay", label: t("creditsPage.checkoutBadge"), icon: CreditCard },
                  { value: "softpay", label: t("creditsPage.softpayBadge"), icon: Smartphone },
                  { value: "manual", label: t("creditsPage.manualBadge"), icon: Clock }
                ].map(({ value, label, icon: Icon }) => {
                  const active = paymentMethod === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => {
                        setPaymentMethod(value);
                        setFieldErrors((x) => ({ ...x, packId: "", operator: "", phone: "" }));
                      }}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-3 text-left text-sm transition ${active
                        ? "border-teal-500 bg-teal-50 font-semibold text-teal-800 dark:border-teal-400 dark:bg-teal-500/10 dark:text-teal-200"
                        : "border-slate-200 text-slate-700 hover:border-teal-300 dark:border-slate-700 dark:text-slate-300"}`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {label}
                    </button>
                  );
                })}
              </div>
              {paymentMethod !== "manual" && !user?.email_verified && (
                <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">{t("creditsPage.verifyForOnline")}</p>
              )}
            </div>

            {paymentMethod !== "saspay" && (
              <div className="mt-6">
                <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-300">{t("creditsPage.operatorLabel")}</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {["tmoney", "moov"].map((value) => {
                    const configured = paymentMethod === "manual" && (value === "tmoney" ? Boolean(tMoneyNumber) : Boolean(moovNumber));
                    const active = operator === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        disabled={configured === false && paymentMethod === "manual"}
                        onClick={() => {
                          setOperator(value);
                          setFieldErrors((x) => ({ ...x, operator: "" }));
                        }}
                        className={`rounded-xl border px-4 py-3 text-left text-sm transition disabled:cursor-not-allowed disabled:opacity-40 ${active
                          ? "border-teal-500 bg-teal-50 font-semibold text-teal-800 dark:border-teal-400 dark:bg-teal-500/10 dark:text-teal-200"
                          : "border-slate-200 text-slate-700 hover:border-teal-300 dark:border-slate-700 dark:text-slate-300"}`}
                      >
                        {value === "tmoney" ? "T-Money / Togocel" : "Moov Money"}
                      </button>
                    );
                  })}
                </div>
                <FieldError id="credit-operator-error" message={fieldErrors.operator} />
              </div>
            )}

            {paymentMethod === "softpay" && (
              <div className="mt-6 space-y-3">
                <div>
                  <label htmlFor="softpay-phone" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                    {t("creditsPage.phoneLabel")}
                  </label>
                  <Input
                    id="softpay-phone"
                    value={phone}
                    onChange={(event) => {
                      setPhone(event.target.value);
                      setFieldErrors((x) => ({ ...x, phone: "" }));
                    }}
                    placeholder={t("creditsPage.phonePlaceholder")}
                    inputMode="tel"
                    maxLength={20}
                    aria-invalid={Boolean(fieldErrors.phone)}
                    aria-describedby={fieldErrors.phone ? "softpay-phone-error" : undefined}
                    required
                  />
                  <FieldError id="softpay-phone-error" message={fieldErrors.phone} />
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("creditsPage.phoneHint")}</p>
                </div>
                {selectedRate?.otpRequired && (
                  <div>
                    <label htmlFor="softpay-prepayment-otp" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                      {t("creditsPage.prepaymentOtpLabel")}
                    </label>
                    <Input
                      id="softpay-prepayment-otp"
                      value={prepaymentOtp}
                      onChange={(event) => {
                        setPrepaymentOtp(event.target.value);
                        setFieldErrors((x) => ({ ...x, prepaymentOtp: "" }));
                      }}
                      placeholder={t("creditsPage.otpPlaceholder")}
                      inputMode="numeric"
                      maxLength={12}
                      aria-invalid={Boolean(fieldErrors.prepaymentOtp)}
                      aria-describedby={fieldErrors.prepaymentOtp ? "softpay-prepayment-otp-error" : undefined}
                      required
                    />
                    <FieldError id="softpay-prepayment-otp-error" message={fieldErrors.prepaymentOtp} />
                    {selectedRate.otpInstructions && (
                      <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">{selectedRate.otpInstructions}</p>
                    )}
                  </div>
                )}
              </div>
            )}

            <Button
              type="button"
              onClick={startOrder}
              disabled={creating}
              className="mt-6 w-full"
            >
              {creating ? t("creditsPage.creating") : t("creditsPage.continue")}
            </Button>
          </Card>

          <Card className="p-5 sm:p-6">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-slate-100">
              <ShieldCheck className="h-5 w-5 text-teal-700 dark:text-teal-300" />
              {t("creditsPage.howItWorks")}
            </h2>
            <ol className="mt-4 space-y-4 text-sm text-slate-600 dark:text-slate-400">
              {howKeys.map((key, index) => (
                <li key={key} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700 dark:bg-slate-700 dark:text-slate-200">{index + 1}</span>
                  <span>{t(`creditsPage.${key}`)}</span>
                </li>
              ))}
            </ol>
            {paymentMethod === "manual" && beneficiaryName && (
              <p className="mt-5 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-900/60 dark:text-slate-400">
                {t("creditsPage.beneficiary", { name: beneficiaryName })}
              </p>
            )}
          </Card>
        </div>
      )}

      <Card className="mt-6 p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-slate-100">
            <Clock className="h-5 w-5 text-teal-700 dark:text-teal-300" />
            {t("creditsPage.history")}
          </h2>
          <Link to="/profile" className="inline-flex min-h-11 items-center text-xs font-medium text-teal-700 hover:underline dark:text-teal-300">
            {t("creditsPage.backToProfile")}
          </Link>
        </div>
        {orders.length === 0 ? (
          <p className="py-6 text-sm text-slate-500 dark:text-slate-400">{t("creditsPage.noOrders")}</p>
        ) : (
          <div className="space-y-2">
            {orders.map((order) => {
              const StatusIcon = statusIcons[order.status] || Clock;
              return (
                <article key={order.id} className="flex flex-col gap-3 rounded-xl border border-slate-100 px-3 py-3 dark:border-slate-700 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${statusStyles[order.status] || statusStyles.pending}`}>
                        <StatusIcon className="h-3 w-3" />
                        {t(`creditsPage.status.${order.status}`, { defaultValue: order.status })}
                      </span>
                      <code className="text-xs text-slate-500 dark:text-slate-400">{order.reference}</code>
                    </div>
                    <p className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                      {order.pack_label} · {order.credits} {t("creditsPage.credits")} · {formatPrice(order.amount)}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {order.payment_provider === "saspay"
                        ? t(order.checkout_session_id ? "creditsPage.checkoutBadge" : "creditsPage.softpayBadge")
                        : order.operator === "tmoney" ? "T-Money" : "Moov Money"}{" "}
                      · {formatDate(order.created_at)}
                    </p>
                    {order.admin_note && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{order.admin_note}</p>}
                  </div>
                  {(order.status === "awaiting_payment" ||
                    (order.payment_provider === "saspay" && order.status === "processing") ||
                    (order.payment_provider === "saspay" && Boolean(order.saspay_network) && order.status === "rejected")) && (
                    <button
                      type="button"
                      onClick={() => resumeOrder(order)}
                      className="shrink-0 rounded-lg border border-teal-200 px-3 py-1.5 text-xs font-medium text-teal-700 hover:bg-teal-50 dark:border-teal-800 dark:text-teal-300 dark:hover:bg-teal-500/10"
                    >
                      {t("creditsPage.resume")}
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
