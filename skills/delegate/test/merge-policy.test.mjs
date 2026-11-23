import { test } from 'node:test';
import assert from 'node:assert/strict';

const policyUrl = new URL('../merge-policy.mjs', import.meta.url);
const { evaluateMerge, parsePrFlow } = await import(policyUrl.href).catch((error) => {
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

const codexCard = { id: 'card-1', executor: 'codex' };
const claudeCard = { id: 'card-2', executor: 'claude' };

for (const [description, flow, executor, cards] of [
  ['a Codex PR', 'V4', 'codex', [codexCard]],
  ['a Claude PR', 'V4', 'claude', [claudeCard]],
  ['a mixed PR', 'V4', 'misto', [codexCard, claudeCard]],
  ['a PR without a flow marker', undefined, 'codex', [codexCard]],
]) {
  test(`V4 contract: parsePrFlow reads flow, executor, and cards for ${description}`, () => {
    assert.equal(typeof parsePrFlow, 'function', 'merge-policy must export parsePrFlow');
    const body = [
      'Gravidade: media',
      ...(flow ? [`Fluxo: ${flow}`] : []),
      `Executor: ${executor}`,
      `Cartões: ${cards.map(({ id, executor }) => `${id} ${executor}`).join(', ')}`,
    ].join('\n');
    assert.deepEqual(parsePrFlow(body), { flow, executor, cards });
  });
}

const codexCross = comment(`cross-review: APPROVE codex ${HEAD}`);
const leadCross = comment(`cross-review: APPROVE tech-lead ${HEAD}`);
const lightFinal = (reviewer) => comment(`final-review: APPROVE ${reviewer} ${HEAD}`);
const security = gate('seguranca', 'APPROVE');
const codexV4 = { flow: 'V4', executor: 'codex', cards: [codexCard], level: 'media', v4Levels: ['media'] };
const claudeV4 = { ...codexV4, executor: 'claude', cards: [claudeCard] };
const mixedV4 = { ...codexV4, executor: 'misto', cards: [codexCard, claudeCard] };

for (const [description, body] of [
  ['no Fluxo line', 'Gravidade: media'],
  ['lowercase Fluxo: v4', 'Fluxo: v4'],
  ['trailing text in Fluxo: V4 extra', 'Fluxo: V4 extra'],
  ['only Executor metadata', 'Executor: codex'],
  ['only Cartões metadata', 'Cartões: card-1 codex'],
]) {
  test(`requireV4 in valer blocks a PR with ${description}`, () => {
    const options = {
      ...parsePrFlow(body),
      level: 'media',
      v4Levels: ['media'],
      comments: mediumReady,
    };
    const reasons = expectMerge(false, { ...options, requireV4: true });
    assert.match(reasons.join('\n'), /\bV4\b/i);
  });
}

test('requireV4 only changes valer: V4 evidence, V3 in-flight PRs, and aviso', () => {
  const v4Body = 'Fluxo: V4\nExecutor: codex\nCartões: card-1 codex';
  const options = {
    level: 'media',
    v4Levels: ['media'],
    comments: [...ready, lightFinal('cross-reviewer')],
    ...parsePrFlow(v4Body),
  };
  expectMerge(true, { ...options, requireV4: true });

  const inFlight = { ...options, ...parsePrFlow('Gravidade: media'), comments: mediumReady };
  expectMerge(true, inFlight);
  expectMerge(true, { ...inFlight, requireV4: false });
  expectMerge(true, { ...inFlight, mode: 'aviso', requireV4: true });
  expectMerge(false, { ...inFlight, mode: 'aviso', requireV4: true, comments: ready });
  expectMerge(false, { ...inFlight, requireV4: true });
});

test('parsePrFlow ignores all metadata after an unclosed HTML comment', () => {
  const body = 'Gravidade: media\n<!--\nFluxo: V4\nExecutor: codex\nCartões: card-1 codex';
  assert.deepEqual(parsePrFlow(body), { flow: undefined, executor: undefined, cards: [] });
});

test('V4 valer 1: an enabled medium PR needs the V4 marker to use a light final', () => {
  const options = { ...codexV4, comments: [...ready, lightFinal('cross-reviewer')] };
  expectMerge(false, { ...options, flow: undefined });
  expectMerge(true, options);
});

test('V4 valer 2: a Codex medium PR rejects a Codex final', () => {
  expectMerge(false, { ...codexV4, comments: [...ready, lightFinal('codex')] });
  expectMerge(true, { ...codexV4, comments: [...ready, lightFinal('cross-reviewer')] });
});

test('V4 valer 2: a Claude simple PR rejects a cross-reviewer final', () => {
  const options = { ...claudeV4, level: 'simples', v4Levels: ['simples'] };
  expectMerge(true, { ...options, comments: [codexCross, integrate, lightFinal('codex')] });
  expectMerge(false, { ...options, comments: [codexCross, integrate, lightFinal('cross-reviewer')] });
});

test('V4 valer 2: a Claude high PR accepts a Codex cross-review with a tech-lead final', () => {
  const options = { ...claudeV4, level: 'alta' };
  expectMerge(true, { ...options, comments: [codexCross, integrate, final, security] });
  expectMerge(false, { ...options, comments: [leadCross, integrate, final, security] });
});

test('V4 valer 2: an enabled mixed medium PR accepts both cross-reviews with a cross-reviewer final', () => {
  expectMerge(true, { ...mixedV4, comments: [...ready, codexCross, lightFinal('cross-reviewer')] });
});

test('V4 valer 2: a mixed PR rejects a single cross-review even with a tech-lead final', () => {
  expectMerge(true, { ...mixedV4, comments: [...mediumReady, codexCross] });
  expectMerge(false, { ...mixedV4, comments: mediumReady });
  expectMerge(false, { ...mixedV4, comments: [codexCross, integrate, final] });
});

test('V4 valer 3: a high PR rejects a cross-reviewer final and accepts a tech-lead final', () => {
  const options = { ...codexV4, level: 'alta', v4Levels: ['alta'] };
  expectMerge(false, { ...options, comments: [leadCross, integrate, security, lightFinal('cross-reviewer')] });
  expectMerge(true, { ...options, comments: [leadCross, integrate, security, final] });
  expectMerge(false, { ...options, comments: [cross, integrate, security, final] });
});

test('V4 valer 4: a medium PR outside v4Levels requires a tech-lead final instead of a light final', () => {
  const approvals = [...ready, lightFinal('cross-reviewer')];
  expectMerge(false, { ...codexV4, v4Levels: ['simples'], comments: approvals });
  expectMerge(true, { ...codexV4, v4Levels: ['simples'], comments: mediumReady });
  expectMerge(true, { ...codexV4, comments: approvals });
});

const legacyFinalReason = 'falta final-review APPROVE de tech-lead ou Argos no HEAD atual.';

for (const level of ['media', 'simples']) {
  test(`valer-hardening text: a V4 Codex ${level} PR outside v4Levels explains its block`, () => {
    const comments = [...ready, lightFinal('cross-reviewer')];
    const options = { ...codexV4, level, v4Levels: [], comments };
    if (level === 'media') {
      assert.deepEqual(expectMerge(false, { ...options, flow: undefined }), [legacyFinalReason]);
      assert.deepEqual(expectMerge(false, {
        ...options, level: 'alta', comments: [leadCross, integrate, security, lightFinal('cross-reviewer')],
      }), [legacyFinalReason]);
    }
    assert.deepEqual(expectMerge(false, options), [
      `falta final-review APPROVE de tech-lead ou Argos no HEAD atual (nível ${level} fora de v4Levels).`,
    ]);
  });
}

test('V4 valer 5: a Claude medium PR outside v4Levels accepts a Codex cross-review with a tech-lead final', () => {
  const options = { ...claudeV4, v4Levels: [] };
  expectMerge(true, { ...options, comments: [codexCross, integrate, final] });
  expectMerge(false, { ...options, comments: mediumReady });
});

test('V4 valer 6: mixed cards require the mixed executor declaration', () => {
  const options = { ...mixedV4, comments: [...mediumReady, codexCross] };
  expectMerge(true, options);
  expectMerge(false, { ...options, executor: 'codex' });
});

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

const sha40Signals = [
  {
    name: 'final-review',
    options: { level: 'media', comments: ready },
    approval: (sha) => comment(`final-review: APPROVE tech-lead ${sha}`),
    missingReason: legacyFinalReason,
  },
  {
    name: 'cross-review',
    options: { comments: [integrate] },
    approval: (sha) => comment(`cross-review: APPROVE cross-reviewer ${sha}`),
    missingReason: 'falta cross-review APPROVE no HEAD atual.',
  },
  {
    name: 'gate',
    options: { comments: ready, requiredGates: ['aceite'] },
    approval: (sha) => gate('aceite', 'PASS', sha),
    missingReason: 'gate aceite sem resultado que autorize no HEAD atual.',
  },
  {
    name: 'recheck',
    options: { comments: [integrate] },
    approval: (sha) => comment(`recheck: cross-reviewer APPROVE ${sha}`),
    missingReason: 'falta cross-review APPROVE no HEAD atual.',
  },
];

for (const { name, options, approval, missingReason } of sha40Signals) {
  for (const length of [7, 12, 39]) {
    test(`sha40: A.1-A.3 valer requires the full current HEAD for ${name} at ${length} hex characters`, () => {
      const withApproval = (sha) => ({ ...options, comments: [...options.comments, approval(sha)] });
      const fullShaHint = 'SHA completo (40 hex)';

      expectMerge(true, withApproval(HEAD));
      expectMerge(true, withApproval(HEAD.toUpperCase()));
      assert.deepEqual(expectMerge(false, options), [missingReason]);
      assert.deepEqual(expectMerge(false, withApproval(OLD)), [missingReason]);

      const reasons = expectMerge(false, withApproval(HEAD.slice(0, length)));
      const hints = reasons.filter((reason) => reason.includes(fullShaHint));
      assert.equal(hints.length, 1, JSON.stringify(reasons));
      assert.ok(hints[0].includes(name), hints[0]);
    });
  }
}

const sha40Refusals = [
  {
    name: 'recheck CHANGES_REQUIRED from cross-reviewer',
    options: { comments: [...ready, recheck('APPROVE')] },
    refusal: (sha) => comment(`recheck: cross-reviewer CHANGES_REQUIRED ${sha}`),
  },
  {
    name: 'cross-review CHANGES_REQUIRED from cross-reviewer',
    options: { comments: ready },
    refusal: (sha) => comment(`cross-review: CHANGES_REQUIRED cross-reviewer ${sha}`),
  },
  {
    name: 'cross-review CHANGES_REQUIRED from tech-lead on a high V4 PR',
    options: { ...codexV4, level: 'alta', comments: [leadCross, integrate, final, security] },
    refusal: (sha) => comment(`cross-review: CHANGES_REQUIRED tech-lead ${sha}`),
  },
  ...['FAIL', 'BLOCK', 'CHANGES_REQUIRED'].map((verdict) => ({
    name: `seguranca gate ${verdict}`,
    options: { level: 'alta', comments: [...mediumReady, gate('seguranca', 'PASS')] },
    refusal: (sha) => gate('seguranca', verdict, sha),
  })),
];

for (const { name, options, refusal } of sha40Refusals) {
  const withRefusal = (sha) => ({ ...options, comments: [...options.comments, refusal(sha)] });

  for (const length of [7, 12]) {
    test(`sha40: recusa A. ${name} with a ${length}-character HEAD prefix denies merge`, () => {
      expectMerge(true, options);
      const reasons = expectMerge(false, withRefusal(HEAD));
      assert.deepEqual(expectMerge(false, withRefusal(HEAD.slice(0, length))), reasons);
    });
  }

  test(`sha40: recusa B. ${name} with another commit's prefix leaves merge allowed`, () => {
    expectMerge(true, options);
    assert.deepEqual(expectMerge(true, withRefusal(OLD.slice(0, 7))), []);
  });
}

for (const { name, options, approval, missingReason } of sha40Signals) {
  const withApproval = (sha) => ({ ...options, comments: [...options.comments, approval(sha)] });

  test(`sha40: colisão C. ${name} for a different full SHA with the same prefix is absent`, () => {
    const collidingSha = HEAD.slice(0, 7) + 'b'.repeat(33);
    expectMerge(true, withApproval(HEAD));
    assert.deepEqual(expectMerge(false, withApproval(collidingSha)), [missingReason]);
  });

  test(`sha40: recusa D. the abbreviated ${name} approval hint includes the full HEAD`, () => {
    const reasons = expectMerge(false, withApproval(HEAD.slice(0, 7)));
    const hint = reasons.find((reason) => reason.includes('SHA completo (40 hex)'));
    assert.ok(hint?.includes(HEAD), JSON.stringify(reasons));
  });
}

function expectAvisoFinalReviewDenied(overrides) {
  const reasons = expectMerge(false, { mode: 'aviso', ...overrides });
  assert.equal(reasons.length, 1);
  assert.match(reasons[0], new RegExp(`^sem revisão final válida para o commit ${HEAD}\\.`));
  assert.ok(reasons[0].includes('sha = HEAD atual completo do PR, 40 hex'), reasons[0]);
}

for (const length of [7, 12, 39]) {
  test(`aviso-strict: A/E rejects a ${length}-character final-review HEAD prefix with full SHA guidance`, () => {
    expectAvisoFinalReviewDenied({
      comments: [comment(`final-review: APPROVE tech-lead ${HEAD.slice(0, length)}`)],
    });
  });
}

test('aviso-strict: A rejects the full SHA of a different commit', () => {
  const differentSha = `${HEAD.slice(0, -1)}b`;
  expectAvisoFinalReviewDenied({ comments: [comment(`final-review: APPROVE tech-lead ${differentSha}`)] });
});

test('aviso-strict: A accepts the full HEAD SHA regardless of case', () => {
  expectMerge(true, { mode: 'aviso', comments: [final] });
  expectMerge(true, { mode: 'aviso', comments: [comment(`final-review: APPROVE tech-lead ${HEAD.toUpperCase()}`)] });
  expectMerge(true, { mode: 'aviso', headSha: HEAD.toUpperCase(), comments: [final] });
});

test('aviso-strict: C accepts GitHub APPROVED without a final-review comment', () => {
  expectMerge(true, { mode: 'aviso', reviewDecision: 'APPROVED', allowedAuthors: ['reviewer'], comments: [] });
});

test('sha40: C valer blocks five approvals with seven-character HEAD prefixes', () => {
  const prefix = HEAD.slice(0, 7);
  expectMerge(false, {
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

test('valer-gaps: A. valer requires an explicit Argos author for the final review', () => {
  const reasons = expectMerge(false, {
    level: 'media',
    comments: [...ready, comment(`final-review: APPROVE argos ${HEAD}`, 'argos-bot')],
  });
  assert.ok(reasons.includes(legacyFinalReason));
});

test('valer-gaps: A. valer accepts a final review from the configured Argos author', () => {
  expectMerge(true, {
    level: 'media',
    argosAuthor: 'argos-da-casa',
    comments: [...ready, comment(`final-review: APPROVE argos ${HEAD}`, 'argos-da-casa')],
  });
});

test('aviso-strict: B preserves legacy Argos approval when allowedAuthors is omitted', () => {
  expectMerge(true, {
    mode: 'aviso',
    level: 'media',
    comments: [comment(`final-review: APPROVE argos ${HEAD}`, 'example-author')],
  });
});

test('aviso-strict: B requires an allowed author for a regular final review', () => {
  const options = { allowedAuthors: ['reviewer'] };
  expectMerge(true, { ...options, mode: 'aviso', comments: [final] });
  expectAvisoFinalReviewDenied({ ...options, comments: [comment(final.body, 'example-author')] });
});

test('aviso-strict: B requires the configured Argos author even if another author is allowed', () => {
  const options = { allowedAuthors: ['reviewer', 'house-argos'], argosAuthor: 'house-argos' };
  const body = `final-review: APPROVE argos ${HEAD}`;
  expectMerge(true, { ...options, mode: 'aviso', comments: [comment(body, options.argosAuthor)] });
  expectAvisoFinalReviewDenied({ ...options, comments: [comment(body, 'reviewer')] });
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

const readyWithBlocker = [...mediumReady, comment(`BLOCKED ${HEAD} pending regression review`)];

for (const [description, sha] of [
  ['an abbreviated HEAD SHA', HEAD.slice(0, 7)],
  ['the full SHA of another commit', OLD],
]) {
  test(`valer-gaps: D. valer keeps BLOCKED after UNBLOCKED with ${description}`, () => {
    const reasons = expectMerge(false, {
      level: 'media',
      allowedAuthors: ['reviewer'],
      comments: [...readyWithBlocker, comment(`UNBLOCKED ${sha} regression reviewed`)],
    });
    assert.ok(reasons.some((reason) => /\bBLOCKED\b/.test(reason)));
  });
}

test('valer-gaps: D. valer clears BLOCKED after UNBLOCKED with the full HEAD SHA', () => {
  expectMerge(true, {
    level: 'media',
    allowedAuthors: ['reviewer'],
    comments: [...readyWithBlocker, comment(`UNBLOCKED ${HEAD} regression reviewed`)],
  });
});

test('valer-gaps: D. aviso accepts a valid final review regardless of the UNBLOCKED SHA', () => {
  for (const sha of [HEAD.slice(0, 7), OLD, HEAD]) {
    expectMerge(true, {
      mode: 'aviso',
      level: 'media',
      allowedAuthors: ['reviewer'],
      comments: [...readyWithBlocker, comment(`UNBLOCKED ${sha} regression reviewed`)],
    });
  }
});

test('valer-gaps: E. valer denies an otherwise ready merge with GitHub changes requested', () => {
  const reasons = expectMerge(false, {
    level: 'media',
    comments: mediumReady,
    reviewDecision: 'CHANGES_REQUESTED',
  });
  assert.ok(reasons.some((reason) =>
    /GitHub/i.test(reason) && /alteraç|mudança|CHANGES_REQUESTED|changes requested/i.test(reason),
  ));
});

test('valer-gaps: E. aviso preserves acceptance based on a valid final review when GitHub requests changes', () => {
  expectMerge(true, {
    mode: 'aviso',
    level: 'media',
    comments: mediumReady,
    reviewDecision: 'CHANGES_REQUESTED',
  });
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
