import { useState } from "react";
import { login } from "../api/auth";
import { useAuth } from "../context/AuthContext";
import { useSiteSettings } from "../context/SiteSettingsContext";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Eye, EyeOff, Lock, LogIn, Mail } from "lucide-react";
import { Spinner, SpamProtection, useSpamProtection } from "../components/ui";
import AuthLayout, { AuthConsent, authErrorClass, authInputClass, authLabelClass } from "../components/layout/AuthLayout";
import useSeo from "../hooks/useSeo";
import { applyServerFieldErrors, isEmail } from "../utils/validation";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const spamGuard = useSpamProtection();
  const { setUser } = useAuth();
  const { siteName, allowRegistrations, googleEnabled } = useSiteSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  useSeo({ title: t("auth.seoLoginTitle"), description: t("auth.seoLoginDesc"), noIndex: true });
  const from = location.state?.from
    ? `${location.state.from.pathname || "/"}${location.state.from.search || ""}`
    : "/";

  const submit = async (e) => {
    e.preventDefault();
    setFormError("");
    const nextErrors = {};
    if (!email.trim()) nextErrors.email = t("auth.emailRequired");
    else if (!isEmail(email)) nextErrors.email = t("common.invalidEmail");
    if (!password) nextErrors.password = t("auth.passwordRequired");
    if (!consent) nextErrors.consent = t("auth.consentRequired");
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setLoading(true);
    try {
      const res = await login({ email, password, ...spamGuard.spam });
      setUser(res.data.user);
      navigate(from, { replace: true });
    } catch (err) {
      if (err.response?.data?.error?.code === "EMAIL_NOT_VERIFIED") {
        navigate("/verify-email", { state: { email } });
        return;
      }
      const mapped = applyServerFieldErrors(err, setFieldErrors);
      setFormError(mapped ? "" : err.response?.data?.error?.message || t("auth.loginError"));
      spamGuard.reset();
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-400">
          {t("auth.loginEyebrow")}
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
          {t("auth.loginTitle")}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          {t("auth.loginSubtitle", { site: siteName })}
        </p>
      </div>

      <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
        {formError && (
          <div
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-300"
            role="alert"
          >
            {formError}
          </div>
        )}

        <div>
          <label htmlFor="login-email" className={authLabelClass}>{t("auth.email")}</label>
          <div className="relative mt-1.5">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder={t("auth.emailPlaceholder")}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setFieldErrors((x) => ({ ...x, email: "" }));
                setFormError("");
              }}
              className={`${authInputClass} pl-9`}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
            />
          </div>
          {fieldErrors.email && (
            <p id="login-email-error" role="alert" className={authErrorClass}>{fieldErrors.email}</p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="login-password" className={authLabelClass}>{t("auth.password")}</label>
            <Link
              to="/forgot-password"
              className="inline-flex min-h-11 items-center py-1 text-xs font-medium text-teal-700 transition-colors hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300"
            >
              {t("auth.forgot")}
            </Link>
          </div>
          <div className="relative mt-1.5">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder={t("auth.passwordPlaceholder")}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setFieldErrors((x) => ({ ...x, password: "" }));
                setFormError("");
              }}
              className={`${authInputClass} pl-9 pr-12`}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? "login-password-error" : undefined}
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
          {fieldErrors.password && (
            <p id="login-password-error" role="alert" className={authErrorClass}>{fieldErrors.password}</p>
          )}
        </div>

        <AuthConsent
          checked={consent}
          onChange={(value) => {
            setConsent(value);
            setFieldErrors((x) => ({ ...x, consent: "" }));
          }}
          error={fieldErrors.consent}
        />

        <SpamProtection {...spamGuard.spamProps} />

        <button
          type="submit"
          disabled={loading}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <>
              <Spinner size="sm" tone="light" />
              {t("auth.loggingIn")}
            </>
          ) : (
            <>
              <LogIn className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {t("auth.loginBtn")}
            </>
          )}
        </button>
      </form>

      {googleEnabled && (
        <>
          <div className="my-4 flex items-center gap-3">
            <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            <span className="text-xs font-medium uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">{t("auth.or")}</span>
            <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
          </div>

          <a
            href={(import.meta.env.VITE_API_URL || "http://localhost:4000/api") + "/auth/google"}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <span aria-hidden="true" className="flex h-5 w-5 items-center justify-center rounded-full border border-slate-200 text-xs font-bold text-slate-500 dark:border-slate-600 dark:text-slate-300">G</span>
            {t("auth.continueGoogle")}
          </a>
        </>
      )}

      <p className="mt-5 text-center text-sm text-slate-600 dark:text-slate-400">
        {allowRegistrations ? (
          <>
            {t("auth.noAccount")}{" "}
            <Link
              to="/register"
              className="font-medium text-teal-700 transition-colors hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300"
            >
              {t("auth.register")}
            </Link>
          </>
        ) : (
          t("auth.registerClosed")
        )}
      </p>
    </AuthLayout>
  );
}
