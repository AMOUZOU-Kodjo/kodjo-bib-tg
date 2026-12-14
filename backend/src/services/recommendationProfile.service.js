/**
 * Profil de recommandation déclaré par l'utilisateur.
 *
 * Ces informations sont facultatives, privées (jamais exposées par les routes
 * publiques) et servent uniquement à affiner le classement des documents.
 */

export const RECOMMENDATION_PROFILE_TYPES = [
  "student",
  "teacher",
  "parent",
  "professional",
  "researcher",
  "other"
];

export const RECOMMENDATION_EDUCATION_LEVELS = [
  "college",
  "lycee",
  "universite",
  "master",
  "doctorat",
  "formation",
  "autre"
];

export const RECOMMENDATION_LEARNING_GOALS = [
  "revision",
  "examens",
  "recherche",
  "enseignement",
  "carriere",
  "culture"
];

export const MAX_INTERESTS = 8;
export const MAX_INTEREST_LENGTH = 40;
export const MAX_FIELD_LENGTH = 80;
export const MAX_INSTITUTION_LENGTH = 120;

// Catégories éditoriales visées selon le profil déclaré.
export const PROFILE_TYPE_CATEGORIES = {
  student: ["Cours", "TD / TP", "Fiches", "Examens / Annales"],
  teacher: ["Cours", "TD / TP", "Examens / Annales"],
  parent: ["Cours", "Fiches"],
  professional: ["CV & Lettres", "Rapports / Mémoires"],
  researcher: ["Rapports / Mémoires", "Cours", "Examens / Annales"],
  other: []
};

export const EDUCATION_LEVEL_CATEGORIES = {
  college: ["Cours", "Fiches", "TD / TP"],
  lycee: ["Cours", "Examens / Annales", "TD / TP", "Fiches"],
  universite: ["Cours", "TD / TP", "Examens / Annales", "Rapports / Mémoires"],
  master: ["Rapports / Mémoires", "Cours", "Examens / Annales"],
  doctorat: ["Rapports / Mémoires", "Cours"],
  formation: ["Cours", "Fiches", "CV & Lettres"],
  autre: []
};

export const LEARNING_GOAL_CATEGORIES = {
  revision: ["Fiches", "Examens / Annales", "TD / TP"],
  examens: ["Examens / Annales", "TD / TP", "Fiches"],
  recherche: ["Rapports / Mémoires", "Cours"],
  enseignement: ["Cours", "TD / TP", "Examens / Annales"],
  carriere: ["CV & Lettres", "Rapports / Mémoires"],
  culture: ["Rapports / Mémoires", "Cours"]
};

// Termes envoyés à la recherche plein texte pour rapprocher le profil du
// contenu réel des documents (titres, descriptions, catégories).
export const CATEGORY_KEYWORDS = {
  "Cours": "cours lecon leçons module polycopie polycopié",
  "TD / TP": "td tp exercice exercices travaux dirigés pratiques",
  "Examens / Annales": "examen examens annale annales partiel controle contrôle qcm corrige corrigé rattrapage",
  "Rapports / Mémoires": "rapport rapports memoire mémoire stage soutenance",
  "Fiches": "fiche fiches resume résumé synthese synthèse revision révision aide memoire",
  "CV & Lettres": "cv curriculum lettre motivation"
};

function pick(body, camelKey, snakeKey) {
  if (body[camelKey] !== undefined) return body[camelKey];
  if (body[snakeKey] !== undefined) return body[snakeKey];
  return undefined;
}

function normalizeEnumValue(value, allowedValues, fieldErrors, key) {
  if (value === undefined || value === null) return null;
  const normalized = String(value).trim().toLowerCase();
  if (!normalized) return null;
  if (!allowedValues.includes(normalized)) {
    fieldErrors[key] = "Valeur invalide";
    return null;
  }
  return normalized;
}

function normalizeOptionalText(value, maxLength, fieldErrors, key, message) {
  if (value === undefined || value === null) return null;
  const text = String(value).replace(/\s+/g, " ").trim();
  if (!text) return null;
  if (text.length > maxLength) {
    fieldErrors[key] = message;
    return null;
  }
  return text;
}

function normalizeInterests(value, fieldErrors) {
  if (value === undefined || value === null) return [];
  const raw = Array.isArray(value) ? value : String(value).split(",");
  const seen = new Set();
  const interests = [];
  for (const item of raw) {
    const text = String(item ?? "").replace(/\s+/g, " ").trim();
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    interests.push(text);
  }
  if (interests.length > MAX_INTERESTS) {
    fieldErrors.interests = `${MAX_INTERESTS} centres d'intérêt maximum`;
    return [];
  }
  if (interests.some((item) => item.length > MAX_INTEREST_LENGTH)) {
    fieldErrors.interests = `Chaque centre d'intérêt doit contenir moins de ${MAX_INTEREST_LENGTH} caractères`;
    return [];
  }
  return interests;
}

/**
 * Valide et normalise la charge utile du formulaire.
 * Retourne `{ values, fieldErrors }` ; les noms de champs correspondent au
 * contrat camelCase utilisé par le frontend.
 */
export function normalizeRecommendationProfileInput(body = {}) {
  const fieldErrors = {};
  const profileType = normalizeEnumValue(
    pick(body, "profileType", "profile_type"),
    RECOMMENDATION_PROFILE_TYPES,
    fieldErrors,
    "profileType"
  );
  const educationLevel = normalizeEnumValue(
    pick(body, "educationLevel", "education_level"),
    RECOMMENDATION_EDUCATION_LEVELS,
    fieldErrors,
    "educationLevel"
  );
  const learningGoal = normalizeEnumValue(
    pick(body, "learningGoal", "learning_goal"),
    RECOMMENDATION_LEARNING_GOALS,
    fieldErrors,
    "learningGoal"
  );
  const fieldOfStudy = normalizeOptionalText(
    pick(body, "fieldOfStudy", "field_of_study"),
    MAX_FIELD_LENGTH,
    fieldErrors,
    "fieldOfStudy",
    `La filière ne doit pas dépasser ${MAX_FIELD_LENGTH} caractères`
  );
  const institution = normalizeOptionalText(
    pick(body, "institution", "institution"),
    MAX_INSTITUTION_LENGTH,
    fieldErrors,
    "institution",
    `L'établissement ne doit pas dépasser ${MAX_INSTITUTION_LENGTH} caractères`
  );
  const interests = normalizeInterests(pick(body, "interests", "interests"), fieldErrors);

  return {
    values: { profileType, educationLevel, fieldOfStudy, institution, interests, learningGoal },
    fieldErrors
  };
}

/**
 * Construit les signaux exploitables par l'algorithme à partir d'une ligne
 * `users`. Renvoie `null` si aucune information n'est disponible.
 */
export function buildDeclaredProfile(row) {
  if (!row) return null;

  const categories = new Set();
  for (const category of PROFILE_TYPE_CATEGORIES[row.profile_type] || []) categories.add(category);
  for (const category of EDUCATION_LEVEL_CATEGORIES[row.education_level] || []) categories.add(category);
  for (const category of LEARNING_GOAL_CATEGORIES[row.learning_goal] || []) categories.add(category);

  const interests = Array.from(
    new Set(
      (row.interests || [])
        .map((item) => String(item || "").trim().toLowerCase())
        .filter(Boolean)
    )
  ).slice(0, MAX_INTERESTS);

  const fieldOfStudy = String(row.field_of_study || "").trim();
  const keywords = [];
  for (const category of categories) {
    if (CATEGORY_KEYWORDS[category]) keywords.push(CATEGORY_KEYWORDS[category]);
  }
  const profileText = [fieldOfStudy, ...interests, ...keywords].join(" ").trim();
  const hasProfile = Boolean(
    row.profile_type ||
    row.education_level ||
    row.learning_goal ||
    fieldOfStudy ||
    interests.length > 0
  );

  return {
    categories: Array.from(categories),
    interests,
    profileText,
    hasProfile
  };
}
