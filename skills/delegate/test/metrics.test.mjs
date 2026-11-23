import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const metricsUrl = new URL('../metrics.mjs', import.meta.url);
const { aggregate, collect, main, render } = await import(metricsUrl.href).catch((error) => {
  if (error.code === 'ERR_MODULE_NOT_FOUND' && error.url === metricsUrl.href) return {};
  throw error;
});

const R1 = 'example-owner/app';
const R2 = 'example-owner/site';
const T0 = Date.parse('2026-02-01T00:00:00Z');
const at = (hours) => new Date(T0 + hours * 3600e3).toISOString();
const sha = (c) => c.repeat(40);

const OWNER = 'example-owner';
const OWNER_AUTHOR = { login: OWNER };
const cross = (h) => ({ body: 'cross-review: APPROVE codex ' + sha('a'), createdAt: at(h), author: OWNER_AUTHOR });
const finalReview = (h, oid = sha('c')) => ({ body: 'final-review: APPROVE tech-lead ' + oid, createdAt: at(h), author: OWNER_AUTHOR });
const finalChanges = (h) => ({ body: 'final-review: CHANGES_REQUIRED tech-lead ' + sha('c'), createdAt: at(h), author: OWNER_AUTHOR });
const smoke = (result, oid, h, extra = {}) => ({ body: 'smoke: ' + result + ' ' + oid, createdAt: at(h), author: { login: OWNER }, lastEditedAt: null, ...extra });
const record = (initial, level, { so = 0, codex = 0, claude = 0 } = {}) => ({
  body: `review-record: nivel-inicial=${initial} nivel=${level} cruzada=APPROVE rodadas=1 final=APPROVE so-final=${so} chamadas=codex:${codex},claude:${claude}`,
  createdAt: at(0), author: OWNER_AUTHOR,
});

// Default PR: media (via Gravidade), opened at 0h, merged at 10h, no comments.
function pr(number, overrides = {}) {
  return {
    number, repo: R1, headRefName: `agent/umb-${number}`,
    body: `Issue: UMB-${number} fixture\nGravidade: media`,
    labels: [], createdAt: at(0), mergedAt: at(10), firstCommitAt: at(0), lastCommitAt: at(0),
    mergeCommit: { oid: sha('0') }, headRefOid: sha('c'), comments: [], ...overrides,
  };
}

// Issues open at 0h, so the lead time of a PR is its mergedAt in hours.
function run(prs, { metas = [], now = T0 + 100 * 3600e3, allowedAuthors = [OWNER] } = {}) {
  assert.equal(typeof aggregate, 'function', 'metrics.mjs: falta aggregate');
  const issues = prs.map((p) => ({ id: `UMB-${p.number}`, createdAt: at(0) }));
  return aggregate({ prs, metas, issues, now, allowedAuthors });
}

test('1. percentiles of lead time and first-commit-to-merge, per repo and level', () => {
  const merged = (n, lead) => pr(n, { mergedAt: at(lead), firstCommitAt: at(1) });
  const out = run([
    // media in R1, deliberately unsorted: lead 8, 2, 20, 6, 4
    merged(1, 8), merged(2, 2), merged(3, 20), merged(4, 6), merged(5, 4),
    // alta in R1: lead 7, commit-to-merge 6
    pr(6, { mergedAt: at(7), firstCommitAt: at(1), comments: [record('alta', 'alta')] }),
    // media in R2: lead 3, commit-to-merge 2
    pr(7, { repo: R2, mergedAt: at(3), firstCommitAt: at(1) }),
    // not merged: out of byRepoLevel
    pr(8, { mergedAt: null }),
  ]);
  const media = out.byRepoLevel[R1].media;
  assert.equal(media.count, 5);
  // lead sorted [2,4,6,8,20], n=5: median idx ceil(2.5)-1=2 -> 6; p90 idx ceil(4.5)-1=4 -> 20
  assert.deepEqual(media.leadTimeHours, { median: 6, p90: 20 });
  // commit-to-merge = lead-1 -> sorted [1,3,5,7,19]: median idx 2 -> 5; p90 idx 4 -> 19
  assert.deepEqual(media.commitToMergeHours, { median: 5, p90: 19 });
  const alta = out.byRepoLevel[R1].alta;
  assert.equal(alta.count, 1);
  assert.deepEqual(alta.leadTimeHours, { median: 7, p90: 7 });
  assert.deepEqual(alta.commitToMergeHours, { median: 6, p90: 6 });
  const other = out.byRepoLevel[R2].media;
  assert.equal(other.count, 1);
  assert.deepEqual(other.leadTimeHours, { median: 3, p90: 3 });
  assert.deepEqual(other.commitToMergeHours, { median: 2, p90: 2 });
});

test('2. so-final per level and calls per delivery, summed from review-record lines', () => {
  const out = run([
    pr(10, { comments: [record('alta', 'alta', { so: 2, codex: 3, claude: 1 })] }),
    pr(11, { comments: [record('alta', 'alta', { so: 1, codex: 2, claude: 4 })] }),
    pr(12, { comments: [record('media', 'media', { so: 7, codex: 1, claude: 0 })] }),
  ]);
  const { alta, media } = out.byRepoLevel[R1];
  assert.equal(alta.soFinal, 3); // 2 + 1
  assert.deepEqual(alta.calls, { codex: 5, claude: 5 }); // 3+2 and 1+4
  assert.equal(media.soFinal, 7);
  assert.deepEqual(media.calls, { codex: 1, claude: 0 });
});

test('3. escape is linked to the origin PR (Corrige #n or label escape), at the origin level', () => {
  const out = run([
    pr(20, { comments: [record('alta', 'alta')] }),
    pr(21, { body: 'Issue: UMB-21 fix\nGravidade: media\nCorrige #20' }),
    pr(22, { labels: ['escape'], body: 'Issue: UMB-22 fix\nGravidade: media\nCorrige #23' }),
    pr(23),
    // same number in another repo: no origin there, must not count for R1 #20
    pr(24, { repo: R2, body: 'Issue: UMB-24 fix\nGravidade: media\nCorrige #20' }),
  ]);
  assert.equal(out.byRepoLevel[R1].alta.escapes, 1); // from #21, counted at #20's level (alta)
  assert.equal(out.byRepoLevel[R1].media.escapes, 1); // from #22, counted at #23's level (media)
  assert.equal(out.byRepoLevel[R2].media.escapes, 0);
});

test('4. tokens per delivery by provider: window metas linked to merged PRs, missing usage is absent data', () => {
  // Real shapes: the Codex meta.json carries usage; the Claude reserve meta.json has no usage key.
  const meta = (id, o) => ({ id, branch: `agent/umb-${id}`, role: 'impl', status: 'DONE', executor: 'codex', routedTo: null, ...o });
  const usage = (input_tokens, output_tokens) => ({ usage: { input_tokens, output_tokens } });
  const out = run([
    pr(91), pr(92), pr(93), pr(94),
    pr(95, { mergedAt: null }), // open: not a delivery
  ], {
    metas: [
      meta(91, usage(100, 50)), // codex, 150 tokens
      meta(92, { routedTo: { executor: 'claude' } }), // claude reserve, no usage
      meta(93, { executor: 'claude', routedTo: { executor: 'codex' }, ...usage(100, 200) }), // codex: routedTo wins, 300 tokens
      meta(94, { role: 'test', executor: 'claude', ...usage(300, 100) }), // claude, 400 tokens
      meta(91, { id: 'r91', role: 'review', ...usage(9999, 9999) }), // same branch, but a review: not a delivery
      meta(96, usage(9999, 9999)), // no merged PR in the window: ignored
      meta(95, usage(9999, 9999)), // PR not merged: ignored
    ],
  });
  // codex: PRs 91 and 93, (150 + 300) / 2 = 225
  assert.deepEqual(out.byProvider.codex, { deliveries: 2, tokensPerDelivery: 225 });
  // claude: PRs 92 and 94; 92 has no usage, so the mean is over the data present: 400 / 1 = 400 (not 200)
  assert.equal(out.byProvider.claude.deliveries, 2);
  assert.equal(out.byProvider.claude.tokensPerDelivery, 400);
});

function task3Deliveries(metas) {
  const { byProvider } = run([pr(241, { headRefName: 'agent/b', headRefOid: sha('b') })], { metas });
  return {
    misto: byProvider.misto?.deliveries ?? 0,
    codex: byProvider.codex?.deliveries ?? 0,
    claude: byProvider.claude?.deliveries ?? 0,
  };
}

const claudeReservation = {
  id: 'a', role: 'backend', branch: 'agent/a', base: 'origin/main',
  status: 'reserved', executor: 'claude', reason: 'requires',
};
const codexPublisher = {
  id: 'b', role: 'backend', branch: 'agent/b', base: 'agent/a',
  status: 'DONE', executor: 'codex', commit: sha('b'),
};

test('Task 3: mixed PR follows Base from the merged head and counts one delivery only', () => {
  const settled = { ...claudeReservation, status: 'DONE', commit: sha('a') };
  assert.deepEqual(task3Deliveries([settled, codexPublisher]), { misto: 1, codex: 0, claude: 0 });
});

test('Task 3: abandoned reservation contributes no provider until settled', () => {
  const prior = { ...codexPublisher, id: 'prior', branch: 'agent/prior', commit: sha('c') };
  const publisher = { ...codexPublisher, base: prior.branch };
  const unrelated = { ...claudeReservation, id: 'unrelated', branch: 'agent/unrelated', status: 'DONE', commit: sha('d') };
  assert.deepEqual(task3Deliveries([unrelated, prior, claudeReservation, publisher]), { misto: 0, codex: 1, claude: 0 });

  // Same chain, now with a completed Claude card, so ignoring all ancestors cannot pass.
  const settled = { ...claudeReservation, status: 'DONE', commit: sha('a') };
  assert.deepEqual(task3Deliveries([unrelated, prior, settled, publisher]), { misto: 1, codex: 0, claude: 0 });
});

test('5. fraction of verified deploys: smoke needs the merge commit SHA and a time after the merge', () => {
  const [s1, s2, s3, s4, s6, s9] = ['1', '2', '3', '4', '6', '9'].map(sha);
  const prs = [
    pr(30, { mergedAt: at(1), mergeCommit: { oid: s1 }, comments: [smoke('PASS', s1, 2)] }),
    pr(31, { mergedAt: at(2), mergeCommit: { oid: s2 }, comments: [smoke('FAIL', s2, 3)] }),
    pr(32, { mergedAt: at(3), mergeCommit: { oid: s3 }, comments: [smoke('PASS', s3, 4)] }),
    pr(33, { mergedAt: at(4), mergeCommit: { oid: s4 }, comments: [smoke('PASS', s4, 3)] }), // signal before the merge: not verified
    pr(36, { mergedAt: at(7), mergeCommit: { oid: s6 }, comments: [smoke('PASS', s9, 8)] }), // other SHA: not verified
    pr(34, { mergedAt: at(5), body: 'Issue: UMB-34 fix\nGravidade: media\nCorrige #30' }),
    pr(35, { mergedAt: at(6), labels: ['rollback'], body: 'Issue: UMB-35 revert\nGravidade: media\nCorrige #32' }),
  ];
  // verified: 30, 31, 32 (3); with hotfix or rollback: 30 (by #34), 32 (by #35) -> 2/3
  assert.deepEqual(run(prs).deploys, { verified: 3, withHotfixOrRollback: 2, fraction: 2 / 3 });
  assert.deepEqual(run([pr(33)]).deploys, { verified: 0, withHotfixOrRollback: 0, fraction: 0 });
});

test('6. ready-for-review is an approximation, declared in the result and used for the review wait', () => {
  const out = run([
    // last commit 2h, first cross-review 5h (the later one at 9h is ignored): 3h
    pr(40, { createdAt: at(1), lastCommitAt: at(2), comments: [cross(5), cross(9)] }),
    // no last commit: falls back to opening at 1h; cross-review at 7h: 6h
    pr(41, { createdAt: at(1), lastCommitAt: null, comments: [record('alta', 'alta'), cross(7)] }),
  ]);
  assert.match(out.readyForReviewApprox, /último commit/i);
  assert.match(out.readyForReviewApprox, /abertura/i);
  assert.deepEqual(out.byRepoLevel[R1].media.reviewWaitHours, { median: 3, p90: 3 });
  assert.deepEqual(out.byRepoLevel[R1].alta.reviewWaitHours, { median: 6, p90: 6 });
});

test('7. review wait, merge wait and age of open PRs against now', () => {
  const now = T0 + 30 * 3600e3;
  const out = run([
    // review 5-2 = 3h, merge 8-6 = 2h
    pr(50, { lastCommitAt: at(2), mergedAt: at(8), comments: [cross(5), finalReview(6)] }),
    // review 11-10 = 1h, merge 18-12 = 6h
    pr(51, { lastCommitAt: at(10), mergedAt: at(18), comments: [cross(11), finalReview(12)] }),
    pr(52, { createdAt: at(0), mergedAt: null }), // open since 0h: 30h
    pr(53, { repo: R2, createdAt: at(18), mergedAt: null }), // open since 18h: 12h
  ], { now });
  const media = out.byRepoLevel[R1].media;
  assert.equal(media.count, 2);
  // n=2: median idx ceil(1)-1=0 -> smaller; p90 idx ceil(1.8)-1=1 -> larger
  assert.deepEqual(media.reviewWaitHours, { median: 1, p90: 3 });
  assert.deepEqual(media.mergeWaitHours, { median: 2, p90: 6 });
  const open = [...out.open].sort((a, b) => a.number - b.number);
  assert.deepEqual(open, [
    { repo: R1, number: 52, ageHours: 30 },
    { repo: R2, number: 53, ageHours: 12 },
  ]);
});

test('8. simples: candidates and promoted (nivel-inicial=simples, nivel=media|alta)', () => {
  const out = run([
    pr(60, { comments: [record('simples', 'simples')] }),
    pr(61, { comments: [record('simples', 'media')] }),
    pr(62, { comments: [record('simples', 'alta')] }),
    pr(63, { comments: [record('media', 'media')] }), // not a candidate
  ]);
  const levels = Object.values(out.byRepoLevel[R1]);
  const sum = (key) => levels.reduce((total, level) => total + level[key], 0);
  assert.equal(sum('simplesCandidates'), 3); // #60, #61, #62
  assert.equal(sum('simplesPromoted'), 2); // #61 and #62
});

test('9. calls per delivery: sum divided by the PRs that have a review-record', () => {
  const out = run([
    pr(100, { comments: [record('alta', 'alta', { codex: 1, claude: 0 })] }),
    pr(101, { comments: [record('alta', 'alta', { codex: 3, claude: 2 })] }),
    pr(102, { body: 'Issue: UMB-102 legacy\nGravidade: alta' }), // alta without record: not in the denominator
  ]);
  const alta = out.byRepoLevel[R1].alta;
  assert.equal(alta.count, 3);
  assert.equal(alta.deliveriesWithRecord, 2);
  assert.deepEqual(alta.calls, { codex: 4, claude: 2 });
  // codex (1 + 3) / 2 = 2; claude (0 + 2) / 2 = 1
  assert.deepEqual(alta.callsPerDelivery, { codex: 2, claude: 1 });
});

test('10. review wait: after a correction, the first review is measured from the PR opening, never negative', () => {
  const out = run([
    // opened 1h, first review 4h, correction pushed 6h, second review 8h: 4 - 1 = 3 (not 8 - 6, not -2)
    pr(110, { createdAt: at(1), lastCommitAt: at(6), comments: [cross(4), cross(8)] }),
  ]);
  assert.deepEqual(out.byRepoLevel[R1].media.reviewWaitHours, { median: 3, p90: 3 });
});

test('11. merge wait: from the last final-review APPROVE before the merge, ignoring CHANGES_REQUIRED', () => {
  const out = run([
    // APPROVE 6h, CHANGES_REQUIRED 7h, merged 8h, APPROVE after the merge 9h: 8 - 6 = 2
    pr(120, { mergedAt: at(8), comments: [finalReview(6), finalChanges(7), finalReview(9)] }),
  ]);
  assert.deepEqual(out.byRepoLevel[R1].media.mergeWaitHours, { median: 2, p90: 2 });
});

test('12. escape with Corrige #n goes to the origin level; the escape label alone counts as unlinked', () => {
  const linked = run([
    pr(130, { comments: [record('alta', 'alta')] }),
    pr(131, { labels: ['escape'], body: 'Issue: UMB-131 fix\nGravidade: media\nCorrige #130' }),
  ]);
  assert.equal(linked.byRepoLevel[R1].alta.escapes, 1);
  assert.equal(linked.byRepoLevel[R1].media.escapes, 0);
  assert.notEqual(linked.escapesUnlinked?.[R1], 1);

  const alone = run([pr(132), pr(133, { labels: ['escape'] })]);
  assert.equal(alone.escapesUnlinked?.[R1], 1);
  assert.equal(alone.byRepoLevel[R1].media.escapes, 0);
});

test('13. legacy level without review-record: Risco alto is alta, Risco normal is media', () => {
  const out = run([
    pr(140, { body: 'Issue: UMB-140 card\nRisco: alto' }),
    pr(141, { body: 'Issue: UMB-141 card\nRisco: normal' }),
  ]);
  assert.equal(out.byRepoLevel[R1].alta?.count, 1);
  assert.equal(out.byRepoLevel[R1].media?.count, 1);
});

// Raw PR as `gh pr list --json` returns it; `gh` and `linear` are injected fakes.
function rawPr(number, overrides = {}) {
  return {
    number, headRefName: `agent/umb-${number}`, body: `Issue: UMB-${number} fixture\nGravidade: media`,
    labels: [{ name: 'agent' }], createdAt: at(number), mergedAt: at(number + 1), state: 'MERGED',
    commits: [{ committedDate: at(number) }], comments: [], mergeCommit: { oid: sha('d') }, ...overrides,
  };
}

test('14. collection has no cap of 30: merged PRs are paged, open ones come apart and closed-unmerged are dropped', async () => {
  assert.equal(typeof collect, 'function', 'metrics.mjs: falta collect');
  const merged = Array.from({ length: 31 }, (_, i) => rawPr(i + 1));
  const open = [
    rawPr(900, { createdAt: at(-24), mergedAt: null, state: 'OPEN' }), // opened before the window
    rawPr(901, { createdAt: at(5), mergedAt: null, state: 'CLOSED' }), // closed without merge
  ];
  const gh = {
    mergedPrs: async ({ page }) => merged.slice((page - 1) * 30, page * 30), // pages of 30, 1-based, [] past the end
    openPrs: async () => open,
  };
  const { prs } = await collect({ gh, linear: { issueCreatedAt: async () => at(0) }, since: '2026-02-01', repos: [R1] });
  assert.equal(prs.length, 32); // 31 merged + 1 open
  assert.equal(prs.filter((p) => p.mergedAt).length, 31);
  assert.ok(!prs.some((p) => p.number === 901));
  const out = aggregate({ prs, metas: [], issues: [], now: T0 + 100 * 3600e3 });
  assert.equal(out.byRepoLevel[R1].media.count, 31);
  assert.deepEqual(out.open, [{ repo: R1, number: 900, ageHours: 124 }]); // -24h to 100h
});

test('15. a Linear failure on one issue does not stop the others', async () => {
  assert.equal(typeof collect, 'function', 'metrics.mjs: falta collect');
  const gh = { mergedPrs: async ({ page }) => (page === 1 ? [rawPr(1), rawPr(2)] : []), openPrs: async () => [] };
  const linear = {
    issueCreatedAt: async (id) => {
      if (id === 'UMB-1') throw new Error('linear unavailable');
      return at(0);
    },
  };
  const { issues } = await collect({ gh, linear, since: '2026-02-01', repos: [R1] });
  assert.deepEqual(issues, [{ id: 'UMB-2', createdAt: at(0) }]);
});

test('16. merge wait counts only the final-review APPROVE for the final PR SHA (headRefOid)', () => {
  const out = run([
    // APPROVE for the old SHA at 6h is invalidated by a new commit; APPROVE for the final SHA at 7h; merged 8h: 1h
    pr(150, { headRefOid: sha('e'), mergedAt: at(8), comments: [finalReview(6, sha('c')), finalReview(7, sha('e'))] }),
    // only an APPROVE for the old SHA: no valid approval, no merge wait
    pr(151, { headRefOid: sha('e'), mergedAt: at(8), comments: [finalReview(6, sha('c'))], labels: [] }),
  ]);
  // merge waits are [1] only: the second PR contributes nothing
  assert.deepEqual(out.byRepoLevel[R1].media.mergeWaitHours, { median: 1, p90: 1 });
});

test('17. verified smoke needs an allowed author and an unedited comment', () => {
  const s = (n) => sha(String(n));
  const prs = [
    pr(160, { mergedAt: at(1), mergeCommit: { oid: s(1) }, comments: [smoke('PASS', s(1), 2, { lastEditedAt: at(2) })] }), // edited equal to createdAt: valid
    pr(161, { mergedAt: at(1), mergeCommit: { oid: s(2) }, comments: [smoke('PASS', s(2), 2, { lastEditedAt: at(5) })] }), // edited later: not valid
    pr(162, { mergedAt: at(1), mergeCommit: { oid: s(3) }, comments: [smoke('PASS', s(3), 2, { author: { login: 'intruder' } })] }), // author not allowed
  ];
  const out = run(prs, { allowedAuthors: [OWNER] });
  assert.equal(out.deploys.verified, 1);
});

test('metrics-precision: F. render shows calls per delivery to one decimal place', () => {
  assert.equal(typeof render, 'function', 'metrics.mjs: falta render');
  const out = run([
    pr(170, { comments: [record('alta', 'alta', { codex: 1, claude: 0 })] }),
    pr(171, { comments: [record('alta', 'alta', { codex: 2, claude: 2 })] }),
    pr(173, { comments: [record('alta', 'alta', { codex: 1, claude: 0 })] }),
    pr(172, { labels: ['escape'], comments: [record('media', 'media', { codex: 2 })] }),
  ]);
  const rows = render(out);
  assert.ok(rows.some((r) => r.includes(R1) && r.includes('escapes-sem-vinculo=1')), rows.join('\n'));
  const callsPerDelivery = (level) => rows.find((r) => r.startsWith(`metrics: ${R1} ${level} `))
    ?.match(/chamadas\/entrega=(\S+) \(n=(\d+)\)/)?.slice(1);
  assert.deepEqual([callsPerDelivery('alta'), callsPerDelivery('media')], [
    ['codex:1.3,claude:0.7', '3'],
    ['codex:2.0,claude:0.0', '1'],
  ]);
});

test('19. the ready-for-review message declares both cases that fall back to the PR opening', () => {
  const out = run([pr(180)]);
  assert.match(out.readyForReviewApprox, /sem[^.]*último commit/i);
  assert.match(out.readyForReviewApprox, /depois da primeira revis/i);
});

test('20. an open-PR query failure keeps the merged PRs and warns about the open query', async () => {
  assert.equal(typeof collect, 'function', 'metrics.mjs: falta collect');
  const gh = {
    mergedPrs: async ({ page }) => (page === 1 ? [rawPr(1), rawPr(2)] : []),
    openPrs: async () => { throw new Error('open query failed'); },
  };
  const { prs, warnings } = await collect({ gh, linear: { issueCreatedAt: async () => at(0) }, since: '2026-02-01', repos: [R1] });
  assert.equal(prs.length, 2);
  assert.ok(warnings.some((w) => w.includes(R1) && /abertos/i.test(w)), warnings.join('\n'));
});

test('metrics-precision: A1. collection follows comment cursors to the end and counts second-page signals', async () => {
  const calls = [];
  const gh = {
    mergedPrs: async ({ page }) => page === 1 ? [rawPr(1, {
      body: 'Gravidade: media',
      comments: Array.from({ length: 100 }, () => ({ body: 'Fixture comment', createdAt: at(0) })),
      commentsPageInfo: { hasNextPage: true, endCursor: 'after-first' },
    })] : [],
    openPrs: async () => [],
    // Continuation mirrors the initial PR comment connection, addressed by its GraphQL cursor.
    commentsPage: async ({ repo, number, after }) => {
      calls.push({ repo, number, after });
      if (after === 'after-first') {
        return {
          comments: [record('media', 'alta', { codex: 2 }), smoke('PASS', sha('d'), 3)],
          commentsPageInfo: { hasNextPage: true, endCursor: 'after-second' },
        };
      }
      return { comments: [{ body: 'Final fixture comment', createdAt: at(4) }], commentsPageInfo: { hasNextPage: false } };
    },
  };
  const { prs, warnings } = await collect({ gh, since: '2026-02-01', repos: [R1] });
  const out = run(prs);
  assert.deepEqual({
    calls, truncated: prs[0]?.truncated, warnings,
    recordedCalls: out.byRepoLevel[R1]?.alta?.calls.codex, verified: out.deploys.verified,
  }, {
    calls: [
      { repo: R1, number: 1, after: 'after-first' },
      { repo: R1, number: 1, after: 'after-second' },
    ],
    truncated: false, warnings: [], recordedCalls: 2, verified: 1,
  });
});

test('metrics-precision: A2. failed comment continuation leaves the PR truncated and warns', async () => {
  const calls = [];
  const gh = {
    mergedPrs: async ({ page }) => (page === 1 ? [
      rawPr(7, { commentsPageInfo: { hasNextPage: true, endCursor: 'after-first' } }), rawPr(8),
    ] : []),
    openPrs: async () => [],
    commentsPage: async ({ repo, number, after }) => {
      calls.push({ repo, number, after });
      throw new Error('Fixture comment request failed');
    },
  };
  const { prs, warnings } = await collect({ gh, linear: { issueCreatedAt: async () => at(0) }, since: '2026-02-01', repos: [R1] });
  assert.deepEqual(prs.map(({ number, truncated }) => [number, truncated]), [[7, true], [8, false]]);
  assert.ok(warnings.some((w) => w.includes(`${R1}#7 `) && w.includes('100')), warnings.join('\n'));
  assert.deepEqual(calls, [{ repo: R1, number: 7, after: 'after-first' }]);
});

test('metrics-precision: A3. collection subdivides capped search windows and returns every PR once', async () => {
  const many = Array.from({ length: 1002 }, (_, i) => rawPr(i + 1, {
    body: '', mergedAt: at((i % 20 + 1) * 24 + 12),
  }));
  const ranges = [];
  const gh = {
    // The optional upper date bound complements the existing lower bound.
    mergedPrs: async ({ since, until, page }) => {
      if (page === 1) ranges.push({ since, until });
      return many.filter(({ mergedAt }) => {
        const day = mergedAt.slice(0, 10);
        return day >= since && (!until || day <= until);
      }).slice(0, 1000).slice((page - 1) * 30, page * 30);
    },
    openPrs: async () => [],
  };
  const { prs, truncatedRepos } = await collect({ gh, since: '2026-02-01', repos: [R1] });
  assert.deepEqual({ count: prs.length, unique: new Set(prs.map(({ number }) => number)).size, truncated: truncatedRepos.has(R1) },
    { count: 1002, unique: 1002, truncated: false });
  assert.deepEqual(prs.map(({ number }) => number).sort((a, b) => a - b), many.map(({ number }) => number));
  assert.ok(ranges.length > 1, 'the capped window must be subdivided');
});

test('metrics-precision: B. completed Codex runs on the same branch contribute 450 tokens to one delivery', () => {
  const { byProvider } = run([pr(400, { headRefName: codexPublisher.branch })], {
    metas: [
      { ...codexPublisher, id: 'test-run', role: 'test', usage: { input_tokens: 100, output_tokens: 50 } },
      { ...codexPublisher, usage: { input_tokens: 200, output_tokens: 100 } },
    ],
  });
  assert.deepEqual(byProvider.codex, { deliveries: 1, tokensPerDelivery: 450 });
});

const OTHER_REPO = 'other-owner/app';
const OTHER_ACCOUNT = 'other-account';
const REPO_ACCOUNT = 'repo-account';
const ARGOS = 'fixture-argos';
const from = (comment, login) => ({ ...comment, author: { login } });
const metricPr = (number, comments) => rawPr(number, {
  body: 'Gravidade: media', createdAt: at(0), mergedAt: at(10),
  commits: [{ committedDate: at(0) }], headRefOid: sha('c'), comments,
});

// Exercise the CLI's public main entry point with both subprocesses and local config isolated.
async function runMetricsCli(t, prsByRepo, {
  argosAuthor = ARGOS, since = '2026-02-01', unmappedOwner, openPage,
} = {}) {
  const owners = ['example-owner', 'other-owner'];
  const accounts = { 'example-owner': REPO_ACCOUNT, 'other-owner': OTHER_ACCOUNT };
  if (unmappedOwner) owners.push(unmappedOwner);
  const config = { owners, accounts, ...(argosAuthor === null ? {} : { argosAuthor }) };
  const configPath = join(homedir(), '.claude', 'context', 'config.json');
  const readFileSync = fs.readFileSync;
  const queries = [];
  t.mock.method(fs, 'readFileSync', (path, ...args) =>
    path === configPath ? JSON.stringify(config) : readFileSync(path, ...args));
  t.mock.method(childProcess, 'execFileSync', (bin, args) => {
    assert.equal(bin, 'gh', 'the fixture has no external subprocesses');
    if (args[0] === 'auth' && args[1] === 'token') return 'fixture-token';
    if (args[0] === 'repo' && args[1] === 'list') {
      return JSON.stringify(Object.keys(prsByRepo).filter((repo) => repo.startsWith(`${args[2]}/`))
        .map((nameWithOwner) => ({ nameWithOwner })));
    }
    assert.deepEqual(args.slice(0, 2), ['api', 'graphql']);
    const query = args.find((arg) => arg.startsWith('query='))?.slice(6);
    const search = args.find((arg) => arg.startsWith('q='))?.slice(2);
    const repo = /(?:^|\s)repo:(\S+)/.exec(search)?.[1];
    assert.ok(Object.hasOwn(prsByRepo, repo), 'expected a fixture repository');
    queries.push({ repo, query, search });
    const after = args.find((arg) => arg.startsWith('after='))?.slice(6);
    const page = search.includes('is:open')
      ? openPage?.({ repo, after })
      : { prs: after ? [] : prsByRepo[repo] };
    const { prs = [], next } = page ?? {};
    const nodes = prs.map((p) => ({
      ...p, labels: { nodes: p.labels },
      first: { nodes: [{ commit: p.commits[0] }] },
      last: { nodes: [{ commit: p.commits.at(-1) }] },
      comments: { nodes: p.comments, pageInfo: { hasNextPage: false } },
    }));
    const pageInfo = { hasNextPage: Boolean(next), endCursor: next ?? null };
    return JSON.stringify({ data: { search: { nodes, pageInfo } } });
  });
  syncBuiltinESMExports();
  try {
    const { lines } = await main(['--since', since], {
      runsDir: () => join(import.meta.filename, 'missing-runs'),
    });
    return { lines, queries };
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
}

test('metrics-precision: C1. the merged PR GraphQL query requests includesCreatedEdit on comments', async (t) => {
  const { queries } = await runMetricsCli(t, { [R1]: [metricPr(401, [])] });
  const { query } = queries.find(({ search }) => search.includes('is:merged')) ?? {};
  assert.match(query ?? '', /comments\s*\([^)]*\)\s*\{[\s\S]*?\bnodes\s*\{(?:[^{}]|\{[^{}]*\})*\bincludesCreatedEdit\b/);
});

test('metrics-precision: C2. a creation-time edit flag disqualifies smoke even when the edit timestamp matches', async (t) => {
  const { lines } = await runMetricsCli(t, {
    [R1]: [
      metricPr(402, [from(smoke('PASS', sha('d'), 11, { lastEditedAt: at(11), includesCreatedEdit: true }), REPO_ACCOUNT)]),
      metricPr(403, [from(smoke('PASS', sha('d'), 11, { includesCreatedEdit: false }), REPO_ACCOUNT)]),
    ],
  });
  assert.match(lines.find((line) => line.startsWith('metrics: deploys ')) ?? '', /\bverificados=1\b/);
});

test('metrics-precision: C3. smoke counts only the repository account and Argos', async (t) => {
  const signal = (login) => from(smoke('PASS', sha('d'), 11), login);
  const { lines } = await runMetricsCli(t, {
    [R1]: [metricPr(404, [signal(REPO_ACCOUNT)]), metricPr(405, [signal(OTHER_ACCOUNT)]), metricPr(406, [signal(ARGOS)])],
    [OTHER_REPO]: [metricPr(407, [signal(OTHER_ACCOUNT)]), metricPr(408, [signal(REPO_ACCOUNT)])],
  });
  assert.match(lines.find((line) => line.startsWith('metrics: deploys ')) ?? '', /\bverificados=3\b/);
});

test('metrics-precision: D. untrusted review-records do not affect level, calls, or so-final', async (t) => {
  const { lines } = await runMetricsCli(t, {
    [R1]: [
      metricPr(409, [
        from(record('simples', 'media', { so: 1, codex: 1 }), REPO_ACCOUNT),
        from({ ...record('media', 'alta', { so: 8, codex: 9, claude: 9 }), createdAt: at(1) }, OTHER_ACCOUNT),
      ]),
      metricPr(410, [from(record('simples', 'media', { so: 2, codex: 3, claude: 2 }), ARGOS)]),
    ],
  });
  const rows = lines.filter((line) => line.startsWith(`metrics: ${R1} `));
  assert.equal(rows.length, 1, rows.join('\n'));
  assert.match(rows[0], / media n=2\b.*so-final=3 chamadas\/entrega=codex:2(?:\.0)?,claude:1(?:\.0)? \(n=2\)/);
});

test('metrics-precision: D. untrusted cross-review cannot start the review wait', async (t) => {
  const { lines } = await runMetricsCli(t, {
    [R1]: [
      metricPr(411, [from(cross(1), OTHER_ACCOUNT), from(cross(4), REPO_ACCOUNT)]),
      metricPr(412, [from(cross(1), OTHER_ACCOUNT), from(cross(6), ARGOS)]),
    ],
  });
  assert.match(lines.find((line) => line.startsWith(`metrics: ${R1} media `)) ?? '', / revisao=4\.0\/6\.0 /);
});

test('metrics-precision: D. untrusted final-review cannot shorten the merge wait', async (t) => {
  const { lines } = await runMetricsCli(t, {
    [R1]: [
      metricPr(413, [from(finalReview(4), REPO_ACCOUNT), from(finalReview(9), OTHER_ACCOUNT)]),
      metricPr(414, [from(finalReview(6), ARGOS), from(finalReview(9), OTHER_ACCOUNT)]),
    ],
  });
  assert.match(lines.find((line) => line.startsWith(`metrics: ${R1} media `)) ?? '', / merge=4\.0\/6\.0 /);
});

test('metrics-precision: R1. only an explicit argosAuthor enables Argos signals', async (t) => {
  const signals = [
    smoke('PASS', sha('d'), 11),
    record('media', 'alta', { so: 1 }),
    cross(4),
    finalReview(8),
    shadowReview('APPROVE', sha('c'), 0, 9),
  ];
  const fixtures = {
    [R1]: [
      metricPr(415, signals.map((signal) => from(signal, 'argos-bot'))),
      metricPr(416, signals.map((signal) => from(signal, REPO_ACCOUNT))),
    ],
  };
  const measure = async (argosAuthor) => {
    const { lines } = await runMetricsCli(t, fixtures, { argosAuthor });
    const warning = lines.find((line) => /aviso/i.test(line) && line.includes('argosAuthor')) ?? '';
    const rows = lines.filter((line) => line.startsWith(`metrics: ${R1} `));
    return {
      warnedSignalsIgnored: /sinais|signals/i.test(warning) && /(?:não|\bnot\b)[^.!?]*(?:cont|consider|comput)|ignor/i.test(warning),
      verified: lines.find((line) => line.startsWith('metrics: deploys '))?.match(/\bverificados=(\d+)\b/)?.[1],
      media: rows.find((line) => line.includes(' media '))?.match(/revisao=\S+ merge=\S+ so-final=\d+/)?.[0],
      alta: rows.find((line) => line.includes(' alta '))?.match(/revisao=\S+ merge=\S+ so-final=\d+/)?.[0],
      shadow: lines.filter((line) => line.startsWith(`metrics: sombra ${R1} `))
        .map((line) => line.match(/\b(?:media|alta) cobertura=[1-9]\d*\b/)?.[0]).filter(Boolean),
    };
  };
  assert.deepEqual(await measure('argos-bot'), {
    warnedSignalsIgnored: false, verified: '2', media: undefined,
    alta: 'revisao=4.0/4.0 merge=2.0/2.0 so-final=2',
    shadow: ['alta cobertura=2'],
  }, 'the configured author and the repository account both count');
  assert.deepEqual(await measure(null), {
    warnedSignalsIgnored: true, verified: '1', media: 'revisao=- merge=- so-final=0',
    alta: 'revisao=4.0/4.0 merge=2.0/2.0 so-final=1',
    shadow: ['alta cobertura=1'],
  }, 'only the repository account counts when argosAuthor is absent');
});

const plannerNow = T0 + 30 * 24 * 3600e3;
const plannerRows = (out) => render(out).filter((line) => line.startsWith('gatilho: planner'));

for (const [result, oid, name] of [
  ['pass', sha('d'), 'a lowercase result'],
  ['PASS', sha('D'), 'an uppercase SHA'],
]) {
  test(`metrics-precision: R2. smoke ignores ${name}`, () => {
    const { deploys } = run([
      pr(417, { mergeCommit: { oid: sha('d') }, comments: [smoke(result, oid, 11)] }),
      pr(418, { mergeCommit: { oid: sha('d') }, comments: [smoke('PASS', sha('d'), 11)] }),
    ]);
    assert.equal(deploys.verified, 1, 'only PASS with a lowercase SHA matches the queue signal');
  });
}

async function collectBusyRepo(t, subwindowError) {
  t.mock.method(Date, 'now', () => plannerNow);
  const merged = Array.from({ length: 1000 }, (_, i) => ({
    ...metricPr(i + 1, i === 0 ? [record('simples', 'media')] : []),
    mergedAt: at(20 * 24),
  }));
  const gh = {
    mergedPrs: async ({ since, until, page }) => {
      const busyDay = '2026-02-21';
      if (since > busyDay || (until && until < busyDay)) return [];
      if (until && subwindowError) throw subwindowError;
      return merged.slice((page - 1) * 30, page * 30);
    },
    openPrs: async () => [],
  };
  return collect({ gh, since: '2026-02-01', repos: [R1] });
}

test('metrics-precision: R3/R5. the same-day merge limit makes a fired planner trigger partial', async (t) => {
  const collected = await collectBusyRepo(t);
  assert.deepEqual([...collected.truncatedRepos], [R1]);
  assert.ok(collected.warnings.some((line) => line.includes(R1) && /\b1\.?000\b/.test(line)), collected.warnings.join('\n'));
  const out = aggregate({ ...collected, now: plannerNow, allowedAuthors: [OWNER] });
  assert.deepEqual({
    incomplete: out.plannerTrigger.incomplete,
    rows: plannerRows(out).map((line) => line.includes('(parcial)')),
  }, { incomplete: true, rows: [true] });
});

test('metrics-precision: R4. a failed merged subwindow warns with the collection error', async (t) => {
  const error = new Error('fixture GitHub search unavailable');
  const collected = await collectBusyRepo(t, error);
  assert.deepEqual([...collected.truncatedRepos], [R1]);
  const warnings = collected.warnings.filter((line) => line.includes(R1));
  assert.deepEqual({
    hasCause: warnings.some((line) => /falh|erro|failed/i.test(line) && line.includes(error.message)),
    claimsLimit: warnings.some((line) => /limite|limit/i.test(line) && /\b1\.?000\b/.test(line)),
  }, { hasCause: true, claimsLimit: false }, warnings.join('\n'));
});

test('queue-robust: 5 caps the collection diagnostic after redacting the token', async (t) => {
  const token = 'fixture-collection-credential';
  const previousToken = process.env.GH_TOKEN;
  process.env.GH_TOKEN = token;
  t.after(() => {
    if (previousToken === undefined) delete process.env.GH_TOKEN;
    else process.env.GH_TOKEN = previousToken;
  });
  const prefix = 'x'.repeat(191);
  const error = new Error(`${prefix} ${token} ${'y'.repeat(200)}`);
  const { warnings } = await collectBusyRepo(t, error);
  const diagnostic = warnings.find((line) => line.includes('coleta de mergeados falhou'))?.match(/ \((.*)\)$/s)?.[1];
  assert.equal(diagnostic?.length, 200);
  assert.equal(diagnostic, `${prefix} [oculto]`);
});

test('queue-robust: 5 removes control characters from the collection diagnostic', async (t) => {
  const error = new Error('search\u0000\u001b\t\u001f\u007f\u0080\u009f\u2028\u2029 failed Authorization: Bearer fixture-header-value');
  const { warnings } = await collectBusyRepo(t, error);
  const warning = warnings.find((line) => line.includes('coleta de mergeados falhou'));
  assert.ok(warning);
  assert.doesNotMatch(warning, /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/);
  assert.ok(warning.endsWith('(search failed)'));
});

for (const { candidates, promoted, fraction, fired } of [
  { candidates: 10, promoted: 1, fraction: 0.10, fired: false },
  { candidates: 10, promoted: 2, fraction: 0.20, fired: true },
  { candidates: 0, promoted: 0, fraction: 0, fired: false },
]) {
  test(`metrics-precision: R5. a complete window with ${promoted} of ${candidates} promoted yields fired=${fired}`, () => {
    const prs = Array.from({ length: candidates }, (_, i) => pr(420 + i, {
      mergedAt: at(20 * 24),
      comments: [record('simples', i < promoted ? (i === 0 ? 'media' : 'alta') : 'simples')],
    }));
    const out = run([...prs, pr(430, { mergedAt: at(20 * 24), comments: [record('media', 'alta')] })],
      { now: plannerNow });
    assert.deepEqual({
      trigger: out.plannerTrigger,
      rows: plannerRows(out).map((line) => ({ showsRate: /\b20(?:[.,]0+)?\s*%/.test(line), partial: line.includes('(parcial)') })),
    }, {
      trigger: { windowDays: 14, candidates, promoted, fraction, fired, incomplete: false },
      rows: fired ? [{ showsRate: true, partial: false }] : [],
    });
  });
}

test('metrics-precision: R5. a complete planner window excludes older merges still present in 30-day metrics', () => {
  const out = run([
    pr(431, { mergedAt: at(17 * 24), comments: [record('simples', 'simples')] }),
    pr(432, { mergedAt: at(15 * 24), comments: [record('simples', 'alta')] }),
    pr(433, { mergedAt: null, comments: [record('simples', 'alta')] }),
  ], { now: plannerNow });
  assert.equal(out.byRepoLevel[R1].alta.count, 1, 'the older merge remains in the 30-day metrics');
  assert.deepEqual(out.plannerTrigger, { windowDays: 14, candidates: 1, promoted: 0, fraction: 0, fired: false, incomplete: false });
  assert.deepEqual(plannerRows(out), []);
});

test('metrics-precision: R6. a seven-day collection reports the effective planner window', async (t) => {
  t.mock.method(Date, 'now', () => plannerNow);
  const since = '2026-02-24';
  const { lines } = await runMetricsCli(t, { [R1]: [] }, { since });
  const { plannerTrigger } = aggregate({ since, now: plannerNow });
  assert.deepEqual({
    windowDays: plannerTrigger.windowDays,
    warned: lines.some((line) => /aviso/i.test(line) && /plannerTrigger/.test(line) && /\b7\b/.test(line)),
  }, { windowDays: 7, warned: true });
});

test('metrics-precision: R7. an owner with no mapped account produces a warning', async (t) => {
  const owner = 'unmapped-owner';
  const { lines } = await runMetricsCli(t, {
    [`${owner}/app`]: [metricPr(440, [from(smoke('PASS', sha('d'), 11), owner)])],
  }, { unmappedOwner: owner });
  assert.deepEqual({
    warned: lines.some((line) => /aviso/i.test(line) && line.includes(owner)),
    verified: lines.find((line) => line.startsWith('metrics: deploys '))?.match(/\bverificados=(\d+)\b/)?.[1],
  }, { warned: true, verified: '0' });
});

const openFixture = (number) => rawPr(number, { body: '', mergedAt: null, state: 'OPEN' });

test('metrics-precision: R8. open PR collection stops at a repeated cursor and warns', async (t) => {
  const pages = [
    { prs: [openFixture(1)], next: 'repeated-cursor' },
    { prs: [openFixture(1)], next: 'repeated-cursor' },
    { prs: [openFixture(2)] },
  ];
  const { lines, queries } = await runMetricsCli(t, { [R1]: [] }, { openPage: () => pages.shift() });
  assert.deepEqual({
    requests: queries.filter(({ search }) => search.includes('is:open')).length,
    warned: lines.some((line) => /aviso/i.test(line) && line.includes(R1) && /cursor/i.test(line)),
  }, { requests: 2, warned: true });
});

test('metrics-precision: R8. open PR collection warns at the 1000-result limit', async (t) => {
  const fixtures = Array.from({ length: 1000 }, (_, i) => openFixture(i + 1));
  const { lines } = await runMetricsCli(t, { [R1]: [] }, {
    openPage: ({ after }) => {
      const start = Number(after ?? 0);
      const end = Math.min(start + 30, fixtures.length);
      return { prs: fixtures.slice(start, end), next: end < fixtures.length ? String(end) : undefined };
    },
  });
  assert.deepEqual({
    open: lines.find((line) => line.startsWith('metrics: abertos='))?.match(/abertos=(\d+)/)?.[1],
    warned: lines.some((line) => /aviso/i.test(line) && line.includes(R1) && /abert|open/i.test(line) && /\b1\.?000\b/.test(line)),
  }, { open: '1000', warned: true });
});

function shadowReview(result, oid, findings, h, extra = {}) {
  return {
    body: `shadow-review: ${result} tech-lead ${oid} achados=${findings}`,
    createdAt: at(h), author: { login: OWNER }, lastEditedAt: null, ...extra,
  };
}

function shadowMetrics(prs, options) {
  const out = run(prs, options);
  assert.notEqual(out.shadow, undefined, 'aggregate must return shadow');
  return out;
}

test('shadow 1. observes a merged PR with zero findings on its merged HEAD', () => {
  const review = shadowReview('APPROVE', sha('c'), 0, 8);
  const { shadow } = shadowMetrics([
    pr(190, { comments: [review] }),
    pr(191, { mergedAt: null, comments: [review] }),
    pr(192, { repo: R2, mergedAt: at(20), comments: [review] }),
    pr(193, { mergedAt: at(30), comments: [{ ...record('simples', 'simples'), author: { login: OWNER } }, review] }),
  ]);
  assert.deepEqual(shadow[R1]?.media, {
    covered: 1, findings: 0, firstAt: at(10), lastAt: at(10), clean: false,
  });
  assert.equal(shadow[R2]?.media?.lastAt, at(20));
  assert.equal(shadow[R1]?.simples?.lastAt, at(30));
});

test('shadow 2. excludes a merged PR without a shadow review', () => {
  const { shadow } = shadowMetrics([
    pr(200, { comments: [shadowReview('APPROVE', sha('c'), 0, 8)] }),
    pr(201, { mergedAt: at(20) }),
  ]);
  assert.equal(shadow[R1]?.media?.covered, 1);
  assert.equal(shadow[R1].media.lastAt, at(10));
});

test('shadow 3. a finding outside HEAD resets the sample at the PR merge', () => {
  const { shadow } = shadowMetrics([
    pr(210, { mergedAt: at(19), comments: [shadowReview('APPROVE', sha('c'), 0, 8)] }),
    pr(211, { mergedAt: at(20), comments: [shadowReview('CHANGES_REQUIRED', sha('a'), 2, 18)] }),
    pr(212, { mergedAt: at(30), comments: [shadowReview('APPROVE', sha('0'), 0, 28)] }),
  ]);
  assert.deepEqual(shadow[R1]?.media, {
    covered: 0, findings: 2, firstAt: null, lastAt: null, clean: false,
  });
});

test('shadow 4. restarts after a finding and needs ten PRs spanning five days', () => {
  const observed = (number, h) => pr(number, {
    mergedAt: at(h), comments: [shadowReview('APPROVE', sha('c'), 0, h - 1)],
  });
  const before = Array.from({ length: 10 }, (_, i) => observed(220 + i, 12 + i * 24));
  const finding = pr(230, {
    mergedAt: at(240), comments: [shadowReview('CHANGES_REQUIRED', sha('c'), 2, 239)],
  });
  const after = Array.from({ length: 8 }, (_, i) => observed(231 + i, 264 + i * 12));
  const endOfWindow = observed(240, 384);
  const cell = (prs) => shadowMetrics(prs, { now: Date.parse(at(400)) }).shadow[R1]?.media;

  const nineOverFiveDays = cell([...after, endOfWindow, finding, ...before]);
  assert.equal(nineOverFiveDays?.covered, 9);
  assert.equal(nineOverFiveDays.clean, false);
  const tenUnderFiveDays = cell([...before, finding, ...after, observed(239, 372), observed(240, 383)]);
  assert.equal(tenUnderFiveDays?.covered, 10);
  assert.equal(tenUnderFiveDays.clean, false);
  const tenOverFiveDays = cell([...before, finding, ...after, observed(239, 372), endOfWindow]);
  assert.equal(tenOverFiveDays?.covered, 10);
  assert.equal(tenOverFiveDays.firstAt, at(264));
  assert.equal(tenOverFiveDays.lastAt, at(384));
  assert.equal(tenOverFiveDays.clean, true);
});

test('shadow 5. keeps shadow reviews separate from so-final', () => {
  const reviewRecord = record('media', 'media', { so: 2 });
  const baseline = run([pr(250, { comments: [reviewRecord] }), pr(251, { mergedAt: at(20) })]);
  const withShadow = shadowMetrics([
    pr(250, { comments: [reviewRecord, shadowReview('CHANGES_REQUIRED', sha('c'), 3, 8)] }),
    pr(251, { mergedAt: at(20), comments: [shadowReview('APPROVE', sha('c'), 0, 18)] }),
  ]);
  assert.equal(withShadow.shadow[R1]?.media?.covered, 1);
  assert.equal(withShadow.byRepoLevel[R1].media.soFinal, baseline.byRepoLevel[R1].media.soFinal);
  assert.equal(withShadow.byRepoLevel[R1].media.soFinal, 2);
});

test('shadow 6. an edited finding from an allowed author resets the sample at the PR merge', () => {
  const { shadow } = shadowMetrics([
    pr(260, { mergedAt: at(19.5), comments: [shadowReview('APPROVE', sha('c'), 0, 8, { lastEditedAt: at(8) })] }),
    pr(261, { mergedAt: at(20), comments: [shadowReview('CHANGES_REQUIRED', sha('c'), 1, 18, { lastEditedAt: at(19) })] }),
    pr(262, { mergedAt: at(30), comments: [shadowReview('CHANGES_REQUIRED', sha('c'), 1, 28, { author: { login: 'intruder' } })] }),
    pr(263, { mergedAt: at(25), comments: [shadowReview('APPROVE', sha('c'), 0, 24)] }),
  ], { allowedAuthors: [OWNER] });
  assert.deepEqual(shadow[R1]?.media, {
    covered: 1, findings: 1, firstAt: at(25), lastAt: at(25), clean: false,
  });
});

test('shadow 7. a clean HEAD rerun preserves the earlier finding and resets the sample at the PR merge', () => {
  const { shadow } = shadowMetrics([
    pr(270, { mergedAt: at(19), comments: [shadowReview('APPROVE', sha('c'), 0, 8)] }),
    pr(271, {
      mergedAt: at(20),
      comments: [
        shadowReview('CHANGES_REQUIRED', sha('a'), 2, 17),
        shadowReview('APPROVE', sha('c'), 0, 18),
      ],
    }),
    pr(272, { mergedAt: at(21), comments: [shadowReview('APPROVE', sha('c'), 0, 20)] }),
  ]);
  assert.deepEqual(shadow[R1]?.media, {
    covered: 1, findings: 2, firstAt: at(21), lastAt: at(21), clean: false,
  });
});

for (const findings of ['dois', '2 (resumo)']) {
  test(`shadow 8. malformed achados=${findings} resets the sample at the PR merge`, () => {
    const { shadow } = shadowMetrics([
      pr(280, { mergedAt: at(19), comments: [shadowReview('APPROVE', sha('c'), 0, 8)] }),
      pr(281, { mergedAt: at(20), comments: [shadowReview('CHANGES_REQUIRED', sha('c'), findings, 18)] }),
    ]);
    const sample = shadow[R1].media;
    assert.deepEqual({ covered: sample.covered, hasFinding: sample.findings > 0, firstAt: sample.firstAt, lastAt: sample.lastAt }, {
      covered: 0, hasFinding: true, firstAt: null, lastAt: null,
    });
  });
}

test('shadow 9. clean coverage requires a valid unedited zero on HEAD from an allowed author by the PR merge', () => {
  const { shadow } = shadowMetrics([
    pr(290, { comments: [shadowReview('APPROVE', sha('c'), 0, 10)] }),
    pr(291, { mergedAt: at(20), comments: [shadowReview('APPROVE', sha('c'), '0 (resumo)', 19)] }),
    pr(292, { mergedAt: at(30), comments: [shadowReview('APPROVE', sha('c'), 0, 30)] }),
    pr(293, { mergedAt: at(40), comments: [shadowReview('APPROVE', sha('a'), 0, 39)] }),
    pr(294, { mergedAt: at(50), comments: [shadowReview('APPROVE', sha('c'), 0, 48, { lastEditedAt: at(49) })] }),
    pr(295, { mergedAt: at(60), comments: [shadowReview('APPROVE', sha('c'), 0, 59, { author: { login: 'intruder' } })] }),
    pr(296, { mergedAt: at(70), comments: [shadowReview('APPROVE', sha('c'), 0, 70)] }),
    pr(297, { mergedAt: at(80), comments: [shadowReview('APPROVE', sha('c'), 0, 81)] }),
  ]);
  const sample = shadow[R1].media;
  assert.equal(sample.lastAt, at(70), 'a zero reported after merge cannot extend the sample');
  assert.equal(sample.covered, 2);
  assert.equal(sample.firstAt, at(30));
  assert.ok(sample.findings > 0, 'a malformed zero must count as a finding');
});

test('shadow 10. an untrusted review-record cannot override the level from an allowed author', () => {
  const { shadow } = shadowMetrics([
    pr(300, {
      comments: [
        { ...record('media', 'simples'), author: { login: OWNER } },
        { ...record('media', 'alta'), createdAt: at(1), author: { login: 'intruder' } },
        shadowReview('APPROVE', sha('c'), 0, 8),
      ],
    }),
  ]);
  assert.equal(shadow[R1]?.simples?.covered ?? 0, 1);
  assert.equal(shadow[R1]?.alta?.covered ?? 0, 0);
});

test('shadow 11. without a trusted review-record the sample uses the normalized PR body level', () => {
  const { shadow } = shadowMetrics([
    pr(310, {
      body: 'Issue: UMB-310 fixture\nRisco: alto',
      comments: [
        { ...record('alta', 'simples'), author: { login: 'intruder' } },
        shadowReview('APPROVE', sha('c'), 0, 8),
      ],
    }),
  ]);
  assert.equal(shadow[R1]?.alta?.covered ?? 0, 1);
  assert.equal(shadow[R1]?.simples?.covered ?? 0, 0);
});

function cleanShadowPrs(firstNumber, level, count = 10) {
  return Array.from({ length: count }, (_, i) => {
    const number = firstNumber + i;
    const mergeHour = 20 + i * 14;
    return rawPr(number, {
      body: `Issue: UMB-${number} fixture\nGravidade: ${level}`,
      headRefOid: sha('c'),
      createdAt: at(0),
      mergedAt: at(mergeHour),
      commits: [{ committedDate: at(0) }],
      comments: [shadowReview('APPROVE', sha('c'), 0, mergeHour - 1)],
    });
  });
}

async function collectShadow(prsByRepo) {
  const gh = {
    mergedPrs: async ({ repo, page }) => prsByRepo[repo].slice((page - 1) * 30, page * 30),
    openPrs: async () => [],
  };
  const collected = await collect({
    gh, linear: { issueCreatedAt: async () => at(0) }, since: '2026-02-01', repos: Object.keys(prsByRepo),
  });
  const { shadow } = aggregate({ ...collected, allowedAuthors: [OWNER] });
  return { shadow, warnings: collected.warnings };
}

test('UMB-241: a merged PR with truncated comments and a simple body invalidates high-severity shadow coverage', () => {
  const alta = cleanShadowPrs(1, 'alta').map((fixture) => pr(fixture.number, {
    body: fixture.body, mergedAt: fixture.mergedAt, comments: fixture.comments,
  }));
  const media = pr(11);
  const truncated = pr(12, {
    body: 'Issue: UMB-12 fixture\nGravidade: simples',
    mergedAt: at(160),
    truncated: true,
    comments: [],
  });
  assert.equal(shadowMetrics(alta).shadow[R1].alta.clean, true);

  const { shadow } = shadowMetrics([...alta, media, truncated]);
  assert.deepEqual(
    { alta: shadow[R1].alta.clean, simples: shadow[R1].simples.clean, media: shadow[R1].media.clean },
    { alta: false, simples: false, media: false },
    'truncation must invalidate shadow coverage even if the PR body reports a different level',
  );
});

test('UMB-241: comment cutoff warns and marks every shadow level in the affected repository unclean', async () => {
  const [first, ...rest] = cleanShadowPrs(1, 'media', 11);
  const reviewed = [...rest, ...cleanShadowPrs(12, 'alta'), ...cleanShadowPrs(22, 'simples')];

  const truncated = {
    ...first,
    comments: [...first.comments, ...Array.from({ length: 99 }, () => ({ body: 'Fixture comment', createdAt: at(1) }))],
    commentsPageInfo: { hasNextPage: true },
  };
  const { shadow, warnings } = await collectShadow({ [R1]: [truncated, ...reviewed], [R2]: reviewed });
  assert.ok(warnings.some((warning) => warning.includes(`${R1}#1 `) && warning.includes('100')), warnings.join('\n'));
  const levels = ['simples', 'media', 'alta'];
  assert.deepEqual(levels.map((level) => shadow[R2][level].clean), [true, true, true],
    'shadow coverage in a repository without truncation must remain clean');
  assert.deepEqual(levels.map((level) => shadow[R1][level].clean), [false, false, false],
    'truncated comments must invalidate every populated level in the affected repository');
});

test('UMB-241: 1000-PR cutoff warns and marks every shadow cell in that repository unclean', async () => {
  const reviewed = [...cleanShadowPrs(1, 'simples'), ...cleanShadowPrs(11, 'media'), ...cleanShadowPrs(21, 'alta')];
  const remaining = Array.from({ length: 970 }, (_, i) => rawPr(i + 31, { body: '' }));
  const capped = [...reviewed, ...remaining];
  const { shadow, warnings } = await collectShadow({ [R1]: capped, [R2]: capped.slice(0, 999) });

  assert.ok(warnings.some((warning) => warning.includes(R1) && /1\.?000/.test(warning)), warnings.join('\n'));
  const levels = ['simples', 'media', 'alta'];
  assert.deepEqual(levels.map((level) => shadow[R2][level].clean), [true, true, true]);
  assert.deepEqual(levels.map((level) => shadow[R1][level].clean), [false, false, false],
    'the PR cutoff must invalidate every populated level in the capped repository');
});

test('UMB-241: shadow coverage counts reviews edited at creation time and excludes later edits', () => {
  const { shadow } = shadowMetrics([
    pr(320, { comments: [shadowReview('APPROVE', sha('c'), 0, 8, { lastEditedAt: at(8) })] }),
    pr(321, { mergedAt: at(12), comments: [shadowReview('APPROVE', sha('c'), 0, 8, { lastEditedAt: at(9) })] }),
  ]);

  assert.deepEqual(shadow[R1].media, {
    covered: 1, findings: 0, firstAt: at(10), lastAt: at(10), clean: false,
  });
});

test('UMB-241: a stacked PR excludes cards and tokens from the separately merged base PR', () => {
  const base = {
    ...claudeReservation, status: 'DONE', commit: sha('a'),
    usage: { input_tokens: 100, output_tokens: 25 },
  };
  const stacked = { ...codexPublisher, usage: { input_tokens: 200, output_tokens: 50 } };
  const { byProvider } = run([
    pr(330, { headRefName: 'agent/a', headRefOid: sha('a') }),
    pr(331, { headRefName: 'agent/b', headRefOid: sha('b'), mergedAt: at(12) }),
  ], { metas: [base, stacked] });

  assert.deepEqual(byProvider, {
    claude: { deliveries: 1, tokensPerDelivery: 125 },
    codex: { deliveries: 1, tokensPerDelivery: 250 },
    misto: { deliveries: 0, tokensPerDelivery: 0 },
  });
});
