import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const HOUR = 3600e3;
const LEVELS = ['simples', 'media', 'alta'];
const RECORD = /^review-record:[ \t]+(.*)$/;
const SMOKE = /^smoke:[ \t]+(?:PASS|FAIL)[ \t]+[a-f0-9]{40}$/i;
const READY_APPROX = 'Pronto para revisão é aproximado: vale o horário do último commit do cartão e, sem ele, o da abertura do PR.';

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
const field = (text, name) => new RegExp(`^${name}:[ \\t]*(.+?)[ \\t]*$`, 'im').exec(text)?.[1];

function describe(pr) {
  const comments = pr.comments ?? [];
  const records = matches(comments, RECORD).sort((a, b) => a.at - b.at).map(({ m }) =>
    Object.fromEntries(m[1].split(/\s+/).map((kv) => kv.split(/=(.*)/s).slice(0, 2))));
  const last = records.at(-1);
  const gravity = field(pr.body ?? '', 'Gravidade')?.toLowerCase();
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
    level: LEVELS.includes(last?.nivel) ? last.nivel : LEVELS.includes(gravity) ? gravity : 'media',
    issue: /^Issue:[ \t]+(\S+)/im.exec(pr.body ?? '')?.[1],
    fixes: /^Corrige[ \t]+#(\d+)/im.exec(pr.body ?? '')?.[1],
    firstCross: matches(comments, /^cross-review:[ \t]/).sort((a, b) => a.at - b.at)[0]?.at,
    finalReview: matches(comments, /^final-review:[ \t]/).sort((a, b) => a.at - b.at).at(-1)?.at,
    verified: matches(comments, SMOKE).length > 0,
  };
}

export function aggregate({ prs = [], metas = [], issues = [], now = Date.now() }) {
  const created = new Map(issues.map((i) => [i.id, i.createdAt]));
  const all = prs.map(describe);
  const merged = all.filter((d) => d.pr.mergedAt);
  const acc = {};
  const keep = (list, v) => v !== undefined && list.push(v);
  for (const d of merged) {
    const { pr } = d;
    const cell = ((acc[pr.repo] ??= {})[d.level] ??= { n: 0, lead: [], commit: [], review: [], merge: [], soFinal: 0, calls: { codex: 0, claude: 0 }, escapes: 0, simplesCandidates: 0, simplesPromoted: 0 });
    cell.n++;
    keep(cell.lead, created.has(d.issue) ? hours(created.get(d.issue), pr.mergedAt) : undefined);
    keep(cell.commit, hours(pr.firstCommitAt, pr.mergedAt));
    keep(cell.review, d.firstCross === undefined ? undefined : hours(pr.lastCommitAt ?? pr.createdAt, d.firstCross));
    keep(cell.merge, d.finalReview === undefined ? undefined : hours(d.finalReview, pr.mergedAt));
    cell.soFinal += d.soFinal;
    cell.calls.codex += d.calls.codex;
    cell.calls.claude += d.calls.claude;
    if (d.initial === 'simples') {
      cell.simplesCandidates++;
      if (d.level !== 'simples') cell.simplesPromoted++;
    }
  }
  // An escape (Corrige #n, with or without the escape label) counts at the level of its merged origin PR in the same repo.
  const origin = (d) => d.fixes && merged.find((o) => o.pr.repo === d.pr.repo && String(o.pr.number) === d.fixes);
  for (const d of all) {
    const o = origin(d);
    if (o) acc[o.pr.repo][o.level].escapes++;
  }
  const byRepoLevel = {};
  for (const [repo, levels] of Object.entries(acc)) {
    byRepoLevel[repo] = {};
    for (const [level, c] of Object.entries(levels)) {
      byRepoLevel[repo][level] = { count: c.n, leadTimeHours: stat(c.lead), commitToMergeHours: stat(c.commit),
        reviewWaitHours: stat(c.review), mergeWaitHours: stat(c.merge), soFinal: c.soFinal, calls: c.calls,
        escapes: c.escapes, simplesCandidates: c.simplesCandidates, simplesPromoted: c.simplesPromoted };
    }
  }
  const tally = { codex: { deliveries: 0, tokens: 0 }, claude: { deliveries: 0, tokens: 0 } };
  for (const m of metas) {
    const who = tally[m.routedTo?.executor ?? m.executor];
    if (!who || m.status !== 'DONE' || m.role === 'review' || m.role === 'plan-review') continue;
    who.deliveries++;
    who.tokens += (m.usage?.input_tokens ?? 0) + (m.usage?.output_tokens ?? 0);
  }
  const verified = merged.filter((d) => d.verified);
  const fixed = verified.filter((v) => merged.some((f) => f.fixes === String(v.pr.number) && f.pr.repo === v.pr.repo
    && Date.parse(f.pr.mergedAt) > Date.parse(v.pr.mergedAt)));
  return {
    readyForReviewApprox: READY_APPROX,
    byRepoLevel,
    open: all.filter((d) => !d.pr.mergedAt).map((d) => ({ repo: d.pr.repo, number: d.pr.number, ageHours: hours(d.pr.createdAt, now) })),
    byProvider: Object.fromEntries(Object.entries(tally).map(([k, v]) =>
      [k, { deliveries: v.deliveries, tokensPerDelivery: v.deliveries ? v.tokens / v.deliveries : 0 }])),
    deploys: { verified: verified.length, withHotfixOrRollback: fixed.length, fraction: verified.length ? fixed.length / verified.length : 0 },
  };
}

const fmt = (s) => (s.median === null ? '-' : `${s.median.toFixed(1)}/${s.p90.toFixed(1)}`);

export function render(out) {
  const rows = [];
  for (const [repo, levels] of Object.entries(out.byRepoLevel)) {
    for (const [l, c] of Object.entries(levels)) {
      rows.push(`metrics: ${repo} ${l} n=${c.count} lead=${fmt(c.leadTimeHours)} commit=${fmt(c.commitToMergeHours)} revisao=${fmt(c.reviewWaitHours)} merge=${fmt(c.mergeWaitHours)} so-final=${c.soFinal} chamadas=${c.calls.codex},${c.calls.claude} escapes=${c.escapes} simples=${c.simplesCandidates},${c.simplesPromoted}`);
    }
  }
  rows.push(`metrics: abertos=${out.open.length}${out.open.map((o) => ` ${o.repo}#${o.number}(${o.ageHours.toFixed(1)}h)`).join('')}`);
  for (const [k, v] of Object.entries(out.byProvider)) rows.push(`metrics: ${k} entregas=${v.deliveries} tokens/entrega=${Math.round(v.tokensPerDelivery)}`);
  rows.push(`metrics: deploys verificados=${out.deploys.verified} com-hotfix-ou-rollback=${out.deploys.withHotfixOrRollback} fracao=${out.deploys.fraction.toFixed(2)}`);
  rows.push(`metrics: ${out.readyForReviewApprox}`);
  return rows;
}

const run = (bin, args, env) => execFileSync(bin, args, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120_000, maxBuffer: 64 * 1024 * 1024 });

export async function main(args, { runsDir }) {
  const { values } = parseArgs({ args, options: { since: { type: 'string' } } });
  const since = values.since ?? new Date(Date.now() - 30 * 24 * HOUR).toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(since)) throw new Error('Uso: delegate.mjs metrics [--since AAAA-MM-DD]');
  let config = {};
  try { config = JSON.parse(readFileSync(join(homedir(), '.claude', 'context', 'config.json'), 'utf8')); } catch { /* no local context: no owners */ }
  const warnings = [];
  const prs = [];
  for (const owner of config.owners ?? []) {
    const account = Object.entries(config.accounts ?? {}).find(([n]) => n.toLowerCase() === owner.toLowerCase())?.[1];
    try {
      const env = { ...process.env };
      if (account) env.GH_TOKEN = run('gh', ['auth', 'token', '--user', account], process.env).trim();
      const repos = JSON.parse(run('gh', ['repo', 'list', owner, '--no-archived', '--limit', '200', '--json', 'nameWithOwner'], env));
      for (const { nameWithOwner: repo } of repos) {
        let list;
        try { list = JSON.parse(run('gh', ['pr', 'list', '--repo', `github.com/${repo}`, '--state', 'all', '--limit', '30',
          '--search', `created:>=${since}`, '--json', 'number,headRefName,body,labels,createdAt,mergedAt,commits,comments'], env)); }
        catch (error) { warnings.push(`metrics: aviso: ${repo} ignorado (${error.code ?? error.status ?? 'erro'}).`); continue; }
        for (const p of list) {
          prs.push({ number: p.number, repo, headRefName: p.headRefName, body: p.body, labels: (p.labels ?? []).map((l) => l.name),
            createdAt: p.createdAt, mergedAt: p.mergedAt ?? null, firstCommitAt: p.commits?.[0]?.committedDate, lastCommitAt: p.commits?.at(-1)?.committedDate,
            comments: (p.comments ?? []).map(({ body, createdAt }) => ({ body, createdAt })) });
        }
      }
    } catch (error) {
      warnings.push(`metrics: aviso: coleta do dono ${owner} falhou (${error.code ?? error.status ?? 'erro'}).`);
    }
  }
  const metas = [];
  const dir = runsDir();
  if (existsSync(dir)) {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      try { if (e.isDirectory()) metas.push(JSON.parse(readFileSync(join(dir, e.name, 'meta.json'), 'utf8'))); } catch { /* run without readable meta */ }
    }
  }
  const issues = [];
  const ids = [...new Set(prs.map((p) => /^Issue:[ \t]+([A-Z]+-\d+)/im.exec(p.body ?? '')?.[1]).filter(Boolean))];
  try {
    for (const id of ids) {
      const createdAt = JSON.parse(run('linear', ['issue', 'view', id, '--json', '--no-pager'], process.env)).createdAt;
      if (createdAt) issues.push({ id, createdAt });
    }
  } catch {
    if (ids.length) warnings.push('metrics: aviso: linear CLI indisponível ou falhou; sem leadTimeHours.');
  }
  return { lines: [...warnings, ...render(aggregate({ prs, metas, issues, now: Date.now() }))], status: 'completed' };
}
