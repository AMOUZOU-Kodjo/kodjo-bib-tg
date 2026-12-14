import assert from "node:assert/strict";
import test, { mock } from "node:test";

process.env.DATABASE_URL ||= "postgres://test:test@localhost:5432/test";
process.env.JWT_SECRET ||= "test-secret-0123456789-0123456789-0123456789";
process.env.IP_HASH_SALT ||= "test-ip-salt";
process.env.FRONTEND_URL ||= "https://example.test";
process.env.NODE_ENV = "test";

const insertCalls = [];
let failWrites = false;
const query = mock.fn(async (sql, params) => {
  if (failWrites) throw new Error("db down");
  insertCalls.push({ sql: String(sql), params });
  return { rows: [], rowCount: 1 };
});
const ensureFeatureSchema = mock.fn(async () => {});

await mock.module("../src/config/db.js", {
  namedExports: {
    query,
    ensureFeatureSchema,
    touchDatabaseActivity: mock.fn(),
    ensureSecuritySchema: mock.fn(async () => {}),
    ensureAnalyticsSchema: mock.fn(async () => {}),
    pool: { connect: async () => ({ query, release() {} }) },
    databaseUnavailable: async () => false
  }
});

const { logAccess, hashIp, hashShareToken, getClientIp } = await import("../src/services/accessLog.service.js");

test("getClientIp utilise le premier x-forwarded-for", () => {
  assert.equal(getClientIp({ headers: { "x-forwarded-for": "203.0.113.9, 10.0.0.1" }, ip: "10.0.0.2" }), "203.0.113.9");
  assert.equal(getClientIp({ headers: {}, ip: "10.0.0.2" }), "10.0.0.2");
  assert.equal(getClientIp({}), "");
});

test("hashIp est déterministe, salé et ne contient pas l'IP en clair", () => {
  const a = hashIp("203.0.113.9");
  assert.match(a, /^[a-f0-9]{32}$/);
  assert.equal(a, hashIp("203.0.113.9"));
  assert.notEqual(a, hashIp("203.0.113.10"));
  assert.ok(!a.includes("203.0.113"));
  const before = process.env.IP_HASH_SALT;
  process.env.IP_HASH_SALT = "another-salt";
  assert.notEqual(hashIp("203.0.113.9"), a);
  process.env.IP_HASH_SALT = before;
  assert.equal(hashIp(null), null);
});

test("hashShareToken ne stocke pas le jeton en clair", () => {
  const token = "eyJhbGciOiJIUzI1NiJ9.eyJ0eXBlIjoiZG9jdW1lbnRfc2hhcmUifQ.signature";
  const hash = hashShareToken(token);
  assert.match(hash, /^[a-f0-9]{32}$/);
  assert.ok(!hash.includes("eyJhbGciOi"));
  assert.equal(hash, hashShareToken(token));
  assert.equal(hashShareToken(""), null);
});

test("logAccess insère un journal minimalisé (jeton/IP hachés, UA tronqué)", async () => {
  insertCalls.length = 0;
  await logAccess({
    req: {
      headers: {
        "x-forwarded-for": "203.0.113.9",
        "user-agent": "x".repeat(500)
      }
    },
    userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    action: "share.file",
    documentId: "11111111-1111-4111-8111-111111111111",
    shareToken: "secret-token-value",
    meta: { outcome: "granted" }
  });
  assert.equal(insertCalls.length, 1);
  assert.match(insertCalls[0].sql, /INSERT INTO access_logs/);
  const params = insertCalls[0].params;
  assert.equal(params[1], "share.file");
  assert.equal(params[3], hashShareToken("secret-token-value"));
  assert.equal(params[4], hashIp("203.0.113.9"));
  assert.equal(params[5].length, 300);
  assert.ok(!JSON.stringify(params).includes("secret-token-value"));
  assert.ok(!JSON.stringify(params).includes("203.0.113.9"));
});

test("logAccess ne bloque jamais le flux utilisateur si l'écriture échoue", async () => {
  const errorSpy = mock.method(console, "error", () => {});
  try {
    failWrites = true;
    await assert.doesNotReject(() => logAccess({ req: {}, action: "document.view", meta: { outcome: "granted" } }));
    assert.ok(errorSpy.mock.calls.length >= 1);
  } finally {
    failWrites = false;
    errorSpy.mock.restore();
  }
});
