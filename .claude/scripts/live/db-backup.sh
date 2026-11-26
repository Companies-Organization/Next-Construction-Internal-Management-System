#!/usr/bin/env bash
# Backs up the owner's DEV database (container nextcon-db-dev) before a live test.
#
#   .claude/scripts/live/db-backup.sh [label]
#
# Writes backups/dev-<date>-<label>.dump (custom format; /backups is git-ignored) and prints
# the path. Uses pg_dump inside the running container; never starts or stops it.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
CONTAINER="${DB_CONTAINER:-nextcon-db-dev}"
DB_USER="${DB_USER:-nextcon}"
DB_NAME="${DB_NAME:-nextcon}"
LABEL="${1:-live}"
LABEL="${LABEL//[^A-Za-z0-9_-]/-}"

if [ "$(docker inspect -f '{{.State.Running}}' "$CONTAINER" 2>/dev/null)" != "true" ]; then
  echo "Container $CONTAINER is not running. Ask the owner to start the database." >&2
  exit 2
fi

mkdir -p "$ROOT/backups"
OUT="$ROOT/backups/dev-$(date +%Y%m%d-%H%M%S)-$LABEL.dump"
docker exec "$CONTAINER" pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc >"$OUT"
[ -s "$OUT" ] || { echo "Backup is empty: $OUT" >&2; rm -f "$OUT"; exit 1; }
echo "$OUT"
