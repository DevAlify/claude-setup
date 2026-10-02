#!/usr/bin/env node
// Mirrors our Claude setup into Codex: the agents used by roles.json (md -> toml)
// and the skills Codex does not ship (design, humanizer, graphify). Run again after any agent or skill change.
import { readFileSync, writeFileSync, mkdirSync, cpSync, realpathSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const SKILLS = ['design-taste-frontend', 'high-end-visual-design', 'redesign-existing-projects', 'humanizer', 'graphify'];

export function parseAgent(md) {
  const match = md.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) throw new Error('agent file has no frontmatter');
  const field = key => match[1].match(new RegExp(`^${key}:\\s*(.+)$`, 'm'))?.[1].trim();
  const name = field('name'), description = field('description');
  if (!name || !description) throw new Error('agent frontmatter needs name and description');
  return { name, description, body: match[2].trim() };
}

export function agentToToml({ name, description, body }) {
  if (body.includes("'''")) throw new Error(`agent ${name}: body cannot contain ''' (TOML literal string)`);
  return `name = ${JSON.stringify(name)}\ndescription = ${JSON.stringify(description)}\ndeveloper_instructions = '''\n${body}\n'''\n`;
}

export function sync({ claudeHome = join(homedir(), '.claude'), codexHome = join(homedir(), '.codex') } = {}) {
  const roles = JSON.parse(readFileSync(join(HERE, 'roles.json'), 'utf8'));
  const agents = [...new Set(Object.values(roles).filter(r => r.executor === 'codex' && r.agent).map(r => r.agent))];
  mkdirSync(join(codexHome, 'agents'), { recursive: true });
  for (const name of agents) {
    const md = readFileSync(join(claudeHome, 'agents', `${name}.md`), 'utf8');
    writeFileSync(join(codexHome, 'agents', `${name}.toml`), agentToToml(parseAgent(md)));
  }
  for (const skill of SKILLS)
    cpSync(join(claudeHome, 'skills', skill), join(codexHome, 'skills', skill), { recursive: true, force: true });
  return { agents, skills: SKILLS };
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  console.log(JSON.stringify(sync(), null, 2));
}
