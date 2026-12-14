import assert from "node:assert/strict";
import test, { mock } from "node:test";

process.env.DATABASE_URL ||= "postgres://test:test@localhost:5432/test";
process.env.JWT_SECRET ||= "test-secret-0123456789-0123456789-0123456789";
process.env.FRONTEND_URL ||= "https://example.test";
process.env.NODE_ENV = "test";
// Les tests ne doivent pas dépendre des clés Turnstile éventuellement présentes dans .env.
process.env.TURNSTILE_SECRET_KEY = "";
process.env.TURNSTILE_SITE_KEY = "";

const queryCalls = [];
const fakeQuery = async (sql, params = []) => {
  queryCalls.push({ sql: String(sql), params });
  return fakeQuery.impl({ sql: String(sql), params });
};
fakeQuery.impl = async () => ({ rows: [], rowCount: 0 });

await mock.module("../src/config/db.js", {
  namedExports: {
    pool: { connect: async () => ({ query: fakeQuery, release() {} }) },
    query: fakeQuery,
    touchDatabaseActivity: mock.fn(),
    ensureFeatureSchema: mock.fn(async () => {}),
    ensureSecuritySchema: mock.fn(async () => {}),
    ensureAnalyticsSchema: mock.fn(async () => {}),
    databaseUnavailable: async () => false
  }
});

const { default: app } = await import("../src/app.js");
const jwt = (await import("jsonwebtoken")).default;
const bcrypt = (await import("bcryptjs")).default;
const { config } = await import("../src/config/env.js");

const USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function tokenFor(version = 0) {
  return jwt.sign({ id: USER_ID, role: "user", tokenVersion: version }, config.jwtSecret, { expiresIn: "1h" });
}

function authHeader(version = 0) {
  return { Authorization: `Bearer ${tokenFor(version)}` };
}

function userRow(version = 0, passwordHash = null) {
  return {
    id: USER_ID,
    email: "user@example.test",
    display_name: "User",
    email_verified: true,
    role: "user",
    token_version: version,
    credits: 2,
    paid_credits: 0,
    password_hash: passwordHash
  };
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

async function request(base, path, options = {}) {
  const res = await fetch(`${base}${path}`, { redirect: "manual", ...options });
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  return { res, body, text };
}

function authDb(version = 0, impl = null) {
  resetDb(async ({ sql, params }) => {
    if (sql.includes("FROM users WHERE id = $1")) return { rows: [userRow(version)], rowCount: 1 };
    if (sql.includes("UPDATE users SET token_version = $1")) return { rows: [{ token_version: version + 1 }], rowCount: 1 };
    if (impl) {
      const result = await impl({ sql, params });
      if (result !== undefined) return result;
    }
    if (sql.includes("FROM access_logs")) {
      if (sql.includes("COUNT(*)")) return { rows: [{ total: 1 }], rowCount: 1 };
      return { rows: [{ id: "log-1", action: "auth.login", meta: { sessionHash: "known-hash" }, user_agent: "test-agent", ip_hash: "hashed", created_at: new Date().toISOString() }], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  });
}

test("GET /api/auth/sessions exige une authentification", async () => {
  resetDb();
  const { server, base } = await startServer();
  try {
    const { res } = await request(base, "/api/auth/sessions");
    assert.equal(res.status, 401);
  } finally { server.close(); }
});

test("GET /api/auth/sessions renvoie l'historique sans jeton brut et marque la session courante", async () => {
  authDb();
  const current = tokenFor(0);
  resetDb(async ({ sql }) => {
    if (sql.includes("FROM users WHERE id = $1")) return { rows: [userRow(0)], rowCount: 1 };
    if (sql.includes("FROM access_logs")) {
      if (sql.includes("COUNT(*)")) return { rows: [{ total: 2 }], rowCount: 1 };
      return {
        rows: [
          { id: "log-1", action: "auth.login", meta: { sessionHash: "current-hash" }, user_agent: "agent-A", ip_hash: "hash-A", created_at: "2026-01-02T00:00:00Z" },
          { id: "log-2", action: "auth.login", meta: { sessionHash: "other-hash" }, user_agent: "agent-B", ip_hash: "hash-B", created_at: "2026-01-01T00:00:00Z" }
        ],
        rowCount: 2
      };
    }
    return { rows: [], rowCount: 0 };
  });
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, "/api/auth/sessions", { headers: { Authorization: `Bearer ${current}` } });
    assert.equal(res.status, 200);
    assert.equal(body.total, 2);
    assert.equal(body.sessions.length, 2);
    assert.equal(body.sessions[0].current, false);
    assert.ok(!JSON.stringify(body).includes(current));
  } finally { server.close(); }
});

test("POST /api/auth/logout-others exige une authentification", async () => {
  resetDb();
  const { server, base } = await startServer();
  try {
    const { res } = await request(base, "/api/auth/logout-others", { method: "POST" });
    assert.equal(res.status, 401);
  } finally { server.close(); }
});

test("POST /api/auth/logout-others incrémente token_version, garde la session courante et journalise", async () => {
  authDb(0);
  const { server, base } = await startServer();
  try {
    const { res, body } = await request(base, "/api/auth/logout-others", { method: "POST", headers: authHeader(0) });
    assert.equal(res.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.tokenVersion, 1);
    const bump = queryCalls.find((c) => c.sql.includes("UPDATE users SET token_version = $1"));
    assert.deepEqual(bump.params, [1, USER_ID, 0]);
    const cookie = res.headers.get("set-cookie") || "";
    assert.match(cookie, /token=/);
    const newToken = decodeURIComponent((cookie.match(/token=([^;]+)/) || [])[1] || "");
    assert.equal(jwt.verify(newToken, config.jwtSecret).tokenVersion, 1);
    const logActions = queryCalls.filter((c) => c.sql.includes("INSERT INTO access_logs")).map((c) => c.params[1]);
    assert.ok(logActions.includes("auth.logout_others"));
    assert.ok(logActions.includes("auth.login"));
    assert.ok(!JSON.stringify(queryCalls).includes(newToken));
  } finally { server.close(); }
});

test("un ancien jeton est refusé après déconnexion des autres sessions", async () => {
  authDb(1);
  const { server, base } = await startServer();
  try {
    const { res } = await request(base, "/api/auth/sessions", { headers: authHeader(0) });
    assert.equal(res.status, 401);
  } finally { server.close(); }
});

test("POST /api/auth/logout journalise la déconnexion et efface le cookie", async () => {
  authDb(0);
  const { server, base } = await startServer();
  try {
    const { res } = await request(base, "/api/auth/logout", { method: "POST", headers: authHeader(0) });
    assert.equal(res.status, 200);
    assert.match(res.headers.get("set-cookie") || "", /token=;/);
    const logActions = queryCalls.filter((c) => c.sql.includes("INSERT INTO access_logs")).map((c) => c.params[1]);
    assert.ok(logActions.includes("auth.logout"));
  } finally { server.close(); }
});

test("POST /api/auth/login journalise la connexion réussie avec un hash de session", async () => {
  const passwordHash = bcrypt.hashSync("secret-password", 10);
  resetDb(async ({ sql }) => {
    if (sql.includes("FROM users WHERE email = $1")) return { rows: [userRow(0, passwordHash)], rowCount: 1 };
    if (sql.includes("INSERT INTO access_logs")) return { rows: [], rowCount: 1 };
    return { rows: [], rowCount: 0 };
  });
  const { server, base } = await startServer();
  try {
    const { res } = await request(base, "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "user@example.test", password: "secret-password" })
    });
    assert.equal(res.status, 200);
    const insert = queryCalls.find((c) => c.sql.includes("INSERT INTO access_logs"));
    assert.equal(insert.params[1], "auth.login");
    const meta = JSON.parse(insert.params[6]);
    assert.match(meta.sessionHash, /^[a-f0-9]{32}$/);
    assert.ok(!JSON.stringify(meta).includes("secret-password"));
    const cookie = res.headers.get("set-cookie") || "";
    assert.ok(!JSON.stringify(meta).includes(cookie));
  } finally { server.close(); }
});
