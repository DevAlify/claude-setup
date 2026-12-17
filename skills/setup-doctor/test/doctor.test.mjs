import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check } from '../doctor.mjs';

const DOCTOR = join(dirname(fileURLToPath(import.meta.url)), '..', 'doctor.mjs');
const C = '/h/.claude';
const X = '/h/.codex';
const MARK = '# generated-by: sync-codex\nname = "x"\n';

const RET = 'node "$HOME/.claude/hooks/agent-return.mjs"';
const NUDGE = 'node "$HOME/.claude/hooks/skill-nudge.mjs"';
const settings = over => JSON.stringify({
  model: 'opus',
  hooks: {
    PreToolUse: [{ hooks: [{ command: 'node "$HOME/.claude/hooks/guard.mjs"' }] }],
    SessionStart: [{ hooks: [{ command: NUDGE }] }],
    SubagentStart: [{ hooks: [{ command: RET }] }],
    SubagentStop: [{ hooks: [{ command: RET }] }],
    PostToolUse: [{ matcher: 'Agent|SubagentHandback', hooks: [{ command: RET }] }],
  },
  enabledPlugins: { 'superpowers@superpowers-marketplace': true, 'ponytail@ponytail': true },
  ...over,
});

const baseFiles = () => ({
  [`${C}/CLAUDE.md`]: '', [`${C}/hooks/guard.mjs`]: '', [`${C}/hooks/agent-return.mjs`]: '', [`${C}/hooks/skill-nudge.mjs`]: '', [`${C}/docs/agent-template.md`]: '',
  [`${C}/settings.json`]: settings(),
  [`${C}/hooks/guard.config.json`]: JSON.stringify({ owners: [], accounts: {} }),
  [`${C}/context/config.json`]: JSON.stringify({ accounts: { a: 'DevAlify', b: 'DevAlify' }, ssh: ['prod'] }),
  [`${C}/skills/delegate/roles.json`]: JSON.stringify({
    _routing: { agent: 'nope' },
    spec: { executor: 'claude' },
    backend: { executor: 'codex', agent: 'backend-engineer' },
    review: { executor: 'claude', agent: 'tech-lead' },
  }),
  [`${C}/agents/backend-engineer.md`]: '', [`${C}/agents/on-demand/tech-lead.md`]: '',
  [`${C}/plugins/cache/superpowers-marketplace/x`]: '', [`${C}/plugins/cache/ponytail/x`]: '',
  [`${X}/AGENTS.md`]: '', [`${X}/agents/backend-engineer.toml`]: MARK,
});
const DIRS = [`${C}/plugins/cache/superpowers-marketplace`, `${C}/plugins/cache/ponytail`];
const out = (stdout = '') => ({ status: 0, stdout });

function mk({ files = {}, drop = [], runs = {} } = {}) {
  const fs = { ...baseFiles(), ...files };
  for (const d of drop) delete fs[d];
  const table = {
    'git remote -v': out('claude-setup\thttps://github.com/DevAlify/claude-setup.git (fetch)'),
    'git rev-parse --abbrev-ref HEAD': out('main\n'),
    'git rev-list --count HEAD..origin/main': out('0\n'),
    'node --version': out('v24.1.0\n'), 'git --version': out('git 2\n'), 'gh --version': out('gh 2\n'), 'codex --version': out('codex 1\n'),
    'rtk --version': out('rtk 1.2.0\n'), 'agent-browser --version': out('agent-browser 0.41.2\n'),
    'gh auth token --user DevAlify': out('SECRET'),
    'ssh -G prod': out('user x\nhostname 10.0.0.9\n'),
    ...runs,
  };
  return {
    claudeHome: C, codexHome: X, home: '/h', platform: 'linux',
    run: (cmd, args) => {
      const r = table[`${cmd} ${args.filter(a => a !== '-C' && a !== C).join(' ')}`];
      if (r === 'throw') throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
      return r ?? { status: 1, stdout: '' };
    },
    exists: p => p in fs || DIRS.includes(p) || p === `${X}/agents`,
    read: p => { if (!(p in fs)) throw new Error('ENOENT'); return fs[p]; },
    list: d => Object.keys(fs).filter(k => k.startsWith(`${d}/`) && !k.slice(d.length + 1).includes('/')).map(k => k.slice(d.length + 1)),
  };
}
const item = (items, id) => items.find(i => i.id === id);

test('all fine: every item ok, no fix', () => {
  const items = check(mk());
  assert.equal(items.length, 11);
  for (const i of items) { assert.equal(i.ok, true, `${i.id} ${i.detail}`); assert.equal(i.fix, ''); }
});

const cases = {
  repo: ['repo', mk({ runs: { 'git remote -v': out('origin\thttps://x/other.git') } })],
  'repo-behind': ['repo', mk({ runs: { 'git rev-list --count HEAD..origin/main': out('3\n') } })],
  'repo-branch': ['repo', mk({ runs: { 'git rev-parse --abbrev-ref HEAD': out('feat/x\n') } })],
  files: ['files', mk({ drop: [`${C}/docs/agent-template.md`] })],
  hook: ['hook', mk({ files: { [`${C}/settings.json`]: settings({ hooks: {} }) } })],
  'hook-return': ['hook', mk({ files: { [`${C}/settings.json`]: settings({ hooks: { PreToolUse: [{ hooks: [{ command: 'node "$HOME/.claude/hooks/guard.mjs"' }] }] } }) } })],
  'files-return': ['files', mk({ drop: [`${C}/hooks/agent-return.mjs`] })],
  'files-nudge': ['files', mk({ drop: [`${C}/hooks/skill-nudge.mjs`] })],
  'hook-nudge': ['hook', mk({ files: { [`${C}/settings.json`]: settings({ hooks: { ...JSON.parse(settings()).hooks, SessionStart: [] } }) } })],
  plugins: ['plugins', mk({ files: { [`${C}/settings.json`]: settings({ enabledPlugins: { 'ponytail@ponytail': true } }) } })],
  agents: ['agents', mk({ drop: [`${C}/agents/on-demand/tech-lead.md`] })],
  'codex-agents-md': ['codex', mk({ drop: [`${X}/AGENTS.md`] })],
  'codex-missing': ['codex', mk({ drop: [`${X}/agents/backend-engineer.toml`] })],
  'codex-orphan': ['codex', mk({ files: { [`${X}/agents/old.toml`]: MARK } })],
  tools: ['tools', mk({ runs: { 'codex --version': 'throw' } })],
  'tools-rtk': ['tools', mk({ runs: { 'rtk --version': 'throw' } })],
  'tools-agent-browser': ['tools', mk({ runs: { 'agent-browser --version': { status: 1, stdout: '' } } })],
  'tools-old': ['tools', mk({ runs: { 'node --version': out('v22.1.0') } })],
  gh: ['gh', mk({ runs: { 'gh auth token --user DevAlify': { status: 1, stdout: '' } } })],
  ssh: ['ssh', mk({ runs: { 'ssh -G prod': out('hostname prod\n') } })],
};
for (const [name, [id, env]] of Object.entries(cases)) {
  test(`fails alone: ${name}`, () => {
    const bad = check(env).filter(i => !i.ok);
    assert.deepEqual(bad.map(i => i.id), [id]);
    assert.ok(bad[0].fix.length > 0);
  });
}

test('an agent in agents/product counts as present', () => {
  const roles = JSON.parse(mk().read(`${C}/skills/delegate/roles.json`));
  roles['finance-review'] = { executor: 'claude', agent: 'finance-specialist' };
  const files = { [`${C}/skills/delegate/roles.json`]: JSON.stringify(roles) };
  assert.equal(item(check(mk({ files: { ...files, [`${C}/agents/product/finance-specialist.md`]: '' } })), 'agents').ok, true);
  assert.equal(item(check(mk({ files })), 'agents').ok, false);
});

test('items never leak the gh token or the ssh ip', () => {
  const s = JSON.stringify(check(mk()));
  assert.ok(!s.includes('SECRET') && !s.includes('10.0.0.9'));
});

test('model other than opus is a warning, not a failure', () => {
  const m = item(check(mk({ files: { [`${C}/settings.json`]: settings({ model: 'sonnet' }) } })), 'model');
  assert.equal(m.ok, true);
  assert.equal(m.detail, 'modelo padrão local é sonnet; o repositório usa opus');
});

test('missing external commands do not throw', () => {
  const env = mk();
  env.run = () => { throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' }); };
  const items = check(env);
  for (const id of ['repo', 'tools', 'gh', 'ssh']) assert.equal(item(items, id).ok, false);
});

test('end to end: exit 1 on empty folders, --json prints a list', () => {
  const dir = mkdtempSync(join(tmpdir(), 'doctor-'));
  try {
    const c = join(dir, 'claude'), x = join(dir, 'codex');
    mkdirSync(c); mkdirSync(x);
    const env = { ...process.env, CLAUDE_HOME: c, CODEX_HOME: x };
    const r = spawnSync(process.execPath, [DOCTOR], { env, encoding: 'utf8' });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /FALTA/);
    const j = spawnSync(process.execPath, [DOCTOR, '--json'], { env, encoding: 'utf8' });
    assert.ok(Array.isArray(JSON.parse(j.stdout)));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('without local context the setup is generic: no gh accounts or ssh aliases required', () => {
  const env = mk({ drop: [`${C}/context/config.json`], runs: { 'gh auth token --user DevAlify': { status: 1, stdout: '' } } });
  assert.deepEqual(check(env).filter(i => !i.ok).map(i => i.id), []);
});
