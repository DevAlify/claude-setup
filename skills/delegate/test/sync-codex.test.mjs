import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseAgent, agentToToml, sync, SKILLS } from '../sync-codex.mjs';

const MD = '---\nname: backend-engineer\ndescription: Faz "backend" bem\ntools: Read\nmodel: sonnet\n---\n\nCorpo do agente.\n';

test('parseAgent reads name, description and body', () => {
  assert.deepEqual(parseAgent(MD), { name: 'backend-engineer', description: 'Faz "backend" bem', body: 'Corpo do agente.' });
});

test('parseAgent rejects files without frontmatter or required fields', () => {
  assert.throws(() => parseAgent('no frontmatter'), /no frontmatter/);
  assert.throws(() => parseAgent('---\nname: x\n---\nbody'), /needs name and description/);
});

test('agentToToml writes the three required Codex keys', () => {
  assert.equal(agentToToml(parseAgent(MD)),
    'name = "backend-engineer"\ndescription = "Faz \\"backend\\" bem"\ndeveloper_instructions = \'\'\'\nCorpo do agente.\n\'\'\'\n');
});

test("agentToToml refuses a body that would break the TOML literal", () => {
  assert.throws(() => agentToToml({ name: 'x', description: 'd', body: "a ''' b" }), /cannot contain '''/);
});

test('sync writes agents, skills and company instructions with live memory and an absolute fallback index', () => {
  const base = mkdtempSync(join(tmpdir(), 'sync-'));
  const claudeHome = join(base, 'claude'), codexHome = join(base, 'codex');
  mkdirSync(join(claudeHome, 'agents'), { recursive: true });
  for (const name of ['backend-engineer', 'frontend-implementer', 'cross-reviewer'])
    writeFileSync(join(claudeHome, 'agents', `${name}.md`), MD.replace('backend-engineer', name));
  for (const skill of SKILLS) {
    mkdirSync(join(claudeHome, 'skills', skill), { recursive: true });
    writeFileSync(join(claudeHome, 'skills', skill, 'SKILL.md'), `# ${skill}`);
  }
  mkdirSync(join(claudeHome, 'memory'), { recursive: true });
  const instructions = '# Regras\nClaude orquestra. Leia `~/.claude/skills/delegate/SKILL.md`.\n\n@~/.claude/memory/MEMORY.md\n@~/.claude/extra.md\n\n## Final\nTexto preservado.\n';
  writeFileSync(join(claudeHome, 'CLAUDE.md'), instructions);
  writeFileSync(join(claudeHome, 'memory', 'MEMORY.md'), '# Índice\n- [Reserva](feedback-reserva.md)\n- [Fonte](https://example.com/memory)\n');
  const result = sync({ claudeHome, codexHome });
  assert.deepEqual(result.agents.sort(), ['backend-engineer', 'cross-reviewer', 'frontend-implementer']);
  assert.match(readFileSync(join(codexHome, 'agents', 'frontend-implementer.toml'), 'utf8'), /^name = "frontend-implementer"/);
  for (const skill of SKILLS) assert.ok(existsSync(join(codexHome, 'skills', skill, 'SKILL.md')));
  assert.ok(existsSync(join(codexHome, 'AGENTS.md')));
  const agents = readFileSync(join(codexHome, 'AGENTS.md'), 'utf8');
  const memoryHome = join(claudeHome, 'memory').replaceAll('\\', '/');
  assert.match(agents, /gerado.*sync-codex/);
  assert.match(agents, /editar à mão.*perde/);
  assert.match(agents, /## Memória da empresa/);
  assert.ok(agents.includes(`${memoryHome}/MEMORY.md`));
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
  sync({ claudeHome, codexHome });
  assert.ok(readFileSync(join(codexHome, 'AGENTS.md'), 'utf8').includes('# Índice atualizado'));
});
