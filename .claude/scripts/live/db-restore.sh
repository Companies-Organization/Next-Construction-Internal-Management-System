#!/usr/bin/env bash
# Restores a dev backup made by db-backup.sh. REPLACES all data in the dev database.
# Only run it when the owner has said yes.
#
#   .claude/scripts/live/db-restore.sh backups/dev-<date>-<label>.dump --yes
#
# The owner's app can keep running; it may show errors until the restore finishes.
set -euo pipefail
CONTAINER="${DB_CONTAINER:-nextcon-db-dev}"
DB_USER="${DB_USER:-nextcon}"
DB_NAME="${DB_NAME:-nextcon}"
FILE="${1:-}"
CONFIRM="${2:-}"

[ -n "$FILE" ] && [ -f "$FILE" ] || { echo "Give an existing backup file." >&2; exit 2; }
[ "$CONFIRM" = "--yes" ] || { echo "This replaces the dev database. Add --yes once the owner agrees." >&2; exit 2; }
case "$FILE" in *.dump) ;; *) echo "Expected a .dump file from db-backup.sh" >&2; exit 2 ;; esac

if [ "$(docker inspect -f '{{.State.Running}}' "$CONTAINER" 2>/dev/null)" != "true" ]; then
  echo "Container $CONTAINER is not running. Ask the owner to start the database." >&2
  exit 2
fi

docker exec -i "$CONTAINER" pg_restore -U "$DB_USER" -d "$DB_NAME" --clean --if-exists --no-owner --single-transaction <"$FILE"
echo "Restored $FILE into $DB_NAME."
