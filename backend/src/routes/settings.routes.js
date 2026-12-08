import express from "express";
import { config } from "../config/env.js";
import { getSettings } from "../services/settings.service.js";

const router = express.Router();

router.get("/", async (req, res, next) => {
  try {
    const settings = await getSettings();
    res.json({
      siteName: settings.siteName,
      siteTagline: settings.siteTagline,
      contactEmail: settings.contactEmail,
      creditsInitiaux: settings.creditsInitiaux,
      creditsParUpload: settings.creditsParUpload,
      maxUploadSizeMb: settings.maxUploadSizeMb,
      allowRegistrations: settings.allowRegistrations,
      publicBrowsing: settings.publicBrowsing,
      creditPacks: settings.creditPacks,
      tMoneyNumber: settings.tMoneyNumber,
      moovNumber: settings.moovNumber,
      beneficiaryName: settings.beneficiaryName,
      // Clé publique Turnstile : le widget ne s'affiche que si la protection
      // est réellement active côté serveur (clé secrète + clé publique).
      turnstileSiteKey: config.turnstile.secretKey ? config.turnstile.siteKey : ""
    });
  } catch (err) {
    next(err);
  }
});

export default router;
