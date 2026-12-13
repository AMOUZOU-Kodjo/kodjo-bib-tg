import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";

// Valeurs minimales pour importer la configuration sans dépendre d'un .env.
process.env.DATABASE_URL ||= "postgres://test:test@localhost:5432/test";
process.env.JWT_SECRET ||= "test-secret-0123456789-0123456789-0123456789";
process.env.SASPAY_WEBHOOK_SECRET = "whsec_test_archivia";

const { verifyWebhookSignature } = await import("../src/services/saspay.service.js");

function sign(rawBody, timestamp, secret = "whsec_test_archivia") {
  return crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");
}

const body = JSON.stringify({ event: "payment.success", id: "pay_123" });

function nowSeconds() {
  return Math.floor(Date.now() / 1000);
}

test("accepte une signature HMAC valide et récente", () => {
  const timestamp = nowSeconds();
  const signature = sign(body, timestamp);
  assert.equal(verifyWebhookSignature(Buffer.from(body), signature, timestamp), true);
  assert.equal(verifyWebhookSignature(body, signature, timestamp), true);
});

test("rejette un corps modifié", () => {
  const timestamp = nowSeconds();
  const signature = sign(body, timestamp);
  assert.equal(
    verifyWebhookSignature(Buffer.from(body.replace("pay_123", "pay_999")), signature, timestamp),
    false
  );
});

test("rejette un horodatage trop ancien", () => {
  const timestamp = nowSeconds() - 301;
  const signature = sign(body, timestamp);
  assert.equal(verifyWebhookSignature(body, signature, timestamp), false);
});

test("rejette un horodatage trop éloigné dans le futur", () => {
  const timestamp = nowSeconds() + 301;
  const signature = sign(body, timestamp);
  assert.equal(verifyWebhookSignature(body, signature, timestamp), false);
});

test("rejette une signature mal formée", () => {
  const timestamp = nowSeconds();
  assert.equal(verifyWebhookSignature(body, "", timestamp), false);
  assert.equal(verifyWebhookSignature(body, "pas-hex", timestamp), false);
  assert.equal(verifyWebhookSignature(body, "a".repeat(63), timestamp), false);
  assert.equal(verifyWebhookSignature(body, sign(body, timestamp), "pas-un-nombre"), false);
});

test("rejette une signature calculée avec un autre secret", () => {
  const timestamp = nowSeconds();
  const signature = sign(body, timestamp, "mauvais-secret");
  assert.equal(verifyWebhookSignature(body, signature, timestamp), false);
});
