import { Link } from "react-router-dom";
import { Trans, useTranslation } from "react-i18next";
import { ArrowLeft, BookOpen, Search, Users } from "lucide-react";
import { useSiteSettings } from "../../context/SiteSettingsContext";

export const authInputClass =
  "h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900 placeholder:text-slate-400 transition-colors focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 sm:h-10 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500";

export const authLabelClass =
  "block text-xs font-medium text-slate-700 dark:text-slate-300";

export const authErrorClass =
  "mt-1 text-xs text-red-600 dark:text-red-300";

export function AuthConsent({ checked, onChange, error }) {
  return (
    <div>
      <label className="flex cursor-pointer items-start gap-2.5">
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "auth-consent-error" : undefined}
          className="mt-0.5 h-6 w-6 shrink-0 rounded accent-teal-700 sm:h-4 sm:w-4"
        />
        <span className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          <Trans
            i18nKey="auth.consent"
            components={{
              privacy: (
                <Link
                  to="/confidentialite"
                  className="font-medium text-teal-700 underline decoration-teal-700/30 underline-offset-2 transition-colors hover:text-teal-800 dark:text-teal-400 dark:decoration-teal-400/30 dark:hover:text-teal-300"
                />
              ),
              terms: (
                <Link
                  to="/cgu"
                  className="font-medium text-teal-700 underline decoration-teal-700/30 underline-offset-2 transition-colors hover:text-teal-800 dark:text-teal-400 dark:decoration-teal-400/30 dark:hover:text-teal-300"
                />
              )
            }}
          />
        </span>
      </label>
      {error && (
        <p id="auth-consent-error" className="mt-1 text-xs text-red-600 dark:text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}

export default function AuthLayout({ children }) {
  const { t } = useTranslation();
  const { siteName, siteTagline } = useSiteSettings();
  const year = new Date().getFullYear();

  const points = [
    { icon: BookOpen, title: t("auth.panelPoint1Title"), text: t("auth.panelPoint1Text") },
    { icon: Search, title: t("auth.panelPoint2Title"), text: t("auth.panelPoint2Text") },
    { icon: Users, title: t("auth.panelPoint3Title"), text: t("auth.panelPoint3Text") }
  ];

  return (
    <div className="grid h-[100dvh] w-full overflow-hidden bg-white dark:bg-slate-950 lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden border-r border-slate-800 bg-slate-950 lg:flex lg:flex-col lg:justify-between lg:p-10 xl:p-14">
        <Link to="/" className="flex items-center gap-3">
          <img
            src="/logo-96.webp"
            alt=""
            width="96"
            height="92"
            className="h-11 w-11 shrink-0 rounded-xl bg-white object-contain p-1.5 ring-1 ring-white/10"
          />
          <span className="min-w-0">
            <span className="block truncate text-lg font-semibold tracking-tight text-white">{siteName}</span>
            <span className="block truncate text-xs text-slate-400">{siteTagline}</span>
          </span>
        </Link>

        <div className="max-w-md -translate-y-6 py-10 xl:-translate-y-8">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-400">
            {t("auth.panelEyebrow")}
          </p>
          <h2 className="mt-4 text-3xl font-semibold leading-[1.15] tracking-tight text-white xl:text-4xl">
            {t("auth.panelTitle")}
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-slate-400">
            {t("auth.panelText", { siteName })}
          </p>

          <ul className="mt-8 space-y-5">
            {points.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-teal-400">
                  <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-white">{title}</span>
                  <span className="mt-1 block text-sm leading-relaxed text-slate-400">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center justify-between gap-4">
          <Link
            to="/"
            className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-slate-300 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            {t("auth.backHome")}
          </Link>
          <span className="text-xs text-slate-400">© {year} {siteName}</span>
        </div>
      </aside>

      <div className="flex h-full min-h-0 flex-col bg-white dark:bg-slate-950">
        <div className="flex items-center justify-between gap-3 px-4 py-3 lg:hidden">
          <Link to="/" className="flex min-h-11 min-w-0 items-center gap-2">
            <img src="/logo-96.webp" alt="" width="96" height="92" className="h-8 w-8 shrink-0 rounded-lg object-contain" />
            <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{siteName}</span>
          </Link>
          <Link
            to="/"
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            {t("auth.backHome")}
          </Link>
        </div>

        <div className="hidden justify-end px-8 pt-5 lg:flex">
          <Link
            to="/"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-slate-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            {t("auth.backHome")}
          </Link>
        </div>

        <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-4 pb-16 pt-2 sm:px-8 sm:pb-20 lg:pb-24">
          <div className="w-full max-w-md">{children}</div>
        </div>

        <div className="hidden items-center justify-between gap-4 border-t border-slate-200 px-8 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400 lg:flex">
          <span>© {year} {siteName}</span>
          <nav className="flex items-center gap-4">
            <Link to="/confidentialite" className="transition-colors hover:text-slate-900 dark:hover:text-slate-200">
              {t("footer.privacy")}
            </Link>
            <Link to="/cgu" className="transition-colors hover:text-slate-900 dark:hover:text-slate-200">
              {t("footer.terms")}
            </Link>
            <Link to="/mentions-legales" className="transition-colors hover:text-slate-900 dark:hover:text-slate-200">
              {t("footer.legalNotice")}
            </Link>
          </nav>
        </div>
      </div>
    </div>
  );
}
