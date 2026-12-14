import express from "express";
import { ensureFeatureSchema, pool, query } from "../config/db.js";
import { config } from "../config/env.js";
import { authRequired, requireVerified } from "../middlewares/auth.js";
import { payoutLimiter, sellerApplyLimiter } from "../middlewares/rateLimit.js";
import { honeypot, verifyTurnstile } from "../middlewares/spam.js";
import { collectFieldErrors, hasFieldErrors, validationError } from "../utils/validation.js";
import { getSettings } from "../services/settings.service.js";

const router = express.Router();

// Un retrait est "engagé" dès sa demande : le montant reste réservé tant que
// l'admin ne l'a pas payé ou annulé. Il ne peut donc pas être redemandé.
const ACTIVE_PAYOUT_STATUSES = ["requested", "approved", "processing"];

// `balance` = total gagné moins retraits payés. `available_ledger` exclut les
// ventes encore dans le délai de sécurité (available_at dans le futur).
const BALANCE_SQL = `SELECT
    COALESCE(SUM(CASE WHEN entry_type = 'credit' THEN amount ELSE -amount END), 0) AS balance,
    COALESCE(SUM(
      CASE
        WHEN entry_type = 'credit' AND (available_at IS NULL OR available_at <= now()) THEN amount
        WHEN entry_type = 'debit' THEN -amount
        ELSE 0
      END
    ), 0) AS available_ledger
  FROM seller_ledger
  WHERE seller_id = $1`;

function reservedSql(excludePayoutId = false) {
  const exclude = excludePayoutId ? " AND id <> $3" : "";
  return `SELECT COALESCE(SUM(amount), 0) AS reserved
    FROM seller_payouts
    WHERE seller_id = $1 AND status = ANY($2::text[])${exclude}`;
}

async function loadFunds(run, sellerId, excludePayoutId = null) {
  const balanceRes = await run(BALANCE_SQL, [sellerId]);
  const reservedRes = await run(
    reservedSql(Boolean(excludePayoutId)),
    excludePayoutId
      ? [sellerId, ACTIVE_PAYOUT_STATUSES, excludePayoutId]
      : [sellerId, ACTIVE_PAYOUT_STATUSES]
  );
  const balance = Number(balanceRes.rows[0]?.balance || 0);
  const availableLedger = Number(balanceRes.rows[0]?.available_ledger || 0);
  const reserved = Number(reservedRes.rows[0]?.reserved || 0);
  return {
    balance,
    availableLedger,
    reserved,
    pendingClearance: Math.max(0, Number((balance - availableLedger).toFixed(2))),
    available: Math.max(0, Number((availableLedger - reserved).toFixed(2)))
  };
}

function normalizePhone(value) {
  const phone = String(value || "").replace(/[\s().-]/g, "");
  return /^\+?\d{8,15}$/.test(phone) ? phone : null;
}

router.get("/me", authRequired, async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    const result = await query(
      `SELECT user_id, status, msisdn, network, country, kyc_status, verified_badge, badge_granted_at, approved_at, created_at, updated_at
       FROM seller_profiles
       WHERE user_id = $1`,
      [req.user.id]
    );
    res.json({ seller: result.rows[0] || null });
  } catch (err) {
    next(err);
  }
});

router.post("/apply", authRequired, requireVerified, sellerApplyLimiter, honeypot, verifyTurnstile, async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    const network = String(req.body?.network || "").trim().toLowerCase();
    const msisdn = normalizePhone(req.body?.msisdn);
    const country = String(req.body?.country || "TG").trim().toUpperCase();
    const fieldErrors = collectFieldErrors([
      ["network", !["togocel", "moov_tg"].includes(network), "Choisissez un réseau valide"],
      ["msisdn", !msisdn, "Numéro de retrait invalide (8 à 15 chiffres)"],
      ["country", !/^[A-Z]{2}$/.test(country), "Pays invalide"]
    ]);
    if (hasFieldErrors(fieldErrors)) return validationError(res, fieldErrors);

    const existing = await query("SELECT user_id, status FROM seller_profiles WHERE user_id = $1", [req.user.id]);
    if (existing.rows.length > 0 && existing.rows[0].status !== "rejected") {
      return res.status(409).json({ error: { code: "ALREADY_APPLIED", message: "Demande déjà envoyée" }, seller: existing.rows[0] });
    }

    const result = await query(
      `INSERT INTO seller_profiles (user_id, status, msisdn, network, country, kyc_status)
       VALUES ($1, 'pending', $2, $3, $4, 'none')
       ON CONFLICT (user_id) DO UPDATE
       SET status = 'pending',
           msisdn = EXCLUDED.msisdn,
           network = EXCLUDED.network,
           country = EXCLUDED.country,
           kyc_status = 'none',
           approved_at = NULL,
           updated_at = now()
       RETURNING user_id, status, msisdn, network, country, kyc_status, approved_at, created_at, updated_at`,
      [req.user.id, msisdn, network, country]
    );
    // Une demande vendeur, même en attente, transforme le compte déclaré en
    // compte vendeur : le profil public restera « simple auteur » tant que
    // l'administration n'a pas approuvé la demande.
    await query("UPDATE users SET account_type = 'seller' WHERE id = $1 AND account_type <> 'seller'", [req.user.id]);
    res.status(existing.rows.length > 0 ? 200 : 201).json({ seller: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.get("/me/dashboard", authRequired, async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    const profileRes = await query(
      `SELECT user_id, status, msisdn, network, country, kyc_status, verified_badge, badge_granted_at, approved_at, created_at, updated_at
       FROM seller_profiles
       WHERE user_id = $1`,
      [req.user.id]
    );
    const profile = profileRes.rows[0] || null;

    const funds = await loadFunds(query, req.user.id);
    const settings = await getSettings();

    const salesRes = await query(
      `SELECT o.id, o.document_id, d.title, o.amount_xof, o.platform_fee_xof, o.seller_share_xof, o.status, o.created_at, o.paid_at
       FROM document_orders o
       JOIN documents d ON d.id = o.document_id
       WHERE o.seller_id = $1 AND o.status = 'approved'
       ORDER BY COALESCE(o.paid_at, o.created_at) DESC
       LIMIT 50`,
      [req.user.id]
    );

    // Seules les commandes réellement payées comptent comme ventes : les
    // commandes en attente ou échouées restent visibles à part.
    const salesStatsRes = await query(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'approved')::int AS sales_count,
         COUNT(*) FILTER (WHERE status IN ('awaiting_payment', 'processing'))::int AS pending_count,
         COALESCE(SUM(seller_share_xof) FILTER (WHERE status = 'approved'), 0) AS sales_total
       FROM document_orders
       WHERE seller_id = $1`,
      [req.user.id]
    );
    const salesStats = salesStatsRes.rows[0] || { sales_count: 0, pending_count: 0, sales_total: 0 };

    const payoutsRes = await query(
      `SELECT id, amount, status, failure_reason, created_at, paid_at
       FROM seller_payouts
       WHERE seller_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.user.id]
    );

    // Documents payants du vendeur : support de la mise en avant payante.
    const documentsRes = await query(
      `SELECT id, title, price, visibility, featured_until, created_at
       FROM documents
       WHERE owner_id = $1 AND price IS NOT NULL AND price > 0
       ORDER BY created_at DESC
       LIMIT 40`,
      [req.user.id]
    );

    // Un seul retrait peut être en attente par vendeur : on l'expose pour que
    // l'interface bloque la demande suivante et affiche le montant réservé.
    const activePayout = payoutsRes.rows.find((payout) => ACTIVE_PAYOUT_STATUSES.includes(payout.status)) || null;

    res.json({
      seller: profile,
      balance: funds.balance,
      availableBalance: funds.available,
      reservedBalance: funds.reserved,
      pendingClearanceBalance: funds.pendingClearance,
      minPayout: settings.minPayout,
      maxPayout: settings.maxPayout,
      payoutDelayHours: settings.payoutDelayHours,
      commissionRate: settings.commissionRate,
      saspayFeeMode: config.saspay.defaultFeeMode,
      pendingPayout: activePayout,
      hasPendingPayout: Boolean(activePayout),
      sales: salesRes.rows,
      salesCount: Number(salesStats.sales_count) || 0,
      pendingSales: Number(salesStats.pending_count) || 0,
      salesTotal: Number(salesStats.sales_total) || 0,
      payouts: payoutsRes.rows,
      documents: documentsRes.rows,
      featuredCostCredits: settings.featuredCostCredits,
      featuredDurationDays: settings.featuredDurationDays
    });
  } catch (err) {
    next(err);
  }
});

router.post("/me/payouts", authRequired, requireVerified, payoutLimiter, honeypot, verifyTurnstile, async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    const settings = await getSettings();
    const minPayout = Math.max(0, Number(settings.minPayout) || 0);
    const maxPayout = Math.max(0, Number(settings.maxPayout) || 0);
    const profileRes = await query("SELECT * FROM seller_profiles WHERE user_id = $1", [req.user.id]);
    const profile = profileRes.rows[0];
    if (!profile || profile.status !== "approved") {
      return res.status(403).json({ error: { code: "SELLER_NOT_APPROVED", message: "Profil vendeur non approuvé" } });
    }
    if (!profile.msisdn || !profile.network) {
      return res.status(400).json({ error: { code: "MISSING_PAYOUT_DETAILS", message: "Coordonnées de retrait manquantes" } });
    }

    const amount = Number(req.body?.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return validationError(res, { amount: "Saisissez un montant valide supérieur à 0" }, { code: "INVALID_AMOUNT" });
    }
    if (amount < minPayout) {
      return validationError(
        res,
        { amount: `Le montant minimum de retrait est de ${minPayout} FCFA` },
        { code: "AMOUNT_BELOW_MINIMUM" }
      );
    }
    if (maxPayout > 0 && amount > maxPayout) {
      return validationError(
        res,
        { amount: `Le montant maximum de retrait est de ${maxPayout} FCFA` },
        { code: "AMOUNT_ABOVE_MAXIMUM" }
      );
    }

    // Verrouille la ligne utilisateur le temps de la demande : deux requêtes
    // simultanées ne peuvent pas réserver deux fois le même solde.
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT id FROM users WHERE id = $1 FOR UPDATE", [req.user.id]);

      const pendingRes = await client.query(
        `SELECT id, amount, status, created_at
         FROM seller_payouts
         WHERE seller_id = $1 AND status = ANY($2::text[])
         ORDER BY created_at DESC
         LIMIT 1`,
        [req.user.id, ACTIVE_PAYOUT_STATUSES]
      );
      if (pendingRes.rows.length > 0) {
        await client.query("ROLLBACK");
        return res.status(409).json({
          error: {
            code: "PAYOUT_PENDING",
            message: "Un retrait est déjà en cours de traitement. Attendez sa validation ou son annulation."
          },
          payout: pendingRes.rows[0]
        });
      }

      const funds = await loadFunds(client.query.bind(client), req.user.id);
      if (amount > funds.available) {
        await client.query("ROLLBACK");
        return validationError(
          res,
          { amount: `Solde disponible insuffisant (${Math.floor(funds.available)} FCFA)` },
          { code: "INSUFFICIENT_BALANCE" }
        );
      }

      const idempotencyKey = `payout-${req.user.id}-${Date.now()}`;
      const result = await client.query(
        `INSERT INTO seller_payouts (seller_id, amount, status, idempotency_key)
         VALUES ($1, $2, 'requested', $3)
         RETURNING id, seller_id, amount, status, idempotency_key, created_at`,
        [req.user.id, amount, idempotencyKey]
      );
      await client.query("COMMIT");
      res.status(201).json({
        payout: result.rows[0],
        availableBalance: Math.max(0, Number((funds.available - amount).toFixed(2)))
      });
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    next(err);
  }
});

export default router;
