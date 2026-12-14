import crypto from "crypto";
import bcrypt from "bcryptjs";
import { config } from "../config/env.js";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const PERIOD_SECONDS = 30;

/*
 * TOTP (RFC 6238) en SHA-1/6 chiffres, compatible Google Authenticator et
 * Authy. Le secret est chiffré au repos avec une clé applicative : ce n'est
 * PAS du chiffrement de bout en bout, l'application peut le déchiffrer pour
 * vérifier les codes.
 */
function encryptionKey() {
  return crypto.scryptSync(String(config.jwtSecret), "archivia-2fa-v1", 32);
}

export function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

export function base32Decode(input) {
  const cleaned = String(input || "").toUpperCase().replace(/=+$/, "").replace(/\s+/g, "");
  if (!cleaned || /[^A-Z2-7]/.test(cleaned)) throw new Error("Secret TOTP invalide");
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const char of cleaned) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index < 0) throw new Error("Secret TOTP invalide");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret() {
  return base32Encode(crypto.randomBytes(20));
}

export function encryptTotpSecret(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(plain), "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString("base64")).join(".");
}

export function decryptTotpSecret(stored) {
  try {
    const [ivPart, tagPart, dataPart] = String(stored || "").split(".");
    if (!ivPart || !tagPart || !dataPart) return null;
    const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivPart, "base64"));
    decipher.setAuthTag(Buffer.from(tagPart, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(dataPart, "base64")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

function totpAt(secret, counter) {
  const buffer = Buffer.alloc(8);
  buffer.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  buffer.writeUInt32BE(counter >>> 0, 4);
  const hmac = crypto.createHmac("sha1", base32Decode(secret)).update(buffer).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary = ((hmac[offset] & 0x7f) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
  return String(binary % 1000000).padStart(6, "0");
}

export function verifyTotp(secret, code, { window = 1, now = Date.now() } = {}) {
  const candidate = String(code || "").trim();
  if (!/^\d{6}$/.test(candidate) || !secret) return false;
  const counter = Math.floor(now / 1000 / PERIOD_SECONDS);
  const expected = Buffer.from(candidate);
  for (let delta = -window; delta <= window; delta += 1) {
    const actual = Buffer.from(totpAt(secret, counter + delta));
    if (actual.length === expected.length && crypto.timingSafeEqual(actual, expected)) return true;
  }
  return false;
}

export function buildOtpauthUrl(email, secret) {
  const label = encodeURIComponent(`Archivia:${email || "compte"}`);
  return `otpauth://totp/${label}?secret=${encodeURIComponent(secret)}&issuer=Archivia&algorithm=SHA1&digits=6&period=${PERIOD_SECONDS}`;
}

export function generateBackupCodes(count = 8) {
  return Array.from({ length: count }, () => {
    const raw = crypto.randomBytes(5).toString("hex").toUpperCase();
    return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8)}`;
  });
}

export function normalizeBackupCode(value) {
  return String(value || "").toUpperCase().replace(/[\s-]/g, "");
}

export async function hashBackupCode(code) {
  return bcrypt.hash(normalizeBackupCode(code), 10);
}

export async function verifyBackupCode(code, hash) {
  return bcrypt.compare(normalizeBackupCode(code), hash);
}
