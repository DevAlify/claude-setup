import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { loadPolicy, validatePolicy } from '../gravity.mjs';
import { fakeGh } from './fake-gh.mjs';

const queueUrl = new URL('../queue.mjs', import.meta.url);
const { runQueue } = await import(queueUrl.href).catch((error) => {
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

function fixture(t, { mode = 'valer', deploy = false, beforeMerge, v4Levels, requireV4 } = {}) {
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
  local('remote', 'add', 'origin', 'https://github.com/' + REPO + '.git');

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
      policy, stateDir, now: NOW, allowedAuthors: [OWNER, ARGOS], smokeTimeoutMs: 60_000,
      ...overrides,
    });
    assert.equal(result.repo, REPO);
    if (!('policy' in overrides)) assert.equal(result.mode, mode);
    assert.equal(typeof result.paused, 'boolean');
    assert.ok(Array.isArray(result.decisions));
    return result;
  }

  return {
    addPr, advance, base, checkRuns, commit, github, gitCalls, hooks, local, mergeCommit, policy, repoDir, run, setMain,
    stateFile: join(stateDir, 'example-owner-queue-fixture.json'),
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

function assertPaused(result, stateFile, reason) {
  assert.equal(result.paused, true);
  const state = JSON.parse(readFileSync(stateFile, 'utf8'));
  assert.equal(state.paused, true);
  assert.match(state.reason, reason);
  const since = typeof state.since === 'number' ? state.since : Date.parse(state.since);
  assert.equal(since, NOW);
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

function deployFixture(t, mergedAt = MERGED) {
  const queue = fixture(t, { deploy: true });
  const previous = queue.addPr(1);
  const oid = queue.mergeCommit(queue.base, previous.headRefOid);
  queue.setMain(oid);
  Object.assign(previous, { state: 'MERGED', mergedAt, mergeCommit: { oid } });
  const next = queue.addPr(2, { integrated: oid });
  return { ...queue, previous, next, oid };
}

test('deploy waits for smoke and allows the next merge after an authorized PASS on the previous merge SHA', async (t) => {
  const { previous, next, oid, github, run } = deployFixture(t);

  const waiting = await run({ apply: true });
  assert.equal(waiting.paused, false);
  decision(waiting, 2, 'WAIT', /smoke/i);
  assert.deepEqual(github.mergeCalls(), []);

  previous.comments.push(comment('smoke: PASS ' + oid, { author: { login: ARGOS } }));
  decision(await run({ apply: true }), 2, 'MERGE', undefined, true);
  assert.deepEqual(github.mergeCalls(), [mergeArgs(next)]);
});

test('deploy uses the most recent smoke signal and pauses on FAIL even with an older PASS', async (t) => {
  const { previous, oid, run, github, stateFile } = deployFixture(t);
  previous.comments.push(
    comment('smoke: FAIL ' + oid, { createdAt: '2026-01-01T11:59:58Z' }),
    comment('smoke: PASS ' + oid, { createdAt: '2026-01-01T11:59:52Z' }),
  );

  assertPaused(await run({ apply: true }), stateFile, /smoke.*FAIL|FAIL.*smoke/i);
  assert.deepEqual(github.mergeCalls(), []);
});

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
  test('broken main CI (' + conclusion + ') pauses a repository without deploy and every PR waits', async (t) => {
    const { addPr, checkRuns, local, run, github, stateFile } = fixture(t);
    addPr(1);
    addPr(2);
    checkRuns.set(local('rev-parse', MAIN).trim(), [
      { name: 'lint', status: 'completed', conclusion: 'success' },
      { name: 'ci', status: 'completed', conclusion },
    ]);

    const result = await run({ apply: true });
    assertPaused(result, stateFile, /main/i);
    for (const number of [1, 2]) decision(result, number, 'WAIT');
    assert.deepEqual(github.mergeCalls(), []);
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
  ['pending check', { statusCheckRollup: [{ __typename: 'CheckRun', name: 'ci', status: 'IN_PROGRESS', conclusion: '' }] }],
  ['blocked merge state', { mergeStateStatus: 'BLOCKED' }],
]) {
  test('stalled CI (' + name + ') needs final-review on the current HEAD', async (t) => {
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
]) {
  test('PR CI failure (' + name + ') blocks the PR even with final-review', async (t) => {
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
