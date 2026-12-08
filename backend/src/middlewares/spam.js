/*
 * Protection anti-robots pour les formulaires.
 *
 * 1. Champ piège : un champ caché `website` ne doit jamais être rempli. Les
 *    robots qui remplissent automatiquement tous les champs le font, les
 *    humains ne le voient pas.
 * 2. Turnstile (optionnel) : vérification Cloudflare sans cookie ni suivi
 *    publicitaire, activée uniquement si `TURNSTILE_SECRET_KEY` est défini.
 */

import { config } from "../config/env.js";

export const HONEYPOT_FIELD = "website";

export function honeypot(req, res, next) {
  const value = req.body?.[HONEYPOT_FIELD];
  const filled = Array.isArray(value)
    ? value.some((item) => String(item ?? "").trim().length > 0)
    : typeof value === "string" && value.trim().length > 0;

  if (filled) {
    console.warn(`[anti-spam] honeypot déclenché sur ${req.method} ${req.originalUrl} (ip=${req.ip})`);
    return res.status(400).json({
      error: {
        code: "SPAM_DETECTED",
        message: "Requête invalide."
      }
    });
  }
  next();
}

export function isTurnstileEnabled() {
  return Boolean(config.turnstile.secretKey && config.turnstile.siteKey);
}

export async function verifyTurnstile(req, res, next) {
  if (!isTurnstileEnabled()) return next();

  const token = String(
    req.body?.["cf-turnstile-response"] ||
    req.body?.turnstileToken ||
    req.headers["cf-turnstile-response"] ||
    ""
  ).trim();

  if (!token) {
    return res.status(400).json({
      error: {
        code: "CAPTCHA_REQUIRED",
        message: "Merci de valider la vérification anti-robot."
      }
    });
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    let response;
    let data;
    try {
      response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          secret: config.turnstile.secretKey,
          response: token,
          remoteip: req.ip || ""
        }),
        signal: controller.signal
      });
      data = await response.json().catch(() => null);
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok || !data?.success) {
      console.warn(`[anti-spam] Turnstile refusé sur ${req.method} ${req.originalUrl}`, data?.["error-codes"] || response?.status);
      return res.status(400).json({
        error: {
          code: "CAPTCHA_FAILED",
          message: "Vérification anti-robot échouée. Réessayez."
        }
      });
    }

    req.turnstile = data;
    next();
  } catch (err) {
    console.error("[anti-spam] Turnstile indisponible:", err.message);
    return res.status(503).json({
      error: {
        code: "CAPTCHA_UNAVAILABLE",
        message: "Vérification anti-robot momentanément indisponible. Réessayez."
      }
    });
  }
}

/** Chaîne complète pour les formulaires publics. */
export const publicFormGuard = [honeypot, verifyTurnstile];
