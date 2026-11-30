#!/usr/bin/env node
// SessionStart / PreToolUse(Edit|Write|MultiEdit) hook: reminds the house skills when their trigger shows up.
// Never blocks: it only adds context. Each reminder fires once per session. Fails open on any error.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

export const RULES = [
  {
    id: "db",
    re: /(^|\/)(migrations?|drizzle|prisma)\/|\.sql$|schema\.prisma$/i,
    text: "Arquivo de banco: carregue a skill `supabase-postgres-best-practices` e siga o `dba` (desenho antes da migração, revisão do SQL depois).",
  },
  {
    id: "front",
    re: /\.(tsx|jsx|vue|svelte|css|scss)$|(^|\/)components\//i,
    text: "Arquivo de front: mockup aprovado antes; componentes pela skill `shadcn`; `impeccable` e `web-design-guidelines` na revisão.",
  },
  {
    id: "auth",
    re: /(^|\/)(auth|session|sessions|security)\/|(^|\/)auth\.[cm]?[jt]sx?$|(password|token|crypto)[^/]*$/i,
    text: "Arquivo de auth ou segurança: tarefa alta; skill `security-review` e `security-reviewer` antes do merge.",
  },
];

// Context for a session that starts in a git repo whose main checkout has no graph (worktrees and subfolders included).
export function sessionStartContext(cwd) {
  if (typeof cwd !== "string" || !cwd) return "";
  let common;
  try {
    common = execFileSync("git", ["-C", cwd, "rev-parse", "--path-format=absolute", "--git-common-dir"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5000 }).trim();
  } catch { return ""; }
  const main = dirname(common);
  if (!common || existsSync(join(main, "graphify-out", "graph.json"))) return "";
  return `O repositório ${main} está sem grafo do graphify (obrigatório em todo repositório). Antes de explorar código, rode ` +
    "`graphify extract . --code-only` e `graphify cluster-only . --no-label` no checkout principal, com `graphify-out/` em `.git/info/exclude`.";
}

// Rules matched by an edited path, minus the ones already shown in this session.
export function matchRules(path, seen = []) {
  if (typeof path !== "string" || !path) return [];
  const p = path.replace(/\\/g, "/");
  return RULES.filter((r) => !seen.includes(r.id) && r.re.test(p));
}

const stateDir = () => process.env.SKILL_NUDGE_DIR ?? join(homedir(), ".local", "state", "skill-nudge");

function run(input) {
  const ev = input.hook_event_name;
  if (ev === "SessionStart") {
    const ctx = sessionStartContext(input.cwd);
    return ctx ? { hookSpecificOutput: { hookEventName: ev, additionalContext: ctx } } : null;
  }
  if (ev !== "PreToolUse") return null;
  const path = input.tool_input?.file_path;
  const file = join(stateDir(), `${String(input.session_id || "none").replace(/[^A-Za-z0-9_-]/g, "_")}.json`);
  let seen = [];
  try { seen = JSON.parse(readFileSync(file, "utf8")); } catch { /* first reminder of the session */ }
  const hits = matchRules(path, seen);
  if (!hits.length) return null;
  mkdirSync(stateDir(), { recursive: true });
  writeFileSync(file, JSON.stringify([...seen, ...hits.map((r) => r.id)]));
  return { hookSpecificOutput: { hookEventName: ev, additionalContext: hits.map((r) => r.text).join("\n") } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const out = run(JSON.parse(readFileSync(0, "utf8")));
    if (out) process.stdout.write(JSON.stringify(out));
  } catch { /* fail open */ }
  process.exit(0);
}
