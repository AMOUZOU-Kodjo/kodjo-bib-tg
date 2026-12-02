import { useState } from "react";
import { login } from "../api/auth";
import { useAuth } from "../context/AuthContext";
import { useSiteSettings } from "../context/SiteSettingsContext";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Eye, EyeOff, Lock, LogIn, Mail } from "lucide-react";
import { Button, Input, Spinner } from "../components/ui";
import useNoIndex from "../hooks/useNoIndex";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const { setUser } = useAuth();
  const { siteName, allowRegistrations } = useSiteSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  useNoIndex();
  const from = location.state?.from
    ? `${location.state.from.pathname || "/"}${location.state.from.search || ""}`
    : "/";

  const submit = async (e) => {
    e.preventDefault();
    setFormError("");
    const nextErrors = {};
    if (!email.trim()) nextErrors.email = t("auth.emailRequired");
    if (!password) nextErrors.password = t("auth.passwordRequired");
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setLoading(true);
    try {
      const res = await login({ email, password });
      setUser(res.data.user);
      navigate(from, { replace: true });
    } catch (err) {
      if (err.response?.data?.error?.code === "EMAIL_NOT_VERIFIED") {
        navigate("/verify-email", { state: { email } });
        return;
      }
      setFormError(err.response?.data?.error?.message || t("auth.loginError"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100dvh-120px)] py-8 items-center justify-center">
      <div className="w-full max-w-md">
        <div className="mb-6 sm:mb-8">
          <div className="mb-2 flex items-center justify-center gap-3">
            <img src="/logo.png" alt="Archivia" className="h-10 w-10 rounded-xl object-contain" />
            <h1 className="text-2xl font-bold text-gray-900 dark:text-slate-100 sm:text-3xl">{t("auth.loginTitle")}</h1>
          </div>
          <p className="text-center text-sm text-gray-600 dark:text-slate-400 sm:text-base">{t("auth.loginSubtitle", { site: siteName })}</p>
        </div>
        <div className="rounded-2xl border border-gray-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 shadow-sm sm:p-8">
          <form onSubmit={submit} className="space-y-6" noValidate>
            {formError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-300" role="alert">
                {formError}
              </div>
            )}
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-2">{t("auth.email")}</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  placeholder={t("auth.emailPlaceholder")}
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setFieldErrors((x) => ({ ...x, email: "" })); setFormError(""); }}
                  className="pl-10"
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
                />
              </div>
              {fieldErrors.email && <p id="login-email-error" className="mt-1 text-sm text-red-600 dark:text-red-300">{fieldErrors.email}</p>}
            </div>
            <div>
              <label htmlFor="login-password" className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-2">{t("auth.password")}</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                <Input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder={t("auth.passwordPlaceholder")}
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setFieldErrors((x) => ({ ...x, password: "" })); setFormError(""); }}
                  className="pl-10 pr-11"
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={fieldErrors.password ? "login-password-error" : undefined}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-gray-400 transition-colors hover:text-gray-700 dark:hover:text-slate-200"
                  aria-label={showPassword ? t("auth.hidePassword") : t("auth.showPassword")}
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
              {fieldErrors.password && <p id="login-password-error" className="mt-1 text-sm text-red-600 dark:text-red-300">{fieldErrors.password}</p>}
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? <><Spinner size="sm" tone="light" />{t("auth.loggingIn")}</> : (
                <>
                  <LogIn className="w-5 h-5" />
                  {t("auth.loginBtn")}
                </>
              )}
            </Button>
          </form>
          <div className="mt-4">
            <a href={(import.meta.env.VITE_API_URL || "http://localhost:4000/api") + "/auth/google"} className="flex w-full items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200">
              <span>G</span> Continuer avec Google
            </a>
          </div>

          <div className="mt-6 text-center space-y-2">
            <Link to="/forgot-password" className="text-sm text-primary-600 dark:text-primary-100 hover:text-primary-700 dark:hover:text-primary-100 font-medium">
              {t("auth.forgot")}
            </Link>
            {allowRegistrations ? (
              <div className="text-sm text-gray-600 dark:text-slate-400">
                {t("auth.noAccount")}{" "}
                <Link to="/register" className="text-primary-600 dark:text-primary-100 hover:text-primary-700 dark:hover:text-primary-100 font-medium">
                  {t("auth.register")}
                </Link>
              </div>
            ) : (
              <p className="text-sm text-gray-600 dark:text-slate-400">
                {t("auth.registerClosed")}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
