import { test } from 'node:test';
import assert from 'node:assert/strict';

const policyUrl = new URL('../merge-policy.mjs', import.meta.url);
const { evaluateMerge } = await import(policyUrl.href).catch((error) => {
  if (error.code === 'ERR_MODULE_NOT_FOUND' && error.url === policyUrl.href) return {};
  throw error;
});

const HEAD = 'a'.repeat(40);
const MAIN = 'b'.repeat(40);
const OLD = 'c'.repeat(40);

const comment = (body, author = 'reviewer') => ({ body, author });
const cross = comment(`cross-review: APPROVE cross-reviewer ${HEAD}`);
const final = comment(`final-review: APPROVE tech-lead ${HEAD}`);
const integrate = comment(`integrate: PASS head=${HEAD} base=${MAIN}`);
const gate = (name, result, sha = HEAD) => comment(`gate: ${name} ${result} ${sha}`);
const recheck = (result) => comment(`recheck: cross-reviewer ${result} ${HEAD}`);
const ready = [cross, integrate];
const mediumReady = [...ready, final];

function expectMerge(ok, overrides = {}) {
  assert.equal(typeof evaluateMerge, 'function', 'merge-policy must export evaluateMerge');
  const result = evaluateMerge({
    level: 'simples',
    headSha: HEAD,
    mainSha: MAIN,
    comments: ready,
    labels: [],
    reviewDecision: '',
    requiredGates: [],
    mode: 'valer',
    ...overrides,
  });
  assert.equal(result.ok, ok, JSON.stringify(result.reasons));
  if (!ok) {
    assert.ok(Array.isArray(result.reasons) && result.reasons.some(
      (reason) => typeof reason === 'string' && reason.trim(),
    ), 'denials must return an explanatory reason');
  }
  return result.reasons;
}

test('example 1: valer allows simple PR with current cross-review and integrate and no required gates', () => {
  expectMerge(true);
});

test('example 2: aviso keeps a simple PR without final-review blocked', () => {
  expectMerge(false, { mode: 'aviso' });
});

test('example 3: medium PR with cross-review but without final-review is blocked', () => {
  expectMerge(false, { level: 'media' });
});

test('example 4: medium PR with final-review from an unrecognized reviewer is blocked', () => {
  expectMerge(false, {
    level: 'media',
    comments: [...ready, comment(`final-review: APPROVE someone-else ${HEAD}`)],
  });
});

test('example 5: native APPROVED alone is blocked at every level in valer', () => {
  for (const level of ['simples', 'media', 'alta']) {
    expectMerge(false, { level, reviewDecision: 'APPROVED', comments: [] });
  }
});

test('example 6: high PR without an authorizing security gate is blocked', () => {
  expectMerge(false, { level: 'alta', comments: mediumReady, requiredGates: ['seguranca'] });
  expectMerge(true, {
    level: 'alta',
    comments: [...mediumReady, gate('seguranca', 'APPROVE')],
    requiredGates: ['seguranca'],
  });
});

test('example 7: package.json change without its required dependency gate is blocked', () => {
  expectMerge(false, { requiredGates: ['dependencias'] });
});

test('example 8: the latest current-head acceptance gate FAIL overrides PASS', () => {
  expectMerge(false, {
    requiredGates: ['aceite'],
    comments: [...ready, gate('aceite', 'PASS'), gate('aceite', 'FAIL')],
  });
});

test('example 9: cross-review approval for an old head is blocked', () => {
  expectMerge(false, {
    comments: [comment(`cross-review: APPROVE cross-reviewer ${OLD}`), integrate],
  });
});

test('example 10: integrate with an outdated main base blocks until retested', () => {
  expectMerge(false, {
    comments: [cross, comment(`integrate: PASS head=${HEAD} base=${OLD}`)],
  });
});

test('example 11: docs-only direct edits follow their declared level', () => {
  // The caller passes the effective level. Docs-only paths leave the declaration in place.
  expectMerge(true, { level: 'simples' });
  expectMerge(false, { level: 'media' });
});

test('example 12: a one-line direct edit under skills/delegate uses the high floor', () => {
  expectMerge(false, { level: 'alta', comments: [...ready, gate('seguranca', 'PASS')] });
});

test('example 13: editing gravity-map.json uses the high floor', () => {
  expectMerge(false, { level: 'alta', comments: mediumReady });
});

test('SHA matching: seven-character head prefixes authorize cross-review, gates and final-review', () => {
  const prefix = HEAD.slice(0, 7);
  expectMerge(true, {
    level: 'media',
    requiredGates: ['aceite', 'ux', 'dependencias'],
    comments: [
      comment(`cross-review: APPROVE cross-reviewer ${prefix}`),
      gate('aceite', 'PASS', prefix),
      gate('ux', 'APPROVE_WITH_NOTES', prefix),
      gate('dependencias', 'APPROVE', prefix),
      comment(`final-review: APPROVE tech-lead ${prefix}`),
      integrate,
    ],
  });
});

test('SHA matching: a six-character cross-review prefix does not authorize', () => {
  expectMerge(false, {
    comments: [comment(`cross-review: APPROVE cross-reviewer ${HEAD.slice(0, 6)}`), integrate],
  });
});

test('integrate matching: a head prefix is insufficient even on the current main base', () => {
  expectMerge(false, {
    comments: [cross, comment(`integrate: PASS head=${HEAD.slice(0, 7)} base=${MAIN}`)],
  });
});

test('integrate matching: a base prefix is insufficient even on the current head', () => {
  expectMerge(false, {
    comments: [cross, comment(`integrate: PASS head=${HEAD} base=${MAIN.slice(0, 7)}`)],
  });
});

test('latest cross-review for the same reviewer and head can revoke approval', () => {
  expectMerge(false, {
    comments: [...ready, comment(`cross-review: CHANGES_REQUIRED cross-reviewer ${HEAD}`)],
  });
});

test('latest gate is selected separately for each name and ignores other heads', () => {
  expectMerge(true, {
    requiredGates: ['aceite', 'ux'],
    comments: [
      ...ready,
      gate('aceite', 'FAIL'),
      gate('aceite', 'PASS'),
      gate('ux', 'APPROVE'),
      gate('aceite', 'BLOCK', OLD),
    ],
  });
});

for (const verdict of ['CHANGES_REQUIRED', 'BLOCK']) {
  test(`gate verdict ${verdict} blocks an otherwise ready PR`, () => {
    expectMerge(false, {
      requiredGates: ['dependencias'],
      comments: [...ready, gate('dependencias', verdict)],
    });
  });
}

test('latest recheck CHANGES_REQUIRED for the same lens and head blocks the PR', () => {
  expectMerge(false, { comments: [...ready, recheck('APPROVE'), recheck('CHANGES_REQUIRED')] });
});

test('latest recheck APPROVE resolves an earlier negative recheck for the same lens and head', () => {
  expectMerge(true, { comments: [...ready, recheck('CHANGES_REQUIRED'), recheck('APPROVE')] });
});

test('open blocker: no-automerge label prevents an otherwise ready merge', () => {
  expectMerge(false, { comments: mediumReady, level: 'media', labels: ['no-automerge'] });
});

test('open blocker: a comment starting with BLOCKED holds an otherwise ready head', () => {
  expectMerge(false, {
    level: 'media',
    comments: [
      ...mediumReady,
      comment(`BLOCKED ${HEAD} pending regression review`),
      comment('Regression review is still pending.'),
    ],
  });
});

test('Argos authorship: the default argos-bot can authorize a medium PR', () => {
  expectMerge(true, {
    level: 'media',
    comments: [...ready, comment(`final-review: APPROVE argos ${HEAD}`, 'argos-bot')],
  });
});

test('Argos authorship: a comment claiming to be Argos from another author is blocked', () => {
  expectMerge(false, {
    level: 'media',
    comments: [...ready, comment(`final-review: APPROVE argos ${HEAD}`, 'other-user')],
  });
});

test('Argos authorship: the configured author replaces the default bot', () => {
  const options = { level: 'media', argosAuthor: 'custom-argos-bot' };
  const body = `final-review: APPROVE argos ${HEAD}`;
  expectMerge(false, { ...options, comments: [...ready, comment(body, 'argos-bot')] });
  expectMerge(true, { ...options, comments: [...ready, comment(body, 'custom-argos-bot')] });
});

for (const blocker of ['BLOCKED', 'BLOCKED: achado demonstrado']) {
  test(`blocker: ${blocker} holds an otherwise ready merge`, () => {
    expectMerge(false, { comments: [...ready, comment(blocker)] });
  });
}

for (const blocker of ['\nBLOCKED: x', ' BLOCKED: x', '\ufeffBLOCKED: x']) {
  test(`the first nonblank line recognizes a blocker with prefix ${JSON.stringify(blocker)}`, () => {
    expectMerge(false, { comments: [...ready, comment(blocker, 'outsider')], allowedAuthors: ['reviewer'] });
  });
}

test('only an allowed author can clear an open blocker', () => {
  const blocked = [...ready, comment('BLOCKED: x')];
  const unblock = `UNBLOCKED ${HEAD} ok`;
  expectMerge(false, { comments: [...blocked, comment(unblock, 'outsider')], allowedAuthors: ['reviewer'] });
  expectMerge(false, { comments: [...blocked, comment(unblock)] });
  expectMerge(true, {
    comments: [...blocked, comment(`\n \ufeff${unblock}`)],
    allowedAuthors: ['reviewer'],
  });
  expectMerge(false, {
    comments: [...blocked, comment(`Details\n${unblock}`)],
    allowedAuthors: ['reviewer'],
  });
});

test('a later UNBLOCKED with a SHA and reason clears all earlier blockers', () => {
  const unblock = comment(`UNBLOCKED ${HEAD} regression reviewed`);
  const blocked = [...ready, comment('BLOCKED'), comment(`BLOCKED ${OLD} pending review`)];
  const allowedAuthors = ['reviewer'];
  expectMerge(false, { allowedAuthors, comments: [...blocked, comment(`UNBLOCKED ${HEAD}`)] });
  expectMerge(true, { allowedAuthors, comments: [...blocked, comment(`    ${unblock.body}`)] });
  expectMerge(true, { allowedAuthors, comments: [...blocked, unblock] });
  expectMerge(false, { allowedAuthors, comments: [...blocked, unblock, comment('BLOCKED: new finding')] });
});

for (const level of ['alta (motivo)', 'alto', undefined, 'unrecognized', '<simples|media|alta>', 'unknown simples']) {
  test(`level ${level} requires a security gate`, () => {
    const reasons = expectMerge(false, { level, comments: mediumReady });
    assert.ok(reasons.some((reason) => reason.includes('gate seguranca')));
    expectMerge(true, { level, comments: [...mediumReady, gate('seguranca', 'PASS')] });
  });
}

test('the first term after an optional level label determines the requirements', () => {
  expectMerge(true, { level: 'média', comments: mediumReady });
  expectMerge(true, { level: 'Nível: média (revisão alta)', comments: mediumReady });
  expectMerge(true, { level: 'Gravidade: média, (motivo)', comments: mediumReady });
  expectMerge(true, { level: 'simples (ajuste direto)' });
});

test('valer ignores approvals within HTML comments before parsing policy lines', () => {
  const hiddenFinal = comment(`<!--\n${final.body}\n-->`);
  expectMerge(false, { level: 'media', comments: [...ready, hiddenFinal] });
  expectMerge(true, { level: 'media', comments: [...ready, comment(`<!-- hidden -->\n${final.body}`)] });
  expectMerge(true, { mode: 'aviso', comments: [hiddenFinal] });
});

test('valer removes HTML comments before finding the first nonblank line', () => {
  const comments = [...ready, comment('<!-- hidden -->\nBLOCKED: x')];
  expectMerge(false, { comments });
  expectMerge(false, {
    comments: [...comments, comment(`<!--\nUNBLOCKED ${HEAD} ok\n-->`)],
    allowedAuthors: ['reviewer'],
  });
});

const ignoredApprovalBlocks = {
  backticks: (body) => `\`\`\`text\n${body}\n\`\`\``,
  tildes: (body) => `~~~\n${body}\n~~~`,
  indentation: (body) => body.replace(/^/gm, '    '),
  quote: (body) => body.replace(/^/gm, '> '),
};

for (const [style, wrap] of Object.entries(ignoredApprovalBlocks)) {
  test(`approvals inside ${style} do not count`, () => {
    const approvals = [...mediumReady, gate('seguranca', 'PASS')].map(({ body }) => body).join('\n');
    const comments = [comment(wrap(approvals))];
    const reasons = expectMerge(false, { level: 'alta', comments });
    for (const check of ['cross-review', 'integrate', 'final-review', 'gate seguranca']) {
      assert.ok(reasons.some((reason) => reason.includes(check)), check);
    }
    expectMerge(false, { mode: 'aviso', comments });
  });
}

test('only a matching fence closes a code block', () => {
  const approvals = mediumReady.map(({ body }) => body).join('\n');
  expectMerge(false, { comments: [comment(`\`\`\`\`\n~~~\n\`\`\`\n${approvals}\n\`\`\`\``)] });
  expectMerge(true, { level: 'media', comments: [comment(`~~~\nexample\n~~~\n${approvals}`)] });
});

test('empty gate placeholders impose no requirements', () => {
  expectMerge(true, { requiredGates: ['-', 'nenhum', 'none'] });
});

test('an unknown required gate has an explicit denial reason', () => {
  const reasons = expectMerge(false, { requiredGates: ['compliance'] });
  assert.ok(reasons.some((reason) => reason.includes('gate desconhecido') && reason.includes('compliance')));
});

test('valer counts only policy lines from configured authors', () => {
  const approvals = [...mediumReady, gate('seguranca', 'PASS')];
  const options = { level: 'alta', allowedAuthors: ['reviewer'] };
  for (const [index, check] of ['cross-review', 'integrate', 'final-review', 'gate seguranca'].entries()) {
    const comments = approvals.map((entry, i) => i === index ? comment(entry.body, 'outsider') : entry);
    const reasons = expectMerge(false, { ...options, comments });
    assert.ok(reasons.some((reason) => reason.includes(check)), check);
  }
  expectMerge(true, { ...options, comments: approvals });
  expectMerge(false, { allowedAuthors: [], comments: ready.map(({ body }) => body) });
});

test('a recheck from outside the allowed authors cannot replace a cross-review', () => {
  const approval = recheck('APPROVE');
  expectMerge(false, { allowedAuthors: ['reviewer'], comments: [integrate, comment(approval.body, 'outsider')] });
  expectMerge(true, { allowedAuthors: ['reviewer'], comments: [integrate, approval] });
});

test('the configured Argos bot can post its final review without being in the owner list', () => {
  const options = { level: 'media', allowedAuthors: ['reviewer'], argosAuthor: 'custom-argos-bot' };
  expectMerge(true, { ...options, comments: [...ready, comment(`final-review: APPROVE argos ${HEAD}`, options.argosAuthor)] });
  expectMerge(false, { ...options, comments: [...ready, comment(final.body, options.argosAuthor)] });
});
