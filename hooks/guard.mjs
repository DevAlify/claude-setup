#!/usr/bin/env node
// PreToolUse guard for Bash/PowerShell. Text analysis only: it catches the common
// shapes of a command, not every possible obfuscation (see README of the hook in the spec).
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { effectiveLevel, floorLevel, gitEnvWithoutRepoOverrides, requiredGates, validatePolicy } from "../skills/delegate/gravity.mjs";
import { evaluateMerge, maskHtmlComments, normalizeLevel, parsePrFlow } from "../skills/delegate/merge-policy.mjs";
import { queueStateFile } from "../skills/delegate/queue.mjs";

const CC = /^(feat|fix|docs|chore|refactor|test|perf|build|ci|style|revert|memory)(\([a-zA-Z0-9._/-]+\))?!?: .+/;

// ---------- text helpers ----------

// `\"` is an escape inside double quotes unless it closes the string (end or before space/operator), e.g. "C:\"
const escQ = (s, i) => s[i] === "\\" && s[i + 1] === '"' && i + 2 < s.length && !/[\s;|&]/.test(s[i + 2]);

// index of the last char of a $( ... ) or backtick substitution starting at s[i] (nested parens and quotes inside), or -1
function subEnd(s, i) {
  if (s[i] === "`") {
    const j = s.indexOf("`", i + 1);
    return j < 0 ? s.length - 1 : j;
  }
  if (s[i] !== "$" || s[i + 1] !== "(") return -1;
  let depth = 1;
  for (let j = i + 2; j < s.length; j++) {
    const c = s[j];
    if (c === "'" || c === '"') {
      const k = s.indexOf(c, j + 1);
      if (k < 0) return s.length - 1;
      j = k;
    } else if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return j;
  }
  return s.length - 1;
}

function split(s, mode) {
  const out = [];
  let cur = "";
  let q = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q !== "'") {
      const e = subEnd(s, i);
      if (e >= 0) {
        cur += s.slice(i, e + 1);
        i = e;
        continue;
      }
    }
    if (q) {
      if (q === '"' && escQ(s, i)) {
        cur += '\\"';
        i++;
        continue;
      }
      cur += c;
      if (c === q) q = null;
      continue;
    }
    if (c === '"' || c === "'") {
      q = c;
      cur += c;
      continue;
    }
    if (mode === "stmt") {
      if (c === ";" || c === "\n") (out.push(cur), (cur = ""));
      else if ((c === "&" && s[i + 1] === "&") || (c === "|" && s[i + 1] === "|")) (out.push(cur), (cur = ""), i++);
      else cur += c;
    } else if (c === "|") (out.push(cur), (cur = ""));
    else cur += c;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

function tokenize(s) {
  const toks = [];
  let cur = "";
  let has = false;
  let q = null;
  let quoted = false;
  let redirectTarget = false;
  const push = () => {
    if (!has) return;
    if (!redirectTarget) toks.push(cur);
    cur = "";
    has = false;
    quoted = false;
    redirectTarget = false;
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q !== "'") {
      const e = subEnd(s, i);
      if (e >= 0) {
        cur += s.slice(i, e + 1);
        has = true;
        i = e;
        continue;
      }
    }
    if (q) {
      if (q === '"' && escQ(s, i)) {
        cur += '"';
        i++;
      } else if (c === q) q = null;
      else cur += c;
      continue;
    }
    if (c === '"' || c === "'") (q = c), (has = true), (quoted = true);
    else if (/\s/.test(c)) push();
    else if (c === "\\" && (s[i + 1] === ">" || s[i + 1] === "<")) {
      cur += s[++i];
      has = true;
    } else if (c === ">" || c === "<" || (c === "&" && s[i + 1] === ">")) {
      // Drop the operator and consume its target as one shell word.
      if ((c === ">" || c === "<") && !quoted && /^(\d+|\*)$/.test(cur)) has = false;
      push();
      cur = "";
      redirectTarget = true;
      if (c === "&") i++;
      if (s[i] === ">" && s[i + 1] === ">") i++;
      else if (s[i + 1] === "&") i++;
    } else (cur += c), (has = true);
  }
  push();
  return toks;
}

const WRAPPERS = new Set(["sudo", "env", "command", "exec", "nohup", "time", "builtin", "&", "rtk"]);
const base = (t) => t.replace(/\\/g, "/").split("/").pop().toLowerCase().replace(/\.exe$/, "");

// tokens of one command, with env assignments and wrappers removed and the command name normalized
function cmdTokens(seg) {
  let t = tokenize(seg);
  // `rtk proxy|bypass <cmd>` is transparent too
  while (t.length && (/^\w+=/.test(t[0]) || WRAPPERS.has(base(t[0])))) {
    const rtk = base(t[0]) === "rtk";
    t = t.slice(1);
    if (rtk && ["proxy", "bypass"].includes(t[0])) t = t.slice(1);
  }
  if (t.length) t[0] = base(t[0]);
  return t;
}

const GIT_VAL = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace", "--exec-path"]);
const GIT_BOOL = new Set(["-p", "-P", "--no-pager", "--paginate", "--bare", "--no-replace-objects", "--literal-pathspecs"]);
// drops git global options so `git -C . push --force` looks like `git push --force`
function gitArgs(tokens) {
  let i = 1;
  for (;;) {
    const t = tokens[i];
    if (t === undefined) break;
    if (GIT_VAL.has(t)) i += 2;
    else if (/^--(git-dir|work-tree|namespace|exec-path)=/.test(t) || GIT_BOOL.has(t)) i += 1;
    else break;
  }
  return tokens.slice(i);
}

// ~ and $HOME become the user directory; on Windows msys /c/x becomes C:/x
const pathFix = (p, home) => {
  if (process.platform === "win32") p = p.replace(/^\/([a-zA-Z])(?=\/|$)/, (_, d) => `${d.toUpperCase()}:`);
  return p.replace(/^(~|\$HOME|\$\{HOME\})(?=\/|\\|$)/, () => home);
};

// effective directory of a git command: -C is cumulative (each relative to the previous), --work-tree/--git-dir simple forms
function gitDir(tokens, cwd, home) {
  const fix = (p) => pathFix(p, home);
  let dir = cwd ?? ".";
  let tree;
  let gdir;
  for (let i = 1; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === "-C") dir = resolve(dir, fix(tokens[++i] ?? "."));
    else if (t === "--work-tree") tree = resolve(dir, fix(tokens[++i] ?? "."));
    else if (t === "--git-dir") gdir = resolve(dir, fix(tokens[++i] ?? "."));
    else if (t.startsWith("--work-tree=")) tree = resolve(dir, fix(t.slice(12)));
    else if (t.startsWith("--git-dir=")) gdir = resolve(dir, fix(t.slice(10)));
    else if (GIT_VAL.has(t)) i++;
    else if (!/^--(namespace|exec-path)=/.test(t) && !GIT_BOOL.has(t)) break;
  }
  return tree ?? gdir ?? dir;
}

const cluster = (t, ch) => /^-[a-zA-Z]+$/.test(t) && ch.test(t);

function parseRepository(url) {
  return /[:/]([^:/\s]+)\/([^/\s]+?)(?:\.git)?\/?\s*$/.exec(String(url ?? "").trim());
}

export function parseOwner(url) {
  return parseRepository(url)?.[1] ?? null;
}

// ---------- rule 1: destructive ----------

const RM_NAMES = new Set(["rm", "ri", "del", "erase", "rd", "rmdir", "remove-item"]);
const CMD_STYLE = new Set(["del", "erase", "rd", "rmdir"]);
const PS_FORCE = /^-fo(r(c(e)?)?)?$/i;

function dangerousTarget(raw, loose) {
  let t = raw.replace(/\\/g, "/").toLowerCase();
  while (t.length > 1 && t.endsWith("/")) t = t.slice(0, -1);
  if (t.endsWith("/*") || t === "*") t = t.slice(0, -2) || (t === "*" ? "*" : "/");
  if (t === "") t = "/";
  if (["/", "~", "$home", "${home}", "$env:userprofile", "%userprofile%"].includes(t)) return true;
  if (/^[a-z]:$/.test(t) || /^\/[a-z]$/.test(t)) return true;
  if (/^([a-z]:|\/[a-z])\/users\/[^/]+$/.test(t)) return true;
  return loose && [".", "..", "*"].includes(t);
}

const SQL = /\b(drop\s+(database|schema|table)|truncate)\b/i;
const rule = (decision, reason) => ({ decision, reason: `[guard] ${reason}` });

function sqlArgs(cmd, tokens) {
  if (cmd === "sqlite3") return tokens.slice(1);
  const out = [];
  for (let i = 1; i < tokens.length; i++) {
    const t = tokens[i];
    if (["-c", "-e", "--command", "--execute"].includes(t)) out.push(tokens[++i] ?? "");
    else if (/^--(command|execute)=/.test(t)) out.push(t.split("=").slice(1).join("="));
    else if (/^-[ce]./.test(t)) out.push(t.slice(2));
  }
  return out;
}

function destructive(cmd, tokens, ctx) {
  const rest = tokens.slice(1);
  if (RM_NAMES.has(cmd)) {
    const isFlag = (t) => t.startsWith("-") || (CMD_STYLE.has(cmd) && /^\/[a-z]$/i.test(t));
    const flags = rest.filter(isFlag);
    const rec = flags.some(
      (f) => /^--recursive$/.test(f) || (CMD_STYLE.has(cmd) && /^\/s$/i.test(f)) || (cluster(f, /[rR]/) && !PS_FORCE.test(f)),
    );
    const force = flags.some((f) => f === "--force" || PS_FORCE.test(f) || (cluster(f, /[fF]/) && !/^-(Confirm|Verbose)/i.test(f)));
    if (!rec || (cmd === "rm" && !ctx.ps && !force)) return null;
    const loose = cmd === "rm" && force;
    if (rest.filter((t) => !isFlag(t)).some((t) => dangerousTarget(t, loose)))
      return rule("deny", "remoção recursiva em raiz, home ou pasta de usuário. Apague só o caminho exato da pasta do projeto (ex.: node_modules, dist).");
    return null;
  }
  if (cmd === "taskkill" && rest.some((t) => t.toLowerCase() === "/im"))
    return rule("deny", "taskkill /IM derruba todos os processos com esse nome (já derrubou o Node do MCP e do Codex). Mate processo só pelo PID: taskkill /PID <pid>.");
  if (["stop-process", "spps", ...(ctx.ps ? ["kill"] : [])].includes(cmd) && rest.some((t) => /^-n(a(m(e)?)?)?$/i.test(t)))
    return rule("deny", "Stop-Process -Name derruba todos os processos com esse nome. Mate processo só pelo PID: Stop-Process -Id <pid>.");
  if (["pkill", "killall"].includes(cmd) && rest.flatMap((t) => t.split(/\s+/)).some((t) => ["node", "chrome", "code"].includes(base(t))))
    return rule("deny", `${cmd} de node/chrome/code derruba processos de outras sessões. Mate processo só pelo PID: kill <pid>.`);
  if (["prisma", "npx", "pnpm", "yarn", "bunx", "bun", "npm"].includes(cmd) && tokens.some((t) => base(t) === "prisma")) {
    const has = (...seq) => tokens.some((_, i) => seq.every((s, k) => tokens[i + k] === s));
    if (has("migrate", "reset") || (has("db", "push") && tokens.includes("--force-reset")))
      return rule("deny", "prisma migrate reset / db push --force-reset apaga o banco. Use prisma migrate dev ou uma migração nova com plano de rollback aprovado.");
  }
  if (["psql", "mysql", "sqlite3"].includes(cmd) && sqlArgs(cmd, tokens).some((a) => SQL.test(a)))
    return rule("deny", "SQL destrutivo (DROP DATABASE/SCHEMA/TABLE, TRUNCATE) na linha de comando. Faça por migração revisada, com rollback aprovado.");
  return null;
}

// The delegate bridge parks out-of-scope files in stashes with this subject; dropping one is routine cleanup.
const DELEGATE_STASH = /^On [^:]+: delegate:[A-Za-z0-9._-]+ out-of-scope$/;
// Only as the whole command: indexes shift after each drop, so a chain or a loop could reach other stashes.
// No ".." in -C: the hook resolves it lexically and git follows symlinks, so they could look at different repos.
const SOLO_STASH_DROP = /^\s*git(\s+-C\s+(?:~\/)?(?!(?:[^\s]*\/)?\.\.(?:\/|\s))[A-Za-z0-9_.\/-]+)?\s+stash\s+drop\s+stash@\{\d+\}\s*$/;

function gitAsk(rest, stashSubject) {
  const [sub, ...a] = rest;
  const ask = (m) => rule("ask", m);
  if (sub === "push") {
    if (a.some((t) => t === "--force" || cluster(t, /f/)))
      return ask("git push --force reescreve o histórico remoto. Prefira --force-with-lease --force-if-includes.");
    if (a.some((t) => !t.startsWith("-") && t.startsWith("+")))
      return ask("refspec com + equivale a push --force. Prefira --force-with-lease.");
  }
  if (sub === "reset" && a.includes("--hard")) return ask("git reset --hard descarta mudanças não commitadas.");
  if (sub === "clean" && a.some((t) => t === "--force" || cluster(t, /f/))) return ask("git clean -f apaga arquivos não rastreados sem volta. Rode antes com -n.");
  if (sub === "checkout") {
    const i = a.indexOf("--");
    if (a[0] === "." || (i >= 0 && a[i + 1] === ".")) return ask("git checkout -- . descarta todas as mudanças do diretório.");
  }
  if (sub === "restore" && a.includes(".") && !(a.includes("--staged") && !a.includes("--worktree")))
    return ask("git restore . descarta todas as mudanças do diretório.");
  if (sub === "stash" && ["drop", "clear"].includes(a[0])) {
    const refs = a.slice(1);
    const bridge = a[0] === "drop" && refs.length === 1 && /^stash@\{\d+\}$/.test(refs[0]) && DELEGATE_STASH.test(stashSubject?.(refs[0]) ?? "");
    if (!bridge) return ask("git stash drop/clear apaga trabalho guardado.");
  }
  if (sub === "branch" && a.includes("-D")) return ask("git branch -D apaga a branch mesmo sem merge.");
  return null;
}

// ---------- rule 2: atomic commit ----------

function commitRule(rest) {
  const a = rest.slice(1);
  let all = false;
  let msg;
  for (let i = 0; i < a.length; i++) {
    const t = a[i];
    if (t === "--all") all = true;
    else if (t === "--message" || t === "-m") msg ??= a[++i];
    else if (t.startsWith("--message=")) msg ??= t.slice(10);
    else if (/^-m./.test(t)) msg ??= t.slice(2);
    else if (cluster(t, /a/)) {
      all = true;
      if (t.endsWith("m")) msg ??= a[++i];
    } else if (cluster(t, /m$/)) msg ??= a[++i];
  }
  if (all) return rule("deny", "commit -a/-am inclui tudo que está rastreado. Adicione os arquivos da mudança pelo nome (git add <arquivo>), um commit por mudança lógica.");
  if (msg === undefined || /\$\(|`/.test(msg)) return null;
  if (CC.test(msg) || msg.startsWith("Merge ") || msg.startsWith('Revert "')) return null;
  return rule("deny", 'mensagem fora do Conventional Commits. Use "tipo(escopo): descrição" com tipo em feat|fix|docs|chore|refactor|test|perf|build|ci|style|revert|memory.');
}

function addRule(rest) {
  if (rest.slice(1).some((t) => t === "--all" || t === "--update" || t === "." || t === "*" || cluster(t, /[Au]/)))
    return rule("deny", "git add em massa (-A, -u, ., *). Adicione os arquivos da mudança pelo nome, um commit por mudança lógica.");
  return null;
}

// ---------- rule 4: no direct work on main ----------

const MAIN = new Set(["main", "master"]);
const NO_MAIN = "crie uma branch (git switch -c feat/...) e abra PR.";
const PUSH_VAL = new Set(["-o", "--push-option", "--receive-pack", "--exec", "--repo"]);

// the first commit of an empty repository is allowed
function commitOnMain(dir, deps) {
  const b = deps.branch?.(dir);
  if (!MAIN.has(b) || !deps.hasCommits?.(dir)) return null;
  return rule("deny", `commit direto na ${b} não é permitido; ${NO_MAIN}`);
}

function pushToMain(rest, dir, deps) {
  const pos = [];
  let repoFlag = false;
  for (let i = 1; i < rest.length; i++) {
    const t = rest[i];
    // a bulk push always reaches main
    if (["--all", "--branches", "--mirror"].includes(t)) return rule("deny", `push coletivo (${t}) inclui a main; ${NO_MAIN}`);
    if (t === "--repo" || t.startsWith("--repo=")) repoFlag = true;
    if (PUSH_VAL.has(t)) i++;
    else if (!t.startsWith("-")) pos.push(t);
  }
  // with --repo the remote is given, so every positional is a refspec
  if (repoFlag) pos.unshift("");
  // no refspec, or HEAD, pushes the current branch
  const dst = (r) => r.replace(/^\+/, "").split(":").pop().replace(/^refs\/heads\//, "");
  if (pos.length <= 1 && rest.includes("--tags")) return null; // tags only
  const current = () => deps.branch?.(dir);
  const targets = pos.length > 1 ? pos.slice(1).map((r) => (dst(r) === "HEAD" ? current() : dst(r))) : [current()];
  const hit = targets.find((t) => MAIN.has(t));
  return hit ? rule("deny", `push para a ${hit} não é permitido; ${NO_MAIN}`) : null;
}

// ---------- rule 3: merge gate ----------

const VAL_FLAGS = new Set(["-b", "--body", "-F", "--body-file", "-t", "--subject", "-A", "--author-email"]);
const PR_URL = /^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/pull\/\d+\/?$/i;
const GH_TIMEOUT = 6_000;
const GIT_TIMEOUT = 8_000;
const MERGE_TIMEOUT = 15_000;
const ORIGIN_MAIN = "refs/remotes/origin/main";
const LOCAL_POLICY_PATH = ".claude/gravity.json";
const accountFor = (config, owner) => Object.entries(config?.accounts ?? {})
  .find(([key]) => key.toLowerCase() === String(owner).toLowerCase())?.[1];

function* policyLines(body) {
  let fence;
  for (const line of maskHtmlComments(body).split(/\r\n?|\n/)) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (marker?.[1].startsWith(fence) && !marker[2].trim()) fence = undefined;
    } else if (marker) {
      fence = marker[1];
    } else if (!/^(?: {4}| {0,3}\t|\s*>)/.test(line)) {
      yield line.trim();
    }
  }
}

function hasTechLeadApproval({ comments, headSha }, allowedAuthors) {
  const authors = new Set(allowedAuthors.map((author) => author.toLowerCase()));
  const head = headSha.toLowerCase();
  for (const { body, author } of comments) {
    if (!authors.has(author?.toLowerCase())) continue;
    for (const line of policyLines(body)) {
      const approval = /^final-review:[ \t]*APPROVE[ \t]+tech-lead[ \t]+([0-9a-fA-F]{40})$/.exec(line);
      if (approval?.[1].toLowerCase() === head) return true;
    }
  }
  return false;
}

// ---------- review waiver (test, text or simple screen; config.reviewWaiver maps a repository to { check, screens }) ----------

const TEST_FILE = /(?:\.(?:spec|test)\.[cm]?[jt]sx?|(?:^|\/)test_[^/]+\.py)$/i;
const TEXT_FILE = /\.md$/i;
const RULE_TEXT = /(?:^|\/)(?:CLAUDE|AGENTS|SKILL)\.md$|(?:^|\/)(?:\.claude|\.github|agents|hooks|skills)\//i;
const SCREEN_FILE = /^apps\/web\/.+\.(?:tsx|css)$/i;
const SCREEN_MAX_LINES = 200;
// A verdict line that refuses the commit it names.
const REFUSAL = /^[\w-]+:.*\b(?:CHANGES_REQUIRED|BLOCK(?:ED)?|FAIL)\b.*?\b([0-9a-f]{7,40})\b/i;
const WAIVED = {
  teste: (path) => TEST_FILE.test(path),
  texto: (path) => TEXT_FILE.test(path) && !RULE_TEXT.test(path),
  // Closed list: a file name does not show whether a screen handles money or access.
  "tela-simples": (path, screens) => TEST_FILE.test(path) || WAIVED.texto(path) ||
    (SCREEN_FILE.test(path) && floorLevel([path], { rules: screens.map((pattern) => ({ pattern, level: "media" })) }) === "media"),
};

function waiverKind({ comments, headSha }, allowedAuthors) {
  const authors = new Set(allowedAuthors.map((author) => author.toLowerCase()));
  for (const { body, author } of comments) {
    if (!authors.has(author?.toLowerCase())) continue;
    for (const line of policyLines(body)) {
      const waiver = /^review-waiver:[ \t]*(teste|texto|tela-simples)[ \t]+([0-9a-fA-F]{40})$/.exec(line);
      if (waiver?.[2].toLowerCase() === headSha.toLowerCase()) return waiver[1];
    }
  }
}

function hasRefusal({ comments, headSha }, allowedAuthors) {
  const authors = new Set(allowedAuthors.map((author) => author.toLowerCase()));
  const head = headSha.toLowerCase();
  let blocked = false;
  for (const { body, author } of comments) {
    const lines = [...policyLines(body)];
    if (lines.some((line) => { const sha = REFUSAL.exec(line)?.[1]; return sha && head.startsWith(sha.toLowerCase()); })) return true;
    const first = lines.find(Boolean) ?? "";
    if (first.startsWith("BLOCKED")) blocked = true;
    else if (authors.has(author?.toLowerCase()) && /^UNBLOCKED[ \t]+([0-9a-f]{40})[ \t]+\S/i.exec(first)?.[1].toLowerCase() === head) blocked = false;
  }
  return blocked;
}

// Returns why the waiver does not hold, or undefined when the PR may merge without a reviewer.
function waiverRefusal(kind, { pr, repo, config, matchHead, rules, refused }) {
  const { check: required, screens = [] } = Object.entries(config?.reviewWaiver ?? {})
    .find(([name]) => name.toLowerCase() === repo.toLowerCase())?.[1] ?? {};
  if (!required) return `${repo} não está em reviewWaiver no contexto local.`;
  if (matchHead !== pr.headRefOid) return `use --match-head-commit ${pr.headRefOid}.`;
  if (refused) return "há reprovação ou BLOCKED aberto neste HEAD.";
  if (pr.reviewDecision === "CHANGES_REQUESTED") return "a revisão do GitHub pede alterações.";
  if ([...policyLines(pr.body)].some((line) => /^(?:[-+*][ \t]+)?\**(?:Risco|Gravidade):\**[ \t]*alt[oa]\b/i.test(line)))
    return "o PR declara nível alto.";
  const files = pr.files;
  if (!Array.isArray(files) || !files.length || files.length !== pr.changedFiles) return "a lista de arquivos do PR está vazia ou incompleta.";
  const outside = files.find((file) => typeof file?.path !== "string" || !["ADDED", "MODIFIED"].includes(file.changeType) || !WAIVED[kind](file.path, screens));
  if (outside) return `${outside.path} não cabe em ${kind} (ou foi removido ou renomeado).`;
  if (floorLevel(files.map((file) => file.path), { rules }) === "alta") return "o PR toca um caminho de nível alto.";
  const lines = files.filter((file) => SCREEN_FILE.test(file.path) && !TEST_FILE.test(file.path))
    .reduce((sum, file) => sum + file.additions + file.deletions, 0);
  if (!(lines <= SCREEN_MAX_LINES)) return `a tela muda ${lines} linhas; o limite é ${SCREEN_MAX_LINES}.`;
  const checks = pr.checks ?? [];
  const passed = (check) => check.status === "COMPLETED" && check.conclusion === "SUCCESS";
  if (!checks.some((check) => check.name === required && passed(check)) ||
    !checks.every((check) => passed(check) || (check.status === "COMPLETED" && ["SKIPPED", "NEUTRAL"].includes(check.conclusion))))
    return `os testes automáticos não estão todos verdes (obrigatório: ${required}).`;
}

const pauseDetail = (pause) => (typeof pause.reason === "string"
  ? Array.from(pause.reason.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, "").trim()).slice(0, 200).join("")
  : "") || "motivo não informado";

function mergeRule(tokens, ctx, cwd, warn) {
  const pos = [];
  const flags = [];
  let repo;
  let matchHead;
  for (let i = 1; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === "-R" || t === "--repo") repo = tokens[++i];
    else if (t.startsWith("--repo=")) repo = t.slice(7);
    else if (t.startsWith("-R=")) repo = t.slice(3);
    else if (t === "--match-head-commit") matchHead = tokens[++i];
    else if (t.startsWith("--match-head-commit=")) matchHead = t.slice("--match-head-commit=".length);
    else if (VAL_FLAGS.has(t)) i++;
    else if (t.startsWith("-")) flags.push(t);
    else pos.push(t);
  }
  if (pos[0] !== "pr" || pos[1] !== "merge") return null;
  // repo from -R/--repo (optionally with host) or from a PR URL selector
  const url = /^https?:\/\/([^/]+)\/([^/]+)\/([^/]+)\/pull\/\d+/i.exec(pos[2] ?? "");
  const parts = (repo ?? "").split("/");
  const host = parts.length === 3 ? parts.shift() : url?.[1];
  let localPolicyIssue;
  try {
    const explicitOwner = (parts.length === 2 && parts[0]) || url?.[2];
    const owner = explicitOwner ?? ctx.owner(cwd);
    if (!explicitOwner) ctx.deps.checkMergeDeadline?.();
    if (!ctx.listed(owner)) return null;
    if (flags.some((f) => f === "--squash" || cluster(f, /s/)))
      return rule("deny", "squash merge não é permitido (perde o histórico atômico). Use --merge.");
    if (flags.some((f) => f === "--rebase" || cluster(f, /r/)))
      return rule("deny", "rebase não é permitido: use gh pr merge --merge (merge commit preserva os commits atômicos e permite reverter o PR inteiro)");
    const args = [...pos.slice(2), ...(repo ? ["-R", repo] : [])];
    const pr = ctx.deps.prInfo(args, owner, cwd);
    ctx.deps.checkMergeDeadline?.();
    if (!pr || typeof pr.headRefOid !== "string") throw new Error("resposta inválida do gh");
    const target = PR_URL.exec(pr.url ?? "");
    if (target && !ctx.listed(target[1])) return null;
    const baseOwner = target?.[1] ?? owner;
    const name = target?.[2] ?? (parts.length === 2 ? parts[1] : url?.[3]) ?? ctx.deps.remoteRepo?.(cwd);
    let policy;
    try {
      policy = ctx.deps.mergePolicy?.(baseOwner, name, warn) ?? { mode: ctx.deps.policyMode?.(baseOwner, name, warn) };
    } catch (error) {
      return rule("deny", `${String(error?.message ?? error).split("\n")[0]}. Confira o arquivo de configuração da política de merge.`);
    }
    const { mode = "aviso", v4Levels = [], requireV4 = false, rules = [] } = policy;
    ctx.deps.checkMergeDeadline?.();
    const input = {
      headSha: pr.headRefOid,
      labels: pr.labels ?? [],
      comments: pr.comments ?? [],
      reviewDecision: pr.reviewDecision,
      ...parsePrFlow(pr.body),
      v4Levels,
    };
    const authors = {
      allowedAuthors: [accountFor(ctx.deps.config, baseOwner)].filter(Boolean),
    };
    const legacy = mode !== "valer" ? evaluateMerge({ ...input, ...authors, mode }) : null;
    let legacyDenial = legacy && !legacy.ok ? rule("deny", legacy.reasons[0]) : null;
    const waiver = legacyDenial && !input.labels.includes("no-automerge") && waiverKind(input, authors.allowedAuthors);
    if (waiver) {
      const local = ctx.deps.localMergePolicy?.(baseOwner, target?.[2], cwd)?.rules ?? [];
      const refusal = waiverRefusal(waiver, {
        pr, repo: `${baseOwner}/${name}`, config: ctx.deps.config, matchHead,
        rules: [...rules, ...local], refused: hasRefusal(input, authors.allowedAuthors),
      });
      legacyDenial = refusal ? rule("deny", `review-waiver recusado: ${refusal} Este PR precisa de 1 revisor.`) : null;
    }
    const skipAdvisoryEvaluation = legacy && (
      (pr.body === undefined && pr.mainSha === undefined) || (input.labels.includes("no-automerge") && legacyDenial)
    );
    const lookupMainSha = () => {
      try {
        return pr.mainSha ?? ctx.deps.mainSha?.(baseOwner, name, target ? "github.com" : host, cwd);
      } catch (error) {
        ctx.deps.checkMergeDeadline?.();
        if (!legacy) throw error;
        // In aviso, a missing base shows up in the integrate warning.
      }
    };
    // Finish the legacy checks before spending the remaining budget on local rules in aviso.
    const advisoryMainSha = legacy && !skipAdvisoryEvaluation ? lookupMainSha() : undefined;
    if (legacy) ctx.deps.checkMergeDeadline?.();

    const reasons = [];
    if (!legacy) {
      if (!target) reasons.push("a URL do PR retornada pelo gh não identifica um repositório no GitHub.");
      if (matchHead !== pr.headRefOid) reasons.push(`use --match-head-commit ${pr.headRefOid} para fixar o HEAD revisado do PR.`);
    }
    // Match the queue's high-risk declaration without changing the guard's Gravidade defaults.
    const highRisk = [...policyLines(pr.body)].some((line) => /^(?:[-+*][ \t]+)?(?:Risco:|\*\*Risco:\*\*)[ \t]*alt[oa]\b/i.test(line));
    const declaredLevel = highRisk ? "alta" : /^Gravidade:[ \t]*([^\r\n]+)/im.exec(pr.body ?? "")?.[1].trim() ?? pr.level;
    // gh reports only the destination path for a rename.
    const files = Array.isArray(pr.files) && pr.changedFiles === pr.files.length &&
      !pr.files.some((file) => file?.changeType === "RENAMED")
      ? pr.files
      : null;
    const paths = files?.map((file) => typeof file?.path === "string" ? file.path : null);
    const { rules: localRules = [], issue, checkoutUnknown } =
      ctx.deps.localMergePolicy?.(baseOwner, target?.[2], cwd) ?? {};
    localPolicyIssue = issue;
    const withLocalPolicyIssue = () => [...reasons, ...(localPolicyIssue ? [localPolicyIssue] : [])];
    const floor = !paths || (!legacy && localPolicyIssue)
      ? "alta"
      : floorLevel(paths, { rules: [...rules, ...localRules] });
    const level = effectiveLevel(normalizeLevel(declaredLevel), floor);
    let state;
    try {
      if (baseOwner && name) state = ctx.deps.queueState?.(`${baseOwner}/${name}`);
    } catch (error) {
      reasons.push(error.message);
    }
    const simplePause = floor === "simples" && state?.pausedLevels?.simples;
    if (state?.paused === true) {
      reasons.push(`Repositório pausado: ${pauseDetail(state)}. Retome com delegate.mjs queue <repo> --resume "<evidência>".`);
    } else if (simplePause && !hasTechLeadApproval(input, authors.allowedAuthors)) {
      reasons.push(`Nível simples pausado: ${pauseDetail(simplePause)}. Falta final-review: APPROVE tech-lead com o SHA completo do HEAD atual. Retome com delegate.mjs queue <repo> --resume "<evidência>" --level simples.`);
    }
    if (!legacy && target && reasons.length) return rule("deny", withLocalPolicyIssue().join(" "));
    const advisoryResult = () => {
      const warnings = withLocalPolicyIssue();
      return warnings.length
        ? { ...legacyDenial, warning: `[guard] política de merge em aviso. ${warnings.join(" ")}` }
        : legacyDenial;
    };
    if (skipAdvisoryEvaluation) return advisoryResult();
    const gatesLine = /^Gates:[ \t]*([^\r\n]*)/im.exec(pr.body ?? "")?.[1];
    const declaredGates = gatesLine?.split(/[\s,]+/).filter(Boolean) ?? pr.requiredGates ?? [];
    const mainSha = legacy ? advisoryMainSha : target ? lookupMainSha() : pr.mainSha;
    const result = evaluateMerge({
      ...input, ...authors, level, mainSha, mode: "valer",
      requiredGates: paths
        ? requiredGates(paths, level, declaredGates)
        : [...declaredGates, "dependencias"],
      requireV4: !legacy && requireV4,
    });
    if (!legacy) ctx.deps.checkMergeDeadline?.();
    reasons.push(...result.reasons);
    if (!legacy && checkoutUnknown && !hasTechLeadApproval(input, authors.allowedAuthors)) {
      reasons.push("Sem checkout confirmado, falta final-review APPROVE de tech-lead com o SHA completo do HEAD atual.");
    }
    if (!legacy) return reasons.length ? rule("deny", withLocalPolicyIssue().join(" ")) : null;
    return advisoryResult();
  } catch (e) {
    const detail = String(e?.message ?? e).split("\n")[0];
    const context = localPolicyIssue ? ` ${localPolicyIssue}` : "";
    return rule("deny", `não consegui conferir a revisão (${detail}). Rode gh auth status e tente de novo; sem conferência não há merge.${context}`);
  }
}

// ---------- engine ----------

const SHELLS = new Set(["bash", "sh", "zsh", "dash", "ksh"]);
const FETCH = new Set(["curl", "wget", "iwr", "irm", "invoke-webrequest", "invoke-restmethod"]);
const EXEC = new Set(["sh", "bash", "zsh", "iex", "invoke-expression"]);

function inner(cmd, tokens) {
  if (SHELLS.has(cmd)) {
    const i = tokens.findIndex((t, k) => k > 0 && /^-[a-zA-Z]*c$/.test(t));
    return i > 0 && tokens[i + 1] !== undefined ? { script: tokens[i + 1], ps: false } : null;
  }
  if (cmd === "cmd") {
    const i = tokens.findIndex((t) => /^\/[ck]$/i.test(t));
    return i > 0 ? { script: tokens.slice(i + 1).join(" "), ps: false } : null;
  }
  if (cmd === "powershell" || cmd === "pwsh") {
    const i = tokens.findIndex((t, k) => k > 0 && /^-c(o(m(m(a(n(d)?)?)?)?)?)?$/i.test(t));
    return i > 0 ? { script: tokens.slice(i + 1).join(" "), ps: true } : null;
  }
  return null;
}

const CD = new Set(["cd", "chdir", "set-location", "sl", "pushd", "push-location"]);

// st tracks the directory across statements: cd/pushd/Set-Location move it; an unresolvable target sets unknown
function scan(command, ctx, depth, out, st = { cwd: ctx.cwd, unknown: false }) {
  if (depth > 3) return;
  for (const stmt of split(command, "stmt")) {
    const pipeline = split(stmt, "pipe").map(cmdTokens).filter((t) => t.length);
    pipeline.forEach((t, i) => {
      if (FETCH.has(t[0]) && pipeline.slice(i + 1).some((n) => EXEC.has(n[0])))
        out.push(rule("deny", "baixar e executar script direto no shell (curl|sh, irm|iex). Baixe o arquivo, leia e só então execute."));
    });
    if (/\b(iex|invoke-expression)\b.*\b(iwr|irm|invoke-webrequest|invoke-restmethod)\b/i.test(stmt))
      out.push(rule("deny", "iex sobre download (iex (irm ...)). Baixe o arquivo, leia e só então execute."));
    for (const tokens of pipeline) {
      const cmd = tokens[0];
      const nested = inner(cmd, tokens);
      if (nested) scan(nested.script, { ...ctx, ps: nested.ps || ctx.ps }, depth + 1, out, { ...st });
      if (CD.has(cmd)) {
        const arg = tokens.slice(1).find((t) => !t.startsWith("-"));
        const target = arg === undefined ? "" : pathFix(arg, ctx.deps.home ?? homedir());
        if (!target || /[$`*?]/.test(target)) st.unknown = true;
        else (st.cwd = resolve(st.cwd ?? ".", target)), (st.unknown = false);
      }
      if (["popd", "pop-location"].includes(cmd)) st.unknown = true;
      const d = destructive(cmd, tokens, ctx);
      if (d) out.push(d);
      if (cmd === "git") {
        const rest = gitArgs(tokens);
        const a = ctx.deps.config?.gitAsk === "off" ? null : gitAsk(rest, (ref) => (st.unknown || depth > 0 || !SOLO_STASH_DROP.test(command) ? null : ctx.deps.stashSubject?.(gitDir(tokens, st.cwd, ctx.deps.home ?? homedir()), ref)));
        if (a) out.push(a);
        if (["add", "commit", "push"].includes(rest[0])) {
          const dir = gitDir(tokens, st.cwd, ctx.deps.home ?? homedir());
          if (ctx.listed(ctx.owner(dir))) {
            const rs = { add: () => [addRule(rest)], commit: () => [commitRule(rest), st.unknown ? null : commitOnMain(dir, ctx.deps)], push: () => [st.unknown ? null : pushToMain(rest, dir, ctx.deps)] };
            out.push(...rs[rest[0]]().filter(Boolean));
          }
        }
      }
      if (cmd === "gh" && ctx.env.GUARD_MERGE_GATE !== "off") {
        const r = mergeRule(tokens, ctx, st.cwd, (warning) => out.push({ warning }));
        if (r) out.push(r);
      }
    }
  }
}

export function decide({ tool, command, cwd }, deps) {
  if (!["Bash", "PowerShell"].includes(tool) || typeof command !== "string" || !command.trim()) return null;
  const owners = (deps.config?.owners ?? []).map((o) => o.toLowerCase());
  const cache = new Map();
  const ctx = {
    deps,
    cwd,
    ps: tool === "PowerShell",
    env: deps.env ?? process.env,
    owner(dir = cwd) {
      if (!cache.has(dir)) {
        try {
          cache.set(dir, deps.remoteOwner(dir) ?? null);
        } catch {
          cache.set(dir, null);
        }
      }
      return cache.get(dir);
    },
    listed: (o) => !!o && owners.includes(String(o).toLowerCase()),
  };
  const out = [];
  scan(command, ctx, 0, out);
  const decision = out.find((r) => r.decision === "deny") ?? out.find((r) => r.decision === "ask") ?? null;
  const warnings = out.flatMap((r) => r.warning ? [r.warning] : []);
  return warnings.length ? { ...decision, warning: warnings.join("\n") } : decision;
}

// ---------- real dependencies and entry point ----------

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

export function realDeps(cwd, config, {
  exec = execFileSync, spawn = spawnSync, now = () => performance.now(),
  readQueueState = (path) => readFileSync(path, "utf8"),
} = {}) {
  const opts = (extra) => ({ encoding: "utf8", timeout: GIT_TIMEOUT, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], ...(cwd ? { cwd } : {}), ...extra });
  const tokens = new Map();
  const githubAliases = new Map();
  const deadline = now() + MERGE_TIMEOUT;
  const checkMergeDeadline = () => {
    const remaining = Math.floor(deadline - now());
    if (remaining <= 0) throw new Error("a conferência do merge excedeu o prazo de 15 s");
    return remaining;
  };
  const isGitHubAlias = (host) => {
    if (!/^[A-Za-z0-9._-]+$/.test(host) || host.startsWith("-")) return false;
    if (!githubAliases.has(host)) {
      githubAliases.set(host, false);
      const timeout = Math.min(5000, checkMergeDeadline());
      const result = spawn("ssh", ["-G", host], opts({ shell: false, timeout, killSignal: "SIGKILL" }));
      const hostname = /^hostname[ \t]+(\S+)[ \t]*\r?$/m.exec(result.stdout ?? "")?.[1];
      githubAliases.set(host, !result.error && result.status === 0 && hostname?.toLowerCase() === "github.com");
    }
    return githubAliases.get(host);
  };
  const readPolicyGit = (dir, args) => {
    const timeout = Math.min(GIT_TIMEOUT, checkMergeDeadline());
    const output = exec("git", args, opts({ cwd: dir, env: gitEnvWithoutRepoOverrides(), timeout, killSignal: "SIGKILL" }));
    checkMergeDeadline();
    return output;
  };
  const origin = (dir) => {
    const timeout = Math.min(GIT_TIMEOUT, checkMergeDeadline());
    return exec("git", ["remote", "get-url", "origin"], opts({ cwd: dir || undefined, timeout, killSignal: "SIGKILL" }));
  };
  const runGh = (args, env, dir, operation) => {
    const timeout = Math.min(GH_TIMEOUT, checkMergeDeadline());
    let output;
    try {
      output = exec("gh", args, opts({ env, cwd: dir || undefined, timeout, killSignal: "SIGKILL" }));
    } catch (error) {
      checkMergeDeadline();
      const reason = error.code === "ETIMEDOUT" ? "tempo limite da chamada" : "falha no gh";
      let detail = "";
      if (error.code !== "ETIMEDOUT" && args[0] === "pr" && args[1] === "view") {
        detail = (error.stderr?.toString() ?? "").split(/[\r\n]/, 1)[0].replace(/[\u0000-\u001f\u007f]/g, "");
        for (const [name, token] of Object.entries(env)) {
          if (token && /^(GH|GITHUB)(_ENTERPRISE)?_TOKEN$/i.test(name))
            detail = detail.replaceAll(token, "[redacted]");
        }
        detail = detail.trim().slice(0, 200);
      }
      throw new Error(`${operation}: ${reason}${detail ? `: ${detail}` : ""}`);
    }
    checkMergeDeadline();
    return output;
  };
  const gh = (args, owner, dir, operation) => {
    const acct = accountFor(config, owner);
    const env = { ...process.env };
    if (acct) {
      const key = owner.toLowerCase();
      if (!tokens.has(key)) tokens.set(key, runGh(["auth", "token", "--user", acct], env, dir, "obter a credencial do GitHub").trim());
      env.GH_TOKEN = tokens.get(key);
    }
    return runGh(args, env, dir, operation);
  };
  return {
    config,
    env: process.env,
    checkMergeDeadline,
    remoteOwner: (dir) => {
      try {
        return parseOwner(origin(dir));
      } catch {
        return null;
      }
    },
    remoteRepo: (dir) => parseRepository(origin(dir))?.[2],
    branch: (dir) => {
      try {
        return exec("git", ["branch", "--show-current"], opts({ cwd: dir || undefined })).trim();
      } catch {
        return null;
      }
    },
    stashSubject: (dir, ref) => {
      try {
        return exec("git", ["log", "-1", "--format=%s", ref, "--"], opts({ cwd: dir || undefined })).trim();
      } catch {
        return null;
      }
    },
    hasCommits: (dir) => {
      try {
        exec("git", ["rev-parse", "-q", "--verify", "HEAD"], opts({ cwd: dir || undefined }));
        return true;
      } catch {
        return false;
      }
    },
    mergePolicy: (owner, repo) => {
      let raw;
      try {
        const cwd = resolve(import.meta.dirname, "..");
        raw = readPolicyGit(cwd, ["show", `${ORIGIN_MAIN}:skills/delegate/gravity-map.json`]);
      } catch (error) {
        const detail = (error.stderr?.toString().trim() || error.message).split(/\r?\n/, 1)[0];
        throw new Error(`não consegui ler gravity-map.json de origin/main: ${detail}. Confira se ~/.claude é o checkout do claude-setup e rode git fetch nele`, { cause: error });
      }
      const invalidMap = (detail, options) => new Error(
        `gravity-map.json inválido: ${detail}. Para liberar o merge, corrija o mapa na main com um merge pela interface do GitHub e rode git fetch no ~/.claude`,
        options,
      );
      let map;
      try {
        map = JSON.parse(raw);
      } catch {
        throw invalidMap("JSON malformado");
      }
      if (!isRecord(map) || (map.repos !== undefined && !isRecord(map.repos))) {
        throw invalidMap("esperado um objeto de configuração com repos como objeto");
      }
      const repos = Object.entries(map.repos ?? {});
      for (const [name, entry] of repos) {
        if (!isRecord(entry) || (entry.mode !== undefined && !["aviso", "valer"].includes(entry.mode))) {
          throw invalidMap(`configuração ou mode inválido para ${name}`);
        }
        if (entry.requireV4 !== undefined && typeof entry.requireV4 !== "boolean") {
          throw invalidMap(`requireV4 deve ser booleano para ${name}`);
        }
        try {
          validatePolicy({ v4Levels: entry.v4Levels }, name);
        } catch (error) {
          throw invalidMap(`v4Levels deve ser uma lista de simples ou media para ${name}`, { cause: error });
        }
      }
      const key = `${owner}/${repo}`.toLowerCase();
      const entry = repos.find(([name]) => name.toLowerCase() === key)?.[1] ?? {};
      return { ...entry, rules: [...(map.default ?? []), ...(entry.rules ?? [])] };
    },
    localMergePolicy: (owner, repo, dir) => {
      const unknownCheckout = {
        checkoutUnknown: true,
        issue: `Não consegui identificar o checkout do repositório do PR para ler ${LOCAL_POLICY_PATH} de origin/main. Piso aplicado: alta.`,
      };
      if (!dir || !owner || !repo) return unknownCheckout;
      try {
        const origin = readPolicyGit(dir, ["remote", "get-url", "origin"]).trim();
        const target = /^(?:(?:https?|ssh|git):\/\/(?:[^@/\s]+@)?github\.com(?::\d+)?\/|(?:[^@/\s]+@)?github\.com:)([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i.exec(origin)?.[1];
        const expected = `${owner}/${repo}`.toLowerCase();
        if (target?.toLowerCase() !== expected) {
          const sshOrigin = /^(?:ssh:\/\/git@([^/]+)\/|git@([^:]+):)([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i.exec(origin);
          if (sshOrigin?.[3].toLowerCase() !== expected || !isGitHubAlias(sshOrigin[1] ?? sshOrigin[2])) {
            return unknownCheckout;
          }
        }
      } catch {
        return unknownCheckout;
      }

      let raw;
      try {
        raw = readPolicyGit(dir, ["show", `${ORIGIN_MAIN}:${LOCAL_POLICY_PATH}`]);
      } catch {
        try {
          if (readPolicyGit(dir, ["ls-tree", ORIGIN_MAIN, "--", LOCAL_POLICY_PATH]) === "") return {};
        } catch {
          // Only a successful tree lookup can establish that the file is absent.
        }
        return { issue: `Não consegui ler ${LOCAL_POLICY_PATH} de origin/main. Piso aplicado: alta.` };
      }
      try {
        const local = JSON.parse(raw);
        const localRules = local?.rules === undefined ? [] : local.rules;
        if (isRecord(local) && Array.isArray(localRules) && localRules.every((entry) =>
          isRecord(entry) && typeof entry.pattern === "string" && entry.pattern.trim() &&
          ["simples", "media", "alta"].includes(entry.level))) return { rules: localRules };
      } catch {
        // Report invalid JSON and invalid rules with the same file-specific diagnostic.
      }
      return { issue: `${LOCAL_POLICY_PATH} inválido em origin/main. Piso aplicado: alta.` };
    },
    queueState: (repo) => {
      const path = queueStateFile(repo);
      try {
        return JSON.parse(readQueueState(path));
      } catch (error) {
        if (error.code !== "ENOENT") {
          throw new Error(`Não consegui ler o estado da fila em ${path}. Confira o arquivo antes de tentar de novo.`);
        }
        return undefined;
      }
    },
    mainSha: (owner, repo, host, dir) => {
      const path = `repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/ref/heads/main`;
      return gh(["api", ...(host ? ["--hostname", host] : []), "--jq", ".object.sha", "--", path], owner, dir, "consultar o SHA da main").trim();
    },
    prInfo: (args, owner, dir) => {
      const j = JSON.parse(gh(["pr", "view", ...args, "--json", "headRefOid,reviewDecision,labels,comments,body,url,files,changedFiles,statusCheckRollup"], owner, dir, "consultar o PR"));
      return {
        url: j.url,
        headRefOid: j.headRefOid,
        reviewDecision: j.reviewDecision,
        body: j.body,
        files: j.files,
        changedFiles: j.changedFiles,
        checks: (j.statusCheckRollup ?? []).map((c) => c.__typename === "StatusContext"
          ? { name: c.context, status: "COMPLETED", conclusion: c.state }
          : { name: c.name, status: c.status, conclusion: c.conclusion }),
        labels: (j.labels ?? []).map((l) => l.name),
        comments: (j.comments ?? []).map((c) => ({ body: c.body, author: c.author?.login })),
      };
    },
  };
}

// Base config ships with the setup; ~/.claude/context/config.json (local, not versioned) overrides it.
export function loadConfig(read = (p) => readFileSync(p, "utf8"), home = homedir()) {
  const base = JSON.parse(read(fileURLToPath(new URL("./guard.config.json", import.meta.url))));
  let local = {};
  let raw = null;
  try {
    raw = read(resolve(home, ".claude", "context", "config.json"));
  } catch {}
  if (raw !== null) {
    try {
      local = JSON.parse(raw) ?? {};
    } catch (e) {
      console.error(`[guard] ~/.claude/context/config.json inválido, ignorado: ${e.message}`);
    }
  }
  const merged = { ...base, ...local };
  if (!Array.isArray(merged.owners)) merged.owners = [];
  return merged;
}

function main() {
  let input;
  try {
    input = JSON.parse(readFileSync(0, "utf8"));
  } catch (e) {
    console.error(`[guard] entrada inválida, seguindo sem checar: ${e.message}`);
    return;
  }
  try {
    const config = loadConfig();
    const cwd = input.cwd || process.cwd();
    const r = decide({ tool: input.tool_name, command: input.tool_input?.command, cwd }, realDeps(cwd, config));
    if (r)
      process.stdout.write(
        JSON.stringify({
          ...(r.warning ? { systemMessage: r.warning } : {}),
          ...(r.decision ? { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: r.decision, permissionDecisionReason: r.reason } } : {}),
        }),
      );
  } catch (e) {
    console.error(`[guard] erro interno, seguindo sem checar: ${e.message}`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
