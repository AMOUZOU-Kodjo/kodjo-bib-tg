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

let fetchImpl = async () => Buffer.from("contenu");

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

await mock.module("../src/services/documentStream.service.js", {
  exports: {
    fetchDocumentBuffer: async (doc) => fetchImpl(doc),
    getDocumentPreviewContent: async () => null,
    inlineContentDisposition: () => "inline",
    attachmentContentDisposition: () => "attachment",
    streamDocumentFile: async () => {},
    supportsSimplePreview: () => false,
    extractPreviewContent: async () => null
  }
});

const { default: app } = await import("../src/app.js");
const jwt = (await import("jsonwebtoken")).default;
const JSZip = (await import("jszip")).default;
const { config } = await import("../src/config/env.js");
const { buildAccountExport, safeExportFilename, ExportLimitError } = await import("../src/services/accountExport.service.js");

const USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function authHeader(userId = USER_ID) {
  return { Authorization: `Bearer ${jwt.sign({ id: userId, role: "user", tokenVersion: 0 }, config.jwtSecret, { expiresIn: "1h" })}` };
}

function resetDb(impl = async () => ({ rows: [], rowCount: 0 })) {
  queryCalls.length = 0;
  fakeQuery.impl = impl;
}

function startServer() {
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      resolve({ server, base: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

const DOC = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "Mon document",
  description: "desc",
  category: "Maths",
  tags: ["maths"],
  visibility: "private",
  price: null,
  original_filename: "notes.pdf",
  mime_type: "application/pdf",
  size_bytes: 7,
  cloudinary_public_id: "archives/key",
  created_at: "2026-01-01T00:00:00Z",
  view_count: 1,
  download_count: 0,
  like_count: 0
};

test("safeExportFilename empêche la traversée et garde un nom lisible", () => {
  assert.equal(safeExportFilename("../../secret.pdf", 2), "003-secret.pdf");
  assert.equal(safeExportFilename("mon rapport final.pdf", 0), "001-mon_rapport_final.pdf");
});

test("buildAccountExport produit les fichiers et un manifeste sans secret", async () => {
  const { buffer, metadata } = await buildAccountExport({
    user: { id: USER_ID, email: "user@example.test", display_name: "User", password_hash: "secret-hash" },
    documents: [DOC],
    fetchFile: async () => Buffer.from("contenu-du-fichier")
  });
  const zip = await JSZip.loadAsync(buffer);
  assert.ok(zip.file("documents/001-notes.pdf"));
  assert.equal(await zip.file("documents/001-notes.pdf").async("string"), "contenu-du-fichier");
  const manifest = await zip.file("metadonnees.json").async("string");
  assert.ok(!manifest.includes("secret-hash"));
  assert.equal(JSON.parse(manifest).documents[0].title, "Mon document");
  assert.equal(metadata.totals.exportedFiles, 1);
});

test("buildAccountExport signale un fichier illisible au lieu d'échouer", async () => {
  const { metadata } = await buildAccountExport({
    user: { id: USER_ID },
    documents: [DOC],
    fetchFile: async () => { throw new Error("storage down"); }
  });
  assert.deepEqual(metadata.failedDocuments, [{ id: DOC.id, reason: "fetch_failed" }]);
  assert.equal(metadata.totals.exportedFiles, 0);
});

test("buildAccountExport refuse plus de 200 documents", async () => {
  await assert.rejects(
    () => buildAccountExport({
      user: { id: USER_ID },
      documents: Array.from({ length: 201 }, (_, i) => ({ ...DOC, id: String(i) })),
      fetchFile: async () => Buffer.from("x")
    }),
    (err) => err instanceof ExportLimitError && err.code === "EXPORT_TOO_MANY_DOCUMENTS"
  );
});

test("GET /api/users/me/export exige une authentification", async () => {
  resetDb();
  fetchImpl = async () => Buffer.from("x");
  const { server, base } = await startServer();
  try {
    const { res } = await request(base, "/api/users/me/export");
    assert.equal(res.status, 401);
  } finally { server.close(); }
});

async function request(base, path, options = {}) {
  const res = await fetch(`${base}${path}`, { redirect: "manual", ...options });
  const buffer = Buffer.from(await res.arrayBuffer());
  return { res, buffer };
}

test("GET /api/users/me/export n'exporte que les documents de l'utilisateur connecté", async () => {
  fetchImpl = async () => Buffer.from("contenu");
  resetDb(async ({ sql, params }) => {
    if (sql.includes("FROM documents") && sql.includes("owner_id = $1")) {
      assert.equal(params[0], USER_ID);
      return { rows: [DOC], rowCount: 1 };
    }
    if (sql.includes("FROM users WHERE id = $1")) {
      return { rows: [{ id: USER_ID, email: "user@example.test", display_name: "User", password_hash: "secret-hash", interests: [] }], rowCount: 1 };
    }
    if (sql.includes("INSERT INTO access_logs")) return { rows: [], rowCount: 1 };
    return { rows: [], rowCount: 0 };
  });
  const { server, base } = await startServer();
  try {
    const { res, buffer } = await request(base, "/api/users/me/export", { headers: authHeader() });
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") || "", /application\/zip/);
    assert.match(res.headers.get("content-disposition") || "", /archivia-export-/);
    const zip = await JSZip.loadAsync(buffer);
    assert.ok(zip.file("documents/001-notes.pdf"));
    const manifest = await zip.file("metadonnees.json").async("string");
    assert.ok(!manifest.includes("secret-hash"));
    const exportLog = queryCalls.find((c) => c.sql.includes("INSERT INTO access_logs"));
    assert.equal(exportLog.params[1], "account.export");
  } finally { server.close(); }
});
