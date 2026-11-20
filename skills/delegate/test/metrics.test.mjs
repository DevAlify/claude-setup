import assert from 'node:assert/strict';
import { test } from 'node:test';

const metricsUrl = new URL('../metrics.mjs', import.meta.url);
const { aggregate } = await import(metricsUrl.href).catch((error) => {
  if (error.code === 'ERR_MODULE_NOT_FOUND' && error.url === metricsUrl.href) return {};
  throw error;
});

const R1 = 'example-owner/app';
const R2 = 'example-owner/site';
const T0 = Date.parse('2026-02-01T00:00:00Z');
const at = (hours) => new Date(T0 + hours * 3600e3).toISOString();
const sha = (c) => c.repeat(40);

const cross = (h) => ({ body: 'cross-review: APPROVE codex ' + sha('a'), createdAt: at(h) });
const finalReview = (h) => ({ body: 'final-review: APPROVE tech-lead ' + sha('c'), createdAt: at(h) });
const smoke = (result) => ({ body: 'smoke: ' + result + ' ' + sha('b'), createdAt: at(0) });
const record = (initial, level, { so = 0, codex = 0, claude = 0 } = {}) => ({
  body: `review-record: nivel-inicial=${initial} nivel=${level} cruzada=APPROVE rodadas=1 final=APPROVE so-final=${so} chamadas=codex:${codex},claude:${claude}`,
  createdAt: at(0),
});

// Default PR: media (via Gravidade), opened at 0h, merged at 10h, no comments.
function pr(number, overrides = {}) {
  return {
    number, repo: R1, headRefName: `agent/umb-${number}`,
    body: `Issue: UMB-${number} fixture\nGravidade: media`,
    labels: [], createdAt: at(0), mergedAt: at(10), firstCommitAt: at(0), lastCommitAt: at(0),
    comments: [], ...overrides,
  };
}

// Issues open at 0h, so the lead time of a PR is its mergedAt in hours.
function run(prs, { metas = [], now = T0 + 100 * 3600e3 } = {}) {
  assert.equal(typeof aggregate, 'function', 'metrics.mjs: falta aggregate');
  const issues = prs.map((p) => ({ id: `UMB-${p.number}`, createdAt: at(0) }));
  return aggregate({ prs, metas, issues, now });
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

test('4. provider split by routedTo.executor (falling back to executor), tokens per delivery', () => {
  const meta = (id, o) => ({ id, branch: `agent/${id}`, role: 'impl', status: 'DONE', executor: 'codex', routedTo: null, usage: { input_tokens: 0, output_tokens: 0 }, ...o });
  const usage = (input_tokens, output_tokens) => ({ input_tokens, output_tokens });
  const out = run([], {
    metas: [
      meta('m1', { usage: usage(100, 50) }), // codex (no routedTo)
      meta('m2', { executor: 'claude', routedTo: { executor: 'codex' }, usage: usage(200, 100) }), // codex: routedTo wins
      meta('m3', { executor: 'codex', routedTo: { executor: 'claude' }, usage: usage(400, 200) }), // claude
      meta('m4', { role: 'test', executor: 'claude', usage: usage(50, 50) }), // claude
      meta('m5', { role: 'review', usage: usage(9999, 9999) }), // not a delivery
      meta('m6', { role: 'plan-review', usage: usage(9999, 9999) }), // not a delivery
      meta('m7', { status: 'BLOCKED', usage: usage(9999, 9999) }), // not a delivery
    ],
  });
  // codex: (150 + 300) / 2 = 225; claude: (600 + 100) / 2 = 350
  assert.deepEqual(out.byProvider.codex, { deliveries: 2, tokensPerDelivery: 225 });
  assert.deepEqual(out.byProvider.claude, { deliveries: 2, tokensPerDelivery: 350 });
});

test('5. fraction of verified deploys followed by hotfix or rollback', () => {
  const prs = [
    pr(30, { mergedAt: at(1), comments: [smoke('PASS')] }),
    pr(31, { mergedAt: at(2), comments: [smoke('FAIL')] }),
    pr(32, { mergedAt: at(3), comments: [smoke('PASS')] }),
    pr(33, { mergedAt: at(4) }), // no smoke line: not verified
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
