import { applicationDefault, cert, getApps, initializeApp } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";
import { query } from "../config/db.js";
import { config } from "../config/env.js";

const CHANNEL_ID = "archivia-notifications";
const INVALID_TOKEN_CODES = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token"
]);

let ready = false;
let initFailed = false;
let app = null;

function readServiceAccount() {
  const raw = config.fcm.serviceAccountBase64
    ? Buffer.from(config.fcm.serviceAccountBase64, "base64").toString("utf8")
    : config.fcm.serviceAccountJson;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch (err) {
    console.error("Compte de service FCM invalide:", err.message);
    return null;
  }
}

function initialize() {
  if (ready || initFailed) return ready;
  const serviceAccount = readServiceAccount();
  if (!serviceAccount && !process.env.GOOGLE_APPLICATION_CREDENTIALS) return false;

  try {
    app = getApps()[0] || initializeApp({
      credential: serviceAccount ? cert(serviceAccount) : applicationDefault(),
      projectId: config.fcm.projectId || serviceAccount?.project_id || undefined
    });
    getMessaging(app);
    ready = true;
  } catch (err) {
    initFailed = true;
    console.error("Initialisation FCM impossible:", err.message);
  }
  return ready;
}

export function isFcmConfigured() {
  return initialize();
}

function buildMessage(token, payload) {
  const data = {};
  const notificationId = String(payload.notificationId || "");
  const type = String(payload.type || "");
  const url = String(payload.url || "/");
  if (notificationId) data.notificationId = notificationId;
  if (type) data.type = type;
  data.url = url;

  return {
    token,
    notification: {
      title: String(payload.title || "Archivia").slice(0, 120),
      body: String(payload.body || "").slice(0, 240)
    },
    data,
    android: {
      priority: "high",
      notification: { channelId: CHANNEL_ID }
    }
  };
}

async function removeInvalidTokens(tokens) {
  if (tokens.length === 0) return;
  await query("DELETE FROM device_push_tokens WHERE token = ANY($1::text[])", [tokens])
    .catch((err) => console.error("Nettoyage des tokens FCM invalides:", err.message));
}

async function sendToTokens(tokens, payload) {
  if (!initialize() || tokens.length === 0) return;
  const messaging = getMessaging(app);
  const invalid = [];

  for (let index = 0; index < tokens.length; index += 500) {
    const chunk = tokens.slice(index, index + 500);
    const result = await messaging.sendEach(chunk.map((token) => buildMessage(token, payload)));
    result.responses.forEach((response, responseIndex) => {
      if (response.success) return;
      if (INVALID_TOKEN_CODES.has(response.error?.code)) invalid.push(chunk[responseIndex]);
      else console.error("Échec FCM:", response.error?.code || response.error?.message);
    });
  }

  await removeInvalidTokens(invalid);
}

export async function sendFcmToUser(userId, payload) {
  if (!initialize()) return;
  const result = await query("SELECT token FROM device_push_tokens WHERE user_id = $1", [userId]);
  await sendToTokens(result.rows.map((row) => row.token), payload);
}

export async function sendFcmToUsers(userIds, payload) {
  if (!initialize() || userIds.length === 0) return;
  const result = await query(
    "SELECT token FROM device_push_tokens WHERE user_id = ANY($1::uuid[])",
    [userIds]
  );
  await sendToTokens(result.rows.map((row) => row.token), payload);
}
