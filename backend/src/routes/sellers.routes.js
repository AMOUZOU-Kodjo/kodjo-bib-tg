import express from "express";
import { ensureFeatureSchema, query } from "../config/db.js";
import { authRequired, requireVerified } from "../middlewares/auth.js";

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
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: { code: "ALREADY_APPLIED", message: "Demande déjà envoyée" }, seller: existing.rows[0] });
    }

    const result = await query(
      `INSERT INTO seller_profiles (user_id, status, msisdn, network, country, kyc_status)
       VALUES ($1, 'pending', $2, $3, $4, 'none')
       RETURNING user_id, status, msisdn, network, country, kyc_status, approved_at, created_at, updated_at`,
      [req.user.id, msisdn, network, country]
    );
    res.status(201).json({ seller: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;
