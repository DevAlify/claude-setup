// Pass paths from `git diff --name-only -z --no-renames <base>...HEAD`,
// or use `--name-status` and pass both names for each rename.
// `loadPolicy` reads the local `origin/main` refs. Callers must fetch first.
import { execFileSync } from 'node:child_process';
import { posix, resolve } from 'node:path';

const LEVELS = ['simples', 'media', 'alta'];
const MAIN_REF = 'refs/remotes/origin/main';
const GIT_REPO_ENV = new Set(['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']);
const DEPENDENCY_FILES = new Set([
  'package.json', 'package-lock.json', 'npm-shrinkwrap.json',
  'pnpm-lock.yaml', 'yarn.lock', 'bun.lock', 'bun.lockb',
]);

export function normalizeLevel(cardText) {
  if (/^[ \t]*(?:[-+*][ \t]+)?(?:Risco:|\*\*Risco:\*\*)[ \t]*alt[oa]\b/im.test(cardText)) return 'alta';

  const declared = /^[ \t]*(?:[-+*][ \t]+)?(?:Gravidade:|\*\*Gravidade:\*\*)[ \t]*([^\s]*)/im.exec(cardText);
  if (!declared) return 'media';

  const level = declared[1].toLowerCase().replace('é', 'e');
  return LEVELS.includes(level) ? level : 'alta';
}

export function gitEnvWithoutRepoOverrides() {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (GIT_REPO_ENV.has(key.toUpperCase())) delete env[key];
  }
  return env;
}

function git(repoDir, ...args) {
  try {
    return execFileSync('git', args, {
      cwd: repoDir,
      env: gitEnvWithoutRepoOverrides(),
      timeout: 10_000,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    throw new Error('git ' + args.join(' ') + ' failed in ' + repoDir, { cause: error });
  }
}

function readPolicy(repoDir, path, optional = false) {
  const ref = MAIN_REF + ':' + path;
  let source;
  try {
    source = git(repoDir, 'show', ref);
  } catch (error) {
    if (optional && git(repoDir, 'ls-tree', MAIN_REF, '--', path) === '') return {};
    throw error;
  }

  try {
    return JSON.parse(source);
  } catch (error) {
    throw new Error('Invalid JSON in ' + ref + ' in ' + repoDir, { cause: error });
  }
}

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

export function validatePolicy(policy, identity) {
  if (!isPlainObject(policy)) {
    throw new Error('Invalid gravity policy for ' + identity + ': expected a plain object');
  }
  const { mode = 'aviso', v4Levels = [], requireV4 = false } = policy;
  if (mode !== 'aviso' && mode !== 'valer') {
    const error = new Error('Invalid mode in gravity policy for ' + identity + ': expected aviso or valer');
    // Keep the diagnostic first when the error is stringified.
    error.name = '';
    throw error;
  }
  if (!Array.isArray(v4Levels) || Array.from(v4Levels).some((level) => level !== 'simples' && level !== 'media')) {
    throw new Error('Invalid v4Levels in gravity policy for ' + identity + ': expected an array of simples or media');
  }
  if (typeof requireV4 !== 'boolean') {
    throw new Error('Invalid requireV4 in gravity policy for ' + identity + ': expected a boolean');
  }
  return { mode, v4Levels, requireV4 };
}

export function loadPolicy(repoDir, { setupDir = resolve(import.meta.dirname, '../..') } = {}) {
  const global = readPolicy(setupDir, 'skills/delegate/gravity-map.json');
  const origin = git(repoDir, 'remote', 'get-url', 'origin').trim();
  const identity = /^(?:[a-z][\w+.-]*:\/\/[^/\s]+\/|[^:/\s]+:\/?)([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i
    .exec(origin)?.[1].toLowerCase();
  if (!identity) throw new Error('Cannot determine repository identity from origin in ' + repoDir);

  const { repos = {} } = global;
  if (!isPlainObject(repos)) throw new Error('Invalid repos in gravity policy: expected a plain object');
  const entry = Object.entries(repos).find(([name]) => name.toLowerCase() === identity);
  const repo = entry ? entry[1] : {};
  const fields = validatePolicy(repo, identity);
  const local = readPolicy(repoDir, '.claude/gravity.json', true);
  const rules = [...global.default, ...(repo.rules ?? []), ...(local.rules ?? [])];
  if (rules.some((rule) => !LEVELS.includes(rule?.level))) {
    throw new Error('Invalid rule level in gravity policy for ' + identity);
  }

  return {
    rules,
    ...fields,
    deploy: repo.deploy ?? false,
  };
}

function globRegex(pattern) {
  const wildcards = { '**/': '(?:[\\s\\S]*/)?', '**': '[\\s\\S]*', '*': '[^/]*' };
  const source = pattern.replace(/\*\*\/|\*\*|\*|[.+?^$(){}|[\]\\]/g,
    (token) => wildcards[token] ?? '\\' + token);
  return new RegExp('^' + source + '$', 'i');
}

function normalizeChangedPath(path) {
  if (!path) return null;

  const slashPath = path.replaceAll('\\', '/');
  if (slashPath.split('/').includes('..')) return null;

  const normalized = posix.normalize(slashPath).replace(/^\/+/, '');
  if (!normalized || normalized === '.' || normalized === './' || normalized.startsWith('"')) return null;
  return normalized;
}

export function floorLevel(changedPaths, policy) {
  const paths = changedPaths.map(normalizeChangedPath);
  if (paths.includes(null)) return 'alta';

  let floor = 'simples';
  for (const { pattern, level } of policy.rules) {
    const matcher = globRegex(pattern);
    if (paths.some((path) => matcher.test(path))) floor = effectiveLevel(floor, level);
  }
  return floor;
}

export function requiredGates(changedPaths, level, declaredGates = []) {
  const gates = new Set(declaredGates);
  const paths = changedPaths.map(normalizeChangedPath);
  const hasInvalidPath = paths.includes(null);
  if (hasInvalidPath || paths.some((path) => DEPENDENCY_FILES.has(posix.basename(path).toLowerCase()))) {
    gates.add('dependencias');
  }
  if (effectiveLevel(level, 'simples') === 'alta' || hasInvalidPath) gates.add('seguranca');
  return [...gates];
}

export function effectiveLevel(declared, floor) {
  const declaredRank = LEVELS.indexOf(declared);
  const floorRank = LEVELS.indexOf(floor);
  if (declaredRank === -1 || floorRank === -1) return 'alta';
  return LEVELS[Math.max(declaredRank, floorRank)];
}
