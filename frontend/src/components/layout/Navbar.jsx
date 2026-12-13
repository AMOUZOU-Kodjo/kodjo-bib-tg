import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ensureLocale } from "../../i18n";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { useSiteSettings } from "../../context/SiteSettingsContext";
import { SALES_ENABLED } from "../../config/features";
import {
  Upload, User, LogIn, UserPlus, BookOpen, Menu, X, Search, Newspaper, ShoppingBag, Languages, Tag
} from "lucide-react";
import { Moon, Sun } from "lucide-react";

const desktopLink =
  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white";
const mobileLink =
  "flex items-center gap-2.5 rounded-xl px-3 py-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white";
const mobileAccentLink =
  "flex items-center gap-2.5 rounded-xl px-3 py-3 text-sm font-medium transition-colors";

export default function Navbar() {
  const { user } = useAuth();
  const { siteName, siteTagline, allowRegistrations } = useSiteSettings();
  const { theme, toggleTheme } = useTheme();
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const currentLang = (i18n.resolvedLanguage || i18n.language || "fr").startsWith("en") ? "en" : "fr";
  const isAdminPage = location.pathname.startsWith("/admin");

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  const closeMenu = () => {
    setMenuOpen(false);
  };

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 border-b border-slate-200/80 bg-white/95 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-white/90 dark:border-slate-700 dark:bg-slate-900/95">
      <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-2 sm:gap-3 py-2.5 sm:py-3">
          <Link to="/" onClick={closeMenu} className="group flex min-h-11 min-w-11 items-center gap-1.5 sm:gap-2.5 flex-shrink-0">
            <img
              src="/logo-96.webp"
              alt={t("common.logoAlt", { siteName })}
              width="96"
              height="92"
              className="h-8 w-auto shrink-0 rounded-lg object-contain shadow-sm ring-1 ring-slate-200 transition group-hover:ring-teal-300 sm:h-9 lg:h-10 dark:ring-slate-700"
            />
            <div className="min-w-0 hidden sm:block">
              <div className="font-sans truncate text-base font-semibold leading-tight tracking-[0.02em] text-slate-900 sm:text-lg lg:text-xl dark:text-white">{siteName}</div>
              <div className="hidden truncate text-xs leading-tight text-slate-500 md:block dark:text-slate-400">{siteTagline}</div>
            </div>
          </Link>

          <div className="hidden items-center gap-0 lg:flex xl:gap-0.5 2xl:gap-1 flex-shrink min-w-0">
            {!isAdminPage && (
              <>
                <Link to="/documents" className={desktopLink}>
                  <BookOpen className="h-4 w-4 shrink-0" />
                  <span>{t("nav.catalog")}</span>
                </Link>
                {SALES_ENABLED && (
                  <Link to="/en-vente" className={desktopLink} title={t("nav.onSale")}>
                    <ShoppingBag className="h-4 w-4 shrink-0" />
                    <span className="hidden xl:inline">{t("nav.onSale")}</span>
                  </Link>
                )}
                <Link to="/actualites" className={desktopLink} title={t("nav.news")}>
                  <Newspaper className="h-4 w-4 shrink-0" />
                  <span className="hidden xl:inline">{t("nav.news")}</span>
                </Link>
                <Link to="/offres" className={desktopLink} title={t("nav.offers")}>
                  <Tag className="h-4 w-4 shrink-0" />
                  <span className="hidden xl:inline">{t("nav.offers")}</span>
                </Link>
              </>
            )}
            {user?.email_verified && !isAdminPage && (
              <Link to="/upload" className={desktopLink} title={t("nav.upload")}>
                <Upload className="h-4 w-4 shrink-0" />
                <span className="hidden xl:inline">{t("nav.upload")}</span>
              </Link>
            )}
            {user ? (
              <Link
                to="/profile"
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-800 transition-colors hover:bg-teal-100 dark:bg-teal-500/10 dark:text-teal-200 dark:hover:bg-teal-500/20"
                title={t("nav.mySpace")}
              >
                <span className="relative inline-flex shrink-0">
                  <User className="h-4 w-4" />
                  {!user.email_verified && <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white dark:ring-slate-900" />}
                </span>
                <span>{t("nav.mySpace")}</span>
              </Link>
            ) : (
              <>
                <Link to="/login" className={desktopLink}>
                  <LogIn className="h-4 w-4 shrink-0" />
                  <span>{t("nav.login")}</span>
                </Link>
                {allowRegistrations && (
                  <Link to="/register" className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800">
                    <UserPlus className="h-4 w-4 shrink-0" />
                    <span>{t("nav.register")}</span>
                  </Link>
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event("open-command-palette"))}
              className="hidden items-center gap-2 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 lg:inline-flex dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              title={t("nav.search")}
              aria-label={t("nav.search")}
            >
              <Search className="h-4 w-4" />
              <span className="hidden 2xl:inline">{t("nav.search")}</span>
              <kbd className="hidden rounded border border-slate-300 px-1 text-[10px] uppercase 2xl:inline dark:border-slate-600">⌘K</kbd>
            </button>
            <button
              type="button"
              onClick={async () => {
                const next = currentLang === "fr" ? "en" : "fr";
                await ensureLocale(next);
                i18n.changeLanguage(next);
              }}
              className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white"
              aria-label={`${t("common.language")} : ${currentLang.toUpperCase()}`}
              title={t("common.language")}
            >
              <Languages className="h-4 w-4" />
              <span>{currentLang.toUpperCase()}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white"
              aria-label={theme === "dark" ? t("common.activateLightTheme") : t("common.activateDarkTheme")}
              title={theme === "dark" ? t("common.lightTheme") : t("common.darkTheme")}
            >
              {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 text-slate-700 transition-colors hover:bg-slate-100 lg:hidden dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
              aria-label={menuOpen ? t("nav.closeMenu") : t("nav.openMenu")}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <div id="mobile-menu" className="max-h-[calc(100dvh-4.5rem)] overflow-y-auto border-t border-slate-200 pb-3 lg:hidden dark:border-slate-700">
            <div className="flex flex-col gap-1 pt-3">
              {!isAdminPage && (
                <>
                  <Link to="/documents" onClick={closeMenu} className={mobileLink}>
                    <BookOpen className="h-4 w-4 shrink-0" />
                    {t("nav.catalog")}
                  </Link>
                  {SALES_ENABLED && (
                    <Link to="/en-vente" onClick={closeMenu} className={mobileLink}>
                      <ShoppingBag className="h-4 w-4 shrink-0" />
                      {t("nav.onSale")}
                    </Link>
                  )}
                  <Link to="/actualites" onClick={closeMenu} className={mobileLink}>
                    <Newspaper className="h-4 w-4 shrink-0" />
                    {t("nav.news")}
                  </Link>
                  <Link to="/offres" onClick={closeMenu} className={mobileLink}>
                    <Tag className="h-4 w-4 shrink-0" />
                    {t("nav.offers")}
                  </Link>
                </>
              )}

              {user ? (
                <>
                  {user.email_verified && !isAdminPage && (
                    <Link to="/upload" onClick={closeMenu} className={mobileLink}>
                      <Upload className="h-4 w-4 shrink-0" />
                      {t("nav.uploadDoc")}
                    </Link>
                  )}
                  <Link
                    to="/profile"
                    onClick={closeMenu}
                    className={`${mobileAccentLink} bg-teal-50 text-teal-800 hover:bg-teal-100 dark:bg-teal-500/10 dark:text-teal-200 dark:hover:bg-teal-500/20`}
                  >
                    <User className="h-4 w-4 shrink-0" />
                    {t("nav.mySpace")}
                    <span className="ml-auto rounded-full bg-teal-100 px-2 py-0.5 text-xs font-semibold text-teal-800 dark:bg-teal-500/20 dark:text-teal-200">
                      {t("nav.credits", { count: user.credits })}
                    </span>
                  </Link>
                </>
              ) : (
                <>
                  <Link to="/login" onClick={closeMenu} className={mobileLink}>
                    <LogIn className="h-4 w-4 shrink-0" />
                    {t("nav.login")}
                  </Link>
                  {allowRegistrations && (
                    <Link to="/register" onClick={closeMenu} className="mt-1 inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800">
                      <UserPlus className="h-4 w-4" />
                      {t("nav.registerFree")}
                    </Link>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </nav>
  );
}