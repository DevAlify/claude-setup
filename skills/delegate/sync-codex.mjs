#!/usr/bin/env node
// Mirrors our Claude setup into Codex: the agents used by roles.json (md -> toml)
// skills Codex does not ship, and company instructions. Run again after any configuration change.
import { readFileSync, writeFileSync, mkdirSync, cpSync, realpathSync } from 'node:fs';
import { join, dirname, resolve, isAbsolute } from 'node:path';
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
  claudeHome = resolve(claudeHome);
  const memoryHome = join(claudeHome, 'memory');
  const memoryPath = join(memoryHome, 'MEMORY.md').replaceAll('\\', '/');
  const memory = readFileSync(memoryPath, 'utf8').replace(/\]\(([^)]+)\)/g, (link, target) =>
    /^(?:[a-z]+:|#)/i.test(target) || isAbsolute(target) ? link : `](${resolve(memoryHome, target).replaceAll('\\', '/')})`);
  const memorySection = `## Memória da empresa\n\nNo início de cada tarefa, ler \`${memoryPath}\` e abrir os arquivos relevantes. Memória nova vai para \`${memoryHome.replaceAll('\\', '/')}\`, no mesmo formato: frontmatter com \`name\`, \`description\` e \`metadata.type\`, e uma linha no índice.\n\n### Índice de reserva\n\n${memory}`;
  const instructions = readFileSync(join(claudeHome, 'CLAUDE.md'), 'utf8')
    .replace(/^@~\/\.claude\/memory\/MEMORY\.md\r?$/gm, () => memorySection.trimEnd())
    .replace(/^@([^\r\n]+)\r?$/gm, (_, path) => `Ler \`${path}\`.`)
    .replace(/~\/\.Codex\b/g, '~/.claude');
  const roles = JSON.parse(readFileSync(join(HERE, 'roles.json'), 'utf8'));
  const agents = [...new Set(Object.values(roles).filter(r => r.executor === 'codex' && r.agent).map(r => r.agent))];
  mkdirSync(join(codexHome, 'agents'), { recursive: true });
  writeFileSync(join(codexHome, 'AGENTS.md'), `<!-- Arquivo gerado pelo sync-codex; editar à mão se perde na próxima sincronização. -->\n\n${instructions}`);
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
