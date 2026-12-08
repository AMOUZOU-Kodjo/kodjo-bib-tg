import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { CONSENT_EVENT, hasConsent } from "../utils/consent";

/*
 * Envoie une page vue à la mesure d'audience interne.
 *
 * Rien n'est envoyé sans consentement « analytics » (bouton Accepter du
 * bandeau) ni si le navigateur demande explicitement à ne pas être suivi
 * (Do Not Track / Global Privacy Control). Aucun cookie n'est créé : seuls le
 * chemin de la page et le domaine référent sont transmis, puis agrégés côté
 * serveur sans adresse IP ni identifiant.
 */

const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:4000/api").replace(/\/+$/, "");

function doNotTrack() {
  return (
    navigator.doNotTrack === "1" ||
    window.doNotTrack === "1" ||
    navigator.msDoNotTrack === "1" ||
    navigator.globalPrivacyControl === true
  );
}

function sendPageview(pathname, includeReferrer = false) {
  if (!hasConsent("analytics") || doNotTrack()) return;

  try {
    fetch(`${API_URL}/analytics/collect`, {
      method: "POST",
      credentials: "omit",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        path: pathname,
        // Seule la première page mesurée reçoit la source : lors des
        // navigations internes, document.referrer reste la source d'origine.
        referrer: includeReferrer ? document.referrer || "" : ""
      })
    }).catch(() => {
      // La mesure d'audience ne doit jamais gêner l'utilisateur.
    });
  } catch {
    // fetch indisponible ou requête bloquée : on ignore.
  }
}

export default function AnalyticsTracker() {
  const location = useLocation();
  const lastSent = useRef("");
  const sentAny = useRef(false);
  const currentPath = useRef(location.pathname);

  useEffect(() => {
    currentPath.current = location.pathname;
  }, [location.pathname]);

  // Première page et navigations internes.
  useEffect(() => {
    if (!hasConsent("analytics") || doNotTrack()) return;
    if (lastSent.current === location.pathname) return;
    lastSent.current = location.pathname;
    sendPageview(location.pathname, !sentAny.current);
    sentAny.current = true;
  }, [location.pathname]);

  // Acceptation (ou retour à « Accepter ») depuis le bandeau : on mesure la
  // page courante immédiatement ; en cas de refus, plus rien n'est envoyé.
  useEffect(() => {
    const onConsentChange = (event) => {
      if (event.detail?.value !== "accepted") {
        lastSent.current = "";
        return;
      }
      if (lastSent.current === currentPath.current) return;
      sendPageview(currentPath.current, !sentAny.current);
      sentAny.current = true;
      lastSent.current = currentPath.current;
    };
    window.addEventListener(CONSENT_EVENT, onConsentChange);
    return () => window.removeEventListener(CONSENT_EVENT, onConsentChange);
  }, []);

  return null;
}
