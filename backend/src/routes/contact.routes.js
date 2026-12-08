import express from "express";
import { authRequired, requireVerified } from "../middlewares/auth.js";
import { contactLimiter } from "../middlewares/rateLimit.js";
import { honeypot, verifyTurnstile } from "../middlewares/spam.js";
import { pool } from "../config/db.js";
import { sendEmail } from "../services/email.service.js";
import { buildContactEmail } from "../services/emailTemplates.js";
import { config } from "../config/env.js";
import { getSettings } from "../services/settings.service.js";
import { collectFieldErrors, hasFieldErrors, validationError } from "../utils/validation.js";

const router = express.Router();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function asString(value) {
  return typeof value === "string" ? value : "";
}

router.post("/support", contactLimiter, honeypot, verifyTurnstile, async (req, res, next) => {
  try {
    const name = asString(req.body.name).replace(/[\r\n]+/g, " ").trim();
    const email = asString(req.body.email).trim().toLowerCase();
    const safeSubject = asString(req.body.subject).replace(/[\r\n]+/g, " ").trim();
    const message = asString(req.body.message).trim();
    const fieldErrors = collectFieldErrors([
      ["name", !name, "Le nom est requis"],
      ["name", Boolean(name) && name.length > 80, "Le nom ne doit pas dépasser 80 caractères"],
      ["email", !email, "L'adresse e-mail est requise"],
      ["email", Boolean(email) && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)), "Adresse e-mail invalide"],
      ["subject", !safeSubject, "Le sujet est requis"],
      ["subject", Boolean(safeSubject) && safeSubject.length > 150, "Le sujet ne doit pas dépasser 150 caractères"],
      ["message", !message, "Le message est requis"],
      ["message", Boolean(message) && message.length > 3000, "Le message ne doit pas dépasser 3000 caractères"]
    ]);
    if (hasFieldErrors(fieldErrors)) return validationError(res, fieldErrors);
    const settings = await getSettings();
    const recipientEmail = settings.contactEmail || process.env.CONTACT_EMAIL || config.brevo.senderEmail;

    if (!recipientEmail) {
      console.error("Contact support: no recipient email configured");
      return res.status(500).json({
        error: {
          code: "EMAIL_NOT_CONFIGURED",
          message: "L'envoi du message est temporairement indisponible."
        }
      });
    }

    const { html, text } = buildContactEmail({
      intro: `Un nouveau message a été envoyé depuis le formulaire de contact du site ${settings.siteName}.`,
      fromName: name,
      fromEmail: email,
      subject: safeSubject,
      message,
      recipientName: `l'équipe ${settings.siteName}`,
      contextLabel: "Formulaire de contact",
      siteName: settings.siteName
    });

    try {
      await sendEmail({
        to: recipientEmail,
        toName: settings.siteName,
        subject: `[${settings.siteName}] Nouveau message : ${safeSubject}`,
        html,
        text,
        replyTo: { email, name }
      });
    } catch (err) {
      console.error("Contact support email failed:", err.message);
      return res.status(502).json({
        error: {
          code: "EMAIL_SEND_FAILED",
          message: "L'envoi du message a échoué. Réessayez plus tard."
        }
      });
    }

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post("/", authRequired, requireVerified, contactLimiter, honeypot, verifyTurnstile, async (req, res, next) => {
  try {
    const toUserId = asString(req.body.toUserId).trim();
    const documentId = req.body.documentId ? asString(req.body.documentId).trim() : null;
    const safeSubject = asString(req.body.subject).replace(/[\r\n]+/g, " ").trim();
    const message = asString(req.body.message).trim();
    const fieldErrors = collectFieldErrors([
      ["toUserId", !toUserId, "Destinataire requis"],
      ["toUserId", Boolean(toUserId) && !UUID_RE.test(toUserId), "Destinataire invalide"],
      ["documentId", Boolean(documentId) && !UUID_RE.test(documentId), "Document invalide"],
      ["subject", !safeSubject, "Le sujet est requis"],
      ["subject", Boolean(safeSubject) && safeSubject.length > 150, "Le sujet ne doit pas dépasser 150 caractères"],
      ["message", !message, "Le message est requis"],
      ["message", Boolean(message) && message.length > 3000, "Le message ne doit pas dépasser 3000 caractères"]
    ]);
    if (hasFieldErrors(fieldErrors)) return validationError(res, fieldErrors);
    if (toUserId === req.user.id) return res.status(400).json({ error: { code: "FORBIDDEN", message: "Impossible de vous contacter vous-même" } });

    const ownerRes = await pool.query("SELECT email, display_name FROM users WHERE id = $1", [toUserId]);
    if (ownerRes.rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Destinataire introuvable" } });
    const fromRes = await pool.query("SELECT email, display_name FROM users WHERE id = $1", [req.user.id]);

    let documentTitle = null;
    let documentUrl = null;
    if (documentId) {
      const docRes = await pool.query("SELECT title FROM documents WHERE id = $1 AND visibility = 'public'", [documentId]);
      if (docRes.rows.length > 0) {
        documentTitle = docRes.rows[0].title;
        documentUrl = `${config.frontendUrl}/documents/${documentId}`;
      }
    }

    const from = fromRes.rows[0];
    const owner = ownerRes.rows[0];
    const settings = await getSettings();
    const { html, text } = buildContactEmail({
      intro: documentTitle
        ? `Vous avez reçu un nouveau message concernant votre document « ${documentTitle} ».`
        : `Vous avez reçu un nouveau message depuis la plateforme ${settings.siteName}.`,
      fromName: from.display_name,
      fromEmail: from.email,
      subject: safeSubject,
      message,
      documentTitle,
      documentUrl,
      recipientName: owner.display_name,
      contextLabel: "Nouveau message",
      siteName: settings.siteName
    });

    try {
      await sendEmail({
        to: owner.email,
        toName: owner.display_name,
        subject: documentTitle ? `[${settings.siteName}] Message concernant : ${documentTitle.replace(/[\r\n]+/g, " ")}` : `[${settings.siteName}] ${safeSubject}`,
        html,
        text,
        replyTo: { email: from.email, name: from.display_name }
      });
    } catch (err) {
      console.error("Contact author email failed:", err.message);
      return res.status(502).json({
        error: { code: "EMAIL_SEND_FAILED", message: "L'envoi du message a échoué. Réessayez plus tard." }
      });
    }

    await pool.query("INSERT INTO contact_messages (from_user_id, to_user_id, document_id, subject) VALUES ($1,$2,$3,$4)", [req.user.id, toUserId, documentId || null, safeSubject]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
