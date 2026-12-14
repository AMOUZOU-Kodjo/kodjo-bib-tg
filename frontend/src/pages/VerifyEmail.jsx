import { useState, useEffect, useRef } from "react";
import { verifyEmail, resendCode } from "../api/auth";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/AuthContext";
import toast from "react-hot-toast";
import { Mail, ArrowLeft, AlertTriangle } from "lucide-react";
import { FieldError, Input, Button, SpamProtection, useSpamProtection } from "../components/ui";
import { Link } from "react-router-dom";
import useSeo from "../hooks/useSeo";
import { applyServerFieldErrors } from "../utils/validation";
import { SALES_ENABLED } from "../config/features";

export default function VerifyEmail() {
  const { t } = useTranslation();
  useSeo({ title: t("auth.seoVerifyTitle"), description: t("auth.seoVerifyDesc"), noIndex: true });
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [fieldErrors, setFieldErrors] = useState({});
  const spamGuard = useSpamProtection();
  const justVerifiedRef = useRef(false);
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const queryEmail = searchParams.get("email")?.trim().toLowerCase() || "";
  const navigate = useNavigate();
  const { user, setUser, loading: authLoading } = useAuth();
  const email = location.state?.email || queryEmail || user?.email || "";
  const emailSent = location.state?.emailSent !== false;

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (authLoading) return;
    if (justVerifiedRef.current) return;
    if (user?.email_verified) {
      navigate("/");
    } else if (!email) {
      navigate("/login");
    }
  }, [authLoading, user, navigate, email]);

  const submit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!email) nextErrors.email = t("auth.missingEmail");
    if (!code.trim()) nextErrors.code = t("auth.missingCode");
    else if (!/^\d{6}$/.test(code.trim())) nextErrors.code = t("common.codeInvalid");
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setLoading(true);
    try {
      const res = await verifyEmail({ email, code, ...spamGuard.spam });
      justVerifiedRef.current = true;
      setUser(res.data.user);
      if (res.data.user?.account_type === "seller" && SALES_ENABLED) {
        toast.success(t("auth.verifySuccessSeller"));
        navigate("/vendeur");
      } else {
        toast.success(t("auth.verifySuccess"));
        navigate("/");
      }
    } catch (err) {
      if (!applyServerFieldErrors(err, setFieldErrors)) {
        toast.error(err.response?.data?.error?.message || t("auth.verifyError"));
      }
      spamGuard.reset();
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    if (!email) return toast.error(t("auth.missingEmail"));
    setResendLoading(true);
    try {
      await resendCode({ email, ...spamGuard.spam });
      setCooldown(60);
      toast.success(t("auth.newCodeSent"));
    } catch (err) {
      if (err.response?.data?.error?.code === "RATE_LIMIT") setCooldown(60);
      toast.error(err.response?.data?.error?.message || t("common.error"));
    } finally {
      spamGuard.reset();
      setResendLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-6 sm:py-10">
      <Link to={user ? "/profile" : "/login"} className="mb-6 inline-flex items-center gap-2 py-1 text-sm text-slate-600 dark:text-slate-400 hover:text-primary-600 dark:hover:text-primary-100">
        <ArrowLeft className="w-4 h-4" />
        {user ? t("auth.backToProfile") : t("auth.backToLogin")}
      </Link>
      <div className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 shadow-sm sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary-50 dark:bg-primary-900/30">
            <Mail className="w-6 h-6 text-primary-600 dark:text-primary-100" />
          </div>
          <h1 className="mb-2 text-xl font-bold text-slate-900 dark:text-slate-100 sm:text-2xl">{t("auth.verifyTitle")}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 sm:text-base">
            {t("auth.verifyDesc")} <span className="font-medium text-slate-900 dark:text-slate-100 break-all">{email || user?.email || t("auth.yourEmail")}</span>
          </p>
        </div>
        {!emailSent && (
          <div className="mb-5 flex items-start gap-3 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 p-4 text-sm text-amber-800 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{t("auth.emailNotSent")}</p>
          </div>
        )}
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">{t("auth.verifyCode")}</label>
            <Input
              value={code}
              onChange={(e) => {
                setCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                setFieldErrors((x) => ({ ...x, code: "" }));
              }}
              placeholder="123456"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              aria-invalid={Boolean(fieldErrors.code)}
              aria-describedby={fieldErrors.code ? "verify-code-error" : undefined}
              className="text-center font-mono text-lg tracking-[0.4em]"
              required
            />
            <FieldError id="verify-code-error" message={fieldErrors.code} />
          </div>
          <SpamProtection {...spamGuard.spamProps} />
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? t("auth.verifying") : t("auth.verifyBtn")}
          </Button>
        </form>
        <div className="text-center mt-4">
          <button onClick={resend} disabled={resendLoading || cooldown > 0} className="text-sm text-primary-600 dark:text-primary-100 hover:text-primary-700 dark:hover:text-primary-100 disabled:opacity-50">
            {resendLoading ? t("auth.resending") : cooldown > 0 ? t("auth.resendIn", { s: cooldown }) : t("auth.noCodeResend")}
          </button>
        </div>
      </div>
    </div>
  );
}
