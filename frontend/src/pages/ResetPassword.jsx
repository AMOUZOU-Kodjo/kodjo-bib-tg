import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { resetPassword } from "../api/auth";
import { ArrowLeft, Eye, EyeOff, Hash, KeyRound, Lock, Mail } from "lucide-react";
import toast from "react-hot-toast";
import AuthLayout, { authErrorClass, authInputClass, authLabelClass } from "../components/layout/AuthLayout";
import { FieldError, Spinner, SpamProtection, useSpamProtection } from "../components/ui";
import useSeo from "../hooks/useSeo";
import { applyServerFieldErrors, isEmail } from "../utils/validation";

export default function ResetPassword() {
  const { t } = useTranslation();
  useSeo({ title: t("auth.seoResetTitle"), description: t("auth.seoResetDesc"), noIndex: true });
  const location = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState(location.state?.email || "");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const spamGuard = useSpamProtection();

  const submit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!email.trim()) nextErrors.email = t("auth.emailRequired");
    else if (!isEmail(email)) nextErrors.email = t("common.invalidEmail");
    if (!code.trim()) nextErrors.code = t("auth.missingCode");
    else if (!/^\d{6}$/.test(code.trim())) nextErrors.code = t("common.codeInvalid");
    if (!password) nextErrors.password = t("auth.passwordRequired");
    else if (password.length < 8) nextErrors.password = t("auth.passwordTooShort");
    if (!confirm) nextErrors.confirm = t("common.requiredField");
    else if (password !== confirm) nextErrors.confirm = t("auth.passwordMismatch");
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setLoading(true);
    try {
      await resetPassword({ email, code, password, ...spamGuard.spam });
      toast.success(t("auth.resetSuccess"));
      navigate("/login");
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
          {t("auth.resetEyebrow")}
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
          {t("auth.resetTitle")}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          {t("auth.resetDesc")}
        </p>
      </div>

      <form onSubmit={submit} className="mt-5 space-y-3.5" noValidate>
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="reset-email" className={authLabelClass}>{t("auth.email")}</label>
            <div className="relative mt-1.5">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
              <input
                id="reset-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setFieldErrors((x) => ({ ...x, email: "" }));
                }}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? "reset-email-error" : undefined}
                className={`${authInputClass} pl-9`}
              />
            </div>
            <FieldError id="reset-email-error" message={fieldErrors.email} className={authErrorClass} />
          </div>

          <div>
            <label htmlFor="reset-code" className={authLabelClass}>{t("auth.resetCode")}</label>
            <div className="relative mt-1.5">
              <Hash className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
              <input
                id="reset-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  setFieldErrors((x) => ({ ...x, code: "" }));
                }}
                placeholder={t("auth.resetCodePlaceholder")}
                aria-invalid={Boolean(fieldErrors.code)}
                aria-describedby={fieldErrors.code ? "reset-code-error" : undefined}
                className={`${authInputClass} pl-9`}
              />
            </div>
            <FieldError id="reset-code-error" message={fieldErrors.code} className={authErrorClass} />
          </div>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="reset-password" className={authLabelClass}>{t("auth.newPassword")}</label>
            <div className="relative mt-1.5">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
              <input
                id="reset-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setFieldErrors((x) => ({ ...x, password: "", confirm: "" }));
                }}
                placeholder={t("auth.passwordMin")}
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={fieldErrors.password ? "reset-password-error" : undefined}
                className={`${authInputClass} pl-9 pr-12`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label={showPassword ? t("auth.hidePassword") : t("auth.showPassword")}
              >
                {showPassword ? <EyeOff className="h-4 w-4" strokeWidth={1.75} /> : <Eye className="h-4 w-4" strokeWidth={1.75} />}
              </button>
            </div>
            <FieldError id="reset-password-error" message={fieldErrors.password} className={authErrorClass} />
          </div>

          <div>
            <label htmlFor="reset-confirm" className={authLabelClass}>{t("auth.confirmPassword")}</label>
            <div className="relative mt-1.5">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
              <input
                id="reset-confirm"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => {
                  setConfirm(e.target.value);
                  setFieldErrors((x) => ({ ...x, confirm: "" }));
                }}
                placeholder={t("auth.confirmPlaceholder")}
                aria-invalid={Boolean(fieldErrors.confirm)}
                aria-describedby={fieldErrors.confirm ? "reset-confirm-error" : undefined}
                className={`${authInputClass} pl-9`}
              />
            </div>
            <FieldError id="reset-confirm-error" message={fieldErrors.confirm} className={authErrorClass} />
          </div>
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
              {t("auth.resetting")}
            </>
          ) : (
            <>
              <KeyRound className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {t("auth.resetBtn")}
            </>
          )}
        </button>
      </form>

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
