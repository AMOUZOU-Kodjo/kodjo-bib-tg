import { useState } from "react";
import { register } from "../api/auth";
import { useNavigate, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { Eye, EyeOff, Lock, Mail, User, UserPlus, BookOpen, Store } from "lucide-react";
import { Spinner, SpamProtection, useSpamProtection } from "../components/ui";
import { useSiteSettings } from "../context/SiteSettingsContext";
import AuthLayout, { AuthConsent, authErrorClass, authInputClass, authLabelClass } from "../components/layout/AuthLayout";
import useSeo from "../hooks/useSeo";
import { applyServerFieldErrors, isEmail } from "../utils/validation";

export default function Register() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [accountType, setAccountType] = useState("user");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const spamGuard = useSpamProtection();
  const navigate = useNavigate();
  const { allowRegistrations, googleEnabled } = useSiteSettings();
  const { t } = useTranslation();
  useSeo({ title: t("auth.seoRegisterTitle"), description: t("auth.seoRegisterDesc"), noIndex: true });

  const submit = async (e) => {
    e.preventDefault();
    setFormError("");
    const nextErrors = {};
    if (displayName.trim().length < 2) nextErrors.displayName = t("auth.nameError");
    if (!email.trim()) nextErrors.email = t("auth.emailRequired");
    else if (!isEmail(email)) nextErrors.email = t("common.invalidEmail");
    if (!password) nextErrors.password = t("auth.passwordRequired");
    else if (password.length < 8) nextErrors.password = t("auth.passwordError");
    if (!confirmPassword) nextErrors.confirmPassword = t("common.requiredField");
    else if (password !== confirmPassword) nextErrors.confirmPassword = t("auth.passwordMismatch");
    if (!consent) nextErrors.consent = t("auth.consentRequired");
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setLoading(true);
    try {
      const res = await register({ email, password, displayName, accountType, ...spamGuard.spam });
      const emailSent = res.data.emailSent !== false;
      if (emailSent) {
        toast.success(t("auth.registerSuccess"));
      } else {
        toast.error(res.data.message || t("auth.registerEmailFail"));
      }
      navigate("/verify-email", { state: { email, emailSent } });
    } catch (err) {
      const mapped = applyServerFieldErrors(err, setFieldErrors);
      setFormError(mapped ? "" : err.response?.data?.error?.message || t("auth.registerError"));
      spamGuard.reset();
    } finally {
      setLoading(false);
    }
  };

  if (!allowRegistrations) {
    return (
      <AuthLayout>
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300">
            <Lock className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {t("auth.registerClosedTitle")}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            {t("auth.registerClosedDesc")}
          </p>
          <Link
            to="/login"
            className="mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-teal-700 px-4 text-sm font-medium text-white transition-colors hover:bg-teal-800"
          >
            {t("auth.backToLogin")}
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-400">
          {t("auth.registerEyebrow")}
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
          {t("auth.registerTitle")}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          {t("auth.registerSubtitle")}
        </p>
      </div>

      <form onSubmit={submit} className="mt-5 space-y-3.5" noValidate>
        {formError && (
          <div
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-300"
            role="alert"
          >
            {formError}
          </div>
        )}

        <fieldset>
          <legend className={authLabelClass}>{t("auth.accountTypeLabel")}</legend>
          <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {[
              { value: "user", icon: BookOpen, label: t("auth.accountTypeUser"), desc: t("auth.accountTypeUserDesc") },
              { value: "seller", icon: Store, label: t("auth.accountTypeSeller"), desc: t("auth.accountTypeSellerDesc") }
            ].map((option) => {
              const Icon = option.icon;
              const selected = accountType === option.value;
              return (
                <label
                  key={option.value}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors ${
                    selected
                      ? "border-teal-600 bg-teal-50/70 ring-1 ring-teal-600/20 dark:border-teal-400 dark:bg-teal-950/30"
                      : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600"
                  }`}
                >
                  <input
                    type="radio"
                    name="accountType"
                    value={option.value}
                    checked={selected}
                    onChange={() => {
                      setAccountType(option.value);
                      setFieldErrors((x) => ({ ...x, accountType: "" }));
                      setFormError("");
                    }}
                    className="sr-only"
                  />
                  <span
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      selected
                        ? "bg-teal-700 text-white"
                        : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                    }`}
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-slate-900 dark:text-white">{option.label}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-slate-500 dark:text-slate-400">{option.desc}</span>
                  </span>
                </label>
              );
            })}
          </div>
          {fieldErrors.accountType && (
            <p role="alert" className={authErrorClass}>{fieldErrors.accountType}</p>
          )}
          {accountType === "seller" && (
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {t("auth.accountTypeSellerNote")}
            </p>
          )}
        </fieldset>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="register-name" className={authLabelClass}>{t("auth.name")}</label>
            <div className="relative mt-1.5">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
              <input
                id="register-name"
                autoComplete="name"
                placeholder={t("auth.namePlaceholder")}
                value={displayName}
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  setFieldErrors((x) => ({ ...x, displayName: "" }));
                  setFormError("");
                }}
                className={`${authInputClass} pl-9`}
                aria-invalid={Boolean(fieldErrors.displayName)}
                aria-describedby={fieldErrors.displayName ? "register-name-error" : undefined}
              />
            </div>
            {fieldErrors.displayName && (
              <p id="register-name-error" role="alert" className={authErrorClass}>{fieldErrors.displayName}</p>
            )}
          </div>

          <div>
            <label htmlFor="register-email" className={authLabelClass}>{t("auth.email")}</label>
            <div className="relative mt-1.5">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
              <input
                id="register-email"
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
                aria-describedby={fieldErrors.email ? "register-email-error" : undefined}
              />
            </div>
            {fieldErrors.email && (
              <p id="register-email-error" role="alert" className={authErrorClass}>{fieldErrors.email}</p>
            )}
          </div>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="register-password" className={authLabelClass}>{t("auth.password")}</label>
            <div className="relative mt-1.5">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
              <input
                id="register-password"
                type={showPassword ? "text" : "password"}
                placeholder={t("auth.passwordMin")}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setFieldErrors((x) => ({ ...x, password: "", confirmPassword: "" }));
                  setFormError("");
                }}
                className={`${authInputClass} pl-9 pr-12`}
                autoComplete="new-password"
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={fieldErrors.password ? "register-password-error" : undefined}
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
              <p id="register-password-error" role="alert" className={authErrorClass}>{fieldErrors.password}</p>
            )}
          </div>

          <div>
            <label htmlFor="register-confirm" className={authLabelClass}>{t("auth.confirmPassword")}</label>
            <div className="relative mt-1.5">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
              <input
                id="register-confirm"
                type={showConfirmPassword ? "text" : "password"}
                placeholder={t("auth.confirmPlaceholder")}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  setFieldErrors((x) => ({ ...x, confirmPassword: "" }));
                  setFormError("");
                }}
                className={`${authInputClass} pl-9 pr-12`}
                autoComplete="new-password"
                aria-invalid={Boolean(fieldErrors.confirmPassword)}
                aria-describedby={fieldErrors.confirmPassword ? "register-confirm-error" : undefined}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((value) => !value)}
                className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label={showConfirmPassword ? t("auth.hidePassword") : t("auth.showPassword")}
              >
                {showConfirmPassword ? <EyeOff className="h-4 w-4" strokeWidth={1.75} /> : <Eye className="h-4 w-4" strokeWidth={1.75} />}
              </button>
            </div>
            {fieldErrors.confirmPassword && (
              <p id="register-confirm-error" role="alert" className={authErrorClass}>{fieldErrors.confirmPassword}</p>
            )}
          </div>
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
              {t("auth.registering")}
            </>
          ) : (
            <>
              <UserPlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {t("auth.registerBtn")}
            </>
          )}
        </button>
      </form>

      {googleEnabled && (
        <>
          <div className="my-3.5 flex items-center gap-3">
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

      <p className="mt-4 text-center text-sm text-slate-600 dark:text-slate-400">
        {t("auth.haveAccount")}{" "}
        <Link
          to="/login"
          className="font-medium text-teal-700 transition-colors hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300"
        >
          {t("auth.loginBtn")}
        </Link>
      </p>
    </AuthLayout>
  );
}
