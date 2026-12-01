import express from "express";
import { ensureFeatureSchema, query } from "../config/db.js";
import {
  getCheckoutSessionStatus,
  markWebhookProcessed,
  recordWebhookEvent,
  settleSasPayPayment,
  verifyPayment,
  verifyWebhookSignature
} from "../services/saspay.service.js";

const router = express.Router();

function detailOf(payload) {
  return payload?.data && typeof payload.data === "object" ? payload.data : payload || {};
}

function findOrderField(detail) {
  return String(
    detail?.metadata?.credit_order_id ||
    detail?.metadata?.creditOrderId ||
    detail?.metadata?.order_id ||
    detail?.credit_order_id ||
    detail?.order_id ||
    ""
  );
}

router.post("/", async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    const signature = String(req.get("X-Webhook-Signature") || "");
    const timestamp = String(req.get("X-Webhook-Timestamp") || "");
    const rawBody = req.rawBody || req.body;
    let valid = false;
    try {
      valid = verifyWebhookSignature(rawBody, signature, timestamp);
    } catch (err) {
      if (err.code === "SASPAY_NOT_CONFIGURED") {
        return res.status(503).json({ error: { code: err.code, message: err.message } });
      }
      throw err;
    }
    if (!valid) return res.status(401).json({ error: { code: "INVALID_SIGNATURE", message: "Signature webhook invalide" } });

    let payload;
    try {
      payload = JSON.parse(Buffer.isBuffer(rawBody) ? rawBody.toString("utf8") : JSON.stringify(req.body || {}));
    } catch {
      return res.status(400).json({ error: { code: "INVALID_PAYLOAD", message: "Corps webhook invalide" } });
    }

    const detail = detailOf(payload);
    const event = String(payload.event || req.get("X-Webhook-Event") || "unknown");
    let paymentId =
      detail?.payment_id ||
      detail?.paymentId ||
      detail?.id ||
      detail?.payment?.id ||
      detail?.data?.payment_id ||
      null;
    const checkoutSessionId =
      detail?.checkout_session_id ||
      detail?.checkoutSessionId ||
      detail?.session_id ||
      detail?.data?.checkout_session_id ||
      null;
    const orderId = findOrderField(detail);

    const recorded = await recordWebhookEvent({
      event,
      paymentId,
      checkoutSessionId,
      providerTimestamp: timestamp,
      payload,
      rawBody,
      signatureValid: true
    });
    if (recorded.duplicate) return res.status(200).json({ received: true, duplicate: true });

    const conditions = [];
    const params = [];
    if (paymentId) {
      params.push(paymentId);
      conditions.push(`saspay_payment_id = $${params.length}`);
    }
    if (checkoutSessionId) {
      params.push(checkoutSessionId);
      conditions.push(`checkout_session_id = $${params.length}`);
    }
    if (orderId) {
      params.push(orderId);
      conditions.push(`id = $${params.length}`);
    }
    if (conditions.length === 0) {
      await markWebhookProcessed(recorded.id, "ignored:no-match");
      return res.status(200).json({ received: true, ignored: true });
    }

    const orderRes = await query(
      `SELECT id, payment_provider, status, saspay_payment_id, checkout_session_id
       FROM credit_orders
       WHERE payment_provider = 'saspay' AND (${conditions.join(" OR ")})
       ORDER BY created_at DESC
       LIMIT 1`,
      params
    );
    const order = orderRes.rows[0];
    if (!order) {
      await markWebhookProcessed(recorded.id, "ignored:no-order");
      return res.status(200).json({ received: true, ignored: true });
    }

    await query("UPDATE credit_orders SET webhook_received_at = now() WHERE id = $1", [order.id]);

    let verified = null;
    if (!paymentId && checkoutSessionId) {
      const statusPayload = await getCheckoutSessionStatus(checkoutSessionId);
      paymentId =
        statusPayload?.payment_id ||
        statusPayload?.paymentId ||
        statusPayload?.payment?.id ||
        statusPayload?.data?.payment_id ||
        null;
    }
    if (paymentId) verified = await verifyPayment(paymentId);
    if (verified) {
      const result = await settleSasPayPayment({ orderId: order.id, payment: verified, event });
      await markWebhookProcessed(recorded.id, result.error || result.order?.status || "processed");
    } else {
      await markWebhookProcessed(recorded.id, "pending:no-payment-id");
    }

    return res.status(200).json({ received: true, processed: Boolean(verified) });
  } catch (err) {
    if (err.status === 429 || err.status >= 500) {
      return res.status(502).json({ error: { code: "SASPAY_UNAVAILABLE", message: "SasPay est temporairement indisponible" } });
    }
    next(err);
  }
});

export default router;
