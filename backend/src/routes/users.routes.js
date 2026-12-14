import express from "express";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { ensureFeatureSchema, ensureSecuritySchema, query } from "../config/db.js";
import { authRequired, optionalAuth, requireVerified } from "../middlewares/auth.js";
import { authLimiter, creditOrderLimiter, uploadLimiter } from "../middlewares/rateLimit.js";
import { uploadAvatarSingle, validateAvatarBuffer } from "../middlewares/upload.js";
import { deleteAvatar, deletePreview, deleteRaw, getDocumentThumbnailUrl, uploadAvatar } from "../services/cloudinary.service.js";
import { config } from "../config/env.js";
import { getSettings } from "../services/settings.service.js";
import { createNotification, notifyNewFollower } from "../services/notificationCenter.service.js";
import { notifyTelegramCreditOrder } from "../services/telegram.service.js";
import {
  cancelCreditOrder,
  createCreditOrder,
  getCreditOrderSummary,
  normalizeOperator,
  submitCreditOrder
} from "../services/creditOrders.service.js";
import {
  attachCheckoutSession,
  attachSoftPayPayment,
  confirmPaymentOtp,
  createCheckoutSession,
  createSoftPayPayment,
  getCheckoutSessionStatus,
  getPayinRates,
  retryPayment,
  settleSasPayPayment,
  softPayNetworkForOperator,
  updatePaymentCheck,
  verifyPayment
} from "../services/saspay.service.js";
import { collectFieldErrors, hasFieldErrors, validationError } from "../utils/validation.js";
import { normalizeRecommendationProfileInput } from "../services/recommendationProfile.service.js";
import { buildAccountExport, ExportLimitError } from "../services/accountExport.service.js";
import { fetchDocumentBuffer } from "../services/documentStream.service.js";
import { logAccess } from "../services/accessLog.service.js";

const router = express.Router();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function normalizePhone(value) {
  const phone = String(value || "").replace(/[\s().-]/g, "");
  return /^\+?\d{8,15}$/.test(phone) ? phone : null;
}

function saspayErrorResponse(res, err) {
  if (err.code === "SASPAY_NOT_CONFIGURED") {
    return res.status(503).json({ error: { code: err.code, message: err.message } });
  }
  if (err.status === 401) {
    return res.status(502).json({ error: { code: "PAYMENT_PROVIDER_ERROR", message: "Clé SasPay invalide pour cet environnement" } });
  }
  if (err.status === 403) {
    return res.status(502).json({ error: { code: "PAYMENT_PROVIDER_ERROR", message: err.message || "Accès SasPay refusé (scope PAYIN requis)" } });
  }
  if (err.status === 409 || err.code?.startsWith?.("idempotency")) {
    return res.status(409).json({ error: { code: "PAYMENT_CONFLICT", message: "Une tentative de paiement est déjà en cours" } });
  }
  if (err.status === 422 || err.status === 400 || err.status === 404) {
    return res.status(502).json({ error: { code: "PAYMENT_REJECTED", message: err.message } });
  }
  if (err.status === 429 || err.status >= 500 || err.code?.startsWith?.("SASPAY_")) {
    return res.status(502).json({ error: { code: "PAYMENT_PROVIDER_ERROR", message: err.message } });
  }
  return res.status(500).json({ error: { code: "PAYMENT_ERROR", message: err.message || "Erreur de paiement" } });
}

router.param("id", (req, res, next, id) => {
  if (!UUID_RE.test(id)) {
    return res.status(400).json({ error: { code: "INVALID_ID", message: "Identifiant invalide" } });
  }
  next();
});

router.use(async (req, res, next) => {
  try {
    await ensureSecuritySchema();
    next();
  } catch (err) {
    next(err);
  }
});

function mapDocumentRow(row) {
  let thumbnail = null;
  try {
    thumbnail = getDocumentThumbnailUrl(row.cloudinary_public_id, row.mime_type, row.preview_public_id);
  } catch {
    thumbnail = null;
  }
  const { cloudinary_public_id, preview_public_id, ...doc } = row;
  return { ...doc, thumbnail };
}

router.get("/me/documents", authRequired, async (req, res, next) => {
  try {
    const resDocs = await query(
      `SELECT id, title, description, category, category_id, tags, visibility, share_enabled, original_filename, mime_type, cloudinary_public_id, preview_public_id, size_bytes, price, seller_whatsapp,
              view_count, download_count, like_count, comment_count, featured_until, featured_at, created_at
       FROM documents
       WHERE owner_id = $1 AND deleted_at IS NULL
       ORDER BY created_at DESC`,
      [req.user.id]
    );
    const documents = resDocs.rows.map((row) => {
      let thumbnail = null;
      try {
        thumbnail = getDocumentThumbnailUrl(row.cloudinary_public_id, row.mime_type, row.preview_public_id);
      } catch (e) {
        thumbnail = null;
      }
      const { cloudinary_public_id, preview_public_id, share_enabled, ...doc } = row;
      return { ...doc, thumbnail, shareEnabled: share_enabled };
    });
    res.json({ documents });
  } catch (err) {
    next(err);
  }
});

/*
 * Export complet de SON compte : fichiers + métadonnées, sans données d'un
 * autre utilisateur. Le nombre de documents est plafonné pour éviter un
 * export interminable ou une pression mémoire excessive.
 */
router.get("/me/trash", authRequired, async (req, res, next) => {
  try {
    const resDocs = await query(
      `SELECT id, title, original_filename, mime_type, size_bytes, deleted_at,
              (deleted_at + interval '30 days') AS restore_until
       FROM documents
       WHERE owner_id = $1 AND deleted_at IS NOT NULL
       ORDER BY deleted_at DESC
       LIMIT 100`,
      [req.user.id]
    );
    res.json({ documents: resDocs.rows, retentionDays: 30 });
  } catch (err) {
    next(err);
  }
});

router.get("/me/export", authRequired, async (req, res, next) => {
  try {
    const docsRes = await query(
      `SELECT id, title, description, category, tags, visibility, price, original_filename, mime_type,
              size_bytes, cloudinary_public_id, created_at, view_count, download_count, like_count
       FROM documents
       WHERE owner_id = $1
       ORDER BY created_at DESC
       LIMIT 201`,
      [req.user.id]
    );
    if (docsRes.rows.length > 200) {
      return res.status(413).json({
        error: {
          code: "EXPORT_TOO_MANY_DOCUMENTS",
          message: "Trop de documents à exporter. Contactez le support pour un export complet."
        }
      });
    }
    const userRes = await query(
      `SELECT id, email, display_name, account_type, profile_type, education_level, field_of_study,
              institution, interests, learning_goal, created_at
       FROM users WHERE id = $1`,
      [req.user.id]
    );
    const { buffer, metadata } = await buildAccountExport({
      user: userRes.rows[0] || req.user,
      documents: docsRes.rows,
      fetchFile: fetchDocumentBuffer
    });
    await logAccess({
      req,
      userId: req.user.id,
      action: "account.export",
      meta: { outcome: "success", documentCount: metadata.totals.documents, failedCount: metadata.failedDocuments.length }
    });
    const date = new Date().toISOString().slice(0, 10);
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="archivia-export-${date}.zip"`);
    res.setHeader("Cache-Control", "no-store");
    res.send(buffer);
  } catch (err) {
    if (err instanceof ExportLimitError) {
      return res.status(413).json({ error: { code: err.code, message: err.message } });
    }
    next(err);
  }
});

router.get("/me/favorites", authRequired, async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    const page = Math.min(Math.max(1, Number(req.query.page) || 1), 10000);
    const limit = Math.min(Math.max(1, Number(req.query.limit) || 12), 50);
    const offset = (page - 1) * limit;
    let visibilityFilter = "AND d.deleted_at IS NULL";
    if (req.user.role !== "admin") visibilityFilter += " AND (d.visibility = 'public' OR d.owner_id = $1)";
    const params = [req.user.id];
    const countRes = await query(
      `SELECT COUNT(*)::int AS total
       FROM favorites f JOIN documents d ON d.id = f.document_id
       WHERE f.user_id = $1 ${visibilityFilter}`,
      params
    );
    const listRes = await query(
      `SELECT d.id, d.title, d.description, d.category, d.tags, d.visibility, d.original_filename, d.mime_type, d.price, d.seller_whatsapp,
              d.cloudinary_public_id, d.preview_public_id, d.size_bytes, d.download_count, d.like_count,
              d.comment_count, d.created_at, u.display_name AS author_name, u.id AS owner_id
       FROM favorites f
       JOIN documents d ON d.id = f.document_id
       JOIN users u ON u.id = d.owner_id
       WHERE f.user_id = $1 ${visibilityFilter}
       ORDER BY f.created_at DESC
       LIMIT $2 OFFSET $3`,
      [...params, limit, offset]
    );
    res.json({
      documents: listRes.rows.map(mapDocumentRow),
      total: countRes.rows[0].total,
      page,
      limit
    });
  } catch (err) {
    next(err);
  }
});

router.get("/me/credits", authRequired, async (req, res, next) => {
  try {
    const userRes = await query("SELECT credits + paid_credits AS credits, paid_credits FROM users WHERE id = $1", [req.user.id]);
    const hist = await query(
      `SELECT ct.id, ct.delta, ct.reason, ct.document_id, ct.created_at, d.title AS document_title
       FROM credit_transactions ct
       LEFT JOIN documents d ON d.id = ct.document_id
       WHERE ct.user_id = $1
       ORDER BY ct.created_at DESC
       LIMIT 50`,
      [req.user.id]
    );
    res.json({ credits: userRes.rows[0]?.credits || 0, paidCredits: userRes.rows[0]?.paid_credits || 0, history: hist.rows });
  } catch (err) {
    next(err);
  }
});

router.get("/me/saspay-rates", authRequired, async (req, res, next) => {
  try {
    const rates = await getPayinRates();
    const supported = new Set(["moov_tg", "togocel"]);
    res.json({
      rates: rates
        .filter((rate) => supported.has(rate.network_code) && rate.payin?.available !== false)
        .map((rate) => ({
          network: rate.network_code,
          name: rate.network_name,
          country: rate.country_code,
          currency: rate.currency,
          otpRequired: Boolean(rate.payin?.otp_required),
          otpInstructions: rate.payin?.otp_instructions || ""
        }))
    });
  } catch (err) {
    if (err.code === "SASPAY_NOT_CONFIGURED") {
      return res.status(503).json({ error: { code: err.code, message: err.message } });
    }
    next(err);
  }
});

router.get("/me/credit-orders", authRequired, async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    const ordersRes = await query(
      `SELECT id, reference, pack_id, pack_label, credits, amount, currency, operator,
              payer_name, transaction_id, status, admin_note, created_at, submitted_at, reviewed_at,
              payment_provider, saspay_payment_id, checkout_session_id, checkout_url, provider_status,
              fee_charge_mode, charged_amount, net_amount, fee_amount, paid_at, verified_at,
              saspay_network, customer_phone, provider_instructions, provider_data
       FROM credit_orders
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.user.id]
    );
    const summary = await getCreditOrderSummary(req.user.id);
    res.json({ orders: ordersRes.rows, summary });
  } catch (err) {
    next(err);
  }
});

router.post("/me/credit-orders", authRequired, creditOrderLimiter, async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    const operator = normalizeOperator(req.body.operator) || "tmoney";
    const paymentProvider = String(req.body.paymentProvider || "manual") === "saspay" ? "saspay" : "manual";
    const { creditPacks = [], tMoneyNumber, moovNumber } = await getSettings();
    const pack = creditPacks.find((item) => item.id === String(req.body.packId ?? ""));
    const number = operator === "tmoney" ? tMoneyNumber : moovNumber;
    const fieldErrors = collectFieldErrors([
      ["packId", !pack, "Sélectionnez un pack de crédits"],
      ["operator", paymentProvider === "manual" && !number, "Cet opérateur n'est pas configuré"]
    ]);
    if (hasFieldErrors(fieldErrors)) return validationError(res, fieldErrors);

    const activeRes = await query(
      `SELECT COUNT(*)::int AS total FROM credit_orders
       WHERE user_id = $1 AND status IN ('awaiting_payment','pending','processing')`,
      [req.user.id]
    );
    if (activeRes.rows[0].total >= 3) {
      return res.status(429).json({ error: { code: "TOO_MANY_ORDERS", message: "Vous avez déjà plusieurs commandes en cours" } });
    }

    const order = await createCreditOrder({ userId: req.user.id, pack, operator, paymentProvider });
    res.status(201).json({ order });
  } catch (err) {
    next(err);
  }
});

router.post("/me/credit-orders/:id/saspay-checkout", authRequired, requireVerified, async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    const orderRes = await query("SELECT * FROM credit_orders WHERE id = $1 AND user_id = $2", [req.params.id, req.user.id]);
    if (orderRes.rows.length === 0) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Commande introuvable" } });
    }
    const order = orderRes.rows[0];
    if (order.payment_provider !== "saspay") {
      return res.status(400).json({ error: { code: "INVALID_PROVIDER", message: "Cette commande n'utilise pas SasPay" } });
    }
    if (["approved", "rejected", "cancelled"].includes(order.status)) {
      return res.status(409).json({ error: { code: "INVALID_STATUS", message: "Cette commande ne peut plus être payée" } });
    }

    if (order.status === "processing" && order.checkout_url) {
      let currentOrder = order;
      if (order.saspay_payment_id) {
        const payment = await verifyPayment(order.saspay_payment_id);
        const settled = await settleSasPayPayment({ orderId: order.id, payment });
        currentOrder = settled.order || order;
      }
      return res.json({ order: currentOrder, checkoutUrl: order.checkout_url, paymentId: order.saspay_payment_id });
    }

    const userRes = await query("SELECT id, email, display_name FROM users WHERE id = $1", [req.user.id]);
    if (userRes.rows.length === 0) {
      return res.status(404).json({ error: { code: "USER_NOT_FOUND", message: "Utilisateur introuvable" } });
    }

    const feeChargeMode = ["ADD_ON", "DEDUCTED"].includes(String(req.body.feeChargeMode || ""))
      ? String(req.body.feeChargeMode)
      : order.fee_charge_mode;
    const idempotencyKey = order.idempotency_key || `credit-order-${order.id}`;
    await query(
      "UPDATE credit_orders SET status = 'processing', provider_status = 'INITIALIZING', idempotency_key = $2, fee_charge_mode = $3 WHERE id = $1",
      [order.id, idempotencyKey, feeChargeMode]
    );

    const session = await createCheckoutSession({
      order: { ...order, idempotencyKey, fee_charge_mode: feeChargeMode },
      user: userRes.rows[0]
    });
    const updated = await attachCheckoutSession({
      orderId: order.id,
      sessionId: session.sessionId,
      checkoutUrl: session.checkoutUrl,
      paymentId: session.paymentId,
      idempotencyKey,
      feeMode: session.feeMode
    });

    return res.json({ order: updated, checkoutUrl: session.checkoutUrl, paymentId: session.paymentId });
  } catch (err) {
    if (err.code === "SASPAY_NOT_CONFIGURED") {
      return res.status(503).json({ error: { code: err.code, message: err.message } });
    }
    if (err.status === 409 || err.code === "SASPAY_CONFLICT") {
      return res.status(409).json({ error: { code: "PAYMENT_CONFLICT", message: "Une tentative de paiement est déjà en cours" } });
    }
    if (err.status || err.code?.startsWith?.("SASPAY_")) {
      return res.status(502).json({ error: { code: "PAYMENT_PROVIDER_ERROR", message: err.message } });
    }
    next(err);
  }
});

router.post("/me/credit-orders/:id/saspay-softpay", authRequired, requireVerified, async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    const orderRes = await query("SELECT * FROM credit_orders WHERE id = $1 AND user_id = $2", [req.params.id, req.user.id]);
    if (orderRes.rows.length === 0) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Commande introuvable" } });
    }
    const order = orderRes.rows[0];
    if (order.payment_provider !== "saspay") {
      return res.status(400).json({ error: { code: "INVALID_PROVIDER", message: "Cette commande n'utilise pas SasPay" } });
    }
    if (["approved", "rejected", "cancelled"].includes(order.status)) {
      return res.status(409).json({ error: { code: "INVALID_STATUS", message: "Cette commande ne peut plus être payée" } });
    }
    if (order.checkout_session_id) {
      return res.status(409).json({ error: { code: "WRONG_FLOW", message: "Cette commande utilise déjà la page de paiement SasPay" } });
    }

    const network = softPayNetworkForOperator(req.body.operator || order.operator);
    if (!network) {
      return validationError(res, { operator: "Opérateur SasPay invalide" }, { code: "INVALID_OPERATOR" });
    }
    const phone = normalizePhone(req.body.phone || order.customer_phone);
    if (!phone) {
      return validationError(res, { phone: "Numéro mobile money invalide" }, { code: "INVALID_PHONE" });
    }

    const rates = await getPayinRates();
    const rate = rates.find((item) => item.network_code === network && item.payin?.available !== false);
    const otp = String(req.body.otp || "").trim();
    if (rate?.payin?.otp_required && !otp) {
      await query("UPDATE credit_orders SET prepayment_otp_required = true, provider_instructions = $2 WHERE id = $1", [
        order.id,
        rate.payin.otp_instructions || ""
      ]);
      return res.status(422).json({
        error: {
          code: "PREPAYMENT_OTP_REQUIRED",
          message: rate.payin.otp_instructions || "Un code OTP pré-paiement est requis pour cet opérateur",
          fields: { otp: rate.payin.otp_instructions || "Un code OTP pré-paiement est requis pour cet opérateur" },
          otpRequired: true
        }
      });
    }

    const userRes = await query("SELECT id, email, display_name FROM users WHERE id = $1", [req.user.id]);
    if (userRes.rows.length === 0) {
      return res.status(404).json({ error: { code: "USER_NOT_FOUND", message: "Utilisateur introuvable" } });
    }

    const idempotencyKey = order.saspay_payment_id ? order.idempotency_key : `softpay-${order.id}`;
    const feeMode = ["ADD_ON", "DEDUCTED"].includes(String(req.body.feeChargeMode || ""))
      ? String(req.body.feeChargeMode)
      : order.fee_charge_mode || config.saspay.defaultFeeMode;
    await query(
      "UPDATE credit_orders SET status = 'processing', provider_status = 'INITIALIZING', idempotency_key = $2, fee_charge_mode = $3, prepayment_otp_required = $4, saspay_network = $5, customer_phone = $6 WHERE id = $1",
      [order.id, idempotencyKey, feeMode, Boolean(rate?.payin?.otp_required || otp), network, phone]
    );

    const payment = await createSoftPayPayment({
      order: { ...order, idempotencyKey, fee_charge_mode: feeMode },
      user: userRes.rows[0],
      phone,
      network,
      otp,
      idempotencyKey
    });
    const updated = await attachSoftPayPayment({
      orderId: order.id,
      paymentId: payment.paymentId,
      network,
      phone,
      checkoutUrl: payment.checkoutUrl,
      instructions: rate?.payin?.otp_instructions || payment.instructions,
      bankTransfer: payment.bankTransfer,
      idempotencyKey,
      feeMode: payment.feeMode,
      status: payment.status || "PENDING"
    });

    const verified = await verifyPayment(payment.paymentId);
    const settled = await settleSasPayPayment({ orderId: order.id, payment: verified });
    return res.json({
      order: settled.order || updated,
      paymentId: payment.paymentId,
      checkoutUrl: payment.checkoutUrl,
      instructions: rate?.payin?.otp_instructions || payment.instructions,
      bankTransfer: payment.bankTransfer,
      status: verified?.status || payment.status
    });
  } catch (err) {
    return saspayErrorResponse(res, err);
  }
});

router.post("/me/credit-orders/:id/saspay-confirm-otp", authRequired, requireVerified, async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    const orderRes = await query("SELECT * FROM credit_orders WHERE id = $1 AND user_id = $2", [req.params.id, req.user.id]);
    if (orderRes.rows.length === 0) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Commande introuvable" } });
    }
    const order = orderRes.rows[0];
    if (order.payment_provider !== "saspay" || !order.saspay_payment_id) {
      return res.status(400).json({ error: { code: "NO_PAYMENT", message: "Aucun paiement SasPay à confirmer" } });
    }
    if (["approved", "rejected", "cancelled"].includes(order.status)) {
      return res.status(409).json({ error: { code: "INVALID_STATUS", message: "Ce paiement ne peut plus être confirmé" } });
    }
    const otp = String(req.body.otp || "").trim();
    if (!/^\d{4,8}$/.test(otp)) {
      return validationError(res, { otp: "Code OTP invalide (4 à 8 chiffres)" }, { code: "INVALID_OTP" });
    }

    await confirmPaymentOtp(order.saspay_payment_id, otp, `otp-${order.saspay_payment_id}-${crypto.randomUUID()}`);
    const verified = await verifyPayment(order.saspay_payment_id);
    const settled = await settleSasPayPayment({ orderId: order.id, payment: verified });
    return res.json({ order: settled.order, status: verified?.status || order.provider_status });
  } catch (err) {
    return saspayErrorResponse(res, err);
  }
});

router.post("/me/credit-orders/:id/saspay-retry", authRequired, requireVerified, async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    const orderRes = await query("SELECT * FROM credit_orders WHERE id = $1 AND user_id = $2", [req.params.id, req.user.id]);
    if (orderRes.rows.length === 0) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Commande introuvable" } });
    }
    const order = orderRes.rows[0];
    if (order.payment_provider !== "saspay" || !order.saspay_payment_id) {
      return res.status(400).json({ error: { code: "NO_PAYMENT", message: "Aucun paiement SasPay à relancer" } });
    }
    if (order.status === "approved") {
      return res.status(409).json({ error: { code: "INVALID_STATUS", message: "Ce paiement est déjà confirmé" } });
    }

    const network = order.saspay_network || softPayNetworkForOperator(order.operator);
    if (!network || !order.customer_phone) {
      return res.status(400).json({ error: { code: "MISSING_SOFTPAY_DATA", message: "Données de paiement direct manquantes" } });
    }
    const retryKey = order.retry_idempotency_key || `retry-${order.saspay_payment_id}-${crypto.randomUUID()}`;
    await query("UPDATE credit_orders SET retry_idempotency_key = $2, status = 'processing' WHERE id = $1", [order.id, retryKey]);

    const retried = await retryPayment(order.saspay_payment_id, {
      network,
      customer: { phone: order.customer_phone },
      idempotencyKey: retryKey
    });
    await query(
      "UPDATE credit_orders SET provider_status = $2, last_provider_check_at = now(), checkout_url = NULLIF($3, '') WHERE id = $1",
      [order.id, retried?.status || "PENDING", retried?.checkoutUrl || null]
    );
    const verified = await verifyPayment(order.saspay_payment_id);
    const settled = await settleSasPayPayment({ orderId: order.id, payment: verified });
    return res.json({
      order: settled.order,
      checkoutUrl: retried?.checkoutUrl || "",
      instructions: retried?.instructions || order.provider_instructions,
      status: verified?.status || retried?.status
    });
  } catch (err) {
    return saspayErrorResponse(res, err);
  }
});

router.get("/me/credit-orders/:id/payment-status", authRequired, async (req, res, next) => {
  res.set("Cache-Control", "no-store");
  try {
    await ensureFeatureSchema();
    const orderRes = await query("SELECT * FROM credit_orders WHERE id = $1 AND user_id = $2", [req.params.id, req.user.id]);
    if (orderRes.rows.length === 0) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Commande introuvable" } });
    }
    const order = orderRes.rows[0];
    if (order.payment_provider !== "saspay") {
      return res.status(400).json({ error: { code: "INVALID_PROVIDER", message: "Cette commande n'utilise pas SasPay" } });
    }

    let paymentId = order.saspay_payment_id;
    if (!paymentId && order.checkout_session_id) {
      const statusPayload = await getCheckoutSessionStatus(order.checkout_session_id);
      paymentId =
        statusPayload?.payment_id ||
        statusPayload?.paymentId ||
        statusPayload?.payment?.id ||
        statusPayload?.data?.payment_id ||
        null;
    }
    if (!paymentId) {
      return res.json({ order, status: order.provider_status || "PENDING" });
    }

    const payment = await verifyPayment(paymentId);
    const settled = await settleSasPayPayment({ orderId: order.id, payment });
    const updated = settled.order || await updatePaymentCheck(order.id, payment);
    return res.json({ order: updated, status: payment.status });
  } catch (err) {
    if (err.code === "SASPAY_NOT_CONFIGURED") {
      return res.status(503).json({ error: { code: err.code, message: err.message } });
    }
    if (err.status === 429 || err.status >= 500) {
      return res.status(502).json({ error: { code: "PAYMENT_PROVIDER_ERROR", message: "SasPay est temporairement indisponible" } });
    }
    next(err);
  }
});

router.patch("/me/credit-orders/:id", authRequired, async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    const payerName = String(req.body.payerName ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
    const result = await submitCreditOrder({
      userId: req.user.id,
      orderId: req.params.id,
      transactionId: req.body.transactionId,
      payerName
    });

    if (result.error === "INVALID_TRANSACTION") {
      return validationError(res, { transactionId: "Identifiant de transaction invalide (4 à 80 caractères alphanumériques)" }, { code: "INVALID_TRANSACTION" });
    }
    if (result.error === "NOT_FOUND") {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Commande introuvable" } });
    }
    if (result.error === "ALREADY_SUBMITTED") {
      return res.status(409).json({ error: { code: "ALREADY_SUBMITTED", message: "Cette commande a déjà été envoyée" } });
    }

    const order = result.order;
    const admins = await query("SELECT id FROM users WHERE role = 'admin'");
    await Promise.allSettled(admins.rows.map((admin) => createNotification({
      userId: admin.id,
      type: "credit_order",
      title: "Nouvelle demande de crédits",
      message: `${req.user.displayName || req.user.email} a soumis la commande ${order.reference}`,
      link: "/admin"
    })));
    notifyTelegramCreditOrder({
      order,
      userName: req.user.displayName || "Utilisateur",
      userEmail: req.user.email
    }).catch((err) => {
      console.error("Échec de la notification Telegram de commande:", err.message);
    });

    res.json({ order });
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({ error: { code: "TRANSACTION_EXISTS", message: "Cet identifiant de transaction a déjà été utilisé" } });
    }
    next(err);
  }
});

router.delete("/me/credit-orders/:id", authRequired, async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    const result = await cancelCreditOrder({ userId: req.user.id, orderId: req.params.id });
    if (result.error === "NOT_FOUND") {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Commande introuvable" } });
    }
    if (result.error === "INVALID_STATUS") {
      return res.status(409).json({ error: { code: "INVALID_STATUS", message: "Cette commande ne peut plus être annulée" } });
    }
    res.json({ order: result.order });
  } catch (err) {
    next(err);
  }
});

router.delete("/me", authRequired, authLimiter, async (req, res, next) => {
  try {
    const password = String(req.body?.password || "");
    if (!password) {
      return validationError(res, { password: "Mot de passe requis pour supprimer le compte" }, { code: "MISSING_PASSWORD" });
    }
    const userRes = await query("SELECT password_hash, avatar_public_id FROM users WHERE id = $1", [req.user.id]);
    if (userRes.rows.length === 0 || !(await bcrypt.compare(password, userRes.rows[0].password_hash))) {
      return res.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: "Mot de passe incorrect", fields: { password: "Mot de passe incorrect" } } });
    }
    const docsRes = await query(
      "SELECT cloudinary_public_id, preview_public_id FROM documents WHERE owner_id = $1",
      [req.user.id]
    );
    await Promise.allSettled(
      docsRes.rows.flatMap((doc) => [deleteRaw(doc.cloudinary_public_id), deletePreview(doc.preview_public_id)])
    );
    await deleteAvatar(userRes.rows[0].avatar_public_id);
    await query("DELETE FROM users WHERE id = $1", [req.user.id]);
    res.clearCookie("token", {
      httpOnly: true,
      sameSite: config.nodeEnv === "production" ? "none" : "lax",
      secure: config.nodeEnv === "production"
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.patch("/me/recommendation-profile", authRequired, async (req, res, next) => {
  try {
    const { values, fieldErrors } = normalizeRecommendationProfileInput(req.body);
    if (hasFieldErrors(fieldErrors)) {
      return validationError(res, fieldErrors, { code: "INVALID_RECOMMENDATION_PROFILE" });
    }
    const up = await query(
      `UPDATE users
       SET profile_type = $1, education_level = $2, field_of_study = $3,
           institution = $4, interests = $5, learning_goal = $6
       WHERE id = $7
       RETURNING id, email, display_name, email_verified, credits + paid_credits AS credits, paid_credits, role,
                 notify_email, notify_new_documents, notify_document_updates, avatar_url, created_at,
                 account_type, profile_type, education_level, field_of_study, institution, interests, learning_goal`,
      [
        values.profileType,
        values.educationLevel,
        values.fieldOfStudy,
        values.institution,
        values.interests,
        values.learningGoal,
        req.user.id
      ]
    );
    res.json({ user: up.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.patch("/me", authRequired, async (req, res, next) => {
  try {
    const rawDisplayName = req.body.displayName ?? req.body.display_name;
    const displayName = typeof rawDisplayName === "string" ? rawDisplayName.replace(/\s+/g, " ").trim() : "";
    const fieldErrors = collectFieldErrors([
      ["displayName", !displayName, "Le nom affiché est requis"],
      ["displayName", Boolean(displayName) && (displayName.length < 2 || displayName.length > 60), "Le nom doit contenir entre 2 et 60 caractères"]
    ]);
    if (hasFieldErrors(fieldErrors)) return validationError(res, fieldErrors);

    const up = await query(
      "UPDATE users SET display_name = $1 WHERE id = $2 RETURNING id, email, display_name, email_verified, credits + paid_credits AS credits, paid_credits, role, token_version, notify_email, notify_new_documents, notify_document_updates, avatar_url, created_at, account_type, profile_type, education_level, field_of_study, institution, interests, learning_goal",
      [displayName, req.user.id]
    );
    const user = up.rows[0];

    const token = jwt.sign(
      { id: user.id, email: user.email, displayName: user.display_name, emailVerified: user.email_verified, role: user.role, tokenVersion: user.token_version },
      config.jwtSecret,
      { expiresIn: config.jwtExpiresIn }
    );
    res.cookie("token", token, { httpOnly: true, sameSite: config.nodeEnv === "production" ? "none" : "lax", secure: config.nodeEnv === "production" });

    res.json({ user });
  } catch (err) {
    next(err);
  }
});

router.post("/me/avatar", authRequired, uploadLimiter, uploadAvatarSingle("avatar"), async (req, res, next) => {
  let uploaded = null;
  try {
    if (!req.file) {
      return res.status(400).json({ error: { code: "MISSING_FILE", message: "Sélectionnez une image" } });
    }
    const invalidImage = validateAvatarBuffer(req.file.buffer);
    if (invalidImage) throw invalidImage;
    if (!config.cloudinary.cloudName || !config.cloudinary.apiKey || !config.cloudinary.apiSecret) {
      return res.status(503).json({ error: { code: "STORAGE_UNAVAILABLE", message: "Le stockage des photos de profil n'est pas configuré" } });
    }

    const currentRes = await query("SELECT avatar_public_id FROM users WHERE id = $1", [req.user.id]);
    uploaded = await uploadAvatar(req.file.buffer, req.user.id);
    const up = await query(
      `UPDATE users SET avatar_url = $1, avatar_public_id = $2 WHERE id = $3
       RETURNING id, email, display_name, email_verified, credits + paid_credits AS credits, paid_credits, role,
                 notify_email, notify_new_documents, notify_document_updates, avatar_url, created_at, account_type, profile_type, education_level, field_of_study, institution, interests, learning_goal`,
      [uploaded.secure_url, uploaded.public_id, req.user.id]
    );
    const previousAvatar = currentRes.rows[0]?.avatar_public_id;
    if (previousAvatar && previousAvatar !== uploaded.public_id) {
      await deleteAvatar(previousAvatar);
    }
    res.json({ user: up.rows[0] });
  } catch (err) {
    if (uploaded?.public_id) await deleteAvatar(uploaded.public_id);
    next(err);
  }
});

router.delete("/me/avatar", authRequired, async (req, res, next) => {
  try {
    const currentRes = await query("SELECT avatar_public_id FROM users WHERE id = $1", [req.user.id]);
    const up = await query(
      `UPDATE users SET avatar_url = NULL, avatar_public_id = NULL WHERE id = $1
       RETURNING id, email, display_name, email_verified, credits + paid_credits AS credits, paid_credits, role,
                 notify_email, notify_new_documents, notify_document_updates, avatar_url, created_at, account_type, profile_type, education_level, field_of_study, institution, interests, learning_goal`,
      [req.user.id]
    );
    await deleteAvatar(currentRes.rows[0]?.avatar_public_id);
    res.json({ user: up.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.patch("/me/preferences", authRequired, async (req, res, next) => {
  try {
    const fields = [
      ["notify_email", "notifyEmail"],
      ["notify_new_documents", "notifyNewDocuments"],
      ["notify_document_updates", "notifyDocumentUpdates"]
    ];
    const updates = [];
    const values = [];
    const fieldErrors = {};
    for (const [column, key] of fields) {
      if (req.body[key] === undefined) continue;
      if (typeof req.body[key] !== "boolean") {
        fieldErrors[key] = "Cette préférence doit être activée ou désactivée";
        continue;
      }
      values.push(req.body[key]);
      updates.push(`${column} = $${values.length}`);
    }
    if (hasFieldErrors(fieldErrors)) return validationError(res, fieldErrors, { code: "INVALID_PREFERENCES" });
    if (updates.length === 0) {
      return validationError(res, { notifyEmail: "Aucune préférence à mettre à jour" }, { code: "MISSING_FIELDS" });
    }
    values.push(req.user.id);
    const up = await query(
      `UPDATE users SET ${updates.join(", ")} WHERE id = $${values.length}
       RETURNING id, email, display_name, email_verified, credits + paid_credits AS credits, paid_credits, role,
                 notify_email, notify_new_documents, notify_document_updates, avatar_url, created_at, account_type, profile_type, education_level, field_of_study, institution, interests, learning_goal`,
      values
    );
    res.json({ user: up.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.get("/:id/public", optionalAuth, async (req, res, next) => {
  try {
    if (!(await getSettings()).publicBrowsing && !req.user) {
      return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Authentification requise" } });
    }
    if (!UUID_RE.test(req.params.id)) {
      return res.status(400).json({ error: { code: "INVALID_ID", message: "Identifiant auteur invalide" } });
    }
    await ensureFeatureSchema();
    const userRes = await query(
      `SELECT u.id, u.display_name, u.avatar_url, u.created_at,
              sp.status AS seller_status,
              sp.approved_at AS seller_since,
              COALESCE(sp.verified_badge, false) AS seller_verified
       FROM users u
       LEFT JOIN seller_profiles sp ON sp.user_id = u.id
       WHERE u.id = $1`,
      [req.params.id]
    );
    if (userRes.rows.length === 0) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Auteur introuvable" } });
    }
    const [docsRes, followersRes, followingRes] = await Promise.all([
      query("SELECT COUNT(*)::int AS total FROM documents WHERE owner_id = $1 AND visibility = 'public' AND deleted_at IS NULL", [req.params.id]),
      query("SELECT COUNT(*)::int AS total FROM follows WHERE author_id = $1", [req.params.id]),
      req.user
        ? query("SELECT 1 FROM follows WHERE follower_id = $1 AND author_id = $2", [req.user.id, req.params.id])
        : Promise.resolve({ rows: [] })
    ]);
    const row = userRes.rows[0];
    // Un vendeur est un compte dont la demande a été approuvée par l'admin.
    // Les demandes en attente ou refusées ne sont jamais exposées publiquement.
    const isSeller = row.seller_status === "approved";
    res.json({
      author: {
        id: row.id,
        display_name: row.display_name,
        avatar_url: row.avatar_url,
        created_at: row.created_at,
        is_seller: isSeller,
        seller_since: isSeller ? row.seller_since : null,
        verified_badge: isSeller && row.seller_verified,
        document_count: docsRes.rows[0].total,
        follower_count: followersRes.rows[0].total,
        is_following: followingRes.rows.length > 0,
        is_self: Boolean(req.user && String(req.user.id) === String(req.params.id))
      }
    });
  } catch (err) {
    next(err);
  }
});

router.get("/:id/documents", optionalAuth, async (req, res, next) => {
  try {
    if (!(await getSettings()).publicBrowsing && !req.user) {
      return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Authentification requise" } });
    }
    if (!UUID_RE.test(req.params.id)) {
      return res.status(400).json({ error: { code: "INVALID_ID", message: "Identifiant auteur invalide" } });
    }
    await ensureFeatureSchema();
    const page = Math.min(Math.max(1, Number(req.query.page) || 1), 10000);
    const limit = Math.min(Math.max(1, Number(req.query.limit) || 12), 50);
    const offset = (page - 1) * limit;
    const countRes = await query(
      "SELECT COUNT(*)::int AS total FROM documents WHERE owner_id = $1 AND visibility = 'public' AND deleted_at IS NULL",
      [req.params.id]
    );
    const listRes = await query(
      `SELECT d.id, d.title, d.description, d.category, d.tags, d.visibility, d.original_filename, d.mime_type, d.price, d.seller_whatsapp,
              d.cloudinary_public_id, d.preview_public_id, d.size_bytes, d.download_count, d.like_count,
              d.comment_count, d.created_at, d.featured_until, u.display_name AS author_name, u.id AS owner_id,
              EXISTS (SELECT 1 FROM seller_profiles sp WHERE sp.user_id = u.id AND sp.verified_badge) AS author_verified
       FROM documents d JOIN users u ON u.id = d.owner_id
       WHERE d.owner_id = $1 AND d.visibility = 'public' AND d.deleted_at IS NULL
       ORDER BY (d.featured_until IS NOT NULL AND d.featured_until > now()) DESC, d.created_at DESC
       LIMIT $2 OFFSET $3`,
      [req.params.id, limit, offset]
    );
    res.json({
      documents: listRes.rows.map(mapDocumentRow),
      total: countRes.rows[0].total,
      page,
      limit
    });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/follow", authRequired, requireVerified, async (req, res, next) => {
  try {
    if (!UUID_RE.test(req.params.id)) {
      return res.status(400).json({ error: { code: "INVALID_ID", message: "Identifiant auteur invalide" } });
    }
    if (String(req.user.id) === String(req.params.id)) {
      return res.status(400).json({ error: { code: "CANNOT_FOLLOW_SELF", message: "Vous ne pouvez pas vous suivre vous-même" } });
    }
    await ensureFeatureSchema();
    const authorRes = await query("SELECT id FROM users WHERE id = $1", [req.params.id]);
    if (authorRes.rows.length === 0) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Auteur introuvable" } });
    }
    const existing = await query(
      "SELECT 1 FROM follows WHERE follower_id = $1 AND author_id = $2",
      [req.user.id, req.params.id]
    );
    if (existing.rows.length > 0) {
      await query("DELETE FROM follows WHERE follower_id = $1 AND author_id = $2", [req.user.id, req.params.id]);
    } else {
      await query("INSERT INTO follows (follower_id, author_id) VALUES ($1,$2)", [req.user.id, req.params.id]);
      notifyNewFollower({ authorId: req.params.id, followerId: req.user.id }).catch((err) => {
        console.error("Échec de la notification d'abonnement:", err.message);
      });
    }
    const countRes = await query("SELECT COUNT(*)::int AS total FROM follows WHERE author_id = $1", [req.params.id]);
    res.json({ following: existing.rows.length === 0, follower_count: countRes.rows[0].total });
  } catch (err) {
    next(err);
  }
});

router.get("/me/downloads", authRequired, async (req, res, next) => {
  try {
    const pageNum = Math.max(1, Number(req.query.page) || 1);
    const limitNum = Math.min(Math.max(1, Number(req.query.limit) || 12), 50);
    const offset = (pageNum - 1) * limitNum;
    const totalRes = await query("SELECT COUNT(*)::int AS total FROM downloads WHERE user_id = $1", [req.user.id]);
    const { rows } = await query(
      `SELECT d.id, d.title, d.description, d.category, d.tags, d.visibility, d.original_filename, d.mime_type, d.price, d.seller_whatsapp,
              d.cloudinary_public_id, d.preview_public_id, d.size_bytes, d.view_count, d.download_count,
              d.like_count, d.comment_count, d.created_at,
              u.display_name as author_name, u.id as owner_id,
              dl.created_at as downloaded_at
       FROM downloads dl
       JOIN documents d ON d.id = dl.document_id AND d.deleted_at IS NULL
       LEFT JOIN users u ON u.id = d.owner_id
       WHERE dl.user_id = $1
       ORDER BY dl.created_at DESC
       LIMIT $2 OFFSET $3`,
      [req.user.id, limitNum, offset]
    );
    res.json({ downloads: rows.map(mapDocumentRow), total: totalRes.rows[0].total, page: pageNum, limit: limitNum });
  } catch (error) {
    next(error);
  }
});

router.get("/me/purchases", authRequired, async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    const pageNum = Math.max(1, Number(req.query.page) || 1);
    const limitNum = Math.min(Math.max(1, Number(req.query.limit) || 12), 50);
    const offset = (pageNum - 1) * limitNum;
    const totalRes = await query("SELECT COUNT(*)::int AS total FROM document_purchases WHERE buyer_id = $1", [req.user.id]);
    const { rows } = await query(
      `SELECT p.id AS purchase_id, p.created_at AS purchased_at,
              d.id, d.title, d.description, d.category, d.tags, d.visibility, d.original_filename, d.mime_type, d.price,
              d.seller_whatsapp, d.cloudinary_public_id, d.preview_public_id, d.size_bytes, d.view_count, d.download_count,
              d.like_count, d.comment_count, d.created_at,
              u.display_name AS author_name, u.id AS owner_id,
              o.id AS order_id, o.amount_xof, o.platform_fee_xof, o.seller_share_xof, o.currency,
              o.status AS order_status, o.provider_status, o.paid_at, o.saspay_network
       FROM document_purchases p
       JOIN documents d ON d.id = p.document_id AND d.deleted_at IS NULL
       JOIN document_orders o ON o.id = p.order_id
       LEFT JOIN users u ON u.id = d.owner_id
       WHERE p.buyer_id = $1
       ORDER BY p.created_at DESC
       LIMIT $2 OFFSET $3`,
      [req.user.id, limitNum, offset]
    );
    const purchases = rows.map((row) => {
      const {
        purchase_id,
        purchased_at,
        order_id,
        amount_xof,
        platform_fee_xof,
        seller_share_xof,
        currency,
        order_status,
        provider_status,
        paid_at,
        saspay_network,
        ...docRow
      } = row;
      return {
        ...mapDocumentRow(docRow),
        purchaseId: purchase_id,
        purchasedAt: purchased_at,
        order: {
          id: order_id,
          amount: amount_xof,
          platformFee: platform_fee_xof,
          sellerShare: seller_share_xof,
          currency,
          status: order_status,
          providerStatus: provider_status,
          paidAt: paid_at,
          network: saspay_network
        }
      };
    });
    res.json({ purchases, total: totalRes.rows[0].total, page: pageNum, limit: limitNum });
  } catch (error) {
    next(error);
  }
});

export default router;
