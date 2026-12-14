import assert from "node:assert/strict";
import test, { mock } from "node:test";

process.env.DATABASE_URL ||= "postgres://test:test@localhost:5432/test";
process.env.JWT_SECRET ||= "test-secret-0123456789-0123456789-0123456789";
process.env.FRONTEND_URL ||= "https://example.test";
process.env.NODE_ENV = "test";

const queryCalls = [];
const fakeQuery = async (sql, params = []) => {
  queryCalls.push({ sql: String(sql), params });
  return fakeQuery.impl({ sql: String(sql), params });
};
fakeQuery.impl = async () => ({ rows: [], rowCount: 0 });

const touchDatabaseActivity = mock.fn();
const ensureFeatureSchema = mock.fn(async () => {});
const ensureSecuritySchema = mock.fn(async () => {});
const ensureAnalyticsSchema = mock.fn(async () => {});

function fakeClient() {
  return {
    query: async (sql, params = []) => fakeQuery(sql, params),
    release() {}
  };
}

await mock.module("../src/config/db.js", {
  namedExports: {
    pool: { connect: async () => fakeClient() },
    query: fakeQuery,
    touchDatabaseActivity,
    ensureFeatureSchema,
    ensureSecuritySchema,
    ensureAnalyticsSchema,
    databaseUnavailable: async () => false
  }
});

const { default: app } = await import("../src/app.js");
const jwt = (await import("jsonwebtoken")).default;
const { config } = await import("../src/config/env.js");

function tokenFor(userId, { role = "user", tokenVersion = 0 } = {}) {
  return jwt.sign({ id: userId, role, tokenVersion }, config.jwtSecret, { expiresIn: "1h" });
}

function authHeader(userId, opts) {
  return { Authorization: `Bearer ${tokenFor(userId, opts)}` };
}

const DOC_ID = "11111111-1111-4111-8111-111111111111";
const OWNER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ADMIN_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

function userRow(id, role = "user", tokenVersion = 0) {
  return { id, email: `${id}@example.test`, display_name: "User", email_verified: true, role, token_version: tokenVersion };
}

function mockAuthedAs(userId, role = "user", docRow = null, extra = null) {
  resetDb(async ({ sql, params }) => {
    if (sql.includes("FROM users WHERE id = $1")) {
      return { rows: [userRow(params[0], params[0] === ADMIN_ID ? "admin" : role)], rowCount: 1 };
    }
    if (sql.includes("FROM settings")) return { rows: [{ public_browsing: true }], rowCount: 1 };
    if (extra) {
      const r = await extra({ sql, params });
      if (r !== undefined) return r;
    }
    if (sql.includes("FROM documents d") && sql.includes("WHERE d.id = $1")) {
      return { rows: docRow ? [docRow] : [], rowCount: docRow ? 1 : 0 };
    }
    if (sql.match(/FROM documents WHERE id = \$1/)) {
      return { rows: docRow ? [docRow] : [], rowCount: docRow ? 1 : 0 };
    }
    if (sql.includes("FROM likes") || sql.includes("FROM favorites")) return { rows: [], rowCount: 0 };
    if (sql.includes("FROM downloads")) return { rows: [], rowCount: 0 };
    return { rows: [], rowCount: 0 };
  });
}

function startServer() {
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({
        server,
        base: `http://127.0.0.1:${port}`
      });
    });
  });
}

async function request(base, path, options = {}) {
  const res = await fetch(`${base}${path}`, {
    redirect: "manual",
    ...options,
    headers: {
      ...(options.headers || {})
    }
  });
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  return { res, body, text };
}

function resetDb(impl) {
  queryCalls.length = 0;
  fakeQuery.impl = impl;
}

test("GET /api/documents/:id refuse l'accès à un document privé d'un autre utilisateur (pas de fuite)", async () => {
  resetDb(async ({ sql }) => {
    if (sql.includes("FROM documents d") && sql.includes("WHERE d.id = $1")) {
      return { rows: [{ id: "11111111-1111-4111-8111-111111111111", owner_id: "owner-A", visibility: "private", title: "Secret", description: "", cloudinary_public_id: "x", preview_public_id: null, mime_type: "application/pdf", share_version: 0, share_enabled: false, category: null, tags: [] }], rowCount: 1 };
    }
    if (sql.includes("FROM likes")) return { rows: [], rowCount: 0 };
    if (sql.includes("FROM favorites")) return { rows: [], rowCount: 0 };
    if (sql.includes("FROM settings")) return { rows: [{ public_browsing: true }], rowCount: 1 };
    return { rows: [], rowCount: 0 };
  });

  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, "/api/documents/11111111-1111-4111-8111-111111111111");
    assert.equal(res.status, 404);
    assert.equal(body.error.code, "NOT_FOUND");
  } finally {
    server.close();
  }
});

test("GET /api/documents/:id expose un document public à un visiteur", async () => {
  resetDb(async ({ sql }) => {
    if (sql.includes("FROM documents d") && sql.includes("WHERE d.id = $1")) {
      return { rows: [{ id: "11111111-1111-4111-8111-111111111111", owner_id: "owner-A", visibility: "public", title: "Public", description: "d", cloudinary_public_id: "x", preview_public_id: null, mime_type: "application/pdf", share_version: 0, share_enabled: false, category: null, tags: [], created_at: new Date().toISOString(), view_count: 0, download_count: 0, like_count: 0 }], rowCount: 1 };
    }
    if (sql.includes("FROM likes")) return { rows: [], rowCount: 0 };
    if (sql.includes("FROM favorites")) return { rows: [], rowCount: 0 };
    if (sql.includes("FROM settings")) return { rows: [{ public_browsing: true }], rowCount: 1 };
    return { rows: [], rowCount: 0 };
  });

  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, "/api/documents/11111111-1111-4111-8111-111111111111");
    assert.equal(res.status, 200);
    assert.equal(body.document.title, "Public");
    assert.equal(body.document.cloudinary_public_id, undefined);
  } finally {
    server.close();
  }
});

test("GET /api/documents/:id refuse un identifiant non-UUID (anti devinette)", async () => {
  resetDb(async () => ({ rows: [], rowCount: 0 }));
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, "/api/documents/123");
    assert.equal(res.status, 400);
    assert.equal(body.error.code, "INVALID_ID");
    assert.equal(queryCalls.length, 0);
  } finally {
    server.close();
  }
});

test("POST /api/documents/:id/download exige une authentification", async () => {
  resetDb(async () => ({ rows: [], rowCount: 0 }));
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, "/api/documents/11111111-1111-4111-8111-111111111111/download", { method: "POST" });
    assert.equal(res.status, 401);
    assert.equal(body.error.code, "UNAUTHORIZED");
  } finally {
    server.close();
  }
});

test("GET /api/documents/:id/preview exige une authentification", async () => {
  resetDb(async () => ({ rows: [], rowCount: 0 }));
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, "/api/documents/11111111-1111-4111-8111-111111111111/preview");
    assert.equal(res.status, 401);
    assert.equal(body.error.code, "UNAUTHORIZED");
  } finally {
    server.close();
  }
});

test("DELETE /api/documents/:id exige une authentification", async () => {
  resetDb(async () => ({ rows: [], rowCount: 0 }));
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, "/api/documents/11111111-1111-4111-8111-111111111111", { method: "DELETE" });
    assert.equal(res.status, 401);
    assert.equal(body.error.code, "UNAUTHORIZED");
  } finally {
    server.close();
  }
});

test("PATCH /api/documents/:id exige une authentification", async () => {
  resetDb(async () => ({ rows: [], rowCount: 0 }));
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, "/api/documents/11111111-1111-4111-8111-111111111111", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: "x" }) });
    assert.equal(res.status, 401);
    assert.equal(body.error.code, "UNAUTHORIZED");
  } finally {
    server.close();
  }
});

test("GET /api/admin/stats refuse un visiteur non authentifié", async () => {
  resetDb(async () => ({ rows: [], rowCount: 0 }));
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, "/api/admin/stats");
    assert.equal(res.status, 401);
    assert.equal(body.error.code, "UNAUTHORIZED");
  } finally {
    server.close();
  }
});

test("Partage public: document introuvable => 404 propre (pas de 500)", async () => {
  resetDb(async ({ sql }) => {
    if (sql.includes("FROM documents d") && sql.includes("d.visibility = 'public'")) return { rows: [], rowCount: 0 };
    return { rows: [], rowCount: 0 };
  });
  const { server, base } = await startServer();
  try {
    const { res } = await request(base, "/share/public/11111111-1111-4111-8111-111111111111", { headers: { Accept: "application/json" } });
    assert.equal(res.status, 404);
  } finally {
    server.close();
  }
});

test("Partage token: token falsifié => 404 (lien invalide/expiré), pas de fuite", async () => {
  resetDb(async () => ({ rows: [], rowCount: 0 }));
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, "/share/not-a-valid-token", { headers: { Accept: "application/json" } });
    assert.equal(res.status, 404);
    assert.equal(body.error.code, "NOT_FOUND");
    // aucun accès DB document ne doit être tenté pour un token invalide
    const docLookups = queryCalls.filter((c) => c.sql.includes("FROM documents d"));
    assert.equal(docLookups.length, 0);
  } finally {
    server.close();
  }
});

test("Partage token: version révoquée (share_version différent) => 404", async () => {
  const { createDocumentShareToken } = await import("../src/services/share.service.js");
  const token = createDocumentShareToken("11111111-1111-4111-8111-111111111111", 1);
  resetDb(async ({ sql }) => {
    if (sql.includes("FROM documents d") && sql.includes("WHERE d.id = $1")) {
      return { rows: [{ id: "11111111-1111-4111-8111-111111111111", owner_id: "owner-A", visibility: "private", share_enabled: true, share_version: 2, title: "Secret", cloudinary_public_id: "x", preview_public_id: null, mime_type: "application/pdf" }], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  });
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/share/${token}`, { headers: { Accept: "application/json" } });
    assert.equal(res.status, 404);
    assert.equal(body.error.code, "NOT_FOUND");
  } finally {
    server.close();
  }
});

test("Partage token: lien révoqué (share_enabled false) => 404", async () => {
  const { createDocumentShareToken } = await import("../src/services/share.service.js");
  const token = createDocumentShareToken("11111111-1111-4111-8111-111111111111", 2);
  resetDb(async ({ sql }) => {
    if (sql.includes("FROM documents d") && sql.includes("WHERE d.id = $1")) {
      return { rows: [{ id: "11111111-1111-4111-8111-111111111111", owner_id: "owner-A", visibility: "private", share_enabled: false, share_version: 2, title: "Secret", cloudinary_public_id: "x", preview_public_id: null, mime_type: "application/pdf" }], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  });
  const { server, base } = await startServer();
  try {
    const { res } = await request(base, `/share/${token}`, { headers: { Accept: "application/json" } });
    assert.equal(res.status, 404);
  } finally {
    server.close();
  }
});

test("Partage token valide d'un doc privé partagé renvoie les métadonnées (sans id interne sensible fuite)", async () => {
  const { createDocumentShareToken } = await import("../src/services/share.service.js");
  const token = createDocumentShareToken("11111111-1111-4111-8111-111111111111", 2);
  resetDb(async ({ sql }) => {
    if (sql.includes("FROM documents d") && sql.includes("WHERE d.id = $1")) {
      return { rows: [{ id: "11111111-1111-4111-8111-111111111111", owner_id: "owner-A", visibility: "private", share_enabled: true, share_version: 2, title: "Partagé", description: "ok", category: "cat", cloudinary_public_id: "x", preview_public_id: null, mime_type: "application/pdf", original_filename: "a.pdf", size_bytes: 10, created_at: new Date().toISOString(), view_count: 0, download_count: 0, price: null, seller_whatsapp: null, author_name: "Alice" }], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  });
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/share/${token}`, { headers: { Accept: "application/json" } });
    assert.equal(res.status, 200);
    assert.equal(body.document.title, "Partagé");
    assert.equal(body.document.cloudinary_public_id, undefined);
    assert.equal(body.document.share_version, undefined);
  } finally {
    server.close();
  }
});


test("GET /api/documents/:id : un autre utilisateur ne peut pas lire un document privé (404 sans fuite)", async () => {
  const privateDoc = { id: DOC_ID, owner_id: OWNER_ID, visibility: "private", title: "Secret", description: "", cloudinary_public_id: "x", preview_public_id: null, mime_type: "application/pdf", share_version: 0, share_enabled: false, category: null, tags: [], created_at: new Date().toISOString(), view_count: 0, download_count: 0, like_count: 0 };
  mockAuthedAs(OTHER_ID, "user", privateDoc);
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/api/documents/${DOC_ID}`, { headers: authHeader(OTHER_ID) });
    assert.equal(res.status, 404);
    assert.equal(body.error.code, "NOT_FOUND");
  } finally { server.close(); }
});

test("GET /api/documents/:id : le propriétaire peut lire son document privé", async () => {
  const privateDoc = { id: DOC_ID, owner_id: OWNER_ID, visibility: "private", title: "Mon doc", description: "", cloudinary_public_id: "x", preview_public_id: null, mime_type: "application/pdf", share_version: 0, share_enabled: false, category: null, tags: [], created_at: new Date().toISOString(), view_count: 0, download_count: 0, like_count: 0 };
  mockAuthedAs(OWNER_ID, "user", privateDoc);
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/api/documents/${DOC_ID}`, { headers: authHeader(OWNER_ID) });
    assert.equal(res.status, 200);
    assert.equal(body.document.title, "Mon doc");
  } finally { server.close(); }
});

test("GET /api/documents/:id : un admin peut lire un document privé", async () => {
  const privateDoc = { id: DOC_ID, owner_id: OWNER_ID, visibility: "private", title: "Secret", description: "", cloudinary_public_id: "x", preview_public_id: null, mime_type: "application/pdf", share_version: 0, share_enabled: false, category: null, tags: [], created_at: new Date().toISOString(), view_count: 0, download_count: 0, like_count: 0 };
  mockAuthedAs(ADMIN_ID, "admin", privateDoc);
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/api/documents/${DOC_ID}`, { headers: authHeader(ADMIN_ID, { role: "admin" }) });
    assert.equal(res.status, 200);
    assert.equal(body.document.title, "Secret");
  } finally { server.close(); }
});

test("DELETE /api/documents/:id : un autre utilisateur ne peut pas supprimer (403) et aucun delete SQL n'est exécuté", async () => {
  const privateDoc = { id: DOC_ID, owner_id: OWNER_ID, cloudinary_public_id: "rawpub", preview_public_id: "prevpub" };
  mockAuthedAs(OTHER_ID, "user", privateDoc);
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/api/documents/${DOC_ID}`, { method: "DELETE", headers: authHeader(OTHER_ID) });
    assert.equal(res.status, 403);
    assert.equal(body.error.code, "FORBIDDEN");
    const deletes = queryCalls.filter((c) => /^DELETE FROM documents/i.test(c.sql.trim()));
    assert.equal(deletes.length, 0);
  } finally { server.close(); }
});

test("PATCH /api/documents/:id : un autre utilisateur ne peut pas modifier (403) et aucun UPDATE n'est exécuté", async () => {
  const privateDoc = { id: DOC_ID, owner_id: OWNER_ID, visibility: "private" };
  mockAuthedAs(OTHER_ID, "user", privateDoc);
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/api/documents/${DOC_ID}`, { method: "PATCH", headers: { ...authHeader(OTHER_ID), "Content-Type": "application/json" }, body: JSON.stringify({ title: "Hack" }) });
    assert.equal(res.status, 403);
    assert.equal(body.error.code, "FORBIDDEN");
    const updates = queryCalls.filter((c) => /^UPDATE documents/i.test(c.sql.trim()));
    assert.equal(updates.length, 0);
  } finally { server.close(); }
});

test("GET /api/documents/:id/share : un autre utilisateur ne peut pas lire le lien (403)", async () => {
  const privateDoc = { id: DOC_ID, owner_id: OWNER_ID, visibility: "private", share_enabled: true, share_version: 2 };
  mockAuthedAs(OTHER_ID, "user", privateDoc);
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/api/documents/${DOC_ID}/share`, { headers: authHeader(OTHER_ID) });
    assert.equal(res.status, 403);
    assert.equal(body.error.code, "FORBIDDEN");
  } finally { server.close(); }
});

test("POST /api/documents/:id/share : un autre utilisateur ne peut pas activer le partage (403)", async () => {
  const privateDoc = { id: DOC_ID, owner_id: OWNER_ID, visibility: "private", share_enabled: false, share_version: 1 };
  mockAuthedAs(OTHER_ID, "user", privateDoc);
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/api/documents/${DOC_ID}/share`, { method: "POST", headers: authHeader(OTHER_ID) });
    assert.equal(res.status, 403);
    assert.equal(body.error.code, "FORBIDDEN");
  } finally { server.close(); }
});

test("DELETE /api/documents/:id/share : un autre utilisateur ne peut pas révoquer (403) et aucune révocation SQL", async () => {
  const privateDoc = { id: DOC_ID, owner_id: OWNER_ID, visibility: "private", share_enabled: true, share_version: 1 };
  mockAuthedAs(OTHER_ID, "user", privateDoc);
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/api/documents/${DOC_ID}/share`, { method: "DELETE", headers: authHeader(OTHER_ID) });
    assert.equal(res.status, 403);
    assert.equal(body.error.code, "FORBIDDEN");
    const revokes = queryCalls.filter((c) => /share_enabled\s*=\s*false/i.test(c.sql) && /UPDATE documents/i.test(c.sql));
    assert.equal(revokes.length, 0);
  } finally { server.close(); }
});

test("GET /api/admin/stats refuse un utilisateur connecté non-admin (403)", async () => {
  mockAuthedAs(OTHER_ID, "user", null);
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, "/api/admin/stats", { headers: authHeader(OTHER_ID) });
    assert.equal(res.status, 403);
    assert.equal(body.error.code, "FORBIDDEN");
  } finally { server.close(); }
});

test("GET /api/admin/settings refuse un utilisateur connecté non-admin (403)", async () => {
  mockAuthedAs(OTHER_ID, "user", null);
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, "/api/admin/settings", { headers: authHeader(OTHER_ID) });
    assert.equal(res.status, 403);
    assert.equal(body.error.code, "FORBIDDEN");
  } finally { server.close(); }
});

test("DELETE /api/documents/:id sur son propre doc : met en corbeille sans supprimer le fichier (owner)", async () => {
  const ownDoc = { id: DOC_ID, owner_id: OWNER_ID, cloudinary_public_id: "rawpub", preview_public_id: null };
  mockAuthedAs(OWNER_ID, "user", ownDoc);
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/api/documents/${DOC_ID}`, { method: "DELETE", headers: authHeader(OWNER_ID) });
    assert.equal(res.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.trashed, true);
    const deletes = queryCalls.filter((c) => /^DELETE FROM documents/i.test(c.sql.trim()));
    assert.equal(deletes.length, 0);
    const trash = queryCalls.filter((c) => /UPDATE documents SET deleted_at = now\(\)/i.test(c.sql));
    assert.equal(trash.length, 1);
  } finally { server.close(); }
});


test("POST /api/documents/:id/download : un autre utilisateur ne peut pas télécharger un document privé (404, aucune mutation)", async () => {
  const privateDoc = { id: DOC_ID, owner_id: OWNER_ID, visibility: "private", cloudinary_public_id: "raw", cloudinary_resource_type: "raw", original_filename: "secret.pdf", price: null };
  mockAuthedAs(OTHER_ID, "user", privateDoc);
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/api/documents/${DOC_ID}/download`, { method: "POST", headers: authHeader(OTHER_ID) });
    assert.equal(res.status, 404);
    assert.equal(body.error.code, "NOT_FOUND");
    const mutations = queryCalls.filter((c) => /INSERT INTO downloads|INSERT INTO credit_transactions|UPDATE users SET|UPDATE documents SET download_count/i.test(c.sql));
    assert.equal(mutations.length, 0, `mutations inattendues: ${mutations.map((m)=>m.sql).join(" | ")}`);
  } finally { server.close(); }
});

test("GET /api/documents/:id/preview : un autre utilisateur ne peut pas prévisualiser un document privé (404)", async () => {
  const privateDoc = { id: DOC_ID, owner_id: OWNER_ID, visibility: "private", price: null, cloudinary_public_id: "raw", cloudinary_resource_type: "raw", original_filename: "secret.pdf", mime_type: "application/pdf" };
  mockAuthedAs(OTHER_ID, "user", privateDoc);
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/api/documents/${DOC_ID}/preview`, { headers: authHeader(OTHER_ID) });
    assert.equal(res.status, 404);
    assert.equal(body.error.code, "NOT_FOUND");
  } finally { server.close(); }
});

test("GET /api/documents/:id/preview-content : un autre utilisateur ne peut pas prévisualiser un document privé (404)", async () => {
  const privateDoc = { id: DOC_ID, owner_id: OWNER_ID, visibility: "private", price: null, cloudinary_public_id: "raw", cloudinary_resource_type: "raw", original_filename: "secret.pdf", mime_type: "application/pdf" };
  mockAuthedAs(OTHER_ID, "user", privateDoc);
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/api/documents/${DOC_ID}/preview-content`, { headers: authHeader(OTHER_ID) });
    assert.equal(res.status, 404);
    assert.equal(body.error.code, "NOT_FOUND");
  } finally { server.close(); }
});

test("GET /api/documents/:id/view-file : un autre utilisateur ne peut pas voir le fichier d'un document privé (404)", async () => {
  const privateDoc = { id: DOC_ID, owner_id: OWNER_ID, visibility: "private", price: null, cloudinary_public_id: "raw", cloudinary_resource_type: "raw", original_filename: "secret.pdf", mime_type: "application/pdf" };
  mockAuthedAs(OTHER_ID, "user", privateDoc);
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/api/documents/${DOC_ID}/view-file`, { headers: authHeader(OTHER_ID) });
    assert.equal(res.status, 404);
    assert.equal(body.error.code, "NOT_FOUND");
  } finally { server.close(); }
});

test("POST /api/documents/:id/favorite : un autre utilisateur ne peut pas favoriser un document privé (404, aucune mutation)", async () => {
  const privateDoc = { id: DOC_ID, owner_id: OWNER_ID, visibility: "private" };
  mockAuthedAs(OTHER_ID, "user", privateDoc);
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/api/documents/${DOC_ID}/favorite`, { method: "POST", headers: authHeader(OTHER_ID) });
    assert.equal(res.status, 404);
    assert.equal(body.error.code, "NOT_FOUND");
    const mutations = queryCalls.filter((c) => /INSERT INTO favorites|DELETE FROM favorites/i.test(c.sql));
    assert.equal(mutations.length, 0);
  } finally { server.close(); }
});

test("POST /api/documents/:id/like : un autre utilisateur ne peut pas liker un document privé (404, aucune mutation)", async () => {
  const privateDoc = { id: DOC_ID, owner_id: OWNER_ID, visibility: "private" };
  mockAuthedAs(OTHER_ID, "user", privateDoc);
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/api/documents/${DOC_ID}/like`, { method: "POST", headers: authHeader(OTHER_ID) });
    assert.equal(res.status, 404);
    assert.equal(body.error.code, "NOT_FOUND");
    const mutations = queryCalls.filter((c) => /INSERT INTO likes|DELETE FROM likes|UPDATE documents SET like_count/i.test(c.sql));
    assert.equal(mutations.length, 0);
  } finally { server.close(); }
});

test("POST /api/documents/:id/view : un autre utilisateur ne peut pas comptabiliser une vue sur un document privé (404)", async () => {
  const privateDoc = { id: DOC_ID, owner_id: OWNER_ID, visibility: "private" };
  mockAuthedAs(OTHER_ID, "user", privateDoc);
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/api/documents/${DOC_ID}/view`, { method: "POST", headers: authHeader(OTHER_ID) });
    assert.equal(res.status, 404);
    assert.equal(body.error.code, "NOT_FOUND");
    const mutations = queryCalls.filter((c) => /INSERT INTO views|UPDATE documents SET view_count/i.test(c.sql));
    assert.equal(mutations.length, 0);
  } finally { server.close(); }
});

test("GET /api/documents/:id non existant => 404", async () => {
  mockAuthedAs(OTHER_ID, "user", null);
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/api/documents/${DOC_ID}`, { headers: authHeader(OTHER_ID) });
    assert.equal(res.status, 404);
    assert.equal(body.error.code, "NOT_FOUND");
  } finally { server.close(); }
});

test("GET /api/admin/access-logs refuse un visiteur et un non-admin", async () => {
  mockAuthedAs(OTHER_ID, "user", null);
  const { server, base } = await startServer();
  try {
    const anon = await request(base, "/api/admin/access-logs");
    assert.equal(anon.res.status, 401);
    const nonAdmin = await request(base, "/api/admin/access-logs", { headers: authHeader(OTHER_ID) });
    assert.equal(nonAdmin.res.status, 403);
  } finally { server.close(); }
});

function mockShareOwner(doc) {
  resetDb(async ({ sql, params }) => {
    if (sql.includes("FROM users WHERE id = $1")) return { rows: [userRow(params[0], "user")], rowCount: 1 };
    if (sql.includes("UPDATE documents") && sql.includes("share_version")) {
      return { rows: [{ share_version: 1 }], rowCount: 1 };
    }
    if (sql.includes("SELECT share_version FROM documents")) return { rows: [{ share_version: 1 }], rowCount: 1 };
    if (sql.match(/FROM documents WHERE id = \$1/)) return { rows: [doc], rowCount: 1 };
    if (sql.includes("FROM settings")) return { rows: [{ public_browsing: true }], rowCount: 1 };
    return { rows: [], rowCount: 0 };
  });
}

test("POST /api/documents/:id/share refuse une durée invalide (400)", async () => {
  mockShareOwner({ id: DOC_ID, owner_id: OWNER_ID, visibility: "private", share_version: 0, price: null });
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/api/documents/${DOC_ID}/share`, {
      method: "POST",
      headers: { ...authHeader(OWNER_ID), "Content-Type": "application/json" },
      body: JSON.stringify({ expiresIn: "365d" })
    });
    assert.equal(res.status, 400);
    assert.equal(body.error.code, "INVALID_EXPIRY");
    assert.equal(queryCalls.filter((c) => c.sql.includes("UPDATE documents")).length, 0);
  } finally { server.close(); }
});

test("POST /api/documents/:id/share accepte 24h et renvoie la durée appliquée", async () => {
  mockShareOwner({ id: DOC_ID, owner_id: OWNER_ID, visibility: "private", share_version: 0, price: null });
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, `/api/documents/${DOC_ID}/share`, {
      method: "POST",
      headers: { ...authHeader(OWNER_ID), "Content-Type": "application/json" },
      body: JSON.stringify({ expiresIn: "24h", rotate: true })
    });
    assert.equal(res.status, 200);
    assert.equal(body.expiresIn, "24h");
    assert.match(body.url, /\/share\/ey/);
    const jwt = (await import("jsonwebtoken")).default;
    const token = body.url.split("/share/")[1];
    assert.equal(jwt.decode(token).exp - jwt.decode(token).iat, 86400);
  } finally { server.close(); }
});

test("GET /api/admin/access-logs : un admin lit le journal (champs hachés uniquement)", async () => {
  resetDb(async ({ sql }) => {
    if (sql.includes("FROM access_logs")) {
      if (sql.includes("COUNT(*)")) return { rows: [{ total: 1 }], rowCount: 1 };
      return {
        rows: [{
          id: "22222222-2222-4222-8222-222222222222",
          user_id: OWNER_ID,
          action: "document.download",
          document_id: DOC_ID,
          share_token_hash: null,
          ip_hash: "hashed-ip",
          user_agent: "test-agent",
          meta: { outcome: "granted" },
          created_at: new Date().toISOString(),
          user_name: "User"
        }],
        rowCount: 1
      };
    }
    if (sql.includes("FROM users WHERE id = $1")) return { rows: [userRow(ADMIN_ID, "admin")], rowCount: 1 };
    return { rows: [], rowCount: 0 };
  });
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, "/api/admin/access-logs", { headers: authHeader(ADMIN_ID, { role: "admin" }) });
    assert.equal(res.status, 200);
    assert.equal(body.total, 1);
    assert.equal(body.entries[0].action, "document.download");
    assert.equal(body.entries[0].ip_hash, "hashed-ip");
    assert.equal(body.entries[0].share_token_hash, null);
  } finally { server.close(); }
});
