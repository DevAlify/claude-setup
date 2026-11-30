#!/usr/bin/env node
// SessionStart hook: warns when the repository has no graphify graph in its main checkout.
// Never blocks: it only adds context. Fails open on any error.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// Main checkout of the repo that holds cwd; "" outside a repo, in a bare one, or when it cannot be told for sure
// (a missed warning is better than a false one).
export function mainCheckout(cwd) {
  if (typeof cwd !== "string" || !cwd) return "";
  const git = (...args) => execFileSync("git", ["-C", cwd, ...args],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5000 }).trim();
  try {
    const [gitDir, commonDir, top] = git("rev-parse", "--path-format=absolute", "--git-dir", "--git-common-dir", "--show-toplevel").split("\n");
    if (gitDir === commonDir) return top; // main working tree, also with --separate-git-dir
    // linked worktree: the first entry of the list is the main working tree
    const first = git("worktree", "list", "--porcelain").split("\n\n")[0].split("\n");
    const path = first[0].startsWith("worktree ") ? first[0].slice("worktree ".length) : "";
    return path && !first.includes("bare") && existsSync(join(path, ".git")) ? path : "";
  } catch { return ""; }
}

export function sessionStartContext(cwd) {
  const main = mainCheckout(cwd);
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
