import assert from "node:assert/strict";
import test, { mock } from "node:test";

process.env.SALES_ENABLED = "true";
process.env.DATABASE_URL ||= "postgres://test:test@localhost:5432/test";
process.env.JWT_SECRET ||= "test-secret-0123456789-0123456789-0123456789";
process.env.FRONTEND_URL ||= "https://example.test";
process.env.NODE_ENV = "test";

const query = async (sql, params = []) => query.impl({ sql: String(sql), params });
query.impl = async () => ({ rows: [], rowCount: 0 });

await mock.module("../src/config/db.js", {
  namedExports: {
    pool: {
      connect: async () => ({ query, release() {} })
    },
    query,
    touchDatabaseActivity: mock.fn(),
    ensureFeatureSchema: mock.fn(async () => {}),
    ensureSecuritySchema: mock.fn(async () => {}),
    ensureAnalyticsSchema: mock.fn(async () => {}),
    databaseUnavailable: async () => false
  }
});

const { default: app } = await import("../src/app.js");
const jwt = (await import("jsonwebtoken")).default;
const { config } = await import("../src/config/env.js");

const DOC_ID = "11111111-1111-4111-8111-111111111111";
const OWNER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BUYER_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function authHeader(userId) {
  const token = jwt.sign(
    { id: userId, role: "user", tokenVersion: 0 },
    config.jwtSecret,
    { expiresIn: "1h" }
  );
  return { Authorization: `Bearer ${token}` };
}

function startServer() {
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      resolve({ server, base: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

const paidDoc = {
  id: DOC_ID,
  owner_id: OWNER_ID,
  visibility: "public",
  price: "1500.00",
  cloudinary_public_id: "rawpub",
  cloudinary_resource_type: "image",
  original_filename: "cours.pdf",
  mime_type: "application/pdf"
};

test("GET /api/documents/:id/preview : un document payant non acheté ne donne pas d'URL signée du fichier", async () => {
  query.impl = async ({ sql }) => {
    if (sql.includes("FROM users WHERE id = $1")) {
      return {
        rows: [{ id: BUYER_ID, email: "buyer@example.test", display_name: "Buyer", email_verified: true, role: "user", token_version: 0 }],
        rowCount: 1
      };
    }
    if (sql.includes("FROM documents WHERE id = $1")) return { rows: [paidDoc], rowCount: 1 };
    if (sql.includes("FROM document_purchases")) return { rows: [], rowCount: 0 };
    return { rows: [], rowCount: 0 };
  };

  const { server, base } = await startServer();
  try {
    const res = await fetch(`${base}/api/documents/${DOC_ID}/preview`, {
      headers: authHeader(BUYER_ID)
    });
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.limited, true);
    assert.equal(body.maxPages, 2);
    assert.match(body.url, /\/documents\/.*\/view-file$/);
    assert.doesNotMatch(body.url, /cloudinary|r2|signature/i);
  } finally {
    server.close();
  }
});

test("GET /api/documents/:id/view-file : un format non PDF payant est refusé sans achat", async () => {
  query.impl = async ({ sql }) => {
    if (sql.includes("FROM users WHERE id = $1")) {
      return {
        rows: [{ id: BUYER_ID, email: "buyer@example.test", display_name: "Buyer", email_verified: true, role: "user", token_version: 0 }],
        rowCount: 1
      };
    }
    if (sql.includes("FROM documents WHERE id = $1")) {
      return { rows: [{ ...paidDoc, mime_type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", original_filename: "cours.docx" }], rowCount: 1 };
    }
    if (sql.includes("FROM document_purchases")) return { rows: [], rowCount: 0 };
    return { rows: [], rowCount: 0 };
  };

  const { server, base } = await startServer();
  try {
    const res = await fetch(`${base}/api/documents/${DOC_ID}/view-file`, {
      headers: authHeader(BUYER_ID)
    });
    const body = await res.json();
    assert.equal(res.status, 403);
    assert.equal(body.error.code, "PREVIEW_LIMITED");
  } finally {
    server.close();
  }
});
