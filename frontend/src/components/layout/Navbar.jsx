import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ensureLocale } from "../../i18n";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { useSiteSettings } from "../../context/SiteSettingsContext";
import { logout } from "../../api/auth";
import { SALES_ENABLED } from "../../config/features";
import NotificationBell from "../notifications/NotificationBell";
import {
  DollarSign, Upload, User, LogOut, LogIn, UserPlus, Shield, BookOpen, Mail, Menu, X, Search, Heart, Download, Languages, Coins, Newspaper, ShoppingBag, Receipt, ChevronDown, Store
} from "lucide-react";
import { Moon, Sun } from "lucide-react";

const desktopLink =
  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white";
const mobileLink =
  "flex items-center gap-2.5 rounded-xl px-3 py-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white";
const mobileAccentLink =
  "flex items-center gap-2.5 rounded-xl px-3 py-3 text-sm font-medium transition-colors";

export default function Navbar() {
  const { user, setUser } = useAuth();
  const { siteName, siteTagline, allowRegistrations } = useSiteSettings();
  const { theme, toggleTheme } = useTheme();
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountMenuRef = useRef(null);
  const currentLang = (i18n.resolvedLanguage || i18n.language || "fr").startsWith("en") ? "en" : "fr";
  const isAdminPage = location.pathname.startsWith("/admin");

  useEffect(() => {
    setMenuOpen(false);
    setAccountOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!accountOpen) return undefined;
    const onPointerDown = (event) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target)) setAccountOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") setAccountOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [accountOpen]);

  const closeMenu = () => {
    setMenuOpen(false);
    setAccountOpen(false);
  };

  const handleLogout = async () => {
    closeMenu();
    await logout();
    setUser(null);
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
              </>
            )}
            {user?.email_verified && !isAdminPage && (
              <Link to="/upload" className={desktopLink} title={t("nav.upload")}>
                <Upload className="h-4 w-4 shrink-0" />
                <span className="hidden xl:inline">{t("nav.upload")}</span>
              </Link>
            )}
            {user ? (
              <div ref={accountMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setAccountOpen((open) => !open)}
                  className={desktopLink}
                  title={t("nav.mySpace")}
                  aria-haspopup="menu"
                  aria-expanded={accountOpen}
                >
                  <span className="relative inline-flex shrink-0">
                    <User className="h-4 w-4" />
                    {!user.email_verified && <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white dark:ring-slate-900" />}
                  </span>
                  <span className="hidden 2xl:inline">{t("nav.mySpace")}</span>
                  <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform ${accountOpen ? "rotate-180" : ""}`} />
                </button>
                {accountOpen && (
                  <div role="menu" className="absolute right-0 top-full z-[70] mt-2 w-64 overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-800">
                    <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-700">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{user.name || user.email}</p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t("nav.credits", { count: user.credits })}</p>
                    </div>
                    <div className="p-1.5">
                      {!user.email_verified && (
                        <Link to="/verify-email" state={{ email: user.email }} onClick={closeMenu} className={`${mobileLink} bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/20`} role="menuitem">
                          <Mail className="h-4 w-4 shrink-0" />
                          {t("nav.verifyEmail")}
                        </Link>
                      )}
                      {!isAdminPage && (
                        <>
                          {user.email_verified && SALES_ENABLED && (
                            <Link to="/vendre" onClick={closeMenu} className={mobileLink} role="menuitem">
                              <DollarSign className="h-4 w-4 shrink-0" />
                              {t("nav.sell")}
                            </Link>
                          )}
                          {SALES_ENABLED && (
                            <Link to="/vendeur" onClick={closeMenu} className={mobileLink} role="menuitem">
                              <Store className="h-4 w-4 shrink-0" />
                              {t("nav.sellerDashboard")}
                            </Link>
                          )}
                          <Link to="/favorites" onClick={closeMenu} className={mobileLink} role="menuitem">
                            <Heart className="h-4 w-4 shrink-0" />
                            {t("nav.favorites")}
                          </Link>
                          <Link to="/downloads" onClick={closeMenu} className={mobileLink} role="menuitem">
                            <Download className="h-4 w-4 shrink-0" />
                            {t("nav.downloads")}
                          </Link>
                          {SALES_ENABLED && (
                            <Link to="/mes-achats" onClick={closeMenu} className={mobileLink} role="menuitem">
                              <Receipt className="h-4 w-4 shrink-0" />
                              {t("nav.purchases")}
                            </Link>
                          )}
                          <Link to="/credits" onClick={closeMenu} className={mobileLink} role="menuitem">
                            <Coins className="h-4 w-4 shrink-0" />
                            {t("nav.buyCredits")}
                          </Link>
                        </>
                      )}
                      <Link to="/profile" onClick={closeMenu} className={mobileLink} role="menuitem">
                        <User className="h-4 w-4 shrink-0" />
                        {t("nav.myProfile")}
                        <span className="ml-auto rounded-full bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-700 dark:bg-teal-500/10 dark:text-teal-300">
                          {t("nav.credits", { count: user.credits })}
                        </span>
                      </Link>
                      {user.role === "admin" && (
                        <Link to="/admin" onClick={closeMenu} className={`${mobileAccentLink} bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/20`} role="menuitem">
                          <Shield className="h-4 w-4 shrink-0" />
                          {t("nav.admin")}
                        </Link>
                      )}
                      <button type="button" onClick={handleLogout} className={`${mobileAccentLink} w-full text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10`} role="menuitem">
                        <LogOut className="h-4 w-4 shrink-0" />
                        {t("nav.logout")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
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
            <NotificationBell />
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
                </>
              )}

              {user ? (
                <>
                  {user.role === "admin" && (
                    <Link to="/admin" onClick={closeMenu} className={`${mobileAccentLink} bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/20`}>
                      <Shield className="h-4 w-4 shrink-0" />
                      {t("nav.admin")}
                    </Link>
                  )}

                  {user.email_verified ? (
                    <>
                      {!isAdminPage && (
                        <>
                          <Link to="/upload" onClick={closeMenu} className={mobileLink}>
                            <Upload className="h-4 w-4 shrink-0" />
                            {t("nav.uploadDoc")}
                          </Link>
                          {SALES_ENABLED && (
                            <Link to="/vendre" onClick={closeMenu} className={mobileLink}>
                              <DollarSign className="h-4 w-4 shrink-0" />
                              {t("nav.sellDoc")}
                            </Link>
                          )}
                          {SALES_ENABLED && (
                            <Link to="/vendeur" onClick={closeMenu} className={mobileLink}>
                              <Store className="h-4 w-4 shrink-0" />
                              {t("nav.sellerDashboard")}
                            </Link>
                          )}
                          <Link to="/favorites" onClick={closeMenu} className={mobileLink}>
                            <Heart className="h-4 w-4 shrink-0" />
                            {t("nav.favorites")}
                          </Link>
                          <Link to="/downloads" onClick={closeMenu} className={mobileLink}>
                            <Download className="h-4 w-4 shrink-0" />
                            {t("nav.downloads")}
                          </Link>
                          {SALES_ENABLED && (
                            <Link to="/mes-achats" onClick={closeMenu} className={mobileLink}>
                              <Receipt className="h-4 w-4 shrink-0" />
                              {t("nav.purchases")}
                            </Link>
                          )}
                        </>
                      )}
                      <Link to="/profile" onClick={closeMenu} className={mobileLink}>
                        <User className="h-4 w-4 shrink-0" />
                        {t("nav.myProfile")}
                        <span className="ml-auto rounded-full bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-700 dark:bg-teal-500/10 dark:text-teal-300">
                          {t("nav.credits", { count: user.credits })}
                        </span>
                      </Link>
                      {!isAdminPage && (
                        <Link to="/credits" onClick={closeMenu} className={mobileLink}>
                          <Coins className="h-4 w-4 shrink-0" />
                          {t("nav.buyCredits")}
                        </Link>
                      )}
                    </>
                  ) : (
                    <>
                      <Link to="/verify-email" state={{ email: user.email }} onClick={closeMenu} className={`${mobileAccentLink} bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/20`}>
                        <Mail className="h-4 w-4 shrink-0" />
                        {t("nav.verifyEmail")}
                      </Link>
                      {!isAdminPage && (
                        <>
                          <Link to="/favorites" onClick={closeMenu} className={mobileLink}>
                            <Heart className="h-4 w-4 shrink-0" />
                            {t("nav.favorites")}
                          </Link>
                          <Link to="/downloads" onClick={closeMenu} className={mobileLink}>
                            <Download className="h-4 w-4 shrink-0" />
                            {t("nav.downloads")}
                          </Link>
                          {SALES_ENABLED && (
                            <Link to="/mes-achats" onClick={closeMenu} className={mobileLink}>
                              <Receipt className="h-4 w-4 shrink-0" />
                              {t("nav.purchases")}
                            </Link>
                          )}
                          {SALES_ENABLED && (
                            <Link to="/vendeur" onClick={closeMenu} className={mobileLink}>
                              <Store className="h-4 w-4 shrink-0" />
                              {t("nav.sellerDashboard")}
                            </Link>
                          )}
                        </>
                      )}
                      <Link to="/profile" onClick={closeMenu} className={mobileLink}>
                        <User className="h-4 w-4 shrink-0" />
                        {t("nav.myProfile")}
                      </Link>
                      {!isAdminPage && (
                        <Link to="/credits" onClick={closeMenu} className={mobileLink}>
                          <Coins className="h-4 w-4 shrink-0" />
                          {t("nav.buyCredits")}
                        </Link>
                      )}
                    </>
                  )}

                  <button onClick={handleLogout} className={`${mobileAccentLink} text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10`}>
                    <LogOut className="h-4 w-4 shrink-0" />
                    {t("nav.logout")}
                  </button>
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