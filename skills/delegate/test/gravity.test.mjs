import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const gravityModule = new URL('../gravity.mjs', import.meta.url);
const gravityMap = new URL('../gravity-map.json', import.meta.url);
const globalMapPath = 'skills/delegate/gravity-map.json';
const localPolicyPath = '.claude/gravity.json';

async function loadGravity() {
  assert.ok(existsSync(gravityModule), 'Expected the public gravity.mjs module to exist');
  return import(gravityModule.href);
}

function readGravityMap() {
  assert.ok(existsSync(gravityMap), 'Expected the shipped gravity-map.json to exist');
  return JSON.parse(readFileSync(gravityMap, 'utf8'));
}

for (const [description, card, expected] of [
  ['uses explicit Gravidade: alta', 'Gravidade: alta', 'alta'],
  ['converts legacy Risco: alto', 'Risco: alto', 'alta'],
  ['converts legacy Risco: normal', 'Risco: normal', 'media'],
  ['defaults to media when both fields are absent', 'Objetivo: update documentation', 'media'],
  ['prefers Gravidade: simples over Risco: normal', 'Risco: normal\nGravidade: simples', 'simples'],
]) {
  test(`normalizeLevel ${description}`, async () => {
    const { normalizeLevel } = await loadGravity();
    assert.equal(normalizeLevel(card), expected);
  });
}

for (const [path, expected] of [
  ['migrations/001.sql', 'alta'],
  ['api/auth/login.ts', 'alta'],
  ['.github/workflows/ci.yml', 'alta'],
  ['Dockerfile', 'alta'],
  ['infra/main.tf', 'alta'],
  [localPolicyPath, 'alta'],
  [globalMapPath, 'alta'],
  ['docs/a.md', 'simples'],
]) {
  test(`floorLevel applies the shipped default floor ${expected} to ${path}`, async () => {
    const { default: rules } = readGravityMap();
    const { floorLevel } = await loadGravity();
    assert.equal(floorLevel([path], { rules }), expected);
  });
}

for (const [path, expected] of [
  ['hooks/guard.mjs', 'alta'],
  ['skills/delegate/SKILL.md', 'alta'],
  ['CLAUDE.md', 'media'],
  ['agents/x.md', 'media'],
]) {
  test(`floorLevel applies the shipped claude-setup floor ${expected} to ${path}`, async () => {
    const map = readGravityMap();
    const { floorLevel } = await loadGravity();
    const rules = [...map.default, ...map.repos['DevAlify/claude-setup'].rules];
    assert.equal(floorLevel([path], { rules }), expected);
  });
}

test('floorLevel matches * and ** globs and leaves inputs unchanged', async () => {
  const { floorLevel } = await loadGravity();
  const policy = Object.freeze({
    rules: Object.freeze([
      Object.freeze({ pattern: 'docs/*.md', level: 'media' }),
      Object.freeze({ pattern: 'services/**/*.ts', level: 'alta' }),
    ]),
  });
  assert.equal(floorLevel(Object.freeze(['docs/a.md']), policy), 'media');
  assert.equal(floorLevel(Object.freeze(['docs/guides/a.md']), policy), 'simples');
  assert.equal(floorLevel(Object.freeze(['services/api/auth/login.ts']), policy), 'alta');
});

test('floorLevel returns the highest floor across changed paths in either order', async () => {
  const { floorLevel } = await loadGravity();
  const policy = {
    rules: [
      { pattern: 'docs/*', level: 'media' },
      { pattern: 'infra/**', level: 'alta' },
    ],
  };
  assert.equal(floorLevel(['docs/a.md', 'infra/main.tf', 'app.js'], policy), 'alta');
  assert.equal(floorLevel(['infra/main.tf', 'app.js', 'docs/a.md'], policy), 'alta');
});

test('effectiveLevel returns the higher of the declared level and floor', async () => {
  const { effectiveLevel } = await loadGravity();
  const levels = ['simples', 'media', 'alta'];
  for (const [index, declared] of levels.entries()) {
    for (const [floorIndex, floor] of levels.entries()) {
      assert.equal(effectiveLevel(declared, floor), levels[Math.max(index, floorIndex)],
        `declared=${declared}, floor=${floor}`);
    }
  }
});

const dependencyPaths = ['package.json', 'package-lock.json', 'pnpm-lock.yaml'];

for (const path of dependencyPaths) {
  test(`requiredGates includes dependencias for a change to ${path}`, async () => {
    const { requiredGates } = await loadGravity();
    assert.ok(requiredGates([path], 'simples', []).includes('dependencias'));
  });
}

test('requiredGates includes seguranca at alta', async () => {
  const { requiredGates } = await loadGravity();
  assert.ok(requiredGates(['app.js'], 'alta', []).includes('seguranca'));
});

test('requiredGates includes the declared aceite and ux gates', async () => {
  const { requiredGates } = await loadGravity();
  const gates = requiredGates(['app.js'], 'media', ['aceite', 'ux']);
  assert.ok(gates.includes('aceite'));
  assert.ok(gates.includes('ux'));
});

test('requiredGates deduplicates overlapping declared and automatic gates', async () => {
  const { requiredGates } = await loadGravity();
  const gates = requiredGates(dependencyPaths, 'alta', ['dependencias', 'seguranca', 'aceite', 'aceite']);
  const uniqueGates = new Set(gates);
  assert.equal(gates.length, uniqueGates.size);
  assert.ok(uniqueGates.has('dependencias'));
  assert.ok(uniqueGates.has('seguranca'));
  assert.ok(uniqueGates.has('aceite'));
});

function policyRepo(root, name, ownerAndRepo) {
  const dir = join(root, name);
  const remote = join(root, `${name}.git`);
  mkdirSync(dir);
  const git = (...args) => execFileSync('git', ['-C', dir, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
  git('init', '-b', 'main');
  git('config', 'user.name', 'Gravity Test');
  git('config', 'user.email', 'gravity@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'core.hooksPath', join(root, 'no-hooks'));
  git('config', 'protocol.https.allow', 'never');
  git('init', '--bare', '-b', 'main', remote);
  // Keep the repository identity in origin and send fixture pushes to the local bare remote.
  git('remote', 'add', 'origin', `https://github.com/${ownerAndRepo}.git`);
  git('remote', 'set-url', '--push', 'origin', remote);
  return {
    dir,
    git,
    commitJson(path, value) {
      const file = join(dir, path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify(value));
      git('add', '--', path);
      git('commit', '-m', `test: set ${path}`);
    },
  };
}

test('loadPolicy reads both maps from origin/main and takes mode and deploy only from the global map', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'delegate-gravity-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const identity = 'example-org/example-repo';
  const setup = policyRepo(root, 'setup', 'example-org/setup');
  const repo = policyRepo(root, 'target', identity);
  const globalRule = { pattern: 'global/**', level: 'alta' };
  const repoRule = { pattern: 'selected/**', level: 'media' };
  const localRule = { pattern: 'local/**', level: 'alta' };

  setup.commitJson(globalMapPath, {
    default: [globalRule],
    repos: { [identity]: { rules: [repoRule], mode: 'valer', deploy: true } },
  });
  setup.git('push', 'origin', 'main');
  repo.commitJson(localPolicyPath, { rules: [localRule], mode: 'aviso', deploy: false });
  repo.git('push', 'origin', 'main');

  setup.commitJson(globalMapPath, { default: [], repos: {} });
  setup.git('switch', '-c', 'change-global-policy');
  repo.commitJson(localPolicyPath, { rules: [{ pattern: 'branch/**', level: 'media' }] });
  repo.git('switch', '-c', 'change-local-policy');

  setup.git('cat-file', '-e', `origin/main:${globalMapPath}`);
  repo.git('cat-file', '-e', `origin/main:${localPolicyPath}`);

  const { loadPolicy } = await loadGravity();
  const { rules, mode, deploy } = await loadPolicy(repo.dir, { setupDir: setup.dir });
  assert.equal(rules.length, 3);
  assert.deepEqual(new Set(rules), new Set([globalRule, repoRule, localRule]));
  assert.equal(mode, 'valer');
  assert.equal(deploy, true);
});

test('loadPolicy uses only global rules and aviso / false defaults without a local policy or repo entry', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'delegate-gravity-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const setup = policyRepo(root, 'setup', 'example-org/setup');
  const repo = policyRepo(root, 'target', 'example-org/unlisted');
  const globalRule = { pattern: 'global/**', level: 'alta' };

  setup.commitJson(globalMapPath, {
    default: [globalRule],
    repos: { 'example-org/other': { rules: [], mode: 'valer', deploy: true } },
  });
  setup.git('push', 'origin', 'main');
  repo.commitJson('fixture.json', {});
  repo.git('push', 'origin', 'main');

  repo.git('rev-parse', '--verify', 'origin/main');

  const { loadPolicy } = await loadGravity();
  const { rules, mode, deploy } = await loadPolicy(repo.dir, { setupDir: setup.dir });
  assert.deepEqual(rules, [globalRule]);
  assert.equal(mode, 'aviso');
  assert.equal(deploy, false);
});
