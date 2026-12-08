/*
 * Validation de formulaires côté navigateur.
 *
 * Les règles reproduisent celles du serveur afin d'afficher immédiatement un
 * message clair sous chaque champ, sans attendre l'aller-retour réseau. Les
 * erreurs renvoyées par l'API (`error.fields`) sont ensuite fusionnées avec
 * les erreurs locales grâce à `applyServerFieldErrors`.
 */

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isEmail(value) {
  return EMAIL_RE.test(String(value ?? "").trim());
}

export function isFilled(value) {
  return String(value ?? "").trim().length > 0;
}

/** Retourne la carte `champ -> message` renvoyée par l'API, ou un objet vide. */
export function getServerFieldErrors(err) {
  const fields = err?.response?.data?.error?.fields;
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) return {};
  return fields;
}

/**
 * Fusionne les erreurs de champs du serveur dans un setter React.
 * Retourne `true` si au moins un champ a été renseigné.
 */
export function applyServerFieldErrors(err, setFieldErrors) {
  const fields = getServerFieldErrors(err);
  if (Object.keys(fields).length === 0) return false;
  setFieldErrors((current) => ({ ...current, ...fields }));
  return true;
}

/**
 * Petit constructeur de carte d'erreurs : `buildFieldErrors({ email: [false, "msg"] })`
 * où la première valeur indique si le champ est invalide.
 */
export function buildFieldErrors(checks) {
  const fields = {};
  for (const [field, [invalid, message]] of Object.entries(checks)) {
    if (invalid && !fields[field]) fields[field] = message;
  }
  return fields;
}

export function hasErrors(fields) {
  return Object.keys(fields || {}).length > 0;
}
