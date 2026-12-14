import express from "express";
import crypto from "crypto";
import { ensureFeatureSchema, pool, query } from "../config/db.js";
import { authRequired, optionalAuth, requireVerified } from "../middlewares/auth.js";
import { uploadSingle } from "../middlewares/upload.js";
import { uploadLimiter, contactLimiter } from "../middlewares/rateLimit.js";
import { honeypot, verifyTurnstile } from "../middlewares/spam.js";
import { uploadRaw, uploadPreview, deleteRaw, deletePreview, getSignedDownloadUrl, getSignedViewUrl, getDocumentThumbnailUrl } from "../services/cloudinary.service.js";
import { addCreditsOnUpload } from "../services/credits.service.js";
import { sendEmail } from "../services/email.service.js";
import { buildContactEmail } from "../services/emailTemplates.js";
import { createPdfFirstPagePreview, createPdfPageRangePreview, optimizeDocumentBuffer } from "../services/optimize.service.js";
import { enqueuePdfCompression } from "../services/pdfCompressionQueue.service.js";
import { isR2Configured } from "../services/r2.service.js";
import { notifyDocumentUpload } from "../services/notifications.service.js";
import { notifyFollowersNewDocument } from "../services/notificationCenter.service.js";
import { sendFirstPublicationThanks } from "../services/welcome.service.js";
import { fetchDocumentBuffer, getDocumentPreviewContent, inlineContentDisposition, streamDocumentFile } from "../services/documentStream.service.js";
import { createDocumentShareToken, getDocumentShareUrl, normalizeShareExpiresIn } from "../services/share.service.js";
import { logAccess } from "../services/accessLog.service.js";
import { config } from "../config/env.js";
import { getSettings } from "../services/settings.service.js";
import { createCheckoutSession, createSoftPayPayment, softPayNetworkForOperator, verifyPayment, getCheckoutSessionStatus, getPayinRates } from "../services/saspay.service.js";
import { createDocumentOrder, attachDocumentCheckout, attachDocumentSoftPay, getDocumentOrder, getDocumentPurchase, settleDocumentPayment } from "../services/documentSales.service.js";
import { suggestCategory } from "../services/categoryClassifier.js";
import { getPersonalizedRecommendations, getRecommendedDocuments } from "../services/recommendations.service.js";
import { collectFieldErrors, hasFieldErrors, validationError } from "../utils/validation.js";
import {
  ensureCategoriesSchema,
  getCategoryById,
  getCategoryDescendantIds,
  getCategoryTree,
  resolveCategoryReference
} from "../services/categories.service.js";

const router = express.Router();

function asString(value) {
  return typeof value === "string" ? value : "";
}
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CLOUDINARY_PREVIEW_MAX_BYTES = 10 * 1024 * 1024;

router.param("id", (req, res, next, id) => {
  if (!UUID_RE.test(id)) {
    return res.status(400).json({ error: { code: "INVALID_ID", message: "Identifiant invalide" } });
  }
  next();
});

function parseTags(value) {
  if (value === undefined) return null;
  let list = value;
  if (typeof list === "string") {
    const trimmed = list.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        list = JSON.parse(trimmed);
      } catch {
        list = trimmed.split(",");
      }
    } else {
      list = trimmed.split(",");
    }
  }
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const tags = [];
  for (const item of list) {
    const tag = String(item ?? "").trim().toLowerCase().replace(/^#+/, "");
    if (!tag || tag.length > 30 || seen.has(tag)) continue;
    seen.add(tag);
    tags.push(tag);
    if (tags.length >= 5) break;
  }
  return tags;
}

function getViewerKey(req) {
  const ip = req.headers["x-forwarded-for"]?.split(",")[0] || req.socket.remoteAddress || "unknown";
  return crypto.createHash("sha256").update(ip.trim()).digest("hex");
}

function hashDocument(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function canRevealDuplicate(row, userId) {
  return Boolean(row && (String(row.owner_id) === String(userId) || row.visibility === "public"));
}

function buildDuplicateError(row, userId) {
  const canReveal = canRevealDuplicate(row, userId);
  return {
    error: {
      code: "DUPLICATE_DOCUMENT",
      message: canReveal
        ? `Ce document est déjà publié sur la plateforme : ${row.title}`
        : "Ce document est déjà publié sur la plateforme.",
      document: canReveal ? { id: row.id, title: row.title } : null
    }
  };
}

function canGeneratePreview(mimeType = "", filename = "") {
  const extension = String(filename).toLowerCase().split(".").pop();
  if (mimeType === "application/pdf" || extension === "pdf") return true;
  return mimeType.startsWith("image/") && mimeType !== "image/svg+xml";
}

function canAccessDocument(doc, user) {
  if (doc.visibility === "public") return true;
  if (!user) return false;
  if (user.role === "admin") return true;
  return String(user.id) === String(doc.owner_id);
}

function isDocumentOwner(doc, user) {
  return Boolean(user && String(user.id) === String(doc.owner_id));
}

function serializeDocumentRow(row, req) {
  let thumbnail = null;
  try {
    thumbnail = getDocumentThumbnailUrl(row.cloudinary_public_id, row.mime_type, row.preview_public_id);
  } catch {
    thumbnail = null;
  }
  const doc = { ...row };
  delete doc.liked_by_me;
  delete doc.already_downloaded;
  delete doc.cloudinary_public_id;
  delete doc.preview_public_id;
  return {
    ...doc,
    likedByMe: !!row.liked_by_me,
    alreadyDownloaded: !!row.already_downloaded,
    isOwner: Boolean(req.user && String(req.user.id) === String(row.owner_id)),
    thumbnail
  };
}

async function hasFullPreviewAccess(doc, user) {
  if (!user) return false;
  if (user.role === "admin") return true;
  if (String(user.id) === String(doc.owner_id)) return true;
  if (!config.salesEnabled || !(Number(doc.price) > 0)) return true;
  await ensureFeatureSchema();
  const purchase = await query(
    "SELECT 1 FROM document_purchases WHERE buyer_id = $1 AND document_id = $2 LIMIT 1",
    [user.id, doc.id]
  );
  return purchase.rows.length > 0;
}

router.get("/recommendations", optionalAuth, async (req, res, next) => {
  try {
    if (!(await getSettings()).publicBrowsing && !req.user) {
      return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Authentification requise" } });
    }
    await ensureFeatureSchema();
    const rows = await getPersonalizedRecommendations({
      userId: req.user?.id || null,
      limit: req.query.limit
    });
    res.json({
      documents: rows.map((row) => serializeDocumentRow(row, req)),
      personalized: Boolean(req.user)
    });
  } catch (err) {
    next(err);
  }
});

router.get("/meta/stats", optionalAuth, async (req, res, next) => {
  try {
    if (!(await getSettings()).publicBrowsing && !req.user) {
      return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Authentification requise" } });
    }
    await ensureFeatureSchema();
    await ensureCategoriesSchema();
    const [statsRes, categoriesRes, membersRes] = await Promise.all([
      query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE visibility = 'public')::int AS public_count,
                COUNT(*) FILTER (WHERE visibility = 'private')::int AS private_count
         FROM documents WHERE deleted_at IS NULL`
      ),
      query("SELECT COUNT(*)::int AS total FROM categories WHERE is_active = TRUE"),
      query("SELECT COUNT(*)::int AS total FROM users WHERE email_verified = TRUE")
    ]);
    const stats = statsRes.rows[0] || {};
    res.json({
      total: stats.total ?? 0,
      public: stats.public_count ?? 0,
      private: stats.private_count ?? 0,
      categories: categoriesRes.rows[0]?.total ?? 0,
      members: membersRes.rows[0]?.total ?? 0
    });
  } catch (err) {
    next(err);
  }
});

router.get("/meta/categories", optionalAuth, async (req, res, next) => {
  try {
    if (!(await getSettings()).publicBrowsing && !req.user) {
      return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Authentification requise" } });
    }
    await ensureFeatureSchema();
    await ensureCategoriesSchema();
    const [categories, tagsRes, totalRes] = await Promise.all([
      getCategoryTree({ includeInactive: false, publicOnly: true }),
      query(
        `SELECT t.tag, COUNT(*)::int AS count
         FROM documents d
         CROSS JOIN LATERAL unnest(d.tags) AS t(tag)
         WHERE d.visibility = 'public' AND d.deleted_at IS NULL
         GROUP BY t.tag
         ORDER BY count DESC, t.tag ASC
         LIMIT 50`
      ),
      query("SELECT COUNT(*)::int as total FROM documents WHERE visibility = 'public' AND deleted_at IS NULL")
    ]);
    res.json({ categories, tags: tagsRes.rows, total: totalRes.rows[0].total });
  } catch (err) {
    next(err);
  }
});

router.post("/suggest-category", authRequired, requireVerified, async (req, res, next) => {
  try {
    const rawFilename = req.body?.filename ?? req.body?.originalFilename;
    const filename = typeof rawFilename === "string" ? rawFilename.slice(0, 300) : "";
    if (!filename.trim()) {
      return res.json({ suggestedCategory: null });
    }
    const suggestedCategory = suggestCategory(filename);
    res.json({ suggestedCategory });
  } catch (err) {
    next(err);
  }
});

router.get("/", optionalAuth, async (req, res, next) => {
  try {
    if (!(await getSettings()).publicBrowsing && !req.user) {
      return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Authentification requise" } });
    }
    await ensureFeatureSchema();
    await ensureCategoriesSchema();
    const { q, category, tag, sort = "recent", page = 1, limit = 12, forSale } = req.query;
    const pageNum = Math.min(Math.max(1, Number(page) || 1), 10000);
    const limitNum = Math.min(Math.max(1, Number(limit) || 12), 50);
    const offset = (pageNum - 1) * limitNum;
    let where = ["d.visibility = 'public'", "d.deleted_at IS NULL"];
    if (forSale === "true" || forSale === "1") {
      where.push("d.price IS NOT NULL AND d.price > 0");
    }
    let params = [];
    let idx = 1;
    let rankParamIndex = null;
    let categoryIds = null;
    let categoryName = null;
    if (category) {
      const reference = String(category).trim();
      const resolved = await resolveCategoryReference(reference);
      if (resolved) categoryIds = await getCategoryDescendantIds(resolved.id);
      else categoryName = reference;
    }
    if (q) {
      const term = String(q).slice(0, 200);
      rankParamIndex = idx;
      where.push(`(
        d.search_vector @@ websearch_to_tsquery('french', $${idx})
        OR d.title ILIKE $${idx + 1}
        OR d.description ILIKE $${idx + 1}
        OR u.display_name ILIKE $${idx + 1}
        OR EXISTS (SELECT 1 FROM unnest(d.tags) AS t(tag) WHERE t.tag ILIKE $${idx + 1})
      )`);
      params.push(term, `%${term}%`);
      idx += 2;
    }
    if (categoryIds) {
      where.push(`d.category_id = ANY($${idx++}::uuid[])`);
      params.push(categoryIds);
    } else if (categoryName) {
      where.push(`d.category = $${idx++}`);
      params.push(categoryName);
    }
    if (tag) {
      where.push(`d.tags @> ARRAY[$${idx++}]::text[]`);
      params.push(String(tag).trim().toLowerCase().slice(0, 30));
    }
    const whereSql = where.length ? "WHERE " + where.join(" AND ") : "";
    // Les documents mis en avant (offre payante) remontent en premier, sans
    // écraser le tri choisi par l'utilisateur.
    const featuredOrder = "(d.featured_until IS NOT NULL AND d.featured_until > now()) DESC";
    let order = `${featuredOrder}, d.created_at DESC`;
    if (rankParamIndex) order = `${featuredOrder}, ts_rank(d.search_vector, websearch_to_tsquery('french', $${rankParamIndex})) DESC, d.created_at DESC`;
    if (sort === "likes") order = `${featuredOrder}, d.like_count DESC, d.created_at DESC`;
    if (sort === "views") order = `${featuredOrder}, d.view_count DESC, d.created_at DESC`;
    if (sort === "downloads") order = `${featuredOrder}, d.download_count DESC, d.created_at DESC`;

    const countSql = `SELECT COUNT(*)::int as total FROM documents d JOIN users u ON u.id = d.owner_id ${whereSql}`;
    let listIndex = idx;
    const likedSelect = req.user
      ? `, EXISTS (SELECT 1 FROM likes l WHERE l.user_id = $${listIndex++} AND l.document_id = d.id) AS liked_by_me`
      : "";
    const listParams = [...params];
    if (req.user) listParams.push(req.user.id);
    const limitIndex = listIndex++;
    const offsetIndex = listIndex;
    listParams.push(limitNum, offset);

    const sql = `SELECT d.id, d.title, d.description, d.category_id, COALESCE(c.name, d.category) AS category, c.slug AS category_slug, p.name AS parent_category, d.tags, d.visibility, d.original_filename, d.mime_type, d.price, d.seller_whatsapp, d.cloudinary_public_id, d.preview_public_id, d.size_bytes, d.view_count, d.download_count, d.like_count, d.comment_count, d.created_at, d.featured_until, u.display_name as author_name, u.id as owner_id,
      EXISTS (SELECT 1 FROM seller_profiles sp WHERE sp.user_id = u.id AND sp.verified_badge) AS author_verified${likedSelect}
      FROM documents d JOIN users u ON u.id = d.owner_id LEFT JOIN categories c ON c.id = d.category_id LEFT JOIN categories p ON p.id = c.parent_id
      ${whereSql}
      ORDER BY ${order}
      LIMIT $${limitIndex} OFFSET $${offsetIndex}`;

    const [countRes, resDocs] = await Promise.all([
      query(countSql, params),
      query(sql, listParams)
    ]);
    const total = countRes.rows[0].total;
    const rows = resDocs.rows.map((r) => {
      let thumbnail = null;
      try {
        thumbnail = getDocumentThumbnailUrl(r.cloudinary_public_id, r.mime_type, r.preview_public_id);
      } catch (e) {
        thumbnail = null;
      }
      const { liked_by_me, ...doc } = r;
      return {
        ...doc,
        likedByMe: !!liked_by_me,
        isOwner: req.user?.id === r.owner_id,
        thumbnail,
        cloudinary_public_id: undefined,
        preview_public_id: undefined
      };
    });
    res.json({ documents: rows, total, page: pageNum, limit: limitNum });
  } catch (err) {
    next(err);
  }
});

router.get("/check-duplicate", authRequired, requireVerified, async (req, res, next) => {
  try {
    const contentHash = asString(req.query.hash).trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(contentHash)) {
      return res.status(400).json({ error: { code: "INVALID_HASH", message: "Hash invalide" } });
    }
    const { rows } = await query(
      "SELECT id, title, owner_id, visibility FROM documents WHERE content_hash = $1 AND deleted_at IS NULL ORDER BY created_at ASC LIMIT 20",
      [contentHash]
    );
    if (rows.length === 0) {
      return res.json({ duplicate: false, document: null });
    }
    const own = rows.find((row) => String(row.owner_id) === String(req.user.id));
    const publicRow = rows.find((row) => row.visibility === "public");
    const duplicate = own || publicRow || rows[0];
    const canReveal = canRevealDuplicate(duplicate, req.user.id);
    res.json({
      duplicate: true,
      document: canReveal ? { id: duplicate.id, title: duplicate.title } : null
    });
  } catch (err) {
    next(err);
  }
});

router.get("/:id", optionalAuth, async (req, res, next) => {
  try {
    if (!(await getSettings()).publicBrowsing && !req.user) {
      return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Authentification requise" } });
    }
    await ensureFeatureSchema();
    await ensureCategoriesSchema();
    const [docRes, likedRes, favoriteRes] = await Promise.all([
      query(
        `SELECT d.*, COALESCE(c.name, d.category) AS resolved_category, c.slug AS category_slug, p.name AS parent_category,
                u.display_name as author_name, u.id as owner_id,
                EXISTS (SELECT 1 FROM seller_profiles sp WHERE sp.user_id = u.id AND sp.verified_badge) AS author_verified
         FROM documents d
         JOIN users u ON u.id = d.owner_id
         LEFT JOIN categories c ON c.id = d.category_id
         LEFT JOIN categories p ON p.id = c.parent_id
         WHERE d.id = $1 AND d.deleted_at IS NULL`,
        [req.params.id]
      ),
      req.user
        ? query("SELECT 1 FROM likes WHERE user_id = $1 AND document_id = $2", [req.user.id, req.params.id])
        : Promise.resolve({ rows: [] }),
      req.user
        ? query("SELECT 1 FROM favorites WHERE user_id = $1 AND document_id = $2", [req.user.id, req.params.id])
        : Promise.resolve({ rows: [] })
    ]);
    if (docRes.rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    const d = docRes.rows[0];
    if (!canAccessDocument(d, req.user)) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    }
    const likedByMe = likedRes.rows.length > 0;
    const favoritedByMe = favoriteRes.rows.length > 0;
    const isOwner = isDocumentOwner(d, req.user);
    let thumbnail = null;
    try {
      thumbnail = getDocumentThumbnailUrl(d.cloudinary_public_id, d.mime_type, d.preview_public_id);
    } catch (e) {
      thumbnail = null;
    }
    const { cloudinary_public_id, preview_public_id, share_version, share_enabled, resolved_category, ...docClean } = d;
    res.json({
      document: {
        ...docClean,
        category: resolved_category || d.category,
        likedByMe,
        favoritedByMe,
        isOwner,
        thumbnail,
        shareEnabled: share_enabled
      }
    });
  } catch (err) {
    next(err);
  }
});

router.get("/:id/recommendations", optionalAuth, async (req, res, next) => {
  try {
    if (!(await getSettings()).publicBrowsing && !req.user) {
      return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Authentification requise" } });
    }
    await ensureFeatureSchema();
    const sourceRes = await query(
      "SELECT id, owner_id, visibility FROM documents WHERE id = $1 AND deleted_at IS NULL",
      [req.params.id]
    );
    if (sourceRes.rows.length === 0 || !canAccessDocument(sourceRes.rows[0], req.user)) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    }
    const rows = await getRecommendedDocuments({
      documentId: req.params.id,
      userId: req.user?.id || null,
      limit: req.query.limit
    });
    res.json({ documents: rows.map((row) => serializeDocumentRow(row, req)) });
  } catch (err) {
    next(err);
  }
});

router.post("/", authRequired, requireVerified, uploadLimiter, uploadSingle("file"), honeypot, verifyTurnstile, async (req, res, next) => {
  const settings = await getSettings();
  const minDocumentPrice = Number.isFinite(Number(settings.minDocumentPrice))
    ? Math.max(0, Number(settings.minDocumentPrice))
    : config.minDocumentPriceXof;
  const { visibility = "public" } = req.body;
  const priceRaw = asString(req.body.price).trim();
  const price = priceRaw ? Number(priceRaw) : null;
  const sellerWhatsapp = asString(req.body.sellerWhatsapp).trim() || null;
  const title = asString(req.body.title).trim();
  const description = asString(req.body.description).trim();
  let category = asString(req.body.category).trim();
  let categoryId = asString(req.body.categoryId).trim() || null;
  const tags = parseTags(req.body.tags) || [];
  const fieldErrors = collectFieldErrors([
    ["file", !req.file, "Sélectionnez un fichier à déposer"],
    ["title", !title, "Le titre est requis"],
    ["title", Boolean(title) && title.length > 200, "Le titre ne doit pas dépasser 200 caractères"],
    ["description", description.length > 5000, "La description ne doit pas dépasser 5000 caractères"],
    ["category", category.length > 80, "La catégorie ne doit pas dépasser 80 caractères"],
    ["category", Boolean(categoryId) && !UUID_RE.test(categoryId), "Catégorie invalide"],
    ["price", Boolean(priceRaw) && (!Number.isFinite(price) || price < 0), "Le prix doit être un nombre positif"],
    ["price", Number.isFinite(price) && price > 0 && price < minDocumentPrice, `Le prix minimum pour vendre un document est de ${minDocumentPrice} FCFA`],
    ["visibility", !["public", "private"].includes(visibility), "Choisissez une visibilité valide"]
  ]);
  if (hasFieldErrors(fieldErrors)) return validationError(res, fieldErrors);
  await ensureCategoriesSchema();
  if (categoryId) {
    const selectedCategory = await getCategoryById(categoryId);
    if (!selectedCategory) {
      return validationError(res, { category: "Catégorie introuvable" }, { code: "INVALID_CATEGORY" });
    }
    category = selectedCategory.name;
  } else if (category) {
    const selectedCategory = await resolveCategoryReference(category);
    if (selectedCategory) {
      categoryId = selectedCategory.id;
      category = selectedCategory.name;
    }
  }

  const contentHash = hashDocument(req.file.buffer);
  const duplicateRes = await query(
    "SELECT id, title, owner_id, visibility FROM documents WHERE content_hash = $1 AND deleted_at IS NULL LIMIT 1",
    [contentHash]
  );
  const duplicate = duplicateRes.rows[0];
  if (duplicate) {
    return res.status(409).json(buildDuplicateError(duplicate, req.user.id));
  }

  // Un document privé est un dépôt payant : il coûte 1 crédit acheté.
  // Les crédits gagnés en déposant des documents ne peuvent pas le payer.
  if (visibility === "private") {
    const userRes = await query("SELECT paid_credits FROM users WHERE id = $1", [req.user.id]);
    if (Number(userRes.rows[0]?.paid_credits || 0) < 1) {
      return res.status(402).json({
        error: {
          code: "INSUFFICIENT_CREDITS",
          message: "Le dépôt d'un document privé coûte 1 crédit payant. Vos crédits gagnés par les dépôts ne sont pas utilisés."
        }
      });
    }
  }

  const isPdfUpload = req.file.mimetype === "application/pdf" || req.file.originalname.toLowerCase().endsWith(".pdf");
  let client;
  let uploaded;
  let preview;
  let committed = false;
  try {
    const deferPdfCompression = isPdfUpload && req.file.buffer.length > CLOUDINARY_PREVIEW_MAX_BYTES && isR2Configured();
    const optimizedFile = deferPdfCompression
      ? { buffer: req.file.buffer, optimized: false, originalSize: req.file.buffer.length, finalSize: req.file.buffer.length, mode: "none", targetReached: false }
      : await optimizeDocumentBuffer(req.file.buffer, req.file.originalname, req.file.mimetype);
    uploaded = await uploadRaw(optimizedFile.buffer, req.file.originalname, req.file.mimetype);
    if (canGeneratePreview(req.file.mimetype, req.file.originalname)) {
      try {
        if (isPdfUpload && optimizedFile.buffer.length > CLOUDINARY_PREVIEW_MAX_BYTES) {
          const firstPage = await createPdfFirstPagePreview(optimizedFile.buffer);
          if (firstPage) preview = await uploadPreview(firstPage);
        } else if (optimizedFile.buffer.length <= CLOUDINARY_PREVIEW_MAX_BYTES) {
          preview = await uploadPreview(optimizedFile.buffer);
        }
      } catch (err) {
        console.error("Impossible de générer la miniature Cloudinary:", err.message);
      }
    }
    client = await pool.connect();
    await client.query("BEGIN");
    if (visibility === "private") {
      // Verrouille le solde pour éviter deux dépôts privés simultanés
      // financés par le même crédit payant.
      const lockRes = await client.query("SELECT paid_credits FROM users WHERE id = $1 FOR UPDATE", [req.user.id]);
      if (Number(lockRes.rows[0]?.paid_credits || 0) < 1) {
        const err = new Error("Le dépôt d'un document privé coûte 1 crédit payant. Vos crédits gagnés par les dépôts ne sont pas utilisés.");
        err.status = 402;
        err.code = "INSUFFICIENT_CREDITS";
        throw err;
      }
    }
    const docRes = await client.query(
      `INSERT INTO documents (owner_id, title, description, category, category_id, original_filename, content_hash, mime_type, size_bytes, cloudinary_public_id, cloudinary_resource_type, preview_public_id, tags, visibility, price, seller_whatsapp)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING *`,
      [req.user.id, title, description || null, category || null, categoryId, req.file.originalname, contentHash, req.file.mimetype, optimizedFile.finalSize, uploaded.public_id, "raw", preview?.public_id || null, tags, visibility, price, sellerWhatsapp]
    );
    const doc = docRes.rows[0];
    if (visibility === "private") {
      // Le dépôt privé est payant : 1 crédit acheté, jamais un crédit gagné.
      // Il ne rapporte pas non plus les crédits de dépôt, réservés aux publications.
      await client.query("UPDATE users SET paid_credits = paid_credits - 1 WHERE id = $1", [req.user.id]);
      await client.query(
        "INSERT INTO credit_transactions (user_id, delta, reason, document_id) VALUES ($1, $2, 'private_upload', $3)",
        [req.user.id, -1, doc.id]
      );
    } else {
      await addCreditsOnUpload(client, req.user.id, doc.id);
    }
    const balanceRes = await client.query("SELECT credits, paid_credits FROM users WHERE id = $1", [req.user.id]);
    const remainingEarned = balanceRes.rows[0]?.credits || 0;
    const remainingPaid = balanceRes.rows[0]?.paid_credits || 0;
    const credits = remainingEarned + remainingPaid;
    await client.query("COMMIT");
    committed = true;
    notifyDocumentUpload({ documentId: doc.id }).catch((err) => {
      console.error("Échec de l'envoi des notifications d'upload:", err.message);
    });
    notifyFollowersNewDocument({ documentId: doc.id }).catch((err) => {
      console.error("Échec des notifications aux abonnés:", err.message);
    });
    sendFirstPublicationThanks({ userId: req.user.id, documentId: doc.id }).catch((err) => {
      console.error("Échec du message de remerciement:", err.message);
    });
    const backgroundCompression = deferPdfCompression
      ? enqueuePdfCompression({
        documentId: doc.id,
        key: uploaded.public_id,
        buffer: optimizedFile.buffer,
        mimeType: req.file.mimetype,
        originalSize: optimizedFile.finalSize
      })
      : false;
    res.json({
      ok: true,
      document: doc,
      credits,
      paidCredits: remainingPaid,
      earnedCredits: remainingEarned,
      compression: {
        optimized: optimizedFile.optimized,
        originalSize: optimizedFile.originalSize,
        finalSize: optimizedFile.finalSize,
        mode: optimizedFile.mode,
        targetReached: optimizedFile.targetReached,
        background: backgroundCompression
      }
    });
  } catch (err) {
    if (client && !committed) {
      await client.query("ROLLBACK").catch(() => {});
    }
    if (uploaded && !committed) {
      await deleteRaw(uploaded.public_id);
    }
    if (preview && !committed) {
      await deletePreview(preview.public_id);
    }
    if (err?.code === "23505" && err?.constraint === "idx_documents_content_hash_unique") {
      const conflictRes = await query(
        "SELECT id, title, owner_id, visibility FROM documents WHERE content_hash = $1 AND deleted_at IS NULL LIMIT 1",
        [contentHash]
      );
      const conflict = conflictRes.rows[0] || { id: "", title: "", owner_id: "", visibility: "private" };
      return res.status(409).json(buildDuplicateError(conflict, req.user.id));
    }
    next(err);
  } finally {
    if (client) client.release();
  }
});

router.patch("/:id", authRequired, requireVerified, async (req, res, next) => {
  try {
    const docRes = await query("SELECT owner_id FROM documents WHERE id = $1 AND deleted_at IS NULL", [req.params.id]);
    if (docRes.rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    if (docRes.rows[0].owner_id !== req.user.id) return res.status(403).json({ error: { code: "FORBIDDEN", message: "Interdit" } });
    await ensureCategoriesSchema();
    const { visibility } = req.body;
    const title = req.body.title === undefined ? null : asString(req.body.title).trim();
    const description = req.body.description === undefined ? null : asString(req.body.description).trim();
    let category = req.body.category === undefined ? null : asString(req.body.category).trim() || null;
    let categoryId = req.body.categoryId === undefined ? null : asString(req.body.categoryId).trim() || null;
    const fieldErrors = collectFieldErrors([
      ["title", title !== null && (!title || title.length > 200), "Le titre doit contenir entre 1 et 200 caractères"],
      ["description", description !== null && description.length > 5000, "La description ne doit pas dépasser 5000 caractères"],
      ["category", category !== null && category.length > 80, "La catégorie ne doit pas dépasser 80 caractères"],
      ["category", Boolean(categoryId) && !UUID_RE.test(categoryId), "Catégorie invalide"],
      ["visibility", visibility !== undefined && visibility !== null && !["public", "private"].includes(visibility), "Choisissez une visibilité valide"]
    ]);
    if (hasFieldErrors(fieldErrors)) return validationError(res, fieldErrors);
    if (categoryId) {
      const selectedCategory = await getCategoryById(categoryId);
      if (!selectedCategory) {
        return validationError(res, { category: "Catégorie introuvable" }, { code: "INVALID_CATEGORY" });
      }
      category = selectedCategory.name;
    } else if (category) {
      const selectedCategory = await resolveCategoryReference(category);
      if (selectedCategory) {
        categoryId = selectedCategory.id;
        category = selectedCategory.name;
      }
    }
    const tags = parseTags(req.body.tags);
    const nextVisibility = visibility ?? null;
    const up = await query(
      `UPDATE documents
       SET title = COALESCE($1,title),
           description = COALESCE($2,description),
           category = COALESCE($3,category),
           category_id = COALESCE($4,category_id),
           tags = COALESCE($5,tags),
           visibility = COALESCE($6,visibility),
           share_enabled = CASE WHEN $6 IS NOT NULL AND $6 <> visibility THEN false ELSE share_enabled END,
           share_version = CASE WHEN $6 IS NOT NULL AND $6 <> visibility THEN share_version + 1 ELSE share_version END
       WHERE id = $7
       RETURNING id, title, description, category, category_id, tags, visibility, share_enabled, original_filename, mime_type, size_bytes, created_at`,
      [title, description, category, categoryId, tags, nextVisibility, req.params.id]
    );
    res.json({ document: up.rows[0] });
  } catch (err) {
    next(err);
  }
});

// Mise en avant payante : le vendeur dépense des crédits pour placer son
// document en tête du catalogue pendant une durée configurable.
router.post("/:id/feature", authRequired, requireVerified, async (req, res, next) => {
  await ensureFeatureSchema();
  const settings = await getSettings();
  const cost = Math.max(0, Number(settings.featuredCostCredits) || 0);
  const days = Math.min(Math.max(1, Number(settings.featuredDurationDays) || 30), 365);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const docRes = await client.query(
      "SELECT id, owner_id, title, visibility FROM documents WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
      [req.params.id]
    );
    if (docRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    }
    const doc = docRes.rows[0];
    if (String(doc.owner_id) !== String(req.user.id)) {
      await client.query("ROLLBACK");
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Vous ne pouvez mettre en avant que vos documents" } });
    }
    if (cost > 0) {
      const userRes = await client.query(
        "SELECT credits, paid_credits FROM users WHERE id = $1 FOR UPDATE",
        [req.user.id]
      );
      const credits = Number(userRes.rows[0]?.credits || 0);
      const paidCredits = Number(userRes.rows[0]?.paid_credits || 0);
      if (credits + paidCredits < cost) {
        await client.query("ROLLBACK");
        return validationError(
          res,
          { credits: `Crédits insuffisants : ${cost} crédits requis pour la mise en avant` },
          { code: "INSUFFICIENT_CREDITS" }
        );
      }
      const fromPaid = Math.min(paidCredits, cost);
      const fromFree = cost - fromPaid;
      await client.query(
        "UPDATE users SET paid_credits = paid_credits - $1, credits = credits - $2 WHERE id = $3",
        [fromPaid, fromFree, req.user.id]
      );
      await client.query(
        "INSERT INTO credit_transactions (user_id, delta, reason, document_id) VALUES ($1, $2, 'feature', $3)",
        [req.user.id, -cost, doc.id]
      );
    }
    const result = await client.query(
      `UPDATE documents
       SET featured_until = now() + ($2::int * interval '1 day'),
           featured_at = COALESCE(featured_at, now())
       WHERE id = $1
       RETURNING id, title, featured_until, featured_at`,
      [doc.id, days]
    );
    await client.query("COMMIT");
    res.json({ document: result.rows[0], costCredits: cost, durationDays: days });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

router.get("/:id/share", authRequired, requireVerified, async (req, res, next) => {
  try {
    const docRes = await query(
      "SELECT id, owner_id, visibility, share_enabled, share_version, price FROM documents WHERE id = $1 AND deleted_at IS NULL",
      [req.params.id]
    );
    if (docRes.rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    const doc = docRes.rows[0];
    if (doc.visibility === "private" && doc.owner_id !== req.user.id) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Interdit" } });
    }
    if (config.salesEnabled && Number(doc.price) > 0 && doc.owner_id !== req.user.id) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Seul le propriétaire peut partager le lien de téléchargement" } });
    }
    if (doc.visibility === "private" && !doc.share_enabled) {
      return res.json({ enabled: false, visibility: doc.visibility });
    }
    const requestedExpiry = req.query.expiresIn;
    const expiresIn = requestedExpiry == null ? "30d" : normalizeShareExpiresIn(String(requestedExpiry));
    if (!expiresIn) {
      return res.status(400).json({ error: { code: "INVALID_EXPIRY", message: "Durée de partage invalide (valeurs possibles : 24h, 7d, 30d)." } });
    }
    if (!doc.share_enabled) {
      await query(
        `UPDATE documents SET share_enabled = true, share_version = share_version + 1 WHERE id = $1 RETURNING share_version`,
        [doc.id]
      );
      const up2 = await query("SELECT share_version FROM documents WHERE id = $1 AND deleted_at IS NULL", [doc.id]);
      const token = createDocumentShareToken(doc.id, up2.rows[0].share_version, { allowDownload: !(config.salesEnabled && Number(doc.price) > 0), expiresIn });
      await logAccess({ req, userId: req.user.id, action: "document.share.create", documentId: doc.id, meta: { outcome: "granted", rotate: true, expiresIn, visibility: doc.visibility } });
      return res.json({ enabled: true, url: getDocumentShareUrl(token, req), expiresIn });
    }
    const token = createDocumentShareToken(doc.id, doc.share_version, { allowDownload: !(config.salesEnabled && Number(doc.price) > 0), expiresIn });
    res.json({ enabled: true, url: getDocumentShareUrl(token, req), expiresIn });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/share", authRequired, requireVerified, async (req, res, next) => {
  try {
    const docRes = await query(
      "SELECT id, owner_id, visibility, share_version, price FROM documents WHERE id = $1 AND deleted_at IS NULL",
      [req.params.id]
    );
    if (docRes.rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    const doc = docRes.rows[0];
    if (doc.visibility === "private" && doc.owner_id !== req.user.id) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Interdit" } });
    }
    if (config.salesEnabled && Number(doc.price) > 0 && doc.owner_id !== req.user.id) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Seul le propriétaire peut partager le lien de téléchargement" } });
    }
    const requestedExpiry = req.body?.expiresIn;
    const expiresIn = requestedExpiry == null ? "30d" : normalizeShareExpiresIn(requestedExpiry);
    if (!expiresIn) {
      return res.status(400).json({ error: { code: "INVALID_EXPIRY", message: "Durée de partage invalide (valeurs possibles : 24h, 7d, 30d)." } });
    }
    const rotate = req.body?.rotate === true;
    const up = await query(
      `UPDATE documents
       SET share_enabled = true,
           share_version = CASE WHEN $1 THEN share_version + 1 ELSE share_version END
       WHERE id = $2
       RETURNING share_version`,
      [rotate, doc.id]
    );
    const token = createDocumentShareToken(doc.id, up.rows[0].share_version, { allowDownload: !(config.salesEnabled && Number(doc.price) > 0), expiresIn });
    await logAccess({ req, userId: req.user.id, action: "document.share.create", documentId: doc.id, meta: { outcome: "granted", rotate, expiresIn, visibility: doc.visibility } });
    res.json({ enabled: true, url: getDocumentShareUrl(token, req), expiresIn });
  } catch (err) {
    next(err);
  }
});

router.delete("/:id/share", authRequired, requireVerified, async (req, res, next) => {
  try {
    const docRes = await query("SELECT id, owner_id FROM documents WHERE id = $1 AND deleted_at IS NULL", [req.params.id]);
    if (docRes.rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    if (docRes.rows[0].owner_id !== req.user.id) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Interdit" } });
    }
    await query(
      "UPDATE documents SET share_enabled = false, share_version = share_version + 1 WHERE id = $1",
      [docRes.rows[0].id]
    );
    await logAccess({ req, userId: req.user.id, action: "document.share.revoke", documentId: docRes.rows[0].id, meta: { outcome: "revoked" } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

const TRASH_RETENTION_DAYS = 30;
const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;

// Suppression réversible : le fichier est conservé 30 jours pour permettre
// une restauration. La purge n'est faite que par le script dédié, jamais ici.
router.delete("/:id", authRequired, requireVerified, async (req, res, next) => {
  try {
    const docRes = await query("SELECT owner_id FROM documents WHERE id = $1 AND deleted_at IS NULL", [req.params.id]);
    if (docRes.rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    if (docRes.rows[0].owner_id !== req.user.id) return res.status(403).json({ error: { code: "FORBIDDEN", message: "Interdit" } });
    await query("UPDATE documents SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL", [req.params.id]);
    await logAccess({ req, userId: req.user.id, action: "document.trash", documentId: req.params.id, meta: { outcome: "trashed", retentionDays: TRASH_RETENTION_DAYS } });
    res.json({ ok: true, trashed: true, restoreUntil: new Date(Date.now() + TRASH_RETENTION_MS).toISOString() });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/restore", authRequired, requireVerified, async (req, res, next) => {
  try {
    const docRes = await query("SELECT owner_id, deleted_at FROM documents WHERE id = $1", [req.params.id]);
    if (docRes.rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    if (docRes.rows[0].owner_id !== req.user.id) return res.status(403).json({ error: { code: "FORBIDDEN", message: "Interdit" } });
    if (!docRes.rows[0].deleted_at) {
      return res.status(400).json({ error: { code: "NOT_IN_TRASH", message: "Ce document n'est pas dans la corbeille" } });
    }
    if (Date.now() - new Date(docRes.rows[0].deleted_at).getTime() > TRASH_RETENTION_MS) {
      return res.status(410).json({ error: { code: "TRASH_EXPIRED", message: "Le délai de restauration de 30 jours est écoulé" } });
    }
    await query("UPDATE documents SET deleted_at = NULL WHERE id = $1 AND deleted_at IS NOT NULL", [req.params.id]);
    await logAccess({ req, userId: req.user.id, action: "document.restore", documentId: req.params.id, meta: { outcome: "restored" } });
    res.json({ ok: true, restored: true });
  } catch (err) {
    next(err);
  }
});

router.delete("/:id/permanent", authRequired, requireVerified, async (req, res, next) => {
  try {
    const docRes = await query("SELECT owner_id, deleted_at, cloudinary_public_id, preview_public_id FROM documents WHERE id = $1", [req.params.id]);
    if (docRes.rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    if (docRes.rows[0].owner_id !== req.user.id) return res.status(403).json({ error: { code: "FORBIDDEN", message: "Interdit" } });
    if (!docRes.rows[0].deleted_at) {
      return res.status(400).json({ error: { code: "NOT_IN_TRASH", message: "Supprimez d'abord le document avant de l'effacer définitivement" } });
    }
    await deleteRaw(docRes.rows[0].cloudinary_public_id);
    await deletePreview(docRes.rows[0].preview_public_id);
    await query("DELETE FROM documents WHERE id = $1 AND deleted_at IS NOT NULL", [req.params.id]);
    await logAccess({ req, userId: req.user.id, action: "document.purge_requested", documentId: req.params.id, meta: { outcome: "deleted" } });
    res.json({ ok: true, deleted: true });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/view", optionalAuth, async (req, res, next) => {
  try {
    if (!(await getSettings()).publicBrowsing && !req.user) {
      return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Authentification requise" } });
    }
    const docRes = await query("SELECT owner_id, visibility FROM documents WHERE id = $1 AND deleted_at IS NULL", [req.params.id]);
    if (docRes.rows.length === 0 || !canAccessDocument(docRes.rows[0], req.user)) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    }
    const viewerKey = req.user ? req.user.id : getViewerKey(req);
    const last = await query("SELECT viewed_at FROM views WHERE document_id = $1 AND viewer_key = $2 ORDER BY viewed_at DESC LIMIT 1", [req.params.id, viewerKey]);
    if (last.rows.length > 0) {
      const diff = (Date.now() - new Date(last.rows[0].viewed_at).getTime()) / 1000 / 3600;
      if (diff < 24) return res.json({ ok: true, counted: false });
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("INSERT INTO views (document_id, viewer_key) VALUES ($1,$2)", [req.params.id, viewerKey]);
      await client.query("UPDATE documents SET view_count = view_count + 1 WHERE id = $1", [req.params.id]);
      await client.query("COMMIT");
      await logAccess({
        req,
        userId: req.user?.id || null,
        action: "document.view",
        documentId: req.params.id,
        meta: { outcome: "granted", visibility: docRes.rows[0].visibility }
      });
      res.json({ ok: true, counted: true });
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  } catch (err) {
    next(err);
  }
});

router.post("/:id/favorite", authRequired, requireVerified, async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    const docRes = await query("SELECT id, owner_id, visibility FROM documents WHERE id = $1 AND deleted_at IS NULL", [req.params.id]);
    if (docRes.rows.length === 0 || !canAccessDocument(docRes.rows[0], req.user)) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    }
    const existing = await query(
      "SELECT 1 FROM favorites WHERE user_id = $1 AND document_id = $2",
      [req.user.id, req.params.id]
    );
    if (existing.rows.length > 0) {
      await query("DELETE FROM favorites WHERE user_id = $1 AND document_id = $2", [req.user.id, req.params.id]);
      return res.json({ favorited: false });
    }
    await query("INSERT INTO favorites (user_id, document_id) VALUES ($1,$2)", [req.user.id, req.params.id]);
    res.json({ favorited: true });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/like", authRequired, requireVerified, async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const docRes = await client.query("SELECT owner_id, visibility FROM documents WHERE id = $1 AND deleted_at IS NULL", [req.params.id]);
    if (docRes.rows.length === 0 || !canAccessDocument(docRes.rows[0], req.user)) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    }
    const exists = await client.query("SELECT 1 FROM likes WHERE user_id = $1 AND document_id = $2", [req.user.id, req.params.id]);
    if (exists.rows.length > 0) {
      await client.query("DELETE FROM likes WHERE user_id = $1 AND document_id = $2", [req.user.id, req.params.id]);
      await client.query("UPDATE documents SET like_count = GREATEST(like_count - 1, 0) WHERE id = $1", [req.params.id]);
      await client.query("COMMIT");
      return res.json({ liked: false });
    }
    await client.query("INSERT INTO likes (user_id, document_id) VALUES ($1,$2)", [req.user.id, req.params.id]);
    await client.query("UPDATE documents SET like_count = like_count + 1 WHERE id = $1", [req.params.id]);
    await client.query("COMMIT");
    res.json({ liked: true });
  } catch (err) {
    await client.query("ROLLBACK");
    next(err);
  } finally {
    client.release();
  }
});

router.post("/:id/download", authRequired, requireVerified, async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
     const userRes = await client.query("SELECT id, credits, paid_credits FROM users WHERE id = $1 FOR UPDATE", [req.user.id]);
    const docRes = await client.query("SELECT id, owner_id, visibility, cloudinary_public_id, cloudinary_resource_type, original_filename, price FROM documents WHERE id = $1 AND deleted_at IS NULL", [req.params.id]);
    if (docRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    }
    const doc = docRes.rows[0];
    if (!canAccessDocument(doc, req.user)) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    }
    if (doc.owner_id === req.user.id || req.user.role === "admin") {
      await client.query(
        "INSERT INTO downloads (user_id, document_id) VALUES ($1, $2) ON CONFLICT (user_id, document_id) DO NOTHING",
        [req.user.id, req.params.id]
      );
      const url = await getSignedDownloadUrl(doc.cloudinary_public_id, doc.original_filename, doc.cloudinary_resource_type);
      await client.query("COMMIT");
      await logAccess({ req, userId: req.user.id, action: "document.download", documentId: doc.id, meta: { outcome: "granted", reason: "owner_or_admin", visibility: doc.visibility, charged: false } });
      return res.json({ url, credits: userRes.rows[0].credits + userRes.rows[0].paid_credits, paid_credits: userRes.rows[0].paid_credits, charged: false });
    }
    if (config.salesEnabled && Number(doc.price) > 0) {
      const purchaseRes = await client.query(
        "SELECT 1 FROM document_purchases WHERE buyer_id = $1 AND document_id = $2",
        [req.user.id, req.params.id]
      );
      if (purchaseRes.rows.length > 0) {
        const url = await getSignedDownloadUrl(doc.cloudinary_public_id, doc.original_filename, doc.cloudinary_resource_type);
        await client.query("INSERT INTO downloads (user_id, document_id) VALUES ($1, $2) ON CONFLICT (user_id, document_id) DO NOTHING", [req.user.id, req.params.id]);
        await client.query("UPDATE documents SET download_count = download_count + 1 WHERE id = $1", [req.params.id]);
        await client.query("COMMIT");
        await logAccess({ req, userId: req.user.id, action: "document.download", documentId: doc.id, meta: { outcome: "granted", reason: "purchased", visibility: doc.visibility, charged: false } });
        return res.json({ url, credits: userRes.rows[0].credits + userRes.rows[0].paid_credits, paid_credits: userRes.rows[0].paid_credits, charged: false });
      }
      await client.query("ROLLBACK");
      await logAccess({ req, userId: req.user.id, action: "document.download.denied", documentId: doc.id, meta: { outcome: "denied", reason: "paid_document", visibility: doc.visibility } });
      return res.status(403).json({
        error: {
          code: "PAID_DOCUMENT",
          message: "Ce document est en vente. Achetez-le pour pouvoir le télécharger."
        }
      });
    }
    const already = await client.query("SELECT 1 FROM downloads WHERE user_id = $1 AND document_id = $2", [req.user.id, req.params.id]);
    if (already.rows.length > 0) {
      const url = await getSignedDownloadUrl(doc.cloudinary_public_id, doc.original_filename, doc.cloudinary_resource_type);
      await client.query("COMMIT");
      await logAccess({ req, userId: req.user.id, action: "document.download", documentId: doc.id, meta: { outcome: "granted", reason: "already_downloaded", visibility: doc.visibility, charged: false } });
      return res.json({ url, credits: userRes.rows[0].credits + userRes.rows[0].paid_credits, paid_credits: userRes.rows[0].paid_credits, charged: false });
    }
    if ((userRes.rows[0].credits + userRes.rows[0].paid_credits) < 1) {
      await client.query("ROLLBACK");
      await logAccess({ req, userId: req.user.id, action: "document.download.denied", documentId: doc.id, meta: { outcome: "denied", reason: "insufficient_credits", visibility: doc.visibility } });
      return res.status(403).json({ error: { code: "INSUFFICIENT_CREDITS", message: "Crédits insuffisants. Déposez un document pour en obtenir." } });
    }
    // Deduct from paid credits for private docs, earned first for public docs
    let newCredits = userRes.rows[0].credits;
    let newPaid = userRes.rows[0].paid_credits;
    if (doc.visibility === "private") {
      newPaid -= 1;
      await client.query("UPDATE users SET paid_credits = paid_credits - 1 WHERE id = $1", [req.user.id]);
    } else if (newCredits > 0) {
      newCredits -= 1;
      await client.query("UPDATE users SET credits = credits - 1 WHERE id = $1", [req.user.id]);
    } else {
      newPaid -= 1;
      await client.query("UPDATE users SET paid_credits = paid_credits - 1 WHERE id = $1", [req.user.id]);
    }
    await client.query("INSERT INTO credit_transactions (user_id, delta, reason, document_id) VALUES ($1,-1,'download',$2)", [req.user.id, req.params.id]);
    await client.query("INSERT INTO downloads (user_id, document_id) VALUES ($1,$2)", [req.user.id, req.params.id]);
    await client.query("UPDATE documents SET download_count = download_count + 1 WHERE id = $1", [req.params.id]);
    const url = await getSignedDownloadUrl(doc.cloudinary_public_id, doc.original_filename, doc.cloudinary_resource_type);
    await client.query("COMMIT");
    await logAccess({ req, userId: req.user.id, action: "document.download", documentId: doc.id, meta: { outcome: "granted", reason: "credits", visibility: doc.visibility, charged: true } });
    res.json({ url, credits: newCredits + newPaid, paid_credits: newPaid, charged: true });
  } catch (err) {
    await client.query("ROLLBACK");
    next(err);
  } finally {
    client.release();
  }
});

router.get("/:id/preview", authRequired, requireVerified, async (req, res, next) => {
  try {
    const docRes = await query("SELECT id, owner_id, visibility, price, cloudinary_public_id, cloudinary_resource_type, original_filename, mime_type FROM documents WHERE id = $1 AND deleted_at IS NULL", [req.params.id]);
    if (docRes.rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    const doc = docRes.rows[0];
    if (!canAccessDocument(doc, req.user)) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    }
    const fullAccess = await hasFullPreviewAccess(doc, req.user);
    if (!fullAccess) {
      await logAccess({ req, userId: req.user.id, action: "document.preview", documentId: doc.id, meta: { outcome: "granted", limited: true, visibility: doc.visibility } });
      return res.json({
        url: `${req.protocol}://${req.get("host")}${req.baseUrl}/${doc.id}/view-file`,
        mimeType: doc.mime_type,
        fileName: doc.original_filename,
        limited: true,
        maxPages: 2
      });
    }
    const url = await getSignedViewUrl(doc.cloudinary_public_id, doc.original_filename, doc.cloudinary_resource_type);
    await logAccess({ req, userId: req.user.id, action: "document.preview", documentId: doc.id, meta: { outcome: "granted", limited: false, visibility: doc.visibility } });
    res.json({ url, mimeType: doc.mime_type, fileName: doc.original_filename });
  } catch (err) {
    next(err);
  }
});

router.get("/:id/preview-content", authRequired, requireVerified, async (req, res, next) => {
  try {
    const docRes = await query("SELECT id, owner_id, visibility, price, cloudinary_public_id, cloudinary_resource_type, original_filename, mime_type FROM documents WHERE id = $1 AND deleted_at IS NULL", [req.params.id]);
    if (docRes.rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    const doc = docRes.rows[0];
    if (!canAccessDocument(doc, req.user)) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    }
    const fullAccess = await hasFullPreviewAccess(doc, req.user);
    const preview = await getDocumentPreviewContent(doc, { maxPages: fullAccess ? null : 2 });
    if (!preview) {
      return res.status(415).json({
        error: { code: "PREVIEW_UNSUPPORTED", message: "Ce format ne peut pas être prévisualisé en ligne." }
      });
    }
    await logAccess({ req, userId: req.user.id, action: "document.preview", documentId: doc.id, meta: { outcome: "granted", limited: !fullAccess, kind: "content", visibility: doc.visibility } });
    res.setHeader("Cache-Control", "private, max-age=300");
    res.json({ ...preview, limited: !fullAccess, maxPages: fullAccess ? null : 2 });
  } catch (err) {
    if (err.code === "PREVIEW_TOO_LARGE") {
      return res.status(413).json({ error: { code: err.code, message: err.message } });
    }
    if (typeof err.code === "string" && err.code.startsWith("PREVIEW_")) {
      return res.status(422).json({ error: { code: err.code, message: err.message } });
    }
    next(err);
  }
});

router.get("/:id/view-file", authRequired, requireVerified, async (req, res, next) => {
  try {
    const docRes = await query("SELECT id, owner_id, visibility, price, cloudinary_public_id, cloudinary_resource_type, original_filename, mime_type FROM documents WHERE id = $1 AND deleted_at IS NULL", [req.params.id]);
    if (docRes.rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    const doc = docRes.rows[0];
    if (!canAccessDocument(doc, req.user)) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    }
    const fullAccess = await hasFullPreviewAccess(doc, req.user);
    if (!fullAccess) {
      const extension = String(doc.original_filename || "").toLowerCase().split(".").pop();
      const isPdf = doc.mime_type === "application/pdf" || extension === "pdf";
      if (!isPdf) {
        return res.status(403).json({
          error: { code: "PREVIEW_LIMITED", message: "Aperçu limité. Achetez ce document pour le consulter en entier." }
        });
      }
      const buffer = await fetchDocumentBuffer(doc);
      const limited = await createPdfPageRangePreview(buffer, 2);
      if (!limited) {
        return res.status(422).json({
          error: { code: "PREVIEW_FAILED", message: "Impossible de générer l'aperçu limité du document." }
        });
      }
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", inlineContentDisposition(doc.original_filename));
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, max-age=300");
      await logAccess({ req, userId: req.user.id, action: "document.view_file", documentId: doc.id, meta: { outcome: "granted", limited: true, visibility: doc.visibility } });
      return res.status(200).send(limited);
    }
    await logAccess({ req, userId: req.user.id, action: "document.view_file", documentId: doc.id, meta: { outcome: "granted", limited: false, visibility: doc.visibility } });
    await streamDocumentFile(doc, req, res);
  } catch (err) {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    if (err.code === "PREVIEW_TOO_LARGE") {
      return res.status(413).json({ error: { code: err.code, message: err.message } });
    }
    if (typeof err.code === "string" && err.code.startsWith("PREVIEW_")) {
      return res.status(422).json({ error: { code: err.code, message: err.message } });
    }
    next(err);
  }
});

router.post("/:id/contact", authRequired, requireVerified, contactLimiter, honeypot, verifyTurnstile, async (req, res, next) => {
  try {
    const safeSubject = asString(req.body.subject).replace(/[\r\n]+/g, " ").trim();
    const message = asString(req.body.message).trim();
    const fieldErrors = collectFieldErrors([
      ["subject", !safeSubject, "Le sujet est requis"],
      ["subject", Boolean(safeSubject) && safeSubject.length > 150, "Le sujet ne doit pas dépasser 150 caractères"],
      ["message", !message, "Le message est requis"],
      ["message", Boolean(message) && message.length > 3000, "Le message ne doit pas dépasser 3000 caractères"]
    ]);
    if (hasFieldErrors(fieldErrors)) return validationError(res, fieldErrors);
    const docRes = await query("SELECT id, owner_id, visibility, title FROM documents WHERE id = $1 AND deleted_at IS NULL", [req.params.id]);
    if (docRes.rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    const doc = docRes.rows[0];
    if (!canAccessDocument(doc, req.user)) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    if (doc.owner_id === req.user.id) return res.status(400).json({ error: { code: "FORBIDDEN", message: "Impossible de contacter votre propre document" } });
    const ownerRes = await query("SELECT email, display_name FROM users WHERE id = $1", [doc.owner_id]);
    const fromRes = await query("SELECT email, display_name FROM users WHERE id = $1", [req.user.id]);

    const from = fromRes.rows[0];
    const owner = ownerRes.rows[0];
    const settings = await getSettings();
    const { html, text } = buildContactEmail({
      intro: `Vous avez reçu un nouveau message concernant votre document « ${doc.title} ».`,
      fromName: from.display_name,
      fromEmail: from.email,
      subject: safeSubject,
      message,
      documentTitle: doc.title,
      documentUrl: `${config.frontendUrl}/documents/${doc.id}`,
      recipientName: owner.display_name,
      contextLabel: "Nouveau message sur un document",
      siteName: settings.siteName
    });

    try {
      await sendEmail({
        to: owner.email,
        toName: owner.display_name,
        subject: `[${settings.siteName}] Message concernant : ${doc.title.replace(/[\r\n]+/g, " ")}`,
        html,
        text,
        replyTo: { email: from.email, name: from.display_name }
      });
    } catch (err) {
      console.error("Contact author email failed:", err.message);
      return res.status(502).json({
        error: { code: "EMAIL_SEND_FAILED", message: "L'envoi du message a échoué. Réessayez plus tard." }
      });
    }
    await query("INSERT INTO contact_messages (from_user_id, to_user_id, document_id, subject) VALUES ($1,$2,$3,$4)", [req.user.id, doc.owner_id, req.params.id, safeSubject]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/purchase", authRequired, requireVerified, async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    if (!config.salesEnabled) {
      return res.status(404).json({ error: { code: "SALES_DISABLED", message: "La vente de documents est désactivée" } });
    }
    const docRes = await query(
      "SELECT id, owner_id, visibility, price FROM documents WHERE id = $1 AND deleted_at IS NULL",
      [req.params.id]
    );
    if (docRes.rows.length === 0) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    }
    const doc = docRes.rows[0];
    if (doc.visibility !== "public") {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    }
    if (Number(doc.price) <= 0) {
      return res.status(400).json({ error: { code: "NOT_FOR_SALE", message: "Ce document n'est pas en vente" } });
    }
    if (doc.owner_id === req.user.id) {
      return res.status(400).json({ error: { code: "OWN_DOCUMENT", message: "Vous êtes déjà propriétaire de ce document" } });
    }

    const existingPurchase = await getDocumentPurchase(req.user.id, req.params.id);
    if (existingPurchase) {
      return res.status(409).json({ error: { code: "ALREADY_PURCHASED", message: "Vous avez déjà acheté ce document" } });
    }

    const userRes = await query("SELECT id, email, display_name FROM users WHERE id = $1", [req.user.id]);
    if (userRes.rows.length === 0) {
      return res.status(404).json({ error: { code: "USER_NOT_FOUND", message: "Utilisateur introuvable" } });
    }
    const user = userRes.rows[0];
    const order = await createDocumentOrder({ document: doc, buyer: user });

    const method = String(req.body?.method || "checkout").toLowerCase() === "softpay" ? "softpay" : "checkout";
    const idempotencyKey = `doc-order-${order.id}`;
    const paymentOrder = {
      ...order,
      amount: Number(order.amount_xof),
      idempotency_key: idempotencyKey,
      fee_charge_mode: "ADD_ON",
      description: `Document ${doc.id}`,
      return_url: `${String(config.frontendUrl).replace(/\/+$/, "")}/documents/${doc.id}?provider=saspay&order=${order.id}`,
      metadata: {
        order_id: order.id,
        document_order_id: order.id,
        document_id: doc.id,
        buyer_id: user.id,
        seller_id: doc.owner_id,
        flow: "document"
      }
    };

    if (method === "checkout") {
      await query("UPDATE document_orders SET status = 'processing', idempotency_key = $2 WHERE id = $1", [order.id, idempotencyKey]);
      const session = await createCheckoutSession({ order: paymentOrder, user });
      const updated = await attachDocumentCheckout(order.id, {
        sessionId: session.sessionId,
        checkoutUrl: session.checkoutUrl,
        paymentId: session.paymentId,
        idempotencyKey,
        feeMode: session.feeMode
      });
      return res.status(201).json({ order: updated, checkoutUrl: session.checkoutUrl, paymentId: session.paymentId });
    }

    const phone = String(req.body?.phone || "").trim();
    const operator = String(req.body?.operator || "tmoney").trim().toLowerCase();
    const network = softPayNetworkForOperator(operator);
    if (!network) {
      return res.status(400).json({ error: { code: "INVALID_OPERATOR", message: "Opérateur SasPay invalide" } });
    }
    if (!phone) {
      return res.status(400).json({ error: { code: "INVALID_PHONE", message: "Numéro mobile money invalide" } });
    }

    const rates = await getPayinRates();
    const rate = rates.find((item) => item.network_code === network && item.payin?.available !== false);
    const otp = String(req.body?.otp || "").trim();
    if (rate?.payin?.otp_required && !otp) {
      return res.status(422).json({
        error: {
          code: "PREPAYMENT_OTP_REQUIRED",
          message: rate.payin.otp_instructions || "Un code OTP pré-paiement est requis pour cet opérateur",
          otpRequired: true
        }
      });
    }

    await query(
      "UPDATE document_orders SET status = 'processing', idempotency_key = $2, saspay_network = $3, customer_phone = $4 WHERE id = $1",
      [order.id, idempotencyKey, network, phone]
    );
    const payment = await createSoftPayPayment({
      order: { ...paymentOrder, metadata: { ...paymentOrder.metadata, flow: "document_softpay" } },
      user,
      phone,
      network,
      otp,
      idempotencyKey
    });
    const updated = await attachDocumentSoftPay(order.id, {
      paymentId: payment.paymentId,
      network,
      phone,
      checkoutUrl: payment.checkoutUrl,
      instructions: rate?.payin?.otp_instructions || payment.instructions,
      idempotencyKey,
      feeMode: payment.feeMode,
      status: payment.status || "PENDING"
    });
    const verified = await verifyPayment(payment.paymentId);
    const settled = await settleDocumentPayment({ orderId: order.id, payment: verified });
    return res.status(201).json({
      order: settled.order || updated,
      paymentId: payment.paymentId,
      checkoutUrl: payment.checkoutUrl,
      instructions: rate?.payin?.otp_instructions || payment.instructions,
      status: verified?.status || payment.status
    });
  } catch (err) {
    if (err.code === "SASPAY_NOT_CONFIGURED") {
      return res.status(503).json({ error: { code: err.code, message: err.message } });
    }
    if (err.status === 409 || err.code === "SASPAY_CONFLICT") {
      return res.status(409).json({ error: { code: "PAYMENT_CONFLICT", message: "Une tentative de paiement est déjà en cours" } });
    }
    if (err.status === 401) {
      return res.status(502).json({ error: { code: "PAYMENT_PROVIDER_ERROR", message: "Clé SasPay invalide pour cet environnement" } });
    }
    if (err.status === 403) {
      return res.status(502).json({ error: { code: "PAYMENT_PROVIDER_ERROR", message: err.message || "Accès SasPay refusé (scope PAYIN requis)" } });
    }
    if (err.status === 422 || err.status === 400 || err.status === 404) {
      return res.status(502).json({ error: { code: "PAYMENT_REJECTED", message: err.message } });
    }
    if (err.status === 429 || err.status >= 500 || err.code?.startsWith?.("SASPAY_")) {
      return res.status(502).json({ error: { code: "PAYMENT_PROVIDER_ERROR", message: "SasPay est temporairement indisponible" } });
    }
    next(err);
  }
});

router.get("/:id/purchase-status", authRequired, async (req, res, next) => {
  res.set("Cache-Control", "no-store");
  try {
    await ensureFeatureSchema();
    const orderRes = await query(
      "SELECT * FROM document_orders WHERE buyer_id = $1 AND document_id = $2 ORDER BY created_at DESC LIMIT 1",
      [req.user.id, req.params.id]
    );
    if (orderRes.rows.length === 0) {
      const purchase = await getDocumentPurchase(req.user.id, req.params.id);
      return res.json({ purchased: Boolean(purchase), order: null, status: purchase ? "SUCCESS" : null });
    }
    const order = orderRes.rows[0];
    let paymentId = order.saspay_payment_id;
    if (!paymentId && order.checkout_session_id) {
      try {
        const statusPayload = await getCheckoutSessionStatus(order.checkout_session_id);
        paymentId =
          statusPayload?.payment_id ||
          statusPayload?.paymentId ||
          statusPayload?.payment?.id ||
          statusPayload?.data?.payment_id ||
          null;
        if (paymentId) {
          await query("UPDATE document_orders SET saspay_payment_id = $2 WHERE id = $1", [order.id, paymentId]);
        }
      } catch {
        paymentId = null;
      }
    }
    if (paymentId) {
      try {
        const payment = await verifyPayment(paymentId);
        await settleDocumentPayment({ orderId: order.id, payment });
      } catch {
        // ignore transient provider errors
      }
    }
    const updatedOrder = await getDocumentOrder(order.id);
    const purchase = await getDocumentPurchase(req.user.id, req.params.id);
    return res.json({
      purchased: Boolean(purchase),
      order: updatedOrder,
      status: purchase ? "SUCCESS" : updatedOrder?.provider_status || updatedOrder?.status
    });
  } catch (err) {
    next(err);
  }
});

export default router;
