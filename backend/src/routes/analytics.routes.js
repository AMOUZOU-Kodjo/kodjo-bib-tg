import express from "express";
import { config } from "../config/env.js";
import { ensureAnalyticsSchema, query } from "../config/db.js";
import { analyticsLimiter } from "../middlewares/rateLimit.js";

/*
 * Mesure d'audience interne, sans cookie et sans donnée personnelle.
 *
 * Le navigateur envoie uniquement le chemin de la page et son domaine
 * référent. Le serveur ne conserve ni adresse IP, ni user-agent, ni identifiant
 * de visite : seulement des compteurs agrégés par jour, page, source et type
 * d'appareil. Les paramètres de requête sont supprimés pour éviter d'y stocker
 * des recherches ou des jetons.
 */

const router = express.Router();

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const SHARE_TOKEN_RE = /\/share\/[A-Za-z0-9_-]{10,}/g;
const NUMERIC_ID_RE = /\/\d+(?=\/|$)/g;

const SELF_HOSTS = new Set(
  [
    config.frontendUrl,
    ...(process.env.FRONTEND_ORIGINS || "").split(","),
    "https://biblio-archivia.me",
    "https://archivia.pages.dev"
  ]
    .map((value) => {
      try {
        return new URL(value.trim()).hostname.toLowerCase().replace(/^www\./, "");
      } catch {
        return null;
      }
    })
    .filter(Boolean)
);

function normalizePath(value) {
  let pathname = String(value).split("?")[0].split("#")[0].trim();
  if (!pathname.startsWith("/")) pathname = `/${pathname}`;
  pathname = pathname.replace(UUID_RE, ":id");
  pathname = pathname.replace(SHARE_TOKEN_RE, "/share/:token");
  pathname = pathname.replace(NUMERIC_ID_RE, "/:id");
  pathname = pathname.replace(/\/{2,}/g, "/").slice(0, 160);
  return pathname || "/";
}

function normalizeReferrer(value) {
  try {
    const url = new URL(String(value || ""));
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    if (!host || SELF_HOSTS.has(host)) return "";
    return host.slice(0, 120);
  } catch {
    return "";
  }
}

function detectDevice(userAgent) {
  const ua = String(userAgent || "");
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua)) return "tablet";
  if (/Android/i.test(ua) && !/Mobile/i.test(ua)) return "tablet";
  if (/Mobi|Android|iPhone|iPod|Windows Phone/i.test(ua)) return "mobile";
  return "desktop";
}

router.post("/collect", analyticsLimiter, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");

  const rawPath = req.body?.path;
  if (typeof rawPath !== "string" || !rawPath.trim()) {
    return res.status(204).end();
  }

  try {
    await ensureAnalyticsSchema();
    const path = normalizePath(rawPath);
    const referrerHost = normalizeReferrer(req.body?.referrer);
    const device = detectDevice(req.get("user-agent"));

    await query(
      `INSERT INTO analytics_daily (day, path, referrer_host, device, views)
       VALUES (CURRENT_DATE, $1, $2, $3, 1)
       ON CONFLICT (day, path, referrer_host, device)
       DO UPDATE SET views = analytics_daily.views + 1`,
      [path, referrerHost, device]
    );
  } catch (err) {
    // La mesure d'audience ne doit jamais faire échouer la navigation.
    console.error("[analytics] collecte impossible:", err.message);
  }

  return res.status(204).end();
});

export default router;
