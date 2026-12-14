#!/usr/bin/env bash
# Restauration dans une base DE TEST : refus d'utiliser la base courante ou
# une cible non explicitement autorisée. Ne jamais pointer ce script vers la
# production sans décision explicite et sauvegarde préalable.
set -euo pipefail

DUMP="${1:-${RESTORE_DUMP:-}}"
if [[ -z "$DUMP" || ! -f "$DUMP" ]]; then
  echo "Usage: RESTORE_TARGET_URL=... ALLOW_RESTORE=1 $0 <fichier.dump>" >&2
  exit 2
fi
if [[ -z "${RESTORE_TARGET_URL:-}" ]]; then
  echo "RESTORE_TARGET_URL est requis (base de test isolée)." >&2
  exit 2
fi
if [[ -n "${DATABASE_URL:-}" && "${RESTORE_TARGET_URL}" == "${DATABASE_URL}" ]]; then
  echo "Refus: la cible est identique à DATABASE_URL. Restaurez dans une base isolée." >&2
  exit 2
fi
if [[ "${ALLOW_RESTORE:-}" != "1" ]]; then
  echo "Refus: définissez ALLOW_RESTORE=1 pour confirmer la restauration." >&2
  exit 2
fi
command -v pg_restore >/dev/null 2>&1 || { echo "pg_restore est introuvable." >&2; exit 2; }
command -v psql >/dev/null 2>&1 || { echo "psql est introuvable." >&2; exit 2; }

echo "ATTENTION: la base cible va être écrasée." >&2
read -r -p "Tapez RESTORE pour continuer: " CONFIRMATION
if [[ "$CONFIRMATION" != "RESTORE" ]]; then
  echo "Restauration annulée." >&2
  exit 2
fi

echo "[restore] restauration depuis ${DUMP##*/}" >&2
pg_restore --dbname "$RESTORE_TARGET_URL" --clean --if-exists --no-owner --no-privileges --exit-on-error "$DUMP"

echo "[restore] vérification du schéma sur la base de test" >&2
psql "$RESTORE_TARGET_URL" -Atc "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';"
echo "[restore] terminé" >&2
