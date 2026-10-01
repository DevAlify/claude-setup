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
