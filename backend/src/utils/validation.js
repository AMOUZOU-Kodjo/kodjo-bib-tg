/*
 * Helpers de validation partagés par les routes qui reçoivent un formulaire.
 *
 * Les erreurs restent compatibles avec le contrat historique
 * `{ error: { code, message } }` : on ajoute simplement `error.fields`, une
 * carte `champ -> message`, pour que le client puisse afficher un message
 * sous chaque champ concerné.
 */

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const PHONE_RE = /^\+?\d{8,15}$/;
export const CODE_RE = /^\d{6}$/;

export function asString(value) {
  return typeof value === "string" ? value : "";
}

export function normalizeEmail(value) {
  return asString(value).trim().toLowerCase();
}

export function normalizeText(value, { multiline = false } = {}) {
  const text = asString(value);
  return (multiline ? text : text.replace(/[\r\n\t]+/g, " ")).trim();
}

export function normalizePhone(value) {
  const phone = String(value ?? "").replace(/[\s().-]/g, "");
  return PHONE_RE.test(phone) ? phone : null;
}

export function isEmail(value) {
  return EMAIL_RE.test(String(value ?? "").trim());
}

/**
 * Construit une carte `champ -> message` à partir d'une liste de contrôles.
 * Chaque entrée est `[champ, invalide, message]`; le premier message gagne.
 */
export function collectFieldErrors(entries) {
  const fields = {};
  for (const [field, invalid, message] of entries) {
    if (invalid && field && !fields[field]) fields[field] = message;
  }
  return fields;
}

export function hasFieldErrors(fields) {
  return Boolean(fields) && Object.keys(fields).length > 0;
}

export function firstFieldError(fields, fallback = "Formulaire invalide") {
  return Object.values(fields || {})[0] || fallback;
}

/**
 * Réponse 400 (ou `status`) avec les messages par champ.
 * `message` reprend le premier message par défaut pour les clients existants.
 */
export function validationError(res, fields, { code = "VALIDATION_ERROR", message, status = 400 } = {}) {
  return res.status(status).json({
    error: {
      code,
      message: message || firstFieldError(fields),
      fields
    }
  });
}

/** Raccourci pour une erreur sur un seul champ. */
export function fieldError(res, field, message, { code = "VALIDATION_ERROR", status = 400 } = {}) {
  return validationError(res, { [field]: message }, { code, message, status });
}
