import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { normalizeLevel } from './gravity.mjs';

const HOUR = 3600e3;
const DAY = 24 * HOUR;
const PLANNER_WINDOW_DAYS = 14;
const LEVELS = ['simples', 'media', 'alta'];
const RECORD = /^review-record:[ \t]+(.*)$/;
const SMOKE = /^smoke:[ \t]+(?:PASS|FAIL)[ \t]+([a-f0-9]{40})$/;
const SHADOW = /^shadow-review:[ \t]+(?:APPROVE|CHANGES_REQUIRED)[ \t]+tech-lead[ \t]+([a-fA-F0-9]{40})[ \t]+achados=(\d+)$/;
const READY_APPROX = 'Pronto para revisão é aproximado pelo horário do último commit do cartão; vale a abertura do PR quando o PR está sem último commit ou quando o último commit veio depois da primeira revisão.';

// Lines of a comment body outside fenced code, quotes and HTML comments (same rule as queue.mjs, which does not export it).
function lines(body) {
  let fence;
  const out = [];
  for (const raw of String(body ?? '').replace(/<!--[\s\S]*?(?:-->|$)/g, '').split(/\r\n?|\n/)) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(raw);
    if (fence) { if (marker?.[1].startsWith(fence) && !marker[2].trim()) fence = undefined; }
    else if (marker) fence = marker[1];
    else if (!/^(?: {4}| {0,3}\t|\s*>)/.test(raw)) out.push(raw.trim());
  }
  return out;
}

const matches = (comments, re) => comments.flatMap((c) => lines(c.body).map((l) => re.exec(l)).filter(Boolean).map((m) => ({ m, at: Date.parse(c.createdAt) })));
const hours = (from, to) => {
  const a = typeof from === 'number' ? from : Date.parse(from), b = typeof to === 'number' ? to : Date.parse(to);
  return Number.isFinite(a) && Number.isFinite(b) ? (b - a) / HOUR : undefined;
};
// Nearest-rank: index ceil(p*n)-1 of the sorted list.
const pct = (values, p) => values.length ? [...values].sort((x, y) => x - y)[Math.ceil(p * values.length) - 1] : null;
const stat = (values) => ({ median: pct(values, 0.5), p90: pct(values, 0.9) });

// Shadow reviews accept an edit timestamp equal to creation.
const unedited = (c) => !c.lastEditedAt || Date.parse(c.lastEditedAt) === Date.parse(c.createdAt);

const reviewRecords = (comments) => matches(comments, RECORD).sort((a, b) => a.at - b.at).map(({ m }) =>
    Object.fromEntries(m[1].split(/\s+/).map((kv) => kv.split(/=(.*)/s).slice(0, 2))));

function shadowReview(pr, allowedComments) {
  const mergedAt = Date.parse(pr.mergedAt);
  const head = pr.headRefOid?.toLowerCase();
  let findings = 0;
  let covered = false;
  for (const comment of allowedComments) {
    const eligible = unedited(comment) && Date.parse(comment.createdAt) <= mergedAt;
    for (const line of lines(comment.body)) {
      if (!line.startsWith('shadow-review:')) continue;
      const match = SHADOW.exec(line);
      const count = match ? Number(match[2]) : 1;
      findings += Number.isSafeInteger(count) ? count : 1;
      if (count === 0 && eligible && match[1].toLowerCase() === head) covered = true;
    }
  }
  return findings > 0 || covered ? { mergedAt: pr.mergedAt, findings } : undefined;
}

function describe(pr, allowed) {
  const comments = pr.comments ?? [];
  const allowedComments = comments.filter((c) => allowed.has(c.author?.login?.toLowerCase()));
  const trustedComments = allowedComments.filter(unedited);
  const records = reviewRecords(allowedComments);
  const last = records.at(-1);
  const trustedLevel = reviewRecords(trustedComments).at(-1)?.nivel;
  const bodyLevel = normalizeLevel(pr.body ?? '');
  const calls = { codex: 0, claude: 0 };
  let soFinal = 0;
  for (const r of records) {
    soFinal += Number(r['so-final']) || 0;
    for (const part of (r.chamadas ?? '').split(',')) {
      const [k, v] = part.split(':');
      if (k in calls) calls[k] += Number(v) || 0;
    }
  }
  return {
    pr, soFinal, calls, initial: last?.['nivel-inicial'],
    level: LEVELS.includes(last?.nivel) ? last.nivel : bodyLevel,
    shadowLevel: LEVELS.includes(trustedLevel) ? trustedLevel : bodyLevel,
    hasRecord: records.length > 0,
    issue: /^Issue:[ \t]+(\S+)/im.exec(pr.body ?? '')?.[1],
    fixes: /^Corrige[ \t]+#(\d+)/im.exec(pr.body ?? '')?.[1],
    crosses: matches(allowedComments, /^cross-review:[ \t]/).map((x) => x.at).sort((a, b) => a - b),
    approvals: matches(allowedComments, /^final-review:[ \t]+APPROVE[ \t]+\S+[ \t]+([a-f0-9]{40})$/i)
      .filter(({ m }) => m[1].toLowerCase() === pr.headRefOid?.toLowerCase()).map((x) => x.at).sort((a, b) => a - b),
    verified: matches(allowedComments.filter(({ createdAt, lastEditedAt, includesCreatedEdit }) =>
      !includesCreatedEdit && !(Date.parse(lastEditedAt) > Date.parse(createdAt))), SMOKE)
      .some(({ m, at }) => m[1].toLowerCase() === pr.mergeCommit?.oid?.toLowerCase() && at >= Date.parse(pr.mergedAt)),
    shadowReview: pr.mergedAt ? shadowReview(pr, allowedComments) : undefined,
  };
}

function summarizeShadow(reviews, truncated) {
  const ordered = reviews.sort((a, b) => Date.parse(a.mergedAt) - Date.parse(b.mergedAt));
  const lastFinding = ordered.findLast((review) => review.findings > 0);
  const sample = lastFinding
    ? ordered.filter((review) => Date.parse(review.mergedAt) > Date.parse(lastFinding.mergedAt))
    : ordered;
  const firstAt = sample[0]?.mergedAt ?? null;
  const lastAt = sample.at(-1)?.mergedAt ?? null;
  return {
    covered: sample.length,
    findings: reviews.reduce((total, review) => total + review.findings, 0),
    firstAt,
    lastAt,
    clean: !truncated && sample.length >= 10 && hours(firstAt, lastAt) >= 5 * 24,
  };
}

export function aggregate({ prs = [], metas = [], issues = [], truncatedRepos = new Set(), since, now = Date.now(), allowedAuthors = [], authorsByRepo = new Map() }) {
  const allowed = new Set(allowedAuthors.map((a) => a.toLowerCase()));
  const created = new Map(issues.map((i) => [i.id, i.createdAt]));
  const all = prs.map((p) => describe(p, authorsByRepo.get(p.repo) ?? allowed));
  const merged = all.filter((d) => d.pr.mergedAt);
  const acc = {};
  const shadowReviews = {};
  const incompleteRepos = new Set(truncatedRepos);
  const mergedHeads = new Map();
  const keep = (list, v) => v !== undefined && list.push(v);
  for (const d of merged) {
    const { pr } = d;
    const cell = ((acc[pr.repo] ??= {})[d.level] ??= { n: 0, records: 0, lead: [], commit: [], review: [], merge: [], soFinal: 0, calls: { codex: 0, claude: 0 }, escapes: 0, simplesCandidates: 0, simplesPromoted: 0 });
    const reviews = ((shadowReviews[pr.repo] ??= {})[d.shadowLevel] ??= []);
    if (d.shadowReview) reviews.push(d.shadowReview);
    if (pr.truncated) incompleteRepos.add(pr.repo);
    if (!mergedHeads.has(pr.repo)) mergedHeads.set(pr.repo, new Set());
    mergedHeads.get(pr.repo).add(pr.headRefName);
    cell.n++;
    keep(cell.lead, created.has(d.issue) ? hours(created.get(d.issue), pr.mergedAt) : undefined);
    keep(cell.commit, hours(pr.firstCommitAt, pr.mergedAt));
    // Ready is approximated by the last commit; if it came after the first review, the PR opening is used instead.
    const last = Date.parse(pr.lastCommitAt ?? pr.createdAt);
    const ready = last > d.crosses[0] ? Date.parse(pr.createdAt) : last;
    const cross = d.crosses.find((t) => t >= ready);
    keep(cell.review, cross === undefined ? undefined : (cross - ready) / HOUR);
    const approved = d.approvals.filter((t) => t <= Date.parse(pr.mergedAt)).at(-1);
    keep(cell.merge, approved === undefined ? undefined : hours(approved, pr.mergedAt));
    if (d.hasRecord) cell.records++;
    cell.soFinal += d.soFinal;
    cell.calls.codex += d.calls.codex;
    cell.calls.claude += d.calls.claude;
    if (d.initial === 'simples') {
      cell.simplesCandidates++;
      if (d.level !== 'simples') cell.simplesPromoted++;
    }
  }
  // An escape counts at the level of its merged origin (Corrige #n, same repo); the escape label without an origin is reported apart.
  const escapesUnlinked = {};
  for (const d of all) {
    const o = d.fixes && merged.find((x) => x.pr.repo === d.pr.repo && String(x.pr.number) === d.fixes);
    if (o) acc[o.pr.repo][o.level].escapes++;
    else if ((d.pr.labels ?? []).includes('escape')) escapesUnlinked[d.pr.repo] = (escapesUnlinked[d.pr.repo] ?? 0) + 1;
  }
  const byRepoLevel = {};
  for (const [repo, levels] of Object.entries(acc)) {
    byRepoLevel[repo] = {};
    for (const [level, c] of Object.entries(levels)) {
      byRepoLevel[repo][level] = { count: c.n, leadTimeHours: stat(c.lead), commitToMergeHours: stat(c.commit),
        reviewWaitHours: stat(c.review), mergeWaitHours: stat(c.merge), soFinal: c.soFinal, calls: c.calls, deliveriesWithRecord: c.records,
        callsPerDelivery: { codex: c.records ? c.calls.codex / c.records : 0, claude: c.records ? c.calls.claude / c.records : 0 },
        escapes: c.escapes, simplesCandidates: c.simplesCandidates, simplesPromoted: c.simplesPromoted };
    }
  }
  const shadow = Object.fromEntries(Object.entries(shadowReviews).map(([repo, levels]) =>
    [repo, Object.fromEntries(Object.entries(levels).map(([level, reviews]) =>
      [level, summarizeShadow(reviews, incompleteRepos.has(repo))]))]));
  const byBranch = new Map();
  for (const meta of metas) {
    if (!meta.branch || meta.role === 'review' || meta.role === 'plan-review') continue;
    if (!byBranch.has(meta.branch)) byBranch.set(meta.branch, []);
    byBranch.get(meta.branch).push(meta);
  }
  const providers = ['codex', 'claude'];
  const tally = Object.fromEntries([...providers, 'misto'].map(provider => [provider, { deliveries: 0, withUsage: 0, tokens: 0 }]));
  for (const d of merged) {
    const visited = new Set();
    const executors = new Set();
    let tokens = 0;
    let hasUsage = false;
    const heads = mergedHeads.get(d.pr.repo);
    for (let branch = d.pr.headRefName; byBranch.has(branch) && !visited.has(branch);) {
      visited.add(branch);
      const runs = byBranch.get(branch);
      const { base } = runs.at(-1);
      branch = heads.has(base) ? undefined : base;
      for (const meta of runs) {
        const executor = meta.routedTo?.executor ?? meta.executor;
        if (meta.status !== 'DONE' || !providers.includes(executor)) continue;
        executors.add(executor);
        const { input_tokens, output_tokens } = meta.usage ?? {};
        if (Number.isFinite(input_tokens) || Number.isFinite(output_tokens)) {
          hasUsage = true;
          tokens += (input_tokens ?? 0) + (output_tokens ?? 0);
        }
      }
    }
    if (!executors.size) continue;
    const who = tally[executors.size > 1 ? 'misto' : executors.values().next().value];
    who.deliveries++;
    if (hasUsage) { who.withUsage++; who.tokens += tokens; }
  }
  const verified = merged.filter((d) => d.verified);
  const fixed = verified.filter((v) => merged.some((f) => f.fixes === String(v.pr.number) && f.pr.repo === v.pr.repo
    && Date.parse(f.pr.mergedAt) > Date.parse(v.pr.mergedAt)));
  const plannerStart = now - PLANNER_WINDOW_DAYS * DAY;
  const collectedFrom = Date.parse(since);
  const windowStart = collectedFrom > plannerStart ? collectedFrom : plannerStart;
  const windowDays = Math.max(0, Math.floor((now - windowStart) / DAY));
  const incomplete = windowDays < PLANNER_WINDOW_DAYS || truncatedRepos.size > 0 ||
    merged.some(({ pr }) => pr.truncated && Date.parse(pr.mergedAt) >= windowStart && Date.parse(pr.mergedAt) <= now);
  const recentSimples = merged.filter(({ initial, pr }) => {
    const mergedAt = Date.parse(pr.mergedAt);
    return initial === 'simples' && mergedAt >= windowStart && mergedAt <= now;
  });
  const candidates = recentSimples.length;
  const promoted = recentSimples.filter(({ level }) => level !== 'simples').length;
  const fraction = candidates ? promoted / candidates : 0;
  return {
    readyForReviewApprox: READY_APPROX,
    byRepoLevel,
    shadow,
    escapesUnlinked,
    open: all.filter((d) => !d.pr.mergedAt).map((d) => ({ repo: d.pr.repo, number: d.pr.number, ageHours: hours(d.pr.createdAt, now) })),
    byProvider: Object.fromEntries(Object.entries(tally).map(([k, v]) =>
      [k, { deliveries: v.deliveries, tokensPerDelivery: v.withUsage ? v.tokens / v.withUsage : 0 }])),
    deploys: { verified: verified.length, withHotfixOrRollback: fixed.length, fraction: verified.length ? fixed.length / verified.length : 0 },
    plannerTrigger: { windowDays, candidates, promoted, fraction, fired: candidates > 0 && fraction > 0.10, incomplete },
  };
}

const fmt = (s) => (s.median === null ? '-' : `${s.median.toFixed(1)}/${s.p90.toFixed(1)}`);

export function render(out) {
  const rows = [];
  for (const [repo, levels] of Object.entries(out.byRepoLevel)) {
    for (const [l, c] of Object.entries(levels)) {
      rows.push(`metrics: ${repo} ${l} n=${c.count} lead=${fmt(c.leadTimeHours)} commit=${fmt(c.commitToMergeHours)} revisao=${fmt(c.reviewWaitHours)} merge=${fmt(c.mergeWaitHours)} so-final=${c.soFinal} chamadas/entrega=codex:${c.callsPerDelivery.codex.toFixed(1)},claude:${c.callsPerDelivery.claude.toFixed(1)} (n=${c.deliveriesWithRecord}) escapes=${c.escapes} simples=${c.simplesCandidates},${c.simplesPromoted}`);
    }
  }
  for (const [repo, levels] of Object.entries(out.shadow ?? {})) {
    for (const [level, { covered, findings, clean }] of Object.entries(levels)) {
      rows.push(`metrics: sombra ${repo} ${level} cobertura=${covered} achados=${findings} clean=${clean}`);
    }
  }
  for (const [repo, n] of Object.entries(out.escapesUnlinked ?? {})) rows.push(`metrics: ${repo} escapes-sem-vinculo=${n}`);
  rows.push(`metrics: abertos=${out.open.length}${out.open.map((o) => ` ${o.repo}#${o.number}(${o.ageHours.toFixed(1)}h)`).join('')}`);
  for (const [k, v] of Object.entries(out.byProvider)) rows.push(`metrics: ${k} entregas=${v.deliveries} tokens/entrega=${Math.round(v.tokensPerDelivery)}`);
  rows.push(`metrics: deploys verificados=${out.deploys.verified} com-hotfix-ou-rollback=${out.deploys.withHotfixOrRollback} fracao=${out.deploys.fraction.toFixed(2)}`);
  rows.push(`metrics: ${out.readyForReviewApprox}`);
  const trigger = out.plannerTrigger;
  if (trigger?.fired) {
    rows.push(`gatilho: planner ${(trigger.fraction * 100).toFixed(2)}% (${trigger.promoted}/${trigger.candidates})${trigger.incomplete ? ' (parcial)' : ''} - apertar o critério do planner`);
  }
  return rows;
}

const run = (bin, args, env) => execFileSync(bin, args, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120_000, maxBuffer: 64 * 1024 * 1024 });

const PAGE = 30;
const SEARCH_LIMIT = 1000;
const isoDay = (date) => new Date(date).toISOString().slice(0, 10);

function searchErrorMessage(error, env = process.env) {
  // CLI stderr may include a request trace. Keep only the gh diagnostic.
  const diagnostic = typeof error?.stderr === 'string'
    ? error.stderr.split(/\r?\n/).find((line) => line.startsWith('gh: '))
    : error?.message?.split(/\r?\n/)[0];
  let message = (diagnostic ?? '').split(/\b(?:proxy-)?authorization["']?\s*:/i)[0]
    .replace(/\b(?:Bearer|Basic|token)\s+\S+|\b(?:gh[pousr]_|github_pat_)[a-z0-9_]+/gi, '[oculto]');
  for (const token of [env.GH_TOKEN, env.GITHUB_TOKEN]) {
    if (token) message = message.replaceAll(token, '[oculto]');
  }
  const detail = String(message.trim() || error?.code || error?.status || 'erro');
  return detail.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, '').trim().slice(0, 200) || 'erro';
}

async function collectMerged(gh, repo, since, today, warnings) {
  const prs = new Map();
  let hitLimit = false;
  async function readSubwindow(from, until) {
    try {
      return await readWindow(from, until);
    } catch (error) {
      warnings.push(`gh: ${repo} coleta de mergeados falhou na janela ${from} a ${until} (${searchErrorMessage(error)})`);
      return false;
    }
  }

  async function readWindow(from, until) {
    const raw = [];
    for (let page = 1; raw.length < SEARCH_LIMIT; page++) {
      const batch = await gh.mergedPrs({ repo, since: from, until, page });
      if (!batch.length) break;
      raw.push(...batch);
    }
    // A bounded search that returns PRs outside its window cannot resolve the cutoff.
    if (until && raw.some(({ mergedAt }) => {
      const day = mergedAt?.slice(0, 10);
      return !day || day < from || day > until;
    })) {
      hitLimit = true;
      return false;
    }
    for (const pr of raw) prs.set(pr.number, pr);
    if (raw.length < SEARCH_LIMIT) return true;

    const start = Date.parse(from), end = Date.parse(until ?? today);
    if (!(start < end)) {
      hitLimit = true;
      return false;
    }
    const midpoint = start + Math.floor((end - start) / DAY / 2) * DAY;
    const olderComplete = await readSubwindow(from, isoDay(midpoint));
    const newerComplete = await readSubwindow(isoDay(midpoint + DAY), until ?? today);
    return olderComplete && newerComplete;
  }

  const complete = await readWindow(since);
  if (hitLimit) warnings.push(`gh: ${repo} a busca atingiu o limite de 1.000 mergeados; o resultado pode estar truncado`);
  return { prs, complete };
}

async function collectComments(gh, repo, pr) {
  const comments = [...(pr.comments ?? [])];
  const seen = new Set();
  let info = pr.commentsPageInfo;
  while (info?.hasNextPage) {
    const after = info.endCursor;
    if (!after || seen.has(after) || !gh.commentsPage) return { comments, truncated: true };
    seen.add(after);
    try {
      const next = await gh.commentsPage({ repo, number: pr.number, after });
      if (!Array.isArray(next?.comments) || typeof next.commentsPageInfo?.hasNextPage !== 'boolean') {
        return { comments, truncated: true };
      }
      comments.push(...next.comments);
      info = next.commentsPageInfo;
    } catch {
      return { comments, truncated: true };
    }
  }
  return { comments, truncated: false };
}

export async function collect({ gh, linear, since, repos }) {
  const prs = [];
  const warnings = [];
  const truncatedRepos = new Set();
  const today = isoDay(Date.now());
  for (const repo of repos) {
    try {
      const { prs: raw, complete } = await collectMerged(gh, repo, since, today, warnings);
      if (!complete) truncatedRepos.add(repo);
      try {
        for (const pr of await gh.openPrs({ repo, warn: (message) => warnings.push(`gh: ${repo} ${message}`) })) {
          if (!raw.has(pr.number) && (pr.mergedAt || pr.state !== 'CLOSED')) raw.set(pr.number, pr);
        }
      } catch (error) {
        warnings.push(`gh: ${repo} consulta de abertos falhou (${error.code ?? error.status ?? 'erro'}); só os mergeados entram`);
      }
      for (const p of raw.values()) {
        const { comments, truncated } = await collectComments(gh, repo, p);
        if (truncated) warnings.push(`gh: ${repo}#${p.number} tem mais de 100 comentários; só os primeiros foram lidos`);
        prs.push({ number: p.number, repo, truncated, headRefOid: p.headRefOid, headRefName: p.headRefName, body: p.body, labels: (p.labels ?? []).map((l) => l.name),
          createdAt: p.createdAt, mergedAt: p.mergedAt ?? null, mergeCommit: p.mergeCommit, firstCommitAt: p.commits?.[0]?.committedDate,
          lastCommitAt: p.commits?.at(-1)?.committedDate,
          comments: comments.map(({ body, createdAt, lastEditedAt, includesCreatedEdit, author }) => ({ body, createdAt, lastEditedAt, includesCreatedEdit, author })) });
      }
    } catch (error) {
      truncatedRepos.add(repo);
      warnings.push(`gh: ${repo} ignorado (${error.code ?? error.status ?? 'erro'})`);
    }
  }
  const issues = [];
  const ids = [...new Set(prs.map((p) => /^Issue:[ \t]+([A-Z]+-\d+)/im.exec(p.body ?? '')?.[1]).filter(Boolean))];
  for (const id of ids) {
    try {
      const createdAt = await linear.issueCreatedAt(id);
      if (createdAt) issues.push({ id, createdAt });
    } catch (error) {
      warnings.push(`linear: ${id} sem data de abertura (${error.code ?? error.status ?? 'erro'})`);
    }
  }
  return { prs, issues, warnings, truncatedRepos };
}

const COMMENT_FIELDS = 'pageInfo { hasNextPage endCursor } nodes { body createdAt lastEditedAt author { login } includesCreatedEdit }';
const QUERY = `query($q: String!, $after: String) { search(query: $q, type: ISSUE, first: ${PAGE}, after: $after) {
  pageInfo { hasNextPage endCursor }
  nodes { ... on PullRequest { number headRefName body createdAt mergedAt state headRefOid mergeCommit { oid }
    labels(first: 20) { nodes { name } }
    first: commits(first: 1) { nodes { commit { committedDate } } }
    last: commits(last: 1) { nodes { commit { committedDate } } }
    comments(first: 100) { ${COMMENT_FIELDS} } } } } }`;
const COMMENTS_QUERY = `query($owner: String!, $name: String!, $number: Int!, $after: String!) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) { comments(first: 100, after: $after) { ${COMMENT_FIELDS} } }
  }
}`;

// Real gh: GraphQL search with 30 PRs per page, so the node limit holds; each repo keeps its cursor between pages.
function realGh(envFor) {
  const cursors = new Map();
  const fetchPage = (repo, q, after) => {
    const args = ['api', 'graphql', '-f', `query=${QUERY}`, '-f', `q=${q}`];
    if (after) args.push('-f', `after=${after}`);
    const env = envFor(repo);
    let search;
    try {
      ({ search } = JSON.parse(run('gh', args, env)).data);
    } catch (error) {
      throw Object.assign(new Error(searchErrorMessage(error, env)), { code: error.code, status: error.status });
    }
    const prs = search.nodes.filter((n) => n.number).map((n) => ({ ...n, labels: n.labels.nodes,
      commits: [n.first.nodes[0]?.commit, n.last.nodes[0]?.commit].filter(Boolean), comments: n.comments.nodes, commentsPageInfo: n.comments.pageInfo }));
    return { prs, next: search.pageInfo.hasNextPage ? search.pageInfo.endCursor : undefined };
  };
  return {
    async mergedPrs({ repo, since, until, page }) {
      if (page > 1 && !cursors.get(repo)) return [];
      const range = until ? `${since}..${until}` : `>=${since}`;
      const { prs, next } = fetchPage(repo, `repo:${repo} is:pr is:merged merged:${range}`, page === 1 ? undefined : cursors.get(repo));
      cursors.set(repo, next);
      return prs;
    },
    async commentsPage({ repo, number, after }) {
      const [owner, name] = repo.split('/');
      const args = ['api', 'graphql', '-f', `query=${COMMENTS_QUERY}`, '-f', `owner=${owner}`,
        '-f', `name=${name}`, '-F', `number=${number}`, '-f', `after=${after}`];
      const { nodes, pageInfo } = JSON.parse(run('gh', args, envFor(repo))).data.repository.pullRequest.comments;
      return { comments: nodes, commentsPageInfo: pageInfo };
    },
    async openPrs({ repo, warn }) {
      const all = [];
      const seen = new Set();
      for (let after; ;) {
        const { prs, next } = fetchPage(repo, `repo:${repo} is:pr is:open`, after);
        if (all.length + prs.length >= SEARCH_LIMIT) {
          warn('a busca de abertos atingiu o limite de 1.000 PRs; o resultado pode estar truncado');
          return all.concat(prs.slice(0, SEARCH_LIMIT - all.length));
        }
        all.push(...prs);
        if (!next) return all;
        if (seen.has(next)) {
          warn('a busca de abertos retornou um cursor repetido; o resultado pode estar truncado');
          return all;
        }
        seen.add(next);
        after = next;
      }
    },
  };
}

const realLinear = {
  async issueCreatedAt(id) {
    return JSON.parse(run('linear', ['issue', 'view', id, '--json', '--no-pager'], process.env)).createdAt;
  },
};

export async function main(args, { runsDir }) {
  const { values } = parseArgs({ args, options: { since: { type: 'string' } } });
  const since = values.since ?? new Date(Date.now() - 30 * 24 * HOUR).toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(since)) throw new Error('Uso: delegate.mjs metrics [--since AAAA-MM-DD]');
  let config = {};
  try { config = JSON.parse(readFileSync(join(homedir(), '.claude', 'context', 'config.json'), 'utf8')); } catch { /* no local context: no owners */ }
  const warnings = [];
  const envs = new Map();
  const argosAuthor = typeof config.argosAuthor === 'string' ? config.argosAuthor.trim() : '';
  if (!argosAuthor) warnings.push('metrics: aviso: argosAuthor ausente. Os sinais do Argos não contam.');
  const accounts = new Map(Object.entries(config.accounts ?? {}).map(([owner, account]) => [owner.toLowerCase(), account]));
  const repos = [];
  for (const owner of config.owners ?? []) {
    const account = accounts.get(owner.toLowerCase());
    if (!account) warnings.push(`metrics: aviso: dono ${owner} sem conta em accounts.`);
    try {
      const env = { ...process.env };
      if (account) env.GH_TOKEN = run('gh', ['auth', 'token', '--user', account], process.env).trim();
      envs.set(owner.toLowerCase(), env);
      for (const { nameWithOwner } of JSON.parse(run('gh', ['repo', 'list', owner, '--no-archived', '--limit', '200', '--json', 'nameWithOwner'], env))) repos.push(nameWithOwner);
    } catch (error) {
      warnings.push(`metrics: aviso: dono ${owner} ignorado (${error.code ?? error.status ?? 'erro'}).`);
    }
  }
  const { prs, issues, truncatedRepos, warnings: found } = await collect({ gh: realGh((repo) => envs.get(repo.split('/')[0].toLowerCase())), linear: realLinear, since, repos });
  warnings.push(...found.filter((w) => !w.startsWith('linear:')).map((w) => `metrics: aviso: ${w}.`));
  const noLinear = found.filter((w) => w.startsWith('linear:')).length;
  if (noLinear) warnings.push(`metrics: aviso: linear CLI indisponível ou falhou em ${noLinear} issue(s); sem leadTimeHours nelas.`);
  const metas = [];
  const dir = runsDir();
  if (existsSync(dir)) {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      try { if (e.isDirectory()) metas.push(JSON.parse(readFileSync(join(dir, e.name, 'meta.json'), 'utf8'))); } catch { /* run without readable meta */ }
    }
  }
  const authorsByRepo = new Map(repos.map((repo) => {
    const account = accounts.get(repo.split('/')[0].toLowerCase());
    return [repo, new Set([account, argosAuthor].filter(Boolean).map((login) => login.toLowerCase()))];
  }));
  const out = aggregate({ prs, metas, issues, truncatedRepos, since, now: Date.now(), authorsByRepo });
  if (out.plannerTrigger.windowDays < PLANNER_WINDOW_DAYS) {
    warnings.push(`metrics: aviso: plannerTrigger tem ${out.plannerTrigger.windowDays} dias dos ${PLANNER_WINDOW_DAYS} previstos.`);
  }
  return { lines: [...warnings, ...render(out)], status: 'completed' };
}
