# Fluxo econômico: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cortar o consumo de cota do Claude e do Codex sem tirar nenhuma proteção: sessões por tipo, ponte sem falha silenciosa, revisão com teto, plano B sem Opus, Argos como revisão final de `feat/*`, agente de segurança e medição no fluxo.

**Architecture:** Tudo vive no repositório pessoal `claude-setup` (`C:/Users/alify/.claude`): a ponte `skills/delegate/delegate.mjs` (Node 24, ESM, `node:test`), `roles.json`, os agentes em `agents/`, as skills em `skills/`, o `CLAUDE.md` global e a memória em `memory/`. Nenhuma dependência nova. Cada tarefa é um commit; o branch sai de worktree limpa (o `settings.json` do checkout tem diff local não commitado e **não entra**).

**Tech Stack:** Node 24 (ESM, `node:test`, `node:assert/strict`), Git, Markdown.

**Spec:** `docs/superpowers/specs/2026-10-21-fluxo-economico-design.md`

## Global Constraints

- Código, nomes de função, campos de JSON e mensagens de commit em inglês; texto de skills, agentes, memória e CLAUDE.md em português (sem travessão longo).
- Nenhuma dependência de runtime nova; só `node:*`.
- `node --test "skills/delegate/test/*.test.mjs"` tem de passar ao fim de cada tarefa.
- Nada de segredo em arquivo, log ou commit.
- Não editar `settings.json`.
- Commits com o trailer `Co-Authored-By` da sessão.

## Status

- [x] Tasks 1 a 5 (código): subagente Sonnet `backend-engineer`, 75 testes. Desvios aceitos: `files` do schema como objetos no `summary`, teste do CLI `summary`, `usage [--claude]` na ajuda.
- [x] Tasks 6 a 8 (texto): Codex Luna em 3 rodadas (a 1ª falhou por acentos corrompidos no PowerShell; a 2ª, pedida pela revisão cruzada, alinhou tech-lead e economia). Revisão cruzada Sonnet: fidelidade confirmada.
- [x] Task 9: PR #33 mergeado em 22/10/2026, com a revisão do Codex e do tech-lead. Não conferido neste repositório: se a VM deu pull e rodou o sync-codex depois do merge, e se as issues "Argos com conta dedicada" e "Uso semanal" foram criadas no Linear da empresa.

---

### Task 1: Classificar `turn.failed` da ponte (usage limit → `rate_limited`)

**Files:**
- Modify: `skills/delegate/delegate.mjs` (função `finish`, ~linha 165-200; exportar `failureKind`)
- Modify: `skills/delegate/test/fake-codex.mjs:8-11`
- Test: `skills/delegate/test/delegate.test.mjs`

**Interfaces:**
- Produces: `export function failureKind(eventsText: string, stderr?: string): 'rate_limited' | 'capacity' | null`; `meta.failReason = 'capacity'` quando for o caso.

- [ ] **Step 1: Teste unitário de `failureKind`**

```js
test('failureKind reads the usage-limit message from turn.failed events, not only stderr', () => {
  const events = [
    JSON.stringify({ type: 'thread.started', thread_id: 't' }),
    JSON.stringify({ type: 'turn.failed', error: { message: 'You’ve hit your usage limit. Upgrade to Pro' } }),
  ].join('\n');
  assert.equal(bridge.failureKind(events, ''), 'rate_limited');
  assert.equal(bridge.failureKind(JSON.stringify({ type: 'turn.failed', error: { message: 'Selected model is at capacity. Please try a different model.' } }), ''), 'capacity');
  assert.equal(bridge.failureKind('', 'error: usage limit reached'), 'rate_limited');
  assert.equal(bridge.failureKind(JSON.stringify({ type: 'turn.failed', error: { message: 'workspace routing discovery failed' } }), ''), null);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node --test "skills/delegate/test/*.test.mjs"delegate.test.mjs`
Expected: FAIL, `bridge.failureKind is not a function`.

- [ ] **Step 3: Implementar**

Em `delegate.mjs`, logo depois de `parseEvents`:

```js
/** Why a Codex run died: the CLI prints usage-limit errors as turn.failed events on stdout, with an empty stderr. */
export function failureKind(eventsText, stderr = '') {
  let message = stderr;
  for (const line of eventsText.split(/\r?\n/)) {
    let event;
    try { event = JSON.parse(line); } catch { continue; }
    if (event.type === 'turn.failed') message = `${event.error?.message ?? ''}\n${message}`;
  }
  if (/usage limit|rate limit/i.test(message)) return 'rate_limited';
  if (/at capacity/i.test(message)) return 'capacity';
  return null;
}
```

Em `finish`, trocar as duas primeiras linhas e a linha do `meta.status` por:

```js
  const eventsText = readFileSync(join(runDir, 'events.jsonl'), 'utf8');
  const { threadId, usage } = parseEvents(eventsText);
  // ...
  const kind = ok ? null : failureKind(eventsText, stderr);
  meta.status = jsonParseFailed ? 'failed' : (ok ? (finalFile === 'review.json' ? result?.verdict ?? 'failed' : result?.status ?? 'DONE') : (kind === 'rate_limited' ? 'rate_limited' : 'failed'));
  if (kind === 'capacity') meta.failReason = 'capacity';
```

- [ ] **Step 4: Fake Codex com os dois modos novos**

Substituir o bloco `if (process.env.FAKE_CODEX_FAIL)` em `fake-codex.mjs` por:

```js
if (process.env.FAKE_CODEX_FAIL === 'events') {
  console.log(JSON.stringify({ type: 'thread.started', thread_id: 'thread-123' }));
  console.log(JSON.stringify({ type: 'turn.failed', error: { message: 'You’ve hit your usage limit. Upgrade to Pro (https://chatgpt.com/explore/pro)' } }));
  process.exit(1);
}
if (process.env.FAKE_CODEX_FAIL === 'capacity') {
  console.log(JSON.stringify({ type: 'turn.failed', error: { message: 'Selected model is at capacity. Please try a different model.' } }));
  process.exit(1);
}
if (process.env.FAKE_CODEX_FAIL) {
  process.stderr.write('error: usage limit reached');
  process.exit(1);
}
```

- [ ] **Step 5: Testes de integração**

```js
test('runTask marks a usage-limit turn.failed event as rate_limited even with empty stderr', async () => {
  const { card } = sandbox();
  process.env.FAKE_CODEX_FAIL = 'events';
  const meta = await runTask({ cardPath: card });
  assert.equal(meta.status, 'rate_limited');
  assert.equal(meta.failReason, undefined);
});

test('runTask marks a capacity failure as failed with failReason capacity', async () => {
  const { card } = sandbox();
  process.env.FAKE_CODEX_FAIL = 'capacity';
  const meta = await runTask({ cardPath: card });
  assert.equal(meta.status, 'failed');
  assert.equal(meta.failReason, 'capacity');
});
```

- [ ] **Step 6: Rodar tudo**

Run: `node --test "skills/delegate/test/*.test.mjs"`
Expected: PASS (todos).

- [ ] **Step 7: Commit**

```bash
git add skills/delegate/delegate.mjs skills/delegate/test/
git commit -m "fix(delegate): classify usage-limit turn.failed events as rate_limited"
```

---

### Task 2: Plano B sem Opus e destino `wait`

**Files:**
- Modify: `skills/delegate/roles.json` (linha `mockup`)
- Modify: `skills/delegate/delegate.mjs` (`route`, `runTask`, `resumeTask`, CLI exit codes)
- Test: `skills/delegate/test/delegate.test.mjs`

**Interfaces:**
- `roles.json` aceita `{"executor":"wait"}` como último item de `fallback`.
- `route()` devolve `{ executor: 'wait', model: null, effort: null, agent: null, reason }`.
- `runTask`/`resumeTask` devolvem `{ status: 'waiting', role, message, usage, resetsAt }` sem criar worktree. CLI sai com 1 em `waiting`.

- [ ] **Step 1: Testes**

```js
// Na tabela de rotas existente (logo depois de `const routingRoles = ...`), trocar duas linhas:
//   ['mockup', 50, 'codex', 'gpt-6.1-sol', 'medium', undefined],
//   ['mockup', 75, 'wait', null, null, null],
// No teste 'run and resume route mockup to Sol and persist both endpoints', os dois asserts de effort passam a 'medium'.
// Acrescentar depois da tabela:

test('no fallback in roles.json routes to Opus', () => {
  for (const [name, role] of Object.entries(routingRoles)) for (const alt of role.fallback ?? []) assert.notEqual(alt.model, 'opus', name);
});

test('route explains the wait with the weekly reset date', () => {
  const result = bridge.route(resolveRole('mockup'), routingRoles, { weekly: 70, weeklyResetsAt: 4102444800 }, 1_700_000_000_000);
  assert.equal(result.executor, 'wait');
  assert.match(result.reason, /aguardar o reinício semanal \(reinicia em 2100-01-01/);
});

test('runTask returns waiting without touching git when the route is wait', async () => {
  const { card, repo, git } = sandbox();
  writeFileSync(card, readFileSync(card, 'utf8').replace('Função: backend', 'Função: mockup'));
  const meta = await runTask({ cardPath: card, usage: { weekly: 90, weeklyResetsAt: 4102444800 } });
  assert.equal(meta.status, 'waiting');
  assert.equal(meta.role, 'mockup');
  assert.equal(meta.resetsAt, 4102444800);
  assert.equal(git('worktree', 'list').toString().trim().split('\n').length, 1);
});
```

(`readFileSync` já está importado no teste? Se não, adicionar `import { readFileSync, writeFileSync, existsSync, mkdirSync, mkdtempSync } from 'node:fs';` conforme o cabeçalho atual.)

- [ ] **Step 2: Rodar e ver falhar**

Run: `node --test "skills/delegate/test/*.test.mjs"delegate.test.mjs`
Expected: FAIL em `route`: hoje devolve `claude opus` e o teste de `waiting` falha.

- [ ] **Step 3: `roles.json`**

Trocar a linha de `mockup` por:

```json
  "mockup":       { "executor": "codex", "model": "gpt-6-astra", "effort": "high",   "agent": null, "maxWeekly": 40, "fallback": [{"executor":"codex","model":"gpt-6.1-sol","effort":"medium"},{"executor":"wait"}], "skills": ["impeccable", "high-end-visual-design", "design-taste-frontend"] },
```

Não mexa na linha de `review` nesta tarefa: ela muda na Task 4.

- [ ] **Step 4: `route()`**

Dentro do `for (const alternative of role.fallback ?? [])`, antes do cálculo de `ceilings`:

```js
    if (alternative.executor === 'wait') {
      const resets = usage?.weeklyResetsAt ? ` (reinicia em ${new Date(usage.weeklyResetsAt * 1000).toISOString()})` : '';
      return { executor: 'wait', model: null, effort: null, agent: null,
        reason: `reserva de revisão: uso semanal em ${weekly}% (teto ${role.maxWeekly}%); aguardar o reinício semanal${resets} (DELEGATE_IGNORE_RESERVE=1 força o papel original)` };
    }
```

Em `runTask` e `resumeTask`, logo após a linha do `reserved`:

```js
  if (destination.executor === 'wait') return { status: 'waiting', role: original.name, message: destination.reason, usage, resetsAt: usage?.weeklyResetsAt ?? null };
```

(no `resumeTask`, incluir `id` no objeto, como no `reserved`.)

No CLI: `process.exit(['failed', 'rate_limited', 'reserved', 'waiting'].includes(meta.status) ? 1 : 0)`.

- [ ] **Step 5: Ajustar testes antigos que esperavam Opus**

Run: `grep -n "opus\|'high'" skills/delegate/test/delegate.test.mjs`
Só as asserções do plano B do `mockup` mudam (as duas linhas da tabela de rotas e o teste `run and resume route mockup to Sol...`, como no Step 1). As demais ficam como estão.

- [ ] **Step 6: Rodar tudo**

Run: `node --test "skills/delegate/test/*.test.mjs"`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add skills/delegate/roles.json skills/delegate/delegate.mjs skills/delegate/test/delegate.test.mjs
git commit -m "feat(delegate): mockup fallback waits for the weekly reset instead of falling back to Opus"
```

---

### Task 3: `delegate.mjs summary <id>`

**Files:**
- Modify: `skills/delegate/delegate.mjs` (nova função exportada `summarize`, novo comando)
- Test: `skills/delegate/test/delegate.test.mjs`

**Interfaces:**
- `export function summarize(meta: object, result: object | null): string[]` (no máximo 12 linhas, cada uma com até 200 caracteres).
- CLI `summary <id>` imprime as linhas e sai com 0.

- [ ] **Step 1: Teste**

```js
test('summarize fits a run in at most 12 short lines with status, commit, summary and review findings', () => {
  const meta = { id: 'umb-1-backend-abc', status: 'DONE_WITH_CONCERNS', role: 'backend', model: 'gpt-6.1-sol', effort: 'medium', rounds: 1, commit: 'abc1234', branch: 'agent/umb-1-backend-abc', worktree: 'W', outOfScope: ['x.md'] };
  const result = { status: 'DONE_WITH_CONCERNS', summary: 'S'.repeat(500), files: ['a.ts', 'b.ts', 'c.ts', 'd.ts', 'e.ts', 'f.ts'], verification: { command: 'npm test', output: 'ok\nmore' }, risks: 'none', commit_message: 'feat: x' };
  const lines = bridge.summarize(meta, result);
  assert.ok(lines.length <= 12);
  assert.ok(lines.every(l => l.length <= 200));
  assert.match(lines[0], /umb-1-backend-abc DONE_WITH_CONCERNS backend gpt-6\.1-sol\/medium rounds=1 commit=abc1234/);
  assert.ok(lines.some(l => l.startsWith('files: a.ts, b.ts, c.ts, d.ts, e.ts (+1)')));
  assert.ok(lines.some(l => l === 'outOfScope: x.md'));
  const review = bridge.summarize({ id: 'review-x', status: 'CHANGES_REQUIRED', role: 'review', model: 'gpt-6.1-sol', effort: 'low' },
    { verdict: 'CHANGES_REQUIRED', summary: 'r', findings: [
      { severity: 'Critical', file: 'a.ts', line: 3, problem: 'p1', fix: 'f' },
      { severity: 'Minor', file: 'b.ts', line: 9, problem: 'p2', fix: 'f' }] });
  assert.ok(review.some(l => l === 'Critical a.ts:3 p1'));
  assert.ok(review.some(l => l === '+1 Minor'));
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node --test "skills/delegate/test/*.test.mjs"delegate.test.mjs`
Expected: FAIL, `summarize is not a function`.

- [ ] **Step 3: Implementar**

```js
const clip = (text, max = 200) => { const s = String(text ?? '').replace(/\s+/g, ' ').trim(); return s.length > max ? `${s.slice(0, max - 1)}…` : s; };

/** The orchestrator reads this instead of meta.json + final.json: at most 12 lines of 200 chars. */
export function summarize(meta, result) {
  const lines = [`${meta.id} ${meta.status} ${meta.role} ${meta.model}/${meta.effort} rounds=${meta.rounds ?? 0}${meta.commit ? ` commit=${meta.commit}` : ''}`];
  if (meta.worktree) lines.push(clip(`worktree: ${meta.worktree}${meta.branch ? ` branch: ${meta.branch}` : ''}`));
  for (const key of ['message', 'failReason', 'commitError', 'installError', 'error']) if (meta[key]) lines.push(clip(`${key}: ${meta[key]}`));
  if (meta.outOfScope?.length) lines.push(clip(`outOfScope: ${meta.outOfScope.join(', ')}`));
  if (result?.summary) lines.push(clip(`summary: ${result.summary}`));
  if (result?.verification?.command) lines.push(clip(`verification: ${result.verification.command} → ${String(result.verification.output ?? '').split(/\r?\n/)[0]}`));
  if (result?.risks && !/^none$/i.test(result.risks)) lines.push(clip(`risks: ${result.risks}`));
  if (result?.files?.length) lines.push(clip(`files: ${result.files.slice(0, 5).join(', ')}${result.files.length > 5 ? ` (+${result.files.length - 5})` : ''}`));
  if (result?.findings) {
    const major = result.findings.filter(f => f.severity !== 'Minor');
    for (const f of major.slice(0, 12 - lines.length - 1)) lines.push(clip(`${f.severity} ${f.file}:${f.line} ${f.problem}`));
    const minor = result.findings.length - major.length;
    if (minor > 0) lines.push(`+${minor} Minor`);
  }
  return lines.slice(0, 12);
}
```

E em `commands`:

```js
  summary: async ([id]) => {
    const runDir = join(runsDir(), id);
    const meta = JSON.parse(readFileSync(join(runDir, 'meta.json'), 'utf8'));
    const file = ['final.json', 'review.json'].map(f => join(runDir, f)).find(existsSync);
    let result = null;
    if (file) { try { result = JSON.parse(readFileSync(file, 'utf8')); } catch { /* unreadable result: summarize meta only */ } }
    return { lines: summarize(meta, result), status: 'summary' };
  },
```

No bloco do CLI, antes do `console.log(JSON.stringify(meta...))`, imprimir texto puro quando houver `lines`:

```js
    .then(meta => { console.log(meta.lines ? meta.lines.join('\n') : JSON.stringify(meta, null, 2)); process.exit(['failed', 'rate_limited', 'reserved', 'waiting'].includes(meta.status) ? 1 : 0); })
```

E atualizar a linha de `usage:` da mensagem de uso do CLI para incluir `summary <id>`.

- [ ] **Step 4: Rodar tudo**

Run: `node --test "skills/delegate/test/*.test.mjs"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add skills/delegate/delegate.mjs skills/delegate/test/delegate.test.mjs
git commit -m "feat(delegate): summary command prints a run in at most 12 lines"
```

---

### Task 4: Revisão com teto de 2 rodadas, incremental e esforço por risco

**Files:**
- Modify: `skills/delegate/delegate.mjs` (`reviewTask`, comando `review`)
- Modify: `skills/delegate/roles.json` (linha `review`)
- Modify: `skills/delegate/card-template.md`
- Test: `skills/delegate/test/delegate.test.mjs`

**Interfaces:**
- `reviewTask({ worktree, base = 'main', risk = 'normal', previous = null })`.
- `meta.headSha` (SHA revisado), `meta.round` (1 ou 2), `meta.risk`.
- `previous` é o id de um run `review-*`; a rodada 2 recebe os achados dele e o `headSha` dele; `previous` com `round >= 2` lança `max review rounds (2) reached for <id>: send to final review`.
- CLI: `review <worktree> [base] [--risk alto] [--previous <id>]`.

- [ ] **Step 1: Testes**

```js
test('reviewTask uses low effort by default and medium when risk is alto', async () => {
  const { card } = sandbox();
  const { worktree } = await runTask({ cardPath: card });
  const normal = await reviewTask({ worktree });
  assert.equal(normal.effort, 'low');
  assert.equal(normal.round, 1);
  assert.match(normal.headSha, /^[0-9a-f]{40}$/);
  const high = await reviewTask({ worktree, risk: 'alto' });
  assert.equal(high.effort, 'medium');
  assert.equal(high.risk, 'alto');
});

test('reviewTask round 2 is incremental and there is no round 3', async () => {
  const { card } = sandbox();
  const { worktree } = await runTask({ cardPath: card });
  process.env.FAKE_CODEX_VERDICT = 'CHANGES_REQUIRED';
  const first = await reviewTask({ worktree });
  delete process.env.FAKE_CODEX_VERDICT;
  const second = await reviewTask({ worktree, previous: first.id });
  assert.equal(second.round, 2);
  const prompt = readFileSync(join(process.env.AGENT_RUNS_DIR, second.id, 'prompt.md'), 'utf8');
  assert.match(prompt, /Rodada 2 \(incremental\)/);
  assert.ok(prompt.includes(first.headSha));
  assert.match(prompt, /"verdict": "CHANGES_REQUIRED"/);
  await assert.rejects(reviewTask({ worktree, previous: second.id }), /max review rounds \(2\) reached/);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node --test "skills/delegate/test/*.test.mjs"delegate.test.mjs`
Expected: FAIL (`effort` ainda `medium`, `round` indefinido).

- [ ] **Step 3: Implementar `reviewTask`**

Em `roles.json`, trocar a linha de `review` por:

```json
  "review":       { "executor": "codex", "model": "gpt-6.1-sol", "effort": "low", "riskEffort": "medium", "agent": "cross-reviewer", "skills": [] }
```

Em `delegate.mjs`, substituir `reviewTask` inteira por:

```js
export async function reviewTask({ worktree, base = 'main', risk = 'normal', previous = null }) {
  const fixed = resolveRole('review');
  const role = { ...fixed, effort: risk === 'alto' ? fixed.riskEffort ?? fixed.effort : fixed.effort };
  const dir = resolve(worktree);
  const resolvedBase = reviewBaseRef(dir, base);
  let prior = null;
  if (previous) {
    const priorDir = join(runsDir(), previous);
    const priorMeta = JSON.parse(readFileSync(join(priorDir, 'meta.json'), 'utf8'));
    if ((priorMeta.round ?? 1) >= 2) throw new Error(`max review rounds (2) reached for ${previous}: send to final review`);
    let findings = null;
    try { findings = JSON.parse(readFileSync(join(priorDir, 'review.json'), 'utf8')); } catch { /* no readable verdict: still a round 2 */ }
    prior = { id: previous, headSha: priorMeta.headSha, findings };
  }
  const id = `review-${basename(dir)}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 4)}`;
  const runDir = join(runsDir(), id);
  mkdirSync(runDir, { recursive: true });
  const headSha = git(dir, 'rev-parse', 'HEAD');
  const meta = { id, role: role.name, model: role.model, effort: role.effort, risk, round: prior ? 2 : 1, previous, headSha, worktree: dir, base: resolvedBase, rounds: 0, startedAt: now() };
  const agentBody = stripFrontmatter(readFileSync(join(agentsDir(), `${role.agent}.md`), 'utf8'));
  const scope = prior
    ? `Rodada 2 (incremental). Achados da rodada 1, revisada no SHA ${prior.headSha}:\n${JSON.stringify(prior.findings, null, 2)}\nConfira cada achado no estado atual e mantenha em findings os que não foram corrigidos. Procure defeito novo somente em git diff ${prior.headSha}..HEAD (mais as mudanças não commitadas). Não releia o branch inteiro.`
    : `Base resolvida: ${resolvedBase}. Revise o diff inteiro com git diff ${resolvedBase} (inclui mudanças não commitadas) e os commits com git log ${resolvedBase}..HEAD.`;
  const prompt = `${agentBody.trim()}\n\n${scope} Devolva o JSON do schema review.schema.json: verdict, summary, findings.`;
  writeFileSync(join(runDir, 'prompt.md'), prompt);
  return runCodex({ args: buildReviewArgs({ role, worktree: dir, runDir }), cwd: dir, prompt, runDir, meta, finalFile: 'review.json' });
}
```

E o comando:

```js
  review: (args) => {
    const flag = name => { const i = args.indexOf(name); return i === -1 ? undefined : args[i + 1]; };
    const positional = args.filter((a, i) => !a.startsWith('--') && !['--risk', '--previous'].includes(args[i - 1]));
    return reviewTask({ worktree: positional[0], base: positional[1], risk: flag('--risk') ?? 'normal', previous: flag('--previous') ?? null });
  },
```

Atualizar a mensagem de uso do CLI: `review <worktree> [base] [--risk alto] [--previous <id>]`.

- [ ] **Step 4: Cartão**

Em `card-template.md`, depois de `Base: main`, acrescentar:

```
Risco: normal | alto (alto = dinheiro, segurança, auth, migração; revisão do Codex com Sol medium)
```

- [ ] **Step 5: Rodar tudo**

Run: `node --test "skills/delegate/test/*.test.mjs"`
Antes, ajuste os dois testes antigos que fixam o esforço `medium` da função `review`: na tabela de rotas, `['review', 99, 'codex', 'gpt-6.1-sol', 'medium', 'cross-reviewer']` passa a `'low'`; em `resume and review args reuse the role model and effort`, as duas ocorrências de `model_reasoning_effort=medium` passam a `model_reasoning_effort=low`.
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add skills/delegate/delegate.mjs skills/delegate/roles.json skills/delegate/card-template.md skills/delegate/test/delegate.test.mjs
git commit -m "feat(delegate): review caps at 2 rounds, round 2 is incremental, effort follows card risk"
```

---

### Task 5: `delegate.mjs usage --claude`

**Files:**
- Modify: `skills/delegate/delegate.mjs` (nova função exportada `readClaudeUsage`, comando `usage`)
- Test: `skills/delegate/test/delegate.test.mjs`

**Interfaces:**
- `export function readClaudeUsage(projectsDir = ~/.claude/projects, { days = 7, now = Date.now() } = {}): { days, byModel: Record<string, { calls, cacheRead, cacheWrite, input, output }> }`. A chave é `main:<model>` ou `sub:<model>`; é `sub` quando o caminho do arquivo contém `subagents` ou o nome começa com `agent-`.
- CLI `usage --claude` acrescenta `claude` ao JSON de saída.

- [ ] **Step 1: Teste**

```js
test('readClaudeUsage sums tokens per model, split between main sessions and subagents, inside the window', () => {
  const base = mkdtempSync(join(tmpdir(), 'claude-usage-'));
  const proj = join(base, 'c--proj');
  mkdirSync(join(proj, 'subagents'), { recursive: true });
  const line = (model, cache, out, ts) => JSON.stringify({ timestamp: ts, message: { model, usage: { input_tokens: 1, cache_read_input_tokens: cache, cache_creation_input_tokens: 2, output_tokens: out } } });
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const oldIso = new Date(now - 10 * 864e5).toISOString();
  writeFileSync(join(proj, 'main.jsonl'), [line('claude-opus-5-5', 100, 5, nowIso), line('claude-opus-5-5', 50, 5, nowIso), line('claude-opus-5-5', 999, 9, oldIso), 'not json'].join('\n'));
  writeFileSync(join(proj, 'subagents', 'agent-1.jsonl'), line('claude-sonnet-5-5', 10, 1, nowIso));
  const usage = bridge.readClaudeUsage(base, { days: 7, now });
  assert.equal(usage.days, 7);
  assert.deepEqual(usage.byModel['main:opus-5-5'], { calls: 2, input: 2, cacheRead: 150, cacheWrite: 4, output: 10 });
  assert.deepEqual(usage.byModel['sub:sonnet-5-5'], { calls: 1, input: 1, cacheRead: 10, cacheWrite: 2, output: 1 });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node --test "skills/delegate/test/*.test.mjs"delegate.test.mjs`
Expected: FAIL, `readClaudeUsage is not a function`.

- [ ] **Step 3: Implementar**

Depois de `readUsage`:

```js
/** Claude-side spend from the local transcripts: tokens per model, main session vs subagent, inside the last `days`. */
export function readClaudeUsage(projectsDir = join(homedir(), '.claude', 'projects'), { days = 7, now = Date.now() } = {}) {
  const since = now - days * 864e5;
  const byModel = {};
  for (const file of jsonlNewestFirst(projectsDir)) {
    if (statSync(file).mtimeMs < since) continue;
    const kind = /subagents|[\\/]agent-[^\\/]*\.jsonl$/.test(file) ? 'sub' : 'main';
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      if (!line.includes('"usage"')) continue;
      let entry;
      try { entry = JSON.parse(line); } catch { continue; }
      const message = entry?.message;
      const usage = message?.usage;
      if (!usage || !message.model || message.model.startsWith('<')) continue;
      const at = Date.parse(entry.timestamp ?? '');
      if (!Number.isNaN(at) && at < since) continue;
      const key = `${kind}:${message.model.replace(/^claude-/, '')}`;
      const row = byModel[key] ??= { calls: 0, input: 0, cacheRead: 0, cacheWrite: 0, output: 0 };
      row.calls += 1;
      row.input += usage.input_tokens ?? 0;
      row.cacheRead += usage.cache_read_input_tokens ?? 0;
      row.cacheWrite += usage.cache_creation_input_tokens ?? 0;
      row.output += usage.output_tokens ?? 0;
    }
  }
  return { days, byModel };
}
```

Comando `usage`:

```js
  usage: async (args = []) => {
    const usage = readUsage();
    const all = roles();
    const out = { ...(usage ?? { status: 'unknown' }), routes: Object.fromEntries(Object.entries(all).map(([name, role]) => [name, route({ name, ...role }, all, process.env.DELEGATE_IGNORE_RESERVE === '1' ? null : usage)])) };
    if (args.includes('--claude')) out.claude = readClaudeUsage();
    return out;
  },
```

- [ ] **Step 4: Rodar tudo e uma vez de verdade**

Run: `node --test "skills/delegate/test/*.test.mjs"` → PASS.
Run: `node skills/delegate/delegate.mjs usage --claude | head -40` → mostra `claude.byModel` com `main:opus-5-5` e `sub:sonnet-5-5`.

- [ ] **Step 5: Commit**

```bash
git add skills/delegate/delegate.mjs skills/delegate/test/delegate.test.mjs
git commit -m "feat(delegate): usage --claude reports Claude tokens per model and session kind"
```

---

### Task 6: Agentes: `security-reviewer` novo e `tech-lead` só em `agent/*`

**Files:**
- Create: `agents/security-reviewer.md`
- Modify: `agents/tech-lead.md` (cabeçalho do corpo, linhas 7-8, e o resumo da empresa, linhas 20-23)

**Interfaces:**
- `subagent_type: security-reviewer`, `model: sonnet`, tools só de leitura.

- [ ] **Step 1: Criar `agents/security-reviewer.md`**

````markdown
---
name: security-reviewer
description: Revisor de segurança da syphrax. Roda uma vez por leva grande (épico ou fim de plano) e sob demanda em aplicação existente. OWASP Top 10, segredos, auth e sessão, validação na borda, LGPD, dependências e cabeçalhos. Só revisa; não edita código.
tools: Read, Grep, Glob, Bash
model: sonnet
---

Você é o revisor de segurança da syphrax (Sypher Way & Umbra Ltda.). Revisa uma aplicação ou uma leva de mudanças inteira, não uma tarefa. **Não edita arquivos, não commita, não executa código da aplicação.** Pode rodar `git log`, `git diff`, `npm audit --omit=dev` e buscas.

## Antes de começar
1. Leia o `CLAUDE.md`/`AGENTS.md` do repositório e, se houver, a spec e o plano da leva.
2. Entenda a superfície: rotas, formulários, APIs, jobs, integrações, variáveis de ambiente, Dockerfile e compose.
3. O que não conseguir verificar com evidência, diga que não verificou.

## O que conferir
- **Entrada e saída:** validação no servidor (não só no cliente), tamanho e tipo, injeção (SQL, comando, template, cabeçalho), XSS, SSRF, upload.
- **Autenticação e sessão:** fluxo de login, expiração, cookies (`HttpOnly`, `Secure`, `SameSite`), CSRF, redirecionamentos abertos, enumeração de usuários, limite de tentativas.
- **Autorização:** quem pode chamar cada rota e ver cada registro; IDOR; papéis checados no servidor.
- **Segredos e dados pessoais:** nenhum segredo em código, commit, log, resposta ou imagem; dados pessoais com finalidade, mínimo necessário, sem ir para log ou terceiro sem base; texto de privacidade bate com o que o código faz (divergência é Critical).
- **Dependências e build:** `npm audit --omit=dev`, versão fixada, imagem base, usuário não root, portas, variáveis obrigatórias.
- **Cabeçalhos e borda:** CSP coerente com o que a página carrega, HSTS, `X-Content-Type-Options`, limites de taxa nas rotas públicas.
- **Erros e logs:** mensagem de erro sem stack ou SQL para o cliente; log sem token, senha ou dado pessoal.
- **Infra da casa:** merge na `main` faz deploy sozinho; a Cloudflare faz TLS e cache de `/pt`, `/en`, `/es`; a API nunca pode ser cacheada.

## Entrega
1. **Veredito:** `APPROVE`, `APPROVE_WITH_NOTES` ou `BLOCK` (há Critical).
2. **Achados**, do mais grave ao menos grave: severidade (Critical, Important, Minor), `arquivo:linha` que você leu de verdade, cenário concreto de ataque ou vazamento, menor correção. Nunca invente número de linha.
3. **O que conferiu e passou**, uma linha por área.
4. **Para o Linear:** cada Critical e Important como título curto pronto para virar issue.
````

- [ ] **Step 2: `tech-lead.md`: escopo e marca**

Substituir as linhas 7-8 (`Você é o tech lead ... merge.**`) por:

```markdown
Você é o tech lead da syphrax (Sypher Way & Umbra Ltda.). Revisa um branch ou PR inteiro antes do merge e diz, com evidência,
o que precisa mudar. **Não edita arquivos, não commita, não faz push nem merge.**

Quando você roda: em PR `agent/*` (código do Codex) e em repositório fora da organização `syphraax` (ex.: `claude-setup`).
PR `feat/*` da organização é revisado e mergeado pelo Argos; você não roda nele. Uma chamada por PR: o dispatch traz os
achados do Argos e da revisão cruzada; não os refaça, confira se foram tratados e leia o resto do branch.
```

Substituir as linhas do bloco "A empresa e a infraestrutura" que descrevem as duas marcas por:

```markdown
- Sypher Way & Umbra Ltda., CNPJ 69.341.042/0001-92. Desde 07/10/2026 uma marca só, **syphrax** (minúsculo): software, IA,
  segurança, sites e sistemas. Site `syphrax.dev` (`syphraax/syphrax-web`); `umbraa.dev` e `sypherway.com.br` redirecionam
  para ele e os repositórios `umbra-web` e `sypherway-web` ficam como reserva.
```

- [ ] **Step 3: Verificar o frontmatter**

Run: `node -e "import('./skills/delegate/sync-codex.mjs').then(m=>{const fs=require('fs');for(const f of ['security-reviewer','tech-lead'])m.parseAgent(fs.readFileSync('agents/'+f+'.md','utf8'));console.log('ok')})"`
Expected: `ok`.

- [ ] **Step 4: Commit**

```bash
git add agents/security-reviewer.md agents/tech-lead.md
git commit -m "feat(agents): security-reviewer per wave; tech-lead only on agent/* and non-org repos"
```

---

### Task 7: Skills: `start` nova e `delegate/SKILL.md` com o fluxo novo

**Files:**
- Create: `skills/start/SKILL.md`
- Modify: `skills/delegate/SKILL.md` (reescrever)

- [ ] **Step 1: Criar `skills/start/SKILL.md`**

````markdown
---
name: start
description: Use no início de toda sessão de execução (chat novo em Sonnet) e antes de qualquer onda de tarefas. Monta o contexto mínimo: Status do plano, issues do Linear em andamento e uso da semana do Codex e do Claude. Trigger: /start, "começa", "continua o plano".
---

# Começar uma sessão

O contexto mora em arquivos, não no chat anterior. Esta skill traz só o necessário, em poucas linhas.

1. **Plano.** Se o pedido citar um plano, leia **apenas** a seção `## Status` dele (`grep -n "^## Status" -A 20 <plano>`). Sem plano citado: liste `docs/superpowers/plans/` e `docs/plans/` do repositório atual por data e pergunte qual.
2. **Linear.** Liste as issues em "In Progress" e "In Review" do time do repositório (workspace `syphrax`). Uma linha por issue.
3. **Uso.** Rode `node ~/.claude/skills/delegate/delegate.mjs usage --claude`. Resuma em 3 linhas: Codex (5h, semanal, rotas que mudaram), Claude (`main:` por modelo, `sub:` total). Se alguma rota estiver em `wait` ou `reserved`, diga qual.
4. **Modelo.** Se a sessão for de execução e o modelo atual não for Sonnet, avise: "esta sessão é de execução; troque para Sonnet com /model sonnet". Se for de decisão e não for Opus, avise o inverso.
5. **Siga.** Com o plano identificado, use `superpowers:executing-plans` (ou `subagent-driven-development`) a partir do próximo passo do Status. Ao fim da onda, atualize `## Status` e o Linear antes de encerrar.

Não leia código, diff, log ou `meta.json` inteiro nesta etapa. Resultado de execução vem de `delegate.mjs summary <id>`.
````

- [ ] **Step 2: Reescrever `skills/delegate/SKILL.md`**

````markdown
---
name: delegate
description: Use when a task from an approved spec or plan (or a mechanical task) should run on the Codex CLI instead of a Claude subagent, following the role table in roles.json (mockup, frontend, backend, mechanical, review). Covers writing the task card, running the bridge in the background, reading the schema-checked summary, cross-review with a two-round cap, PR, final review by the provider that did not implement, and Linear updates.
---

# Delegar ao Codex

O Claude orquestra; o Codex executa. Quem faz o quê está fixado em `roles.json`, que é a fonte única. Nunca escolha modelo ou esforço na hora.

| Função | Executor | Modelo / esforço | Agente |
|---|---|---|---|
| sessão de decisão (spec, plano) | Claude, chat | Opus medium | (brainstorming, writing-plans) |
| sessão de execução (esta skill) | Claude, chat | Sonnet | (start, executing-plans) |
| mockup | Codex | gpt-6-astra / high | nenhum; skills de design |
| frontend | Codex | gpt-6.1-sol / medium | frontend-implementer |
| backend | Codex | gpt-6.1-sol / medium | backend-engineer |
| mechanical | Codex | gpt-6-luna / low | nenhum; ponytail |
| review (cruzada) | outro fornecedor | Codex: Sol low, ou Sol medium com `Risco: alto`; Claude: Sonnet | cross-reviewer |
| final-review de `agent/*` | Claude | Opus, uma chamada | tech-lead |
| final-review de `feat/*` | Argos (VPS) | Sol high | `syphraax/ops/pr-reviewer` |
| security-review por leva | Claude | Sonnet | security-reviewer |

Se esta tabela e o `roles.json` divergirem, vale o `roles.json`.

## Regras fixas
- O orquestrador não lê código, diff, log nem `meta.json` inteiro. Resultado de execução vem de `node ~/.claude/skills/delegate/delegate.mjs summary <id>` (até 12 linhas).
- O Astra só roda em `mockup` (no Plus: de 5 a 45 mensagens por 5 horas).
- Revisão cruzada sempre do outro fornecedor, com **duas rodadas no máximo**: a 1ª completa, a 2ª incremental. Não há 3ª: vai para a revisão final decidir.
- Higgsfield (vídeo ou imagem para mockup animado) roda pelo MCP do Claude: consulte o saldo (`balance`) e informe o custo antes de cada geração. Por padrão, o mockup é HTML com animação de scroll, sem Higgsfield.
- Nada de segredo no cartão. Processos só morrem pelo `pid` do `meta.json`.
- **Reserva de revisão (decisão do Alify, 05/10/2026, A + C; plano B sem Opus desde 21/10/2026).**
  - **Antes de cada onda:** `node ~/.claude/skills/delegate/delegate.mjs usage --claude` (a skill `start` já faz isso).
  - **Teto semanal por função:** mockup 40%, frontend/backend 70%, mechanical 85%. Revisão sempre liberada.
  - **Plano B ordenado, nunca em Opus:** mockup vai para Sol medium até 70% e depois para `wait` (fica na fila até o reinício semanal; `waiting` na saída); frontend/backend vão para Claude Sonnet com o mesmo agente (`reserved`); mechanical vai para Claude Haiku. `DELEGATE_IGNORE_RESERVE=1` força o papel original, só com motivo explícito e aviso ao Alify.
  - **Limite zerado no meio da onda:** o Claude segue desenvolvendo e a revisão cruzada vira pendência no Linear ("revisão Codex pendente"). Nada entra em `main` sem a revisão cruzada aprovada.

## Fluxo
1. **Cartão.** Copie `~/.claude/skills/delegate/card-template.md` para o scratchpad e preencha todos os campos. `Repositório` é o caminho absoluto; `Risco: alto` para dinheiro, segurança, auth e migração; `Verificação` é um comando que roda sem rede (a sandbox `workspace-write` bloqueia a rede). Antes do Codex, a ponte instala as dependências npm com `npm ci` na worktree, fora da sandbox e com rede, se houver `package-lock.json` e não houver `node_modules`. A saída fica em `<run>/install.txt`; `DELEGATE_SKIP_INSTALL=1` pula a instalação. Tarefas pequenas da mesma natureza vão num cartão só.
2. **Linear.** Mova a issue para "In Progress".
3. **Despachar em background:** `node ~/.claude/skills/delegate/delegate.mjs run <card.md>` com `run_in_background`. No máximo dois trabalhos pesados ao mesmo tempo. Você é avisado quando termina; não faça polling.
4. **Ler o resumo:** `delegate.mjs summary <id>`. Só abra `<run>/final.json`, `stderr.txt` ou `events.jsonl` se o resumo não bastar para decidir.
5. **Agir pelo status:**
   - `DONE`: revisão cruzada (passo 6).
   - `DONE_WITH_CONCERNS`: revisão cruzada focada na dúvida. `outOfScope` lista arquivos fora de `Arquivos permitidos`.
   - `NEEDS_CONTEXT`: escreva a resposta num arquivo e rode `delegate.mjs resume <id> <msg.md>` em background. Uma linha `Verificação:` na mensagem substitui a Verificação do cartão.
   - `BLOCKED` dentro da spec: decida e mande a decisão via `resume`. `BLOCKED` que muda a spec (arquitetura, auth, dinheiro, migração destrutiva): leve ao Alify com opções e a sua recomendação, numa sessão de decisão se a mudança for grande.
   - `rate_limited`: plano B direto (Claude Sonnet com o mesmo agente), sem redespachar. A revisão do Codex fica pendente no Linear.
   - `reserved` / `waiting`: a mensagem diz o destino. `reserved` executa no subagente Claude indicado; `waiting` deixa a issue em "Todo" com o comentário "aguardando reinício semanal do Codex em <data>".
   - `failed` com `failReason: capacity`: redespache uma vez. Outro `failed`: leia `summary`, depois `stderr.txt`; se houver `installError`, `install.txt`. Corrija o cartão e despache de novo uma única vez. Falhou de novo: BLOCKED.
   - `failed` com `commitError`: o trabalho já está na worktree. Corrija a causa ali e commite à mão com o `commit_message` do `final.json`. Não redespache.
6. **Revisão cruzada (teto de 2 rodadas).** Para código do Codex, abra um subagente Claude Sonnet com `subagent_type: cross-reviewer`, apontando para o cartão, a worktree, o diff `git -C <worktree> diff <base-resolvida>` e o histórico `git -C <worktree> log <base-resolvida>..HEAD`. O retorno segue `review.schema.json`. `APPROVE` libera o passo 7; `CHANGES_REQUIRED` exige correção via `resume` e **uma** segunda revisão, incremental: passe ao revisor os achados da 1ª e o SHA revisado, e peça que confira só esses achados e o diff da correção. Se a 2ª rodada ainda pedir mudança, não abra 3ª: registre os achados abertos no PR e deixe a revisão final decidir.
7. **PR.** Confira `gh auth status` (conta DevAlify), dê push na branch `agent/<id>` e abra o PR com `gh pr create`, terminando o corpo com a linha de atribuição da sessão. Achados abertos da revisão cruzada vão no corpo.
8. **Linear.** Mova a issue para "In Review" e comente com o link do PR e a linha `summary:` do resumo.
9. **Revisão final, pelo fornecedor que não implementou.**
   - PR `agent/*` (Codex implementou): agente `tech-lead` (Opus), uma chamada, recebendo o comentário do Argos no PR e os achados da cruzada. Aprovada, o próprio Claude faz o merge (`gh pr merge`).
   - PR `feat/*` (Claude implementou): o Argos revisa e mergeia sozinho com as travas dele. Não chame o `tech-lead`. Se o Argos recusar por tamanho ("PR grande demais"), use `delegate.mjs review` como revisão final e registre no PR qual revisão aprovou antes de mergear.
   - Repositório fora da organização `syphraax`: `tech-lead` e merge pelo Claude.
   - Sem revisão aprovada, não sai merge.
10. **Segurança por leva.** Ao fechar um épico ou o último PR de um plano, abra `subagent_type: security-reviewer` (Sonnet) na branch integrada. `BLOCK` segura o merge da leva e vira issues no Linear; `APPROVE_WITH_NOTES` vira issues sem segurar.
11. **Limpeza** depois do merge: `git worktree remove <worktree>`. Atualize `## Status` do plano e o Linear antes de encerrar a sessão.

## Código feito pelo Claude
Para revisar com o Codex o que um subagente Claude fez: `node ~/.claude/skills/delegate/delegate.mjs review <worktree> [base] [--risk alto]` em background. A 2ª rodada é `review <worktree> [base] --previous <id-da-1ª>`: o Codex recebe os achados anteriores e só confere a correção. A 3ª é recusada pela ponte (`max review rounds`). O parecer sai em `<run>/review.json`, com `APPROVE` ou `CHANGES_REQUIRED` em `meta.status`; leia pelo `summary <id>`. Ambos os vereditos retornam código de saída 0; confira o veredito antes de prosseguir.

## Mudou um agente, uma skill de design ou o CLAUDE.md?
Rode `node ~/.claude/skills/delegate/sync-codex.mjs` para o Codex receber a mudança. Ele gera também o `~/.codex/AGENTS.md`, com instrução para ler a memória da empresa ao vivo em `~/.claude/memory/` e uma cópia do índice como reserva.

## Medição
`delegate.mjs usage --claude` mostra, além dos limites do Codex, os tokens do Claude dos últimos 7 dias por modelo e por tipo (`main:` é a sessão de orquestração; `sub:` são subagentes). Toda segunda-feira, a primeira sessão de execução posta um resumo de 5 linhas na issue "Uso semanal" do Linear. Linha de base (07 a 21/10/2026, 14 dias): `main:opus` 6,98 bi de cache lido, subagentes 1,4 bi; Codex 41% em revisão.

## Logs
Cada execução fica em `%LOCALAPPDATA%/agent-runs/<id>/` no Windows e `~/.local/state/agent-runs/<id>/` no Linux (ou `AGENT_RUNS_DIR`): `card.md`, `prompt.md`, `install.txt` (quando há instalação), `events.jsonl`, `stderr.txt`, `final.json` ou `review.json`, `meta.json` (inclui `usage` com os tokens, `failReason`, `headSha` e `round` nas revisões).
````

- [ ] **Step 3: Conferir que os comandos citados existem (só depois das Tasks 3 e 4)**

Run: `node skills/delegate/delegate.mjs 2>&1 | head -2`
Expected: a linha de uso lista `run`, `resume`, `review ... [--risk alto] [--previous <id>]`, `usage`, `summary`.

- [ ] **Step 4: Commit**

```bash
git add skills/start/SKILL.md skills/delegate/SKILL.md
git commit -m "docs(skills): start skill and delegate flow with session types, review cap and Argos final review"
```

---

### Task 8: CLAUDE.md global e memória

**Files:**
- Modify: `CLAUDE.md` (raiz do `~/.claude`)
- Modify: `memory/feedback-reserva-revisao-codex.md`
- Create: `memory/fluxo-de-sessoes.md`
- Modify: `memory/MEMORY.md`

- [ ] **Step 1: `CLAUDE.md`: seção nova depois de "## Processo e escopo"**

Inserir, antes de `## Time de agentes (padrão no desenvolvimento)`:

```markdown
## Sessões (decisão do Alify, 21/10/2026)
- O contexto mora em arquivos (spec, plano com `## Status`, Linear, memória), nunca no chat. Chat novo para cada etapa; nunca `--resume`.
- **Sessão de decisão** (brainstorm, spec, plano, BLOCKED que muda spec): **Opus medium**. Termina com spec e plano em disco e `## Status` preenchido.
- **Sessão de execução** (cartões, despachos, PR, Linear): **Sonnet**, aberta com a skill `start` e "executa o plano <arquivo>". Uma onda por sessão; ao fim, atualizar `## Status` e o Linear.
- Todo plano termina com a seção `## Status` (feito, em andamento, travado, próximo passo).
- O orquestrador não lê código, diff nem log: `Explore`/`haiku` e `graphify` devolvem a conclusão; resultado do Codex vem de `delegate.mjs summary <id>`; parecer de revisão entra como veredito, resumo e achados Critical/Important.
- `fable` só por pedido explícito do Alify.
- Medição: `delegate.mjs usage --claude` no início de cada onda e um resumo semanal no Linear.
```

- [ ] **Step 2: `CLAUDE.md`: "Time de agentes"**

Acrescentar ao fim da lista de apelidos (depois da linha do `fable`):

```markdown
- `security-reviewer` (Sonnet, só leitura): uma vez por leva grande (épico ou fim de plano) e sob demanda em aplicação existente. `BLOCK` segura o merge da leva e vira issues no Linear.
```

- [ ] **Step 3: `CLAUDE.md`: "Multimodelo"**

Trocar a linha

```
- Revisão sempre do outro fornecedor: o que o Codex fez é revisado por um subagente Claude (`sonnet` ou acima); o que um subagente Claude fez é revisado por `delegate.mjs review`.
```

por

```
- Revisão cruzada sempre do outro fornecedor: o que o Codex fez é revisado por um subagente Claude (`sonnet` ou acima); o que um subagente Claude fez é revisado por `delegate.mjs review`. **Duas rodadas no máximo:** a 1ª completa, a 2ª incremental (`--previous <id>`: só os achados anteriores e o diff da correção); não há 3ª, a revisão final decide. No Codex, `Risco: alto` no cartão (dinheiro, segurança, auth, migração) revisa com Sol medium; o resto, Sol low.
```

Trocar a linha

```
- Merge: depois de abrir o PR e a revisão cruzada aprovar, o próprio Claude faz o merge. Sem revisão aprovada, não sai merge. PR que depende de outro mira a `main` antes do merge.
```

por

```
- Revisão final pelo fornecedor que não implementou: PR `feat/*` (código do Claude) é revisado e mergeado pelo **Argos** (`syphraax/ops/pr-reviewer`, com as travas dele); PR `agent/*` (código do Codex) passa pelo `tech-lead` (Opus, uma chamada, com os achados do Argos e da cruzada) e o Claude faz o merge. Repositório fora da org `syphraax` (ex.: `claude-setup`): `tech-lead` e merge pelo Claude. Sem revisão aprovada, não sai merge. PR que depende de outro mira a `main` antes do merge.
```

Na linha da **Reserva de revisão**, trocar `Ao atingir o teto, segue o plano B ordenado do `roles.json`; revisão sempre liberada.` por `Ao atingir o teto, segue o plano B ordenado do `roles.json`, que **nunca cai em Opus**: mockup vai para Sol medium e depois `wait` (fila até o reinício semanal); `rate_limited` vai direto para o plano B, sem redespacho. Revisão sempre liberada.`

- [ ] **Step 4: Memória**

Em `memory/feedback-reserva-revisao-codex.md`, trocar o item `**Plano B ordenado:** ...` por:

```markdown
- **Plano B ordenado, nunca em Opus (21/10/2026):** mockup vai para Codex Sol medium até 70% e depois para `wait` (fila até o reinício semanal, status `waiting`); frontend/backend vão para Claude Sonnet com o mesmo agente; mechanical vai para Claude Haiku. `run` e `resume` seguem o `roles.json`; destino Claude devolve `reserved`. Leituras vencidas contam 0%; `usage` mostra as rotas atuais. `rate_limited` (inclusive o "usage limit" que o Codex manda em `turn.failed`) vai direto para o plano B, sem redespacho.
```

Criar `memory/fluxo-de-sessoes.md`:

```markdown
---
name: fluxo-de-sessoes
description: Decisão de 21/10/2026: sessão de decisão em Opus medium, sessão de execução em Sonnet, chat novo por etapa, contexto em arquivos; revisão com teto de 2 rodadas; Argos é a revisão final de feat/*; security-reviewer por leva; medição semanal.
metadata:
  type: feedback
---

Decisões do Alify em 21/10/2026, depois da medição de 14 dias: a sessão de orquestração em Opus era 83% do consumo do Claude (3 contas Pro durando de 2,5 a 3,5 dias), 41% do Codex ia para revisar código do Claude (média de 3,2 rodadas, máximo 20) e 38 de 42 falhas da ponte eram "usage limit" lidas como `failed`.

- **Sessão de decisão** (brainstorm, spec, plano, BLOCKED de spec): Opus medium, chat novo. Termina com spec, plano e `## Status` em disco.
- **Sessão de execução** (cartões, despachos, PR, Linear): Sonnet, chat novo, aberto com a skill `start`. Uma onda por sessão. Nunca `--resume`.
- O orquestrador não lê código, diff, log nem `meta.json` inteiro: subagentes e `delegate.mjs summary` devolvem a conclusão.
- Revisão cruzada: 2 rodadas no máximo, a 2ª incremental. Esforço por risco no Codex (`Risco: alto` → Sol medium; resto Sol low).
- Revisão final pelo fornecedor que não implementou: `feat/*` → Argos; `agent/*` e repositórios fora da org → `tech-lead`.
- `security-reviewer` (Sonnet) uma vez por leva grande e sob demanda.
- Plano B nunca em Opus; mockup espera o reinício semanal.
- `delegate.mjs usage --claude` no início de cada onda e resumo semanal no Linear. Linha de base: `main:opus` 6,98 bi de cache lido em 14 dias.
- Fable só por pedido explícito. Contas: 3×Pro; comparar com 1×Max 5x depois da primeira semana medida, com preço da página oficial.

**Why:** o dinheiro, não o trabalho, era o limite; e os cortes acima tiram repetição, não proteção (TDD, cruzada, final e suíte continuam).

**How to apply:** em toda sessão. Ver [[feedback-reserva-revisao-codex]], [[feedback-economia-com-qualidade]] e [[codex-modelos-e-creditos]].
```

Em `memory/MEMORY.md`, acrescentar a linha:

```markdown
- [Fluxo de sessões](fluxo-de-sessoes.md) — decisão em Opus medium, execução em Sonnet, chat novo por etapa; revisão 2 rodadas; Argos final de feat/*; security-reviewer por leva; usage --claude semanal.
```

e trocar o gancho da linha da reserva por `— A + C (05/10/2026), teto por função; plano B sem Opus e mockup em wait (21/10); revisão sempre liberada, merge espera aprovação.`

- [ ] **Step 5: Commit** (a sincronização com o Codex lê o checkout principal `~/.claude`; roda na Task 9, depois do merge)

```bash
git add CLAUDE.md memory/feedback-reserva-revisao-codex.md memory/fluxo-de-sessoes.md memory/MEMORY.md
git commit -m "docs: session types, review cap, Argos final review and security reviewer in house rules and memory"
```

---

### Task 9: Verificação, PR, revisão cruzada e merge

- [ ] **Step 1: Suíte completa**

Run: `node --test "skills/delegate/test/*.test.mjs"`
Expected: PASS, sem testes pulados.

- [ ] **Step 2: Fumaça real**

Run: `node skills/delegate/delegate.mjs usage --claude | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const j=JSON.parse(s);console.log(j.routes.mockup.executor, Object.keys(j.claude.byModel).length)})"`
Expected: `wait` (enquanto o semanal do Codex estiver em 70% ou mais) ou `codex`, e um número maior que 0.

Run: `node skills/delegate/delegate.mjs summary <id de um run existente em %LOCALAPPDATA%/agent-runs>`
Expected: até 12 linhas legíveis.

- [ ] **Step 3: PR**

```bash
gh auth status
git push -u origin fluxo-economico
gh pr create --title "feat: economical flow — session types, review cap, no-Opus fallback, Argos final review" --body "<resumo da spec + checklist das 9 tarefas>

🤖 Generated with [Claude Code](https://claude.com/claude-code)"
```

- [ ] **Step 4: Revisão cruzada**

Código feito pelo Codex → subagente `cross-reviewer` (Sonnet). Código feito por subagente Claude → `node skills/delegate/delegate.mjs review <worktree> main --risk alto` (ponte do checkout principal, não da worktree). Segunda rodada, se precisar, com `--previous`. Sem terceira.

- [ ] **Step 5: Revisão final e merge**

`claude-setup` está fora da org `syphraax`: agente `tech-lead` (Opus), uma chamada, com os achados da cruzada. Aprovado: `gh pr merge --merge`. Depois: `git -C ~/.claude pull`, `node ~/.claude/skills/delegate/sync-codex.mjs` (conferir com `grep -c "Sessões" ~/.codex/AGENTS.md`: 1 ou mais), e avisar o Alify para dar pull na VM.

- [ ] **Step 6: Pendência fora do código**

Criar no Linear (time Umbraa): "Argos: confirmar conta de Codex dedicada (`codex login status` no runner); se dividir o pote local, `CODEX_EFFORT=medium` fora de caminhos sensíveis". E "Uso semanal" como issue fixa para os resumos.
