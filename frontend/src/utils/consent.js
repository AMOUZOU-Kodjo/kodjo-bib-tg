// Centralise le choix de consentement aux cookies.
// CNIL : aucun traceur non nécessaire ne doit être chargé avant un accord
// explicite. Tout code tiers (mesure d'audience, publicité, etc.) doit donc
// vérifier `hasConsent("analytics")` (ou une autre catégorie non essentielle)
// avant de s'initialiser. Les stockages strictement nécessaires restent
// autorisés sans consentement.
export const CONSENT_KEY = "cookie_consent";
export const CONSENT_EVENT = "cookie-consent-changed";

export function getConsent() {
  if (typeof window === "undefined") return null;
  const value = window.localStorage.getItem(CONSENT_KEY);
  return value === "accepted" || value === "refused" ? value : null;
}

export function hasConsent(category = "analytics") {
  // Les cookies strictement nécessaires n'exigent pas de consentement.
  if (category === "necessary") return true;
  return getConsent() === "accepted";
}

export function setConsent(value) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(CONSENT_KEY, value);
  window.localStorage.setItem(`${CONSENT_KEY}_at`, new Date().toISOString());
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: { value } }));
}

export function clearConsent() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(CONSENT_KEY);
  window.localStorage.removeItem(`${CONSENT_KEY}_at`);
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: { value: null } }));
}
