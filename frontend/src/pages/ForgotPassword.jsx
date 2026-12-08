import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { forgotPassword } from "../api/auth";
import { ArrowLeft, CheckCircle2, Mail } from "lucide-react";
import toast from "react-hot-toast";
import AuthLayout, { authErrorClass, authInputClass, authLabelClass } from "../components/layout/AuthLayout";
import { FieldError, Spinner, SpamProtection, useSpamProtection } from "../components/ui";
import useSeo from "../hooks/useSeo";
import { applyServerFieldErrors, isEmail } from "../utils/validation";

export default function ForgotPassword() {
  const { t } = useTranslation();
  useSeo({ title: t("auth.seoForgotTitle"), description: t("auth.seoForgotDesc"), noIndex: true });
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const spamGuard = useSpamProtection();
  const navigate = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!email.trim()) nextErrors.email = t("auth.missingEmail");
    else if (!isEmail(email)) nextErrors.email = t("common.invalidEmail");
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setLoading(true);
    try {
      await forgotPassword({ email, ...spamGuard.spam });
      setSent(true);
      toast.success(t("auth.codeSentIfExists"));
    } catch (err) {
      if (!applyServerFieldErrors(err, setFieldErrors)) {
        toast.error(err.response?.data?.error?.message || t("common.error"));
      }
      spamGuard.reset();
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-400">
          {t("auth.forgotEyebrow")}
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
          {sent ? t("auth.codeSentTitle") : t("auth.forgotTitle")}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          {sent ? t("auth.checkInbox") : t("auth.forgotDesc")}
        </p>
      </div>

      {!sent ? (
        <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
          <div>
            <label htmlFor="forgot-email" className={authLabelClass}>{t("auth.email")}</label>
            <div className="relative mt-1.5">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
              <input
                id="forgot-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setFieldErrors((x) => ({ ...x, email: "" }));
                }}
                placeholder={t("auth.emailPlaceholder")}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? "forgot-email-error" : undefined}
                className={`${authInputClass} pl-9`}
              />
            </div>
            <FieldError id="forgot-email-error" message={fieldErrors.email} className={authErrorClass} />
          </div>

          <SpamProtection {...spamGuard.spamProps} />

          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? (
              <>
                <Spinner size="sm" tone="light" />
                {t("auth.sending")}
              </>
            ) : (
              <>
                <Mail className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                {t("auth.sendCode")}
              </>
            )}
          </button>
        </form>
      ) : (
        <div className="mt-6 space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-teal-700 dark:text-teal-400" strokeWidth={1.75} aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{t("auth.forgotSentDesc")}</p>
              <p className="mt-1 truncate text-sm text-slate-600 dark:text-slate-400">{email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate("/reset-password", { state: { email } })}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-teal-800"
          >
            {t("auth.enterCode")}
          </button>
          <button
            type="button"
            onClick={() => {
              spamGuard.reset();
              setSent(false);
            }}
            className="w-full text-center text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
          >
            {t("auth.resendCode")}
          </button>
        </div>
      )}

      <Link
        to="/login"
          className="mt-6 inline-flex min-h-11 items-center gap-2 py-1 text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        {t("auth.backToLogin")}
      </Link>
    </AuthLayout>
  );
}
