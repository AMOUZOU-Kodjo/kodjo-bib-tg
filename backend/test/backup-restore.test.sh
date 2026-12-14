#!/usr/bin/env bash
# Vérifie les garde-fous des scripts de sauvegarde/restauration SANS base réelle :
# pg_dump, pg_restore et psql sont remplacés par des stubs locaux.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/bin" "$TMP/backups"
export OPS_TEST_LOG="$TMP/calls.log"
: > "$OPS_TEST_LOG"

cat > "$TMP/bin/pg_dump" <<'STUB'
#!/usr/bin/env bash
echo "pg_dump" >> "$OPS_TEST_LOG"
file=""
for arg in "$@"; do
  case "$arg" in --file=*) file="${arg#--file=}" ;; esac
done
[[ -n "$file" ]] || exit 3
printf 'FAKE DUMP CONTENT' > "$file"
STUB

cat > "$TMP/bin/pg_restore" <<'STUB'
#!/usr/bin/env bash
echo "pg_restore" >> "$OPS_TEST_LOG"
for expected in --clean --if-exists --no-owner --no-privileges --exit-on-error; do
  found=0
  for arg in "$@"; do [[ "$arg" == "$expected" ]] && found=1; done
  [[ "$found" == 1 ]] || exit 3
done
STUB

cat > "$TMP/bin/psql" <<'STUB'
#!/usr/bin/env bash
echo "psql" >> "$OPS_TEST_LOG"
echo 42
STUB
chmod +x "$TMP/bin/"*

export PATH="$TMP/bin:$PATH"
FAKE_SOURCE="postgres://test:test@localhost:5432/source"
FAKE_TARGET="postgres://test:test@localhost:5432/cible_test"

echo "[test] sauvegarde produces a dump and a checksum"
DATABASE_URL="$FAKE_SOURCE" BACKUP_DIR="$TMP/backups" bash "$ROOT/scripts/backup-db.sh" >/dev/null 2>&1
DUMP="$(find "$TMP/backups" -maxdepth 1 -name 'archivia-*.dump' -print -quit)"
[[ -n "$DUMP" && -s "$DUMP" ]] || { echo "dump manquant" >&2; exit 1; }
[[ -s "${DUMP}.sha256" ]] || { echo "checksum manquant" >&2; exit 1; }
grep -q '^pg_dump$' "$OPS_TEST_LOG" || { echo "pg_dump non appelé" >&2; exit 1; }

echo "[test] sauvegarde refuse l'absence de DATABASE_URL"
if env -u DATABASE_URL bash "$ROOT/scripts/backup-db.sh" >/dev/null 2>&1; then
  echo "devrait refuser une DATABASE_URL absente" >&2; exit 1
fi

echo "[test] restauration refuse la base courante"
if DATABASE_URL="$FAKE_SOURCE" RESTORE_TARGET_URL="$FAKE_SOURCE" ALLOW_RESTORE=1 bash "$ROOT/scripts/restore-db.sh" "$DUMP" >/dev/null 2>&1; then
  echo "devrait refuser la même base" >&2; exit 1
fi
! grep -q '^pg_restore$' "$OPS_TEST_LOG" || { echo "pg_restore appelé malgré le refus" >&2; exit 1; }

echo "[test] restauration exige ALLOW_RESTORE=1"
if DATABASE_URL="$FAKE_SOURCE" RESTORE_TARGET_URL="$FAKE_TARGET" bash "$ROOT/scripts/restore-db.sh" "$DUMP" >/dev/null 2>&1; then
  echo "devrait exiger ALLOW_RESTORE" >&2; exit 1
fi
! grep -q '^pg_restore$' "$OPS_TEST_LOG" || { echo "pg_restore appelé malgré le refus" >&2; exit 1; }

echo "[test] restauration annulée si la confirmation est incorrecte"
if printf 'NON\n' | DATABASE_URL="$FAKE_SOURCE" RESTORE_TARGET_URL="$FAKE_TARGET" ALLOW_RESTORE=1 bash "$ROOT/scripts/restore-db.sh" "$DUMP" >/dev/null 2>&1; then
  echo "devrait refuser une confirmation incorrecte" >&2; exit 1
fi
! grep -q '^pg_restore$' "$OPS_TEST_LOG" || { echo "pg_restore appelé malgré l'annulation" >&2; exit 1; }

echo "[test] restauration confirmée dans une base isolée"
printf 'RESTORE\n' | DATABASE_URL="$FAKE_SOURCE" RESTORE_TARGET_URL="$FAKE_TARGET" ALLOW_RESTORE=1 bash "$ROOT/scripts/restore-db.sh" "$DUMP" >/dev/null 2>&1
grep -q '^pg_restore$' "$OPS_TEST_LOG" || { echo "pg_restore non appelé" >&2; exit 1; }
grep -q '^psql$' "$OPS_TEST_LOG" || { echo "vérification psql non appelée" >&2; exit 1; }

echo "[test] OK : scripts de sauvegarde/restauration vérifiés sans base réelle"
