import crypto from "crypto";
import { config } from "../config/env.js";
import { pool, query } from "../config/db.js";

const FEATURE_MODES = new Set(["ADD_ON", "DEDUCTED"]);
const TERMINAL_SUCCESS = "SUCCESS";
const TERMINAL_FAILURE = new Set(["FAILED", "CANCELLED", "EXPIRED"]);

function baseUrl() {
  return String(config.saspay.baseUrl || "https://api.saspay.me/api/v1").replace(/\/+$/, "");
}

function apiKey() {
  return String(config.saspay.apiKey || "").trim();
}

function webhookSecret() {
  return String(config.saspay.webhookSecret || "").trim();
}

function decimalAmount(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("Montant SasPay invalide");
  return amount.toFixed(2);
}

function unwrapPayload(payload) {
  if (!payload || typeof payload !== "object") return {};
  if (payload.success === true && payload.data && typeof payload.data === "object") return payload.data;
  return payload;
}

function pickValue(...values) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return null;
}

function pickPaymentId(data) {
  return pickValue(
    data?.payment_id,
    data?.paymentId,
    data?.id,
    data?.payment?.id,
    data?.payment?.payment_id,
    data?.data?.payment_id,
    data?.data?.paymentId,
    data?.data?.payment?.id
  );
}

function pickCheckoutId(data) {
  return pickValue(
    data?.checkout_session_id,
    data?.checkoutSessionId,
    data?.session_id,
    data?.slug,
    data?.id,
    data?.data?.checkout_session_id,
    data?.data?.slug,
    data?.data?.id
  );
}

function pickCheckoutUrl(data) {
  return pickValue(
    data?.checkout_url,
    data?.checkoutUrl,
    data?.url,
    data?.data?.checkout_url,
    data?.data?.checkoutUrl,
    data?.data?.url
  );
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const SOFTPAY_NETWORKS = {
  moov: "moov_tg",
  tmoney: "togocel"
};

const SOFTPAY_COUNTRIES = {
  moov_tg: "TG",
  togocel: "TG"
};

export function softPayNetworkForOperator(operator) {
  return SOFTPAY_NETWORKS[String(operator || "").toLowerCase()] || null;
}

function countryForNetwork(network) {
  return SOFTPAY_COUNTRIES[network] || config.saspay.country;
}

function splitName(value) {
  const parts = String(value || "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (parts.length === 0) return { firstName: "Client", lastName: "Archivia" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "Archivia" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

async function saspayRequest(path, { method = "GET", body, idempotencyKey } = {}) {
  if (!apiKey()) {
    const err = new Error("SasPay n'est pas configuré");
    err.code = "SASPAY_NOT_CONFIGURED";
    throw err;
  }

  const headers = {
    Authorization: `Bearer ${apiKey()}`,
    Accept: "application/json"
  };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;

  const maxRetries = Math.min(Math.max(config.saspay.maxRetries, 0), 5);
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), config.saspay.timeoutMs);
    try {
      const response = await fetch(`${baseUrl()}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal
      });
      const text = await response.text();
      let data = null;
      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          data = null;
        }
      }

      const retryable = response.status === 429 || response.status >= 500;
      if (retryable && attempt < maxRetries) {
        const retryAfter = Number(response.headers.get("retry-after"));
        await delay(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 500 * 2 ** attempt);
        continue;
      }

      if (!response.ok) {
        const err = new Error(data?.error?.message || data?.message || `Erreur SasPay ${response.status}`);
        err.status = response.status;
        err.code = data?.error?.code || data?.code || null;
        err.data = data;
        throw err;
      }
      return data;
    } catch (err) {
      const transient = err.name === "AbortError" || !err.status;
      if (transient && attempt < maxRetries) {
        await delay(500 * 2 ** attempt);
        continue;
      }
      throw err;
    } finally {
      clearTimeout(timeout);
    }
  }
  throw new Error("Échec de la requête SasPay");
}

export async function createCheckoutSession({ order, user }) {
  const feeMode = FEATURE_MODES.has(order.fee_charge_mode) ? order.fee_charge_mode : config.saspay.defaultFeeMode;
  const amount = order.amount ?? order.amount_xof;
  const payload = unwrapPayload(await saspayRequest("/checkout-sessions/", {
    method: "POST",
    idempotencyKey: order.idempotency_key || `credit-order-${order.id}`,
    body: {
      amount: decimalAmount(amount),
      currency: order.currency || config.saspay.currency,
      country: config.saspay.country,
      customer_email: user.email,
      customer_name: user.display_name || user.displayName || user.email,
      return_url: order.return_url || `${String(config.frontendUrl).replace(/\/+$/, "")}/credits?provider=saspay&order=${order.id}`,
      fee_charge_mode: feeMode,
      metadata: order.metadata || {
        credit_order_id: order.id,
        reference: order.reference,
        user_id: order.user_id,
        pack_id: order.pack_id
      }
    }
  }));

  const sessionId = pickCheckoutId(payload);
  const checkoutUrl = pickCheckoutUrl(payload);
  if (!sessionId || !checkoutUrl) {
    const err = new Error("Réponse SasPay incomplète pour la session de paiement");
    err.code = "SASPAY_INVALID_RESPONSE";
    err.data = payload;
    throw err;
  }

  let paymentId = pickPaymentId(payload);
  if (!paymentId) {
    try {
      const statusPayload = unwrapPayload(await saspayRequest(`/checkout-sessions/${encodeURIComponent(sessionId)}/status/`));
      paymentId = pickPaymentId(statusPayload);
    } catch {
      paymentId = null;
    }
  }

  return { sessionId, checkoutUrl, paymentId, feeMode };
}

export async function getCheckoutSessionStatus(sessionId) {
  if (!sessionId) return null;
  return unwrapPayload(await saspayRequest(`/checkout-sessions/${encodeURIComponent(sessionId)}/status/`));
}

export async function getPayinRates() {
  const rates = await saspayRequest("/pricing/my-rates/");
  return Array.isArray(rates) ? rates : rates?.data || [];
}

export async function createSoftPayPayment({ order, user, phone, network, otp, idempotencyKey }) {
  const feeMode = FEATURE_MODES.has(order.fee_charge_mode) ? order.fee_charge_mode : config.saspay.defaultFeeMode;
  const name = splitName(user.display_name || user.displayName);
  const amount = order.amount ?? order.amount_xof;
  const payload = unwrapPayload(await saspayRequest("/payments/softpay/", {
    method: "POST",
    idempotencyKey,
    body: {
      amount: decimalAmount(amount),
      currency: order.currency || config.saspay.currency,
      country: countryForNetwork(network),
      network,
      description: order.description || `${order.pack_label || "Crédits Archivia"} - ${order.reference}`,
      customer: {
        email: user.email,
        first_name: name.firstName,
        last_name: name.lastName,
        phone: String(phone).trim()
      },
      return_url: order.return_url || `${String(config.frontendUrl).replace(/\/+$/, "")}/credits?provider=saspay&order=${order.id}`,
      fee_charge_mode: feeMode,
      metadata: order.metadata || {
        credit_order_id: order.id,
        reference: order.reference,
        user_id: order.user_id,
        pack_id: order.pack_id,
        flow: "softpay"
      },
      ...(otp ? { otp: String(otp).trim() } : {})
    }
  }));

  const paymentId = pickPaymentId(payload);
  if (!paymentId) {
    const err = new Error("Réponse SasPay incomplète pour le paiement softpay");
    err.code = "SASPAY_INVALID_RESPONSE";
    err.data = payload;
    throw err;
  }

  return {
    paymentId,
    status: String(payload.status || "").toUpperCase(),
    checkoutUrl: pickCheckoutUrl(payload) || "",
    instructions: pickValue(payload.instructions, payload.data?.instructions) || "",
    bankTransfer: payload.bank_transfer || payload.data?.bank_transfer || null,
    feeMode
  };
}

export async function confirmPaymentOtp(paymentId, otp, idempotencyKey) {
  if (!paymentId) return null;
  const payload = unwrapPayload(await saspayRequest(`/payments/${encodeURIComponent(paymentId)}/confirm-otp/`, {
    method: "POST",
    idempotencyKey,
    body: { otp: String(otp).trim() }
  }));
  return {
    id: pickPaymentId(payload) || String(paymentId),
    status: String(payload.status || "").toUpperCase(),
    raw: payload
  };
}

export async function retryPayment(paymentId, { network, customer, idempotencyKey }) {
  if (!paymentId) return null;
  const payload = unwrapPayload(await saspayRequest(`/payments/${encodeURIComponent(paymentId)}/retry/`, {
    method: "POST",
    idempotencyKey,
    body: {
      methods: [network],
      ...(customer ? { customer } : {})
    }
  }));
  return {
    id: pickPaymentId(payload) || String(paymentId),
    status: String(payload.status || "").toUpperCase(),
    checkoutUrl: pickCheckoutUrl(payload) || "",
    instructions: pickValue(payload.instructions, payload.data?.instructions) || "",
    raw: payload
  };
}

export async function verifyPayment(paymentId) {
  if (!paymentId) return null;
  const data = unwrapPayload(await saspayRequest(`/payments/${encodeURIComponent(paymentId)}/verify/`));
  return {
    id: pickPaymentId(data) || String(paymentId),
    status: String(data.status || "").toUpperCase(),
    currency: data.currency || null,
    amount: data.amount ?? null,
    chargedAmount: data.charged ?? data.charged_amount ?? data.total_amount ?? null,
    netAmount: data.net_amount ?? null,
    feeAmount: data.fee_amount ?? null,
    raw: data
  };
}

export async function createPayout({ amount, currency, country, customer, method, recipient, idempotencyKey }) {
  const payload = unwrapPayload(await saspayRequest("/payouts/initialize/", {
    method: "POST",
    idempotencyKey,
    body: {
      amount: decimalAmount(amount),
      currency: currency || config.saspay.currency,
      country: country || config.saspay.country,
      customer,
      method,
      recipient,
      fee_charge_mode: config.saspay.defaultFeeMode
    }
  }));
  const payoutId = pickValue(payload?.id, payload?.payout_id, payload?.payoutId, payload?.data?.id, payload?.data?.payout_id);
  if (!payoutId) {
    const err = new Error("Réponse SasPay incomplète pour le retrait");
    err.code = "SASPAY_INVALID_RESPONSE";
    err.data = payload;
    throw err;
  }
  return {
    payoutId,
    status: String(payload.status || "").toUpperCase(),
    raw: payload
  };
}

export async function verifyPayout(payoutId) {
  if (!payoutId) return null;
  const data = unwrapPayload(await saspayRequest(`/payouts/${encodeURIComponent(payoutId)}/verify/`));
  return {
    id: pickValue(data?.id, data?.payout_id, data?.payoutId) || String(payoutId),
    status: String(data.status || "").toUpperCase(),
    raw: data
  };
}

export function verifyWebhookSignature(rawBody, signature, timestamp) {
  const secret = webhookSecret();
  if (!secret) {
    const err = new Error("SasPay webhook secret manquant");
    err.code = "SASPAY_NOT_CONFIGURED";
    throw err;
  }
  const seconds = Number(timestamp);
  if (!Number.isFinite(seconds)) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - seconds) > config.saspay.webhookToleranceSeconds) return false;
  if (!signature || !/^[a-f0-9]{64}$/i.test(signature)) return false;

  const body = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody || ""));
  const signed = Buffer.concat([Buffer.from(`${timestamp}.`), body]);
  const expected = crypto.createHmac("sha256", secret).update(signed).digest("hex");
  const received = String(signature).toLowerCase();
  if (expected.length !== received.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received));
}

export async function attachCheckoutSession({ orderId, sessionId, checkoutUrl, paymentId, idempotencyKey, feeMode }) {
  const result = await query(
    `UPDATE credit_orders
     SET status = 'processing',
         provider_status = 'CHECKOUT_PENDING',
         checkout_session_id = $2,
         checkout_url = $3,
         saspay_payment_id = COALESCE($4, saspay_payment_id),
         idempotency_key = COALESCE($5, idempotency_key),
         fee_charge_mode = $6,
         last_provider_check_at = now()
     WHERE id = $1 AND payment_provider = 'saspay'
     RETURNING *`,
    [orderId, sessionId, checkoutUrl, paymentId, idempotencyKey, feeMode]
  );
  return result.rows[0] || null;
}

export async function attachSoftPayPayment({ orderId, paymentId, network, phone, checkoutUrl, instructions, bankTransfer, idempotencyKey, feeMode, status }) {
  const result = await query(
    `UPDATE credit_orders
     SET status = 'processing',
         provider_status = $2,
         saspay_payment_id = $3,
         saspay_network = $4,
         customer_phone = $5,
         checkout_url = NULLIF($6, ''),
         provider_instructions = $7,
         provider_data = $8::jsonb,
         idempotency_key = $9,
         fee_charge_mode = $10,
         last_provider_check_at = now()
     WHERE id = $1 AND payment_provider = 'saspay'
     RETURNING *`,
    [
      orderId,
      status || "PENDING",
      paymentId,
      network,
      phone,
      checkoutUrl || null,
      instructions || null,
      JSON.stringify(bankTransfer || {}),
      idempotencyKey,
      feeMode
    ]
  );
  return result.rows[0] || null;
}

export async function updatePaymentCheck(orderId, payment) {
  const result = await query(
    `UPDATE credit_orders
     SET provider_status = $2,
         saspay_payment_id = COALESCE($3, saspay_payment_id),
         charged_amount = COALESCE($4, charged_amount),
         net_amount = COALESCE($5, net_amount),
         fee_amount = COALESCE($6, fee_amount),
         last_provider_check_at = now(),
         verified_at = CASE WHEN $2 = 'SUCCESS' THEN now() ELSE verified_at END
     WHERE id = $1
     RETURNING *`,
    [
      orderId,
      payment?.status || null,
      payment?.id || null,
      payment?.chargedAmount,
      payment?.netAmount,
      payment?.feeAmount
    ]
  );
  return result.rows[0] || null;
}

export async function recordWebhookEvent({ event, paymentId, checkoutSessionId, providerTimestamp, payload, rawBody, signatureValid }) {
  const hash = crypto.createHash("sha256").update(Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody || ""))).digest("hex");
  const result = await query(
    `INSERT INTO saspay_webhook_events
       (event, payment_id, checkout_session_id, provider_timestamp, payload, payload_hash, signature_valid)
     VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7)
     ON CONFLICT (payload_hash) DO NOTHING
     RETURNING id`,
    [event || "unknown", paymentId, checkoutSessionId, providerTimestamp, JSON.stringify(payload || {}), hash, signatureValid !== false]
  );
  return { duplicate: result.rows.length === 0, id: result.rows[0]?.id || null };
}

export async function markWebhookProcessed(id, result) {
  if (!id) return;
  await query(
    "UPDATE saspay_webhook_events SET processed_at = now(), result = $2 WHERE id = $1",
    [id, String(result || "").slice(0, 80)]
  );
}

export async function settleSasPayPayment({ orderId, payment, event = null }) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const orderRes = await client.query("SELECT * FROM credit_orders WHERE id = $1 FOR UPDATE", [orderId]);
    const order = orderRes.rows[0];
    if (!order) {
      await client.query("ROLLBACK");
      return { error: "NOT_FOUND" };
    }
    if (order.payment_provider !== "saspay") {
      await client.query("ROLLBACK");
      return { error: "INVALID_PROVIDER" };
    }

    const status = String(payment?.status || "").toUpperCase();
    if (!status) {
      await client.query("ROLLBACK");
      return { error: "INVALID_STATUS", order };
    }

    if (status === TERMINAL_SUCCESS) {
      if (order.status === "approved") {
        await client.query("COMMIT");
        return { order, alreadyProcessed: true };
      }
      const updatedUser = await client.query(
        "UPDATE users SET paid_credits = paid_credits + $1 WHERE id = $2 RETURNING paid_credits",
        [order.credits, order.user_id]
      );
      await client.query(
        `INSERT INTO credit_transactions (user_id, delta, reason, order_id)
         VALUES ($1,$2,'purchase_saspay',$3)`,
        [order.user_id, order.credits, order.id]
      );
      const updatedOrder = await client.query(
        `UPDATE credit_orders
         SET status = 'approved',
             provider_status = 'SUCCESS',
             charged_amount = COALESCE($2, charged_amount),
             net_amount = COALESCE($3, net_amount),
             fee_amount = COALESCE($4, fee_amount),
             paid_at = COALESCE(paid_at, now()),
             verified_at = now(),
             reviewed_at = now(),
             admin_note = 'Paiement SasPay confirmé',
             last_provider_check_at = now()
         WHERE id = $1
         RETURNING *`,
        [order.id, payment?.chargedAmount, payment?.netAmount, payment?.feeAmount]
      );
      await client.query("COMMIT");
      return { order: updatedOrder.rows[0], paidCredits: updatedUser.rows[0]?.paid_credits ?? null, event };
    }

    if (TERMINAL_FAILURE.has(status)) {
      const updatedOrder = await client.query(
        `UPDATE credit_orders
         SET status = 'rejected',
             provider_status = $2,
             admin_note = $3,
             last_provider_check_at = now()
         WHERE id = $1 AND status <> 'approved'
         RETURNING *`,
        [order.id, status, `Paiement SasPay : ${status.toLowerCase()}`]
      );
      await client.query("COMMIT");
      return { order: updatedOrder.rows[0] || order, event };
    }

    const updatedOrder = await client.query(
      `UPDATE credit_orders
       SET status = CASE WHEN status IN ('approved','rejected','cancelled') THEN status ELSE 'processing' END,
           provider_status = $2,
           last_provider_check_at = now()
       WHERE id = $1
       RETURNING *`,
      [order.id, status]
    );
    await client.query("COMMIT");
    return { order: updatedOrder.rows[0], event };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
