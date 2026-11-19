#!/usr/bin/env node
// Mirrors our Claude setup into Codex: the agents used by roles.json (md -> toml)
// skills Codex does not ship, and company instructions. Run again after any configuration change.
import { readFileSync, writeFileSync, mkdirSync, cpSync, realpathSync, readdirSync, existsSync, statSync, unlinkSync } from 'node:fs';
import { join, dirname, resolve, isAbsolute } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const SKILLS = ['design-taste-frontend', 'high-end-visual-design', 'redesign-existing-projects', 'humanizer', 'graphify'];
const GENERATED_MARKER = '# generated-by: sync-codex';

export function validateAgent(markdown) {
  const problems = [];
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) return ['agent file has no frontmatter'];
  const fields = {};
  for (const key of ['name', 'description', 'tools', 'model', 'effort', 'maxTurns']) {
    const raw = match[1].match(new RegExp(`^${key}:[ \\t]*(.*)$`, 'm'))?.[1].trim();
    fields[key] = raw?.replace(/^(["'])(.*)\1$/, '$2').trim();
    if (!fields[key]) problems.push(`frontmatter needs ${key}`);
  }
  if (fields.model && !['haiku', 'sonnet', 'opus', 'fable'].includes(fields.model))
    problems.push('model must be haiku, sonnet, opus or fable');
  if (fields.effort && !['low', 'medium', 'high', 'xhigh', 'max'].includes(fields.effort))
    problems.push('effort must be low, medium, high, xhigh or max');
  if (fields.maxTurns && (!/^\d+$/.test(fields.maxTurns) || !Number.isSafeInteger(Number(fields.maxTurns)) || Number(fields.maxTurns) <= 0))
    problems.push('maxTurns must be a positive integer');

  const headings = [];
  let fenceLength = 0;
  for (const line of match[2].split(/\r?\n/)) {
    const fence = line.match(/^ {0,3}(`{3,})(.*)$/);
    if (fence) {
      if (!fenceLength) fenceLength = fence[1].length;
      else if (fence[1].length >= fenceLength && !fence[2].trim()) fenceLength = 0;
      continue;
    }
    if (!fenceLength) {
      const heading = line.match(/^ {0,3}##[ \t]+(.+?)[ \t]*#*[ \t]*$/);
      if (heading) headings.push(heading[1]);
    }
  }
  let previous = -1;
  for (const title of ['Missão', 'Entradas', 'Processo', 'Barra de qualidade', 'Saída', 'Limites', 'Retorno']) {
    const index = headings.indexOf(title);
    if (index < 0) problems.push(`missing level 2 heading: ${title}`);
    else if (index <= previous) problems.push(`heading out of order: ${title}`);
    else previous = index;
  }
  return problems;
}

function pluginSkillsDirectories(directory) {
  if (!existsSync(directory)) return [];
  const result = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const path = join(directory, entry.name);
    if (entry.name === 'skills') result.push(path);
    result.push(...pluginSkillsDirectories(path));
  }
  return result;
}

function hasSkill(directory, skill) {
  const path = join(directory, skill);
  return existsSync(path) && statSync(path).isDirectory() &&
    existsSync(join(path, 'SKILL.md')) && statSync(join(path, 'SKILL.md')).isFile();
}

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
  return `${GENERATED_MARKER}\nname = ${JSON.stringify(name)}\ndescription = ${JSON.stringify(description)}\ndeveloper_instructions = '''\n${body}\n'''\n`;
}

export function sync({
  claudeHome = process.env.CLAUDE_HOME || join(homedir(), '.claude'),
  codexHome = process.env.CODEX_HOME || join(homedir(), '.codex'),
  rolesPath = process.env.SYNC_CODEX_ROLES_PATH || join(HERE, 'roles.json'),
} = {}) {
  claudeHome = resolve(claudeHome);
  const all = Object.entries(JSON.parse(readFileSync(rolesPath, 'utf8'))).filter(([name]) => !name.startsWith('_'));
  const roles = all.filter(([, role]) => role?.executor === 'codex'); // skills are checked only for these
  // Agents mirrored to Codex: Codex executors plus Claude roles with a Codex equivalent.
  const agents = [...new Set(all.filter(([, role]) => role?.executor === 'codex' || role?.codex).filter(([, role]) => role.agent).map(([, role]) => role.agent))];
  const problems = [];
  const converted = new Map();
  for (const name of agents) {
    const candidates = [join(claudeHome, 'agents', `${name}.md`), join(claudeHome, 'agents', 'on-demand', `${name}.md`)];
    const path = candidates.find(candidate => existsSync(candidate)) ?? candidates.join(' or ');
    try {
      const md = readFileSync(path, 'utf8');
      const errors = validateAgent(md);
      if (errors.length) problems.push(...errors.map(error => `${path}: ${error}`));
      else converted.set(name, agentToToml(parseAgent(md)));
    } catch (error) {
      problems.push(`${path}: ${error.message}`);
    }
  }
  if (problems.length) throw new Error(problems.join('\n'));
  if (process.env.SYNC_CODEX_SKIP_SKILL_CHECK !== '1') {
    const directories = [join(codexHome, 'skills'), ...pluginSkillsDirectories(join(codexHome, 'plugins'))];
    for (const [name, role] of roles) {
      for (const skill of role.skills || []) {
        const willCopy = SKILLS.includes(skill) && hasSkill(join(claudeHome, 'skills'), skill);
        if (!willCopy && !directories.some(directory => hasSkill(directory, skill)))
          problems.push(`role ${name}: missing Codex skill ${skill}`);
      }
    }
    if (problems.length) throw new Error(problems.join('\n'));
  }
  const memoryHome = join(claudeHome, 'memory');
  const memoryPath = join(memoryHome, 'MEMORY.md').replaceAll('\\', '/');
  const memory = readFileSync(memoryPath, 'utf8').replace(/\]\(([^)]+)\)/g, (link, target) =>
    /^(?:[a-z]+:|#)/i.test(target) || isAbsolute(target) ? link : `](${resolve(memoryHome, target).replaceAll('\\', '/')})`);
  const contextMemoryHome = join(claudeHome, 'context', 'memory').replaceAll('\\', '/');
  const memorySection = `## Memória\n\nPreferência de como trabalhar (vale em qualquer empresa ou projeto) fica no setup, em \`${memoryHome.replaceAll('\\', '/')}\`. Fato de empresa, infra, contas ou projeto fica no contexto local, em \`${contextMemoryHome}\` (a pasta pode não existir). No início de cada tarefa, ler \`${memoryPath}\`, abrir os arquivos relevantes e, quando existir, ler também o índice do contexto local. Memória nova segue a mesma divisão, no mesmo formato: frontmatter com \`name\`, \`description\` e \`metadata.type\`, e uma linha no índice da pasta dela.\n\n### Índice de reserva (preferências)\n\n${memory}`;
  const instructions = readFileSync(join(claudeHome, 'CLAUDE.md'), 'utf8')
    .replace(/^@~\/\.claude\/memory\/MEMORY\.md\r?$/gm, () => memorySection.trimEnd())
    .replace(/^@([^\r\n]+)\r?$/gm, (_, path) => `Ler \`${path}\`, quando existir.`)
    .replace(/~\/\.Codex\b/g, '~/.claude');
  mkdirSync(join(codexHome, 'agents'), { recursive: true });
  writeFileSync(join(codexHome, 'AGENTS.md'), `<!-- Arquivo gerado pelo sync-codex; editar à mão se perde na próxima sincronização. -->\n\n${instructions}`);
  for (const name of agents) {
    writeFileSync(join(codexHome, 'agents', `${name}.toml`), converted.get(name));
  }
  for (const skill of SKILLS)
    cpSync(join(claudeHome, 'skills', skill), join(codexHome, 'skills', skill), { recursive: true, force: true });
  const expected = new Set(agents.map(name => `${name}.toml`));
  for (const entry of readdirSync(join(codexHome, 'agents'), { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.toml') || expected.has(entry.name)) continue;
    const path = join(codexHome, 'agents', entry.name);
    if (readFileSync(path, 'utf8').split(/\r?\n/, 1)[0] !== GENERATED_MARKER) continue;
    unlinkSync(path);
    console.log(`Removed orphan agent: ${path}`);
  }
  return { agents, skills: SKILLS };
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    console.log(JSON.stringify(sync(), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
