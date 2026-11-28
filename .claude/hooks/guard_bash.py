#!/usr/bin/env python3
"""PreToolUse guard for Bash commands in the Next Construction project.

Reads the hook JSON on stdin and answers with a permission decision:
  deny - things Claude must never do here (git writes, starting/stopping the app or the DB,
         Docker clean-ups); the reason says what to do instead.
  ask  - things the owner must approve (npm install, .env edits, migration revert,
         demo reset, key overwrite); the owner gets a prompt.
Anything else: no output, normal permission rules apply.

Text inside quotes and heredoc bodies is ignored (e.g. `echo "git push"` is fine), except
the script given to `bash -c` / `sh -c` / `eval`, which is checked too.

Self-test: python3 .claude/hooks/guard_bash.py --test
"""
from __future__ import annotations

import json
import re
import sys

SEPARATORS = re.compile(r"\|\||&&|[;|&\n]|\$\(|`|\(|\)")
ENV_FILE = re.compile(r"(^|/)\.env(\.(local|development|production|test))?$")
SHELLS = {"bash", "sh", "zsh"}
WRAPPERS = {"sudo", "command", "env", "time", "nohup", "exec", "xargs"}

GIT_READ_ONLY = {
    "status", "diff", "log", "show", "blame", "ls-files", "rev-parse", "describe",
    "shortlog", "grep", "remote", "cat-file", "ls-tree", "reflog", "help", "version",
    "for-each-ref", "merge-base", "name-rev", "check-ignore", "count-objects", "worktree",
}
GIT_ALT = (
    "The owner does all git work on main by hand. Leave the change in the working tree and "
    "add an entry (with a suggested commit message) to cicd/RELEASE-QUEUE.md."
)
TEST_COMPOSE = "docker-compose.test.yml"
TEST_CONTAINER = "nextcon-db-test"
PROD_COMPOSE = "docker-compose.prod.yml"
PROD_ALT = (
    "Production is the owner's: Claude never runs, migrates, seeds or reads anything for it. "
    "Prepare the steps (release skill) and give the owner the commands."
)
RUN_ALT = (
    "The owner runs the app and the database. Use the app at http://localhost:3000 if it is "
    "up; otherwise ask the owner to start it (npm run dev / npm run db:up)."
)


def strip_heredocs(cmd: str) -> str:
    out: list[str] = []
    lines = cmd.split("\n")
    i = 0
    while i < len(lines):
        line = lines[i]
        out.append(line)
        m = re.search(r"<<-?\s*(['\"]?)([A-Za-z_][A-Za-z0-9_]*)\1", line)
        i += 1
        if m:
            tag = m.group(2)
            while i < len(lines) and lines[i].strip() != tag:
                i += 1
            i += 1  # skip the closing tag
    return "\n".join(out)


def inner_scripts(cmd: str) -> list[str]:
    """Scripts passed to bash -c / sh -c / eval, which run as commands."""
    found = []
    for m in re.finditer(
        r"(?:\b(?:bash|sh|zsh)\s+(?:-[a-z]*c[a-z]*)|\beval)\s+('([^']*)'|\"((?:[^\"\\]|\\.)*)\")",
        cmd,
    ):
        found.append(m.group(2) if m.group(2) is not None else m.group(3))
    return found


def strip_quotes(cmd: str) -> str:
    cmd = re.sub(r"'[^']*'", "''", cmd)
    return re.sub(r"\"(?:[^\"\\]|\\.)*\"", '""', cmd)


def segments(cmd: str) -> list[list[str]]:
    out = []
    for part in SEPARATORS.split(cmd):
        words = part.split()
        while words and (re.match(r"^[A-Za-z_][A-Za-z0-9_]*=", words[0]) or words[0] in WRAPPERS):
            words = words[1:]
        if words:
            words[0] = words[0].rsplit("/", 1)[-1]  # /usr/bin/git -> git
            out.append(words)
    return out


def redirect_targets(cmd: str) -> list[str]:
    return re.findall(r"(?<![0-9&])>>?\s*([^\s;|&]+)", cmd)


Decision = tuple[str, str]  # (deny|ask, reason)


def check_git(w: list[str]) -> Decision | None:
    args = w[1:]
    # skip global options such as -C <dir>, -c k=v, --no-pager
    while args and args[0].startswith("-"):
        opt = args.pop(0)
        if opt in ("-C", "-c") and args:
            args.pop(0)
    if not args:
        return None
    sub, rest = args[0], args[1:]
    if sub in GIT_READ_ONLY:
        return None
    if sub == "branch" and all(a in ("-a", "-r", "-v", "-vv", "--list", "--show-current", "--all") for a in rest):
        return None
    if sub == "stash" and rest[:1] in (["list"], ["show"]):
        return None
    if sub == "config" and any(a in ("--get", "--list", "-l", "--get-all") for a in rest):
        return None
    if sub == "tag" and all(a in ("-l", "--list") for a in rest):
        return None
    return ("deny", f"`git {sub}` changes the repository. {GIT_ALT}")


def check_gh(w: list[str]) -> Decision | None:
    if len(w) >= 3 and w[1] in ("pr", "issue", "release", "repo") and w[2] not in ("view", "list", "status", "diff", "checks"):
        return ("deny", f"`gh {w[1]} {w[2]}` publishes to GitHub. {GIT_ALT}")
    return None


def check_npm(w: list[str], text: str) -> Decision | None:
    tool = w[0]
    args = [a for a in w[1:] if not a.startswith("-")] if tool != "npm" else w[1:]
    if tool in ("yarn", "pnpm", "bun"):
        if args[:1] and args[0] in ("add", "install", "i", "remove", "up", "upgrade", "dev", "start"):
            if args[0] in ("dev", "start"):
                return ("deny", RUN_ALT)
            return ("ask", "Adding or changing packages needs the owner's OK. Say which package and why.")
        return None
    first = next((a for a in args if not a.startswith("-")), "")
    if first in ("install", "i", "ci", "add", "uninstall", "remove", "rm", "update", "up", "upgrade", "link"):
        return ("ask", "npm install/update changes package.json or node_modules. Ask the owner first and say which package and why.")
    if first == "start":
        return ("deny", RUN_ALT)
    if first in ("run", "run-script"):
        script = next((a for a in args[args.index(first) + 1:] if not a.startswith("-")), "")
        if script in ("dev", "start", "db:up", "db:down"):
            return ("deny", f"`npm run {script}` starts or stops the app or the DB. {RUN_ALT}")
        if script == "db:migrate:revert":
            return ("ask", "Reverting a migration drops schema or data in the dev DB. The owner must agree; take a backup first (.claude/scripts/live/db-backup.sh).")
        if script == "db:seed:demo" and "--reset" in text:
            return ("ask", "`db:seed:demo -- --reset` deletes all business data in the dev DB. The owner must agree; take a backup first.")
        if script == "keys:generate" and "--force" in text:
            return ("ask", "`keys:generate -- --force` replaces the JWT keys and signs everyone out. The owner must agree.")
    return None


def check_next(w: list[str]) -> Decision | None:
    if len(w) >= 2 and w[1] in ("dev", "start"):
        return ("deny", f"`next {w[1]}` starts the app. {RUN_ALT}")
    return None


def check_docker(w: list[str]) -> Decision | None:
    if w[0] == "docker-compose":
        w = ["docker", "compose"] + w[1:]
    args = [a for a in w[1:]]
    if not args:
        return None
    if args[0] == "compose":
        files = [args[i + 1] for i, a in enumerate(args[:-1]) if a in ("-f", "--file")]
        with_value = ("-f", "--file", "--env-file", "-p", "--project-name", "--profile", "--project-directory")
        values = {args[i + 1] for i, a in enumerate(args[:-1]) if a in with_value}
        verbs = [a for a in args[1:] if not a.startswith("-") and a not in values]
        if any(f.rsplit("/", 1)[-1] == PROD_COMPOSE for f in files) and verbs[:1] != ["config"]:
            return ("deny", PROD_ALT)
        # The test database is Claude's to start and stop (owner's decision, 2026-11-26).
        if files and all(f.rsplit("/", 1)[-1] == TEST_COMPOSE for f in files):
            return None
        if any(v in ("up", "down", "start", "stop", "restart", "rm", "kill", "pause", "run", "create") for v in verbs):
            return ("deny", f"`docker compose` would start or stop containers. {RUN_ALT}")
        return None
    if args[0] in ("start", "stop", "restart", "kill", "rm", "rmi", "pause"):
        targets = [a for a in args[1:] if not a.startswith("-")]
        if targets and all(t == TEST_CONTAINER for t in targets) and args[0] != "rmi":
            return None
        return ("deny", f"`docker {args[0]}` changes the owner's containers. {RUN_ALT}")
    if args[0] in ("system", "volume", "image", "container", "builder", "network") and len(args) > 1 and args[1] in ("prune", "rm", "remove"):
        return ("deny", "Docker clean-ups can delete the owner's database volume and images. Tell the owner what to remove and let them do it.")
    if args[0] == "run" and "nextcon" in " ".join(args):
        return ("deny", f"Starting app or DB containers is the owner's job. {RUN_ALT}")
    return None


def check_env_write(w: list[str], raw_segment_targets: list[str]) -> Decision | None:
    files = [a for a in w[1:] if ENV_FILE.search(a)]
    writes = w[0] in ("tee", "cp", "mv", "rm", "truncate", "dd") or (w[0] in ("sed", "perl") and any(a.startswith("-i") or a == "-pi" for a in w[1:]))
    if (files and writes) or any(ENV_FILE.search(t) for t in raw_segment_targets):
        return ("ask", "This changes a .env file. The owner must agree: say which variable to add or change instead, or wait for their OK.")
    return None


def check_rm(w: list[str]) -> Decision | None:
    flags = "".join(a for a in w[1:] if a.startswith("-") and not a.startswith("--"))
    if "r" not in flags.lower() and "--recursive" not in w:
        return None
    danger = {"/", "~", "$HOME", ".", "..", "*", "./*", "src", ".git", "backups", "storage", "node_modules", ".claude"}
    targets = [a.rstrip("/") or "/" for a in w[1:] if not a.startswith("-")]
    hit = [t for t in targets if t in danger or t.startswith("~/") and t.count("/") <= 1]
    if hit:
        return ("deny", f"`rm -r {' '.join(hit)}` would delete project or home data. Delete only the specific files you created.")
    return None


def check_misc(w: list[str]) -> Decision | None:
    if w[0] == "open" and "-a" in w and any("docker" in a.lower() for a in w):
        return ("deny", f"Starting Docker Desktop is the owner's job. {RUN_ALT}")
    if w[0] == "brew" and len(w) >= 3 and w[1] == "services":
        return ("deny", RUN_ALT)
    if w[0] in ("pg_ctl", "postgres"):
        return ("deny", RUN_ALT)
    if w[0] in ("npx", "pnpx", "bunx") and len(w) >= 3 and w[1] == "next" and w[2] in ("dev", "start"):
        return ("deny", f"`next {w[2]}` starts the app. {RUN_ALT}")
    return None


def check_production(part: str) -> Decision | None:
    if re.search(r"(^|[\s=/])\.env\.production(?!\.example)\b", part):
        return ("deny", PROD_ALT)
    if re.search(r"\bNODE_ENV=production\b", part) and re.search(r"\b(db:|migrate|seed|psql|test-users)", part):
        return ("deny", PROD_ALT)
    return None


def decide(cmd: str, depth: int = 0) -> Decision | None:
    cmd = strip_heredocs(cmd)
    decisions: list[Decision] = []
    if depth < 3:
        for inner in inner_scripts(cmd):
            d = decide(inner, depth + 1)
            if d:
                decisions.append(d)
    bare = strip_quotes(cmd)
    for part in SEPARATORS.split(bare):
        targets = redirect_targets(part)
        prod = check_production(part)
        if prod:
            decisions.append(prod)
        for w in segments(part):
            head = w[0]
            d = None
            if head == "git":
                d = check_git(w)
            elif head == "gh":
                d = check_gh(w)
            elif head in ("npm", "yarn", "pnpm", "bun"):
                d = check_npm(w, part)
            elif head == "next":
                d = check_next(w)
            elif head in ("docker", "docker-compose"):
                d = check_docker(w)
            elif head == "rm":
                d = check_rm(w)
            d = d or check_misc(w) or check_env_write(w, targets)
            if d:
                decisions.append(d)
    if not decisions:
        return None
    denies = [d for d in decisions if d[0] == "deny"]
    return denies[0] if denies else decisions[0]


def respond(decision: Decision) -> None:
    kind, reason = decision
    print(json.dumps({
        "hookSpecificOutput": {
            "hookEventName": "PreToolUse",
            "permissionDecision": kind,
            "permissionDecisionReason": f"Project guard ({kind}): {reason}",
        }
    }))


CASES = [
    ("git status", None),
    ("git diff --stat && git log --oneline -5", None),
    ("git -C ../other status", None),
    ("git branch --show-current", None),
    ("git commit -m 'wip'", "deny"),
    ("git add -A", "deny"),
    ("git push origin main", "deny"),
    ("git checkout -b feature", "deny"),
    ("git reset --hard HEAD", "deny"),
    ("git stash", "deny"),
    ("git stash list", None),
    ("git clean -fd", "deny"),
    ("echo 'git push' > notes.txt", None),
    ('echo "run git commit later"', None),
    ("cat <<'EOF' > x.md\ngit commit -m done\nnpm run dev\nEOF", None),
    ("bash -c 'git push'", "deny"),
    ("npm run dev", "deny"),
    ("npm start", "deny"),
    ("npm run db:up", "deny"),
    ("npx next dev -p 3001", "deny"),
    ("cd app && PORT=3001 npx next start", "deny"),
    ("docker compose -f docker-compose.dev.yml up -d", "deny"),
    ("docker system prune -af", "deny"),
    ("docker volume rm nextcon_pg_dev", "deny"),
    ("docker exec nextcon-db-dev pg_dump -U nextcon -d nextcon -Fc", None),
    ("docker ps", None),
    ("npm install zod", "ask"),
    ("npm i", "ask"),
    ("npm run db:migrate:revert", "ask"),
    ("npm run db:seed:demo -- --reset", "ask"),
    ("npm run db:seed:demo", None),
    ("npm run keys:generate -- --force", "ask"),
    ("echo X=1 >> .env", "ask"),
    ("sed -i '' 's/a/b/' .env", "ask"),
    ("cat .env.example", None),
    ("echo hi > .env.example", None),
    ("npm run typecheck && npm test", None),
    ("rm -rf node_modules", "deny"),
    ("rm -rf /tmp/scratch/x", None),
    ("gh pr create --fill", "deny"),
    ("gh pr view 3", None),
    ("open -a Docker", "deny"),
    ("npx tsx --conditions=react-server scripts/seed.ts", None),
    ("npm run test:db:up", None),
    ("npm run test:db:down", None),
    ("npm run test:int", None),
    ("docker compose -f docker-compose.test.yml up -d --wait", None),
    ("docker compose -f docker-compose.test.yml -f docker-compose.dev.yml up -d", "deny"),
    ("docker stop nextcon-db-test", None),
    ("docker stop nextcon-db-dev", "deny"),
    ("docker compose -f docker-compose.prod.yml up -d app", "deny"),
    ("docker compose -f docker-compose.prod.yml --env-file .env.production.example config", None),
    ("docker compose -f docker-compose.prod.yml run --rm migrate", "deny"),
    ("cat .env.production", "deny"),
    ("cp .env.production.example /tmp/x", None),
    ("NODE_ENV=production npm run db:migrate", "deny"),
    ("NODE_ENV=production npx next build", None),
    ("cat <<'EOF' > notes.md\ndocker compose -f docker-compose.prod.yml up -d\nEOF", None),
]


def self_test() -> int:
    bad = 0
    for cmd, want in CASES:
        d = decide(cmd)
        got = d[0] if d else None
        if got != want:
            bad += 1
            print(f"FAIL: {cmd!r}: want {want}, got {got} ({d[1] if d else ''})")
    print(f"{len(CASES) - bad}/{len(CASES)} cases pass")
    return 1 if bad else 0


def main() -> int:
    if len(sys.argv) > 1 and sys.argv[1] == "--test":
        return self_test()
    try:
        data = json.load(sys.stdin)
    except (json.JSONDecodeError, ValueError):
        return 0
    if data.get("tool_name") != "Bash":
        return 0
    cmd = (data.get("tool_input") or {}).get("command") or ""
    d = decide(cmd)
    if d:
        respond(d)
    return 0


if __name__ == "__main__":
    sys.exit(main())
