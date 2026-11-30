import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sessionStartContext } from '../skill-nudge.mjs';

const HOOK = join(dirname(fileURLToPath(import.meta.url)), '..', 'skill-nudge.mjs');
const tmp = (p) => mkdtempSync(join(tmpdir(), p));
const git = (cwd, ...a) => spawnSync('git', ['-C', cwd, ...a], { encoding: 'utf8' });
const commit = (cwd) => git(cwd, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'x');
const addGraph = (root) => { mkdirSync(join(root, 'graphify-out')); writeFileSync(join(root, 'graphify-out', 'graph.json'), '{}'); };

test('checks the main checkout, also from worktrees and subfolders', () => {
  const base = tmp('nudge-');
  assert.equal(sessionStartContext(base), '');                // not a repo
  git(base, 'init', '-q'); commit(base);
  mkdirSync(join(base, 'src'));
  const wt = join(tmp('nudge-wt-'), 'wt');
  git(base, 'worktree', 'add', '-q', wt);
  for (const cwd of [base, join(base, 'src'), wt]) assert.match(sessionStartContext(cwd), /graphify extract/);
  addGraph(base);
  for (const cwd of [base, join(base, 'src'), wt]) assert.equal(sessionStartContext(cwd), '');
});

test('finds the working tree when the git dir lives elsewhere, and skips bare repos', () => {
  const tree = tmp('nudge-tree-');
  const metaDir = join(tmp('nudge-meta-'), 'meta.git');
  git(tree, 'init', '-q', `--separate-git-dir=${metaDir}`); commit(tree);
  assert.match(sessionStartContext(tree), /graphify extract/);
  addGraph(tree);
  assert.equal(sessionStartContext(tree), '');
  // linked worktree of that repo: git lists the separate git dir, not the tree
  const wt = join(tmp('nudge-swt-'), 'wt');
  git(tree, 'worktree', 'add', '-q', wt);
  assert.match(sessionStartContext(wt), /não foi verificada/);
  git(tree, 'config', 'core.worktree', tree);
  assert.equal(sessionStartContext(wt), '');
  git(tree, 'config', 'core.worktree', relative(metaDir, tree));   // relative values resolve from the git dir
  assert.equal(sessionStartContext(wt), '');
  // git dir named .git inside another folder: that folder is not the checkout
  const tree2 = tmp('nudge-tree2-');
  const holder = tmp('nudge-holder-');
  git(tree2, 'init', '-q', `--separate-git-dir=${join(holder, '.git')}`); commit(tree2);
  addGraph(tree2);
  const wt2 = join(tmp('nudge-swt2-'), 'wt');
  git(tree2, 'worktree', 'add', '-q', wt2);
  git(tree2, 'config', 'core.worktree', tree2);
  assert.equal(sessionStartContext(wt2), '');
  const bare = tmp('nudge-bare-');
  git(bare, 'init', '-q', '--bare');
  assert.equal(sessionStartContext(bare), '');
});

test('hook emits context only on SessionStart, never blocks, fails open', () => {
  const repo = tmp('nudge-run-');
  git(repo, 'init', '-q'); commit(repo);
  const run = (input) => spawnSync(process.execPath, [HOOK], { input: typeof input === 'string' ? input : JSON.stringify(input), encoding: 'utf8' });
  const out = JSON.parse(run({ hook_event_name: 'SessionStart', cwd: repo }).stdout);
  assert.match(out.hookSpecificOutput.additionalContext, /graphify/);
  assert.equal(run({ hook_event_name: 'PreToolUse', cwd: repo }).stdout, '');
  const bad = run('not json');
  assert.equal(bad.status, 0);
  assert.equal(bad.stdout, '');
});
