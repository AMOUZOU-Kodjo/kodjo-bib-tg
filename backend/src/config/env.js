import dotenv from "dotenv";
dotenv.config();

function nonNegativeInt(value, fallback) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

function positiveNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function commissionRate(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 0.5 ? parsed : fallback;
}

export const config = {
  port: process.env.PORT || 4000,
  nodeEnv: process.env.NODE_ENV || "development",
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:5173",
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET
  },
  r2: {
    accountId: process.env.R2_ACCOUNT_ID || null,
    endpoint: process.env.R2_ENDPOINT || null,
    bucket: process.env.R2_BUCKET || null,
    accessKeyId: process.env.R2_ACCESS_KEY_ID || null,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || null
  },
  brevo: {
    apiKey: process.env.BREVO_API_KEY,
    senderEmail: process.env.BREVO_SENDER_EMAIL,
    senderName: process.env.BREVO_SENDER_NAME || "Archivia"
  },
  telegram: {
    botToken: process.env.TELEGRAM_BOT_TOKEN,
    channelId: process.env.TELEGRAM_CHANNEL_ID || "@kodjobibtg",
    adminChatId: process.env.TELEGRAM_ADMIN_CHAT_ID || null,
    newsSyncSecret: process.env.TELEGRAM_NEWS_SYNC_SECRET || "",
    newsMaxPerRun: positiveNumber(process.env.TELEGRAM_NEWS_MAX_PER_RUN, 3)
  },
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || "",
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    callbackUrl: process.env.GOOGLE_CALLBACK_URL || ""
  },
  push: {
    publicKey: process.env.VAPID_PUBLIC_KEY,
    privateKey: process.env.VAPID_PRIVATE_KEY,
    subject: process.env.VAPID_SUBJECT || "https://biblio-archivia.me"
  },
  // FCM natif pour l'APK Capacitor. Le compte de service reste côté serveur :
  // jamais exposé au frontend ni embarqué dans l'APK.
  fcm: {
    projectId: process.env.FCM_PROJECT_ID || "",
    serviceAccountJson: process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "",
    serviceAccountBase64: process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 || ""
  },
  contactEmail: process.env.CONTACT_EMAIL || process.env.BREVO_SENDER_EMAIL || null,
  turnstile: {
    secretKey: process.env.TURNSTILE_SECRET_KEY || "",
    siteKey: process.env.TURNSTILE_SITE_KEY || ""
  },
  openAlexApiKey: process.env.OPENALEX_API_KEY || "",
  maxFileSizeMb: positiveNumber(process.env.MAX_FILE_SIZE_MB, 10),
  creditsInitiaux: nonNegativeInt(process.env.CREDITS_INITIAUX, 0),
  creditsParUpload: nonNegativeInt(process.env.CREDITS_PAR_UPLOAD, 2),
  // Garde-fous de la vente : prix minimum d'un document payant et montant
  // minimum d'une demande de retrait. Configurables sans redéploiement de code.
  minDocumentPriceXof: nonNegativeInt(process.env.MIN_DOCUMENT_PRICE_XOF, 500),
  minPayoutXof: nonNegativeInt(process.env.MIN_PAYOUT_XOF, 5000),
  maxPayoutXof: nonNegativeInt(process.env.MAX_PAYOUT_XOF, 500000),
  // Taux de commission prélevé sur chaque vente (0.10 = 10 %). Surchargeable
  // depuis l'administration pour ajuster la marge sans redéploiement.
  commissionRate: commissionRate(process.env.COMMISSION_RATE, 0.10),
  // Délai de sécurité (en heures) avant qu'une vente ne devienne retirable.
  // Couvre les litiges et remboursements éventuels après paiement.
  payoutDelayHours: nonNegativeInt(process.env.MIN_PAYOUT_DELAY_HOURS, 48),
  // Mise en avant payante d'un document, réglée en crédits.
  featuredCostCredits: nonNegativeInt(process.env.FEATURED_COST_CREDITS, 10),
  featuredDurationDays: nonNegativeInt(process.env.FEATURED_DURATION_DAYS, 30),
  publicBrowsing: process.env.PUBLIC_BROWSING !== "false",
  salesEnabled: process.env.SALES_ENABLED === "true",
  saspay: {
    apiKey: process.env.SASPAY_API_KEY || "",
    webhookSecret: process.env.SASPAY_WEBHOOK_SECRET || "",
    baseUrl: process.env.SASPAY_BASE_URL || "https://api.saspay.me/api/v1",
    country: process.env.SASPAY_COUNTRY || "TG",
    currency: process.env.SASPAY_CURRENCY || "XOF",
    defaultFeeMode: process.env.SASPAY_DEFAULT_FEE_MODE || "ADD_ON",
    webhookToleranceSeconds: nonNegativeInt(process.env.SASPAY_WEBHOOK_TOLERANCE_SECONDS, 300),
    timeoutMs: positiveNumber(process.env.SASPAY_REQUEST_TIMEOUT_MS, 15000),
    maxRetries: nonNegativeInt(process.env.SASPAY_MAX_RETRIES, 2)
  }
};

if (!config.databaseUrl) {
  throw new Error("DATABASE_URL est requis");
}
if (!config.jwtSecret) {
  throw new Error("JWT_SECRET est requis");
}
if (config.nodeEnv === "production" && String(config.jwtSecret).length < 32) {
  throw new Error("JWT_SECRET doit contenir au moins 32 caractères en production");
}
