import path from "node:path";
import { fileURLToPath } from "node:url";
import { ensureFeatureSchema, query } from "../config/db.js";
import { deletePreview, deleteRaw } from "../services/cloudinary.service.js";

export const TRASH_RETENTION_DAYS = 30;

/*
 * Purge définitive des documents restés dans la corbeille plus de 30 jours.
 * Les fichiers (R2/Cloudinary) sont supprimés avant la ligne SQL : ainsi une
 * panne de stockage ne laisse pas une fiche orpheline.
 * Cette fonction n'est jamais appelée par le serveur : uniquement par un cron
 * ou un script administrateur, avec ALLOW_TRASH_PURGE=1.
 */
export async function purgeExpiredTrash({ dryRun = false, limit = 50 } = {}) {
  const bounded = Math.min(Math.max(1, Number(limit) || 50), 200);
  await ensureFeatureSchema();
  const candidates = await query(
    `SELECT id, cloudinary_public_id, preview_public_id, deleted_at
     FROM documents
     WHERE deleted_at IS NOT NULL
       AND deleted_at < now() - ($2::int * interval '1 day')
     ORDER BY deleted_at ASC
     LIMIT $1`,
    [bounded, TRASH_RETENTION_DAYS]
  );
  const result = { candidates: candidates.rows.length, purged: 0, failed: 0, dryRun };

  if (dryRun) {
    for (const doc of candidates.rows) console.log(`[purge-trash] candidat ${doc.id} (${doc.deleted_at})`);
    return result;
  }

  for (const doc of candidates.rows) {
    try {
      await deleteRaw(doc.cloudinary_public_id);
      await deletePreview(doc.preview_public_id);
      await query(
        `DELETE FROM documents
         WHERE id = $1 AND deleted_at IS NOT NULL
           AND deleted_at < now() - ($2::int * interval '1 day')`,
        [doc.id, TRASH_RETENTION_DAYS]
      );
      await query(
        `INSERT INTO access_logs (action, document_id, meta)
         VALUES ('document.purge', $1, $2::jsonb)`,
        [doc.id, JSON.stringify({ outcome: "purged", retentionDays: TRASH_RETENTION_DAYS })]
      );
      result.purged += 1;
    } catch (err) {
      result.failed += 1;
      console.error(`[purge-trash] échec pour ${doc.id}: ${err.message}`);
    }
  }
  return result;
}

const invokedDirectly = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (invokedDirectly) {
  const dryRun = process.argv.includes("--dry-run") || process.env.PURGE_DRY_RUN === "1";
  const allowed = process.argv.includes("--apply") || process.env.ALLOW_TRASH_PURGE === "1";
  if (!dryRun && !allowed) {
    console.error("[purge-trash] refus : utiliser --dry-run pour simuler, ou --apply pour purger.");
    process.exit(2);
  }
  try {
    const result = await purgeExpiredTrash({ dryRun, limit: process.env.PURGE_LIMIT || 50 });
    console.log(`[purge-trash] terminé: ${JSON.stringify(result)}`);
    process.exit(result.failed > 0 ? 1 : 0);
  } catch (err) {
    console.error("[purge-trash] erreur:", err.message);
    process.exit(1);
  }
}
