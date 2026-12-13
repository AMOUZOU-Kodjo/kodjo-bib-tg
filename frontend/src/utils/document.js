export const categoryLabels = {
  "Éducation & Examens": "cat.educationExams",
  "Sciences & Techniques": "cat.sciencesTechniques",
  "Lettres & Culture": "cat.lettersCulture",
  "Histoire & Géographie": "cat.historyGeography",
  "Société & Politique": "cat.societyPolitics",
  "Santé & Bien-être": "cat.healthWellbeing",
  "Enfance & Loisirs": "cat.childhoodLeisure",
  "Vie pratique & Administration": "cat.practicalLife",
  "Éducation": "cat.education",
  "Littérature": "cat.literature",
  "Science": "cat.science",
  "Histoire": "cat.history",
  "physique-chimie": "cat.physicsChemistry",
  "Physique-Chimie": "cat.physicsChemistry",
  "Mathématiques": "cat.mathematics",
  "SVT": "cat.svtScience",
  "Informatique": "cat.computerScience",
  "Art": "cat.art",
  "Société": "cat.society",
  "Petite Enfance": "cat.earlyChildhood",
  "Philosophie": "cat.philosophy",
  "Géographie": "cat.geography",
  "Politique": "cat.politics",
  "Sport": "cat.sport",
  "Divertissement": "cat.entertainment",
  "Santé": "cat.health",
  "Cours": "cat.courses",
  "TD / TP": "cat.tdTp",
  "Examens / Annales": "cat.exams",
  "Rapports / Mémoires": "cat.reports",
  "Fiches": "cat.sheets",
  "CV & Lettres": "cat.cvLetters"
};

const categoryColors = {
  "Éducation": "bg-blue-600",
  "Littérature": "bg-purple-600",
  "Science": "bg-emerald-700",
  "Histoire": "bg-amber-700",
  "physique-chimie": "bg-cyan-700",
  "Art": "bg-pink-600",
  "Société": "bg-orange-700",
  "Petite Enfance": "bg-rose-600",
  "Philosophie": "bg-indigo-700",
  "Géographie": "bg-teal-700",
  "Politique": "bg-red-700",
  "Sport": "bg-lime-700",
  "Divertissement": "bg-fuchsia-600",
  "Santé": "bg-green-700"
};

export function getCategoryColor(category) {
  return categoryColors[category] || "bg-teal-700";
}

export function formatCategoryName(category, t) {
  if (!category) return category;
  const key = categoryLabels[category] || (category === "littrature" ? categoryLabels["Littérature"] : null);
  if (key && t) return t(key);
  if (category === "physique-chimie") return t ? t("cat.physicsChemistry") : "Physique-Chimie";
  if (category === "littrature") return t ? t("cat.literature") : "Littérature";
  return category;
}

// Certains documents importés ont pour titre un chemin de fichier ou une URL
// (ex. « ilide.info-sujets-apc-tle-d-pr_141dbea6... »). On considère ces titres
// comme non lisibles et on les nettoie avant de les afficher.
const DOMAIN_TLDS = "info|com|net|org|fr|tg|edu|gov|io|xyz|site|online|me|co";

export function isPathLikeTitle(title) {
  if (!title) return false;
  const value = String(title).trim();
  if (!value) return false;
  return (
    /:\/\//i.test(value) ||
    /\\/.test(value) ||
    new RegExp(`^[a-z0-9.-]+\\.(?:${DOMAIN_TLDS})\\b`, "i").test(value) ||
    new RegExp(`\\b[a-z0-9-]+\\.(?:${DOMAIN_TLDS})\\b`, "i").test(value) ||
    /(?:^|[^a-f0-9])[a-f0-9]{20,}(?:[^a-f0-9]|$)/i.test(value) ||
    /\.(pdf|docx?|pptx?|xlsx?|zip|rar|txt|epub|jpe?g|png|webp)$/i.test(value)
  );
}

export function formatDocumentTitle(title, t) {
  const raw = typeof title === "string" ? title.trim() : "";
  const fallback = t ? t("document.untitled") : "";
  if (!raw) return fallback;
  if (!isPathLikeTitle(raw)) return raw;

  let value = raw
    .replace(/^https?:\/\//i, "")
    .replace(new RegExp(`^[a-z0-9.-]+\\.(?:${DOMAIN_TLDS})[-_./ ]`, "i"), "")
    .split(/[?#]/)[0];

  const basename = value.split(/[\\/]/).filter(Boolean).pop();
  if (basename) value = basename;

  value = value
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, " ")
    .split(/[_\s]+/)
    .filter((part) => !/^[a-f0-9]{16,}$/i.test(part))
    .join(" ")
    .replace(/\.(pdf|docx?|pptx?|xlsx?|zip|rar|txt|epub|jpe?g|png|webp)$/i, "")
    .replace(/[.\-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (value.length < 3) return fallback;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function getFileExtension(fileName) {
  return fileName?.split(".").pop()?.toUpperCase() || "DOC";
}
