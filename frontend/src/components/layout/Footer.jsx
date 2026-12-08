import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronDown, Cookie, Heart, Mail } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useSiteSettings } from "../../context/SiteSettingsContext";
import { SALES_ENABLED } from "../../config/features";
import { APP_VERSION, BUILD_ID } from "../../config/version";
import InstallPWA from "./InstallPWA";
import SocialLinks from "./SocialLinks";

const linkClass =
  "inline-flex min-h-9 items-center py-1 font-sans text-[15px] font-semibold leading-snug text-white/85 transition-colors duration-200 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300 focus-visible:ring-offset-2 focus-visible:ring-offset-teal-800 dark:focus-visible:ring-offset-teal-950";
const headingClass =
  "font-sans text-base font-bold uppercase tracking-[0.12em] text-white/80";

function FooterLink({ to, children }) {
  return (
    <Link to={to} className={linkClass}>
      {children}
    </Link>
  );
}

function SectionTitle({ label, controls, open, onToggle }) {
  return (
    <h3 className={headingClass}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={controls}
        onClick={onToggle}
        className="flex min-h-11 w-full items-center justify-center gap-1.5 uppercase sm:hidden"
      >
        {label}
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>
      <span className="hidden sm:inline">{label}</span>
    </h3>
  );
}

export default function Footer() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { siteName, siteTagline, allowRegistrations, contactEmail } = useSiteSettings();
  const [openSections, setOpenSections] = useState({});
  const toggleSection = (key) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };
  const reopenCookies = () => {
    window.dispatchEvent(new Event("open-cookie-consent"));
  };

  return (
    <footer className="mt-20 border-t border-white/10 bg-teal-800 font-sans text-white dark:border-white/5 dark:bg-teal-950 dark:text-teal-200">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-14">
        <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 sm:gap-x-8 sm:gap-y-10 lg:grid-cols-12">
          <div className="col-span-1 text-center sm:col-span-2 sm:text-left lg:col-span-4">
            <Link to="/" className="inline-flex items-center gap-3">
              <img
                src="/logo-96.webp"
                alt=""
                width="96"
                height="92"
                className="h-11 w-auto shrink-0 rounded-xl object-contain ring-1 ring-white/15 sm:h-12"
              />
              <span className="font-sans text-3xl font-semibold leading-none tracking-[0.02em] text-white sm:text-4xl">
                {siteName}
              </span>
            </Link>
            <p className="mx-auto mt-4 max-w-sm text-sm leading-relaxed text-white/70 sm:mx-0">
              {siteTagline || t("footer.tagline")}
            </p>
            <p className="mt-4 flex items-center justify-center gap-1.5 text-sm text-white/70 sm:justify-start">
              {t("footer.madeWith")} <Heart className="h-4 w-4 text-rose-300 fill-rose-300/30" /> {t("footer.forCommunity")}
            </p>

            {contactEmail && (
              <a
                href={`mailto:${contactEmail}`}
                className="mt-5 inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-2 text-[15px] font-medium text-white/85 transition-colors hover:border-teal-400/40 hover:bg-teal-400/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300 focus-visible:ring-offset-2 focus-visible:ring-offset-teal-800 dark:focus-visible:ring-offset-teal-950"
              >
                <Mail className="h-4 w-4 shrink-0" />
                <span className="truncate">{contactEmail}</span>
              </a>
            )}

            <div className="mt-6">
              <p className={headingClass}>{t("footer.followUs")}</p>
              <SocialLinks className="mt-3 justify-center sm:justify-start" />
            </div>
            <div className="mt-4">
              <InstallPWA />
            </div>
          </div>

          <nav className="col-span-1 border-t border-white/10 pt-2 text-center sm:border-0 sm:pt-0 sm:text-left lg:col-span-2 lg:col-start-6" aria-label={t("footer.navigation")}>
            <SectionTitle
              label={t("footer.navigation")}
              controls="footer-nav-links"
              open={Boolean(openSections.nav)}
              onToggle={() => toggleSection("nav")}
            />
            <ul id="footer-nav-links" className={`${openSections.nav ? "block" : "hidden sm:block"} mt-1 pb-2 sm:mt-3 sm:pb-0`}>
              <li><FooterLink to="/">{t("footer.home")}</FooterLink></li>
              <li><FooterLink to="/documents">{t("footer.catalog")}</FooterLink></li>
              <li><FooterLink to="/actualites">{t("nav.news")}</FooterLink></li>
              {SALES_ENABLED && <li><FooterLink to="/en-vente">{t("nav.onSale")}</FooterLink></li>}
              <li><FooterLink to={SALES_ENABLED ? "/vendre" : "/upload"}>{SALES_ENABLED ? t("nav.sellDoc") : t("footer.upload")}</FooterLink></li>
            </ul>
          </nav>

          <nav className="col-span-1 border-t border-white/10 pt-2 text-center sm:border-0 sm:pt-0 sm:text-left lg:col-span-2" aria-label={t("footer.account")}>
            <SectionTitle
              label={t("footer.account")}
              controls="footer-account-links"
              open={Boolean(openSections.account)}
              onToggle={() => toggleSection("account")}
            />
            <ul id="footer-account-links" className={`${openSections.account ? "block" : "hidden sm:block"} mt-1 pb-2 sm:mt-3 sm:pb-0`}>
              {user ? (
                <>
                  <li><FooterLink to="/profile">{t("footer.profile")}</FooterLink></li>
                  <li><FooterLink to="/downloads">{t("nav.downloads")}</FooterLink></li>
                  <li><FooterLink to="/favorites">{t("nav.favorites")}</FooterLink></li>
                  <li><FooterLink to="/credits">{t("nav.buyCredits")}</FooterLink></li>
                  {SALES_ENABLED && <li><FooterLink to="/mes-achats">{t("nav.purchases")}</FooterLink></li>}
                  {SALES_ENABLED && <li><FooterLink to="/vendeur">{t("nav.sellerDashboard")}</FooterLink></li>}
                  {user.role === "admin" && <li><FooterLink to="/admin">{t("nav.admin")}</FooterLink></li>}
                </>
              ) : (
                <>
                  <li><FooterLink to="/login">{t("footer.login")}</FooterLink></li>
                  {allowRegistrations && <li><FooterLink to="/register">{t("footer.register")}</FooterLink></li>}
                </>
              )}
            </ul>
          </nav>

          <nav className="col-span-1 border-t border-white/10 pt-2 text-center sm:col-span-2 sm:border-0 sm:pt-0 sm:text-left lg:col-span-3" aria-label={t("footer.legal")}>
            <SectionTitle
              label={t("footer.legal")}
              controls="footer-legal-links"
              open={Boolean(openSections.legal)}
              onToggle={() => toggleSection("legal")}
            />
            <ul
              id="footer-legal-links"
              className={`${openSections.legal ? "grid" : "hidden sm:grid"} mt-1 grid-cols-2 gap-x-4 pb-2 sm:mt-3 sm:max-w-sm sm:pb-0 lg:grid-cols-1`}
            >
              <li><FooterLink to="/a-propos">{t("footer.about")}</FooterLink></li>
              <li><FooterLink to="/contact">{t("footer.contact")}</FooterLink></li>
              <li><FooterLink to="/mentions-legales">{t("footer.legalNotice")}</FooterLink></li>
              <li><FooterLink to="/confidentialite">{t("footer.privacy")}</FooterLink></li>
              <li><FooterLink to="/cgu">{t("footer.terms")}</FooterLink></li>
              <li className="col-span-2 lg:col-span-1">
                <button
                  type="button"
                  onClick={reopenCookies}
                  className={`inline-flex items-center gap-2 ${linkClass}`}
                >
                  <Cookie className="h-4 w-4 shrink-0" />{t("footer.cookies")}
                </button>
              </li>
            </ul>
          </nav>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-6 sm:flex-row">
          <p className="text-center text-sm text-white/70 sm:text-left">
            © {new Date().getFullYear()} <span className="font-semibold text-teal-300">{siteName}</span>. {t("footer.rights")}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-xs text-white/70">
            <span className="font-bold">{t("footer.version", { version: APP_VERSION })}</span>
            <span aria-hidden="true">·</span>
            <span className="font-sans font-bold" title={`Build ${BUILD_ID}`}>{t("footer.build", { id: BUILD_ID })}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
