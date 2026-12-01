import { query, pool } from "../config/db.js";

const COMMISSION_RATE = 0.10;

export function computeShares(amount) {
  const fee = Number((Number(amount) * COMMISSION_RATE).toFixed(2));
  const share = Number((Number(amount) - fee).toFixed(2));
  return { platformFee: fee, sellerShare: share };
}

export async function createDocumentOrder({ document, buyer }) {
  const amount = Number(document.price);
  const { platformFee, sellerShare } = computeShares(amount);
  const result = await query(
    `INSERT INTO document_orders
     (document_id, buyer_id, seller_id, amount_xof, platform_fee_xof, seller_share_xof, currency, status, payment_provider)
     VALUES ($1,$2,$3,$4,$5,$6,'XOF','processing','saspay')
     RETURNING *`,
    [document.id, buyer.id, document.owner_id, amount, platformFee, sellerShare]
  );
  return result.rows[0];
}

export async function attachDocumentCheckout(orderId, { sessionId, checkoutUrl, paymentId, idempotencyKey, feeMode }) {
  const result = await query(
    `UPDATE document_orders
     SET checkout_session_id = $2,
         checkout_url = $3,
         saspay_payment_id = COALESCE($4, saspay_payment_id),
         idempotency_key = COALESCE($5, idempotency_key),
         fee_charge_mode = COALESCE($6, fee_charge_mode),
         provider_status = 'INITIALIZING',
         last_provider_check_at = now()
     WHERE id = $1
     RETURNING *`,
    [orderId, sessionId, checkoutUrl, paymentId, idempotencyKey, feeMode]
  );
  return result.rows[0];
}

export async function attachDocumentSoftPay(orderId, { paymentId, network, phone, checkoutUrl, instructions, idempotencyKey, feeMode, status }) {
  const result = await query(
    `UPDATE document_orders
     SET saspay_payment_id = $2,
         saspay_network = $3,
         customer_phone = $4,
         checkout_url = NULLIF($5, ''),
         provider_instructions = $6,
         idempotency_key = COALESCE($7, idempotency_key),
         fee_charge_mode = COALESCE($8, fee_charge_mode),
         provider_status = $9,
         last_provider_check_at = now()
     WHERE id = $1
     RETURNING *`,
    [orderId, paymentId, network, phone, checkoutUrl || "", instructions || "", idempotencyKey, feeMode, status || "PENDING"]
  );
  return result.rows[0];
}

export async function getDocumentOrder(orderId) {
  const result = await query("SELECT * FROM document_orders WHERE id = $1", [orderId]);
  return result.rows[0] || null;
}

export async function getDocumentOrderByPayment(paymentId) {
  if (!paymentId) return null;
  const result = await query("SELECT * FROM document_orders WHERE saspay_payment_id = $1", [paymentId]);
  return result.rows[0] || null;
}

export async function getDocumentOrderBySession(sessionId) {
  if (!sessionId) return null;
  const result = await query("SELECT * FROM document_orders WHERE checkout_session_id = $1", [sessionId]);
  return result.rows[0] || null;
}

export async function getDocumentPurchase(buyerId, documentId) {
  const result = await query(
    "SELECT * FROM document_purchases WHERE buyer_id = $1 AND document_id = $2",
    [buyerId, documentId]
  );
  return result.rows[0] || null;
}

export async function settleDocumentPayment({ orderId, payment }) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const orderRes = await client.query("SELECT * FROM document_orders WHERE id = $1 FOR UPDATE", [orderId]);
    const order = orderRes.rows[0];
    if (!order) {
      await client.query("ROLLBACK");
      return { error: "NOT_FOUND" };
    }

    const status = String(payment?.status || "").toUpperCase();
    if (!status) {
      await client.query("ROLLBACK");
      return { error: "INVALID_STATUS", order };
    }

    if (status === "SUCCESS") {
      if (order.status === "approved") {
        await client.query("COMMIT");
        return { order, alreadyProcessed: true };
      }
      await client.query(
        `INSERT INTO document_purchases (buyer_id, document_id, order_id)
         VALUES ($1,$2,$3)
         ON CONFLICT (buyer_id, document_id) DO NOTHING`,
        [order.buyer_id, order.document_id, order.id]
      );
      const ledgerExists = await client.query(
        "SELECT 1 FROM seller_ledger WHERE order_id = $1 AND entry_type = 'credit'",
        [order.id]
      );
      if (ledgerExists.rows.length === 0) {
        await client.query(
          `INSERT INTO seller_ledger (seller_id, order_id, amount, entry_type)
           VALUES ($1,$2,$3,'credit')`,
          [order.seller_id, order.id, order.seller_share_xof]
        );
      }
      const updatedOrder = await client.query(
        `UPDATE document_orders
         SET status = 'approved',
             provider_status = 'SUCCESS',
             charged_amount = COALESCE($2, charged_amount),
             net_amount = COALESCE($3, net_amount),
             fee_amount = COALESCE($4, fee_amount),
             paid_at = COALESCE(paid_at, now()),
             verified_at = now(),
             last_provider_check_at = now()
         WHERE id = $1
         RETURNING *`,
        [order.id, payment?.chargedAmount, payment?.netAmount, payment?.feeAmount]
      );
      await client.query("COMMIT");
      return { order: updatedOrder.rows[0] };
    }

    if (status === "FAILED" || status === "CANCELLED") {
      const updatedOrder = await client.query(
        `UPDATE document_orders
         SET status = 'rejected',
             provider_status = $2,
             last_provider_check_at = now()
         WHERE id = $1 AND status <> 'approved'
         RETURNING *`,
        [order.id, status]
      );
      await client.query("COMMIT");
      return { order: updatedOrder.rows[0] || order };
    }

    const updatedOrder = await client.query(
      `UPDATE document_orders
       SET status = CASE WHEN status IN ('approved','rejected','cancelled') THEN status ELSE 'processing' END,
           provider_status = $2,
           last_provider_check_at = now()
       WHERE id = $1
       RETURNING *`,
      [order.id, status]
    );
    await client.query("COMMIT");
    return { order: updatedOrder.rows[0] };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
