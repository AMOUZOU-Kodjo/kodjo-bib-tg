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
      minDocumentPrice: settings.minDocumentPrice,
      minPayout: settings.minPayout,
      maxPayout: settings.maxPayout,
      maxUploadSizeMb: settings.maxUploadSizeMb,
      allowRegistrations: settings.allowRegistrations,
      publicBrowsing: settings.publicBrowsing,
      creditPacks: settings.creditPacks,
      commissionRate: settings.commissionRate,
      payoutDelayHours: settings.payoutDelayHours,
      featuredCostCredits: settings.featuredCostCredits,
      featuredDurationDays: settings.featuredDurationDays,
      tMoneyNumber: settings.tMoneyNumber,
      moovNumber: settings.moovNumber,
      beneficiaryName: settings.beneficiaryName,
      // Clé publique Turnstile : le widget ne s'affiche que si la protection
      // est réellement active côté serveur (clé secrète + clé publique).
      turnstileSiteKey: config.turnstile.secretKey ? config.turnstile.siteKey : "",
      // Le bouton Google n'est affiché que si OAuth est configuré côté serveur.
      googleEnabled: Boolean(config.google.clientId && config.google.clientSecret)
    });
  } catch (err) {
    next(err);
  }
});

export default router;
