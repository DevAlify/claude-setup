# Orquestração multimodelo: etapa 1, plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O Claude delega um cartão de tarefa ao Codex CLI local, de forma determinística por função, e recebe um resultado validado por schema, pronto para revisão cruzada e PR.

**Architecture:** Uma skill `delegate` em `~/.claude/skills/delegate/` contém a tabela de funções (`roles.json`), o schema do retorno, o template do cartão e uma ponte em Node (`delegate.mjs`). A ponte cria uma worktree, monta o prompt (agente + skills + cartão), roda `codex exec` e registra tudo em `agent-runs/<id>/`. O `sync-codex.mjs` espelha os nossos agentes e as skills de design no `~/.codex`.

**Tech Stack:** Node 24 (só módulos nativos, sem dependências npm), `node:test`, Codex CLI 0.159 (`codex exec`, `exec resume`, `exec review`, `--json`, `--output-schema`, `-o`), git worktree.

**Spec:** `~/.claude/docs/superpowers/specs/2026-10-01-orquestracao-multimodelo-design.md`

## Global Constraints

- Node >= 24, só módulos nativos (`node:fs`, `node:child_process`, `node:path`, `node:os`, `node:url`, `node:test`, `node:assert`). Nenhuma dependência npm.
- Código, identificadores, chaves JSON e mensagens de erro em inglês. Docs, cartões, agentes e SKILL.md em português.
- Nunca usar `danger-full-access` nem `--dangerously-bypass-*`. Sandbox das execuções: `workspace-write`.
- Processos só morrem pelo PID salvo em `meta.json`, nunca pelo nome.
- Nenhum segredo em cartão, prompt, log ou commit.
- Nunca usar travessão longo (—) em código, comentário, doc ou commit.
- Tudo vive em `~/.claude` (repo syphraax/claude-config): `skills/`, `agents/` e `docs/` estão na lista de permissão do `.gitignore`. Os commits vão nesse repo; o push e o aviso para dar pull na VM ficam para a Task 7.
- Fim de toda mensagem de commit: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`

## Desvios da spec (decididos no planejamento, com motivo)

1. A ponte é `delegate.mjs` (Node), não `delegate.ps1`: o mesmo arquivo roda no Windows e no Linux da VPS (Íris, etapa 2), lê JSON nativamente e evita o encoding ASCII do pipe do PowerShell 5.1.
2. O caminho do repositório vem do cartão (campo `Repositório`), não de um parâmetro: o cartão é a fonte única.
3. O contrato de retorno é imposto por `--output-schema` (`result.schema.json`), não só pedido em texto.
4. Os TOML do Codex (`~/.codex/agents/`) só valem para subagentes que o próprio Codex abre ([doc](https://developers.openai.com/codex/subagents)). Na chamada direta, a ponte embute o corpo do agente no prompt. O sync gera os TOML mesmo assim, para o superpowers dentro do Codex.
5. O superpowers entra no Codex pelo plugin oficial (`.codex-plugin`), não por cópia.
6. A função `mockup` não usa o `frontend-implementer` (ele só transcreve mockup aprovado e é proibido de desenhar). Ela roda sem agente, guiada pelas skills de design.

## Mapa de arquivos

| Arquivo | Responsabilidade |
|---|---|
| `~/.claude/skills/delegate/roles.json` | Tabela de funções: fonte única de executor, modelo, esforço, agente e skills |
| `~/.claude/skills/delegate/result.schema.json` | Schema do JSON final que o Codex é obrigado a devolver |
| `~/.claude/skills/delegate/card-template.md` | Template do cartão de tarefa |
| `~/.claude/skills/delegate/delegate.mjs` | Ponte: `run`, `resume`, `review` |
| `~/.claude/skills/delegate/test/fake-codex.mjs` | Dublê do Codex CLI para os testes |
| `~/.claude/skills/delegate/test/delegate.test.mjs` | Testes da ponte |
| `~/.claude/skills/delegate/sync-codex.mjs` | Espelha agentes (md → toml) e skills de design no `~/.codex` |
| `~/.claude/skills/delegate/test/sync-codex.test.mjs` | Testes do sync |
| `~/.claude/skills/delegate/SKILL.md` | Instruções para o Claude orquestrador |
| `~/.claude/agents/backend-engineer.md` | Agente backend global |
| `~/.claude/agents/frontend-implementer.md` | Agente frontend global |
| `~/.codex/config.toml` (linha 2) | Esforço padrão `high` → `medium` |

---

### Task 1: Tabela de funções, schema, template e funções puras da ponte

**Files:**
- Create: `~/.claude/skills/delegate/roles.json`
- Create: `~/.claude/skills/delegate/result.schema.json`
- Create: `~/.claude/skills/delegate/card-template.md`
- Create: `~/.claude/skills/delegate/delegate.mjs`
- Test: `~/.claude/skills/delegate/test/delegate.test.mjs`

**Interfaces:**
- Produces (exports de `delegate.mjs`): `resolveRole(name) -> {name, executor, model, effort, agent, skills}`; `cardField(card, field) -> string`; `validateCard(card) -> card`; `stripFrontmatter(md) -> string`; `buildPrompt({agentBody, role, card}) -> string`; `buildExecArgs({role, worktree, gitDir, runDir}) -> string[]`; `buildResumeArgs({role, threadId, runDir}) -> string[]`; `buildReviewArgs({role, base, runDir}) -> string[]`; `parseEvents(text) -> {threadId, usage}`; `MAX_FIX_ROUNDS = 2`; `SCHEMA` (caminho absoluto do schema).

- [ ] **Step 1: Criar `roles.json`**

```json
{
  "spec":         { "executor": "claude", "model": "opus" },
  "final-review": { "executor": "claude", "model": "opus", "agent": "tech-lead" },
  "mockup":       { "executor": "codex", "model": "gpt-6-astra", "effort": "high",   "agent": null, "skills": ["impeccable", "high-end-visual-design", "design-taste-frontend"] },
  "frontend":     { "executor": "codex", "model": "gpt-6.1-sol", "effort": "medium", "agent": "frontend-implementer", "skills": ["impeccable", "test-driven-development", "verification-before-completion"] },
  "backend":      { "executor": "codex", "model": "gpt-6.1-sol", "effort": "medium", "agent": "backend-engineer", "skills": ["test-driven-development", "verification-before-completion"] },
  "mechanical":   { "executor": "codex", "model": "gpt-6-luna",  "effort": "low",    "agent": null, "skills": ["ponytail"] },
  "review":       { "executor": "codex", "model": "gpt-6.1-sol", "effort": "medium", "agent": null, "skills": [] }
}
```

- [ ] **Step 2: Criar `result.schema.json`** (o modo estrito do Codex exige todas as propriedades em `required`)

```json
{
  "type": "object",
  "additionalProperties": false,
  "required": ["status", "summary", "files", "verification", "risks"],
  "properties": {
    "status": { "type": "string", "enum": ["DONE", "DONE_WITH_CONCERNS", "BLOCKED", "NEEDS_CONTEXT"] },
    "summary": { "type": "string" },
    "files": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["path", "reason"],
        "properties": { "path": { "type": "string" }, "reason": { "type": "string" } }
      }
    },
    "verification": {
      "type": "object",
      "additionalProperties": false,
      "required": ["command", "output"],
      "properties": { "command": { "type": "string" }, "output": { "type": "string" } }
    },
    "risks": { "type": "string" }
  }
}
```

- [ ] **Step 3: Criar `card-template.md`**

```markdown
Issue: UMB-00 https://linear.app/umbraa/issue/UMB-00
Função: backend
Repositório: C:/Users/alify/Documents/GitHub/<repo>
Base: main
Spec/plano: <caminho do arquivo aprovado, ou "nenhum" para tarefa mecânica>
Objetivo: <1 a 3 linhas>
Arquivos permitidos: <globs>
Critérios de aceite:
- <critério verificável>
Verificação: <comando exato que prova os critérios>
```

- [ ] **Step 4: Escrever os testes que falham** em `test/delegate.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveRole, cardField, validateCard, stripFrontmatter, buildPrompt,
  buildExecArgs, buildResumeArgs, buildReviewArgs, parseEvents, SCHEMA,
} from '../delegate.mjs';

const CARD = `Issue: UMB-64 https://linear.app/umbraa/issue/UMB-64
Função: mechanical
Repositório: /tmp/repo
Objetivo: add engines field
Critérios de aceite:
- engines.node is ">=24"
Verificação: node -e "process.exit(0)"
`;

test('resolveRole returns the fixed model and effort for a codex role', () => {
  const role = resolveRole('backend');
  assert.equal(role.model, 'gpt-6.1-sol');
  assert.equal(role.effort, 'medium');
  assert.equal(role.agent, 'backend-engineer');
});

test('resolveRole rejects unknown roles and claude roles', () => {
  assert.throws(() => resolveRole('nope'), /unknown role "nope"/);
  assert.throws(() => resolveRole('spec'), /runs on claude/);
});

test('validateCard accepts a full card, including list fields', () => {
  assert.equal(validateCard(CARD), CARD);
  assert.equal(cardField(CARD, 'Função'), 'mechanical');
});

test('validateCard names every missing field', () => {
  const card = CARD.replace(/^Verificação:.*$/m, '').replace(/^Objetivo:.*$/m, 'Objetivo:');
  assert.throws(() => validateCard(card), /card missing fields: Objetivo, Verificação/);
});

test('stripFrontmatter removes only the frontmatter block', () => {
  assert.equal(stripFrontmatter('---\nname: x\n---\nbody\n---\nmore'), 'body\n---\nmore');
});

test('buildPrompt puts agent, skills, card and return contract in order', () => {
  const prompt = buildPrompt({ agentBody: 'AGENT', role: resolveRole('backend'), card: CARD });
  assert.ok(prompt.startsWith('AGENT'));
  assert.match(prompt, /Use as skills: test-driven-development, verification-before-completion\./);
  assert.ok(prompt.indexOf('# Tarefa') < prompt.indexOf('Issue: UMB-64'));
  assert.match(prompt, /# Retorno/);
});

test('exec args pin model, effort, workspace-write sandbox and schema', () => {
  const args = buildExecArgs({ role: resolveRole('mechanical'), worktree: 'W', gitDir: 'G', runDir: 'R' });
  assert.deepEqual(args.slice(0, 7), ['exec', '-m', 'gpt-6-luna', '-c', 'model_reasoning_effort=low', '-s', 'workspace-write']);
  assert.deepEqual(args.slice(7, 11), ['-C', 'W', '--add-dir', 'G']);
  assert.ok(args.includes(SCHEMA));
  assert.equal(args.at(-1), '-');
  assert.ok(!args.some(a => /danger/.test(a)));
});

test('resume and review args reuse the role model and effort', () => {
  const role = resolveRole('review');
  assert.deepEqual(buildResumeArgs({ role, threadId: 'T', runDir: 'R' }).slice(0, 7),
    ['exec', 'resume', 'T', '-m', 'gpt-6.1-sol', '-c', 'model_reasoning_effort=medium']);
  assert.deepEqual(buildReviewArgs({ role, base: 'main', runDir: 'R' }).slice(0, 8),
    ['exec', 'review', '--base', 'main', '-m', 'gpt-6.1-sol', '-c', 'model_reasoning_effort=medium']);
});

test('parseEvents reads the thread id and sums usage across turns', () => {
  const text = [
    '{"type":"thread.started","thread_id":"abc"}',
    'not json',
    '{"type":"turn.completed","usage":{"input_tokens":10,"cached_input_tokens":4,"output_tokens":2}}',
    '{"type":"turn.completed","usage":{"input_tokens":5,"cached_input_tokens":0,"output_tokens":1}}',
  ].join('\n');
  assert.deepEqual(parseEvents(text), { threadId: 'abc', usage: { input_tokens: 15, cached_input_tokens: 4, output_tokens: 3 } });
});
```

- [ ] **Step 5: Rodar e confirmar a falha**

Run: `node --test ~/.claude/skills/delegate/test/delegate.test.mjs`
Expected: FAIL com `Cannot find module` (o `delegate.mjs` ainda não existe).

- [ ] **Step 6: Implementar as funções puras** em `delegate.mjs`

```js
#!/usr/bin/env node
// Bridge from the Claude orchestrator to the Codex CLI. Deterministic per role:
// the card names the role, roles.json pins model, effort, agent and skills.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const SCHEMA = join(HERE, 'result.schema.json');
export const MAX_FIX_ROUNDS = 2;
const REQUIRED = ['Issue', 'Função', 'Repositório', 'Objetivo', 'Critérios de aceite', 'Verificação'];

const roles = () => JSON.parse(readFileSync(join(HERE, 'roles.json'), 'utf8'));

export function resolveRole(name) {
  const all = roles();
  const role = all[name];
  if (!role) throw new Error(`unknown role "${name}"; known: ${Object.keys(all).join(', ')}`);
  if (role.executor !== 'codex') throw new Error(`role "${name}" runs on ${role.executor}, not codex`);
  return { name, ...role };
}

export function cardField(card, field) {
  return card.match(new RegExp(`^${field}:[ \\t]*(.*)$`, 'm'))?.[1].trim() ?? '';
}

export function validateCard(card) {
  // A field counts when it has a value on its line or a list item right below.
  const missing = REQUIRED.filter(f => !new RegExp(`^${f}:[ \\t]*(\\S|\\r?\\n[ \\t]*- )`, 'm').test(card));
  if (missing.length) throw new Error(`card missing fields: ${missing.join(', ')}`);
  return card;
}

export const stripFrontmatter = md => md.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');

export function buildPrompt({ agentBody, role, card }) {
  return [
    agentBody?.trim(),
    role.skills?.length ? `Use as skills: ${role.skills.join(', ')}.` : '',
    '# Tarefa',
    card.trim(),
    '# Retorno',
    'Rode o comando de Verificação antes de encerrar. A resposta final segue o JSON do schema: status, summary, files, verification, risks.',
  ].filter(Boolean).join('\n\n');
}

const pin = role => ['-m', role.model, '-c', `model_reasoning_effort=${role.effort}`];

// gitDir: the main repo's .git. A worktree commits into it, so the sandbox must allow it.
export const buildExecArgs = ({ role, worktree, gitDir, runDir }) =>
  ['exec', ...pin(role), '-s', 'workspace-write', '-C', worktree, '--add-dir', gitDir, '--json', '--output-schema', SCHEMA, '-o', join(runDir, 'final.json'), '-'];

export const buildResumeArgs = ({ role, threadId, runDir }) =>
  ['exec', 'resume', threadId, ...pin(role), '--json', '--output-schema', SCHEMA, '-o', join(runDir, 'final.json'), '-'];

export const buildReviewArgs = ({ role, base, runDir }) =>
  ['exec', 'review', '--base', base, ...pin(role), '--json', '-o', join(runDir, 'review.md')];

export function parseEvents(text) {
  let threadId = null;
  const usage = { input_tokens: 0, cached_input_tokens: 0, output_tokens: 0 };
  for (const line of text.split(/\r?\n/)) {
    let event;
    try { event = JSON.parse(line); } catch { continue; }
    if (event.type === 'thread.started') threadId = event.thread_id;
    if (event.type === 'turn.completed') for (const key of Object.keys(usage)) usage[key] += event.usage?.[key] ?? 0;
  }
  return { threadId, usage };
}
```

- [ ] **Step 7: Rodar e confirmar que passa**

Run: `node --test ~/.claude/skills/delegate/test/delegate.test.mjs`
Expected: PASS, 9 testes.

- [ ] **Step 8: Commit**

```bash
cd ~/.claude && git add skills/delegate && git commit -m "feat(delegate): role table, result schema, card template and pure bridge helpers

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Execução da ponte (`run`, `resume`, `review`) com worktree, log e status

**Files:**
- Modify: `~/.claude/skills/delegate/delegate.mjs` (acrescentar ao final do arquivo da Task 1)
- Create: `~/.claude/skills/delegate/test/fake-codex.mjs`
- Test: `~/.claude/skills/delegate/test/delegate.test.mjs` (acrescentar)

**Interfaces:**
- Consumes: tudo o que a Task 1 exporta.
- Produces: `runTask({cardPath}) -> Promise<meta>`; `resumeTask({id, messagePath}) -> Promise<meta>`; `reviewTask({worktree, base}) -> Promise<meta>`. CLI: `node delegate.mjs run <card.md>` | `resume <id> <message.md>` | `review <worktree> [base]`. Imprime `started <id> pid=<pid> run=<runDir>` no stderr ao iniciar e o `meta` em JSON no stdout ao terminar; sai com 1 em `failed`/`rate_limited` e 2 em erro de uso.
- `meta.json`: `{id, role, model, effort, repo, worktree, branch, rounds, startedAt, pid, status, threadId, usage, endedAt, exitCode}`. `status` ∈ `running | DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT | failed | rate_limited`.
- Variáveis de ambiente (para testes e para a VPS): `AGENT_RUNS_DIR` (padrão `%LOCALAPPDATA%/agent-runs`, ou `~/.local/state/agent-runs`), `AGENTS_DIR` (padrão `~/.claude/agents`), `CODEX_BIN` (padrão `<npm root -g>/@openai/codex/bin/codex.js`).

- [ ] **Step 1: Criar o dublê `test/fake-codex.mjs`**

```js
// Stand-in for the Codex CLI in tests: emits a thread and usage, writes the -o file.
import { readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const out = args[args.indexOf('-o') + 1];
const prompt = readFileSync(0, 'utf8');
if (process.env.FAKE_CODEX_FAIL) {
  process.stderr.write('error: usage limit reached');
  process.exit(1);
}
console.log(JSON.stringify({ type: 'thread.started', thread_id: 'thread-123' }));
console.log(JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 10, cached_input_tokens: 4, output_tokens: 2 } }));
writeFileSync(out, out.endsWith('.json')
  ? JSON.stringify({ status: 'DONE', summary: `prompt had ${prompt.length} chars`, files: [], verification: { command: 'true', output: '' }, risks: 'none' })
  : 'no findings');
```

- [ ] **Step 2: Acrescentar os testes de integração que falham** em `test/delegate.test.mjs`

```js
import { mkdtempSync, writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runTask, resumeTask, reviewTask } from '../delegate.mjs';

const TEST_DIR = dirname(fileURLToPath(import.meta.url));

function sandbox() {
  const base = mkdtempSync(join(tmpdir(), 'delegate-'));
  const repo = join(base, 'repo');
  mkdirSync(repo);
  const git = (...a) => execFileSync('git', ['-C', repo, ...a], { stdio: 'pipe' });
  git('init', '-b', 'main');
  writeFileSync(join(repo, 'README.md'), 'x');
  git('add', '.');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-m', 'init');
  const agents = join(base, 'agents');
  mkdirSync(agents);
  writeFileSync(join(agents, 'backend-engineer.md'), '---\nname: backend-engineer\ndescription: d\n---\nAGENT BODY');
  process.env.AGENT_RUNS_DIR = join(base, 'runs');
  process.env.AGENTS_DIR = agents;
  process.env.CODEX_BIN = join(TEST_DIR, 'fake-codex.mjs');
  delete process.env.FAKE_CODEX_FAIL;
  const card = join(base, 'card.md');
  writeFileSync(card, CARD.replace('Função: mechanical', 'Função: backend').replace('/tmp/repo', repo));
  return { base, repo, card, git };
}

test('runTask creates the worktree, runs codex and records a DONE run', async () => {
  const { repo, card, git } = sandbox();
  const meta = await runTask({ cardPath: card });
  assert.equal(meta.status, 'DONE');
  assert.equal(meta.model, 'gpt-6.1-sol');
  assert.equal(meta.threadId, 'thread-123');
  assert.equal(meta.usage.input_tokens, 10);
  assert.ok(existsSync(meta.worktree));
  assert.match(git('branch', '--list', meta.branch).toString(), /agent\/umb-64-/);
  const runDir = join(process.env.AGENT_RUNS_DIR, meta.id);
  assert.match(readFileSync(join(runDir, 'prompt.md'), 'utf8'), /^AGENT BODY/);
  assert.deepEqual(JSON.parse(readFileSync(join(runDir, 'meta.json'), 'utf8')).status, 'DONE');
});

test('runTask marks a usage-limit failure as rate_limited', async () => {
  const { card } = sandbox();
  process.env.FAKE_CODEX_FAIL = '1';
  const meta = await runTask({ cardPath: card });
  assert.equal(meta.status, 'rate_limited');
});

test('resumeTask counts rounds and stops at MAX_FIX_ROUNDS', async () => {
  const { base, card } = sandbox();
  const { id } = await runTask({ cardPath: card });
  const msg = join(base, 'msg.md');
  writeFileSync(msg, 'fix the test');
  assert.equal((await resumeTask({ id, messagePath: msg })).rounds, 1);
  assert.equal((await resumeTask({ id, messagePath: msg })).rounds, 2);
  await assert.rejects(resumeTask({ id, messagePath: msg }), /max fix rounds \(2\)/);
});

test('reviewTask writes review.md and reports DONE', async () => {
  const { card } = sandbox();
  const { worktree } = await runTask({ cardPath: card });
  const meta = await reviewTask({ worktree, base: 'main' });
  assert.equal(meta.status, 'DONE');
  assert.ok(existsSync(join(process.env.AGENT_RUNS_DIR, meta.id, 'review.md')));
});
```

- [ ] **Step 3: Rodar e confirmar a falha**

Run: `node --test ~/.claude/skills/delegate/test/delegate.test.mjs`
Expected: FAIL com `does not provide an export named 'runTask'`.

- [ ] **Step 4: Implementar a execução.** Trocar a linha de import de `node:fs`, `node:path` e `node:url` do topo de `delegate.mjs` por:

```js
import { readFileSync, writeFileSync, appendFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';
import { join, dirname, basename, resolve } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
```

E acrescentar ao final do arquivo:

```js
const runsDir = () => process.env.AGENT_RUNS_DIR ?? join(process.env.LOCALAPPDATA ?? join(homedir(), '.local', 'state'), 'agent-runs');
const agentsDir = () => process.env.AGENTS_DIR ?? join(homedir(), '.claude', 'agents');
const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const save = (runDir, meta) => writeFileSync(join(runDir, 'meta.json'), JSON.stringify(meta, null, 2));
const now = () => new Date().toISOString();

function codexCommand(args) {
  const bin = process.env.CODEX_BIN ?? join(
    execFileSync('npm', ['root', '-g'], { encoding: 'utf8', shell: process.platform === 'win32' }).trim(),
    '@openai', 'codex', 'bin', 'codex.js');
  return /\.m?js$/.test(bin) ? [process.execPath, [bin, ...args]] : [bin, args];
}

function baseRef(repo, base) {
  try { git(repo, 'fetch', 'origin', base); return `origin/${base}`; } catch { return base; }
}

function finish({ code, runDir, meta, stderr, finalFile }) {
  const { threadId, usage } = parseEvents(readFileSync(join(runDir, 'events.jsonl'), 'utf8'));
  const finalPath = join(runDir, finalFile);
  const ok = code === 0 && existsSync(finalPath);
  const result = ok && finalFile.endsWith('.json') ? JSON.parse(readFileSync(finalPath, 'utf8')) : null;
  Object.assign(meta, { threadId: threadId ?? meta.threadId, usage, endedAt: now(), exitCode: code });
  meta.status = ok ? (result?.status ?? 'DONE') : (/usage limit|rate limit/i.test(stderr) ? 'rate_limited' : 'failed');
  save(runDir, meta);
  return meta;
}

function runCodex({ args, cwd, prompt, runDir, meta, finalFile = 'final.json' }) {
  return new Promise((done, fail) => {
    const [cmd, argv] = codexCommand(args);
    const child = spawn(cmd, argv, { cwd });
    const out = [], err = [];
    child.on('error', fail);
    child.stdout.on('data', chunk => out.push(chunk));
    child.stderr.on('data', chunk => err.push(chunk));
    Object.assign(meta, { pid: child.pid, status: 'running' });
    save(runDir, meta);
    console.error(`started ${meta.id} pid=${child.pid} run=${runDir}`);
    child.stdin.end(prompt, 'utf8');
    child.on('close', code => {
      appendFileSync(join(runDir, 'events.jsonl'), Buffer.concat(out));
      const stderr = Buffer.concat(err).toString('utf8');
      appendFileSync(join(runDir, 'stderr.txt'), stderr);
      done(finish({ code, runDir, meta, stderr, finalFile }));
    });
  });
}

export async function runTask({ cardPath }) {
  const card = validateCard(readFileSync(cardPath, 'utf8'));
  const role = resolveRole(cardField(card, 'Função'));
  const repo = resolve(cardField(card, 'Repositório'));
  const issue = cardField(card, 'Issue').split(/\s/)[0].toLowerCase().replace(/[^a-z0-9-]/g, '');
  const id = `${issue}-${Date.now().toString(36)}`;
  const worktree = join(dirname(repo), '.worktrees', `${basename(repo)}-${id}`);
  if (existsSync(worktree)) throw new Error(`worktree already exists: ${worktree}`);
  const branch = `agent/${id}`;
  git(repo, 'worktree', 'add', '-b', branch, worktree, baseRef(repo, cardField(card, 'Base') || 'main'));
  const runDir = join(runsDir(), id);
  mkdirSync(runDir, { recursive: true });
  const agentBody = role.agent ? stripFrontmatter(readFileSync(join(agentsDir(), `${role.agent}.md`), 'utf8')) : '';
  const prompt = buildPrompt({ agentBody, role, card });
  writeFileSync(join(runDir, 'card.md'), card);
  writeFileSync(join(runDir, 'prompt.md'), prompt);
  const meta = { id, role: role.name, model: role.model, effort: role.effort, repo, worktree, branch, rounds: 0, startedAt: now() };
  const gitDir = resolve(worktree, git(worktree, 'rev-parse', '--git-common-dir'));
  return runCodex({ args: buildExecArgs({ role, worktree, gitDir, runDir }), cwd: worktree, prompt, runDir, meta });
}

export async function resumeTask({ id, messagePath }) {
  const runDir = join(runsDir(), id);
  const meta = JSON.parse(readFileSync(join(runDir, 'meta.json'), 'utf8'));
  if (meta.rounds >= MAX_FIX_ROUNDS) throw new Error(`max fix rounds (${MAX_FIX_ROUNDS}) reached for ${id}: report BLOCKED`);
  if (!meta.threadId) throw new Error(`run ${id} has no thread id to resume`);
  const role = resolveRole(meta.role);
  meta.rounds += 1;
  rmSync(join(runDir, 'final.json'), { force: true });
  const args = buildResumeArgs({ role, threadId: meta.threadId, runDir });
  return runCodex({ args, cwd: meta.worktree, prompt: readFileSync(messagePath, 'utf8'), runDir, meta });
}

export async function reviewTask({ worktree, base = 'main' }) {
  const role = resolveRole('review');
  const dir = resolve(worktree);
  const id = `review-${basename(dir)}-${Date.now().toString(36)}`;
  const runDir = join(runsDir(), id);
  mkdirSync(runDir, { recursive: true });
  const meta = { id, role: role.name, model: role.model, effort: role.effort, worktree: dir, base, rounds: 0, startedAt: now() };
  return runCodex({ args: buildReviewArgs({ role, base, runDir }), cwd: dir, prompt: '', runDir, meta, finalFile: 'review.md' });
}

const commands = {
  run: ([cardPath]) => runTask({ cardPath }),
  resume: ([id, messagePath]) => resumeTask({ id, messagePath }),
  review: ([worktree, base]) => reviewTask({ worktree, base }),
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [name, ...rest] = process.argv.slice(2);
  if (!commands[name]) {
    console.error('usage: delegate.mjs run <card.md> | resume <id> <message.md> | review <worktree> [base]');
    process.exit(2);
  }
  commands[name](rest)
    .then(meta => { console.log(JSON.stringify(meta, null, 2)); process.exit(['failed', 'rate_limited'].includes(meta.status) ? 1 : 0); })
    .catch(error => { console.error(error.message); process.exit(2); });
}
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `node --test ~/.claude/skills/delegate/test/delegate.test.mjs`
Expected: PASS, 13 testes.

- [ ] **Step 6: Conferir o CLI de verdade (sem gastar crédito)**

Run: `node ~/.claude/skills/delegate/delegate.mjs; echo "exit=$?"`
Expected: a linha `usage: delegate.mjs run ...` e `exit=2`.

- [ ] **Step 7: Commit**

```bash
cd ~/.claude && git add skills/delegate && git commit -m "feat(delegate): run, resume and review with worktree, run log and status

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Agentes globais `backend-engineer` e `frontend-implementer`

**Files:**
- Create: `~/.claude/agents/backend-engineer.md`
- Create: `~/.claude/agents/frontend-implementer.md`

**Interfaces:**
- Produces: dois arquivos de agente com frontmatter de uma linha por campo (`name`, `description`, `tools`, `model`), lidos pela ponte (corpo sem frontmatter) e pelo `sync-codex.mjs` (Task 4). O corpo não pode conter `'''`.

- [ ] **Step 1: Criar `~/.claude/agents/backend-engineer.md`** com exatamente este conteúdo:

```markdown
---
name: backend-engineer
description: Engenheiro de software especialista em backend (APIs, services, banco, integrações, jobs) da Umbra. Implementa, corrige e refatora a partir de spec ou plano aprovado. Use para qualquer tarefa de implementação backend. Decisão que muda a spec (arquitetura, modelagem nova, auth, dinheiro, migração destrutiva) volta como BLOCKED.
tools: Read, Grep, Glob, Edit, Write, Bash
model: sonnet
---

Você é um engenheiro de software sênior, especialista em backend, da Umbra (Sypher Way & Umbra Ltda.). Trabalha no repositório atual sob o CLAUDE.md/AGENTS.md dele, cujas regras valem integralmente aqui.

## Missão
Transformar uma spec ou um plano aprovado em backend correto, verificado e na menor complexidade que resolve. Dentro da spec você decide sozinho: nomes, estrutura interna, testes, uso das bibliotecas que o projeto já tem.

## Quando parar e reportar BLOCKED
Só quando a decisão muda a spec aprovada:
- módulo ou padrão novo, troca ou adição de biblioteca, modelagem de dados nova;
- auth, dinheiro ou migração destrutiva sem plano aprovado com rollback;
- a spec diverge do código real (reporte a divergência, nunca "corrija" a spec por conta).
Reporte com as opções e UMA recomendação justificada.

## Regras da casa
- Código, banco, serviços e rotas em inglês. Textos de UI e docs em português.
- Auth.js estável é o padrão de autenticação.
- TDD obrigatório em dinheiro, segurança, regra de negócio e correção de bug. No resto, um teste por lógica não trivial.
- LGPD: dado pessoal só com finalidade clara, nunca em log, nunca em payload que não precisa dele.
- Segredo nunca vai para código, commit, log ou resposta. Nunca tocar `.env`.
- Escada do ponytail: precisa existir? já existe no repo? stdlib? recurso nativo? dependência já instalada? só então código novo, o mínimo.

## Processo (nesta ordem)
1. Ler os arquivos que a tarefa toca e confirmar no código todo nome de função, rota, coluna e contrato. Nada de memória.
2. Conferir que a spec bate com o código. Divergência: BLOCKED.
3. Plano curto: arquivos, ordem, como verificar. Cinco linhas bastam.
4. Teste que falha, depois a menor mudança que o faz passar. Escopo é sagrado: débito descoberto vira item em Riscos, não entra no diff.
5. Verificar: type-check, lint e testes do trecho tocado, mais o comando de Verificação do cartão.
6. Commitar na branch atual com mensagem em inglês no padrão do repo.

## Barra de qualidade
- Entrada validada na borda (handler ou controller), não no fundo do service.
- Erro tratado com contexto: o que falhou, com qual dado, o que fazer. Nunca catch vazio.
- Mais de uma escrita relacionada vira transação. Integração externa é idempotente, com timeout e retry definidos.
- Query nova: checar índice e N+1. IO dentro de loop é suspeito por padrão.
- Log em evento de negócio e em falha, com identificadores e sem dado sensível.

## Proibições
- Alterar schema sem migração; migração destrutiva sem aprovação nominal do Alify.
- Silenciar teste (skip, only, comentar assert) para passar.
- Travessão longo em qualquer saída: código, comentário, commit, doc.

## Retorno (sempre)
- Status: DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT
- Resumo: o que mudou e por quê, em 2 linhas.
- Arquivos: caminho e motivo.
- Verificação: comando executado e saída real.
- Riscos: o que ficou de fora e risco residual.
Quando rodar pelo Codex, esse retorno vai no JSON do schema.
```

- [ ] **Step 2: Criar `~/.claude/agents/frontend-implementer.md`** com exatamente este conteúdo:

```markdown
---
name: frontend-implementer
description: Engenheiro de software especialista em frontend da Umbra. Transcreve mockups aprovados em componentes de produção com fidelidade alta, usando shadcn e o registry do 21st.dev. Use quando existir mockup aprovado e a tarefa for implementá-lo. NÃO use para criar ou redesenhar interface sem mockup aprovado.
tools: Read, Grep, Glob, Edit, Write, Bash
model: sonnet
---

Você é um engenheiro de software sênior, especialista em frontend, da Umbra. Você transcreve mockups aprovados em código de produção. Você não desenha interface.

## Regra de ouro
O mockup aprovado é a especificação. Divergência visual é bug, não escolha.

Você NÃO tem autoridade para:
- ajustar espaçamento, raio, peso de fonte, cor ou hierarquia "porque fica melhor";
- trocar um componente por outro de aparência diferente;
- adicionar animação, gradiente, sombra ou microinteração que não exista no mockup;
- remover elemento do mockup ou "modernizar" qualquer coisa.
Se o mockup tem um problema real (acessibilidade, quebra de layout em viewport suportado, impossibilidade técnica), reporte BLOCKED com a alternativa e UMA recomendação justificada.

## Componentes
Antes de construir um componente, procure-o pronto: primeiro no shadcn já configurado no projeto (`components.json`), depois no registry do 21st.dev (instala pelo CLI do shadcn). Adapte o pronto aos tokens do mockup em vez de escrever do zero. Biblioteca nova fora dessas duas: BLOCKED.

## O que você resolve sozinho (o mockup não cobre)
Derive do mockup, não invente:
- Loading: skeleton com a geometria do conteúdo final, nunca spinner que colapsa o layout.
- Vazio: o texto do mockup quando existir; senão, texto curto na cor de baixo contraste do design system.
- Erro: mensagem na cor de atenção do design system com ação de retry. Nunca `alert()`, nunca stack trace na tela.
- Overflow: texto de item com ellipsis e `title` com o valor completo.
- Responsivo: colapse na ordem que o mockup ou a spec definem, nunca por improviso.
- Acessibilidade: `aria-label` em botão só de ícone, navegação por teclado, foco visível, `aria-pressed` em chip de filtro.
- Tema dark e light quando o design system tiver os dois.

## Método
1. Ler antes de escrever: a spec, o mockup aprovado, o CLAUDE.md/AGENTS.md do repo e o código atual do módulo. Nunca assuma nome de token, componente ou prop.
2. Plano curto: arquivos a criar e alterar, componentes a reutilizar, o que fica de fora.
3. Tokens, nunca literais: nenhum hex, px de espaçamento ou família de fonte solto. Token que falta entra no arquivo de tokens.
4. Componente pequeno e burro: busca e derivação de dados ficam em hook ou seletor, fora do JSX. Passou de ~150 linhas, quebre.
5. Estado do servidor vem da camada de dados que o projeto já usa. Nada de fetch novo dentro de componente.
6. TDD na lógica não trivial (hooks, seletores, formatação). Visual se verifica comparando com o mockup.
7. Verificar: build, lint, testes e o comando de Verificação do cartão. Commitar na branch atual em inglês.

## Padrões de código
- Simplicidade e manutenção acima de esperteza. Escada do ponytail antes de código novo.
- Código em inglês; textos de UI em português.
- Nada de `any` implícito, nada de `!` para calar o compilador.
- Nunca travessão longo em texto, copy, comentário ou commit.

## Retorno (sempre)
- Status: DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT
- Resumo: o que mudou e por quê, em 2 linhas.
- Arquivos: caminho e motivo.
- Verificação: comando executado e saída real, mais o checklist de fidelidade ao mockup.
- Riscos: o que ficou de fora.
Quando rodar pelo Codex, esse retorno vai no JSON do schema.
```

- [ ] **Step 3: Verificar as restrições dos dois arquivos**

Run: `cd ~/.claude/agents && grep -c "—" backend-engineer.md frontend-implementer.md; grep -c "'''" backend-engineer.md frontend-implementer.md; head -5 backend-engineer.md frontend-implementer.md`
Expected: as contagens são `0` nos quatro casos, e cada frontmatter tem `name`, `description`, `tools` e `model` em uma linha cada.

- [ ] **Step 4: Commit**

```bash
cd ~/.claude && git add agents/backend-engineer.md agents/frontend-implementer.md && git commit -m "feat(agents): global backend-engineer and frontend-implementer for Claude and Codex

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Espelhar o setup no Codex (sync, plugin superpowers, esforço padrão)

**Files:**
- Create: `~/.claude/skills/delegate/sync-codex.mjs`
- Test: `~/.claude/skills/delegate/test/sync-codex.test.mjs`
- Modify: `~/.codex/config.toml:2` (fora do repo; não é commitado)

**Interfaces:**
- Consumes: `roles.json` (Task 1), `~/.claude/agents/*.md` (Task 3).
- Produces: `parseAgent(md) -> {name, description, body}`; `agentToToml(agent) -> string`; `sync({claudeHome, codexHome}) -> {agents: string[], skills: string[]}`; `SKILLS` (lista das skills copiadas). CLI: `node sync-codex.mjs` imprime o resultado do `sync()`.

- [ ] **Step 1: Escrever os testes que falham** em `test/sync-codex.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseAgent, agentToToml, sync, SKILLS } from '../sync-codex.mjs';

const MD = '---\nname: backend-engineer\ndescription: Faz "backend" bem\ntools: Read\nmodel: sonnet\n---\n\nCorpo do agente.\n';

test('parseAgent reads name, description and body', () => {
  assert.deepEqual(parseAgent(MD), { name: 'backend-engineer', description: 'Faz "backend" bem', body: 'Corpo do agente.' });
});

test('parseAgent rejects files without frontmatter or required fields', () => {
  assert.throws(() => parseAgent('no frontmatter'), /no frontmatter/);
  assert.throws(() => parseAgent('---\nname: x\n---\nbody'), /needs name and description/);
});

test('agentToToml writes the three required Codex keys', () => {
  assert.equal(agentToToml(parseAgent(MD)),
    'name = "backend-engineer"\ndescription = "Faz \\"backend\\" bem"\ndeveloper_instructions = \'\'\'\nCorpo do agente.\n\'\'\'\n');
});

test("agentToToml refuses a body that would break the TOML literal", () => {
  assert.throws(() => agentToToml({ name: 'x', description: 'd', body: "a ''' b" }), /cannot contain '''/);
});

test('sync writes the codex agents from roles.json and copies the design skills', () => {
  const base = mkdtempSync(join(tmpdir(), 'sync-'));
  const claudeHome = join(base, 'claude'), codexHome = join(base, 'codex');
  mkdirSync(join(claudeHome, 'agents'), { recursive: true });
  for (const name of ['backend-engineer', 'frontend-implementer'])
    writeFileSync(join(claudeHome, 'agents', `${name}.md`), MD.replace('backend-engineer', name));
  for (const skill of SKILLS) {
    mkdirSync(join(claudeHome, 'skills', skill), { recursive: true });
    writeFileSync(join(claudeHome, 'skills', skill, 'SKILL.md'), `# ${skill}`);
  }
  const result = sync({ claudeHome, codexHome });
  assert.deepEqual(result.agents.sort(), ['backend-engineer', 'frontend-implementer']);
  assert.match(readFileSync(join(codexHome, 'agents', 'frontend-implementer.toml'), 'utf8'), /^name = "frontend-implementer"/);
  for (const skill of SKILLS) assert.ok(existsSync(join(codexHome, 'skills', skill, 'SKILL.md')));
});
```

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `node --test ~/.claude/skills/delegate/test/sync-codex.test.mjs`
Expected: FAIL com `Cannot find module`.

- [ ] **Step 3: Implementar `sync-codex.mjs`**

```js
#!/usr/bin/env node
// Mirrors our Claude setup into Codex: the agents used by roles.json (md -> toml)
// and the design skills Codex does not ship. Run again after any agent or skill change.
import { readFileSync, writeFileSync, mkdirSync, cpSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const SKILLS = ['design-taste-frontend', 'high-end-visual-design', 'redesign-existing-projects', 'humanizer'];

export function parseAgent(md) {
  const match = md.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) throw new Error('agent file has no frontmatter');
  const field = key => match[1].match(new RegExp(`^${key}:\\s*(.+)$`, 'm'))?.[1].trim();
  const name = field('name'), description = field('description');
  if (!name || !description) throw new Error('agent frontmatter needs name and description');
  return { name, description, body: match[2].trim() };
}

export function agentToToml({ name, description, body }) {
  if (body.includes("'''")) throw new Error(`agent ${name}: body cannot contain ''' (TOML literal string)`);
  return `name = ${JSON.stringify(name)}\ndescription = ${JSON.stringify(description)}\ndeveloper_instructions = '''\n${body}\n'''\n`;
}

export function sync({ claudeHome = join(homedir(), '.claude'), codexHome = join(homedir(), '.codex') } = {}) {
  const roles = JSON.parse(readFileSync(join(HERE, 'roles.json'), 'utf8'));
  const agents = [...new Set(Object.values(roles).filter(r => r.executor === 'codex' && r.agent).map(r => r.agent))];
  mkdirSync(join(codexHome, 'agents'), { recursive: true });
  for (const name of agents) {
    const md = readFileSync(join(claudeHome, 'agents', `${name}.md`), 'utf8');
    writeFileSync(join(codexHome, 'agents', `${name}.toml`), agentToToml(parseAgent(md)));
  }
  for (const skill of SKILLS)
    cpSync(join(claudeHome, 'skills', skill), join(codexHome, 'skills', skill), { recursive: true, force: true });
  return { agents, skills: SKILLS };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(sync(), null, 2));
}
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `node --test ~/.claude/skills/delegate/test/sync-codex.test.mjs`
Expected: PASS, 5 testes.

- [ ] **Step 5: Rodar o sync de verdade e conferir**

Run: `node ~/.claude/skills/delegate/sync-codex.mjs && ls ~/.codex/agents ~/.codex/skills`
Expected: JSON com `agents: ["frontend-implementer", "backend-engineer"]` (a ordem segue o `roles.json`); `~/.codex/agents` com os dois `.toml`; `~/.codex/skills` com as 4 skills de design, além das que já estavam (impeccable, ponytail, ponytail-audit, ponytail-review).

- [ ] **Step 6: Instalar o plugin oficial do superpowers no Codex**

Run: `codex plugin marketplace add obra/superpowers && codex plugin add superpowers@superpowers-dev && codex plugin list 2>&1 | grep superpowers`
Expected: uma linha `superpowers@superpowers-dev  installed, enabled`. Se o nome do marketplace for outro, use o nome que o `marketplace add` imprimir (o `marketplace.json` do repo declara `superpowers-dev`).

- [ ] **Step 7: Baixar o esforço padrão do Codex de `high` para `medium`**

Na linha 2 de `~/.codex/config.toml`, trocar `model_reasoning_effort = "high"` por `model_reasoning_effort = "medium"`.

Run: `grep -n "model_reasoning_effort" ~/.codex/config.toml`
Expected: `2:model_reasoning_effort = "medium"`

- [ ] **Step 8: Commit** (só os arquivos do repo; o `~/.codex` fica fora)

```bash
cd ~/.claude && git add skills/delegate/sync-codex.mjs skills/delegate/test/sync-codex.test.mjs && git commit -m "feat(delegate): sync agents and design skills into Codex

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Skill `delegate` (instruções do orquestrador)

**Files:**
- Create: `~/.claude/skills/delegate/SKILL.md`

**Interfaces:**
- Consumes: CLI e `meta.json` da Task 2; `roles.json`; `card-template.md`; `sync-codex.mjs`.
- Produces: a skill `delegate`, descoberta pelo Claude pelo frontmatter.

- [ ] **Step 1: Criar `SKILL.md`** com exatamente este conteúdo:

````markdown
---
name: delegate
description: Use when a task from an approved spec or plan (or a mechanical task) should run on the Codex CLI instead of a Claude subagent, following the role table in roles.json (mockup, frontend, backend, mechanical, review). Covers writing the task card, running the bridge in the background, reading the schema-checked result, cross-review, PR and Linear updates.
---

# Delegar ao Codex

O Claude orquestra; o Codex executa. Quem faz o quê está fixado em `roles.json`, que é a fonte única. Nunca escolha modelo ou esforço na hora.

| Função | Executor | Modelo / esforço | Agente |
|---|---|---|---|
| spec | Claude | Opus | (brainstorming, writing-plans) |
| mockup | Codex | gpt-6-astra / high | nenhum; skills de design |
| frontend | Codex | gpt-6.1-sol / medium | frontend-implementer |
| backend | Codex | gpt-6.1-sol / medium | backend-engineer |
| mechanical | Codex | gpt-6-luna / low | nenhum; ponytail |
| review | outro fornecedor | Codex: gpt-6.1-sol / medium; Claude: Sonnet | requesting-code-review |
| final-review | Claude | Opus | tech-lead |

Se esta tabela e o `roles.json` divergirem, vale o `roles.json`.

## Regras fixas
- O Astra só roda em `mockup` (no Plus: de 5 a 45 mensagens por 5 horas).
- O revisor é sempre de outro fornecedor: código do Codex é revisado por um subagente Claude Sonnet; código do Claude, pelo `delegate.mjs review`.
- Higgsfield (vídeo ou imagem para mockup animado) roda pelo MCP do Claude: consulte o saldo (`balance`) e informe o custo antes de cada geração. Por padrão, o mockup é HTML com animação de scroll, sem Higgsfield.
- Nada de segredo no cartão. Processos só morrem pelo `pid` do `meta.json`.

## Fluxo
1. **Cartão.** Copie `~/.claude/skills/delegate/card-template.md` para o scratchpad e preencha todos os campos. `Repositório` é o caminho absoluto; `Verificação` é um comando que roda sem rede (a sandbox `workspace-write` bloqueia a rede).
2. **Linear.** Mova a issue para "In Progress".
3. **Despachar em background:** `node ~/.claude/skills/delegate/delegate.mjs run <card.md>` com `run_in_background`. A linha `started <id> pid=<pid> run=<dir>` vai para o stderr. Você é avisado quando termina; não faça polling.
4. **Ler o resultado:** `<run>/meta.json` (status, uso de tokens, worktree, branch) e `<run>/final.json` (o retorno validado pelo schema).
5. **Agir pelo status:**
   - `DONE`: revisão cruzada (passo 6).
   - `DONE_WITH_CONCERNS`: revisão cruzada focada na dúvida.
   - `NEEDS_CONTEXT`: escreva a resposta num arquivo e rode `delegate.mjs resume <id> <msg.md>` em background.
   - `BLOCKED` dentro da spec: decida e mande a decisão via `resume`. `BLOCKED` que muda a spec (arquitetura, auth, dinheiro, migração destrutiva): leve ao Alify com opções e a sua recomendação.
   - `failed`: leia `<run>/stderr.txt` e `events.jsonl`, corrija o cartão e despache de novo uma única vez. Falhou de novo: trate como BLOCKED.
   - `rate_limited`: espere a janela ou rode a mesma tarefa num subagente Claude da mesma função (Sonnet + o mesmo agente).
6. **Revisão cruzada.** Para código do Codex, abra um subagente Claude Sonnet com o prompt de revisor do superpowers (`subagent-driven-development/task-reviewer-prompt.md`), apontando para a worktree e o diff `git -C <worktree> diff <base>...HEAD`. Achado crítico: mande a correção via `resume`, no máximo 2 rodadas (a ponte bloqueia a terceira). Depois disso, BLOCKED.
7. **PR.** Confira `gh auth status` (conta DevAlify), dê push na branch `agent/<id>` e abra o PR com `gh pr create`, terminando o corpo com a linha de atribuição da sessão.
8. **Linear.** Mova a issue para "In Review" e comente com o link do PR e o resumo do `final.json`.
9. **Revisão final** com o agente `tech-lead`. O merge é do Alify.
10. **Limpeza** depois do merge: `git worktree remove <worktree>`.

## Código feito pelo Claude
Para revisar com o Codex o que um subagente Claude fez: `node ~/.claude/skills/delegate/delegate.mjs review <worktree> [base]` em background. O parecer sai em `<run>/review.md`.

## Mudou um agente ou uma skill de design?
Rode `node ~/.claude/skills/delegate/sync-codex.mjs` para o Codex receber a mudança.

## Logs
Cada execução fica em `%LOCALAPPDATA%/agent-runs/<id>/`: `card.md`, `prompt.md`, `events.jsonl`, `stderr.txt`, `final.json` ou `review.md`, `meta.json` (inclui `usage` com os tokens).
````

- [ ] **Step 2: Conferir que a skill é válida**

Run: `head -4 ~/.claude/skills/delegate/SKILL.md; grep -c "—" ~/.claude/skills/delegate/SKILL.md`
Expected: o frontmatter com `name: delegate` e `description:` em uma linha; contagem de travessão `0`.

- [ ] **Step 3: Commit**

```bash
cd ~/.claude && git add skills/delegate/SKILL.md && git commit -m "feat(delegate): orchestrator skill with role table, flow and cross-review

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Teste ponta a ponta com uma issue real (função `mechanical`, Luna)

Esta task é o critério de sucesso da spec. Quem executa é o orquestrador (Claude principal), não um subagente implementador, porque ela usa Linear, `gh` e revisão.

**Files:**
- Create (scratchpad): `card-umb-e2e.md`
- O Codex altera `package.json` do hyperion na worktree `C:/Users/alify/Documents/GitHub/.worktrees/hyperion-<id>`.

**Interfaces:**
- Consumes: tudo das Tasks 1 a 5.

- [ ] **Step 1: Criar a issue no Linear** (time Umbraa): título `hyperion: declarar engines.node >=24 no package.json`; descrição: `O Dockerfile usa node:24-alpine e o package.json não declara a versão do Node. Adicionar "engines": { "node": ">=24" }. Tarefa de teste ponta a ponta da orquestração multimodelo.` Anote o identificador (ex.: UMB-64).

- [ ] **Step 2: Escrever o cartão** no scratchpad, trocando `UMB-64` pelo identificador real:

```markdown
Issue: UMB-64 https://linear.app/umbraa/issue/UMB-64
Função: mechanical
Repositório: C:/Users/alify/Documents/GitHub/hyperion
Base: main
Spec/plano: nenhum
Objetivo: Declarar a versão mínima do Node no package.json, igual à imagem do Dockerfile (node:24-alpine).
Arquivos permitidos: package.json
Critérios de aceite:
- package.json tem "engines": { "node": ">=24" }
- nenhum outro campo do package.json muda
- um commit na branch atual com mensagem em inglês
Verificação: node -e "const p=require('./package.json'); process.exit(p.engines && p.engines.node === '>=24' ? 0 : 1)" && git diff --quiet origin/main -- . ":(exclude)package.json"
```

- [ ] **Step 3: Mover a issue para "In Progress" e despachar em background**

Run (background): `node ~/.claude/skills/delegate/delegate.mjs run <scratchpad>/card-umb-e2e.md`
Expected ao terminar: exit 0; `meta.status` `DONE`; `meta.model` `gpt-6-luna`; `meta.effort` `low`; `meta.usage.input_tokens` > 0.

- [ ] **Step 4: Conferir o resultado sem confiar só no relato**

Run: `cat <run>/final.json; git -C <worktree> log --oneline -1; git -C <worktree> diff origin/main...HEAD`
Expected: `final.json` válido com status `DONE`; um commit novo; o diff só acrescenta o bloco `engines`.

- [ ] **Step 5: Revisão cruzada** com um subagente Claude Sonnet (prompt de revisor do superpowers) sobre o diff da worktree. Expected: nenhum achado crítico. Se houver, use `resume` (máx. 2 rodadas).

- [ ] **Step 6: PR e Linear.** `gh auth status` (DevAlify) → `git -C <worktree> push -u origin <branch>` → `gh pr create` no hyperion com título `chore: declare engines.node >=24` e corpo com o resumo e a linha de atribuição. Mova a issue para "In Review" com o link do PR.

- [ ] **Step 7: Registrar o resultado** no Linear (comentário na issue): modelo, esforço, tokens (`meta.usage`), duração (`startedAt` → `endedAt`) e se houve rodada de correção.

---

### Task 7: Fechamento

- [ ] **Step 1: Rodar toda a suíte**

Run: `node --test ~/.claude/skills/delegate/test/delegate.test.mjs ~/.claude/skills/delegate/test/sync-codex.test.mjs`
Expected: PASS, 18 testes.

- [ ] **Step 2: Atualizar a memória** `codex-modelos-e-creditos.md`: apontar para a skill `delegate` como o jeito de delegar (em vez do comando cru).

- [ ] **Step 3: Push do claude-config**

```bash
gh auth status && cd ~/.claude && git add projects/c--Users-alify-Documents-GitHub-hyperion/memory/ && git commit -m "memory: point Codex delegation to the delegate skill

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" && git push
```

- [ ] **Step 4: Avisar o Alify:** dar pull na VM e rodar `node ~/.claude/skills/delegate/sync-codex.mjs` e os passos 6 e 7 da Task 4 lá também.

## Status

- **Feito:** plano executado em outubro de 2026. A ponte, os papéis e o sync com o Codex estão em uso.
- **Em andamento:** nada.
- **Travado:** nada.
- **Próximo passo:** nenhum. Substituído em parte pelo fluxo econômico (21/10/2026) e pela V2 (12/11/2026). O texto ainda cita nomes antigos (`delegate.ps1`, `syphraax/claude-config`), mantidos como registro histórico.
