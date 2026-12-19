export const AUTH_ROUTES = ["/login", "/register", "/forgot-password", "/reset-password"];

// Étapes de compte : on masque la navigation globale pour rester concentré.
export const FOCUS_ROUTES = ["/verify-email"];

// Espaces applicatifs : le pied de page global propose trop de sorties
// (catalogue, actualités, réseaux) au milieu d'une tâche en cours.
export const APP_PREFIXES = [
  "/admin",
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

// Espaces de travail « plein écran » : navbar, barre de catégories et footer
// masqués, mise en page dédiée (sidebar + panneau). Source de vérité unique
// utilisée par Layout et par les pages pour appliquer la bonne coquille.
// On réutilise APP_PREFIXES : toute nouvelle page ajoutée là hérite
// automatiquement de la coquille (et ne fera pas réapparaître la navbar).
export const WORKSPACE_PREFIXES = APP_PREFIXES;

// Pages qui rendent elles-mêmes la coquille WorkspaceLayout (identité et
// navigation spécifiques) : elles ne doivent pas être enveloppées par
// WorkspacePage pour éviter une double sidebar.
export const SELF_SHELL_PREFIXES = ["/profile", "/admin"];

// Pages publiques autonomes : footer masqué, navbar conservée pour explorer.
export const STANDALONE_PREFIXES = ["/share"];

export const FOOTERLESS_PREFIXES = [
  ...FOCUS_ROUTES,
  ...STANDALONE_PREFIXES,
  ...APP_PREFIXES,
  "/documents",
  "/en-vente"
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

// Pages de détail ou de lecture : la barre de catégories est redondante avec
// le fil d'Ariane/le bouton retour et mange de la hauteur utile sur mobile.
export const CATEGORYLESS_EXACT_ROUTES = [
  "/actualites",
  "/actualites/article",
  "/actualites/article-utilisateur",
  "/contact",
  "/a-propos",
  "/offres",
  "/mentions-legales",
  "/confidentialite",
  "/cgu"
];

export const CATEGORYLESS_DETAIL_PREFIXES = ["/documents/", "/authors/"];

export function matchesPath(pathname, prefixes) {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function isCategoryless(pathname) {
  return (
    matchesPath(pathname, CATEGORYLESS_PREFIXES) ||
    CATEGORYLESS_EXACT_ROUTES.includes(pathname) ||
    CATEGORYLESS_DETAIL_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  );
}

// Détection centralisée des espaces de travail (compte, admin, messagerie…).
// Réutilisée pour masquer navbar/footer et appliquer la coquille plein écran.
export function isWorkspaceRoute(pathname) {
  return matchesPath(pathname, WORKSPACE_PREFIXES);
}

// Ces pages fournissent leur propre sidebar : pas d'enveloppe WorkspacePage.
export function isSelfShellRoute(pathname) {
  return matchesPath(pathname, SELF_SHELL_PREFIXES);
}
