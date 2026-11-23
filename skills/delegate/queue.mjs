import { execFileSync } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { effectiveLevel, floorLevel, loadPolicy, normalizeLevel, requiredGates, validatePolicy } from './gravity.mjs';
import { evaluateMerge, maskHtmlComments, parsePrFlow } from './merge-policy.mjs';

const MAIN_REF = 'refs/remotes/origin/main';
const MAIN_FETCH = `+refs/heads/main:${MAIN_REF}`;
const PR_FIELDS = 'number,state,author,baseRefName,headRefOid,body,comments,reviews,labels,reviewDecision,isDraft,statusCheckRollup,mergeStateStatus,mergedAt,mergeCommit';
const DECISION_FIELDS = ['state', 'author', 'baseRefName', 'headRefOid', 'body', 'comments', 'reviews', 'labels',
  'reviewDecision', 'isDraft', 'statusCheckRollup', 'mergeStateStatus'];
const SHA = /^[a-f0-9]{40}$/i;
const CROSS_REVIEW = /^cross-review:[ \t]+(APPROVE|CHANGES_REQUIRED)[ \t]+\S+[ \t]+([a-fA-F0-9]{40})$/;
const INTEGRATE = /^integrate:[ \t]+(PASS parcial|PASS|FAIL)[ \t]+head=([a-f0-9]{40})[ \t]+base=([a-f0-9]{40})(?:[ \t]+sem:[ \t]+\S.*)?$/i;
const RECHECK = /^recheck:[ \t]+(cross-reviewer|cruzada)[ \t]+(APPROVE|CHANGES_REQUIRED)[ \t]+([a-f0-9]{40})$/;
const FINAL_REVIEW = /^final-review:[ \t]*APPROVE[ \t]+(tech-lead|argos)[ \t]+([a-f0-9A-F]{40})$/;
const SMOKE = /^smoke:[ \t]+(PASS|FAIL)[ \t]+([a-f0-9]{40})$/;
const LOCK_TIMEOUT_MS = 2 * 60 * 60_000;
const RECOVERY_TIMEOUT_MS = 10 * 60_000;
const FAILED_CONCLUSIONS = new Set(['FAILURE', 'TIMED_OUT', 'CANCELLED', 'STARTUP_FAILURE', 'ACTION_REQUIRED']);
// Allow up to 30 minutes for the previous deployment to report its smoke result.
const SMOKE_TIMEOUT_MS = 30 * 60_000;

function repository(git) {
  const origin = git(['remote', 'get-url', 'origin']).trim();
  const repo = /^(?:[a-z][\w+.-]*:\/\/[^/\s]+\/|[^:/\s]+:\/?)([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i.exec(origin)?.[1];
  if (!repo) throw new Error('Não foi possível identificar o repositório pelo origin.');
  return repo;
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return undefined;
  }
}

function refreshMain(git) {
  git(['fetch', '--no-tags', 'origin', MAIN_FETCH]);
  return git(['rev-parse', '--verify', MAIN_REF]).trim();
}

function remoteMain(git) {
  return git(['ls-remote', '--exit-code', 'origin', 'refs/heads/main']).trim().split(/\s+/)[0];
}

function mainCheckRuns(gh, repo, base, filter) {
  const endpoint = `repos/${repo}/commits/${base}/check-runs?per_page=100&filter=${filter}`;
  const output = JSON.parse(gh(['api', endpoint, '--paginate', '--slurp']));
  const pages = Array.isArray(output) ? output : [output];
  return pages.flatMap(({ check_runs }) => check_runs);
}

function brokenMain(gh, repo, base) {
  const cancelled = new Set();
  const successful = new Set();
  for (const { name, conclusion } of mainCheckRuns(gh, repo, base, 'latest')) {
    const result = conclusion?.toUpperCase();
    if (result === 'SUCCESS' && name) successful.add(name);
    if (result === 'CANCELLED') cancelled.add(name);
    else if (FAILED_CONCLUSIONS.has(result)) return true;
  }

  const unresolved = [...cancelled].filter((name) => !successful.has(name));
  if (!unresolved.length) return false;

  // The latest filter can hide earlier successful runs on the same commit.
  for (const { name, conclusion } of mainCheckRuns(gh, repo, base, 'all')) {
    if (name && conclusion?.toUpperCase() === 'SUCCESS') successful.add(name);
  }
  return unresolved.some((name) => !successful.has(name));
}

function failedPrCheck({ conclusion, state, status }) {
  return FAILED_CONCLUSIONS.has(conclusion) || conclusion === 'ERROR'
    || state === 'FAILURE' || state === 'ERROR' || (!conclusion && !state && !status);
}

function paths(git, range) {
  return git(['diff', '--name-only', '-z', '--no-renames', range]).split('\0').filter(Boolean);
}

function commentLines(body) {
  let fence;
  const lines = [];
  const text = maskHtmlComments(body);
  for (const raw of text.split(/\r\n?|\n/)) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(raw);
    if (fence) {
      if (marker?.[1].startsWith(fence) && !marker[2].trim()) fence = undefined;
    } else if (marker) {
      fence = marker[1];
    } else if (!/^(?: {4}| {0,3}\t|\s*>)/.test(raw)) {
      lines.push(raw.trim());
    }
  }
  return lines;
}

function signals(comments, authors, pattern) {
  return comments.filter((comment) => authors.has(comment.author?.login?.toLowerCase()))
    .flatMap((comment) => commentLines(comment.body).map((line) => pattern.exec(line)).filter(Boolean));
}

function orderedComments(comments = []) {
  return [...comments].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
}

function needsRecheck(git, pr, base, changed, comments, authors) {
  const head = pr.headRefOid;
  const merges = git(['rev-list', '--first-parent', '--merges', '--parents', `${base}..${head}`]);
  for (const line of merges.trim().split(/\r?\n/)) {
    const [commit, first, second] = line.split(/\s+/);
    if (!second || git(['merge-base', second, base]).trim() !== second) continue;
    try {
      const tree = git(['merge-tree', '--write-tree', first, second]).trim();
      if (tree !== git(['rev-parse', `${commit}^{tree}`]).trim()) return 'cruzada';
    } catch (error) {
      if (error.status === 1) return 'cruzada';
      throw error;
    }
  }

  const common = git(['merge-base', base, head]).trim();
  const reviewed = comments.filter(({ author, body }) => authors.has(author?.login?.toLowerCase()) &&
    commentLines(body).some((line) => /^(?:cross-review|final-review):[ \t]+/.test(line)));
  const reviewTexts = [...reviewed, ...(pr.reviews ?? [])].map(({ body }) => body ?? '');
  const touched = new Set(changed);
  if (common !== base && paths(git, `${common}..${base}`).some((path) =>
    touched.has(path) || reviewTexts.some((body) => body.includes(path)))) return 'cross-reviewer';
  return undefined;
}

function smokeStatus(pr, authors, now, timeout, repositoryResume, enforcing) {
  if (!pr) return {};
  const mergedAt = Date.parse(pr.mergedAt);
  const mergeSha = pr.mergeCommit?.oid?.toLowerCase();
  const failReason = `smoke FAIL do PR #${pr.number}`;
  const timeoutReason = `tempo limite do smoke do PR #${pr.number} excedido`;
  const resumeAt = repositoryResume?.at;
  const resumedAt = typeof resumeAt === 'number' ? resumeAt : Date.parse(resumeAt);
  const resumedFailure = repositoryResume?.reason === failReason;
  let hasSignal = false;
  for (const comment of pr.comments ?? []) {
    const created = Date.parse(comment.createdAt);
    if (!(created >= mergedAt) || comment.includesCreatedEdit || Date.parse(comment.lastEditedAt) > created) continue;
    for (const [, verdict, sha] of signals([comment], authors, SMOKE)) {
      if (sha !== mergeSha) continue;
      if (verdict === 'FAIL' && !(resumedFailure && created < resumedAt)) return { pause: failReason };
      hasSignal = true;
    }
  }
  if (hasSignal || !enforcing) return {};
  if (repositoryResume?.reason === timeoutReason && resumedAt > mergedAt) return {};
  if (now - mergedAt >= timeout) return { pause: timeoutReason };
  return { wait: `aguardando smoke do PR #${pr.number}` };
}

function removeLock(path) {
  try {
    unlinkSync(path);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

function expiredLock({ pid, since }, now) {
  if (now - since > LOCK_TIMEOUT_MS) return true;
  try {
    process.kill(pid, 0);
    return false;
  } catch (error) {
    if (error.code === 'EPERM') return false;
    if (error.code === 'ESRCH') return true;
    throw error;
  }
}

async function withLock(stateFile, now, work) {
  mkdirSync(dirname(stateFile), { recursive: true });
  const lock = `${stateFile}.lock`;
  const recovery = `${lock}.recovery`;
  const startedAt = Date.now();
  const initialSince = Number(now);
  const owner = { pid: process.pid, since: initialSince };
  const invalidLock = () => new Error(`Trava inválida. Apague "${lock}" e "${recovery}" após confirmar que a fila está parada.`);
  const readLock = () => {
    let current;
    try {
      current = readJson(lock);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      throw invalidLock();
    }
    if (current !== undefined && (!Number.isInteger(current?.pid) || current.pid <= 0 || !Number.isFinite(current.since))) {
      throw invalidLock();
    }
    return current;
  };
  const ownsLock = () => {
    const current = readLock();
    return current?.pid === owner.pid && current.since === owner.since;
  };
  const openRecovery = () => {
    try {
      return openSync(recovery, 'wx');
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      return undefined;
    }
  };
  const acquireRecovery = () => {
    const fd = openRecovery();
    if (fd !== undefined) return fd;
    const current = statSync(recovery, { throwIfNoEntry: false });
    if (current && Date.now() - current.mtimeMs <= RECOVERY_TIMEOUT_MS) return undefined;
    if (current) removeLock(recovery);
    return openRecovery();
  };
  const releaseRecovery = (fd) => {
    closeSync(fd);
    removeLock(recovery);
  };
  const busy = (current) => new Error(`Fila já em execução (pid ${current?.pid ?? 'desconhecido'}).`);
  const existing = readLock();
  if (existing && !expiredLock(existing, initialSince)) throw busy(existing);
  const fd = acquireRecovery();
  if (fd === undefined) throw busy(readLock());
  try {
    const current = readLock();
    if (current && !expiredLock(current, initialSince)) throw busy(current);
    writeState(lock, owner);
  } finally {
    releaseRecovery(fd);
  }
  const renewLock = () => {
    const since = initialSince + (Date.now() - startedAt);
    if (since <= owner.since) return;
    const fd = acquireRecovery();
    if (fd === undefined) throw busy();
    try {
      if (!ownsLock()) throw new Error('A fila perdeu a trava antes de renová-la.');
      writeState(lock, { ...owner, since });
      owner.since = since;
    } finally {
      releaseRecovery(fd);
    }
  };
  try {
    return await work(ownsLock, renewLock);
  } finally {
    const fd = acquireRecovery();
    if (fd !== undefined) {
      try {
        if (ownsLock()) removeLock(lock);
      } finally {
        releaseRecovery(fd);
      }
    }
  }
}

export function queueStateFile(repo, stateDir = join(
  process.env.AGENT_RUNS_DIR ?? join(process.env.LOCALAPPDATA ?? join(homedir(), '.local', 'state'), 'agent-runs'),
  'queue',
)) {
  return join(stateDir, `${repo.toLowerCase().replace('/', '-')}.json`);
}

function writeState(stateFile, state, ownsLock) {
  if (ownsLock && !ownsLock()) throw new Error('A fila perdeu a trava antes de gravar o estado.');
  const temp = `${stateFile}.${process.pid}.tmp`;
  writeFileSync(temp, JSON.stringify(state) + '\n');
  renameSync(temp, stateFile);
}

function updatePause(stateFile, repo, now, { pause, resume, level }) {
  const findPause = (state) => level ? state?.pausedLevels?.[level] : state?.paused === true ? state : undefined;
  const update = (ownsLock) => {
    const saved = readJson(stateFile) ?? {};
    const current = findPause(saved);
    const target = level ? `nível ${level}` : `repositório ${repo}`;
    const next = { ...saved };
    let message;
    if (pause !== undefined) {
      if (current) throw new Error(`${target} já está pausado: ${current.reason}`);
      if (level) next.pausedLevels = { ...saved.pausedLevels, [level]: { reason: pause, since: now } };
      else Object.assign(next, { paused: true, reason: pause, since: now });
      message = level ? `PAUSADO ${target} ${pause}` : `PAUSADO ${pause}`;
    } else {
      if (!current) throw new Error(`${target} não está pausado.`);
      next.lastResume = { reason: current.reason, evidence: resume, at: now };
      if (level) {
        // Preserve the repository resume record when recording a level-only resume.
        if (saved.lastResume && !saved.lastResume.level) next.lastRepositoryResume = saved.lastResume;
        next.pausedLevels = { ...saved.pausedLevels };
        delete next.pausedLevels[level];
        next.lastResume.level = level;
      } else {
        next.paused = false;
      }
      const scope = level ? `${target} ` : '';
      message = `RETOMADO ${scope}motivo anterior: ${current.reason} evidência: ${resume}`;
    }
    writeState(stateFile, next, ownsLock);
    if (pause !== undefined) {
      const persisted = findPause(readJson(stateFile));
      if (persisted?.reason !== pause || persisted?.since !== now) {
        throw new Error(`A pausa de ${target} não foi confirmada após a gravação. Repita o comando.`);
      }
    }
    return { lines: [`queue: ${repo} ${message}`], status: 'completed' };
  };
  if (pause === undefined) return withLock(stateFile, now, update);
  mkdirSync(dirname(stateFile), { recursive: true });
  return update();
}

export async function runQueue(options) {
  return processQueue(options, {});
}

async function processQueue({
  repoDir, apply, gh, git, integrate, policy, stateDir, now, allowedAuthors, smokeTimeoutMs = SMOKE_TIMEOUT_MS,
}, report) {
  const repo = repository(git);
  const stateFile = queueStateFile(repo, stateDir);
  const run = async (ownsLock, renewLock) => {
    const result = { repo, mode: 'aviso', paused: false, decisions: [] };
    const saved = readJson(stateFile);
    result.paused = saved?.paused === true;
    report.simplePaused = Boolean(saved?.pausedLevels?.simples);
    let pauseReason = saved?.reason;
    const repositoryResume = saved?.lastResume?.level ? saved.lastRepositoryResume : saved?.lastResume;
    const pause = (reason) => {
      const current = readJson(stateFile);
      if (current?.paused === true) {
        pauseReason = current.reason;
      } else {
        writeState(stateFile, { ...current, paused: true, reason, since: now }, ownsLock);
        pauseReason = reason;
        report.pause = reason;
      }
      result.paused = true;
    };
    const view = (number) => JSON.parse(gh(['pr', 'view', String(number), '--json', PR_FIELDS]));
    const open = JSON.parse(gh(['pr', 'list', '--state', 'open', '--limit', '1000', '--json', 'number,state,createdAt']))
      .filter(({ state }) => state === 'OPEN').sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    let base = refreshMain(git);
    let checkedBase;
    let mainCiFailure;
    const checkMain = () => {
      checkedBase = base;
      mainCiFailure = brokenMain(gh, repo, base) ? `CI da main falhou no commit ${base}` : undefined;
      if (mainCiFailure && apply && result.mode === 'valer') pause(mainCiFailure);
    };
    let currentPolicy;
    let policyError;
    let authors;
    const load = () => {
      try {
        if (policy === undefined) {
          currentPolicy = { argosAuthor: report.argosAuthor, ...loadPolicy(repoDir) };
        } else {
          const fields = validatePolicy(policy, repo);
          currentPolicy = { ...policy, ...fields };
        }
        result.mode = currentPolicy.mode;
        const logins = report.account ? [report.account, currentPolicy.argosAuthor].filter(Boolean) : allowedAuthors;
        authors = new Set((logins ?? []).map((login) => login.toLowerCase()));
        policyError = undefined;
      } catch (error) {
        policyError = error.message;
      }
    };
    load();
    if (!result.paused) checkMain();
    let previous;
    let loadedPrevious = false;
    const getPrevious = () => {
      if (!loadedPrevious) {
        const list = JSON.parse(gh(['pr', 'list', '--state', 'merged', '--base', 'main', '--limit', '1000', '--json', 'number,mergedAt']));
        list.sort((a, b) => Date.parse(b.mergedAt) - Date.parse(a.mergedAt));
        previous = list.length ? view(list[0].number) : undefined;
        loadedPrevious = true;
      }
      return previous;
    };
    for (const { number } of open) {
      renewLock();
      if (!result.paused && checkedBase !== base) checkMain();
      const entry = { number, decision: 'WAIT', reasons: [], merged: false };
      const decide = (decision, ...reasons) => Object.assign(entry, { decision, reasons });
      result.decisions.push(entry);
      if (result.paused) {
        decide('WAIT', `repositório pausado: ${pauseReason}`);
        continue;
      }
      if (mainCiFailure) {
        decide('WAIT', mainCiFailure);
        continue;
      }
      if (policyError || (result.mode === 'valer' && !authors.size)) {
        decide('BLOCK', policyError ?? 'allowedAuthors ausente');
        continue;
      }
      const pr = view(number);
      if (pr.state !== 'OPEN') {
        result.decisions.pop();
        continue;
      }
      if (authors.size && !authors.has(pr.author?.login?.toLowerCase())) {
        decide('BLOCK', 'autor do PR fora de allowedAuthors');
        continue;
      }
      if (pr.statusCheckRollup?.some(failedPrCheck)) {
        decide('BLOCK', 'CI falhou no HEAD atual');
        continue;
      }
      const body = commentLines(pr.body).join('\n');
      const dependencies = [...body.matchAll(/^(?:[-*][ \t]+)?Depende de #([1-9]\d*)\b/gim)];
      const waiting = dependencies.find(([, dependency]) => {
        try {
          return view(dependency).state !== 'MERGED';
        } catch {
          return true;
        }
      });
      if (waiting || pr.isDraft || pr.baseRefName !== 'main') {
        decide('WAIT', waiting ? `aguardando confirmação da dependência #${waiting[1]}` : 'PR em rascunho ou com destino diferente de main');
        continue;
      }
      if (currentPolicy.deploy) {
        const enforcing = result.mode === 'valer';
        const smoke = smokeStatus(getPrevious(), authors, Number(now), smokeTimeoutMs, repositoryResume, enforcing);
        if (smoke.pause && apply && enforcing) pause(smoke.pause);
        if (smoke.wait || smoke.pause) {
          decide('WAIT', result.paused ? pauseReason : smoke.wait ?? smoke.pause);
          continue;
        }
      }

      const head = pr.headRefOid;
      if (!SHA.test(head)) throw new Error(`HEAD inválido no PR #${number}.`);
      git(['fetch', '--no-tags', 'origin', `refs/pull/${number}/head`]);
      const changed = paths(git, `origin/main...${head}`);
      if (git(['rev-parse', '--verify', MAIN_REF]).trim() !== base) {
        decide('WAIT', 'main mudou durante a avaliação dos arquivos');
        base = refreshMain(git);
        load();
        loadedPrevious = false;
        continue;
      }
      const floor = floorLevel(changed, currentPolicy);
      let level = effectiveLevel(normalizeLevel(body), floor);
      const comments = orderedComments(pr.comments);
      const integration = signals(comments, authors, INTEGRATE).findLast((match) =>
        match[2].toLowerCase() === head && match[3].toLowerCase() === base);
      let verdict = integration?.[1].toUpperCase();
      if (!verdict) {
        const crossReview = signals(comments, authors, CROSS_REVIEW).findLast((match) =>
          match[2].toLowerCase() === head.toLowerCase());
        if (crossReview?.[1] !== 'APPROVE') {
          decide('WAIT', 'integrate aguarda autorização por cross-review no HEAD atual');
          continue;
        }
        verdict = await integrate(head, base);
      }
      if (verdict === 'FAIL' || !['PASS', 'PARTIAL', 'PASS PARCIAL'].includes(verdict)) {
        decide('BLOCK', 'integrate falhou para o HEAD e a main atuais');
        continue;
      }
      if (verdict !== 'PASS' || pr.mergeStateStatus === 'BLOCKED' || pr.statusCheckRollup?.some(({ status, state }) =>
        ['QUEUED', 'IN_PROGRESS', 'PENDING', 'EXPECTED', 'WAITING', 'REQUESTED'].includes(status ?? state))) {
        level = effectiveLevel(level, 'media');
      }
      const lens = needsRecheck(git, pr, base, changed, comments, authors);
      if (lens) {
        const recheck = signals(comments, authors, RECHECK).findLast((match) => match[1] === lens && match[3] === head);
        if (recheck?.[2] !== 'APPROVE') {
          decide('WAIT', `aguardando recheck de ${lens} para o HEAD atual`);
          continue;
        }
      }
      const declared = /^Gates:[ \t]*([^\r\n]*)/im.exec(body)?.[1];
      const evidence = comments.map(({ body, author }) => ({ body, author: author?.login }));
      if (result.mode === 'valer') evidence.push({ body: `integrate: PASS head=${head} base=${base}`, author: [...authors][0] });
      const argos = currentPolicy.argosAuthor ?? 'argos-bot';
      const evaluation = evaluateMerge({
        level, headSha: head, mainSha: base, comments: evidence,
        labels: (pr.labels ?? []).map((label) => label.name ?? label), reviewDecision: pr.reviewDecision,
        requiredGates: requiredGates(changed, level, declared?.split(/[\s,]+/).filter(Boolean)),
        mode: result.mode, argosAuthor: authors.has(argos.toLowerCase()) ? argos : null, allowedAuthors: authors,
        ...parsePrFlow(pr.body), v4Levels: currentPolicy.v4Levels, requireV4: currentPolicy.requireV4,
      });
      const levelPauseReason = (state) => {
        const levelPause = floor === 'simples' && state?.pausedLevels?.simples;
        if (levelPause && !comments.some((comment) =>
          signals([comment], authors, FINAL_REVIEW).some(([, reviewer, sha]) =>
            head.toLowerCase() === sha.toLowerCase() &&
            (reviewer === 'tech-lead' || comment.author?.login?.toLowerCase() === argos.toLowerCase())))) {
          return `nível simples pausado: ${levelPause.reason}. Falta final-review APPROVE de tech-lead ou Argos no HEAD atual.`;
        }
      };
      const levelBlock = levelPauseReason(saved);
      if (levelBlock) evaluation.reasons.push(levelBlock);
      const canMerge = evaluation.ok && !levelBlock;
      decide(canMerge ? 'MERGE' : 'BLOCK', ...evaluation.reasons);
      if (!canMerge || !apply || result.mode !== 'valer') continue;

      const latest = view(number);
      if (DECISION_FIELDS.some((field) => JSON.stringify(latest[field]) !== JSON.stringify(pr[field]))) {
        decide('WAIT', 'PR mudou desde o integrate');
        continue;
      }
      checkMain();
      if (result.paused) {
        decide('WAIT', pauseReason);
        continue;
      }
      if (remoteMain(git) !== base) {
        decide('WAIT', 'main mudou desde o integrate');
        base = refreshMain(git);
        load();
        loadedPrevious = false;
        continue;
      }
      if (!ownsLock()) throw new Error('A fila perdeu a trava antes do merge.');
      const current = readJson(stateFile);
      if (current?.paused === true) {
        result.paused = true;
        pauseReason = current.reason;
        decide('WAIT', `repositório pausado: ${pauseReason}`);
        continue;
      }
      const currentLevelBlock = levelPauseReason(current);
      if (currentLevelBlock) {
        decide('WAIT', currentLevelBlock);
        continue;
      }
      let mergeCommandFailed = false;
      try {
        gh(['pr', 'merge', String(number), '--merge', '--match-head-commit', head]);
      } catch {
        mergeCommandFailed = true;
      }
      try {
        const merged = view(number);
        if (mergeCommandFailed && merged.state === 'OPEN' && merged.headRefOid !== head) {
          decide('WAIT', 'HEAD mudou antes do merge');
          continue;
        }
        if (mergeCommandFailed && merged.state === 'OPEN' && remoteMain(git) === base) {
          decide('WAIT', 'merge falhou com o PR aberto e a main inalterada');
          continue;
        }
        const oid = merged.mergeCommit?.oid;
        if (merged.state !== 'MERGED' || !SHA.test(oid)) throw new Error('merge sem confirmação');
        entry.merged = true;
        (report.merges ??= new Map()).set(number, oid);
        previous = merged;
        loadedPrevious = true;
        const testedBase = base;
        base = refreshMain(git);
        const parent = git(['rev-parse', '--verify', `${oid}^1`]).trim();
        if (parent !== testedBase) pause(`primeiro pai do merge do PR #${number} difere da base testada`);
      } catch {
        pause(`falha ao confirmar o merge ou a base do PR #${number}`);
        report.failed = true;
        if (!entry.merged) decide('BLOCK', pauseReason);
      }
      load();
    }
    return result;
  };
  return withLock(stateFile, now, run);
}

export async function main(args, { integrate, runsDir }) {
  const { values, positionals } = parseArgs({
    args, allowPositionals: true,
    options: { apply: { type: 'boolean' }, pause: { type: 'string' }, resume: { type: 'string' }, level: { type: 'string' } },
  });
  const { apply, pause, resume, level } = values;
  const pausing = pause !== undefined;
  const resuming = resume !== undefined;
  if (positionals.length !== 1 || !positionals[0]) {
    throw new Error('Uso: delegate.mjs queue <repoDir> [--apply] [--pause "<motivo>"] [--resume "<evidência>"] [--level simples]');
  }
  if ((pausing && resuming) || (apply && (pausing || resuming))) {
    throw new Error('Use apenas uma das opções --apply, --pause ou --resume.');
  }
  if (level !== undefined && (level !== 'simples' || !(pausing || resuming))) {
    throw new Error('Use --level simples com --pause ou --resume.');
  }
  if (/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/.test(pause ?? resume ?? '')) {
    throw new Error('Motivo e evidência não podem conter caracteres de controle.');
  }
  if ((pausing && !pause.trim()) || (resuming && !resume.trim())) {
    throw new Error('Informe um motivo para --pause ou uma evidência para --resume.');
  }
  const repoDir = resolve(positionals[0]);
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^GIT_(?:DIR|WORK_TREE|INDEX_FILE|COMMON_DIR)$/i.test(key)) delete env[key];
  }
  const execute = (bin, args, cwd = repoDir, commandEnv = env) => {
    try {
      return execFileSync(bin, args, { cwd, env: commandEnv, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 60_000, maxBuffer: 16 * 1024 * 1024 });
    } catch (error) {
      throw Object.assign(new Error(`${bin} ${args.slice(0, 2).join(' ')} falhou em ${cwd} (${error.code ?? error.status}).`),
        { status: error.status });
    }
  };
  const git = (args) => execute('git', args);
  const repo = repository(git);
  const stateDir = join(runsDir(), 'queue');
  if (pausing || resuming) return updatePause(queueStateFile(repo, stateDir), repo, Date.now(), values);
  const config = readJson(join(homedir(), '.claude', 'context', 'config.json'));
  const owner = repo.split('/')[0].toLowerCase();
  const account = Object.entries(config?.accounts ?? {}).find(([name]) => name.toLowerCase() === owner)?.[1];
  const authenticated = { ...env };
  if (account) {
    authenticated.GH_TOKEN = execute('gh', ['auth', 'token', '--user', account]).trim();
    if (!authenticated.GH_TOKEN) throw new Error(`Token do GitHub ausente para o dono de ${repo}.`);
  }
  const report = { account, argosAuthor: config?.argosAuthor };
  const result = await processQueue({
    repoDir, apply, stateDir, now: Date.now(),
    gh: (args) => execute('gh', args[0] === 'api' ? args : [...args, '--repo', `github.com/${repo}`], repoDir, authenticated),
    git: (args) => execute('git', args, repoDir, authenticated),
    integrate: async (head, base) => {
      const temp = mkdtempSync(join(tmpdir(), 'delegate-queue-'));
      const worktree = join(temp, 'worktree');
      try {
        git(['-c', `core.hooksPath=${temp}`, 'worktree', 'add', '--detach', worktree, head]);
        const outcome = await integrate(worktree, base, undefined);
        return outcome.status === 'passed' ? 'PASS' : 'FAIL';
      } finally {
        try {
          if (existsSync(join(worktree, '.git'))) git(['worktree', 'remove', '--force', worktree]);
        } finally {
          rmSync(temp, { recursive: true, force: true });
        }
      }
    },
  }, report);
  const simplePause = !apply && report.simplePaused ? ' nivel-simples=pausado' : '';
  const lines = [`queue: ${result.repo} modo=${result.mode} pausado=${result.paused ? 'sim' : 'não'}${simplePause}`];
  for (const { number, decision, reasons, merged } of result.decisions) {
    const prefix = `queue: ${result.repo}#${number}`;
    const safeReasons = reasons.map((reason) => reason.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, '').replace(/\s+/g, ' '));
    lines.push([prefix, decision, ...safeReasons].join(' '));
    if (merged) lines.push(`${prefix} merged ${report.merges.get(number)}`);
  }
  if (report.pause) lines.push(`queue: ${result.repo} PAUSADO ${report.pause}`);
  return { lines, status: report.failed ? 'failed' : 'completed' };
}
