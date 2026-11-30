import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { matchRules, sessionStartContext } from '../skill-nudge.mjs';

const HOOK = join(dirname(fileURLToPath(import.meta.url)), '..', 'skill-nudge.mjs');

test('matchRules maps paths to skills', () => {
  assert.deepEqual(matchRules('apps/api/prisma/schema.prisma').map((r) => r.id), ['db']);
  assert.deepEqual(matchRules('db/migrations/0001_init.sql').map((r) => r.id), ['db']);
  assert.deepEqual(matchRules('C:\\repo\\src\\components\\Button.tsx').map((r) => r.id), ['front']);
  assert.deepEqual(matchRules('src/modules/auth/session.service.ts').map((r) => r.id), ['auth']);
  assert.deepEqual(matchRules('src/lib/math.ts'), []);
  assert.deepEqual(matchRules('db/migrations/1.sql', ['db']), []);
  assert.deepEqual(matchRules(undefined), []);
});

test('sessionStartContext only flags a main checkout without a graph', () => {
  const base = mkdtempSync(join(tmpdir(), 'nudge-'));
  assert.equal(sessionStartContext(base), '');                // not a repo
  mkdirSync(join(base, '.git'));
  assert.match(sessionStartContext(base), /graphify extract/);
  mkdirSync(join(base, 'graphify-out'));
  writeFileSync(join(base, 'graphify-out', 'graph.json'), '{}');
  assert.equal(sessionStartContext(base), '');
  const wt = mkdtempSync(join(tmpdir(), 'nudge-wt-'));
  writeFileSync(join(wt, '.git'), 'gitdir: /x');                // worktree: uses the main graph
  assert.equal(sessionStartContext(wt), '');
});

test('PreToolUse reminds once per session, never blocks, fails open', () => {
  const state = mkdtempSync(join(tmpdir(), 'nudge-state-'));
  const run = (input) => spawnSync(process.execPath, [HOOK], {
    input: typeof input === 'string' ? input : JSON.stringify(input), encoding: 'utf8',
    env: { ...process.env, SKILL_NUDGE_DIR: state },
  });
  const ev = { hook_event_name: 'PreToolUse', session_id: 's/1', tool_name: 'Edit', tool_input: { file_path: 'x/migrations/1.sql' } };
  const first = run(ev);
  assert.equal(first.status, 0);
  const out = JSON.parse(first.stdout);
  assert.match(out.hookSpecificOutput.additionalContext, /supabase-postgres-best-practices/);
  assert.equal(out.hookSpecificOutput.permissionDecision, undefined);
  assert.equal(run(ev).stdout, '');
  const bad = run('not json');
  assert.equal(bad.status, 0);
  assert.equal(bad.stdout, '');
});
