import express from "express";
import { ensureFeatureSchema, pool, query } from "../config/db.js";
import { authRequired, requireVerified } from "../middlewares/auth.js";
import { createPayout, verifyPayout } from "../services/saspay.service.js";

const router = express.Router();

function normalizePhone(value) {
  const phone = String(value || "").replace(/[\s().-]/g, "");
  return /^\+?\d{8,15}$/.test(phone) ? phone : null;
}

router.get("/me", authRequired, async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    const result = await query(
      `SELECT user_id, status, msisdn, network, country, kyc_status, approved_at, created_at, updated_at
       FROM seller_profiles
       WHERE user_id = $1`,
      [req.user.id]
    );
    res.json({ seller: result.rows[0] || null });
  } catch (err) {
    next(err);
  }
});

router.post("/apply", authRequired, requireVerified, async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    const network = String(req.body?.network || "").trim().toLowerCase();
    if (!["togocel", "moov_tg"].includes(network)) {
      return res.status(400).json({ error: { code: "INVALID_NETWORK", message: "Réseau invalide" } });
    }
    const msisdn = normalizePhone(req.body?.msisdn);
    if (!msisdn) {
      return res.status(400).json({ error: { code: "INVALID_PHONE", message: "Numéro de retrait invalide" } });
    }
    const country = String(req.body?.country || "TG").trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(country)) {
      return res.status(400).json({ error: { code: "INVALID_COUNTRY", message: "Pays invalide" } });
    }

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
    res.status(existing.rows.length > 0 ? 200 : 201).json({ seller: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.get("/me/dashboard", authRequired, async (req, res, next) => {
  try {
    await ensureFeatureSchema();
    const profileRes = await query(
      `SELECT user_id, status, msisdn, network, country, kyc_status, approved_at, created_at, updated_at
       FROM seller_profiles
       WHERE user_id = $1`,
      [req.user.id]
    );
    const profile = profileRes.rows[0] || null;

    const balanceRes = await query(
      `SELECT COALESCE(SUM(CASE WHEN entry_type = 'credit' THEN amount ELSE -amount END), 0) AS balance
       FROM seller_ledger
       WHERE seller_id = $1`,
      [req.user.id]
    );
    const balance = Number(balanceRes.rows[0]?.balance || 0);

    const salesRes = await query(
      `SELECT do.id, do.document_id, d.title, do.amount_xof, do.platform_fee_xof, do.seller_share_xof, do.status, do.created_at, do.paid_at
       FROM document_orders do
       JOIN documents d ON d.id = do.document_id
       WHERE do.seller_id = $1
       ORDER BY do.created_at DESC
       LIMIT 50`,
      [req.user.id]
    );

    const payoutsRes = await query(
      `SELECT id, amount, status, failure_reason, created_at, paid_at
       FROM seller_payouts
       WHERE seller_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.user.id]
    );

    res.json({
      seller: profile,
      balance,
      sales: salesRes.rows,
      payouts: payoutsRes.rows
    });
  } catch (err) {
    next(err);
  }
});

router.post("/me/payouts", authRequired, requireVerified, async (req, res, next) => {
  try {
    await ensureFeatureSchema();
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
      return res.status(400).json({ error: { code: "INVALID_AMOUNT", message: "Montant invalide" } });
    }

    const balanceRes = await query(
      `SELECT COALESCE(SUM(CASE WHEN entry_type = 'credit' THEN amount ELSE -amount END), 0) AS balance
       FROM seller_ledger
       WHERE seller_id = $1`,
      [req.user.id]
    );
    const balance = Number(balanceRes.rows[0]?.balance || 0);
    if (amount > balance) {
      return res.status(400).json({ error: { code: "INSUFFICIENT_BALANCE", message: "Solde disponible insuffisant" } });
    }

    const idempotencyKey = `payout-${req.user.id}-${Date.now()}`;
    const result = await query(
      `INSERT INTO seller_payouts (seller_id, amount, status, idempotency_key)
       VALUES ($1, $2, 'requested', $3)
       RETURNING id, seller_id, amount, status, idempotency_key, created_at`,
      [req.user.id, amount, idempotencyKey]
    );
    res.status(201).json({ payout: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;
