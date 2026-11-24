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
  ['keeps high legacy risk with a lower level', 'Gravidade: simples\nRisco: alto', 'alta'],
  ['accepts the feminine form of high risk', 'Risco: alta\nGravidade: media', 'alta'],
  ['fails closed for an unknown level', 'Gravidade: critical', 'alta'],
  ['fails closed for a blank level', 'Gravidade: \nObjetivo: docs', 'alta'],
  ['fails closed for an invalid level token', 'Gravidade: simples-extra', 'alta'],
  ['accepts accented media', 'Gravidade: média', 'media'],
  ['accepts a level followed by a reason', 'Gravidade: alta (motivo)', 'alta'],
  ['accepts a bold level label in a list item', '- **Gravidade:** alta (motivo)', 'alta'],
  ['accepts a bold risk label', '**Risco:** alto', 'alta'],
  ['accepts a risk label in a list item', '- Risco: alto', 'alta'],
  ['preserves a simple level in a bold list item', '- **Gravidade:** simples', 'simples'],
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
  ['Migrations/1.sql', 'alta'],
  ['src/Auth/x.ts', 'alta'],
  ['apps/payments/infra/main.tf', 'alta'],
  ['deploy/Dockerfile.prod', 'alta'],
  ['deploy/docker-compose.prod.yml', 'alta'],
  ['.github/CODEOWNERS', 'alta'],
  ['apps/web/.npmrc', 'alta'],
  ['apps/web/middleware.ts', 'alta'],
  ['apps/web/next.config.mjs', 'alta'],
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
  ['./hooks/guard.mjs', 'alta'],
  ['/hooks/guard.mjs', 'alta'],
  ['HOOKS/guard.mjs', 'alta'],
  ['.\\hooks\\.\\guard.mjs', 'alta'],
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

for (const [path, expected] of [
  ['settings.json', 'alta'],
  ['skills/start/SKILL.md', 'alta'],
  ['skills/setup-doctor/doctor.mjs', 'alta'],
  ['memory/qualquer.md', 'media'],
]) {
  test(`valer-gaps: C. the shipped claude-setup rules give ${path} the ${expected} floor`, async () => {
    const { floorLevel } = await loadGravity();
    const { rules } = readGravityMap().repos['DevAlify/claude-setup'];
    assert.equal(floorLevel([path], { rules }), expected);
  });
}

test('reviewer-floor: setup reviewers are alta and mockup designer remains media', async () => {
  const map = readGravityMap();
  const { floorLevel } = await loadGravity();
  const rules = [...map.default, ...map.repos['DevAlify/claude-setup'].rules];
  for (const path of [
    'agents/tech-lead.md',
    'agents/security-reviewer.md',
    'agents/cross-reviewer.md',
    'agents/release-verifier.md',
  ]) {
    assert.equal(floorLevel([path], { rules }), 'alta', path);
  }
  assert.equal(floorLevel(['agents/mockup-designer.md'], { rules }), 'media');
});

for (const [repo, path] of [
  ['DevAlify/claude-setup', '.gitignore'],
  ['DevAlify/claude-context', 'config.json'],
]) {
  test(`valer-gaps: F. the shipped rules give ${repo} ${path} the alta floor`, async () => {
    const map = readGravityMap();
    const { floorLevel } = await loadGravity();
    const rules = [...map.default, ...(map.repos[repo].rules ?? [])];
    assert.equal(floorLevel([path], { rules }), 'alta');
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

for (const [description, declared, floor] of [
  ['an invalid declared level', 'alto', 'simples'],
  ['a missing declared level', undefined, 'simples'],
  ['an invalid floor', 'simples', 'y'],
  ['a missing floor', 'simples', undefined],
  ['two invalid levels', 'x', 'y'],
]) {
  test(`effectiveLevel returns alta for ${description}`, async () => {
    const { effectiveLevel } = await loadGravity();
    assert.equal(effectiveLevel(declared, floor), 'alta');
  });
}

const dependencyPaths = ['package.json', 'package-lock.json', 'pnpm-lock.yaml'];

for (const path of [...dependencyPaths, './app\\PACKAGE.JSON', '/app/./package-lock.json']) {
  test(`requiredGates includes dependencias for a change to ${path}`, async () => {
    const { requiredGates } = await loadGravity();
    assert.ok(requiredGates([path], 'simples', []).includes('dependencias'));
  });
}

for (const path of ['pasta..x/package.json', 'a..b/pnpm-lock.yaml']) {
  test(`dotdot: ${path} is a valid dependency path`, async () => {
    const { floorLevel, requiredGates } = await loadGravity();
    assert.equal(floorLevel([path], { rules: [{ pattern: path, level: 'media' }] }), 'media');
    assert.deepEqual(requiredGates([path], 'media'), ['dependencias']);
  });
}

test('dotdot: a parent segment keeps the high floor and requires both gates', async () => {
  const { effectiveLevel, floorLevel, requiredGates } = await loadGravity();
  const policy = { rules: [{ pattern: '**', level: 'media' }] };
  for (const path of ['../package.json', 'a/../b.txt', 'a\\..\\b.txt']) {
    const level = effectiveLevel('simples', floorLevel([path], policy));
    assert.equal(level, 'alta', path);
    assert.deepEqual(requiredGates([path], 'simples'), ['dependencias', 'seguranca'], path);
  }
});

for (const path of ['', '"infra/caf\\303\\251.tf"']) {
  test(`ambiguous path ${JSON.stringify(path)} requires the high floor and both gates`, async () => {
    const { floorLevel, requiredGates } = await loadGravity();
    assert.deepEqual(
      [floorLevel([path], { rules: [] }), requiredGates([path], 'simples')],
      ['alta', ['dependencias', 'seguranca']],
    );
  });
}

test('requiredGates includes seguranca at alta', async () => {
  const { requiredGates } = await loadGravity();
  assert.ok(requiredGates(['app.js'], 'alta', []).includes('seguranca'));
});

test('requiredGates includes seguranca when the level is missing', async () => {
  const { requiredGates } = await loadGravity();
  assert.ok(requiredGates(['app.js'], undefined).includes('seguranca'));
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

for (const [description, repoPolicy, expected] of [
  ['reads the selected repository levels', { mode: 'valer', v4Levels: ['simples', 'media'] }, ['simples', 'media']],
  ['defaults to an empty list when the repository omits the field', { mode: 'valer' }, []],
  ['defaults to an empty list when the repository is unlisted', undefined, []],
]) {
  test(`V4 contract: loadPolicy ${description}`, async (t) => {
    const root = mkdtempSync(join(tmpdir(), 'delegate-gravity-test-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const setup = policyRepo(root, 'setup', 'example-org/setup');
    const identity = 'example-org/target';
    const repo = policyRepo(root, 'target', identity);
    setup.commitJson(globalMapPath, {
      default: [],
      repos: {
        'example-org/other': { mode: 'valer', v4Levels: ['media'] },
        ...(repoPolicy ? { [identity]: repoPolicy } : {}),
      },
    });
    setup.git('push', 'origin', 'main');
    repo.commitJson('fixture.json', {});
    repo.git('push', 'origin', 'main');

    const { loadPolicy } = await loadGravity();
    assert.deepEqual(loadPolicy(repo.dir, { setupDir: setup.dir }).v4Levels, expected);
  });
}

for (const [description, flag, expected] of [
  ['reads requireV4 enabled for the selected repository', { requireV4: true }, true],
  ['reads requireV4 disabled for the selected repository', { requireV4: false }, false],
  ['defaults requireV4 to false when the selected repository omits it', {}, false],
]) {
  test(`V4 contract: loadPolicy ${description}`, async (t) => {
    const root = mkdtempSync(join(tmpdir(), 'delegate-gravity-test-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const setup = policyRepo(root, 'setup', 'example-org/setup');
    const identity = 'example-org/target';
    const repo = policyRepo(root, 'target', identity);
    setup.commitJson(globalMapPath, {
      default: [],
      repos: {
        'example-org/other': { mode: 'valer', requireV4: !expected },
        [identity]: { mode: 'valer', v4Levels: ['media'], ...flag },
      },
    });
    setup.git('push', 'origin', 'main');
    repo.commitJson('fixture.json', {});
    repo.git('push', 'origin', 'main');

    const { loadPolicy } = await loadGravity();
    const { mode, v4Levels, requireV4 } = loadPolicy(repo.dir, { setupDir: setup.dir });
    assert.deepEqual({ mode, v4Levels, requireV4 }, {
      mode: 'valer', v4Levels: ['media'], requireV4: expected,
    });
  });
}

for (const requireV4 of ['true', 1, null]) {
  test(`V4 acceptance: loadPolicy rejects requireV4=${JSON.stringify(requireV4)}`, async (t) => {
    const root = mkdtempSync(join(tmpdir(), 'delegate-gravity-test-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const setup = policyRepo(root, 'setup', 'example-org/setup');
    const identity = 'example-org/target';
    const repo = policyRepo(root, 'target', identity);
    setup.commitJson(globalMapPath, {
      default: [],
      repos: { [identity]: { mode: 'valer', requireV4 } },
    });
    setup.git('push', 'origin', 'main');
    repo.commitJson('fixture.json', {});
    repo.git('push', 'origin', 'main');

    const { loadPolicy } = await loadGravity();
    assert.throws(() => loadPolicy(repo.dir, { setupDir: setup.dir }), (error) => {
      assert.ok(error.message.includes(identity), error.message);
      assert.match(error.message, /\brequireV4\b/);
      return true;
    });
  });
}

for (const [field, invalid, valid, expected] of [
  ['mode', 'VALER', {}, 'aviso'],
  ['mode', 'valer ', {}, 'aviso'],
  ['mode', 1, {}, 'aviso'],
  ['mode', null, {}, 'aviso'],
  ['v4Levels', 'simples', {}, []],
  ['v4Levels', ['simples', 3], { v4Levels: [] }, []],
  ['v4Levels', ['urgente'], { v4Levels: ['simples'] }, ['simples']],
  ['v4Levels', ['alta'], { v4Levels: ['media'] }, ['media']],
  ['v4Levels', null, { v4Levels: ['simples', 'media'] }, ['simples', 'media']],
]) {
  test(`valer-hardening policy: loadPolicy rejects ${field}=${JSON.stringify(invalid)}`, async (t) => {
    const root = mkdtempSync(join(tmpdir(), 'delegate-gravity-test-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const setup = policyRepo(root, 'setup', 'example-org/setup');
    const identity = 'example-org/target';
    const repo = policyRepo(root, 'target', identity);
    repo.commitJson('fixture.json', {});
    repo.git('push', 'origin', 'main');
    const publish = (entry) => {
      setup.commitJson(globalMapPath, { default: [], repos: { [identity]: entry } });
      setup.git('push', 'origin', 'main');
    };
    const { loadPolicy } = await loadGravity();
    const load = () => loadPolicy(repo.dir, { setupDir: setup.dir });

    publish(valid);
    assert.deepEqual(load()[field], expected);

    publish({ [field]: invalid });
    const message = field === 'mode'
      ? /^Invalid mode in gravity policy for example-org\/target:/
      : /\bv4Levels\b/;
    assert.throws(load, message);
  });
}

for (const [subject, validRepos, invalidValues, invalidRepos, message] of [
  [
    'repository entry',
    { 'example-org/other': { mode: 'valer', v4Levels: ['simples'], requireV4: true } },
    ['valer', 5, [], true, null],
    (identity, value) => ({ [identity]: value }),
    /example-org\/target/,
  ],
  ['repos', undefined, ['x', [], 5, null], (_identity, value) => value, /\brepos\b/],
]) {
  for (const invalid of invalidValues) {
    test(`valer-hardening sec: loadPolicy rejects ${subject}=${JSON.stringify(invalid)}`, async (t) => {
      const root = mkdtempSync(join(tmpdir(), 'delegate-gravity-test-'));
      t.after(() => rmSync(root, { recursive: true, force: true }));
      const identity = 'example-org/target';
      const setup = policyRepo(root, 'setup', 'example-org/setup');
      const repo = policyRepo(root, 'target', identity);
      repo.commitJson('fixture.json', {});
      repo.git('push', 'origin', 'main');
      const publish = (repos) => {
        setup.commitJson(globalMapPath, { default: [], repos });
        setup.git('push', 'origin', 'main');
      };
      const { loadPolicy } = await loadGravity();
      const load = () => loadPolicy(repo.dir, { setupDir: setup.dir });

      publish(validRepos);
      const { mode, v4Levels, requireV4 } = load();
      assert.deepEqual({ mode, v4Levels, requireV4 }, { mode: 'aviso', v4Levels: [], requireV4: false });

      publish(invalidRepos(identity, invalid));
      assert.throws(load, message);
    });
  }
}

test('loadPolicy matches repo identity regardless of case', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'delegate-gravity-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const setup = policyRepo(root, 'setup', 'example-org/setup');
  const repo = policyRepo(root, 'target', 'Example-Org/Target');
  repo.git('remote', 'set-url', 'origin', 'git@github.com:Example-Org/Target.git');
  const rule = { pattern: 'repo/**', level: 'alta' };
  setup.commitJson(globalMapPath, {
    default: [],
    repos: { 'example-org/target': { rules: [rule], mode: 'valer', deploy: true } },
  });
  setup.git('push', 'origin', 'main');
  repo.commitJson('fixture.json', {});
  repo.git('push', 'origin', 'main');

  const { loadPolicy } = await loadGravity();
  const { rules, mode, deploy } = loadPolicy(repo.dir, { setupDir: setup.dir });
  assert.deepEqual({ rules, mode, deploy }, { rules: [rule], mode: 'valer', deploy: true });
});

test('loadPolicy rejects an origin URL without an owner', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'delegate-gravity-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const setup = policyRepo(root, 'setup', 'example-org/setup');
  const repo = policyRepo(root, 'target', 'target');
  setup.commitJson(globalMapPath, { default: [] });
  setup.git('push', 'origin', 'main');
  repo.commitJson('fixture.json', {});
  repo.git('push', 'origin', 'main');

  const { loadPolicy } = await loadGravity();
  assert.throws(() => loadPolicy(repo.dir, { setupDir: setup.dir }), /repository identity/i);
});

test('loadPolicy rejects invalid levels from each policy source', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'delegate-gravity-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const setup = policyRepo(root, 'setup', 'example-org/setup');
  const identity = 'example-org/target';
  const repo = policyRepo(root, 'target', identity);
  const invalidRule = { pattern: 'auth/**', level: 'invalid' };
  const { loadPolicy } = await loadGravity();

  for (const [source, global, localRules] of [
    ['default', { default: [invalidRule] }, []],
    ['repo', { default: [], repos: { [identity]: { rules: [invalidRule] } } }, []],
    ['local', { default: [] }, [invalidRule]],
  ]) {
    await t.test(source, () => {
      setup.commitJson(globalMapPath, global);
      setup.git('push', 'origin', 'main');
      repo.commitJson(localPolicyPath, {
        rules: [{ pattern: `${source}/**`, level: 'media' }, ...localRules],
      });
      repo.git('push', 'origin', 'main');
      assert.throws(() => loadPolicy(repo.dir, { setupDir: setup.dir }), /invalid.*level/i);
    });
  }
});

test('loadPolicy uses the remote-tracking refs when local origin/main branches exist', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'delegate-gravity-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const setup = policyRepo(root, 'setup', 'example-org/setup');
  const repo = policyRepo(root, 'target', 'example-org/target');
  const globalRule = { pattern: 'global/**', level: 'alta' };
  setup.commitJson(globalMapPath, { default: [globalRule] });
  setup.git('push', 'origin', 'main');
  setup.commitJson(globalMapPath, { default: [] });
  setup.git('branch', 'origin/main');

  repo.commitJson('fixture.json', {});
  repo.git('push', 'origin', 'main');
  repo.commitJson(localPolicyPath, { rules: [{ pattern: 'local/**', level: 'alta' }] });
  repo.git('branch', 'origin/main');

  const { loadPolicy } = await loadGravity();
  assert.deepEqual(loadPolicy(repo.dir, { setupDir: setup.dir }).rules, [globalRule]);
});

test('loadPolicy ignores Git environment overrides from its parent process', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'delegate-gravity-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const setup = policyRepo(root, 'setup', 'example-org/setup');
  const repo = policyRepo(root, 'target', 'example-org/target');
  setup.commitJson(globalMapPath, { default: [] });
  setup.git('push', 'origin', 'main');
  repo.commitJson('fixture.json', {});
  repo.git('push', 'origin', 'main');

  const { loadPolicy } = await loadGravity();
  const keys = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE'];
  const previous = keys.map((key) => process.env[key]);
  try {
    for (const key of keys) process.env[key] = join(root, key);
    assert.deepEqual(loadPolicy(repo.dir, { setupDir: setup.dir }).rules, []);
  } finally {
    for (const [index, key] of keys.entries()) {
      if (previous[index] === undefined) delete process.env[key];
      else process.env[key] = previous[index];
    }
  }
});
