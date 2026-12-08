import { useEffect, useLayoutEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Cookie } from "lucide-react";
import { getConsent, setConsent } from "../../utils/consent";

export default function CookieConsent() {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(() => !getConsent());

  // Le bandeau statique d'index.html est déjà affiché : on le retire avant la
  // première peinture pour éviter tout doublon pendant l'hydratation.
  useLayoutEffect(() => {
    document.getElementById("cookie-boot")?.remove();
  }, []);

  useEffect(() => {
    const reopen = () => setVisible(true);
    window.addEventListener("open-cookie-consent", reopen);
    return () => window.removeEventListener("open-cookie-consent", reopen);
  }, []);

  const choose = (value) => {
    setConsent(value);
    setVisible(false);
  };

  if (!visible) return null;

  // Styles identiques pour « Accepter » et « Refuser » : même taille, même
  // graisse, même espacement. Seule la couleur diffère, sans hiérarchie
  // visuelle : la CNIL exige que refuser soit aussi simple qu'accepter.
  const buttonBase =
    "inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg px-5 py-2.5 text-sm font-semibold transition-colors active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 sm:flex-none sm:min-w-[140px]";

  return (
    <div
      className="safe-area-bottom fixed inset-x-0 bottom-0 z-[70] px-3 pt-3 sm:px-4 sm:pt-4"
      role="dialog"
      aria-modal="false"
      aria-labelledby="cookie-consent-title"
      aria-describedby="cookie-consent-desc"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-4 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-2xl backdrop-blur-sm dark:border-slate-700 dark:bg-slate-800/95 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 hidden rounded-full bg-teal-50 p-2 text-teal-700 dark:bg-teal-500/10 dark:text-teal-300 sm:inline-flex">
            <Cookie className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            <p id="cookie-consent-title" className="font-semibold text-slate-900 dark:text-slate-100">
              {t("cookies.title")}
            </p>
            <p id="cookie-consent-desc" className="mt-1">
              {t("cookies.message")}{" "}
              <Link
                to="/confidentialite"
                aria-label={t("legal.privacy.title")}
                className="font-medium text-teal-700 underline-offset-2 hover:underline dark:text-teal-300"
              >
                {t("cookies.learnMore")}
              </Link>
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <button type="button" onClick={() => choose("refused")} className={`${buttonBase} border-2 border-teal-700 bg-transparent text-teal-800 hover:bg-teal-50 dark:border-teal-400 dark:text-teal-200 dark:hover:bg-teal-500/10`}>
            {t("cookies.refuse")}
          </button>
          <button type="button" onClick={() => choose("accepted")} className={`${buttonBase} border-2 border-teal-700 bg-teal-700 text-white hover:bg-teal-800 dark:border-teal-500 dark:bg-teal-700 dark:hover:bg-teal-800`}>
            {t("cookies.accept")}
          </button>
        </div>
      </div>
    </div>
  );
}
