import rateLimit from "express-rate-limit";

/*
 * Limites par formulaire.
 *
 * Les routes publiques sont limitées par IP ; les routes authentifiées par
 * utilisateur (pour ne pas pénaliser tout un réseau partagé). Les réponses
 * gardent le contrat `{ error: { code, message } }`.
 */

function rateLimitBody(message) {
  return { error: { code: "RATE_LIMIT", message } };
}

function keyGenerator(req) {
  return req.user?.id ? `user:${req.user.id}` : `ip:${req.ip}`;
}

function createLimiter({ windowMs, max, message, keyGenerator: customKeyGenerator, skipFailedRequests = false }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    keyGenerator: customKeyGenerator || keyGenerator,
    skipFailedRequests,
    message: rateLimitBody(message)
  });
}

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: rateLimitBody("Trop de tentatives, réessayez plus tard")
});

export const registerLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: 6,
  message: "Trop de créations de compte depuis ce réseau. Réessayez plus tard.",
  keyGenerator: (req) => `ip:${req.ip}`
});

export const passwordResetLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: "Trop de demandes de réinitialisation. Réessayez plus tard.",
  keyGenerator: (req) => `ip:${req.ip}`
});

export const commentLimiter = createLimiter({
  windowMs: 10 * 60 * 1000,
  max: 12,
  message: "Trop de commentaires en peu de temps. Patientez un instant."
});

export const reportLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: "Trop de signalements en peu de temps. Réessayez plus tard."
});

export const sellerApplyLimiter = createLimiter({
  windowMs: 24 * 60 * 60 * 1000,
  max: 5,
  message: "Trop de demandes vendeur. Réessayez demain."
});

export const payoutLimiter = createLimiter({
  windowMs: 24 * 60 * 60 * 1000,
  max: 5,
  message: "Trop de demandes de retrait. Réessayez demain."
});

export const creditOrderLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: 8,
  message: "Trop de commandes de crédits en peu de temps. Réessayez plus tard."
});

export const newsArticleLimiter = createLimiter({
  windowMs: 24 * 60 * 60 * 1000,
  max: 5,
  message: "Trop de publications en peu de temps. Réessayez demain."
});

export const contactLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: "Limite de messages atteinte",
  skipFailedRequests: true
});

export const uploadLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: "Limite d'upload atteinte"
});

// Mesure d'audience : large pour ne pas perdre de pages vues légitimes, mais
// suffisant pour empêcher un script de gonfler les compteurs.
export const analyticsLimiter = createLimiter({
  windowMs: 60 * 1000,
  max: 90,
  message: "Limite de mesure d'audience atteinte",
  keyGenerator: (req) => `ip:${req.ip}`
});

export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: rateLimitBody("Trop de requêtes, réessayez plus tard")
});
