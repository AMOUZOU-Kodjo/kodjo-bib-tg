#!/usr/bin/env bash
# Sauvegarde logique de PostgreSQL. Aucun secret n'est écrit dans le fichier :
# seul le résultat chiffré/protégé par les droits du système de fichiers est créé.
set -euo pipefail

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "DATABASE_URL est requis (exportez-le avant d'appeler ce script)." >&2
  exit 2
fi
command -v pg_dump >/dev/null 2>&1 || { echo "pg_dump est introuvable." >&2; exit 2; }

BACKUP_DIR="${BACKUP_DIR:-./backups}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="${BACKUP_DIR%/}/archivia-${STAMP}.dump"
TMP="${FILE}.partial"

mkdir -p "$BACKUP_DIR"
umask 077

echo "[backup] création de ${FILE##*/}" >&2
if ! pg_dump "$DATABASE_URL" --format=custom --no-owner --no-privileges --file="$TMP"; then
  rm -f "$TMP"
  echo "[backup] échec de pg_dump ; aucun fichier final n'a été laissé." >&2
  exit 1
fi
mv "$TMP" "$FILE"
sha256sum "$FILE" > "${FILE}.sha256"

echo "[backup] terminé: $FILE" >&2
echo "[backup] empreinte: $(cut -d' ' -f1 < "${FILE}.sha256")" >&2
