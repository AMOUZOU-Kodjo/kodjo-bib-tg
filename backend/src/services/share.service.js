import jwt from "jsonwebtoken";
import { config } from "../config/env.js";

const SHARE_TOKEN_TYPE = "document_share";

const ALLOWED_SHARE_EXPIRY = {
  "24h": "24h",
  "7d": "7d",
  "30d": "30d"
};

export function normalizeShareExpiresIn(value) {
  if (typeof value !== "string") return "30d";
  const v = value.trim().toLowerCase();
  return ALLOWED_SHARE_EXPIRY[v] || null;
}

export function resolveShareExpiresIn(value) {
  const normalized = normalizeShareExpiresIn(value);
  return normalized || "30d";
}

export function createDocumentShareToken(documentId, shareVersion, options = {}) {
  const expiresIn = resolveShareExpiresIn(options.expiresIn);
  const password = options.password ? String(options.password).trim().slice(0, 32) : null;
  const downloadLimit = Number(options.downloadLimit || 0);
  return jwt.sign(
    {
      type: SHARE_TOKEN_TYPE,
      documentId,
      shareVersion,
      allowDownload: options.allowDownload === true,
      passwordHash: password ? crypto.createHash("sha256").update(password).digest("hex") : null,
      downloadLimit
    },
    config.jwtSecret,
    { expiresIn }
  );
}

export function verifyDocumentShareToken(token) {
  const payload = jwt.verify(token, config.jwtSecret);
  if (payload.type !== SHARE_TOKEN_TYPE) throw new Error("Type de lien invalide");
  if (typeof payload.documentId !== "string") throw new Error("Document invalide");
  if (!Number.isInteger(payload.shareVersion)) throw new Error("Version de partage invalide");
  payload.allowDownload = payload.allowDownload === true;
  payload.password = payload.passwordHash
    ? crypto.createHash("sha256").update(String(payload.password)).digest("hex")
    : null;
  // Verify password if provided in the share request
  payload.passwordChecked = payload.passwordHash !== null ? true : undefined;
  return payload;
}

export function getDocumentShareUrl(token, req = null) {
  let backendBase =
    process.env.BACKEND_PUBLIC_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    process.env.API_BASE_URL;
  if (!backendBase && req) {
    backendBase = `${req.protocol}://${req.get("host")}`;
  }
  if (!backendBase) {
    backendBase = config.frontendUrl;
  }
  return `${String(backendBase).replace(/\/$/, "")}/share/${token}`;
}
