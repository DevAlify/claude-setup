import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as synchronizer from '../sync-codex.mjs';
const { parseAgent, agentToToml, sync, SKILLS } = synchronizer;

const MD = '---\nname: backend-engineer\ndescription: Faz "backend" bem\ntools: Read\nmodel: sonnet\n---\n\nCorpo do agente.\n';
const VALID_MD = MD.replace('model: sonnet', 'model: sonnet\neffort: medium\nmaxTurns: 10') +
  '\n## Missão\n## Entradas\n## Processo\n## Barra de qualidade\n## Saída\n## Limites\n## Retorno\n';

function setEnv(t, key, value) {
  const previous = process.env[key];
  process.env[key] = value;
  t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
}

function fixture(t, roles = { backend: { executor: 'codex', agent: 'backend-engineer', skills: [] } }) {
  const base = mkdtempSync(join(tmpdir(), 'sync-v2-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const claudeHome = join(base, 'claude'), codexHome = join(base, 'codex');
  for (const folder of ['agents', 'memory']) mkdirSync(join(claudeHome, folder), { recursive: true });
  writeFileSync(join(claudeHome, 'agents', 'backend-engineer.md'), VALID_MD);
  writeFileSync(join(claudeHome, 'CLAUDE.md'), '# Rules');
  writeFileSync(join(claudeHome, 'memory', 'MEMORY.md'), '# Memory');
  for (const skill of SKILLS) {
    mkdirSync(join(claudeHome, 'skills', skill), { recursive: true });
    writeFileSync(join(claudeHome, 'skills', skill, 'SKILL.md'), '# Skill');
  }
  const rolesPath = join(base, 'roles.json');
  writeFileSync(rolesPath, JSON.stringify(roles));
  setEnv(t, 'SYNC_CODEX_SKIP_SKILL_CHECK', '0');
  return { claudeHome, codexHome, rolesPath };
}

test('validateAgent accepts the V2 template and supported model and effort values', () => {
  assert.equal(typeof synchronizer.validateAgent, 'function');
  for (const model of ['haiku', 'sonnet', 'opus', 'fable'])
    for (const effort of ['low', 'medium', 'high', 'xhigh', 'max'])
      assert.deepEqual(synchronizer.validateAgent(VALID_MD.replace('sonnet', model).replace('medium', effort)), []);
});

for (const field of ['name', 'description', 'tools', 'model', 'effort', 'maxTurns']) {
  for (const replacement of ['', `${field}:\n`, `${field}: ""\n`]) {
    test(`validateAgent rejects missing or empty ${field}: ${JSON.stringify(replacement)}`, () => {
      assert.equal(typeof synchronizer.validateAgent, 'function');
      assert.ok(synchronizer.validateAgent(VALID_MD.replace(new RegExp(`^${field}:.*\\n`, 'm'), replacement)).some(p => p.includes(field)));
    });
  }
}

for (const [field, value] of [['model', 'sol'], ['effort', 'normal'], ['maxTurns', '0'], ['maxTurns', '-1'], ['maxTurns', '1.5'], ['maxTurns', 'many']]) {
  test(`validateAgent rejects invalid ${field}: ${value}`, () => {
    assert.equal(typeof synchronizer.validateAgent, 'function');
    assert.ok(synchronizer.validateAgent(VALID_MD.replace(new RegExp(`^${field}:.*$`, 'm'), `${field}: ${value}`)).some(p => p.includes(field)));
  });
}

test('validateAgent rejects missing frontmatter', () => {
  assert.equal(typeof synchronizer.validateAgent, 'function');
  assert.ok(synchronizer.validateAgent('## Missão').length > 0);
});

for (const heading of ['Missão', 'Entradas', 'Processo', 'Barra de qualidade', 'Saída', 'Limites', 'Retorno']) {
  test(`validateAgent requires level two heading ${heading}`, () => {
    assert.equal(typeof synchronizer.validateAgent, 'function');
    assert.ok(synchronizer.validateAgent(VALID_MD.replace(`## ${heading}\n`, `### ${heading}\n`)).some(p => p.includes(heading)));
  });
}

test('validateAgent rejects headings out of order', () => {
  assert.equal(typeof synchronizer.validateAgent, 'function');
  assert.ok(synchronizer.validateAgent(VALID_MD.replace('## Missão\n## Entradas', '## Entradas\n## Missão')).length > 0);
});

test('validateAgent ignores headings inside fenced code blocks', () => {
  assert.equal(typeof synchronizer.validateAgent, 'function');
  assert.ok(synchronizer.validateAgent(VALID_MD.replace('## Entradas', '```markdown\n## Entradas\n```')).some(p => p.includes('Entradas')));
  assert.deepEqual(synchronizer.validateAgent(VALID_MD + '\n```\n## Retorno\n## Missão\n```\n'), []);
});

test('sync reports all invalid agents and leaves Codex untouched', t => {
  const options = fixture(t, { one: { executor: 'codex', agent: 'backend-engineer' }, two: { executor: 'codex', agent: 'other' } });
  writeFileSync(join(options.claudeHome, 'agents', 'backend-engineer.md'), MD);
  writeFileSync(join(options.claudeHome, 'agents', 'other.md'), 'invalid');
  mkdirSync(options.codexHome);
  writeFileSync(join(options.codexHome, 'AGENTS.md'), 'unchanged');
  assert.throws(() => sync(options), error => {
    for (const text of ['backend-engineer.md', 'other.md', 'effort', 'maxTurns', 'Missão']) assert.ok(error.message.includes(text));
    return true;
  });
  assert.equal(readFileSync(join(options.codexHome, 'AGENTS.md'), 'utf8'), 'unchanged');
  assert.equal(existsSync(join(options.codexHome, 'agents')), false);
});

test('sync removes marked orphans, preserves unmarked files and reports removal', t => {
  const options = fixture(t);
  mkdirSync(join(options.codexHome, 'agents'), { recursive: true });
  for (const [name, body] of [['old.toml', '# generated-by: sync-codex\r\nname = "old"'], ['manual.toml', '# Manual'], ['later.toml', '\n# generated-by: sync-codex'], ['notes.md', '# generated-by: sync-codex\n']])
    writeFileSync(join(options.codexHome, 'agents', name), body);
  const log = t.mock.method(console, 'log');
  sync(options);
  assert.equal(existsSync(join(options.codexHome, 'agents', 'old.toml')), false);
  for (const name of ['manual.toml', 'later.toml', 'notes.md', 'backend-engineer.toml']) assert.ok(existsSync(join(options.codexHome, 'agents', name)));
  assert.ok(log.mock.calls.some(call => call.arguments.join(' ').includes('old.toml')));
});

test('sync rejects missing skills with role and skill names', t => {
  const options = fixture(t, { backend: { executor: 'codex', skills: ['missing-one', 'missing-two'] } });
  assert.throws(() => sync(options), error => ['backend', 'missing-one', 'missing-two'].every(text => error.message.includes(text)));
});

test('sync bootstraps a clean Codex with referenced skills copied from Claude', t => {
  const options = fixture(t, { mockup: { executor: 'codex', skills: ['high-end-visual-design', 'design-taste-frontend'] } });
  assert.equal(existsSync(options.codexHome), false);
  assert.doesNotThrow(() => sync(options));
  for (const skill of ['high-end-visual-design', 'design-taste-frontend'])
    assert.equal(readFileSync(join(options.codexHome, 'skills', skill, 'SKILL.md'), 'utf8'), '# Skill');
});

for (const missing of ['folder', 'SKILL.md']) {
  test(`sync rejects a referenced copied skill with no Claude ${missing} before writing to Codex`, t => {
    const options = fixture(t, { mockup: { executor: 'codex', skills: ['high-end-visual-design'] } });
    const skillPath = join(options.claudeHome, 'skills', 'high-end-visual-design');
    rmSync(missing === 'folder' ? skillPath : join(skillPath, 'SKILL.md'), { recursive: true });
    assert.throws(() => sync(options), /mockup.*high-end-visual-design/);
    assert.equal(existsSync(options.codexHome), false);
  });
}

test('sync does not accept a Claude skill that is not scheduled for copying', t => {
  const options = fixture(t, { backend: { executor: 'codex', skills: ['claude-only'] } });
  mkdirSync(join(options.claudeHome, 'skills', 'claude-only'));
  writeFileSync(join(options.claudeHome, 'skills', 'claude-only', 'SKILL.md'), '# Skill');
  assert.throws(() => sync(options), /backend.*claude-only/);
  assert.equal(existsSync(options.codexHome), false);
});

test('sync finds skills recursively in plugin skills directories', t => {
  const options = fixture(t, { backend: { executor: 'codex', skills: ['plugin-skill', 'local-skill'] } });
  for (const folder of [join(options.codexHome, 'plugins', 'cache', 'provider', 'package', '1.0', 'skills', 'plugin-skill'), join(options.codexHome, 'skills', 'local-skill')]) {
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'SKILL.md'), '# Skill');
  }
  assert.doesNotThrow(() => sync(options));
});

test('sync requires SKILL.md and a skills parent directory', t => {
  const options = fixture(t, { backend: { executor: 'codex', skills: ['incomplete'] } });
  mkdirSync(join(options.codexHome, 'skills', 'incomplete'), { recursive: true });
  const wrongParent = join(options.codexHome, 'plugins', 'package', 'incomplete');
  mkdirSync(wrongParent, { recursive: true });
  writeFileSync(join(wrongParent, 'SKILL.md'), '# Wrong location');
  assert.throws(() => sync(options), /incomplete/);
});

test('sync ignores _routing and Claude roles', t => {
  const options = fixture(t, { _routing: { executor: 'codex', agent: 'missing', skills: ['missing'] }, claude: { executor: 'claude', skills: ['missing'] } });
  assert.deepEqual(sync(options).agents, []);
});

test('SYNC_CODEX_SKIP_SKILL_CHECK=1 bypasses skill checks', t => {
  const options = fixture(t, { backend: { executor: 'codex', skills: ['missing'] } });
  setEnv(t, 'SYNC_CODEX_SKIP_SKILL_CHECK', '1');
  assert.doesNotThrow(() => sync(options));
});

test('sync does not descend into on-demand agents', t => {
  const options = fixture(t);
  mkdirSync(join(options.claudeHome, 'agents', 'on-demand'));
  writeFileSync(join(options.claudeHome, 'agents', 'on-demand', 'invalid.md'), 'invalid');
  assert.deepEqual(sync(options).agents, ['backend-engineer']);
});

test('sync converts on-demand agents of codex roles and of roles with a codex equivalent, only those cited', t => {
  const options = fixture(t, {
    backend: { executor: 'codex', agent: 'backend-engineer', skills: [] },
    ai: { executor: 'codex', agent: 'ai-engineer', skills: [] },
    seo: { executor: 'claude', agent: 'seo-i18n-reviewer', codex: { model: 'm', effort: 'low' } },
  });
  mkdirSync(join(options.claudeHome, 'agents', 'on-demand'));
  for (const name of ['ai-engineer', 'seo-i18n-reviewer', 'uncited'])
    writeFileSync(join(options.claudeHome, 'agents', 'on-demand', `${name}.md`), VALID_MD.replace('backend-engineer', name));
  assert.deepEqual(sync(options).agents.sort(), ['ai-engineer', 'backend-engineer', 'seo-i18n-reviewer']);
  for (const name of ['ai-engineer', 'seo-i18n-reviewer']) assert.ok(existsSync(join(options.codexHome, 'agents', `${name}.toml`)));
  assert.ok(!existsSync(join(options.codexHome, 'agents', 'uncited.toml')));
});

test('sync fails with both searched paths for a missing agent and writes nothing', t => {
  const options = fixture(t, {
    backend: { executor: 'codex', agent: 'backend-engineer', skills: [] },
    ai: { executor: 'codex', agent: 'ai-engineer', skills: [] },
  });
  assert.throws(() => sync(options), error =>
    error.message.includes(join(options.claudeHome, 'agents', 'ai-engineer.md')) &&
    error.message.includes(join(options.claudeHome, 'agents', 'on-demand', 'ai-engineer.md')));
  assert.ok(!existsSync(options.codexHome));
});

test('CLI exits with code 1 on validation failure without writing to Codex', t => {
  const options = fixture(t);
  writeFileSync(join(options.claudeHome, 'agents', 'backend-engineer.md'), MD);
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('../sync-codex.mjs', import.meta.url))], {
    encoding: 'utf8', env: { ...process.env, CLAUDE_HOME: options.claudeHome, CODEX_HOME: options.codexHome, SYNC_CODEX_ROLES_PATH: options.rolesPath },
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /backend-engineer.md/);
  assert.equal(existsSync(options.codexHome), false);
});

test('parseAgent reads name, description and body', () => {
  assert.deepEqual(parseAgent(MD), { name: 'backend-engineer', description: 'Faz "backend" bem', body: 'Corpo do agente.' });
});

test('parseAgent rejects files without frontmatter or required fields', () => {
  assert.throws(() => parseAgent('no frontmatter'), /no frontmatter/);
  assert.throws(() => parseAgent('---\nname: x\n---\nbody'), /needs name and description/);
});

test('agentToToml writes the three required Codex keys', () => {
  assert.equal(agentToToml(parseAgent(MD)),
    '# generated-by: sync-codex\nname = "backend-engineer"\ndescription = "Faz \\"backend\\" bem"\ndeveloper_instructions = \'\'\'\nCorpo do agente.\n\'\'\'\n');
});

test("agentToToml refuses a body that would break the TOML literal", () => {
  assert.throws(() => agentToToml({ name: 'x', description: 'd', body: "a ''' b" }), /cannot contain '''/);
});

test('sync writes agents, skills and company instructions with live memory and an absolute fallback index', t => {
  const base = mkdtempSync(join(tmpdir(), 'sync-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const claudeHome = join(base, 'claude'), codexHome = join(base, 'codex');
  mkdirSync(join(claudeHome, 'agents'), { recursive: true });
  for (const name of ['backend-engineer', 'frontend-implementer', 'cross-reviewer'])
    writeFileSync(join(claudeHome, 'agents', `${name}.md`), VALID_MD.replace('backend-engineer', name));
  const rolesPath = join(base, 'roles.json');
  writeFileSync(rolesPath, JSON.stringify(Object.fromEntries(['backend-engineer', 'frontend-implementer', 'cross-reviewer'].map(agent => [agent, { executor: 'codex', agent }]))));
  setEnv(t, 'SYNC_CODEX_SKIP_SKILL_CHECK', '0');
  for (const skill of SKILLS) {
    mkdirSync(join(claudeHome, 'skills', skill), { recursive: true });
    writeFileSync(join(claudeHome, 'skills', skill, 'SKILL.md'), `# ${skill}`);
  }
  mkdirSync(join(claudeHome, 'memory'), { recursive: true });
  const instructions = '# Regras\nClaude orquestra. Leia `~/.claude/skills/delegate/SKILL.md`.\n\n@~/.claude/memory/MEMORY.md\n@~/.claude/extra.md\n\n## Final\nTexto preservado.\n';
  writeFileSync(join(claudeHome, 'CLAUDE.md'), instructions);
  writeFileSync(join(claudeHome, 'memory', 'MEMORY.md'), '# Índice\n- [Reserva](feedback-reserva.md)\n- [Fonte](https://example.com/memory)\n');
  const result = sync({ claudeHome, codexHome, rolesPath });
  assert.deepEqual(result.agents.sort(), ['backend-engineer', 'cross-reviewer', 'frontend-implementer']);
  assert.match(readFileSync(join(codexHome, 'agents', 'frontend-implementer.toml'), 'utf8'), /^# generated-by: sync-codex\nname = "frontend-implementer"/);
  for (const skill of SKILLS) assert.ok(existsSync(join(codexHome, 'skills', skill, 'SKILL.md')));
  assert.ok(existsSync(join(codexHome, 'AGENTS.md')));
  const agents = readFileSync(join(codexHome, 'AGENTS.md'), 'utf8');
  const memoryHome = join(claudeHome, 'memory').replaceAll('\\', '/');
  assert.match(agents, /gerado.*sync-codex/);
  assert.match(agents, /editar à mão.*perde/);
  assert.match(agents, /## Memória\n/);
  assert.ok(agents.includes(`${memoryHome}/MEMORY.md`));
  assert.ok(agents.includes(`${join(claudeHome, 'context', 'memory').replaceAll('\\', '/')}`));
  assert.match(agents, /Fato de empresa.*contexto local/);
  assert.match(agents, /início de cada tarefa/);
  assert.match(agents, /frontmatter.*name.*description.*metadata\.type/);
  assert.match(agents, /linha no índice/);
  assert.ok(agents.includes(`[Reserva](${memoryHome}/feedback-reserva.md)`));
  assert.ok(agents.includes('[Fonte](https://example.com/memory)'));
  assert.doesNotMatch(agents, /^@/m);
  assert.doesNotMatch(agents, /~\/\.Codex/);
  assert.ok(agents.includes('# Regras\nClaude orquestra. Leia `~/.claude/skills/delegate/SKILL.md`.\n'));
  assert.ok(agents.endsWith('\n## Final\nTexto preservado.\n'));
  writeFileSync(join(claudeHome, 'memory', 'MEMORY.md'), '# Índice atualizado\n');
  sync({ claudeHome, codexHome, rolesPath });
  assert.ok(readFileSync(join(codexHome, 'AGENTS.md'), 'utf8').includes('# Índice atualizado'));
});

test('sync mirrors agents of Codex roles and of Claude roles with a codex equivalent, not Claude-only ones', t => {
  const options = fixture(t, {
    backend: { executor: 'codex', agent: 'backend-engineer', skills: [] },
    debug: { executor: 'claude', agent: 'debugger', codex: { model: 'm', effort: 'high' } },
    pentest: { executor: 'claude', agent: 'pentester', claudeOnly: 'rede' },
  });
  writeFileSync(join(options.claudeHome, 'agents', 'debugger.md'), VALID_MD.replace('backend-engineer', 'debugger'));
  const result = sync(options);
  assert.deepEqual(result.agents.sort(), ['backend-engineer', 'debugger']);
  assert.ok(existsSync(join(options.codexHome, 'agents', 'debugger.toml')));
  assert.ok(!existsSync(join(options.codexHome, 'agents', 'pentester.toml')));
});

test('mockup-fable: C sync checks mockup skills when the Claude role has a Codex equivalent', t => {
  const options = fixture(t, {
    backend: { executor: 'codex', agent: 'backend-engineer', skills: [] },
    debug: { executor: 'claude', agent: 'debugger', codex: { model: 'gpt-6.2-sol', effort: 'high' } },
    mockup: {
      executor: 'claude',
      agent: 'mockup-designer',
      codex: { model: 'gpt-6.2-astra', effort: 'high' },
      skills: ['high-end-visual-design'],
    },
  });
  writeFileSync(join(options.claudeHome, 'agents', 'debugger.md'), VALID_MD.replace('backend-engineer', 'debugger'));
  writeFileSync(join(options.claudeHome, 'agents', 'mockup-designer.md'), VALID_MD.replace('backend-engineer', 'mockup-designer'));
  const skillFile = join(options.claudeHome, 'skills', 'high-end-visual-design', 'SKILL.md');
  rmSync(skillFile);
  assert.throws(() => sync(options), /mockup.*missing Codex skill high-end-visual-design/);
  assert.equal(existsSync(options.codexHome), false);

  writeFileSync(skillFile, '# Skill');
  assert.doesNotThrow(() => sync(options));
  assert.equal(readFileSync(join(options.codexHome, 'skills', 'high-end-visual-design', 'SKILL.md'), 'utf8'), '# Skill');
});
