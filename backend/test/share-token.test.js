import assert from "node:assert/strict";
import test from "node:test";

process.env.DATABASE_URL ||= "postgres://test:test@localhost:5432/test";
process.env.JWT_SECRET ||= "test-secret-0123456789-0123456789-0123456789";
process.env.FRONTEND_URL ||= "https://example.test";

const { createDocumentShareToken, verifyDocumentShareToken, normalizeShareExpiresIn } = await import("../src/services/share.service.js");

test("durées de partage autorisées : 24h, 7d, 30d (30d par défaut)", () => {
  assert.equal(normalizeShareExpiresIn("24h"), "24h");
  assert.equal(normalizeShareExpiresIn("7d"), "7d");
  assert.equal(normalizeShareExpiresIn("30d"), "30d");
  assert.equal(normalizeShareExpiresIn(undefined), "30d");
  assert.equal(normalizeShareExpiresIn("365d"), null);
  assert.equal(normalizeShareExpiresIn("1h"), null);
});

test("le jeton de partage porte la durée d'expiration demandée", async () => {
  const jwt = (await import("jsonwebtoken")).default;
  for (const [expiresIn, seconds] of [["24h", 86400], ["7d", 604800], ["30d", 2592000]]) {
    const token = createDocumentShareToken("doc-1", 0, { expiresIn });
    const payload = jwt.decode(token);
    assert.equal(payload.exp - payload.iat, seconds);
  }
});

test("share token round-trip conserve documentId, version et allowDownload=false par défaut", () => {
  const token = createDocumentShareToken("doc-1", 3);
  const payload = verifyDocumentShareToken(token);
  assert.equal(payload.documentId, "doc-1");
  assert.equal(payload.shareVersion, 3);
  assert.equal(payload.allowDownload, false);
  assert.equal(payload.type, "document_share");
});

test("share token conserve allowDownload=true quand demandé", () => {
  const token = createDocumentShareToken("doc-1", 0, { allowDownload: true });
  const payload = verifyDocumentShareToken(token);
  assert.equal(payload.allowDownload, true);
});

test("share token refuse un token d'un autre type", async () => {
  const jwt = (await import("jsonwebtoken")).default;
  const { config } = await import("../src/config/env.js");
  const token = jwt.sign({ type: "other", documentId: "doc-1", shareVersion: 0 }, config.jwtSecret, { expiresIn: "30d" });
  assert.throws(() => verifyDocumentShareToken(token), /Type de lien invalide/);
});

test("share token refuse une version de partage non entière", async () => {
  const jwt = (await import("jsonwebtoken")).default;
  const { config } = await import("../src/config/env.js");
  const token = jwt.sign({ type: "document_share", documentId: "doc-1", shareVersion: "1" }, config.jwtSecret, { expiresIn: "30d" });
  assert.throws(() => verifyDocumentShareToken(token), /Version de partage invalide/);
});

test("share token refuse un documentId manquant", async () => {
  const jwt = (await import("jsonwebtoken")).default;
  const { config } = await import("../src/config/env.js");
  const token = jwt.sign({ type: "document_share", shareVersion: 0 }, config.jwtSecret, { expiresIn: "30d" });
  assert.throws(() => verifyDocumentShareToken(token), /Document invalide/);
});

test("share token expiré est refusé", async () => {
  const jwt = (await import("jsonwebtoken")).default;
  const { config } = await import("../src/config/env.js");
  const token = jwt.sign({ type: "document_share", documentId: "doc-1", shareVersion: 0 }, config.jwtSecret, { expiresIn: -10 });
  assert.throws(() => verifyDocumentShareToken(token));
});

test("share token falsifié est refusé", () => {
  const token = createDocumentShareToken("doc-1", 0);
  const tampered = token.slice(0, -2) + (token.endsWith("a") ? "b" : "a");
  assert.throws(() => verifyDocumentShareToken(tampered));
});
