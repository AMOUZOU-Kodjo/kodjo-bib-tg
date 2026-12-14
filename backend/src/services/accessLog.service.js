import crypto from "crypto";
import { ensureFeatureSchema, query } from "../config/db.js";

function truncate(value, max) {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (!v) return null;
  return v.length > max ? v.slice(0, max) : v;
}

export function getClientIp(req) {
  const forwarded = req?.headers?.["x-forwarded-for"];
  const raw = typeof forwarded === "string" && forwarded ? forwarded.split(",")[0] : req?.ip || req?.socket?.remoteAddress || "";
  return String(raw || "").trim();
}

export function hashIp(ip) {
  const value = String(ip || "").trim();
  if (!value) return null;
  const salt = process.env.IP_HASH_SALT || process.env.JWT_SECRET || "archivia";
  return crypto.createHash("sha256").update(`${salt}:${value}`).digest("hex").slice(0, 32);
}

export function hashShareToken(token) {
  const value = String(token || "").trim();
  if (!value) return null;
  return crypto.createHash("sha256").update(value).digest("hex").slice(0, 32);
}

// Hash d'un jeton de session : permet de reconnaître la session courante dans
// l'historique sans jamais stocker le JWT lui-même.
export function hashSessionToken(token) {
  const value = String(token || "").trim();
  if (!value) return null;
  const salt = process.env.IP_HASH_SALT || process.env.JWT_SECRET || "archivia";
  return crypto.createHash("sha256").update(`${salt}:${value}`).digest("hex").slice(0, 32);
}

export function getRequestToken(req) {
  if (req?.cookies?.token) return req.cookies.token;
  const authorization = req?.headers?.authorization;
  if (typeof authorization === "string" && authorization.startsWith("Bearer ")) {
    return authorization.slice(7);
  }
  return null;
}

export async function logAccess({ req, userId = null, action, documentId = null, shareToken = null, meta = null }) {
  try {
    await ensureFeatureSchema();
    const ip = getClientIp(req);
    await query(
      `INSERT INTO access_logs (user_id, action, document_id, share_token_hash, ip_hash, user_agent, meta)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
      [
        userId || null,
        action,
        documentId || null,
        hashShareToken(shareToken),
        hashIp(ip),
        truncate(req?.headers?.["user-agent"], 300),
        JSON.stringify(meta && typeof meta === "object" ? meta : {})
      ]
    );
  } catch (err) {
    // Never block the user flow because of an audit/logging failure.
    console.error("access_log_failed", { action, message: err?.message || String(err) });
  }
}
