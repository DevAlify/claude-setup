import assert from 'node:assert/strict';
import childProcess, { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import os, { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { loadPolicy, validatePolicy } from '../gravity.mjs';
import { fakeGh } from './fake-gh.mjs';

const queueUrl = new URL('../queue.mjs', import.meta.url);
const { main: queueCommand, runQueue } = await import(queueUrl.href).catch((error) => {
  if (error.code === 'ERR_MODULE_NOT_FOUND' && error.url === queueUrl.href) return {};
  throw error;
});

const OWNER = 'example-owner';
const ARGOS = 'argos-bot';
const REPO = OWNER + '/queue-fixture';
const MAIN = 'refs/remotes/origin/main';
const NOW = Date.parse('2026-01-01T12:00:00Z');
const CREATED = '2026-01-01T10:00:00Z';
const MERGED = '2026-01-01T11:59:45Z';
const SIGNAL = '2026-01-01T11:59:50Z';
const OLD_SHA = 'a'.repeat(40);

function comment(body, overrides = {}) {
  return { body, author: { login: OWNER }, createdAt: SIGNAL, lastEditedAt: null, ...overrides };
}

function integration(head, base) {
  return comment('integrate: PASS head=' + head + ' base=' + base);
}

function fixture(t, { mode = 'valer', deploy = false, beforeMerge, v4Levels, requireV4, repo = REPO } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'delegate-queue-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repoDir = join(root, 'repo');
  const stateDir = join(root, 'state');
  mkdirSync(repoDir);
  mkdirSync(stateDir);
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)));
  const local = (...args) => execFileSync('git', args, {
    cwd: repoDir, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
  const text = (...args) => local(...args).trim();
  local('init', '-b', 'main');
  local('config', 'user.name', 'Queue Test');
  local('config', 'user.email', 'queue@example.com');
  local('config', 'commit.gpgsign', 'false');
  local('config', 'core.hooksPath', join(root, 'no-hooks'));
  local('config', 'core.autocrlf', 'false');
  local('remote', 'add', 'origin', 'https://github.com/' + repo + '.git');

  function commit(path, contents) {
    const file = join(repoDir, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, contents);
    local('add', '--', path);
    local('commit', '-m', path);
    return text('rev-parse', 'HEAD');
  }

  commit('docs/reviewed.md', 'reviewed contract\n');
  const base = commit('docs/shared.md', 'initial\n');
  const setMain = (sha) => local('update-ref', MAIN, sha);
  setMain(base);
  function advance(path, contents = 'updated on main\n') {
    const sha = commit(path, contents);
    setMain(sha);
    return sha;
  }

  function mergeCommit(parent, head, treeish = head) {
    return text('commit-tree', treeish + '^{tree}', '-p', parent, '-p', head, '-m', 'Merge PR');
  }

  const prs = [];
  function addPr(number, {
    path = 'docs/pr-' + number + '.md', head, integrated = base, ...overrides
  } = {}) {
    if (!head) {
      local('switch', '-c', 'pr-' + number, base);
      head = commit(path, 'PR ' + number + '\n');
      local('switch', 'main');
    }
    const pr = {
      number, body: 'Gravidade: simples', state: 'OPEN', createdAt: CREATED,
      mergedAt: null, mergeCommit: null, title: 'PR ' + number, headRefName: 'pr-' + number,
      baseRefName: 'main', headRefOid: head, baseRefOid: base, reviewDecision: '',
      labels: [], reviews: [], statusCheckRollup: [], mergeable: 'MERGEABLE',
      mergeStateStatus: 'CLEAN',
      comments: [
        comment('cross-review: APPROVE cross-reviewer ' + head),
        ...(integrated ? [integration(head, integrated)] : []),
      ],
      ...overrides,
    };
    prs.push(pr);
    return pr;
  }

  const hooks = { beforeLsRemote: undefined, mergeError: false };
  const checkRuns = new Map();
  const github = fakeGh(prs, (pr) => {
    if (hooks.mergeError) throw new Error('merge rejected by fake gh');
    beforeMerge?.(advance);
    const oid = mergeCommit(text('rev-parse', MAIN), pr.headRefOid);
    setMain(oid);
    return { state: 'MERGED', mergedAt: MERGED, mergeCommit: { oid } };
  }, (sha) => checkRuns.get(sha) ?? []);

  const gitCalls = [];
  function git(args) {
    gitCalls.push([...args]);
    if (args[0] === 'fetch') return '';
    if (args[0] === 'ls-remote') {
      const hook = hooks.beforeLsRemote;
      hooks.beforeLsRemote = undefined;
      hook?.();
    }
    if (args[0] === 'ls-remote') return text('rev-parse', MAIN) + '\trefs/heads/main\n';
    assert.ok(
      ['diff', 'rev-parse', 'show', 'rev-list', 'remote', 'merge-base', 'merge-tree', 'cat-file', 'log', 'ls-tree'].includes(args[0]),
      'Unexpected git call: ' + args.join(' '),
    );
    return local(...args);
  }

  const policy = { mode, deploy, v4Levels, requireV4, rules: [
    { pattern: '**/migrations/**', level: 'alta' },
    { pattern: 'skills/delegate/**', level: 'alta' },
  ] };

  async function run(overrides = {}) {
    assert.equal(typeof runQueue, 'function', 'queue.mjs must export the runQueue acceptance contract');
    const result = await runQueue({
      repoDir, apply: false, gh: github.gh, git, integrate: () => 'PASS',
      policy, stateDir, now: NOW, allowedAuthors: [OWNER], smokeTimeoutMs: 60_000,
      ...overrides,
    });
    assert.equal(result.repo, repo);
    if (!('policy' in overrides)) assert.equal(result.mode, mode);
    assert.equal(typeof result.paused, 'boolean');
    assert.ok(Array.isArray(result.decisions));
    return result;
  }

  return {
    addPr, advance, base, checkRuns, commit, github, gitCalls, hooks, local, mergeCommit, policy, repoDir, root, run, setMain,
    stateFile: join(stateDir, repo.toLowerCase().replace('/', '-') + '.json'),
  };
}

function decision(result, number, expected, reason, merged = false) {
  const entry = result.decisions.find((item) => item.number === number);
  assert.ok(entry, 'Missing queue decision for PR #' + number);
  assert.equal(entry.decision, expected, JSON.stringify(entry.reasons));
  assert.ok(Array.isArray(entry.reasons));
  assert.equal(entry.merged, merged);
  if (reason) assert.match(entry.reasons.join('\n'), reason);
}

function assertPaused(result, stateFile, reason, expectedSince = NOW) {
  assert.equal(result.paused, true);
  const state = JSON.parse(readFileSync(stateFile, 'utf8'));
  assert.equal(state.paused, true);
  assert.match(state.reason, reason);
  const since = typeof state.since === 'number' ? state.since : Date.parse(state.since);
  assert.equal(since, expectedSince);
}

function finalReview(pr, reviewer = 'tech-lead') {
  pr.comments.push(comment('final-review: APPROVE ' + reviewer + ' ' + pr.headRefOid));
}

function mergeArgs(pr) {
  return ['pr', 'merge', String(pr.number), '--merge', '--match-head-commit', pr.headRefOid];
}

test('arrival order uses createdAt and holds the child until its parent is merged', async (t) => {
  const { addPr, run, github } = fixture(t);
  addPr(1, { createdAt: '2026-01-01T10:02:00Z' });
  addPr(2, { body: 'Gravidade: simples\nDepende de #3', createdAt: '2026-01-01T10:01:00Z' });
  const parent = addPr(3);

  const result = await run();
  assert.deepEqual(result.decisions.map(({ number }) => number), [3, 2, 1]);
  decision(result, 3, 'MERGE');
  decision(result, 2, 'WAIT');
  decision(result, 1, 'MERGE');
  assert.deepEqual(github.mergeCalls(), []);

  Object.assign(parent, { state: 'MERGED', mergedAt: MERGED, mergeCommit: { oid: OLD_SHA } });
  decision(await run(), 2, 'MERGE');
});

for (const [field, invalid] of [
  ['mode', 'VALER'],
  ['v4Levels', ['urgente']],
  ['requireV4', 'true'],
]) {
  test(`valer-hardening policy: queue blocks an injected ${field}=${JSON.stringify(invalid)}`, async (t) => {
    const { addPr, policy, run } = fixture(t);
    const pr = addPr(1);
    finalReview(pr);

    const omitted = { ...policy, mode: undefined, v4Levels: undefined, requireV4: undefined };
    decision(await run({ policy: omitted }), pr.number, 'MERGE');

    const malformed = { ...policy, [field]: invalid };
    decision(await run({ policy: malformed }), pr.number, 'BLOCK', new RegExp(`\\b${field}\\b`));
  });
}

for (const policy of ['valer', 5, []]) {
  test(`valer-hardening sec: queue blocks an injected policy=${JSON.stringify(policy)} with the validation message`, async (t) => {
    const { addPr, run } = fixture(t);
    const pr = addPr(1);
    finalReview(pr);

    let result;
    await assert.doesNotReject(async () => {
      result = await run({ policy });
    }, 'Expected the queue to return a BLOCK decision for malformed policy');
    decision(result, pr.number, 'BLOCK');
    assert.throws(() => validatePolicy(policy, REPO), (error) => {
      assert.ok(error.message);
      assert.ok(result.decisions[0].reasons.some((reason) => reason.includes(error.message)));
      return true;
    });
  });
}

test('declared gravity controls approvals on documentation-only changes', async (t) => {
  const { addPr, run } = fixture(t);
  addPr(1);
  const medium = addPr(2, { body: 'Gravidade: media' });
  const result = await run();
  decision(result, 1, 'MERGE');
  decision(result, 2, 'BLOCK', /final-review/i);
  finalReview(medium, 'someone-else');
  decision(await run(), 2, 'BLOCK', /final-review/i);
  finalReview(medium);
  decision(await run(), 2, 'MERGE');
});

test('V4 integration: queue forwards flow, executor, cards, and requireV4 to the evaluator', async (t) => {
  const { addPr, policy, run } = fixture(t, { v4Levels: ['media'], requireV4: false });
  const body = 'Gravidade: media\nFluxo: V4\nExecutor: misto\nCartões: card-1 codex, card-2 claude';
  const pr = addPr(1, { body });
  pr.comments.push(comment(`cross-review: APPROVE codex ${pr.headRefOid}`));
  finalReview(pr, 'cross-reviewer');

  for (const invalid of [
    body.replace('Fluxo: V4\n', ''),
    body.replace('Executor: misto', 'Executor: codex'),
    body.replace('card-2 claude', 'card-2 codex'),
  ]) {
    pr.body = invalid;
    decision(await run(), 1, 'BLOCK');
  }
  pr.body = body;
  decision(await run(), 1, 'MERGE');

  pr.body = 'Gravidade: media';
  pr.comments = pr.comments.slice(0, 2);
  finalReview(pr);
  decision(await run(), 1, 'MERGE');
  decision(await run({ policy: { ...policy, requireV4: true } }), 1, 'BLOCK', /Fluxo: V4/);
});

for (const path of ['migrations/x.sql', 'skills/delegate/queue.mjs', 'skills/delegate/gravity-map.json']) {
  test('gravity floor requires high-level approval for ' + path, async (t) => {
    const { addPr, run, gitCalls } = fixture(t);
    const pr = addPr(1, { path });

    decision(await run(), 1, 'BLOCK', /final-review/i);
    assert.ok(gitCalls.some((args) =>
      args[0] === 'diff' && args.includes('--name-only') && args.includes('-z') &&
      args.includes('--no-renames') && args.includes('origin/main...' + pr.headRefOid)));
    finalReview(pr);
    decision(await run(), 1, 'BLOCK', /seguran/i);
    pr.comments.push(comment('gate: seguranca PASS ' + pr.headRefOid));
    decision(await run(), 1, 'MERGE');
  });
}

test('merge policy blocks a missing dependency gate and a later failed acceptance gate', async (t) => {
  const { addPr, run } = fixture(t);
  const pr = addPr(1, { path: 'package.json' });
  decision(await run(), 1, 'BLOCK', /dependencias/i);
  pr.comments.push(
    comment('gate: dependencias PASS ' + pr.headRefOid),
    comment('gate: aceite PASS ' + pr.headRefOid, { createdAt: '2026-01-01T11:59:51Z' }),
  );
  decision(await run(), 1, 'MERGE');
  pr.comments.push(comment('gate: aceite FAIL ' + pr.headRefOid, { createdAt: '2026-01-01T11:59:52Z' }));
  decision(await run(), 1, 'BLOCK', /aceite/i);
});

test('merge policy blocks native approval and stale cross-review', async (t) => {
  const { addPr, base, run } = fixture(t);
  const pr = addPr(1, { reviewDecision: 'APPROVED', comments: [] });
  pr.comments.push(integration(pr.headRefOid, base));
  decision(await run(), 1, 'BLOCK', /cross-review/i);
  pr.comments.push(comment('cross-review: APPROVE cross-reviewer ' + OLD_SHA));
  decision(await run(), 1, 'BLOCK', /cross-review/i);
});

test('integrate reruns for a stale base and reuses an exact current PASS', async (t) => {
  const { addPr, advance, run } = fixture(t);
  const stale = addPr(1);
  const newBase = advance('docs/unrelated.md');
  addPr(2, { integrated: newBase });
  const calls = [];
  const result = await run({ integrate: (...args) => { calls.push(args); return 'PASS'; } });

  assert.deepEqual(calls, [[stale.headRefOid, newBase]]);
  decision(result, 1, 'MERGE');
  decision(result, 2, 'MERGE');
});

test('integrate FAIL blocks the current pair and prevents merge', async (t) => {
  const { addPr, base, run, github } = fixture(t);
  const pr = addPr(1, { integrated: null });
  const calls = [];
  const result = await run({ apply: true, integrate: (...args) => { calls.push(args); return 'FAIL'; } });

  assert.deepEqual(calls, [[pr.headRefOid, base]]);
  decision(result, 1, 'BLOCK', /integrate/i);
  assert.deepEqual(github.mergeCalls(), []);
});

test('integrate PARTIAL requires final-review for a simple PR', async (t) => {
  const { addPr, run } = fixture(t);
  const pr = addPr(1, { integrated: null });
  const integrate = () => 'PARTIAL';

  decision(await run({ integrate }), 1, 'BLOCK', /final-review/i);
  finalReview(pr);
  decision(await run({ integrate }), 1, 'MERGE');
});

test('apply in aviso leaves approved PRs unmerged', async (t) => {
  const { addPr, run, github } = fixture(t, { mode: 'aviso' });
  const pr = addPr(1, { reviewDecision: 'APPROVED' });
  finalReview(pr);
  const result = await run({ apply: true });

  decision(result, 1, 'MERGE');
  assert.deepEqual(github.mergeCalls(), []);
});

test('apply in valer waits when main advances during integrate', async (t) => {
  const { addPr, advance, base, run, github } = fixture(t);
  const pr = addPr(1, { integrated: null });
  const calls = [];
  const result = await run({
    apply: true,
    integrate: (...args) => {
      calls.push(args);
      advance('docs/unrelated.md');
      return 'PASS';
    },
  });

  assert.deepEqual(calls, [[pr.headRefOid, base]]);
  decision(result, 1, 'WAIT');
  assert.deepEqual(github.mergeCalls(), []);
});

test('apply in valer waits without merging or rerunning integrate when main advances after a reused PASS', async (t) => {
  const { addPr, advance, hooks, run, github } = fixture(t);
  addPr(1);
  hooks.beforeLsRemote = () => advance('docs/raced-after-capture.md');
  const calls = [];
  const result = await run({ apply: true, integrate: (...args) => { calls.push(args); return 'PASS'; } });

  decision(result, 1, 'WAIT');
  assert.deepEqual(calls, []);
  assert.deepEqual(github.mergeCalls(), []);
});

test('apply in valer merges the checked SHA with an unchanged base', async (t) => {
  const { addPr, run, github } = fixture(t);
  const pr = addPr(1);

  decision(await run({ apply: true }), 1, 'MERGE', undefined, true);
  assert.deepEqual(github.mergeCalls(), [mergeArgs(pr)]);
});

test('apply in valer pauses when main advances during the merge and changes its first parent', async (t) => {
  const { addPr, base, local, run, github, stateFile } = fixture(t, {
    beforeMerge: (advance) => advance('docs/raced-main.md'),
  });
  const pr = addPr(1);
  const result = await run({ apply: true });

  assert.deepEqual(github.mergeCalls(), [mergeArgs(pr)]);
  assert.notEqual(local('rev-parse', pr.mergeCommit.oid + '^1').trim(), base);
  assertPaused(result, stateFile, /base|parent|pai|main/i);
});

for (const [source, changedPath] of [['the PR diff', 'docs/shared.md'], ['a review', 'docs/reviewed.md']]) {
  test('recheck waits when new main touches a path in ' + source + ' until the right lens approves', async (t) => {
    const { addPr, advance, run } = fixture(t);
    const pr = addPr(1, { path: 'docs/shared.md' });
    pr.comments[0].body += '\n\nThe review relies on docs/reviewed.md.';
    advance(changedPath);

    decision(await run(), 1, 'WAIT', /recheck/i);
    pr.comments.push(comment('recheck: cross-reviewer APPROVE ' + OLD_SHA));
    decision(await run(), 1, 'WAIT', /recheck/i);
    pr.comments.push(comment('recheck: tech-lead APPROVE ' + pr.headRefOid));
    decision(await run(), 1, 'WAIT', /recheck/i);
    pr.comments.push(comment('recheck: cross-reviewer APPROVE ' + pr.headRefOid));
    decision(await run(), 1, 'MERGE');
  });
}

test('recheck requires cruzada after a conflict resolution changes behavior', async (t) => {
  const { addPr, advance, commit, local, mergeCommit, run } = fixture(t);
  const originalBase = advance('src/limit.mjs', 'export const limit = 1;\n');
  const newBase = advance('src/limit.mjs', 'export const limit = 2;\n');
  local('switch', '-c', 'pr-1', originalBase);
  const feature = commit('src/limit.mjs', 'export const limit = 3;\n');
  const resolved = commit('src/limit.mjs', 'export const limit = 4;\n');
  const head = mergeCommit(feature, newBase, resolved);
  local('update-ref', 'refs/heads/pr-1', head);
  local('switch', 'main');
  const pr = addPr(1, { head, integrated: newBase });

  decision(await run(), 1, 'WAIT', /recheck/i);
  pr.comments.push(comment('recheck: tech-lead APPROVE ' + head));
  decision(await run(), 1, 'WAIT', /recheck/i);
  pr.comments.push(comment('recheck: cruzada APPROVE ' + head));
  decision(await run(), 1, 'MERGE');
});

function deployFixture(t, mergedAt = MERGED, createQueue = fixture) {
  const queue = createQueue(t, { deploy: true });
  const previous = queue.addPr(1);
  const oid = queue.mergeCommit(queue.base, previous.headRefOid);
  queue.setMain(oid);
  Object.assign(previous, { state: 'MERGED', mergedAt, mergeCommit: { oid } });
  const next = queue.addPr(2, { integrated: oid });
  return { ...queue, previous, next, oid };
}

function smoke(status, sha, createdAt) {
  return comment(`smoke: ${status} ${sha}`, { createdAt });
}

function failThenPass(sha) {
  return [smoke('FAIL', sha, SIGNAL), smoke('PASS', sha, '2026-01-01T11:59:58Z')];
}

test('deploy waits for smoke and allows the next merge after an authorized PASS on the previous merge SHA', async (t) => {
  const { previous, next, oid, github, run } = deployFixture(t);

  const waiting = await run({ apply: true });
  assert.equal(waiting.paused, false);
  decision(waiting, 2, 'WAIT', /smoke/i);
  assert.deepEqual(github.mergeCalls(), []);

  previous.comments.push(smoke('PASS', oid, SIGNAL));
  decision(await run({ apply: true }), 2, 'MERGE', undefined, true);
  assert.deepEqual(github.mergeCalls(), [mergeArgs(next)]);
});

test('pause-resume: smoke A/E FAIL prevails over a later PASS before the first queue run', async (t) => {
  const { previous, next, oid, run, github, stateFile } = deployFixture(t);
  previous.comments.push(...failThenPass(oid));

  const result = await run({ apply: true });
  const reason = new RegExp(`smoke FAIL.*#${previous.number}\\b`, 'i');
  decision(result, next.number, 'WAIT', reason);
  assertPaused(result, stateFile, reason);
  assert.deepEqual(github.mergeCalls(), []);
});

for (const [mode, apply] of [['valer', false], ['aviso', true]]) {
  test(`pause-resume: smoke D FAIL followed by PASS waits without persisting a pause in ${mode}`, async (t) => {
    const { previous, next, oid, policy, run, github, stateFile } = deployFixture(t);
    previous.comments.push(...failThenPass(oid));
    next.reviewDecision = 'APPROVED';
    finalReview(next);

    const result = await run({ apply, policy: { ...policy, mode } });
    decision(result, next.number, 'WAIT', /smoke.*FAIL/i);
    assert.equal(result.paused, false);
    assert.equal(existsSync(stateFile), false);
    assert.deepEqual(github.mergeCalls(), []);
  });
}

test('deploy pauses and reports a missing smoke after its timeout', async (t) => {
  const { run, github, stateFile } = deployFixture(t, '2026-01-01T11:58:59Z');

  const result = await run({ apply: true });
  assertPaused(result, stateFile, /smoke/i);
  decision(result, 2, 'WAIT', /smoke|pausad/i);
  assert.deepEqual(github.mergeCalls(), []);
});

for (const [name, line, fields] of [
  ['prefixed', (sha) => 'check smoke: PASS ' + sha],
  ['suffixed', (sha) => 'smoke: PASS ' + sha + ' verified'],
  ['abbreviated', (sha) => 'smoke: PASS ' + sha.slice(0, 7)],
  ['quoted', (sha) => '> smoke: PASS ' + sha],
  ['fenced', (sha) => '```text\nsmoke: PASS ' + sha + '\n```'],
  ['edited', (sha) => 'smoke: PASS ' + sha, { lastEditedAt: '2026-01-01T11:59:55Z' }],
  ['unauthorized', (sha) => 'smoke: PASS ' + sha, { author: { login: 'untrusted-example' } }],
  ['wrong merge SHA', () => 'smoke: PASS ' + OLD_SHA],
]) {
  test('deploy ignores a ' + name + ' smoke signal and keeps waiting', async (t) => {
    const { previous, oid, run, github } = deployFixture(t);
    previous.comments.push(comment(line(oid), fields));

    const result = await run({ apply: true });
    assert.equal(result.paused, false);
    decision(result, 2, 'WAIT', /smoke/i);
    assert.deepEqual(github.mergeCalls(), []);
  });
}

test('pause is read from the repository state file and every open PR waits', async (t) => {
  const { addPr, run, github, stateFile } = fixture(t);
  addPr(1);
  addPr(2);
  const saved = { paused: true, reason: 'smoke FAIL on main', since: new Date(NOW - 60_000).toISOString() };
  writeFileSync(stateFile, JSON.stringify(saved));

  const result = await run({ apply: true });
  assert.equal(result.paused, true);
  for (const number of [1, 2]) decision(result, number, 'WAIT', /repositório pausado/i);
  assert.deepEqual(github.mergeCalls(), []);
});

const PAUSE_REASON = 'Unexpected merge in a simple PR';
const RESUME_EVIDENCE = 'Regression verified on main';
const SAVED_PAUSE = { paused: true, reason: PAUSE_REASON, since: new Date(NOW - 60_000).toISOString() };
const LEVEL_PAUSE = { reason: PAUSE_REASON, since: SAVED_PAUSE.since };

for (const newFail of [false, true]) {
  const scenario = newFail ? 'pauses on a FAIL published after resume' : 'merges after resume with only a pre-resume FAIL';
  test(`pause-resume: smoke B/C FAIL alone pauses, then the queue ${scenario}`, async (t) => {
    const { previous, next, oid, run, github, stateFile } = deployFixture(t);
    const reason = `smoke FAIL do PR #${previous.number}`;
    previous.comments.push(smoke('FAIL', oid, SIGNAL));

    const paused = await run({ apply: true });
    assertPaused(paused, stateFile, /smoke.*FAIL/i);
    decision(paused, next.number, 'WAIT', /smoke.*FAIL/i);
    assert.deepEqual(github.mergeCalls(), []);

    // The previous card covers the CLI writing this record through --resume.
    const resumedAt = NOW + 1_000;
    writeFileSync(stateFile, JSON.stringify({
      paused: false,
      lastResume: { reason, evidence: RESUME_EVIDENCE, at: new Date(resumedAt).toISOString() },
    }));
    const now = resumedAt + 2_000;
    if (newFail) previous.comments.push(smoke('FAIL', oid, new Date(resumedAt + 1_000).toISOString()));

    const result = await run({ apply: true, now });
    if (newFail) {
      assertPaused(result, stateFile, /smoke.*FAIL/i, now);
      decision(result, next.number, 'WAIT', /smoke.*FAIL/i);
      assert.deepEqual(github.mergeCalls(), []);
    } else {
      decision(result, next.number, 'MERGE', undefined, true);
      assert.equal(result.paused, false);
      assert.deepEqual(github.mergeCalls(), [mergeArgs(next)]);
    }
  });
}

function commandFixture(t, options) {
  const queue = fixture(t, options);
  const runsDir = join(queue.root, 'runs');
  const stateDir = join(runsDir, 'queue');
  const stateFile = join(stateDir, REPO.replace('/', '-') + '.json');
  mkdirSync(stateDir, { recursive: true });
  const configDir = join(queue.root, '.claude', 'context');
  mkdirSync(configDir, { recursive: true });
  writeFileSync(join(configDir, 'config.json'), JSON.stringify({
    accounts: { [OWNER]: OWNER }, ...options?.config,
  }));

  const execute = childProcess.execFileSync;
  const home = t.mock.method(os, 'homedir', () => queue.root);
  const subprocess = t.mock.method(childProcess, 'execFileSync', (bin, args, execOptions) => {
    if (bin === 'gh') {
      assert.equal(execOptions.cwd, queue.repoDir);
      if (args[0] === 'auth') {
        assert.deepEqual(args, ['auth', 'token', '--user', OWNER]);
        return 'fixture-token';
      }
      return queue.github.gh(args[0] === 'api' ? args : args.slice(0, -2));
    }
    assert.equal(bin, 'git');
    if (args[0] === 'show' && args[1] === MAIN + ':skills/delegate/gravity-map.json') {
      return JSON.stringify({ default: [], repos: { [REPO]: queue.policy } });
    }
    if (args[0] === 'fetch') return '';
    if (args[0] === 'ls-remote') return queue.local('rev-parse', MAIN).trim() + '\trefs/heads/main\n';
    return execute(bin, args, execOptions);
  });
  syncBuiltinESMExports();
  t.after(() => {
    subprocess.mock.restore();
    home.mock.restore();
    syncBuiltinESMExports();
  });
  const clock = t.mock.method(Date, 'now', () => NOW);
  const setNow = (now) => clock.mock.mockImplementation(() => now);

  const command = (...args) => queueCommand([queue.repoDir, ...args], {
    runsDir: () => runsDir,
    integrate: () => assert.fail('The PR already has integration evidence for the current base'),
  });
  const save = (state) => writeFileSync(stateFile, JSON.stringify(state));
  const read = () => JSON.parse(readFileSync(stateFile, 'utf8'));
  const apply = (now = NOW) => queue.run({ apply: true, stateDir, now });
  return { ...queue, apply, command, read, save, setNow, stateDir, stateFile };
}

test('queue-robust: 4 strips controls from a declared gate in the decision output', async (t) => {
  const queue = commandFixture(t);
  const pr = queue.addPr(1, { body: 'Gravidade: simples\nGates: custom\u001b\u0080\u009f\u007fgate' });

  const result = await queue.command();
  const decisionLine = result.lines.find((line) => line.startsWith(`queue: ${REPO}#${pr.number} `));
  assert.match(decisionLine, / BLOCK .*gate desconhecido: customgate\./);
});

for (const flag of ['--pause', '--resume']) {
  for (const [name, controls] of [
    ['C1', [0x80, 0x85, 0x9f]],
    ['Unicode separators', [0x2028, 0x2029]],
    ['bidirectional formatting', [0x202a, 0x202e, 0x2066, 0x2069]],
  ]) {
    test(`queue-robust: 4 ${flag} rejects ${name} without changing state`, async (t) => {
      const queue = commandFixture(t);
      const initialState = flag === '--resume' ? SAVED_PAUSE : { paused: false };
      queue.save(initialState);

      for (const control of controls) {
        const input = `reason${String.fromCodePoint(control)}detail`;
        await assertRejectedCommand(queue.command, [flag, input], /caracteres de controle/);
        assert.deepEqual(queue.read(), initialState);
      }
    });
  }
}

for (const scope of [[], ['--level', 'simples']]) {
  const target = scope.length ? 'simple level' : 'repository';
  test(`queue-robust: 4 ${target} pause fails if another write replaces it`, async (t) => {
    const queue = commandFixture(t);
    const competingState = scope.length
      ? { pausedLevels: { simples: { reason: PAUSE_REASON, since: NOW + 1 } } }
      : { paused: false };
    const rename = fs.renameSync;
    const race = t.mock.method(fs, 'renameSync', (from, to) => {
      rename(from, to);
      if (to === queue.stateFile) queue.save(competingState);
    });
    syncBuiltinESMExports();
    try {
      await assertRejectedCommand(queue.command, ['--pause', PAUSE_REASON, ...scope], /repita o comando/i);
      assert.deepEqual(queue.read(), competingState);
    } finally {
      race.mock.restore();
      syncBuiltinESMExports();
    }
  });
}

test('queue-robust: 4 reports a simple level pause on the simulation header', async (t) => {
  const queue = commandFixture(t);
  const header = `queue: ${REPO} modo=valer pausado=não`;
  assert.equal((await queue.command()).lines[0], header);

  await queue.command('--pause', PAUSE_REASON, '--level', 'simples');
  assert.equal((await queue.command()).lines[0], `${header} nivel-simples=pausado`);
});

for (const levelResume of [false, true]) {
  const suffix = levelResume ? ' followed by a simple-level resume' : '';

  test('pause-resume: T1.1 an unseen smoke FAIL pauses after a manual repository resume' + suffix, async (t) => {
    const queue = deployFixture(t, MERGED, commandFixture);
    const { previous, next, oid, github } = queue;
    queue.setNow(Date.parse(MERGED));
    await queue.command('--pause', PAUSE_REASON);
    previous.comments.push(smoke('FAIL', oid, SIGNAL));
    queue.setNow(NOW);
    await queue.command('--resume', RESUME_EVIDENCE);
    if (levelResume) {
      queue.setNow(NOW + 1_000);
      await queue.command('--pause', PAUSE_REASON, '--level', 'simples');
      await queue.command('--resume', RESUME_EVIDENCE, '--level', 'simples');
    }

    const now = NOW + 2_000;
    const result = await queue.apply(now);
    const reason = new RegExp(`smoke FAIL.*#${previous.number}\\b`, 'i');
    decision(result, next.number, 'WAIT', reason);
    assertPaused(result, queue.stateFile, reason, now);
    assert.deepEqual(github.mergeCalls(), []);
  });

  test('pause-resume: T1.2 a repository resume acknowledges the smoke FAIL that caused the pause' + suffix, async (t) => {
    const queue = deployFixture(t, MERGED, commandFixture);
    const { previous, next, oid, github } = queue;
    previous.comments.push(smoke('FAIL', oid, SIGNAL));
    const reason = new RegExp(`smoke FAIL.*#${previous.number}\\b`, 'i');
    assertPaused(await queue.apply(), queue.stateFile, reason);
    assert.deepEqual(github.mergeCalls(), []);

    queue.setNow(NOW + 1_000);
    await queue.command('--resume', RESUME_EVIDENCE);
    if (levelResume) {
      queue.setNow(NOW + 2_000);
      await queue.command('--pause', PAUSE_REASON, '--level', 'simples');
      await queue.command('--resume', RESUME_EVIDENCE, '--level', 'simples');
    }

    const result = await queue.apply(NOW + 3_000);
    decision(result, next.number, 'MERGE', undefined, true);
    assert.equal(result.paused, false);
    assert.deepEqual(github.mergeCalls(), [mergeArgs(next)]);
  });
}

test('pause-resume: T3 a repository resume clears the smoke timeout for the merge that caused it', async (t) => {
  const queue = deployFixture(t, '2026-01-01T11:58:59Z', commandFixture);
  const { previous, next, github } = queue;
  const reason = new RegExp(`tempo limite do smoke do PR #${previous.number}\\b`, 'i');
  assertPaused(await queue.apply(), queue.stateFile, reason);
  assert.deepEqual(github.mergeCalls(), []);

  queue.setNow(NOW + 1_000);
  await queue.command('--resume', RESUME_EVIDENCE);

  const result = await queue.apply(NOW + 2_000);
  decision(result, next.number, 'MERGE', undefined, true);
  assert.equal(result.paused, false);
  assert.deepEqual(github.mergeCalls(), [mergeArgs(next)]);
});

test('pause-resume: T3 a newer merge without a smoke signal still times out after a repository resume', async (t) => {
  const queue = deployFixture(t, '2026-01-01T11:58:59Z', commandFixture);
  const { next, oid, github } = queue;
  assertPaused(await queue.apply(), queue.stateFile, /tempo limite do smoke/i);
  queue.setNow(NOW + 1_000);
  await queue.command('--resume', RESUME_EVIDENCE);

  const mergedAt = NOW + 2_000;
  const newOid = queue.mergeCommit(oid, next.headRefOid);
  queue.setMain(newOid);
  Object.assign(next, { state: 'MERGED', mergedAt: new Date(mergedAt).toISOString(), mergeCommit: { oid: newOid } });
  const following = queue.addPr(3, { integrated: newOid });

  const waiting = await queue.apply(mergedAt + 59_000);
  assert.equal(waiting.paused, false);
  decision(waiting, following.number, 'WAIT', /aguardando smoke do PR #2\b/i);
  const now = mergedAt + 61_000;
  const result = await queue.apply(now);
  const reason = /tempo limite do smoke do PR #2\b/i;
  decision(result, following.number, 'WAIT', reason);
  assertPaused(result, queue.stateFile, reason, now);
  assert.deepEqual(github.mergeCalls(), []);
});

function assertNoPrEvaluation(queue, result) {
  assert.equal(result.status, 'completed', result.lines.join('\n'));
  assert.deepEqual(result.lines.filter((line) => line.startsWith('queue: ' + REPO + '#')), []);
  assert.deepEqual(queue.github.calls.filter(([subject]) => subject === 'pr'), []);
}

async function assertRejectedCommand(command, args, message) {
  await assert.rejects(command(...args), (error) => {
    assert.notEqual(error.code, 'ERR_PARSE_ARGS_UNKNOWN_OPTION', error.message);
    if (message) assert.match(error.message, message);
    return true;
  });
}

for (const mode of ['aviso', 'valer']) {
  test('pause-resume: A1 records a repository pause without apply or PR evaluation in ' + mode, async (t) => {
    const queue = commandFixture(t, { mode });
    finalReview(queue.addPr(1));

    const result = await queue.command('--pause', PAUSE_REASON);

    assert.ok(result.lines.includes(`queue: ${REPO} PAUSADO ${PAUSE_REASON}`), result.lines.join('\n'));
    assertPaused(queue.read(), queue.stateFile, /Unexpected merge in a simple PR/);
    assert.equal(queue.read().reason, PAUSE_REASON);
    assertNoPrEvaluation(queue, result);
  });
}

test('pause-resume: A2 apply prints the stored pause reason for a ready PR', async (t) => {
  const queue = commandFixture(t);
  const pr = queue.addPr(1);
  finalReview(pr);
  await queue.command('--pause', PAUSE_REASON);

  const { lines } = await queue.command('--apply');

  const line = lines.find((item) => item.startsWith(`queue: ${REPO}#${pr.number} `));
  assert.match(line ?? '', /WAIT.*repositório pausado.*Unexpected merge in a simple PR/i);
  assert.deepEqual(queue.github.mergeCalls(), []);
});

for (const [name, args, saved, message] of [
  ['an empty pause reason', ['--pause', '']],
  ['a whitespace-only pause reason', ['--pause', '   ']],
  ['pause with apply', ['--pause', PAUSE_REASON, '--apply']],
  ['pause with resume', ['--pause', PAUSE_REASON, '--resume', RESUME_EVIDENCE], SAVED_PAUSE],
  ['a second repository pause', ['--pause', 'Different reason'], SAVED_PAUSE, /Unexpected merge in a simple PR/],
]) {
  test('pause-resume: A3 rejects ' + name + ' without changing state', async (t) => {
    const queue = commandFixture(t);
    if (saved) queue.save(saved);

    await assertRejectedCommand(queue.command, args, message);

    if (saved) assert.deepEqual(queue.read(), saved);
    else assert.equal(existsSync(queue.stateFile), false);
    assert.deepEqual(queue.github.mergeCalls(), []);
  });
}

test('pause-resume: B1/B5 records resume evidence without evaluating a ready PR', async (t) => {
  const queue = commandFixture(t);
  finalReview(queue.addPr(1));
  queue.save(SAVED_PAUSE);

  const result = await queue.command('--resume', RESUME_EVIDENCE);

  assert.ok(result.lines.includes(
    `queue: ${REPO} RETOMADO motivo anterior: ${PAUSE_REASON} evidência: ${RESUME_EVIDENCE}`,
  ), result.lines.join('\n'));
  const { paused, lastResume } = queue.read();
  assert.equal(paused, false);
  assertResumeRecord(lastResume, PAUSE_REASON);
  assertNoPrEvaluation(queue, result);
});

function assertResumeRecord(record, reason, level) {
  assert.ok(record, 'Missing lastResume in repository state');
  assert.equal(record.reason, reason);
  assert.equal(record.evidence, RESUME_EVIDENCE);
  assert.equal(typeof record.at === 'number' ? record.at : Date.parse(record.at), NOW);
  if (level) assert.equal(record.level, level);
}

test('pause-resume: B2 apply merges the ready PR after a repository resume', async (t) => {
  const queue = commandFixture(t);
  const pr = queue.addPr(1);
  finalReview(pr);
  queue.save(SAVED_PAUSE);

  await queue.command('--resume', RESUME_EVIDENCE);
  const { status, lines } = await queue.command('--apply');

  assert.equal(status, 'completed', lines.join('\n'));
  assert.equal(pr.state, 'MERGED');
  assert.deepEqual(queue.github.mergeCalls(), [mergeArgs(pr)]);
});

for (const reason of ['CI da main falhou no commit ' + OLD_SHA, 'smoke FAIL do PR #1']) {
  test('pause-resume: B3 resumes an automatic pause for ' + reason, async (t) => {
    const queue = commandFixture(t);
    queue.save({ ...SAVED_PAUSE, reason });

    await queue.command('--resume', RESUME_EVIDENCE);

    const { paused, lastResume } = queue.read();
    assert.equal(paused, false);
    assertResumeRecord(lastResume, reason);
  });
}

for (const [name, args, saved, message] of [
  ['empty evidence', ['--resume', ''], SAVED_PAUSE],
  ['resume with apply', ['--resume', RESUME_EVIDENCE, '--apply'], SAVED_PAUSE],
  ['resume without a pause', ['--resume', RESUME_EVIDENCE], undefined, /não está pausado/],
]) {
  test('pause-resume: B4 rejects ' + name + ' without changing state', async (t) => {
    const queue = commandFixture(t);
    if (saved) queue.save(saved);

    await assertRejectedCommand(queue.command, args, message);

    if (saved) assert.deepEqual(queue.read(), saved);
    else assert.equal(existsSync(queue.stateFile), false);
    assert.deepEqual(queue.github.mergeCalls(), []);
  });
}

function addV4Pr(queue, level = 'simples', fields = {}) {
  const pr = queue.addPr(1, {
    ...fields,
    body: `Gravidade: ${level}\nFluxo: V4\nExecutor: codex\nCartões: card-1 codex`,
  });
  finalReview(pr, 'cross-reviewer');
  return pr;
}

test('pause-resume: C1 records a pause for the simple level only', async (t) => {
  const queue = commandFixture(t);

  const result = await queue.command('--pause', PAUSE_REASON, '--level', 'simples');

  assert.ok(result.lines.includes(`queue: ${REPO} PAUSADO nível simples ${PAUSE_REASON}`), result.lines.join('\n'));
  const { paused, pausedLevels } = queue.read();
  assert.notEqual(paused, true);
  assert.deepEqual(Object.keys(pausedLevels), ['simples']);
  const { reason, since } = pausedLevels.simples;
  assert.equal(reason, PAUSE_REASON);
  assert.equal(typeof since === 'number' ? since : Date.parse(since), NOW);
});

test('pause-resume: C2 a level pause withholds merge from a simple PR with light final review', async (t) => {
  const queue = commandFixture(t, { v4Levels: ['simples', 'media'] });
  const pr = addV4Pr(queue);
  queue.save({ pausedLevels: { simples: LEVEL_PAUSE } });

  const { decisions } = await queue.apply();

  assert.deepEqual(queue.github.mergeCalls(), [], 'The simple PR merged while its level was paused');
  const entry = decisions.find(({ number }) => number === pr.number);
  assert.ok(entry, 'Missing decision for the paused simple PR');
  assert.equal(entry.merged, false);
  assert.match(entry.reasons.join('\n'), /nível simples pausado/i);
  assert.ok(entry.reasons.join('\n').includes(PAUSE_REASON), entry.reasons.join('\n'));
});

test('pause-resume: T2 a tech-lead approval for the full HEAD releases a simple PR during a level pause', async (t) => {
  const queue = commandFixture(t, { v4Levels: ['simples', 'media'] });
  const pr = addV4Pr(queue);

  await queue.command('--pause', PAUSE_REASON, '--level', 'simples');
  await queue.apply();
  assert.deepEqual(queue.github.mergeCalls(), []);

  finalReview(pr);
  decision(await queue.apply(), pr.number, 'MERGE', undefined, true);
  assert.deepEqual(queue.github.mergeCalls(), [mergeArgs(pr)]);
});

test('pause-resume: T2 a tech-lead approval for an abbreviated HEAD keeps the simple PR blocked', async (t) => {
  const queue = simplePauseFixture(t);
  const pr = addV4Pr(queue);
  pr.comments.push(comment('final-review: APPROVE tech-lead ' + pr.headRefOid.slice(0, 7)));

  const result = await queue.apply();
  decision(result, pr.number, 'BLOCK', /nível simples pausado/i);
  assert.deepEqual(queue.github.mergeCalls(), []);
});

test('pause-resume: only an owner tech-lead signal releases a paused simple PR', async (t) => {
  const queue = commandFixture(t, { v4Levels: ['simples'], config: { argosAuthor: ARGOS } });
  const pr = addV4Pr(queue);
  queue.save({ pausedLevels: { simples: LEVEL_PAUSE } });
  finalReview(pr, 'argos');
  pr.comments.push(comment(`final-review: APPROVE tech-lead ${pr.headRefOid}`, { author: { login: ARGOS } }));

  const { lines } = await queue.command('--apply');
  const decisionLine = lines.find((line) => line.startsWith(`queue: ${REPO}#${pr.number} `));
  assert.match(decisionLine ?? '', /BLOCK.*Falta final-review APPROVE de tech-lead no HEAD atual/);
  assert.deepEqual(queue.github.mergeCalls(), []);
});

test('pause-resume: C5 a simple level pause leaves another repository in the same state directory eligible', async (t) => {
  const queue = commandFixture(t, { v4Levels: ['simples', 'media'] });
  const other = fixture(t, { repo: OWNER + '/other-queue-fixture', v4Levels: ['simples', 'media'] });
  const pr = addV4Pr(other);

  await queue.command('--pause', PAUSE_REASON, '--level', 'simples');

  decision(await other.run({ apply: true, stateDir: queue.stateDir }), pr.number, 'MERGE', undefined, true);
  assert.deepEqual(other.github.mergeCalls(), [mergeArgs(pr)]);
});

for (const repositoryPaused of [false, true]) {
  test(`pause-resume: C6 a level resume ${repositoryPaused ? 'preserves an existing repository pause' : 'restores light final review'}`, async (t) => {
    const queue = commandFixture(t, { v4Levels: ['simples', 'media'] });
    const pr = addV4Pr(queue);
    const repositoryState = repositoryPaused ? { ...SAVED_PAUSE, reason: 'Repository incident' } : { paused: false };
    queue.save({ ...repositoryState, pausedLevels: { simples: LEVEL_PAUSE } });

    await queue.command('--resume', RESUME_EVIDENCE, '--level', 'simples');

    const { pausedLevels, lastResume } = queue.read();
    assert.equal(pausedLevels?.simples, undefined);
    assertResumeRecord(lastResume, PAUSE_REASON, 'simples');
    const result = await queue.apply();
    if (repositoryPaused) {
      assertPaused(result, queue.stateFile, /Repository incident/, Date.parse(SAVED_PAUSE.since));
      decision(result, pr.number, 'WAIT', /Repository incident/);
      assert.deepEqual(queue.github.mergeCalls(), []);
    } else {
      assert.equal(result.paused, false);
      decision(result, pr.number, 'MERGE', undefined, true);
      assert.deepEqual(queue.github.mergeCalls(), [mergeArgs(pr)]);
    }
  });
}

for (const [name, args, saved] of [
  ['an unsupported pause level', ['--pause', PAUSE_REASON, '--level', 'media']],
  ['an unsupported resume level', ['--resume', RESUME_EVIDENCE, '--level', 'media'],
    { ...SAVED_PAUSE, pausedLevels: { simples: LEVEL_PAUSE } }],
  ['a level without a pause or resume operation', ['--level', 'simples']],
]) {
  test('pause-resume: C7 rejects ' + name, async (t) => {
    const queue = commandFixture(t);
    if (saved) queue.save(saved);

    await assertRejectedCommand(queue.command, args);

    if (saved) assert.deepEqual(queue.read(), saved);
    else assert.equal(existsSync(queue.stateFile), false);
    assert.deepEqual(queue.github.mergeCalls(), []);
  });
}

test('pause-resume: D1 rollback to aviso leaves an approved PR for manual merge after resume', async (t) => {
  const queue = commandFixture(t);
  const pr = queue.addPr(1, { reviewDecision: 'APPROVED' });
  finalReview(pr);
  const ready = await queue.command();
  assert.ok(ready.lines.includes(`queue: ${REPO}#${pr.number} MERGE`), ready.lines.join('\n'));

  await queue.command('--pause', PAUSE_REASON);
  queue.policy.mode = 'aviso';
  await queue.command('--resume', RESUME_EVIDENCE);
  const { lines, status } = await queue.command('--apply');

  assert.equal(status, 'completed', lines.join('\n'));
  assert.ok(lines.some((line) => line.includes('modo=aviso')), lines.join('\n'));
  assert.ok(lines.includes(`queue: ${REPO}#${pr.number} MERGE`), lines.join('\n'));
  assert.deepEqual(queue.github.mergeCalls(), []);
});

test('pause-resume: E a docs floor raised after an escape makes a declared simple PR require medium review', async (t) => {
  const queue = fixture(t);
  const pr = queue.addPr(1, { path: 'docs/x.md' });
  decision(await queue.run(), pr.number, 'MERGE');

  const policy = { ...queue.policy, rules: [...queue.policy.rules, { pattern: 'docs/**', level: 'media' }] };
  decision(await queue.run({ policy }), pr.number, 'BLOCK', /final-review.*tech-lead/i);

  finalReview(pr);
  decision(await queue.run({ policy }), pr.number, 'MERGE');
});

function simplePauseFixture(t) {
  const queue = commandFixture(t, { v4Levels: ['simples', 'media'] });
  queue.save({ pausedLevels: { simples: LEVEL_PAUSE } });
  return queue;
}

async function assertSimplePauseBlocks(queue, pr, options) {
  const result = await queue.run({ ...options, apply: true, stateDir: queue.stateDir });
  assert.deepEqual(queue.github.mergeCalls(), [], 'A PR with a simple path floor merged during the simple pause');
  assertSimplePauseReason(result, pr);
}

function assertSimplePauseReason(result, pr) {
  const entry = result.decisions.find(({ number }) => number === pr.number);
  assert.ok(entry, 'Missing decision for the PR with a simple path floor');
  assert.equal(entry.merged, false);
  assert.match(entry.reasons.join('\n'), /nível simples pausado/i);
}

test('pause-resume: R1.1 a medium declaration keeps the simple path pause', async (t) => {
  const queue = simplePauseFixture(t);
  const pr = addV4Pr(queue, 'media');

  await assertSimplePauseBlocks(queue, pr);
});

for (const [name, fields, options] of [
  ['a pending check', {
    statusCheckRollup: [{ __typename: 'CheckRun', name: 'ci', status: 'IN_PROGRESS', conclusion: '' }],
  }],
  ['a blocked merge state', { mergeStateStatus: 'BLOCKED' }],
  ['partial integration', { integrated: null }, { integrate: () => 'PARTIAL' }],
]) {
  test('pause-resume: R1.2 promotion by ' + name + ' keeps the simple path pause', async (t) => {
    const queue = simplePauseFixture(t);
    const pr = addV4Pr(queue, 'simples', fields);

    await assertSimplePauseBlocks(queue, pr, options);
  });
}

test('pause-resume: R1.3 tech-lead approval releases the paused PR with a medium declaration', async (t) => {
  const queue = simplePauseFixture(t);
  const pr = addV4Pr(queue, 'media');
  const withLightReview = await queue.run({ stateDir: queue.stateDir });

  pr.comments.pop();
  finalReview(pr);
  decision(await queue.apply(), pr.number, 'MERGE', undefined, true);
  assert.deepEqual(queue.github.mergeCalls(), [mergeArgs(pr)]);
  assertSimplePauseReason(withLightReview, pr);
});

test('pause-resume: R1.4 a medium path floor still allows light final review', async (t) => {
  const queue = simplePauseFixture(t);
  queue.policy.rules.push({ pattern: 'docs/**', level: 'media' });
  const pr = addV4Pr(queue);

  decision(await queue.apply(), pr.number, 'MERGE', undefined, true);
  assert.deepEqual(queue.github.mergeCalls(), [mergeArgs(pr)]);
});

test('pause-resume: R1.4 a high path floor keeps its usual gates during the simple pause', async (t) => {
  const queue = simplePauseFixture(t);
  const pr = addV4Pr(queue, 'simples', { path: 'migrations/x.sql' });
  pr.comments.push(comment('cross-review: APPROVE tech-lead ' + pr.headRefOid));
  const result = await queue.apply();
  decision(result, pr.number, 'BLOCK', /final-review/i);
  assert.doesNotMatch(result.decisions[0].reasons.join('\n'), /nível simples pausado/i);
  assert.deepEqual(queue.github.mergeCalls(), []);

  finalReview(pr);
  pr.comments.push(comment('gate: seguranca PASS ' + pr.headRefOid));
  decision(await queue.apply(), pr.number, 'MERGE', undefined, true);
  assert.deepEqual(queue.github.mergeCalls(), [mergeArgs(pr)]);
});

for (const [name, scope] of [['repository', []], ['simple level', ['--level', 'simples']]]) {
  test('pause-resume: R2.1 pauses the ' + name + ' with the execution lock held', async (t) => {
    const queue = commandFixture(t);
    const lockFile = queue.stateFile + '.lock';
    const lock = JSON.stringify({ pid: process.ppid, since: NOW });
    writeFileSync(lockFile, lock);

    const result = await queue.command('--pause', PAUSE_REASON, ...scope);

    assertNoPrEvaluation(queue, result);
    const saved = queue.read();
    if (scope.length) assert.equal(saved.pausedLevels?.simples?.reason, PAUSE_REASON);
    else assertPaused(saved, queue.stateFile, /Unexpected merge in a simple PR/);
    assert.equal(readFileSync(lockFile, 'utf8'), lock);
  });

  test('pause-resume: R2.3 resume removes the ' + name + ' pause recorded under the execution lock', async (t) => {
    const queue = commandFixture(t);
    const lockFile = queue.stateFile + '.lock';
    writeFileSync(lockFile, JSON.stringify({ pid: process.ppid, since: NOW }));
    await queue.command('--pause', PAUSE_REASON, ...scope);
    rmSync(lockFile);

    const result = await queue.command('--resume', RESUME_EVIDENCE, ...scope);

    assertNoPrEvaluation(queue, result);
    const saved = queue.read();
    if (scope.length) assert.equal(saved.pausedLevels?.simples, undefined);
    else assert.equal(saved.paused, false);
    assertResumeRecord(saved.lastResume, PAUSE_REASON, scope[1]);
  });

  test('pause-resume: R2.5 resume keeps the ' + name + ' pause while execution owns the lock', async (t) => {
    const queue = commandFixture(t);
    const saved = scope.length ? { pausedLevels: { simples: LEVEL_PAUSE } } : SAVED_PAUSE;
    queue.save(saved);
    const lockFile = queue.stateFile + '.lock';
    const lock = JSON.stringify({ pid: process.ppid, since: NOW });
    writeFileSync(lockFile, lock);

    await assertRejectedCommand(queue.command, ['--resume', RESUME_EVIDENCE, ...scope], /Fila já em execução/i);

    assert.deepEqual(queue.read(), saved);
    assert.equal(readFileSync(lockFile, 'utf8'), lock);
    assert.deepEqual(queue.github.calls, []);
  });
}

test('pause-resume: R2.2 apply sees a pause just before a later merge', async (t) => {
  const queue = commandFixture(t);
  const first = queue.addPr(1);
  const next = queue.addPr(2, { integrated: null });
  let nextViews = 0;
  const gh = (args) => {
    const [subject, action, number] = args;
    if (subject !== 'pr' || action !== 'view' || number !== String(next.number)) return queue.github.gh(args);
    nextViews += 1;
    if (nextViews === 2) {
      // Model a concurrent pause write independently of the manual command's lock behavior.
      assert.deepEqual(queue.github.mergeCalls(), [mergeArgs(first)]);
      queue.save(SAVED_PAUSE);
    }
    return queue.github.gh(args);
  };

  const result = await queue.run({ apply: true, stateDir: queue.stateDir, gh });

  assert.ok(nextViews >= 2, 'The concurrent pause was not recorded');
  assert.deepEqual(queue.github.mergeCalls(), [mergeArgs(first)], 'Apply merged a second PR after the pause was recorded');
  decision(result, next.number, 'WAIT', /Unexpected merge in a simple PR/);
});

for (const [name, reason] of [['broken main CI', /CI da main/i], ['failed smoke', /smoke.*FAIL/i]]) {
  test('pause-resume: R2.4 apply records an automatic pause for ' + name + ' that resume removes', async (t) => {
    const queue = commandFixture(t, { deploy: name === 'failed smoke' });
    let next;
    if (name === 'failed smoke') {
      const previous = queue.addPr(1);
      const oid = queue.mergeCommit(queue.base, previous.headRefOid);
      queue.setMain(oid);
      Object.assign(previous, { state: 'MERGED', mergedAt: MERGED, mergeCommit: { oid } });
      previous.comments.push(smoke('FAIL', oid, SIGNAL));
      next = queue.addPr(2, { integrated: oid });
    } else {
      queue.checkRuns.set(queue.base, [{ name: 'ci', status: 'completed', conclusion: 'failure' }]);
      next = queue.addPr(1);
    }
    const result = await queue.apply();
    assertPaused(result, queue.stateFile, reason);
    decision(result, next.number, 'WAIT', reason);
    assert.deepEqual(queue.github.mergeCalls(), []);
    const savedReason = queue.read().reason;

    await queue.command('--resume', RESUME_EVIDENCE);

    assert.equal(queue.read().paused, false);
    assertResumeRecord(queue.read().lastResume, savedReason);
  });
}

const CONTROL_CHARACTERS = [
  ['LF', '\n'], ['CR', '\r'], ['tab', '\t'], ['ESC', '\u001b'],
  ['NUL', '\u0000'], ['unit separator', '\u001f'], ['DEL', '\u007f'],
];

for (const [flag, validText] of [['--pause', PAUSE_REASON], ['--resume', RESUME_EVIDENCE]]) {
  for (const [name, character] of CONTROL_CHARACTERS) {
    test(`pause-resume: R3 ${flag} rejects ${name} without changing state or emitting command output`, async (t) => {
      const queue = commandFixture(t);
      const resuming = flag === '--resume';
      if (resuming) queue.save(SAVED_PAUSE);
      const initialState = resuming ? readFileSync(queue.stateFile, 'utf8') : undefined;
      const log = t.mock.method(console, 'log', () => {});
      const errorLog = t.mock.method(console, 'error', () => {});

      await assert.rejects(queue.command(flag, validText + character + 'fixture suffix'), (error) => {
        assert.doesNotMatch(error.message, /[\u0000-\u001f\u007f]/);
        return true;
      });

      assert.equal(log.mock.callCount(), 0);
      assert.equal(errorLog.mock.callCount(), 0);
      if (resuming) assert.equal(readFileSync(queue.stateFile, 'utf8'), initialState);
      else assert.equal(existsSync(queue.stateFile), false);
      assert.deepEqual(readdirSync(queue.stateDir), resuming ? [REPO.replace('/', '-') + '.json'] : []);

      const result = await queue.command(flag, validText);
      assertNoPrEvaluation(queue, result);
      assert.ok(result.lines.some((line) => line.includes(validText)));
      if (resuming) assertResumeRecord(queue.read().lastResume, PAUSE_REASON);
      else assert.equal(queue.read().reason, PAUSE_REASON);
    });
  }
}

test('restart skips previously merged PRs and does not merge a PR twice', async (t) => {
  const { addPr, run, github } = fixture(t);
  addPr(1, { state: 'MERGED', mergedAt: MERGED, mergeCommit: { oid: OLD_SHA } });
  const pr = addPr(2);

  const first = await run({ apply: true });
  assert.deepEqual(first.decisions.map(({ number }) => number), [2]);
  decision(first, 2, 'MERGE', undefined, true);
  assert.deepEqual((await run({ apply: true })).decisions, []);
  assert.deepEqual(github.mergeCalls(), [mergeArgs(pr)]);
});

test('default loadPolicy failure blocks every PR with its reason', async (t) => {
  const { addPr, advance, repoDir, run, github } = fixture(t, { mode: 'aviso' });
  addPr(1);
  addPr(2);
  advance('.claude/gravity.json', '{ invalid JSON');
  assert.throws(() => loadPolicy(repoDir), /Invalid JSON.*gravity\.json/);

  const result = await run({ apply: true, policy: undefined });
  for (const number of [1, 2]) decision(result, number, 'BLOCK', /gravity\.json|policy|política/i);
  assert.deepEqual(github.mergeCalls(), []);
});

test('valer without allowedAuthors blocks every PR and issues no merge', async (t) => {
  const { addPr, run, github } = fixture(t);
  addPr(1);
  addPr(2);

  const result = await run({ apply: true, allowedAuthors: undefined });
  for (const number of [1, 2]) decision(result, number, 'BLOCK', /allowedAuthors ausente/i);
  assert.deepEqual(github.mergeCalls(), []);
});

for (const conclusion of ['failure', 'timed_out', 'cancelled', 'startup_failure', 'action_required']) {
  test('queue-robust: 1 broken main CI (' + conclusion + ') pauses a repository without deploy', async (t) => {
    const { addPr, checkRuns, local, run, github, stateFile } = fixture(t);
    addPr(1);
    addPr(2);
    checkRuns.set(local('rev-parse', MAIN).trim(), [
      { name: conclusion === 'cancelled' ? 'lint' : 'ci', status: 'completed', conclusion: 'success' },
      { name: 'ci', status: 'completed', conclusion },
    ]);

    const result = await run({ apply: true });
    assertPaused(result, stateFile, /main/i);
    for (const number of [1, 2]) decision(result, number, 'WAIT');
    assert.deepEqual(github.mergeCalls(), []);
  });
}

for (const successIn of ['the latest runs', 'the run history']) {
  test('queue-robust: 1 a same-name success in ' + successIn + ' clears a cancellation on main', async (t) => {
    const { addPr, base, run, github, stateFile } = fixture(t);
    const pr = addPr(1);
    const cancelledPage = { check_runs: [{ name: 'ci', status: 'completed', conclusion: 'cancelled' }] };
    const successPage = { check_runs: [{ name: 'ci', status: 'completed', conclusion: 'success' }] };
    const gh = (args) => {
      if (args[0] !== 'api' || !args[1].includes('/commits/' + base + '/check-runs')) return github.gh(args);
      const includesSuccess = successIn === 'the latest runs' || args[1].includes('filter=all');
      return JSON.stringify(includesSuccess ? [cancelledPage, successPage] : [cancelledPage]);
    };

    const result = await run({ apply: true, gh });
    assert.equal(result.paused, false);
    decision(result, 1, 'MERGE', undefined, true);
    assert.deepEqual(github.mergeCalls(), [mergeArgs(pr)]);
    assert.equal(existsSync(stateFile), false);
  });
}

for (const [name, runs] of [['empty', []], ['pending only', [{ name: 'ci', status: 'in_progress', conclusion: null }]]]) {
  test('main CI with ' + name + ' check-runs is not broken and the PR merges', async (t) => {
    const { addPr, checkRuns, local, run, github, stateFile } = fixture(t);
    const pr = addPr(1);
    checkRuns.set(local('rev-parse', MAIN).trim(), runs);

    const result = await run({ apply: true });
    assert.equal(result.paused, false);
    decision(result, 1, 'MERGE', undefined, true);
    assert.deepEqual(github.mergeCalls(), [mergeArgs(pr)]);
    assert.equal(existsSync(stateFile), false);
  });
}

for (const [name, fields] of [
  ['stalled CI (pending check)', { statusCheckRollup: [{ __typename: 'CheckRun', name: 'ci', status: 'IN_PROGRESS', conclusion: '' }] }],
  ['queue-robust: 2 stalled CI (pending check without typename)', { statusCheckRollup: [{ name: 'ci', status: 'IN_PROGRESS' }] }],
  ['stalled CI (blocked merge state)', { mergeStateStatus: 'BLOCKED' }],
]) {
  test(name + ' needs final-review on the current HEAD', async (t) => {
    const { addPr, run } = fixture(t);
    const pr = addPr(1, fields);

    decision(await run(), 1, 'BLOCK', /final-review/i);
    pr.comments.push(comment('final-review: APPROVE tech-lead ' + OLD_SHA));
    decision(await run(), 1, 'BLOCK', /final-review/i);
    finalReview(pr);
    decision(await run(), 1, 'MERGE');
  });
}

// Lock file contract: <stateFile>.lock holds JSON { pid, since } (since in epoch ms).
function deadPid() {
  return spawnSync(process.execPath, ['-e', '']).pid;
}

test('queue-robust: 3 clears an orphaned recovery lock before taking over', async (t) => {
  const { addPr, run, stateFile } = fixture(t);
  const lockFile = stateFile + '.lock';
  const recoveryFile = lockFile + '.recovery';
  writeFileSync(lockFile, JSON.stringify({ pid: process.pid, since: NOW - 3 * 3_600_000 }));
  writeFileSync(recoveryFile, '');
  const stale = new Date(Date.now() - 11 * 60_000);
  utimesSync(recoveryFile, stale, stale);
  addPr(1);

  decision(await run(), 1, 'MERGE');
  assert.equal(existsSync(recoveryFile), false);
  assert.equal(existsSync(lockFile), false);
});

for (const contents of ['{"pid":', 'null', '{"pid":1}']) {
  test('queue-robust: 3 names both lock paths for invalid lock data ' + contents, async (t) => {
    const { run, stateFile } = fixture(t);
    const lockFile = stateFile + '.lock';
    const recoveryFile = lockFile + '.recovery';
    writeFileSync(lockFile, contents);

    await assert.rejects(run(), (error) => !(error instanceof SyntaxError)
      && error.message.includes(lockFile) && error.message.includes(recoveryFile));
    assert.equal(readFileSync(lockFile, 'utf8'), contents);
  });
}

test('queue-robust: 3 renews ownership before processing the next PR', async (t) => {
  const { addPr, github, run, stateFile } = fixture(t);
  const lockFile = stateFile + '.lock';
  const later = NOW + 3 * 3_600_000;
  let clock = NOW;
  t.mock.method(Date, 'now', () => clock);
  addPr(1, { isDraft: true });
  const pr = addPr(2);
  let contender;
  let renewedLock;
  const gh = (args) => {
    if (args[0] === 'pr' && args[1] === 'view') {
      if (args[2] === '1') clock = later;
      if (args[2] === '2' && !contender) {
        renewedLock = JSON.parse(readFileSync(lockFile, 'utf8'));
        contender = run({ now: later }).then(() => undefined, (error) => error);
      }
    }
    return github.gh(args);
  };

  const result = await run({ apply: true, gh }).finally(async () => {
    assert.ok(contender);
    assert.match((await contender)?.message ?? '', /Fila já em execução/);
  });

  assert.deepEqual(renewedLock, { pid: process.pid, since: later });
  decision(result, 2, 'MERGE', undefined, true);
  assert.deepEqual(github.mergeCalls(), [mergeArgs(pr)]);
  assert.equal(existsSync(lockFile), false);
});

for (const [name, owner] of [
  ['a dead owner', () => ({ pid: deadPid(), since: NOW - 60_000 })],
  ['an owner older than 2 hours', () => ({ pid: process.pid, since: NOW - 3 * 3_600_000 })],
]) {
  test('queue resumes a lock left by ' + name, async (t) => {
    const { addPr, run, github, stateFile } = fixture(t);
    const lockFile = stateFile + '.lock';
    writeFileSync(lockFile, JSON.stringify(owner()));
    const pr = addPr(1);

    decision(await run({ apply: true }), 1, 'MERGE', undefined, true);
    assert.deepEqual(github.mergeCalls(), [mergeArgs(pr)]);
    assert.equal(existsSync(lockFile), false);
  });
}

test('queue fails clearly naming the pid when the lock owner is alive and recent', async (t) => {
  const { addPr, run, github, stateFile } = fixture(t);
  const lockFile = stateFile + '.lock';
  const lock = JSON.stringify({ pid: process.pid, since: NOW - 60_000 });
  writeFileSync(lockFile, lock);
  addPr(1);

  await assert.rejects(run({ apply: true }), (error) => error.message.includes(String(process.pid)));
  assert.deepEqual(github.mergeCalls(), []);
  assert.equal(readFileSync(lockFile, 'utf8'), lock);
});

for (const [name, body, author] of [
  ['plain', 'BLOCKED: unresolved finding', OWNER],
  ['marker from any author', '<!-- queue-marker -->\nBLOCKED: unresolved finding', 'untrusted-example'],
]) {
  test('a ' + name + ' BLOCKED comment blocks the PR', async (t) => {
    const { addPr, run, github } = fixture(t);
    const pr = addPr(1);
    pr.comments.push(comment(body, { author: { login: author } }));

    decision(await run({ apply: true }), 1, 'BLOCK', /BLOCKED/);
    assert.deepEqual(github.mergeCalls(), []);
  });
}

for (const [name, check] of [
  ['failed CheckRun', { __typename: 'CheckRun', name: 'ci', status: 'COMPLETED', conclusion: 'FAILURE' }],
  ['StatusContext FAILURE', { __typename: 'StatusContext', context: 'ci', state: 'FAILURE' }],
  ['StatusContext ERROR', { __typename: 'StatusContext', context: 'ci', state: 'ERROR' }],
  ['failure without typename', { name: 'ci', status: 'COMPLETED', conclusion: 'FAILURE' }],
  ['error state without typename', { context: 'ci', state: 'ERROR' }],
  ['unknown format', { name: 'ci' }],
  ['cancelled without typename', { name: 'ci', status: 'COMPLETED', conclusion: 'CANCELLED' }],
]) {
  test('queue-robust: 2 PR CI failure (' + name + ') blocks the PR even with final-review', async (t) => {
    const { addPr, run, github } = fixture(t);
    const pr = addPr(1, { statusCheckRollup: [check] });
    finalReview(pr);

    decision(await run({ apply: true }), 1, 'BLOCK', /CI/);
    assert.deepEqual(github.mergeCalls(), []);
  });
}

test('a failing gh pr merge on an unchanged OPEN PR waits without pausing the repository', async (t) => {
  const { addPr, hooks, run, github, stateFile } = fixture(t);
  const pr = addPr(1);
  hooks.mergeError = true;

  const result = await run({ apply: true });
  assert.deepEqual(github.mergeCalls(), [mergeArgs(pr)]);
  decision(result, 1, 'WAIT', /merge/i);
  assert.equal(result.paused, false);
  assert.equal(existsSync(stateFile), false);
});

test('a dependency whose gh pr view fails only holds the dependent PR', async (t) => {
  const { addPr, run } = fixture(t);
  addPr(1, { body: 'Gravidade: simples\nDepende de #99', createdAt: '2026-01-01T10:00:00Z' });
  addPr(2, { createdAt: '2026-01-01T10:01:00Z' });

  const result = await run();
  decision(result, 1, 'WAIT', /depend/i);
  decision(result, 2, 'MERGE');
});

function integrateSpy(verdict = 'PASS') {
  const calls = [];
  return { calls, integrate: (...args) => { calls.push(args); return verdict; } };
}

for (const [name, comments] of [
  ['no cross-review', () => []],
  ['a cross-review for another HEAD', () => [comment('cross-review: APPROVE cross-reviewer ' + OLD_SHA)]],
  ['a cross-review from an unauthorized author', (head) => [comment('cross-review: APPROVE cross-reviewer ' + head, { author: { login: 'untrusted-example' } })]],
  ['a cross-review that requests changes', (head) => [comment('cross-review: CHANGES_REQUIRED cross-reviewer ' + head)]],
]) {
  test('integrate is not called and the PR waits with ' + name, async (t) => {
    const { addPr, run, github } = fixture(t);
    const pr = addPr(1, { integrated: null });
    pr.comments = comments(pr.headRefOid);
    const { calls, integrate } = integrateSpy();

    const result = await run({ apply: true, integrate });
    assert.deepEqual(calls, []);
    decision(result, 1, 'WAIT', /integrate/i);
    decision(result, 1, 'WAIT', /autoriza|cross-review|cruzada/i);
    assert.deepEqual(github.mergeCalls(), []);
  });
}

for (const mode of ['aviso', 'valer']) {
  test('a PR from an author outside allowedAuthors is blocked without integrate in ' + mode, async (t) => {
    const { addPr, run, github } = fixture(t, { mode });
    addPr(1, { integrated: null, author: { login: 'untrusted-example' } });
    const { calls, integrate } = integrateSpy();

    const result = await run({ apply: true, integrate });
    assert.deepEqual(calls, []);
    decision(result, 1, 'BLOCK', /autor/i);
    assert.deepEqual(github.mergeCalls(), []);
  });
}

test('without allowedAuthors in aviso integrate is never called', async (t) => {
  const { addPr, run } = fixture(t, { mode: 'aviso' });
  addPr(1, { integrated: null });
  addPr(2, { integrated: null });
  const { calls, integrate } = integrateSpy();

  await run({ integrate, allowedAuthors: undefined });
  assert.deepEqual(calls, []);
});

test('integrate runs once for the current pair when author and cross-review are authorized', async (t) => {
  const { addPr, base, run } = fixture(t);
  const pr = addPr(1, { integrated: null });
  const { calls, integrate } = integrateSpy();

  decision(await run({ integrate }), 1, 'MERGE');
  assert.deepEqual(calls, [[pr.headRefOid, base]]);
});

for (const [name, mode, apply] of [['aviso with apply', 'aviso', true], ['valer without apply', 'valer', false]]) {
  for (const [label, green] of [['empty', []], ['success', [{ name: 'ci', status: 'completed', conclusion: 'success' }]]]) {
    test('broken main CI in ' + name + ' only waits, persists nothing and recovers on a ' + label + ' main', async (t) => {
      const { addPr, checkRuns, local, run, github, stateFile } = fixture(t, { mode });
      const mainSha = local('rev-parse', MAIN).trim();
      finalReview(addPr(1));
      finalReview(addPr(2));
      checkRuns.set(mainSha, [{ name: 'ci', status: 'completed', conclusion: 'failure' }]);

      const result = await run({ apply });
      assert.equal(result.paused, false);
      for (const number of [1, 2]) decision(result, number, 'WAIT', /main/i);
      assert.equal(existsSync(stateFile), false);
      assert.deepEqual(readdirSync(join(stateFile, '..')), []);
      assert.deepEqual(github.mergeCalls(), []);

      checkRuns.set(mainSha, green);
      const next = await run();
      assert.equal(next.paused, false);
      decision(next, 1, 'MERGE');
      decision(next, 2, 'MERGE');
    });
  }
}
