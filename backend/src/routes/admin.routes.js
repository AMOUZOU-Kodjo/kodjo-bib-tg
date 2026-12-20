import express from "express";
import { ensureAnalyticsSchema, ensureFeatureSchema, pool, query } from "../config/db.js";
import { config } from "../config/env.js";
import { createNotification, notifyReportUpdate } from "../services/notificationCenter.service.js";
import { authRequired } from "../middlewares/auth.js";
import { requireAdmin } from "../middlewares/admin.js";
import { getSettings, normalizeCreditPacks, saveSettings } from "../services/settings.service.js";
import { sendEmail } from "../services/email.service.js";
import { deleteAvatar, deleteRaw, deletePreview, getDocumentThumbnailUrl, uploadAttachment } from "../services/cloudinary.service.js";
import { reviewCreditOrder } from "../services/creditOrders.service.js";
import { createCategory, deleteCategory, ensureCategoriesSchema, getCategoryTree, updateCategory } from "../services/categories.service.js";
import { createPayout, verifyPayout } from "../services/saspay.service.js";
import { uploadAttachmentsMultiple } from "../middlewares/upload.js";
import { collectFieldErrors, hasFieldErrors, validationError } from "../utils/validation.js";
import { getClientIp, hashIp } from "../services/accessLog.service.js";

const router = express.Router();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizeEmail = (value) => (typeof value === "string" ? value.trim().toLowerCase() : "");
const normalizeName = (value) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "");

async function audit(req, action, targetType, targetId = null, details = null) {
  try {
    const safeDetails = details && typeof details === "object" && !Array.isArray(details) ? { ...details } : (details ? { value: details } : {});
    if (!safeDetails.ip_hash) safeDetails.ip_hash = hashIp(getClientIp(req));
    if (!safeDetails.user_agent && typeof req?.headers?.["user-agent"] === "string") {
      safeDetails.user_agent = req.headers["user-agent"].slice(0, 300);
    }
    await query(
      `INSERT INTO admin_audit_log (admin_id, action, target_type, target_id, details)
       VALUES ($1,$2,$3,$4,$5)`,
      [req.user.id, action, targetType, targetId, JSON.stringify(safeDetails)]
    );
  } catch (err) {
    console.error("Échec de l'écriture du journal d'audit:", err.message);
  }
}

function notifyPayoutStatus(userId, status, amount, reason = "") {
  const value = Number(amount || 0).toFixed(0);
  const messages = {
    cancelled: `Votre retrait de ${value} XOF a été annulé${reason ? ` : ${reason}` : "."}`,
    paid: `Votre retrait de ${value} XOF a été versé.`,
    failed: `Votre retrait de ${value} XOF a échoué${reason ? ` : ${reason}` : "."}`
  };
  const message = messages[status] || `Votre retrait de ${value} XOF est passé en ${status}.`;
  createNotification({
    userId,
    type: "payout_update",
    title: status === "paid" ? "Retrait versé" : "Mise à jour de votre retrait",
    message,
    link: "/seller"
  }).catch((err) => console.error("Échec de la notification de retrait:", err.message));
}

router.use(authRequired, requireAdmin);

// Site settings
router.get("/settings", async (req, res, next) => {
  try {
    const settings = await getSettings();
    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

router.put("/settings", async (req, res, next) => {
  try {
    const siteName = String(req.body.siteName ?? "").replace(/[\r\n\t]+/g, " ").trim();
    const siteTagline = String(req.body.siteTagline ?? "").replace(/[\r\n\t]+/g, " ").trim();
    const contactEmail = String(req.body.contactEmail ?? "").trim();
    const creditsInitiaux = Number(req.body.creditsInitiaux);
    const creditsParUpload = Number(req.body.creditsParUpload);
    const maxUploadSizeMb = Number(req.body.maxUploadSizeMb);
    const minDocumentPrice = req.body.minDocumentPrice === undefined ? undefined : Number(req.body.minDocumentPrice);
    const minPayout = req.body.minPayout === undefined ? undefined : Number(req.body.minPayout);
    const maxPayout = req.body.maxPayout === undefined ? undefined : Number(req.body.maxPayout);
    const commissionRate = req.body.commissionRate === undefined ? undefined : Number(req.body.commissionRate);
    const payoutDelayHours = req.body.payoutDelayHours === undefined ? undefined : Number(req.body.payoutDelayHours);
    const featuredCostCredits = req.body.featuredCostCredits === undefined ? undefined : Number(req.body.featuredCostCredits);
    const featuredDurationDays = req.body.featuredDurationDays === undefined ? undefined : Number(req.body.featuredDurationDays);
    const { allowRegistrations, publicBrowsing } = req.body;
    const tMoneyNumber = String(req.body.tMoneyNumber ?? "").replace(/\s+/g, " ").trim();
    const moovNumber = String(req.body.moovNumber ?? "").replace(/\s+/g, " ").trim();
    const beneficiaryName = String(req.body.beneficiaryName ?? "").replace(/\s+/g, " ").trim();
    const rawCreditPacks = req.body.creditPacks;
    const creditPacks = rawCreditPacks === undefined ? undefined : normalizeCreditPacks(rawCreditPacks);
    const packFieldErrors = [];
    let packsInvalid = rawCreditPacks !== undefined && !Array.isArray(rawCreditPacks);
    if (Array.isArray(rawCreditPacks)) {
      if (rawCreditPacks.length > 8) packsInvalid = true;
      rawCreditPacks.slice(0, 8).forEach((raw, index) => {
        const pack = raw && typeof raw === "object" ? raw : {};
        const label = String(pack.label ?? "").replace(/\s+/g, " ").trim();
        const credits = Number(pack.credits);
        const bonus = pack.bonus === undefined || pack.bonus === "" ? 0 : Number(pack.bonus);
        const price = Number(pack.price);
        packFieldErrors.push(
          [`packLabel-${index}`, !label, "Le libellé du pack est requis"],
          [`packLabel-${index}`, Boolean(label) && label.length > 40, "Le libellé du pack ne doit pas dépasser 40 caractères"],
          [`packCredits-${index}`, !Number.isInteger(credits) || credits < 1 || credits > 100000, "Les crédits du pack doivent être un entier entre 1 et 100000"],
          [`packBonus-${index}`, !Number.isInteger(bonus) || bonus < 0 || bonus > 100000, "Le bonus doit être un entier entre 0 et 100000"],
          [`packPrice-${index}`, !Number.isInteger(price) || price < 0 || price > 100000000, "Le prix du pack doit être un entier positif"]
        );
      });
    }

    const fieldErrors = collectFieldErrors([
      ["siteName", siteName.length < 1 || siteName.length > 60, "Le nom du site doit contenir entre 1 et 60 caractères"],
      ["siteTagline", siteTagline.length > 120, "La description courte ne doit pas dépasser 120 caractères"],
      ["contactEmail", !EMAIL_RE.test(contactEmail), "Adresse e-mail de contact invalide"],
      ["creditsInitiaux", !Number.isInteger(creditsInitiaux) || creditsInitiaux < 0 || creditsInitiaux > 1000, "Les crédits initiaux doivent être un entier entre 0 et 1000"],
      ["creditsParUpload", !Number.isInteger(creditsParUpload) || creditsParUpload < 0 || creditsParUpload > 1000, "Les crédits par dépôt doivent être un entier entre 0 et 1000"],
      ["maxUploadSizeMb", !Number.isInteger(maxUploadSizeMb) || maxUploadSizeMb < 1 || maxUploadSizeMb > 100, "La taille maximale doit être un entier entre 1 et 100 Mo"],
      ["allowRegistrations", allowRegistrations !== undefined && typeof allowRegistrations !== "boolean", "Valeur invalide pour les inscriptions"],
      ["publicBrowsing", publicBrowsing !== undefined && typeof publicBrowsing !== "boolean", "Valeur invalide pour la navigation publique"],
      ["creditPacks", packsInvalid, "Les packs de crédits sont invalides (1 à 8 packs, crédits et prix entiers positifs)"],
      ["minDocumentPrice", minDocumentPrice !== undefined && (!Number.isInteger(minDocumentPrice) || minDocumentPrice < 0 || minDocumentPrice > 100000000), "Le prix minimum doit être un entier positif"],
      ["minPayout", minPayout !== undefined && (!Number.isInteger(minPayout) || minPayout < 0 || minPayout > 100000000), "Le retrait minimum doit être un entier positif"],
      ["maxPayout", maxPayout !== undefined && (!Number.isInteger(maxPayout) || maxPayout < 0 || maxPayout > 100000000), "Le retrait maximum doit être un entier positif"],
      ["maxPayout", minPayout !== undefined && maxPayout !== undefined && maxPayout > 0 && minPayout > maxPayout, "Le retrait maximum doit être supérieur ou égal au minimum"],
      ["commissionRate", commissionRate !== undefined && (!Number.isFinite(commissionRate) || commissionRate < 0 || commissionRate > 0.5), "La commission doit être comprise entre 0 et 50 %"],
      ["payoutDelayHours", payoutDelayHours !== undefined && (!Number.isInteger(payoutDelayHours) || payoutDelayHours < 0 || payoutDelayHours > 720), "Le délai de retrait doit être un entier entre 0 et 720 heures"],
      ["featuredCostCredits", featuredCostCredits !== undefined && (!Number.isInteger(featuredCostCredits) || featuredCostCredits < 0 || featuredCostCredits > 100000), "Le coût de mise en avant doit être un entier positif"],
      ["featuredDurationDays", featuredDurationDays !== undefined && (!Number.isInteger(featuredDurationDays) || featuredDurationDays < 1 || featuredDurationDays > 365), "La durée de mise en avant doit être comprise entre 1 et 365 jours"],
      ["tMoneyNumber", !/^[0-9+() .-]{0,30}$/.test(tMoneyNumber), "Numéro Mobile Money invalide"],
      ["moovNumber", !/^[0-9+() .-]{0,30}$/.test(moovNumber), "Numéro Mobile Money invalide"],
      ["beneficiaryName", beneficiaryName.length > 80, "Le nom du bénéficiaire ne doit pas dépasser 80 caractères"],
      ...packFieldErrors
    ]);
    if (hasFieldErrors(fieldErrors)) return validationError(res, fieldErrors);

    const settings = await saveSettings({
      siteName,
      siteTagline,
      contactEmail,
      creditsInitiaux,
      creditsParUpload,
      maxUploadSizeMb,
      minDocumentPrice,
      minPayout,
      maxPayout,
      allowRegistrations,
      publicBrowsing,
      creditPacks,
      commissionRate,
      payoutDelayHours,
      featuredCostCredits,
      featuredDurationDays,
      tMoneyNumber,
      moovNumber,
      beneficiaryName
    });
    await audit(req, "settings.update", "settings", null, {
      siteName,
      siteTagline,
      contactEmail,
      creditsInitiaux,
      creditsParUpload,
      maxUploadSizeMb,
      minDocumentPrice,
      minPayout,
      maxPayout,
      commissionRate,
      payoutDelayHours,
      featuredCostCredits,
      featuredDurationDays,
      allowRegistrations,
      publicBrowsing,
      creditPacks,
      tMoneyNumber,
      moovNumber,
      beneficiaryName
    });
    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

// Categories
router.get("/categories", async (req, res, next) => {
  try {
    await ensureCategoriesSchema();
    const categories = await getCategoryTree({ includeInactive: true, publicOnly: false });
    res.json({ categories });
  } catch (err) {
    next(err);
  }
});

router.post("/categories", async (req, res, next) => {
  try {
    await ensureCategoriesSchema();
    const name = String(req.body.name ?? "").replace(/\s+/g, " ").trim();
    const parentId = req.body.parentId ? String(req.body.parentId) : null;
    const icon = req.body.icon === undefined ? null : String(req.body.icon ?? "").trim().slice(0, 120) || null;
    const sortOrder = req.body.sortOrder === undefined ? null : Number(req.body.sortOrder);
    const fieldErrors = collectFieldErrors([
      ["name", !name, "Le nom de la catégorie est requis"],
      ["name", Boolean(name) && name.length > 80, "Le nom ne doit pas dépasser 80 caractères"],
      ["parentId", Boolean(parentId) && !UUID_RE.test(parentId), "Catégorie parente invalide"],
      ["sortOrder", sortOrder !== null && (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 10000), "L'ordre doit être un entier entre 0 et 10000"]
    ]);
    if (hasFieldErrors(fieldErrors)) return validationError(res, fieldErrors);
    const category = await createCategory({ name, parentId, icon, sortOrder });
    await audit(req, "category.create", "category", category.id, { name: category.name, parent_id: category.parent_id });
    res.status(201).json({ category });
  } catch (err) {
    next(err);
  }
});

router.patch("/categories/:id", async (req, res, next) => {
  try {
    await ensureCategoriesSchema();
    if (!UUID_RE.test(req.params.id)) {
      return res.status(400).json({ error: { code: "INVALID_ID", message: "Identifiant de catégorie invalide" } });
    }
    const parentId = req.body.parentId === undefined ? undefined : req.body.parentId ? String(req.body.parentId) : null;
    const sortOrder = req.body.sortOrder === undefined ? undefined : Number(req.body.sortOrder);
    const name = req.body.name === undefined ? undefined : String(req.body.name ?? "").replace(/\s+/g, " ").trim();
    const isActive = req.body.isActive === undefined ? undefined : req.body.isActive;
    const fieldErrors = collectFieldErrors([
      ["name", name !== undefined && !name, "Le nom de la catégorie est requis"],
      ["name", name !== undefined && Boolean(name) && name.length > 80, "Le nom ne doit pas dépasser 80 caractères"],
      ["parentId", Boolean(parentId) && !UUID_RE.test(parentId), "Catégorie parente invalide"],
      ["sortOrder", sortOrder !== undefined && (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 10000), "L'ordre doit être un entier entre 0 et 10000"],
      ["isActive", isActive !== undefined && typeof isActive !== "boolean", "Statut d'activation invalide"]
    ]);
    if (hasFieldErrors(fieldErrors)) return validationError(res, fieldErrors);
    const category = await updateCategory(req.params.id, {
      name,
      parentId,
      icon: req.body.icon,
      sortOrder,
      isActive
    });
    await audit(req, "category.update", "category", category.id, {
      name: category.name,
      parent_id: category.parent_id,
      is_active: category.is_active
    });
    res.json({ category });
  } catch (err) {
    next(err);
  }
});

router.delete("/categories/:id", async (req, res, next) => {
  try {
    await ensureCategoriesSchema();
    if (!UUID_RE.test(req.params.id)) {
      return res.status(400).json({ error: { code: "INVALID_ID", message: "Identifiant de catégorie invalide" } });
    }
    await deleteCategory(req.params.id);
    await audit(req, "category.delete", "category", req.params.id, null);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Credit orders
router.get("/credit-orders", async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    const allowed = ["awaiting_payment", "pending", "approved", "rejected", "cancelled"];
    const status = allowed.includes(req.query.status) ? req.query.status : null;
    const params = [];
    let where = "";
    if (status) {
      params.push(status);
      where = "WHERE o.status = $1";
    }
    const ordersRes = await query(
      `SELECT o.id, o.reference, o.pack_id, o.pack_label, o.credits, o.amount, o.currency,
              o.operator, o.payer_name, o.transaction_id, o.status, o.admin_note,
              o.created_at, o.submitted_at, o.reviewed_at,
              u.id AS user_id, u.display_name AS user_name, u.email AS user_email,
              r.display_name AS reviewer_name
       FROM credit_orders o
       JOIN users u ON u.id = o.user_id
       LEFT JOIN users r ON r.id = o.reviewed_by
       ${where}
       ORDER BY o.created_at DESC
       LIMIT 200`,
      params
    );
    const pendingRes = await query("SELECT COUNT(*)::int AS total FROM credit_orders WHERE status = 'pending'");
    res.json({ orders: ordersRes.rows, pendingCount: pendingRes.rows[0].total });
  } catch (err) {
    next(err);
  }
});

router.patch("/credit-orders/:id", async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    if (!UUID_RE.test(req.params.id)) {
      return res.status(400).json({ error: { code: "INVALID_ID", message: "Identifiant de commande invalide" } });
    }
    const status = req.body.status;
    if (!["approved", "rejected"].includes(status)) {
      return validationError(res, { status: "Statut invalide" }, { code: "INVALID_STATUS" });
    }
    const note = String(req.body.note ?? "").replace(/\s+/g, " ").trim().slice(0, 500);
    const result = await reviewCreditOrder({
      orderId: req.params.id,
      adminId: req.user.id,
      status,
      note
    });
    if (result.error === "NOT_FOUND") {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Commande introuvable" } });
    }
    if (result.error === "INVALID_STATUS") {
      return res.status(409).json({ error: { code: "INVALID_STATUS", message: "Cette commande a déjà été traitée" } });
    }

    const order = result.order;
    const approved = status === "approved";
    await createNotification({
      userId: order.user_id,
      type: "credit_order_update",
      title: approved ? "Crédits ajoutés" : "Commande de crédits refusée",
      message: approved
        ? `${order.credits} crédits ont été ajoutés à votre compte (commande ${order.reference}).`
        : `Votre commande ${order.reference} a été refusée${note ? ` : ${note}` : "."}`,
      link: "/credits"
    }).catch((err) => {
      console.error("Échec de la notification de commande:", err.message);
    });
    await audit(req, approved ? "credit_order.approve" : "credit_order.reject", "credit_order", order.id, {
      reference: order.reference,
      credits: order.credits,
      amount: order.amount,
      operator: order.operator,
      user_email: order.user_email,
      note
    });
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

// Dashboard stats
router.get("/stats", async (req, res, next) => {
  try {
    const usersCount = await query("SELECT COUNT(*) FROM users");
    const docsCount = await query("SELECT COUNT(*) FROM documents");
    const downloadsCount = await query("SELECT SUM(download_count) as total FROM documents");
    const commentsCount = await query("SELECT COUNT(*) FROM comments");
    res.json({
      stats: {
        users: parseInt(usersCount.rows[0].count),
        documents: parseInt(docsCount.rows[0].count),
        downloads: parseInt(downloadsCount.rows[0].total) || 0,
        comments: parseInt(commentsCount.rows[0].count)
      }
    });
  } catch (err) {
    next(err);
  }
});

// Activity analytics
router.get("/analytics", async (req, res, next) => {
  try {
    const requestedDays = Number(req.query.days);
    const days = [7, 30, 90].includes(requestedDays) ? requestedDays : 30;
    const seriesRes = await query(
      `WITH days AS (
         SELECT generate_series((CURRENT_DATE - ($1::int - 1)), CURRENT_DATE, interval '1 day')::date AS day
       )
       SELECT to_char(days.day, 'YYYY-MM-DD') AS date,
              COALESCE(u.total, 0)::int AS users,
              COALESCE(d.total, 0)::int AS documents,
              COALESCE(dl.total, 0)::int AS downloads,
              COALESCE(c.total, 0)::int AS comments
       FROM days
       LEFT JOIN (
         SELECT created_at::date AS day, COUNT(*)::int AS total
         FROM users WHERE created_at >= CURRENT_DATE - ($1::int - 1)
         GROUP BY 1
       ) u ON u.day = days.day
       LEFT JOIN (
         SELECT created_at::date AS day, COUNT(*)::int AS total
         FROM documents WHERE created_at >= CURRENT_DATE - ($1::int - 1)
         GROUP BY 1
       ) d ON d.day = days.day
       LEFT JOIN (
         SELECT created_at::date AS day, COUNT(*)::int AS total
         FROM downloads WHERE created_at >= CURRENT_DATE - ($1::int - 1)
         GROUP BY 1
       ) dl ON dl.day = days.day
       LEFT JOIN (
         SELECT created_at::date AS day, COUNT(*)::int AS total
         FROM comments WHERE created_at >= CURRENT_DATE - ($1::int - 1)
         GROUP BY 1
       ) c ON c.day = days.day
       ORDER BY days.day`,
      [days]
    );

    await ensureAnalyticsSchema();

    const [storageRes, topDocsRes, reportsRes, audienceSeriesRes, topPagesRes, audienceDevicesRes, audienceReferrersRes] = await Promise.all([
      query(
        `SELECT COUNT(*)::int AS documents,
                COALESCE(SUM(size_bytes), 0)::bigint AS total_size,
                COALESCE(ROUND(AVG(size_bytes)), 0)::bigint AS average_size,
                COUNT(*) FILTER (WHERE visibility = 'public')::int AS public_documents,
                COUNT(*) FILTER (WHERE visibility = 'private')::int AS private_documents
         FROM documents`
      ),
      query(
        `SELECT d.id, d.title, d.visibility, d.view_count, d.download_count, d.like_count, d.comment_count,
                u.display_name AS author_name
         FROM documents d
         JOIN users u ON u.id = d.owner_id
         ORDER BY (d.view_count + d.download_count * 2 + d.like_count * 3) DESC, d.created_at DESC
         LIMIT 5`
      ),
      query("SELECT COUNT(*) FILTER (WHERE status = 'pending')::int AS pending FROM reports"),
      query(
        `WITH days AS (
           SELECT generate_series((CURRENT_DATE - ($1::int - 1)), CURRENT_DATE, interval '1 day')::date AS day
         )
         SELECT to_char(days.day, 'YYYY-MM-DD') AS date,
                COALESCE(SUM(a.views), 0)::int AS pageviews
         FROM days
         LEFT JOIN analytics_daily a ON a.day = days.day
         GROUP BY days.day
         ORDER BY days.day`,
        [days]
      ),
      query(
        `SELECT path, SUM(views)::int AS views
         FROM analytics_daily
         WHERE day >= CURRENT_DATE - ($1::int - 1)
         GROUP BY path
         ORDER BY views DESC, path ASC
         LIMIT 8`,
        [days]
      ),
      query(
        `SELECT device, SUM(views)::int AS views
         FROM analytics_daily
         WHERE day >= CURRENT_DATE - ($1::int - 1)
         GROUP BY device
         ORDER BY views DESC`,
        [days]
      ),
      query(
        `SELECT referrer_host AS host, SUM(views)::int AS views
         FROM analytics_daily
         WHERE day >= CURRENT_DATE - ($1::int - 1)
           AND referrer_host <> ''
         GROUP BY referrer_host
         ORDER BY views DESC
         LIMIT 8`,
        [days]
      )
    ]);

    const series = seriesRes.rows.map((row) => ({
      date: row.date,
      users: Number(row.users),
      documents: Number(row.documents),
      downloads: Number(row.downloads),
      comments: Number(row.comments)
    }));
    const totals = series.reduce(
      (acc, row) => ({
        users: acc.users + row.users,
        documents: acc.documents + row.documents,
        downloads: acc.downloads + row.downloads,
        comments: acc.comments + row.comments
      }),
      { users: 0, documents: 0, downloads: 0, comments: 0 }
    );
    const storage = storageRes.rows[0];
    const audienceSeries = audienceSeriesRes.rows.map((row) => ({
      date: row.date,
      pageviews: Number(row.pageviews)
    }));

    res.json({
      analytics: {
        days,
        series,
        totals,
        audience: {
          totalPageviews: audienceSeries.reduce((sum, row) => sum + row.pageviews, 0),
          series: audienceSeries,
          topPages: topPagesRes.rows.map((row) => ({ path: row.path, views: Number(row.views) })),
          devices: audienceDevicesRes.rows.map((row) => ({ device: row.device, views: Number(row.views) })),
          referrers: audienceReferrersRes.rows.map((row) => ({ host: row.host, views: Number(row.views) }))
        },
        storage: {
          documents: Number(storage.documents),
          totalBytes: Number(storage.total_size),
          averageBytes: Number(storage.average_size),
          publicDocuments: Number(storage.public_documents),
          privateDocuments: Number(storage.private_documents)
        },
        pendingReports: Number(reportsRes.rows[0].pending),
        topDocuments: topDocsRes.rows
      }
    });
  } catch (err) {
    next(err);
  }
});

function csvCell(value) {
  const raw = Array.isArray(value) ? value.join(" | ") : value === null || value === undefined ? "" : String(value);
  const text = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${text.replace(/"/g, '""')}"`;
}

function buildCsv(headers, rows) {
  const lines = [headers.map(([, label]) => csvCell(label)).join(",")];
  for (const row of rows) {
    lines.push(headers.map(([key]) => csvCell(row[key])).join(","));
  }
  return `\uFEFF${lines.join("\r\n")}`;
}

const EXPORTS = {
  users: {
    filename: "utilisateurs",
    query: `SELECT id, email, display_name, role, credits, email_verified,
                   to_char(created_at, 'YYYY-MM-DD HH24:MI') AS created_at
            FROM users ORDER BY created_at DESC`,
    headers: [["id", "ID"], ["email", "E-mail"], ["display_name", "Nom"], ["role", "Rôle"], ["credits", "Crédits"], ["email_verified", "E-mail vérifié"], ["created_at", "Inscrit le"]]
  },
  documents: {
    filename: "documents",
    query: `SELECT d.id, d.title, u.display_name AS author_name, u.email AS author_email,
                   d.category, array_to_string(d.tags, ' | ') AS tags, d.visibility, d.size_bytes,
                   d.view_count, d.download_count, d.like_count, d.comment_count,
                   d.original_filename, to_char(d.created_at, 'YYYY-MM-DD HH24:MI') AS created_at
            FROM documents d JOIN users u ON u.id = d.owner_id
            ORDER BY d.created_at DESC`,
    headers: [["id", "ID"], ["title", "Titre"], ["author_name", "Auteur"], ["author_email", "E-mail auteur"], ["category", "Catégorie"], ["tags", "Tags"], ["visibility", "Visibilité"], ["size_bytes", "Taille (octets)"], ["view_count", "Vues"], ["download_count", "Téléchargements"], ["like_count", "Likes"], ["comment_count", "Commentaires"], ["original_filename", "Fichier"], ["created_at", "Ajouté le"]]
  },
  audit: {
    filename: "journal-audit",
    query: `SELECT to_char(a.created_at, 'YYYY-MM-DD HH24:MI') AS created_at,
                   u.display_name AS admin_name, u.email AS admin_email,
                   a.action, a.target_type, a.target_id, a.details::text AS details
            FROM admin_audit_log a LEFT JOIN users u ON u.id = a.admin_id
            ORDER BY a.created_at DESC`,
    headers: [["created_at", "Date"], ["admin_name", "Administrateur"], ["admin_email", "E-mail admin"], ["action", "Action"], ["target_type", "Type de cible"], ["target_id", "ID cible"], ["details", "Détails"]]
  }
};

router.get("/export/:type", async (req, res, next) => {
  try {
    const definition = EXPORTS[req.params.type];
    if (!definition) {
      return res.status(400).json({ error: { code: "INVALID_EXPORT", message: "Type d'export invalide" } });
    }
    const result = await query(definition.query);
    const csv = buildCsv(definition.headers, result.rows);
    const date = new Date().toISOString().slice(0, 10);
    await audit(req, "export.download", "export", null, { type: req.params.type, rows: result.rowCount });
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${definition.filename}-${date}.csv"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

// Get all users
router.get("/users", async (req, res, next) => {
  try {
    const users = await query(
      `SELECT u.id, u.email, u.display_name, u.email_verified, u.credits, u.role, u.created_at,
              COALESCE(up.total, 0)::int AS uploads,
              COALESCE(dl.total, 0)::int AS downloads
       FROM users u
       LEFT JOIN (SELECT owner_id, COUNT(*)::int AS total FROM documents GROUP BY owner_id) up ON up.owner_id = u.id
       LEFT JOIN (SELECT user_id, COUNT(*)::int AS total FROM downloads GROUP BY user_id) dl ON dl.user_id = u.id
       ORDER BY u.created_at DESC`
    );
    res.json({ users: users.rows });
  } catch (err) {
    next(err);
  }
});

// Update user role, credits or verification status
router.patch("/users/:id", async (req, res, next) => {
  try {
    if (!UUID_RE.test(req.params.id)) {
      return res.status(400).json({ error: { code: "INVALID_ID", message: "Identifiant utilisateur invalide" } });
    }
    const existing = await query("SELECT email, role FROM users WHERE id = $1", [req.params.id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Utilisateur introuvable" } });
    }

    const { role, credits, email_verified } = req.body;
    const displayName = req.body.display_name !== undefined ? normalizeName(req.body.display_name) : undefined;
    const email = req.body.email !== undefined ? normalizeEmail(req.body.email) : undefined;
    const isSelf = req.params.id.toLowerCase() === String(req.user.id).toLowerCase();
    const updates = [];
    const params = [];
    let idx = 1;
    let bumpTokenVersion = false;

    const fieldErrors = collectFieldErrors([
      ["display_name", displayName !== undefined && (displayName.length < 2 || displayName.length > 60), "Le nom doit contenir entre 2 et 60 caractères"],
      ["email", email !== undefined && !email, "L'adresse e-mail est requise"],
      ["email", email !== undefined && Boolean(email) && (email.length > 254 || !EMAIL_RE.test(email)), "Adresse e-mail invalide"],
      ["role", role !== undefined && !["user", "admin"].includes(role), "Rôle invalide"],
      ["role", role !== undefined && isSelf && role !== "admin", "Vous ne pouvez pas retirer votre propre rôle administrateur"],
      ["credits", credits !== undefined && (!Number.isInteger(credits) || credits < 0 || credits > 1000000), "Les crédits doivent être un entier entre 0 et 1 000 000"],
      ["email_verified", email_verified !== undefined && typeof email_verified !== "boolean", "Statut de vérification invalide"]
    ]);
    if (hasFieldErrors(fieldErrors)) return validationError(res, fieldErrors);

    if (displayName !== undefined) {
      updates.push(`display_name = $${idx++}`);
      params.push(displayName);
    }

    if (email !== undefined) {
      if (email !== existing.rows[0].email) {
        const exists = await query("SELECT id FROM users WHERE email = $1 AND id <> $2", [email, req.params.id]);
        if (exists.rows.length > 0) {
          return validationError(res, { email: "Cet e-mail est déjà utilisé" }, { code: "EMAIL_EXISTS" });
        }
        updates.push(`email = $${idx++}`);
        params.push(email);
        bumpTokenVersion = true;
      }
    }

    if (role !== undefined) {
      if (role !== existing.rows[0].role) {
        updates.push(`role = $${idx++}`);
        params.push(role);
        bumpTokenVersion = true;
      }
    }

    if (credits !== undefined) {
      updates.push(`credits = $${idx++}`);
      params.push(credits);
    }

    if (email_verified !== undefined) {
      updates.push(`email_verified = $${idx++}`);
      params.push(email_verified);
    }

    if (bumpTokenVersion) {
      updates.push("token_version = token_version + 1");
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: { code: "NO_CHANGES", message: "Aucune modification fournie" } });
    }

    params.push(req.params.id);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      let previousCredits = null;
      if (credits !== undefined) {
        const previous = await client.query("SELECT credits FROM users WHERE id = $1 FOR UPDATE", [req.params.id]);
        if (previous.rows.length === 0) {
          await client.query("ROLLBACK");
          return res.status(404).json({ error: { code: "NOT_FOUND", message: "Utilisateur introuvable" } });
        }
        previousCredits = previous.rows[0].credits;
      }
      const result = await client.query(
        `UPDATE users SET ${updates.join(", ")} WHERE id = $${idx}
         RETURNING id, email, display_name, email_verified, role, credits, created_at`,
        params
      );
      if (result.rows.length === 0) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: { code: "NOT_FOUND", message: "Utilisateur introuvable" } });
      }
      if (credits !== undefined && credits !== previousCredits) {
        await client.query(
          "INSERT INTO credit_transactions (user_id, delta, reason) VALUES ($1,$2,'admin')",
          [req.params.id, credits - previousCredits]
        );
      }
      await client.query("COMMIT");
      await audit(req, "user.update", "user", result.rows[0].id, { display_name: displayName, email, role, credits, email_verified });
      res.json({ user: result.rows[0] });
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    if (err.code === "23505") {
      return validationError(res, { email: "Cet e-mail est déjà utilisé" }, { code: "EMAIL_EXISTS" });
    }
    next(err);
  }
});

// Delete a user and their documents
router.delete("/users/:id", async (req, res, next) => {
  try {
    if (!UUID_RE.test(req.params.id)) {
      return res.status(400).json({ error: { code: "INVALID_ID", message: "Identifiant utilisateur invalide" } });
    }
    if (req.params.id.toLowerCase() === String(req.user.id).toLowerCase()) {
      return res.status(400).json({ error: { code: "SELF_DELETE", message: "Vous ne pouvez pas supprimer votre propre compte" } });
    }
    const userRes = await query("SELECT id, display_name, avatar_public_id FROM users WHERE id = $1", [req.params.id]);
    if (userRes.rows.length === 0) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Utilisateur introuvable" } });
    }
    const docsRes = await query("SELECT cloudinary_public_id, preview_public_id FROM documents WHERE owner_id = $1", [req.params.id]);
    await Promise.allSettled(
      docsRes.rows.flatMap((doc) => [deleteRaw(doc.cloudinary_public_id), deletePreview(doc.preview_public_id)])
    );
    await deleteAvatar(userRes.rows[0].avatar_public_id);
    await query("DELETE FROM users WHERE id = $1", [req.params.id]);
    await audit(req, "user.delete", "user", req.params.id, { display_name: userRes.rows[0].display_name });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Get all documents
router.get("/documents", async (req, res, next) => {
  try {
    const docs = await query(`
      SELECT d.id, d.title, d.description, d.category, d.tags, d.visibility, d.original_filename, d.mime_type, d.price, d.seller_whatsapp,
             d.size_bytes, d.view_count, d.download_count, d.like_count, d.comment_count,
             d.created_at, d.cloudinary_public_id, d.preview_public_id, d.featured_until, d.featured_at,
             u.display_name as author_name, u.id as owner_id
      FROM documents d
      JOIN users u ON u.id = d.owner_id
      ORDER BY d.created_at DESC
    `);
    const rows = docs.rows.map((row) => {
      let thumbnail = null;
      try {
        thumbnail = getDocumentThumbnailUrl(row.cloudinary_public_id, row.mime_type, row.preview_public_id);
      } catch {
        thumbnail = null;
      }
      const { cloudinary_public_id, preview_public_id, ...doc } = row;
      return { ...doc, thumbnail };
    });
    res.json({ documents: rows });
  } catch (err) {
    next(err);
  }
});

// Audit log
router.get("/audit", async (req, res, next) => {
  try {
    const page = Math.min(Math.max(1, Number(req.query.page) || 1), 10000);
    const limit = Math.min(Math.max(1, Number(req.query.limit) || 30), 100);
    const offset = (page - 1) * limit;
    const action = req.query.action ? String(req.query.action).slice(0, 80) : null;
    const [listRes, countRes] = await Promise.all([
      query(
        `SELECT a.id, a.action, a.target_type, a.target_id, a.details, a.created_at,
                u.display_name AS admin_name, u.email AS admin_email
         FROM admin_audit_log a
         LEFT JOIN users u ON u.id = a.admin_id
         WHERE ($1::text IS NULL OR a.action = $1)
         ORDER BY a.created_at DESC
         LIMIT $2 OFFSET $3`,
        [action, limit, offset]
      ),
      query(
        "SELECT COUNT(*)::int AS total FROM admin_audit_log WHERE ($1::text IS NULL OR action = $1)",
        [action]
      )
    ]);
    res.json({ entries: listRes.rows, total: countRes.rows[0].total, page, limit });
  } catch (err) {
    next(err);
  }
});

// Journal d'accès sensible (les identifiants/IP/jetons y sont déjà hachés)
router.get("/access-logs", async (req, res, next) => {
  try {
    const page = Math.min(Math.max(1, Number(req.query.page) || 1), 10000);
    const limit = Math.min(Math.max(1, Number(req.query.limit) || 30), 100);
    const offset = (page - 1) * limit;
    const action = req.query.action ? String(req.query.action).slice(0, 80) : null;
    const documentId = UUID_RE.test(String(req.query.documentId || "")) ? String(req.query.documentId) : null;
    const userId = UUID_RE.test(String(req.query.userId || "")) ? String(req.query.userId) : null;
    const where = "WHERE ($1::text IS NULL OR l.action = $1) AND ($2::uuid IS NULL OR l.document_id = $2::uuid) AND ($3::uuid IS NULL OR l.user_id = $3::uuid)";
    const params = [action, documentId, userId];
    const [listRes, countRes] = await Promise.all([
      query(
        `SELECT l.id, l.user_id, l.action, l.document_id, l.share_token_hash, l.ip_hash, l.user_agent, l.meta, l.created_at,
                u.display_name AS user_name
         FROM access_logs l
         LEFT JOIN users u ON u.id = l.user_id
         ${where}
         ORDER BY l.created_at DESC
         LIMIT $4 OFFSET $5`,
        [...params, limit, offset]
      ),
      query(`SELECT COUNT(*)::int AS total FROM access_logs l ${where}`, params)
    ]);
    res.json({ entries: listRes.rows, total: countRes.rows[0].total, page, limit });
  } catch (err) {
    next(err);
  }
});

function parseDocumentIds(value) {
  if (!Array.isArray(value)) return null;
  const ids = [...new Set(value.map((id) => String(id).trim().toLowerCase()))];
  if (ids.length === 0 || ids.length > 100) return null;
  if (ids.some((id) => !UUID_RE.test(id))) return null;
  return ids;
}

router.post("/documents/bulk-delete", async (req, res, next) => {
  try {
    const ids = parseDocumentIds(req.body.ids);
    if (!ids) {
      return res.status(400).json({ error: { code: "INVALID_IDS", message: "Sélectionnez entre 1 et 100 documents valides" } });
    }
    const docsRes = await query(
      "SELECT id, title, cloudinary_public_id, preview_public_id FROM documents WHERE id = ANY($1::uuid[])",
      [ids]
    );
    if (docsRes.rows.length === 0) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Aucun document trouvé" } });
    }
    await Promise.allSettled(
      docsRes.rows.flatMap((doc) => [deleteRaw(doc.cloudinary_public_id), deletePreview(doc.preview_public_id)])
    );
    const deleted = await query("DELETE FROM documents WHERE id = ANY($1::uuid[]) RETURNING id", [ids]);
    await audit(req, "document.bulk_delete", "document", null, {
      count: deleted.rowCount,
      titles: docsRes.rows.map((doc) => doc.title).slice(0, 20)
    });
    res.json({ ok: true, deleted: deleted.rowCount });
  } catch (err) {
    next(err);
  }
});

router.post("/documents/bulk-visibility", async (req, res, next) => {
  try {
    const ids = parseDocumentIds(req.body.ids);
    const visibility = String(req.body.visibility || "");
    if (!ids) {
      return res.status(400).json({ error: { code: "INVALID_IDS", message: "Sélectionnez entre 1 et 100 documents valides" } });
    }
    if (!["public", "private"].includes(visibility)) {
      return res.status(400).json({ error: { code: "INVALID_VISIBILITY", message: "Visibilité invalide" } });
    }
    // Un document privé appartient à son auteur : l'administration ne peut pas
    // le rendre public. Elle peut uniquement masquer un document public.
    if (visibility === "public") {
      const privateRes = await query(
        "SELECT id FROM documents WHERE id = ANY($1::uuid[]) AND visibility = 'private'",
        [ids]
      );
      if (privateRes.rows.length > 0) {
        return res.status(409).json({
          error: {
            code: "PRIVATE_DOCUMENT_LOCKED",
            message: "Un document privé ne peut pas être rendu public par un administrateur.",
            ids: privateRes.rows.map((row) => row.id)
          }
        });
      }
    }
    const result = await query(
      `UPDATE documents
       SET visibility = $1,
           share_enabled = CASE WHEN visibility <> $1 THEN false ELSE share_enabled END,
           share_version = CASE WHEN visibility <> $1 THEN share_version + 1 ELSE share_version END
       WHERE id = ANY($2::uuid[])
       RETURNING id`,
      [visibility, ids]
    );
    await audit(req, "document.bulk_visibility", "document", null, { count: result.rowCount, visibility });
    res.json({ ok: true, updated: result.rowCount });
  } catch (err) {
    next(err);
  }
});

// Delete any document
router.delete("/documents/:id", async (req, res, next) => {
  try {
    if (!UUID_RE.test(req.params.id)) {
      return res.status(400).json({ error: { code: "INVALID_ID", message: "Identifiant document invalide" } });
    }
    const docRes = await query("SELECT cloudinary_public_id, preview_public_id FROM documents WHERE id = $1", [req.params.id]);
    if (docRes.rows.length === 0) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    }
    await deleteRaw(docRes.rows[0].cloudinary_public_id);
    await deletePreview(docRes.rows[0].preview_public_id);
    await query("DELETE FROM documents WHERE id = $1", [req.params.id]);
    await audit(req, "document.delete", "document", req.params.id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});


// Mise en avant d'un document (offre payante côté vendeur, réglable ici).
router.patch("/documents/:id/feature", async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    if (!UUID_RE.test(req.params.id)) {
      return res.status(400).json({ error: { code: "INVALID_ID", message: "Identifiant document invalide" } });
    }
    const featured = Boolean(req.body?.featured);
    const days = Math.min(Math.max(1, Number(req.body?.days) || 30), 365);
    const result = await query(
      `UPDATE documents
       SET featured_until = CASE WHEN $2 THEN now() + ($3::int * interval '1 day') ELSE NULL END,
           featured_at = CASE WHEN $2 THEN COALESCE(featured_at, now()) ELSE NULL END
       WHERE id = $1
       RETURNING id, title, featured_until, featured_at`,
      [req.params.id, featured, days]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Document introuvable" } });
    }
    await audit(req, featured ? "document.feature" : "document.unfeature", "document", req.params.id, { days });
    res.json({ document: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// Reports / moderation
router.get("/reports", async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    const status = req.query.status ? String(req.query.status) : null;
    if (status && !["pending", "resolved", "dismissed"].includes(status)) {
      return res.status(400).json({ error: { code: "INVALID_STATUS", message: "Statut de signalement invalide" } });
    }
    const result = await query(
      `SELECT r.id, r.reason, r.details, r.status, r.created_at, r.resolved_at,
              r.document_id, r.comment_id, cd.id AS comment_document_id,
              reporter.display_name AS reporter_name, reporter.email AS reporter_email,
              COALESCE(d.title, cd.title) AS document_title,
              d.owner_id AS document_owner_id,
              c.content AS comment_content, c.user_id AS comment_author_id,
              cu.display_name AS comment_author_name
       FROM reports r
       JOIN users reporter ON reporter.id = r.reporter_id
       LEFT JOIN documents d ON d.id = r.document_id
       LEFT JOIN comments c ON c.id = r.comment_id
       LEFT JOIN documents cd ON cd.id = c.document_id
       LEFT JOIN users cu ON cu.id = c.user_id
       WHERE ($1::text IS NULL OR r.status = $1)
       ORDER BY r.created_at DESC
       LIMIT 200`,
      [status]
    );
    res.json({ reports: result.rows });
  } catch (err) {
    next(err);
  }
});

router.patch("/reports/:id", async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    if (!UUID_RE.test(req.params.id)) {
      return res.status(400).json({ error: { code: "INVALID_ID", message: "Identifiant signalement invalide" } });
    }
    const status = String(req.body.status || "");
    if (!["pending", "resolved", "dismissed"].includes(status)) {
      return validationError(res, { status: "Statut de signalement invalide" }, { code: "INVALID_STATUS" });
    }
    const result = await query(
      `UPDATE reports
       SET status = $1,
           resolved_at = CASE WHEN $1 = 'pending' THEN NULL ELSE now() END,
           resolved_by = CASE WHEN $1 = 'pending' THEN NULL ELSE $2::uuid END
       WHERE id = $3
       RETURNING id, status, resolved_at`,
      [status, req.user.id, req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Signalement introuvable" } });
    }
    notifyReportUpdate({ reportId: result.rows[0].id }).catch((err) => {
      console.error("Échec de la notification de signalement:", err.message);
    });
    await audit(req, "report.update", "report", result.rows[0].id, { status });
    res.json({ report: result.rows[0] });
  } catch (err) {
    next(err);
  }
});



router.post("/broadcast", uploadAttachmentsMultiple("attachments", 10), async (req, res, next) => {
  try {
    const subject = String(req.body.subject || "").replace(/[\r\n]+/g, " ").trim();
    const message = String(req.body.message || "").trim();
    const fieldErrors = collectFieldErrors([
      ["subject", !subject, "L'objet est requis"],
      ["subject", Boolean(subject) && subject.length > 120, "L'objet ne doit pas dépasser 120 caractères"],
      ["message", !message, "Le message est requis"],
      ["message", Boolean(message) && message.length > 10000, "Le message ne doit pas dépasser 10 000 caractères"]
    ]);
    if (hasFieldErrors(fieldErrors)) return validationError(res, fieldErrors);
    const files = Array.isArray(req.files) ? req.files : [];
    const totalSize = files.reduce((sum, file) => sum + (file.size || 0), 0);
    if (totalSize > 15 * 1024 * 1024) {
      return res.status(413).json({ error: { code: "ATTACHMENTS_TOO_LARGE", message: "Pièces jointes trop volumineuses (max 15 Mo au total)" } });
    }
    const attachments = files.map((file) => ({
      filename: file.originalname,
      content: file.buffer,
      contentType: file.mimetype
    }));
    const usersRes = await query(
      "SELECT id, email, display_name FROM users WHERE email_verified = true ORDER BY created_at ASC"
    );
    const recipients = usersRes.rows;
    if (recipients.length === 0) {
      return res.json({ ok: true, sent: 0, failed: 0, total: 0 });
    }

    const storedAttachments = await Promise.all(files.map(async (file) => {
      const uploaded = await uploadAttachment(file.buffer, file.originalname, file.mimetype);
      return {
        public_id: uploaded.public_id,
        filename: file.originalname,
        mime_type: file.mimetype,
        size: file.size || file.buffer.length,
        resource_type: uploaded.resource_type || (String(file.mimetype || "").startsWith("image/") ? "image" : "raw")
      };
    }));

    const siteUrl = String(config.frontendUrl || "").replace(/\/+$/, "");
    const brand = "Archivia";
    const safeSubject = escapeHtml(subject);
    const safeMessage = escapeHtml(message).replace(/\r?\n/g, "<br>");
    const html = `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#111827;"><h2>${safeSubject}</h2><p>${safeMessage}</p><hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;"><p style="color:#6b7280;font-size:13px;">— L'équipe ${escapeHtml(brand)}<br><a href="${escapeHtml(siteUrl)}">${escapeHtml(siteUrl)}</a></p></div>`;
    const text = `${message}\n\n— L'équipe ${brand}\n${siteUrl}`;
    const SEND_CONCURRENCY = 5;
    let cursor = 0;
    let sent = 0;
    let failed = 0;

    const worker = async () => {
      while (cursor < recipients.length) {
        const recipient = recipients[cursor++];
        try {
          await createNotification({
            userId: recipient.id,
            type: "admin_broadcast",
            title: subject,
            message,
            link: "/",
            attachments: storedAttachments,
            messageMaxLength: 10000,
            preserveMessageWhitespace: true
          });
          await sendEmail({
            to: recipient.email,
            toName: recipient.display_name,
            subject,
            html,
            text,
            attachments
          });
          sent++;
        } catch (err) {
          failed++;
          console.error(`Échec de l'envoi broadcast à ${recipient.email}:`, err.message);
        }
      }
    };

    await Promise.all(Array.from({ length: Math.min(SEND_CONCURRENCY, recipients.length) }, worker));

    await audit(req, "broadcast.send", "broadcast", null, {
      subject,
      recipients: recipients.length,
      sent,
      failed,
      attachments: files.map((file) => file.originalname)
    });

    res.json({ ok: true, sent, failed, total: recipients.length });
  } catch (err) {
    next(err);
  }
});

router.get("/sellers", async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    const result = await query(
      `SELECT sp.user_id, sp.status, sp.msisdn, sp.network, sp.country, sp.kyc_status,
              sp.verified_badge, sp.badge_granted_at, sp.approved_at, sp.created_at, sp.updated_at,
              u.email, u.display_name
       FROM seller_profiles sp
       JOIN users u ON u.id = sp.user_id
       ORDER BY sp.created_at DESC`
    );
    res.json({ sellers: result.rows });
  } catch (err) {
    next(err);
  }
});

router.patch("/sellers/:id", async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    if (!UUID_RE.test(req.params.id)) {
      return res.status(400).json({ error: { code: "INVALID_ID", message: "Identifiant invalide" } });
    }
    const status = String(req.body?.status || "").trim().toLowerCase();
    if (!["approved", "rejected", "pending"].includes(status)) {
      return validationError(res, { status: "Statut invalide" }, { code: "INVALID_STATUS" });
    }
    if (req.body?.verifiedBadge !== undefined && typeof req.body.verifiedBadge !== "boolean") {
      return validationError(res, { verifiedBadge: "Valeur invalide" }, { code: "INVALID_BADGE" });
    }
    const badge = req.body?.verifiedBadge;
    const result = await query(
      `UPDATE seller_profiles
       SET status = $2,
           approved_at = CASE WHEN $2 = 'approved' THEN now() ELSE approved_at END,
           verified_badge = COALESCE($3, verified_badge),
           badge_granted_at = CASE
             WHEN $3 = true THEN COALESCE(badge_granted_at, now())
             WHEN $3 = false THEN NULL
             ELSE badge_granted_at
           END,
           updated_at = now()
       WHERE user_id = $1
       RETURNING user_id, status, msisdn, network, country, kyc_status, verified_badge, badge_granted_at, approved_at, created_at, updated_at`,
      [req.params.id, status, badge === undefined ? null : badge]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Vendeur introuvable" } });
    }
    // Le type de compte suit la décision réelle : un vendeur approuvé (ou en
    // cours de validation) est un compte vendeur ; un dossier refusé repasse
    // en compte lecteur.
    const nextAccountType = status === "rejected" ? "user" : "seller";
    await query("UPDATE users SET account_type = $2 WHERE id = $1 AND account_type <> $2", [req.params.id, nextAccountType]);
    await audit(req, "seller.update", "seller", result.rows[0].user_id, { status, verifiedBadge: badge });
    res.json({ seller: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.get("/seller-payouts", async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    const settings = await getSettings();
    const result = await query(
      `SELECT sp.id, sp.seller_id, sp.amount, sp.status, sp.failure_reason, sp.created_at, sp.paid_at,
              u.email, u.display_name, u.credits,
              COALESCE(ledger.balance, 0) AS ledger_balance,
              COALESCE(ledger.available_ledger, 0) AS available_ledger,
              COALESCE(reserved.reserved, 0) AS reserved_balance,
              COALESCE(reserved.active_count, 0)::int AS active_payouts,
              spx.verified_badge
       FROM seller_payouts sp
       JOIN users u ON u.id = sp.seller_id
       LEFT JOIN seller_profiles spx ON spx.user_id = sp.seller_id
       LEFT JOIN LATERAL (
         SELECT
           SUM(CASE WHEN entry_type = 'credit' THEN amount ELSE -amount END) AS balance,
           SUM(CASE
                 WHEN entry_type = 'credit' AND (available_at IS NULL OR available_at <= now()) THEN amount
                 WHEN entry_type = 'debit' THEN -amount
                 ELSE 0
               END) AS available_ledger
         FROM seller_ledger
         WHERE seller_id = sp.seller_id
       ) ledger ON true
       LEFT JOIN LATERAL (
         SELECT SUM(amount) AS reserved, COUNT(*) AS active_count
         FROM seller_payouts p2
         WHERE p2.seller_id = sp.seller_id
           AND p2.status = ANY(ARRAY['requested','approved','processing']::text[])
           AND p2.id <> sp.id
       ) reserved ON true
       ORDER BY sp.created_at DESC`
    );
    res.json({
      payouts: result.rows,
      commissionRate: settings.commissionRate,
      payoutDelayHours: settings.payoutDelayHours,
      saspayFeeMode: config.saspay.defaultFeeMode
    });
  } catch (err) {
    next(err);
  }
});

// Synthèse financière : commission encaissée, frais SasPay et marge nette
// réelle selon le mode de frais (ADD_ON = frais payés par l'acheteur,
// DEDUCTED = frais déduits des encaissements de la plateforme).
router.get("/finance", async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    const settings = await getSettings();
    const [salesRes, payoutRes] = await Promise.all([
      query(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'approved')::int AS sales_count,
           COALESCE(SUM(amount_xof) FILTER (WHERE status = 'approved'), 0) AS gross,
           COALESCE(SUM(platform_fee_xof) FILTER (WHERE status = 'approved'), 0) AS platform_fees,
           COALESCE(SUM(seller_share_xof) FILTER (WHERE status = 'approved'), 0) AS seller_shares,
           COALESCE(SUM(fee_amount) FILTER (WHERE status = 'approved'), 0) AS provider_fees,
           COALESCE(SUM(charged_amount) FILTER (WHERE status = 'approved'), 0) AS charged,
           COALESCE(SUM(net_amount) FILTER (WHERE status = 'approved'), 0) AS net_received,
           COUNT(*) FILTER (WHERE status = 'approved' AND COALESCE(fee_charge_mode, $1) = 'DEDUCTED')::int AS deducted_count,
           COUNT(*) FILTER (WHERE status = 'approved' AND COALESCE(fee_charge_mode, $1) = 'ADD_ON')::int AS addon_count,
           -- Marge nette réelle : sous DEDUCTED, les frais prestataire rognent la commission.
           COALESCE(SUM(
             CASE
               WHEN COALESCE(fee_charge_mode, $1) = 'DEDUCTED' THEN platform_fee_xof - fee_amount
               ELSE platform_fee_xof
             END
           ) FILTER (WHERE status = 'approved'), 0) AS net_margin
         FROM document_orders`,
        [config.saspay.defaultFeeMode]
      ),
      query(
        `SELECT COALESCE(SUM(amount) FILTER (WHERE status = 'paid'), 0) AS payouts_paid,
                COUNT(*) FILTER (WHERE status IN ('requested','approved','processing'))::int AS payouts_active,
                COALESCE(SUM(amount) FILTER (WHERE status IN ('requested','approved','processing')), 0) AS payouts_reserved
         FROM seller_payouts`
      )
    ]);
    const sales = salesRes.rows[0];
    const payouts = payoutRes.rows[0];
    const providerFees = Number(sales.provider_fees) || 0;
    const platformFees = Number(sales.platform_fees) || 0;
    const feeMode = config.saspay.defaultFeeMode;
    const netMargin = Number(sales.net_margin) || 0;
    res.json({
      saspayFeeMode: feeMode,
      commissionRate: settings.commissionRate,
      payoutDelayHours: settings.payoutDelayHours,
      salesCount: Number(sales.sales_count) || 0,
      gross: Number(sales.gross) || 0,
      platformFees,
      sellerShares: Number(sales.seller_shares) || 0,
      providerFees,
      charged: Number(sales.charged) || 0,
      netReceived: Number(sales.net_received) || 0,
      netMargin: Number(netMargin.toFixed(2)),
      deductedOrders: Number(sales.deducted_count) || 0,
      addOnOrders: Number(sales.addon_count) || 0,
      payoutsPaid: Number(payouts.payouts_paid) || 0,
      payoutsActive: Number(payouts.payouts_active) || 0,
      payoutsReserved: Number(payouts.payouts_reserved) || 0
    });
  } catch (err) {
    next(err);
  }
});

router.patch("/seller-payouts/:id", async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    if (!UUID_RE.test(req.params.id)) {
      return res.status(400).json({ error: { code: "INVALID_ID", message: "Identifiant invalide" } });
    }
    const status = String(req.body?.status || "").trim().toLowerCase();
    if (!["approved", "cancelled"].includes(status)) {
      return validationError(res, { status: "Statut invalide" }, { code: "INVALID_STATUS" });
    }

    const payoutRes = await query("SELECT * FROM seller_payouts WHERE id = $1", [req.params.id]);
    if (payoutRes.rows.length === 0) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Retrait introuvable" } });
    }
    const payout = payoutRes.rows[0];
    if (payout.status !== "requested" && payout.status !== "approved") {
      return res.status(409).json({ error: { code: "INVALID_STATUS", message: "Ce retrait ne peut plus être modifié" } });
    }

    if (status === "cancelled") {
      const result = await query(
        "UPDATE seller_payouts SET status = 'cancelled' WHERE id = $1 RETURNING *",
        [req.params.id]
      );
      await audit(req, "seller_payout.cancel", "seller_payout", payout.id, { amount: payout.amount });
      notifyPayoutStatus(payout.seller_id, "cancelled", payout.amount);
      return res.json({ payout: result.rows[0] });
    }

    const profileRes = await query("SELECT * FROM seller_profiles WHERE user_id = $1", [payout.seller_id]);
    const profile = profileRes.rows[0];
    if (!profile || !profile.msisdn || !profile.network) {
      return res.status(400).json({ error: { code: "MISSING_PAYOUT_DETAILS", message: "Coordonnées de retrait manquantes" } });
    }

    // Dernier garde-fou avant le versement : on revérifie le solde du vendeur
    // et on passe le retrait en traitement dans la même transaction, en
    // verrouillant la ligne utilisateur. Une nouvelle demande concurrente est
    // ainsi sérialisée et ne peut pas réserver les mêmes fonds.
    const fundsClient = await pool.connect();
    let funded = false;
    try {
      await fundsClient.query("BEGIN");
      await fundsClient.query("SELECT id FROM users WHERE id = $1 FOR UPDATE", [payout.seller_id]);
      const fundsRes = await fundsClient.query(
        `SELECT
           COALESCE((SELECT SUM(CASE
                                 WHEN entry_type = 'credit' AND (available_at IS NULL OR available_at <= now()) THEN amount
                                 WHEN entry_type = 'debit' THEN -amount
                                 ELSE 0
                               END)
                     FROM seller_ledger WHERE seller_id = $1), 0)
           - COALESCE((SELECT SUM(amount) FROM seller_payouts
                       WHERE seller_id = $1 AND id <> $2
                         AND status IN ('requested','approved','processing')), 0) AS available`,
        [payout.seller_id, payout.id]
      );
      funded = Number(fundsRes.rows[0]?.available || 0) >= Number(payout.amount);
      if (funded) {
        await fundsClient.query("UPDATE seller_payouts SET status = 'processing' WHERE id = $1", [req.params.id]);
      } else {
        await fundsClient.query(
          "UPDATE seller_payouts SET status = 'cancelled', failure_reason = $2 WHERE id = $1",
          [req.params.id, "Solde insuffisant"]
        );
      }
      await fundsClient.query("COMMIT");
    } catch (err) {
      await fundsClient.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      fundsClient.release();
    }

    if (!funded) {
      await audit(req, "seller_payout.cancel", "seller_payout", payout.id, { amount: payout.amount, reason: "insufficient_balance" });
      notifyPayoutStatus(payout.seller_id, "cancelled", payout.amount, "Solde insuffisant");
      return res.status(409).json({
        error: { code: "INSUFFICIENT_BALANCE", message: "Solde insuffisant pour ce retrait : il a été annulé" }
      });
    }

    try {
      const payoutResult = await createPayout({
        amount: payout.amount,
        currency: "XOF",
        country: profile.country || "TG",
        customer: {
          email: null,
          first_name: "Vendeur",
          last_name: "Archivia",
          phone: profile.msisdn
        },
        method: profile.network,
        recipient: { msisdn: profile.msisdn },
        idempotencyKey: payout.idempotency_key
      });
      await query("UPDATE seller_payouts SET provider_payout_id = $2 WHERE id = $1", [req.params.id, payoutResult.payoutId]);

      const verified = await verifyPayout(payoutResult.payoutId);
      if (verified?.status === "SUCCESS") {
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          await client.query(
            "INSERT INTO seller_ledger (seller_id, payout_id, amount, entry_type) VALUES ($1,$2,$3,'debit')",
            [payout.seller_id, payout.id, payout.amount]
          );
          await client.query(
            "UPDATE seller_payouts SET status = 'paid', paid_at = now() WHERE id = $1",
            [req.params.id]
          );
          await client.query("COMMIT");
          notifyPayoutStatus(payout.seller_id, "paid", payout.amount);
        } catch (err) {
          await client.query("ROLLBACK");
          throw err;
        } finally {
          client.release();
        }
      } else {
        await query(
          "UPDATE seller_payouts SET status = 'failed', failure_reason = $2 WHERE id = $1",
          [req.params.id, verified?.status || "UNKNOWN"]
        );
        notifyPayoutStatus(payout.seller_id, "failed", payout.amount, verified?.status || "Statut inconnu");
      }
    } catch (err) {
      await query(
        "UPDATE seller_payouts SET status = 'failed', failure_reason = $2 WHERE id = $1",
        [req.params.id, err.message || "Erreur SasPay"]
      );
      notifyPayoutStatus(payout.seller_id, "failed", payout.amount, err.message || "Erreur SasPay");
    }

    const updated = await query("SELECT * FROM seller_payouts WHERE id = $1", [req.params.id]);
    await audit(req, "seller_payout.process", "seller_payout", payout.id, { amount: payout.amount, status: updated.rows[0]?.status });
    res.json({ payout: updated.rows[0] });
  } catch (err) {
    next(err);
  }
});

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));
}

export default router;
