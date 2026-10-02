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

test('sync writes the codex agents from roles.json and copies the design skills', () => {
  const base = mkdtempSync(join(tmpdir(), 'sync-'));
  const claudeHome = join(base, 'claude'), codexHome = join(base, 'codex');
  mkdirSync(join(claudeHome, 'agents'), { recursive: true });
  for (const name of ['backend-engineer', 'frontend-implementer', 'cross-reviewer'])
    writeFileSync(join(claudeHome, 'agents', `${name}.md`), MD.replace('backend-engineer', name));
  for (const skill of SKILLS) {
    mkdirSync(join(claudeHome, 'skills', skill), { recursive: true });
    writeFileSync(join(claudeHome, 'skills', skill, 'SKILL.md'), `# ${skill}`);
  }
  const result = sync({ claudeHome, codexHome });
  assert.deepEqual(result.agents.sort(), ['backend-engineer', 'cross-reviewer', 'frontend-implementer']);
  assert.match(readFileSync(join(codexHome, 'agents', 'frontend-implementer.toml'), 'utf8'), /^name = "frontend-implementer"/);
  for (const skill of SKILLS) assert.ok(existsSync(join(codexHome, 'skills', skill, 'SKILL.md')));
});
