import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Cookie, Heart, Mail, ShieldCheck } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useSiteSettings } from "../../context/SiteSettingsContext";
import { SALES_ENABLED } from "../../config/features";
import { APP_VERSION, BUILD_ID } from "../../config/version";
import InstallPWA from "./InstallPWA";
import SocialLinks from "./SocialLinks";

const linkClass =
  "text-sm text-white/75 transition-colors duration-200 hover:text-white";
const headingClass =
  "text-xs font-semibold uppercase tracking-[0.18em] text-white/50";

function FooterLink({ to, children }) {
  return (
    <Link to={to} className={linkClass}>
      {children}
    </Link>
  );
}

export default function Footer() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { siteName, siteTagline, allowRegistrations, contactEmail } = useSiteSettings();
  const reopenCookies = () => {
    window.dispatchEvent(new Event("open-cookie-consent"));
  };

  return (
    <footer className="mt-20 border-t border-white/10 bg-gradient-to-b from-teal-700 to-teal-800 text-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-14">
        <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-12">
          <div className="sm:col-span-2 lg:col-span-4">
            <Link to="/" className="inline-flex items-center gap-3">
              <img
                src="/logo.png"
                alt={siteName}
                className="h-11 w-auto shrink-0 rounded-xl object-contain ring-1 ring-white/15 sm:h-12"
              />
              <span className="font-sans text-3xl font-semibold leading-none tracking-[0.02em] text-white sm:text-4xl">
                {siteName}
              </span>
            </Link>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/70">
              {siteTagline || t("footer.tagline")}
            </p>
            <p className="mt-4 flex items-center gap-1.5 text-sm text-white/60">
              {t("footer.madeWith")} <Heart className="h-4 w-4 text-rose-300 fill-rose-300/30" /> {t("footer.forCommunity")}
            </p>

            {contactEmail && (
              <a
                href={`mailto:${contactEmail}`}
                className="mt-5 inline-flex max-w-full items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3.5 py-2 text-sm text-white/70 transition-colors hover:border-teal-400/40 hover:bg-teal-400/10 hover:text-white"
              >
                <Mail className="h-4 w-4 shrink-0" />
                <span className="truncate">{contactEmail}</span>
              </a>
            )}

            <div className="mt-6">
              <p className={headingClass}>{t("footer.followUs")}</p>
              <SocialLinks className="mt-3 justify-start" />
            </div>
            <div className="mt-4">
              <InstallPWA />
            </div>
          </div>

          <nav className="lg:col-span-2 lg:col-start-6" aria-label={t("footer.navigation")}>
            <h3 className={headingClass}>{t("footer.navigation")}</h3>
            <ul className="mt-4 space-y-3">
              <li><FooterLink to="/">{t("footer.home")}</FooterLink></li>
              <li><FooterLink to="/documents">{t("footer.catalog")}</FooterLink></li>
              <li><FooterLink to="/actualites">{t("nav.news")}</FooterLink></li>
              {SALES_ENABLED && <li><FooterLink to="/en-vente">{t("nav.onSale")}</FooterLink></li>}
              <li><FooterLink to={SALES_ENABLED ? "/vendre" : "/upload"}>{SALES_ENABLED ? t("nav.sellDoc") : t("footer.upload")}</FooterLink></li>
            </ul>
          </nav>

          <nav className="lg:col-span-2" aria-label={t("footer.account")}>
            <h3 className={headingClass}>{t("footer.account")}</h3>
            <ul className="mt-4 space-y-3">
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

          <nav className="sm:col-span-2 lg:col-span-3" aria-label={t("footer.legal")}>
            <h3 className={headingClass}>{t("footer.legal")}</h3>
            <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:max-w-sm lg:grid-cols-1">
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
                  <Cookie className="h-3.5 w-3.5" />{t("footer.cookies")}
                </button>
              </li>
            </ul>
          </nav>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-6 sm:flex-row">
          <p className="text-center text-sm text-white/60 sm:text-left">
            © {new Date().getFullYear()} <span className="font-semibold text-teal-300">{siteName}</span>. {t("footer.rights")}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-xs text-white/50">
            <span>{t("footer.version", { version: APP_VERSION })}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono" title={`Build ${BUILD_ID}`}>{t("footer.build", { id: BUILD_ID })}</span>
            {SALES_ENABLED && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 font-medium text-white/60">
                <ShieldCheck className="h-3.5 w-3.5 text-teal-300" />
                {t("footer.payments")}
              </span>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
}
