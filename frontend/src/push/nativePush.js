import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { registerDevicePushToken, unregisterDevicePushToken } from "../api/notifications";

const CHANNEL_ID = "archivia-notifications";
const SITE_ORIGIN = "https://biblio-archivia.me";

let started = false;
let starting = null;
let token = null;
let registeredUserId = null;
let currentUserId = null;

function isNative() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
}

function safePath(value) {
  const path = String(value || "");
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) return null;
  return path.slice(0, 1000);
}

function refreshInAppNotifications() {
  window.dispatchEvent(new Event("live:notifications"));
}

function openNotificationTarget(value) {
  const path = safePath(value);
  if (!path) return;
  // Rester dans la WebView : le domaine est autorisé dans capacitor.config.json.
  window.location.href = `${SITE_ORIGIN}${path}`;
}

async function sendTokenToBackend(userId, force = false) {
  if (!token || !userId || (!force && registeredUserId === userId)) return;
  await registerDevicePushToken({ token, platform: "android" });
  registeredUserId = userId;
}

async function setupListeners() {
  await PushNotifications.removeAllListeners();

  await PushNotifications.addListener("registration", async (event) => {
    const value = String(event?.value || "").trim();
    if (!value) return;
    const previous = token;
    token = value;
    if (previous && previous !== value) {
      unregisterDevicePushToken({ token: previous }).catch((err) => {
        console.error("Nettoyage de l'ancien token FCM impossible:", err.message);
      });
    }
    try {
      await sendTokenToBackend(currentUserId, true);
    } catch (err) {
      console.error("Enregistrement du token FCM impossible:", err.message);
    }
  });

  await PushNotifications.addListener("registrationError", (error) => {
    console.error("Erreur d'enregistrement FCM:", error?.error || "inconnue");
  });

  await PushNotifications.addListener("pushNotificationReceived", () => {
    refreshInAppNotifications();
  });

  await PushNotifications.addListener("pushNotificationActionPerformed", (event) => {
    refreshInAppNotifications();
    openNotificationTarget(event?.notification?.data?.url || event?.notification?.link);
  });
}

export function isNativePushAvailable() {
  return isNative();
}

export async function startNativePush(userId) {
  if (!isNative() || !userId) return;

  if (started && token) {
    await sendTokenToBackend(userId);
    return;
  }
  if (started && !token) started = false;
  if (starting) return starting;

  currentUserId = userId;
  starting = (async () => {
    try {
      await PushNotifications.createChannel({
        id: CHANNEL_ID,
        name: "Notifications Archivia",
        description: "Commentaires, messages, ventes et mises à jour du compte",
        importance: 4,
        visibility: 1,
        vibration: true
      });
      const permission = await PushNotifications.requestPermissions();
      if (permission.receive !== "granted") return;
      await setupListeners();
      await PushNotifications.register();
      started = true;
    } catch (err) {
      console.error("Activation des notifications natives impossible:", err.message);
    } finally {
      starting = null;
    }
  })();

  return starting;
}

export async function stopNativePush() {
  if (!isNative()) return;
  const currentToken = token;
  token = null;
  registeredUserId = null;
  currentUserId = null;
  try {
    if (currentToken) await unregisterDevicePushToken({ token: currentToken });
  } catch (err) {
    console.error("Désinscription du token FCM impossible:", err.message);
  }
}
