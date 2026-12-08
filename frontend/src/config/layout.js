export const AUTH_ROUTES = ["/login", "/register", "/forgot-password", "/reset-password"];

// Étapes de compte : on masque la navigation globale pour rester concentré.
export const FOCUS_ROUTES = ["/verify-email"];

// Espaces applicatifs : le pied de page global propose trop de sorties
// (catalogue, actualités, réseaux) au milieu d'une tâche en cours.
export const APP_PREFIXES = [
  "/profile",
  "/credits",
  "/upload",
  "/vendre",
  "/vendeur",
  "/favorites",
  "/downloads",
  "/mes-achats",
  "/notifications"
];

// Pages publiques autonomes : footer masqué, navbar conservée pour explorer.
export const STANDALONE_PREFIXES = ["/share"];

export const FOOTERLESS_PREFIXES = [
  ...FOCUS_ROUTES,
  ...STANDALONE_PREFIXES,
  ...APP_PREFIXES
];

// La barre de catégories n'aide pas sur les parcours compte, paiement,
// administration ou partage : elle est donc retirée sur ces pages.
export const CATEGORYLESS_PREFIXES = [
  "/admin",
  ...AUTH_ROUTES,
  ...FOCUS_ROUTES,
  ...STANDALONE_PREFIXES,
  ...APP_PREFIXES
];

export function matchesPath(pathname, prefixes) {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}
