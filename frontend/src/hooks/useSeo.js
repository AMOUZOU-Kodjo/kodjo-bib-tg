import { useEffect } from "react";

const MAX_TITLE_LENGTH = 59; // strictement moins de 60 caractères
const MAX_DESCRIPTION_LENGTH = 154; // strictement moins de 155 caractères
const TITLE_SUFFIX = " — Archivia";
const DEFAULT_TITLE = "Archivia — Bibliothèque et partage de documents";
const DEFAULT_DESCRIPTION = "Plateforme collaborative gratuite pour archiver, classer et partager des documents.";
const DEFAULT_IMAGE = "/og-image-v2.png";

function clampTitle(title) {
  if (!title) return DEFAULT_TITLE;
  const full = `${title}${TITLE_SUFFIX}`;
  if (full.length <= MAX_TITLE_LENGTH) return full;
  // On garde la fin du suffixe et on tronque proprement le titre de la page.
  const maxBase = MAX_TITLE_LENGTH - TITLE_SUFFIX.length - 1;
  const base = `${String(title).slice(0, maxBase).trimEnd()}…`;
  return `${base}${TITLE_SUFFIX}`.slice(0, MAX_TITLE_LENGTH);
}

function clampDescription(description) {
  const value = String(description || DEFAULT_DESCRIPTION).replace(/\s+/g, " ").trim();
  if (value.length <= MAX_DESCRIPTION_LENGTH) return value;
  return `${value.slice(0, MAX_DESCRIPTION_LENGTH - 1).trimEnd()}…`;
}

function setMeta(attribute, key, content) {
  if (!content) return;
  let element = document.head.querySelector(`meta[${attribute}="${key}"]`);
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.setAttribute("content", content);
}

function setCanonical(url) {
  let element = document.head.querySelector('link[rel="canonical"]');
  if (!element) {
    element = document.createElement("link");
    element.setAttribute("rel", "canonical");
    document.head.appendChild(element);
  }
  element.setAttribute("href", url);
}

function setJsonLd(json) {
  const id = "page-structured-data";
  let element = document.getElementById(id);
  if (!json) {
    if (element) element.remove();
    return;
  }
  if (!element) {
    element = document.createElement("script");
    element.type = "application/ld+json";
    element.id = id;
    document.head.appendChild(element);
  }
  element.textContent = json;
}

export default function useSeo({ title, description, image, url, type = "website", noIndex = false, jsonLd = null } = {}) {
  const jsonLdString = jsonLd ? JSON.stringify(jsonLd) : "";

  useEffect(() => {
    const resolvedTitle = clampTitle(title);
    const resolvedDescription = clampDescription(description);
    const resolvedUrl = url || window.location.href;
    const resolvedImage = new URL(image || DEFAULT_IMAGE, window.location.origin).href;

    document.title = resolvedTitle;
    setMeta("name", "description", resolvedDescription);
    setMeta("name", "robots", noIndex ? "noindex, nofollow" : "index, follow, max-image-preview:large");
    setMeta("property", "og:title", resolvedTitle);
    setMeta("property", "og:description", resolvedDescription);
    setMeta("property", "og:url", resolvedUrl);
    setMeta("property", "og:type", type);
    setMeta("property", "og:image", resolvedImage);
    setMeta("name", "twitter:card", image ? "summary_large_image" : "summary");
    setMeta("name", "twitter:title", resolvedTitle);
    setMeta("name", "twitter:description", resolvedDescription);
    setMeta("name", "twitter:image", resolvedImage);
    setCanonical(resolvedUrl);
    setJsonLd(jsonLdString || null);
    return () => setJsonLd(null);
  }, [title, description, image, url, type, noIndex, jsonLdString]);
}
