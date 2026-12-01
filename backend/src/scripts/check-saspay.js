import { config } from "../config/env.js";

const baseUrl = String(config.saspay.baseUrl).replace(/\/+$/, "");
const failures = [];
const notes = [];

if (!config.saspay.apiKey) failures.push("SASPAY_API_KEY manquante");
else notes.push(`Clé API détectée (${config.saspay.apiKey.slice(0, 8)}...)`);

if (!config.saspay.webhookSecret) notes.push("SASPAY_WEBHOOK_SECRET manquante : les webhooks seront rejetés");
else notes.push("Secret webhook détecté");

if (!["ADD_ON", "DEDUCTED"].includes(config.saspay.defaultFeeMode)) {
  failures.push("SASPAY_DEFAULT_FEE_MODE doit valoir ADD_ON ou DEDUCTED");
}

if (config.saspay.apiKey) {
  try {
    const response = await fetch(`${baseUrl}/pricing/my-rates/`, {
      headers: { Authorization: `Bearer ${config.saspay.apiKey}`, Accept: "application/json" }
    });
    if (response.status === 401) failures.push("Clé API invalide ou expirée (401)");
    else if (response.status === 403) failures.push("Accès SasPay refusé (403), vérifiez le compte et l'IP whitelistée");
    else if (!response.ok) failures.push(`SasPay a répondu ${response.status}`);
    else notes.push("Appel authentifié /pricing/my-rates/ OK");
  } catch (err) {
    failures.push(`SasPay injoignable : ${err.message}`);
  }
}

for (const note of notes) console.log(`OK: ${note}`);
for (const failure of failures) console.error(`ERREUR: ${failure}`);
if (failures.length > 0) process.exitCode = 1;
