import app from "./app.js";
import { config } from "./config/env.js";
import {
  pool,
  startDatabaseKeepAlive,
  ensureSecuritySchema,
  ensureFeatureSchema,
  ensureAnalyticsSchema
} from "./config/db.js";
import { ensureCategoriesSchema } from "./services/categories.service.js";
import { getSettings } from "./services/settings.service.js";

/*
 * Prépare le schéma en arrière-plan après l'ouverture du port : les migrations
 * idempotentes s'exécutaient auparavant à la première requête, ce qui ajoutait
 * plusieurs secondes au premier visiteur après un déploiement ou un redémarrage.
 * Le serveur répond immédiatement à /api/ping et /api/health (utile pour Render)
 * pendant que les schémas se préparent. Un échec n'empêche pas le démarrage :
 * les routes réessaieront et partagent la même promesse.
 */
async function prepareDatabase() {
  const steps = [
    ["fonctionnalités", ensureFeatureSchema],
    ["catégories", ensureCategoriesSchema],
    ["sécurité", ensureSecuritySchema],
    ["analytics", ensureAnalyticsSchema]
  ];
  const started = Date.now();
  for (const [label, run] of steps) {
    const stepStarted = Date.now();
    try {
      await run();
      console.log(`[db] ${label} prêt en ${Date.now() - stepStarted} ms`);
    } catch (err) {
      console.error(`[db] préparation ${label} impossible: ${err.message}`);
    }
  }
  try {
    await getSettings({ fresh: true });
  } catch (err) {
    console.error(`[db] chargement des paramètres impossible: ${err.message}`);
  }
  console.log(`[db] schéma prêt en ${Date.now() - started} ms`);
}

const server = app.listen(config.port, () => {
  console.log(`Serveur démarré sur http://localhost:${config.port}`);
  startDatabaseKeepAlive();
  void prepareDatabase();
});

server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;

async function shutdown(signal) {
  console.log(`${signal} reçu, arrêt du serveur...`);
  server.close(async () => {
    try {
      await pool.end();
      process.exit(0);
    } catch {
      process.exit(1);
    }
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
