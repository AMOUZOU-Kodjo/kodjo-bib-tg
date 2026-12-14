import assert from "node:assert/strict";
import test, { mock } from "node:test";

process.env.DATABASE_URL ||= "postgres://test:test@localhost:5432/test";
process.env.JWT_SECRET ||= "test-secret-0123456789-0123456789-0123456789";
process.env.FRONTEND_URL ||= "https://example.test";
process.env.NODE_ENV = "test";
process.env.TURNSTILE_SECRET_KEY = "";
process.env.TURNSTILE_SITE_KEY = "";

const queryCalls = [];
const fakeQuery = async (sql, params = []) => {
  queryCalls.push({ sql: String(sql), params });
  return fakeQuery.impl({ sql: String(sql), params });
};
fakeQuery.impl = async () => ({ rows: [], rowCount: 0 });

const deleteRaw = mock.fn(async () => {});
const deletePreview = mock.fn(async () => {});

await mock.module("../src/config/db.js", {
  exports: {
    pool: { connect: async () => ({ query: fakeQuery, release() {} }) },
    query: fakeQuery,
    touchDatabaseActivity: mock.fn(),
    ensureFeatureSchema: mock.fn(async () => {}),
    ensureSecuritySchema: mock.fn(async () => {}),
    ensureAnalyticsSchema: mock.fn(async () => {}),
    databaseUnavailable: async () => false
  }
});

await mock.module("../src/services/cloudinary.service.js", {
  exports: {
    uploadRaw: async () => ({ public_id: "x" }),
    uploadAttachment: async () => ({ public_id: "x" }),
    uploadPreview: () => ({ public_id: "p" }),
    uploadAvatar: async () => ({ public_id: "a" }),
    uploadArticleImage: async () => ({ public_id: "n" }),
    deleteAvatar: async () => {},
    deleteRaw,
    deletePreview,
    getSignedDownloadUrl: async () => "https://example.test/download",
    getSignedViewUrl: async () => "https://example.test/view",
    getPdfThumbnailUrl: () => null,
    getPreviewUrl: () => null,
    getDocumentThumbnailUrl: () => null
  }
});

const { default: app } = await import("../src/app.js");
const jwt = (await import("jsonwebtoken")).default;
const { config } = await import("../src/config/env.js");
const { purgeExpiredTrash } = await import("../src/scripts/purge-trash.js");

const OWNER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const DOC_ID = "11111111-1111-4111-8111-111111111111";
const OLD_DATE = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString();
const RECENT_DATE = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();

function authHeader(userId = OWNER_ID) {
  return { Authorization: `Bearer ${jwt.sign({ id: userId, role: "user", tokenVersion: 0 }, config.jwtSecret, { expiresIn: "1h" })}` };
}

function userRow(id) {
  return { id, email: `${id}@example.test`, display_name: "User", email_verified: true, role: "user", token_version: 0 };
}

function resetDb(impl = async () => ({ rows: [], rowCount: 0 })) {
  queryCalls.length = 0;
  deleteRaw.mock.resetCalls();
  deletePreview.mock.resetCalls();
  fakeQuery.impl = impl;
}

function startServer() {
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      resolve({ server, base: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

async function request(base, path, options = {}) {
  const res = await fetch(`${base}${path}`, { redirect: "manual", ...options });
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  return { res, body };
}

function docRow(overrides = {}) {
  return {
    id: DOC_ID,
    owner_id: OWNER_ID,
    visibility: "private",
    title: "Mon document",
    original_filename: "notes.pdf",
    mime_type: "application/pdf",
    size_bytes: 7,
    deleted_at: null,
    cloudinary_public_id: "raw/key",
    preview_public_id: "img/key",
    ...overrides
  };
}

function authedDb(doc, impl) {
  resetDb(async ({ sql, params }) => {
    if (sql.includes("FROM users WHERE id = $1")) return { rows: [userRow(params[0])], rowCount: 1 };
    if (sql.includes("FROM settings")) return { rows: [{ public_browsing: true }], rowCount: 1 };
    if (sql.includes("FROM documents") && params?.[0] === DOC_ID) return { rows: doc ? [doc] : [], rowCount: doc ? 1 : 0 };
    if (impl) {
      const value = await impl({ sql, params });
      if (value !== undefined) return value;
    }
    return { rows: [], rowCount: 0 };
  });
}

test("DELETE /api/documents/:id met le document en corbeille 30 jours sans toucher au fichier", async () => {
  authedDb(docRow());
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/api/documents/${DOC_ID}`, { method: "DELETE", headers: authHeader() });
    assert.equal(res.status, 200);
    assert.equal(body.trashed, true);
    assert.match(body.restoreUntil, /^\d{4}-\d{2}-\d{2}T/);
    assert.equal(deleteRaw.mock.calls.length, 0);
    assert.equal(deletePreview.mock.calls.length, 0);
    assert.equal(queryCalls.filter((c) => /^DELETE FROM documents/i.test(c.sql.trim())).length, 0);
    assert.equal(queryCalls.filter((c) => /UPDATE documents SET deleted_at = now\(\)/i.test(c.sql)).length, 1);
  } finally { server.close(); }
});

test("POST /api/documents/:id/restore refuse un document d'un autre utilisateur", async () => {
  authedDb(docRow({ deleted_at: RECENT_DATE }));
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/api/documents/${DOC_ID}/restore`, { method: "POST", headers: authHeader(OTHER_ID) });
    assert.equal(res.status, 403);
    assert.equal(body.error.code, "FORBIDDEN");
    assert.equal(queryCalls.filter((c) => /UPDATE documents SET deleted_at = NULL/i.test(c.sql)).length, 0);
  } finally { server.close(); }
});

test("POST /api/documents/:id/restore restaure un document récent", async () => {
  authedDb(docRow({ deleted_at: RECENT_DATE }));
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/api/documents/${DOC_ID}/restore`, { method: "POST", headers: authHeader() });
    assert.equal(res.status, 200);
    assert.equal(body.restored, true);
    assert.equal(queryCalls.filter((c) => /UPDATE documents SET deleted_at = NULL/i.test(c.sql)).length, 1);
    assert.equal(queryCalls.filter((c) => c.sql.includes("INSERT INTO access_logs")).length, 1);
  } finally { server.close(); }
});

test("POST /api/documents/:id/restore refuse une restauration après 30 jours", async () => {
  authedDb(docRow({ deleted_at: OLD_DATE }));
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/api/documents/${DOC_ID}/restore`, { method: "POST", headers: authHeader() });
    assert.equal(res.status, 410);
    assert.equal(body.error.code, "TRASH_EXPIRED");
    assert.equal(queryCalls.filter((c) => /UPDATE documents SET deleted_at = NULL/i.test(c.sql)).length, 0);
  } finally { server.close(); }
});

test("DELETE /api/documents/:id/permanent exige d'abord la corbeille puis supprime fichier et ligne", async () => {
  authedDb(docRow({ deleted_at: RECENT_DATE }));
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/api/documents/${DOC_ID}/permanent`, { method: "DELETE", headers: authHeader() });
    assert.equal(res.status, 200);
    assert.equal(body.deleted, true);
    assert.equal(deleteRaw.mock.calls.length, 1);
    assert.equal(deletePreview.mock.calls.length, 1);
    assert.equal(queryCalls.filter((c) => /^DELETE FROM documents/i.test(c.sql.trim())).length, 1);
  } finally { server.close(); }
});

test("DELETE /api/documents/:id/permanent refuse un document qui n'est pas en corbeille", async () => {
  authedDb(docRow({ deleted_at: null }));
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/api/documents/${DOC_ID}/permanent`, { method: "DELETE", headers: authHeader() });
    assert.equal(res.status, 400);
    assert.equal(body.error.code, "NOT_IN_TRASH");
    assert.equal(deleteRaw.mock.calls.length, 0);
    assert.equal(queryCalls.filter((c) => /^DELETE FROM documents/i.test(c.sql.trim())).length, 0);
  } finally { server.close(); }
});

test("GET /api/users/me/trash liste uniquement les documents supprimés de l'utilisateur", async () => {
  resetDb(async ({ sql, params }) => {
    if (sql.includes("FROM users WHERE id = $1")) return { rows: [userRow(params[0])], rowCount: 1 };
    if (sql.includes("FROM documents") && sql.includes("deleted_at IS NOT NULL")) {
      assert.equal(params[0], OWNER_ID);
      return { rows: [{ id: DOC_ID, title: "Mon document", deleted_at: RECENT_DATE, restore_until: new Date(Date.now() + 28 * 86400000).toISOString() }], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  });
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, "/api/users/me/trash", { headers: authHeader() });
    assert.equal(res.status, 200);
    assert.equal(body.retentionDays, 30);
    assert.equal(body.documents.length, 1);
    assert.equal(body.documents[0].id, DOC_ID);
  } finally { server.close(); }
});

test("purgeExpiredTrash en simulation ne supprime rien", async () => {
  resetDb(async ({ sql }) => {
    if (sql.includes("FROM documents") && sql.includes("deleted_at IS NOT NULL")) {
      return { rows: [{ id: DOC_ID, deleted_at: OLD_DATE, cloudinary_public_id: "raw/key", preview_public_id: null }], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  });
  const result = await purgeExpiredTrash({ dryRun: true, limit: 10 });
  assert.equal(result.candidates, 1);
  assert.equal(result.purged, 0);
  assert.equal(deleteRaw.mock.calls.length, 0);
  assert.equal(queryCalls.filter((c) => /^DELETE FROM documents/i.test(c.sql.trim())).length, 0);
});

test("purgeExpiredTrash supprime le stockage avant la ligne et journalise", async () => {
  resetDb(async ({ sql }) => {
    if (sql.includes("FROM documents") && sql.includes("deleted_at IS NOT NULL")) {
      return { rows: [{ id: DOC_ID, deleted_at: OLD_DATE, cloudinary_public_id: "raw/key", preview_public_id: null }], rowCount: 1 };
    }
    if (sql.includes("INSERT INTO access_logs")) {
      assert.equal(sql.includes("document.purge"), true);
      return { rows: [], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  });
  const result = await purgeExpiredTrash({ dryRun: false, limit: 10 });
  assert.equal(result.purged, 1);
  assert.equal(result.failed, 0);
  assert.equal(deleteRaw.mock.calls.length, 1);
  // Le service réel ignore un identifiant de miniature vide ; le mock enregistre l'appel.
  assert.equal(deletePreview.mock.calls.length, 1);
  const deleteIndex = queryCalls.findIndex((c) => /^DELETE FROM documents/i.test(c.sql.trim()));
  const logIndex = queryCalls.findIndex((c) => c.sql.includes("INSERT INTO access_logs"));
  assert.ok(deleteIndex >= 0 && logIndex > deleteIndex);
});
