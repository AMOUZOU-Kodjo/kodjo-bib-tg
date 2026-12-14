import crypto from "crypto";
import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { ensureSecuritySchema, query } from "../config/db.js";
import { config } from "../config/env.js";
import { authRequired, optionalAuth } from "../middlewares/auth.js";
import { authLimiter, passwordResetLimiter, registerLimiter } from "../middlewares/rateLimit.js";
import { honeypot, verifyTurnstile } from "../middlewares/spam.js";
import { sendEmail, generateCode, hashCode } from "../services/email.service.js";
import { buildVerificationEmail } from "../services/emailTemplates.js";
import { ensureInitialCredits } from "../services/credits.service.js";
import { sendWelcomeMessage } from "../services/welcome.service.js";
import { getSettings } from "../services/settings.service.js";
import { EMAIL_RE, collectFieldErrors, hasFieldErrors, normalizeEmail, validationError } from "../utils/validation.js";
import { getRequestToken, hashSessionToken, logAccess } from "../services/accessLog.service.js";
import {
  buildOtpauthUrl, decryptTotpSecret, encryptTotpSecret, generateBackupCodes,
  generateTotpSecret, hashBackupCode, verifyBackupCode, verifyTotp
} from "../services/twoFactor.service.js";

const router = express.Router();

function normalizeName(value) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function normalizeCode(value) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizePassword(value) {
  return typeof value === "string" ? value : "";
}

router.use(async (req, res, next) => {
  try {
    await ensureSecuritySchema();
    next();
  } catch (err) {
    next(err);
  }
});

function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    display_name: user.display_name,
    email_verified: user.email_verified,
    credits: user.credits ?? 0,
    paid_credits: user.paid_credits ?? 0,
    role: user.role,
    account_type: user.account_type ?? "user",
    notify_email: user.notify_email ?? true,
    notify_new_documents: user.notify_new_documents ?? true,
    notify_document_updates: user.notify_document_updates ?? true,
    avatar_url: user.avatar_url ?? null,
    profile_type: user.profile_type ?? null,
    education_level: user.education_level ?? null,
    field_of_study: user.field_of_study ?? null,
    institution: user.institution ?? null,
    interests: user.interests ?? [],
    learning_goal: user.learning_goal ?? null,
    created_at: user.created_at
  };
}

router.post("/register", authLimiter, registerLimiter, honeypot, verifyTurnstile, async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body.email);
    const password = normalizePassword(req.body.password);
    const displayName = normalizeName(req.body.displayName);
    const accountType = String(req.body.accountType ?? req.body.account_type ?? "user").trim().toLowerCase();
    const fieldErrors = collectFieldErrors([
      ["displayName", !displayName, "Le nom est requis"],
      ["displayName", Boolean(displayName) && (displayName.length < 2 || displayName.length > 60), "Le nom doit contenir entre 2 et 60 caractères"],
      ["email", !email, "L'adresse e-mail est requise"],
      ["email", Boolean(email) && (email.length > 254 || !EMAIL_RE.test(email)), "Adresse e-mail invalide"],
      ["password", !password, "Le mot de passe est requis"],
      ["password", Boolean(password) && (password.length < 8 || password.length > 128), "Le mot de passe doit contenir entre 8 et 128 caractères"],
      ["accountType", !["user", "seller"].includes(accountType), "Type de compte invalide"]
    ]);
    if (hasFieldErrors(fieldErrors)) return validationError(res, fieldErrors);
    const exists = await query("SELECT id FROM users WHERE email = $1", [email]);
    if (exists.rows.length > 0) return validationError(res, { email: "Cet e-mail est déjà utilisé" }, { code: "EMAIL_EXISTS" });
    const { allowRegistrations, creditsInitiaux, siteName } = await getSettings();
    if (!allowRegistrations) {
      return res.status(403).json({ error: { code: "REGISTRATIONS_CLOSED", message: "Les inscriptions sont temporairement fermées" } });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const userRes = await query(
      "INSERT INTO users (email, display_name, password_hash, credits, account_type) VALUES ($1,$2,$3,$4,$5) RETURNING id, email, display_name, email_verified, role, account_type",
      [email, displayName, passwordHash, creditsInitiaux, accountType]
    );
    const user = userRes.rows[0];
    if (creditsInitiaux > 0) {
      await query("INSERT INTO credit_transactions (user_id, delta, reason) VALUES ($1,$2,'initial')", [user.id, creditsInitiaux]);
    }
    const code = generateCode();
    const codeHash = hashCode(code);
    await query(
      "INSERT INTO email_codes (user_id, purpose, code_hash, expires_at) VALUES ($1,'verify_email',$2, now() + interval '15 minutes')",
      [user.id, codeHash]
    );
    let emailSent = true;
    try {
      const content = buildVerificationEmail({
        code,
        displayName: user.display_name,
        email: user.email,
        siteName
      });
      await sendEmail({
        to: user.email,
        toName: user.display_name,
        subject: `Votre code de vérification - ${siteName}`,
        html: content.html,
        text: content.text
      });
    } catch (e) {
      emailSent = false;
      if (config.nodeEnv !== "production") {
        console.log("[DEV] CODE VERIFICATION", user.email, "->", code);
      }
    }
    res.json({
      ok: true,
      emailSent,
      message: emailSent
        ? "Compte créé. Vérifiez votre e-mail."
        : "Compte créé, mais l'e-mail de vérification n'a pas pu être envoyé. Utilisez « Renvoyer le code »."
    });
  } catch (err) {
    next(err);
  }
});

router.post("/verify-email", authLimiter, honeypot, verifyTurnstile, async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body.email);
    const code = normalizeCode(req.body.code);
    const fieldErrors = collectFieldErrors([
      ["email", !email, "L'adresse e-mail est requise"],
      ["email", Boolean(email) && !EMAIL_RE.test(email), "Adresse e-mail invalide"],
      ["code", !code, "Le code est requis"],
      ["code", Boolean(code) && !/^\d{6}$/.test(code), "Le code doit contenir 6 chiffres"]
    ]);
    if (hasFieldErrors(fieldErrors)) return validationError(res, fieldErrors, { code: "INVALID_CODE" });
    const userRes = await query("SELECT id, email, display_name, email_verified, role, credits + paid_credits AS credits, paid_credits, token_version, notify_email, notify_new_documents, notify_document_updates, avatar_url, created_at, account_type, profile_type, education_level, field_of_study, institution, interests, learning_goal FROM users WHERE email = $1", [email]);
    if (userRes.rows.length === 0) return validationError(res, { code: "Code invalide" }, { code: "INVALID_CODE" });
    const user = userRes.rows[0];
    const codeRes = await query(
      "SELECT id, code_hash, attempts, expires_at, used_at FROM email_codes WHERE user_id = $1 AND purpose = 'verify_email' AND used_at IS NULL ORDER BY created_at DESC LIMIT 1",
      [user.id]
    );
    if (codeRes.rows.length === 0) return validationError(res, { code: "Code invalide" }, { code: "INVALID_CODE" });
    const c = codeRes.rows[0];
    if (new Date(c.expires_at) < new Date()) return validationError(res, { code: "Code expiré" }, { code: "EXPIRED_CODE" });
    if (c.attempts >= 5) return validationError(res, { code: "Trop de tentatives" }, { code: "TOO_MANY_ATTEMPTS" });
    if (hashCode(code) !== c.code_hash) {
      await query("UPDATE email_codes SET attempts = attempts + 1 WHERE id = $1", [c.id]);
      return validationError(res, { code: "Code invalide" }, { code: "INVALID_CODE" });
    }
    const claimed = await query("UPDATE email_codes SET used_at = now() WHERE id = $1 AND used_at IS NULL RETURNING id", [c.id]);
    if (claimed.rows.length === 0) return validationError(res, { code: "Code invalide" }, { code: "INVALID_CODE" });
    await query("UPDATE users SET email_verified = true WHERE id = $1", [user.id]);
    await ensureInitialCredits(user.id);
    sendWelcomeMessage({ userId: user.id }).catch(() => {});
    const creditsRes = await query("SELECT credits + paid_credits AS credits, paid_credits FROM users WHERE id = $1", [user.id]);
    user.email_verified = true;
    user.credits = creditsRes.rows[0]?.credits ?? 0;
    user.paid_credits = creditsRes.rows[0]?.paid_credits ?? 0;
    const token = jwt.sign({ id: user.id, email: user.email, displayName: user.display_name, emailVerified: true, role: user.role, tokenVersion: user.token_version }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
    res.cookie("token", token, { httpOnly: true, sameSite: config.nodeEnv === "production" ? "none" : "lax", secure: config.nodeEnv === "production" });
    return res.json({ ok: true, user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

router.post("/resend-code", authLimiter, passwordResetLimiter, honeypot, verifyTurnstile, async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body.email);
    const fieldErrors = collectFieldErrors([
      ["email", !email, "L'adresse e-mail est requise"],
      ["email", Boolean(email) && (email.length > 254 || !EMAIL_RE.test(email)), "Adresse e-mail invalide"]
    ]);
    if (hasFieldErrors(fieldErrors)) return validationError(res, fieldErrors, { code: "INVALID_EMAIL" });
    const userRes = await query("SELECT id, email, display_name, email_verified FROM users WHERE email = $1", [email]);
    if (userRes.rows.length === 0) return res.json({ ok: true });
    const user = userRes.rows[0];
    if (user.email_verified) return res.json({ ok: true });
    const last = await query("SELECT created_at FROM email_codes WHERE user_id = $1 AND purpose = 'verify_email' ORDER BY created_at DESC LIMIT 1", [user.id]);
    if (last.rows.length > 0) {
      const diff = (Date.now() - new Date(last.rows[0].created_at).getTime()) / 1000;
      if (diff < 60) return res.status(429).json({ error: { code: "RATE_LIMIT", message: "Attendez avant de renvoyer un code" } });
    }
    const code = generateCode();
    const codeHash = hashCode(code);
    await query("INSERT INTO email_codes (user_id, purpose, code_hash, expires_at) VALUES ($1,'verify_email',$2, now() + interval '15 minutes')", [user.id, codeHash]);
    const { siteName } = await getSettings();
    try {
      const content = buildVerificationEmail({
        code,
        displayName: user.display_name,
        email: user.email,
        siteName
      });
      await sendEmail({
        to: user.email,
        toName: user.display_name,
        subject: `Nouveau code de vérification - ${siteName}`,
        html: content.html,
        text: content.text
      });
    } catch (e) {
      if (config.nodeEnv !== "production") {
        console.log("[DEV] CODE RENVOYÉ", user.email, "->", code);
      }
      return res.status(502).json({
        error: {
          code: "EMAIL_SEND_FAILED",
          message: "Impossible d'envoyer le code de vérification. Réessayez dans un instant."
        }
      });
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post("/login", authLimiter, honeypot, verifyTurnstile, async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body.email);
    const password = normalizePassword(req.body.password);
    const fieldErrors = collectFieldErrors([
      ["email", !email, "L'adresse e-mail est requise"],
      ["email", Boolean(email) && !EMAIL_RE.test(email), "Adresse e-mail invalide"],
      ["password", !password, "Le mot de passe est requis"]
    ]);
    if (hasFieldErrors(fieldErrors)) return validationError(res, fieldErrors, { code: "MISSING_FIELDS" });
    const userRes = await query("SELECT id, email, display_name, password_hash, email_verified, role, credits + paid_credits AS credits, paid_credits, token_version, notify_email, notify_new_documents, notify_document_updates, avatar_url, created_at, account_type, profile_type, education_level, field_of_study, institution, interests, learning_goal FROM users WHERE email = $1", [email]);
    if (userRes.rows.length === 0) {
      await logAccess({ req, action: "auth.login.failed", meta: { outcome: "denied", reason: "unknown_email" } });
      return res.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: "Identifiants invalides" } });
    }
    const user = userRes.rows[0];
    const okPass = await bcrypt.compare(password, user.password_hash);
    if (!okPass) {
      await logAccess({ req, userId: user.id, action: "auth.login.failed", meta: { outcome: "denied", reason: "invalid_password" } });
      return res.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: "Identifiants invalides" } });
    }
    if (!user.email_verified) {
      await logAccess({ req, userId: user.id, action: "auth.login.failed", meta: { outcome: "denied", reason: "email_not_verified" } });
      return res.status(403).json({ error: { code: "EMAIL_NOT_VERIFIED", message: "Vérification de l'e-mail requise", email: user.email } });
    }
    const token = jwt.sign({ id: user.id, email: user.email, displayName: user.display_name, emailVerified: true, role: user.role, tokenVersion: user.token_version }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
    res.cookie("token", token, { httpOnly: true, sameSite: config.nodeEnv === "production" ? "none" : "lax", secure: config.nodeEnv === "production" });
    await logAccess({ req, userId: user.id, action: "auth.login", meta: { outcome: "success", sessionHash: hashSessionToken(token), tokenVersion: user.token_version } });
    res.json({ ok: true, user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

router.post("/logout", authRequired, async (req, res) => {
  res.clearCookie("token", {
    httpOnly: true,
    sameSite: config.nodeEnv === "production" ? "none" : "lax",
    secure: config.nodeEnv === "production"
  });
  await logAccess({
    req,
    userId: req.user.id,
    action: "auth.logout",
    meta: { outcome: "success", sessionHash: hashSessionToken(getRequestToken(req)) }
  });
  res.json({ ok: true });
});

/*
 * Historique des connexions. Les jetons ne sont jamais renvoyés : seul un
 * hash de la session courante permet d'indiquer quelle entrée est la session
 * active. Les tentatives échouées ne sont pas listing ici (elles restent dans
 * le journal d'accès admin).
 */
router.get("/sessions", authRequired, async (req, res, next) => {
  try {
    const page = Math.min(Math.max(1, Number(req.query.page) || 1), 10000);
    const limit = Math.min(Math.max(1, Number(req.query.limit) || 10), 30);
    const offset = (page - 1) * limit;
    const actions = ["auth.login", "auth.logout_others"];
    const [listRes, countRes] = await Promise.all([
      query(
        `SELECT id, action, meta, user_agent, ip_hash, created_at
         FROM access_logs
         WHERE user_id = $1 AND action = ANY($2::text[])
         ORDER BY created_at DESC
         LIMIT $3 OFFSET $4`,
        [req.user.id, actions, limit, offset]
      ),
      query(
        "SELECT COUNT(*)::int AS total FROM access_logs WHERE user_id = $1 AND action = ANY($2::text[])",
        [req.user.id, actions]
      )
    ]);
    const currentHash = hashSessionToken(getRequestToken(req));
    const sessions = listRes.rows.map((row) => ({
      id: row.id,
      action: row.action,
      user_agent: row.user_agent || null,
      ip_hash: row.ip_hash || null,
      created_at: row.created_at,
      current: row.action === "auth.login" && Boolean(currentHash) && row.meta?.sessionHash === currentHash
    }));
    res.json({ sessions, total: countRes.rows[0]?.total || 0, page, limit });
  } catch (err) {
    next(err);
  }
});

/*
 * Déconnecte toutes les autres sessions en incrémentant token_version.
 * La session courante est re-signée avec la nouvelle version et reste active.
 */
router.post("/logout-others", authRequired, async (req, res, next) => {
  try {
    const userRes = await query("SELECT id, email, display_name, role, token_version FROM users WHERE id = $1", [req.user.id]);
    const user = userRes.rows[0];
    if (!user) return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Session expirée" } });
    const newVersion = Number(user.token_version || 0) + 1;
    const updated = await query(
      "UPDATE users SET token_version = $1 WHERE id = $2 AND token_version = $3 RETURNING token_version",
      [newVersion, user.id, req.user.tokenVersion]
    );
    if (updated.rows.length === 0) {
      return res.json({ ok: true, alreadyRevoked: true });
    }
    const token = jwt.sign(
      { id: user.id, email: user.email, displayName: user.display_name, emailVerified: true, role: user.role, tokenVersion: newVersion },
      config.jwtSecret,
      { expiresIn: config.jwtExpiresIn }
    );
    res.cookie("token", token, {
      httpOnly: true,
      sameSite: config.nodeEnv === "production" ? "none" : "lax",
      secure: config.nodeEnv === "production"
    });
    await logAccess({
      req,
      userId: user.id,
      action: "auth.logout_others",
      meta: { outcome: "success", previousVersion: req.user.tokenVersion, tokenVersion: newVersion }
    });
    await logAccess({
      req,
      userId: user.id,
      action: "auth.login",
      meta: { outcome: "success", reason: "current_session_kept", sessionHash: hashSessionToken(token), tokenVersion: newVersion }
    });
    res.json({ ok: true, tokenVersion: newVersion });
  } catch (err) {
    next(err);
  }
});

router.post("/forgot-password", authLimiter, passwordResetLimiter, honeypot, verifyTurnstile, async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body.email);
    const fieldErrors = collectFieldErrors([
      ["email", !email, "L'adresse e-mail est requise"],
      ["email", Boolean(email) && (email.length > 254 || !EMAIL_RE.test(email)), "Adresse e-mail invalide"]
    ]);
    if (hasFieldErrors(fieldErrors)) return validationError(res, fieldErrors, { code: "INVALID_EMAIL" });
    const userRes = await query("SELECT id, email, display_name FROM users WHERE email = $1", [email]);
    if (userRes.rows.length === 0) return res.json({ ok: true });
    const user = userRes.rows[0];
    const code = generateCode();
    const codeHash = hashCode(code);
    await query("INSERT INTO email_codes (user_id, purpose, code_hash, expires_at) VALUES ($1,'reset_password',$2, now() + interval '15 minutes')", [user.id, codeHash]);
    try {
      await sendEmail({ to: user.email, subject: "Réinitialisation du mot de passe", html: `<p>Votre code : <strong>${code}</strong></p>` });
    } catch (e) {
      if (config.nodeEnv !== "production") {
        console.log("[DEV] CODE RESET MOT DE PASSE", user.email, "->", code);
      }
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post("/reset-password", authLimiter, passwordResetLimiter, honeypot, verifyTurnstile, async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body.email);
    const rawCode = normalizeCode(req.body.code);
    const password = normalizePassword(req.body.password);
    const fieldErrors = collectFieldErrors([
      ["email", !email, "L'adresse e-mail est requise"],
      ["email", Boolean(email) && (email.length > 254 || !EMAIL_RE.test(email)), "Adresse e-mail invalide"],
      ["code", !rawCode, "Le code est requis"],
      ["code", Boolean(rawCode) && !/^\d{6}$/.test(rawCode), "Le code doit contenir 6 chiffres"],
      ["password", !password, "Le nouveau mot de passe est requis"],
      ["password", Boolean(password) && (password.length < 8 || password.length > 128), "Le mot de passe doit contenir entre 8 et 128 caractères"]
    ]);
    if (hasFieldErrors(fieldErrors)) return validationError(res, fieldErrors, { code: "MISSING_FIELDS" });
    const code = rawCode;
    const userRes = await query("SELECT id FROM users WHERE email = $1", [email]);
    if (userRes.rows.length === 0) return validationError(res, { code: "Code invalide" }, { code: "INVALID_CODE" });
    const user = userRes.rows[0];
    const codeRes = await query("SELECT id, code_hash, attempts, expires_at, used_at FROM email_codes WHERE user_id = $1 AND purpose = 'reset_password' AND used_at IS NULL ORDER BY created_at DESC LIMIT 1", [user.id]);
    if (codeRes.rows.length === 0) return validationError(res, { code: "Code invalide" }, { code: "INVALID_CODE" });
    const c = codeRes.rows[0];
    if (new Date(c.expires_at) < new Date()) return validationError(res, { code: "Code expiré" }, { code: "EXPIRED_CODE" });
    if (c.attempts >= 5) return validationError(res, { code: "Trop de tentatives" }, { code: "TOO_MANY_ATTEMPTS" });
    if (hashCode(code) !== c.code_hash) {
      await query("UPDATE email_codes SET attempts = attempts + 1 WHERE id = $1", [c.id]);
      return validationError(res, { code: "Code invalide" }, { code: "INVALID_CODE" });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const claimed = await query("UPDATE email_codes SET used_at = now() WHERE id = $1 AND used_at IS NULL RETURNING id", [c.id]);
    if (claimed.rows.length === 0) return validationError(res, { code: "Code invalide" }, { code: "INVALID_CODE" });
    await query("UPDATE users SET password_hash = $1, token_version = token_version + 1 WHERE id = $2", [passwordHash, user.id]);
    res.clearCookie("token", { httpOnly: true, sameSite: config.nodeEnv === "production" ? "none" : "lax", secure: config.nodeEnv === "production" });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/*
 * Session courante. Route volontairement non protégée : un visiteur sans
 * cookie reçoit `{ user: null }` en 200 plutôt qu'un 401, ce qui évite une
 * erreur console sur chaque page publique sans pour autant exposer de donnée.
 */
router.get("/me", optionalAuth, async (req, res, next) => {
  try {
    if (!req.user) return res.json({ user: null });
    const userRes = await query("SELECT id, email, display_name, email_verified, credits + paid_credits AS credits, paid_credits, role, notify_email, notify_new_documents, notify_document_updates, avatar_url, created_at, account_type, profile_type, education_level, field_of_study, institution, interests, learning_goal FROM users WHERE id = $1", [req.user.id]);
    res.json({ user: userRes.rows[0] || null });
  } catch (err) {
    next(err);
  }
});

export default router;

router.get("/google", async (req, res) => {
  if (!config.google.clientId || !config.google.callbackUrl) {
    return res.status(503).json({ error: { code: "GOOGLE_NOT_CONFIGURED", message: "Connexion Google non configurée" } });
  }
  const state = crypto.randomUUID();
  res.cookie("oauth_state", state, { httpOnly: true, sameSite: "lax", secure: config.nodeEnv === "production", maxAge: 10 * 60 * 1000 });
  const params = new URLSearchParams({
    client_id: config.google.clientId,
    redirect_uri: config.google.callbackUrl,
    response_type: "code",
    scope: "openid email profile",
    state,
    access_type: "offline",
    prompt: "select_account"
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

router.get("/google/callback", async (req, res, next) => {
  try {
    const code = String(req.query.code || "");
    const state = String(req.query.state || "");
    if (!code || !state || state !== req.cookies?.oauth_state) {
      return res.status(400).redirect(`${config.frontendUrl}/login?error=oauth_state`);
    }
    res.clearCookie("oauth_state", { httpOnly: true, sameSite: "lax", secure: config.nodeEnv === "production" });

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: config.google.clientId,
        client_secret: config.google.clientSecret,
        redirect_uri: config.google.callbackUrl,
        grant_type: "authorization_code"
      })
    });
    if (!tokenRes.ok) return res.status(400).redirect(`${config.frontendUrl}/login?error=oauth_token`);
    const tokenData = await tokenRes.json();
    const profileRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });
    if (!profileRes.ok) return res.status(400).redirect(`${config.frontendUrl}/login?error=oauth_profile`);
    const profile = await profileRes.json();
    const email = String(profile.email || "").trim().toLowerCase();
    const displayName = String(profile.name || profile.given_name || email.split("@")[0] || "Utilisateur").trim().slice(0, 60);
    if (!email) return res.status(400).redirect(`${config.frontendUrl}/login?error=oauth_email`);

    let userRes = await query("SELECT id, email, display_name, email_verified, role, credits + paid_credits AS credits, paid_credits, token_version, notify_email, notify_new_documents, notify_document_updates, avatar_url, created_at, account_type, profile_type, education_level, field_of_study, institution, interests, learning_goal FROM users WHERE email = $1", [email]);
    let user;
    if (userRes.rows.length === 0) {
      const { allowRegistrations, creditsInitiaux } = await getSettings();
      if (!allowRegistrations) return res.status(403).redirect(`${config.frontendUrl}/login?error=registrations_closed`);
      const randomHash = await bcrypt.hash(crypto.randomUUID(), 10);
      const inserted = await query(
        "INSERT INTO users (email, display_name, password_hash, email_verified, credits) VALUES ($1,$2,$3,true,$4) RETURNING id, email, display_name, email_verified, role, credits + paid_credits AS credits, paid_credits, token_version, notify_email, notify_new_documents, notify_document_updates, avatar_url, created_at, account_type, profile_type, education_level, field_of_study, institution, interests, learning_goal",
        [email, displayName, randomHash, creditsInitiaux]
      );
      user = inserted.rows[0];
      if (creditsInitiaux > 0) {
        await query("INSERT INTO credit_transactions (user_id, delta, reason) VALUES ($1,$2,'initial')", [user.id, creditsInitiaux]);
      }
      const { sendWelcomeMessage } = await import("../services/welcome.service.js");
      sendWelcomeMessage({ userId: user.id }).catch(() => {});
    } else {
      user = userRes.rows[0];
      if (!user.email_verified) {
        await query("UPDATE users SET email_verified = true WHERE id = $1", [user.id]);
        user.email_verified = true;
      }
    }

    const token = jwt.sign({ id: user.id, email: user.email, displayName: user.display_name, emailVerified: true, role: user.role, tokenVersion: user.token_version }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
    res.cookie("token", token, { httpOnly: true, sameSite: config.nodeEnv === "production" ? "none" : "lax", secure: config.nodeEnv === "production" });
    await logAccess({ req, userId: user.id, action: "auth.login", meta: { outcome: "success", reason: "google", sessionHash: hashSessionToken(token), tokenVersion: user.token_version } });
    res.redirect(`${config.frontendUrl}/`);
  } catch (err) {
    next(err);
  }
});
