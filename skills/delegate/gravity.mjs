import { execFileSync } from 'node:child_process';
import { posix, resolve } from 'node:path';

const LEVELS = ['simples', 'media', 'alta'];
const DEPENDENCY_FILES = new Set([
  'package.json', 'package-lock.json', 'npm-shrinkwrap.json',
  'pnpm-lock.yaml', 'yarn.lock', 'bun.lock', 'bun.lockb',
]);

export function normalizeLevel(cardText) {
  const declared = /^[ \t]*Gravidade:[ \t]*(simples|m[eé]dia|alta)\b/im.exec(cardText);
  if (declared) return declared[1].toLowerCase().replace('é', 'e');

  return /^[ \t]*Risco:[ \t]*alto\b/im.test(cardText) ? 'alta' : 'media';
}

function git(repoDir, ...args) {
  try {
    return execFileSync('git', args, {
      cwd: repoDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    throw new Error('git ' + args.join(' ') + ' failed in ' + repoDir, { cause: error });
  }
}

function readPolicy(repoDir, path, optional = false) {
  const ref = 'origin/main:' + path;
  let source;
  try {
    source = git(repoDir, 'show', ref);
  } catch (error) {
    if (optional && git(repoDir, 'ls-tree', 'origin/main', '--', path) === '') return {};
    throw error;
  }

  try {
    return JSON.parse(source);
  } catch (error) {
    throw new Error('Invalid JSON in ' + ref + ' in ' + repoDir, { cause: error });
  }
}

export function loadPolicy(repoDir, { setupDir = resolve(import.meta.dirname, '../..') } = {}) {
  const global = readPolicy(setupDir, 'skills/delegate/gravity-map.json');
  const origin = git(repoDir, 'remote', 'get-url', 'origin').trim();
  const identity = /[:/]([^:/\s]+\/[^/\s]+?)(?:\.git)?\/?$/.exec(origin)?.[1];
  const repo = global.repos?.[identity];
  const local = readPolicy(repoDir, '.claude/gravity.json', true);

  return {
    rules: [...global.default, ...(repo?.rules ?? []), ...(local.rules ?? [])],
    mode: repo?.mode ?? 'aviso',
    deploy: repo?.deploy ?? false,
  };
}

function globRegex(pattern) {
  const wildcards = { '**/': '(?:[\\s\\S]*/)?', '**': '[\\s\\S]*', '*': '[^/]*' };
  const source = pattern.replace(/\*\*\/|\*\*|\*|[.+?^$(){}|[\]\\]/g,
    (token) => wildcards[token] ?? '\\' + token);
  return new RegExp('^' + source + '$');
}

export function floorLevel(changedPaths, policy) {
  const paths = changedPaths.map((path) => path.replaceAll('\\', '/'));
  let floor = 'simples';
  for (const { pattern, level } of policy.rules) {
    const matcher = globRegex(pattern);
    if (paths.some((path) => matcher.test(path))) floor = effectiveLevel(floor, level);
  }
  return floor;
}

export function requiredGates(changedPaths, level, declaredGates = []) {
  const gates = new Set(declaredGates);
  if (changedPaths.some((path) => DEPENDENCY_FILES.has(posix.basename(path.replaceAll('\\', '/'))))) {
    gates.add('dependencias');
  }
  if (level === 'alta') gates.add('seguranca');
  return [...gates];
}

export function effectiveLevel(declared, floor) {
  return LEVELS[Math.max(LEVELS.indexOf(declared), LEVELS.indexOf(floor))];
}
