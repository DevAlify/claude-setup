#!/usr/bin/env node
// SessionStart hook: warns when the repository has no graphify graph in its main checkout.
// Never blocks: it only adds context. Fails open on any error.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

// Main checkout of the repo that holds cwd: a path, "" outside a repo or in a bare one, or null when the repo
// has one but it cannot be located (linked worktree of a --separate-git-dir repo without core.worktree).
export function mainCheckout(cwd) {
  if (typeof cwd !== "string" || !cwd) return "";
  const git = (...args) => execFileSync("git", ["-C", cwd, ...args],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5000 }).trim();
  try {
    const [gitDir, commonDir, top] = git("rev-parse", "--path-format=absolute", "--git-dir", "--git-common-dir", "--show-toplevel").split("\n");
    if (gitDir === commonDir) return top; // main working tree, also with --separate-git-dir
    // linked worktree: the first entry of the list is the main working tree, or its git dir when that is separate
    const first = git("worktree", "list", "--porcelain").split("\n\n")[0].split("\n");
    if (first.includes("bare") || !first[0].startsWith("worktree ")) return "";
    // a candidate only counts when git itself says it is a working tree root of this same repository
    const isRoot = (dir) => {
      try {
        const [common, root] = execFileSync("git", ["-C", dir, "rev-parse", "--path-format=absolute", "--git-common-dir", "--show-toplevel"],
          { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5000 }).trim().split("\n");
        return common === commonDir && root === dir;
      } catch { return false; }
    };
    const listed = first[0].slice("worktree ".length);
    if (isRoot(listed)) return listed;
    let configured = "";
    try { configured = git("--git-dir", commonDir, "config", "--get", "core.worktree"); } catch { /* not set */ }
    const resolved = configured ? resolve(commonDir, configured) : ""; // git resolves it from the git dir
    return resolved && isRoot(resolved) ? resolved : null;
  } catch { return ""; }
}

export function sessionStartContext(cwd) {
  const main = mainCheckout(cwd);
  if (main === null) return "Não deu para localizar o checkout principal deste repositório, então a presença do grafo do graphify não foi verificada. Confira `graphify-out/graph.json` no checkout principal.";
  if (!main || existsSync(join(main, "graphify-out", "graph.json"))) return "";
  return `O repositório ${main} está sem grafo do graphify (obrigatório em todo repositório). Antes de explorar código, rode ` +
    "`graphify extract . --code-only` e `graphify cluster-only . --no-label` no checkout principal, com `graphify-out/` em `.git/info/exclude`.";
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const input = JSON.parse(readFileSync(0, "utf8"));
    const ctx = input.hook_event_name === "SessionStart" ? sessionStartContext(input.cwd) : "";
    if (ctx) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: ctx } }));
  } catch { /* fail open */ }
  process.exit(0);
}
