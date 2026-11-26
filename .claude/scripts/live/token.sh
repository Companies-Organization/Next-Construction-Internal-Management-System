#!/usr/bin/env bash
# Signs in through the owner's running app and prints a Bearer access token.
#
#   .claude/scripts/live/token.sh [admin|viewer]        (default: admin)
#   TOKEN=$(.claude/scripts/live/token.sh) && curl -H "Authorization: Bearer $TOKEN" localhost:3000/api/auth/me
#
# Credentials come from .claude/logs/live-users.json (made by test-users.ts create).
# APP_URL overrides http://localhost:3000. Never use against production.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
WHO="${1:-admin}"
APP="${APP_URL:-http://localhost:3000}"
CREDS="$ROOT/.claude/logs/live-users.json"

case "$APP" in
  http://localhost*|http://127.0.0.1*) ;;
  *) echo "Refusing: $APP is not a local app." >&2; exit 2 ;;
esac
[ -f "$CREDS" ] || { echo "No $CREDS. Run test-users.ts create first." >&2; exit 2; }

BODY=$(jq -c --arg w "$WHO" '.[$w] | if . == null then null else {identifier: .username, password} end' "$CREDS")
[ "$BODY" != "null" ] || { echo "No '$WHO' user in $CREDS" >&2; exit 2; }

# Sign-in uses the origin check (no CSRF token), so send the app's own Origin.
RES=$(curl -sS -X POST "$APP/api/auth/login" \
  -H 'Content-Type: application/json' -H "Origin: $APP" \
  --data-binary "$BODY")
TOKEN=$(printf '%s' "$RES" | jq -r '.accessToken // empty')
if [ -z "$TOKEN" ]; then
  echo "Sign-in failed: $(printf '%s' "$RES" | jq -c 'del(.refreshToken)' 2>/dev/null || echo "$RES")" >&2
  exit 1
fi
printf '%s\n' "$TOKEN"
