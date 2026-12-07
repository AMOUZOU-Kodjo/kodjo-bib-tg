import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import fr from "./locales/fr.json";

/*
 * Seul le français est embarqué dans le bundle initial (~27 Ko gzip en moins).
 * L'anglais est chargé à la demande : avant le premier rendu pour un visiteur
 * anglophone, ou au moment du changement de langue.
 */
const loadedLocales = new Set(["fr"]);

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      fr: { translation: fr }
    },
    fallbackLng: "fr",
    supportedLngs: ["fr", "en"],
    partialBundledLanguages: true,
    interpolation: { escapeValue: false },
    detection: {
      order: ["localStorage", "navigator", "htmlTag"],
      caches: ["localStorage"],
      lookupLocalStorage: "lang"
    },
    returnNull: false
  });

document.documentElement.lang = i18n.resolvedLanguage || "fr";
i18n.on("languageChanged", (lng) => {
  document.documentElement.lang = lng;
});

export async function ensureLocale(lng) {
  const language = String(lng || "").split("-")[0].toLowerCase();
  if (language !== "en" || loadedLocales.has(language)) return;
  const { default: en } = await import("./locales/en.json");
  i18n.addResourceBundle("en", "translation", en, true, true);
  loadedLocales.add(language);
}

export default i18n;
