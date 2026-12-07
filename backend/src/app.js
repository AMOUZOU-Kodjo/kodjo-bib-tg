import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import morgan from "morgan";
import { config } from "./config/env.js";
import { query, touchDatabaseActivity } from "./config/db.js";
import { setupRoutes } from "./routes.js";
import { originGuard } from "./middlewares/originGuard.js";
import { liveUpdates } from "./middlewares/liveUpdates.js";
import { errorHandler } from "./middlewares/errorHandler.js";

const app = express();

app.set("trust proxy", 1);

function firstHeaderValue(value) {
  return String(value || "").split(",")[0].trim().toLowerCase();
}

// Force HTTPS behind the TLS-terminating proxy (Render, Cloudflare, etc.).
// Only acts when the proxy explicitly reports a plain-HTTP request, so local
// development and internal health checks without the header keep working.
app.use((req, res, next) => {
  if (config.nodeEnv !== "production") return next();
  if (firstHeaderValue(req.headers["x-forwarded-proto"]) !== "http") return next();
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  if (!host) return next();
  return res.redirect(301, `https://${host}${req.originalUrl}`);
});

let frontendOrigin = null;
try {
  frontendOrigin = new URL(config.frontendUrl).origin;
} catch {
  frontendOrigin = null;
}
function captureRawBody(req, res, buf) {
  req.rawBody = Buffer.from(buf);
}

const frameAncestors = frontendOrigin ? ["'self'", frontendOrigin] : ["'self'"];
const allowedOrigins = new Set(
  [config.frontendUrl, ...(process.env.FRONTEND_ORIGINS || "").split(",")]
    .map((value) => {
      try {
        return new URL(value.trim()).origin;
      } catch {
        return null;
      }
    })
    .filter(Boolean)
);

app.use(helmet({
  frameguard: false,
  hsts: config.nodeEnv === "production"
    ? { maxAge: 31536000, includeSubDomains: true }
    : false,
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      "frame-ancestors": frameAncestors
    }
  }
}));
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(null, false);
  },
  credentials: true
}));
app.use(originGuard);
app.use(express.json({ verify: captureRawBody }));
app.use(express.urlencoded({ extended: true, verify: captureRawBody }));
app.use(cookieParser());
app.use(morgan("dev", { skip: (req) => req.originalUrl.startsWith("/api/share/") || req.originalUrl.startsWith("/share/") }));
app.use(liveUpdates);
app.get("/api/ping", (req, res) => res.json({ status: "ok" }));
app.use((req, res, next) => {
  touchDatabaseActivity();
  next();
});

app.get("/api/health", async (req, res) => {
  try {
    await query("SELECT 1");
    res.json({ status: "ok", db: "ok" });
  } catch (err) {
    res.status(500).json({ error: { code: "DB_ERROR", message: "Base de données indisponible" } });
  }
});

setupRoutes(app);

app.use((req, res) => {
  res.status(404).json({ error: { code: "NOT_FOUND", message: "Route introuvable" } });
});

app.use(errorHandler);

export default app;
