#!/usr/bin/env bash
# Quality gates for the Next Construction app.
#
#   .claude/scripts/gates.sh                       all gates
#   .claude/scripts/gates.sh --quick <test-file>   typecheck + one test file
#   .claude/scripts/gates.sh --affected            lint/format/tests for changed files only
#   .claude/scripts/gates.sh --base <ref>          compare against <ref> for --affected (default HEAD)
#   .claude/scripts/gates.sh --no-build --no-db    skip gates (any of: --no-typecheck --no-lint
#                                                  --no-format --no-tests --no-int --no-db --no-secrets --no-build)
#
# Environment (to check another checkout):
#   GATES_ROOT=/path/to/checkout   project folder (default: this repo)
#   GATES_LOG_DIR=/path            where the log goes (default: $GATES_ROOT/.claude/logs)
#
# Exit 0 only if every blocking gate passed. "db" (migration drift) uses the owner's running
# dev database and reports SKIP if it is not reachable; it never starts one. "int" runs the
# integration tests when the test database is up (npm run test:db:up), else reports SKIP.
# `next build` writes .next/ while `next dev` (Next 16) uses .next/dev, so both can run at once.

set -u
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="${GATES_ROOT:-$(cd "$SCRIPT_DIR/../.." && pwd)}"
LOG_DIR="${GATES_LOG_DIR:-$ROOT/.claude/logs}"
mkdir -p "$LOG_DIR"
LOG="$LOG_DIR/gates-$(date +%Y%m%d-%H%M%S).log"
: >"$LOG"

MODE=full
QUICK_TEST=""
BASE=HEAD
SKIP=" "

while [ $# -gt 0 ]; do
  case "$1" in
    --quick)
      MODE=quick
      QUICK_TEST="${2:-}"
      [ -z "$QUICK_TEST" ] && { echo "--quick needs a test file"; exit 2; }
      shift 2 ;;
    --affected) MODE=affected; shift ;;
    --base) BASE="${2:-}"; [ -z "$BASE" ] && { echo "--base needs a ref"; exit 2; }; shift 2 ;;
    --no-typecheck|--no-lint|--no-format|--no-tests|--no-int|--no-db|--no-secrets|--no-build)
      SKIP="$SKIP${1#--no-} "; shift ;;
    -h|--help) sed -n '2,20p' "$0"; exit 0 ;;
    *) echo "Unknown option: $1 (see --help)"; exit 2 ;;
  esac
done

cd "$ROOT" || { echo "Cannot cd to $ROOT"; exit 2; }
[ -d node_modules ] || { echo "node_modules missing in $ROOT (the owner runs npm install)"; exit 2; }

NAMES=""
RESULTS=""
TIMES=""
BLOCK_FAIL=0

record() { # name result seconds
  NAMES="$NAMES$1|"; RESULTS="$RESULTS$2|"; TIMES="$TIMES$3|"
}

skipped() { case "$SKIP" in *" $1 "*) return 0 ;; esac; return 1; }

run_gate() { # name blocking(1/0) command...
  local name="$1" blocking="$2"; shift 2
  if skipped "$name"; then record "$name" "SKIP (flag)" 0; return; fi
  printf '\n===== %s: %s\n' "$name" "$*" >>"$LOG"
  local start end code
  start=$(date +%s)
  "$@" >>"$LOG" 2>&1
  code=$?
  end=$(date +%s)
  if [ $code -eq 0 ]; then
    record "$name" "PASS" $((end - start))
  elif [ "$blocking" = 1 ]; then
    record "$name" "FAIL" $((end - start)); BLOCK_FAIL=1
  else
    record "$name" "WARN" $((end - start))
  fi
}

# Files changed against BASE (tracked) plus untracked files, filtered to existing paths.
changed_files() {
  { git diff --name-only "$BASE" -- 2>/dev/null; git ls-files --others --exclude-standard 2>/dev/null; } \
    | sort -u | while IFS= read -r f; do [ -f "$f" ] && printf '%s\n' "$f"; done
}

gate_db() {
  npx tsx --conditions=react-server "$SCRIPT_DIR/migration-drift.ts"
  local code=$?
  # 3 = DB not reachable: not a failure of the code.
  [ $code -eq 3 ] && return 3
  return $code
}

run_db_gate() {
  if skipped db; then record db "SKIP (flag)" 0; return; fi
  printf '\n===== db: migration drift\n' >>"$LOG"
  local start end code
  start=$(date +%s)
  gate_db >>"$LOG" 2>&1
  code=$?
  end=$(date +%s)
  case $code in
    0) record db "PASS" $((end - start)) ;;
    2) record db "WARN (migrations not applied)" $((end - start)) ;;
    3) record db "SKIP (DB not running)" $((end - start)) ;;
    *) record db "FAIL (drift)" $((end - start)); BLOCK_FAIL=1 ;;
  esac
}

run_int_gate() {
  if skipped int; then record int "SKIP (flag)" 0; return; fi
  if [ "$(docker inspect -f '{{.State.Running}}' nextcon-db-test 2>/dev/null)" != "true" ]; then
    record int "SKIP (test DB not running)" 0
    return
  fi
  run_gate int 1 npx vitest run --config vitest.integration.mts
}

gate_secrets() {
  # Patterns are split so this file does not match itself.
  local p1='-----BEGIN [A-Z ]*PRIVATE'' KEY-----'
  local p2='AKIA''[0-9A-Z]{16}'
  local p3='gh[pousr]_''[A-Za-z0-9]{36}'
  local p4='xox[baprs]-''[A-Za-z0-9-]{10,}'
  local p5='sk-(ant-)?''[A-Za-z0-9_-]{32,}'
  local hits=0
  local files
  files=$(git ls-files --cached --others --exclude-standard 2>/dev/null \
    | grep -vE '^(node_modules/|\.next/|package-lock\.json$)' \
    | while IFS= read -r f; do [ -f "$f" ] && printf '%s\n' "$f"; done)
  if [ -n "$files" ]; then
    if printf '%s\n' "$files" | tr '\n' '\0' | xargs -0 grep -nIE "$p1|$p2|$p3|$p4|$p5" 2>/dev/null; then
      hits=1
    fi
  fi
  # .env files (other than .env.example) must never be tracked.
  if git ls-files 2>/dev/null | grep -E '(^|/)\.env($|\.)' | grep -vE '\.env\.test$|\.example$'; then
    echo "A .env file is tracked by git."; hits=1
  fi
  [ $hits -eq 0 ] && echo "No secrets found."
  return $hits
}

echo "Gates ($MODE) in $ROOT"

case "$MODE" in
  quick)
    run_gate typecheck 1 npx tsc --noEmit
    run_gate tests 1 npx vitest run "$QUICK_TEST"
    ;;
  affected)
    FILES=$(changed_files)
    CODE=$(printf '%s\n' "$FILES" | grep -E '\.(ts|tsx|mjs|js)$' || true)
    FMT=$(printf '%s\n' "$FILES" | grep -E '\.(ts|tsx|mjs|js|json|md|css|yml|yaml)$' || true)
    SRC=$(printf '%s\n' "$CODE" | grep -E '^src/' || true)
    echo "Changed files against $BASE: $(printf '%s\n' "$FILES" | grep -c . || true)"
    run_gate typecheck 1 npx tsc --noEmit
    if [ -n "$CODE" ]; then
      # shellcheck disable=SC2086
      run_gate lint 1 npx eslint --no-warn-ignored $CODE
    else record lint "SKIP (no files)" 0; fi
    if [ -n "$FMT" ]; then
      # shellcheck disable=SC2086
      run_gate format 1 npx prettier --check --ignore-unknown $FMT
    else record format "SKIP (no files)" 0; fi
    if [ -n "$SRC" ]; then
      # shellcheck disable=SC2086
      run_gate tests 1 npx vitest related --run --passWithNoTests $SRC
    else record tests "SKIP (no files)" 0; fi
    run_int_gate
    run_db_gate
    run_gate secrets 1 gate_secrets
    ;;
  full)
    run_gate typecheck 1 npx tsc --noEmit
    run_gate lint 1 npx eslint .
    run_gate format 1 npx prettier --check .
    run_gate tests 1 npx vitest run
    run_int_gate
    run_db_gate
    run_gate secrets 1 gate_secrets
    run_gate build 1 npx next build
    ;;
esac

echo
printf '%-10s %-32s %s\n' GATE RESULT SECONDS
printf '%-10s %-32s %s\n' ---- ------ -------
IFS='|' read -r -a N <<<"$NAMES"
IFS='|' read -r -a R <<<"$RESULTS"
IFS='|' read -r -a T <<<"$TIMES"
i=0
while [ $i -lt ${#N[@]} ]; do
  printf '%-10s %-32s %s\n' "${N[$i]}" "${R[$i]}" "${T[$i]}"
  i=$((i + 1))
done
echo
echo "Log: $LOG"
if [ $BLOCK_FAIL -eq 0 ]; then
  echo "RESULT: PASS"
  exit 0
fi
echo "RESULT: FAIL (see the log; search for '=====' to find each gate)"
exit 1
