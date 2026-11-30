#!/usr/bin/env node
// Read-only check: does this machine/account match the claude-setup repository?
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join as pjoin } from 'node:path';
const join = (...a) => a.join('/'); // forward slashes work on Windows too and keep check() platform-neutral
import { fileURLToPath } from 'node:url';

const MARKER = '# generated-by: sync-codex';
const FILES = ['CLAUDE.md', 'settings.json', 'hooks/guard.mjs', 'hooks/agent-return.mjs', 'hooks/skill-nudge.mjs', 'hooks/guard.config.json', 'skills/delegate/roles.json', 'docs/agent-template.md'];
const PLUGINS = [
  { key: 'superpowers@superpowers-marketplace', market: 'superpowers-marketplace', repo: 'obra/superpowers-marketplace' },
  { key: 'ponytail@ponytail', market: 'ponytail', repo: 'DietrichGebert/ponytail' },
];
const SYNC = 'node ~/.claude/skills/delegate/sync-codex.mjs';

export function check(env) {
  const { claudeHome, codexHome, run, exists, read } = env;
  const list = env.list || (() => []);
  const p = (...parts) => join(claudeHome, ...parts);
  const safeRun = (cmd, args) => { try { return run(cmd, args) || { status: 1, stdout: '' }; } catch { return { status: 1, stdout: '' }; } };
  const json = path => { try { return JSON.parse(read(path)); } catch { return null; } };
  const items = [];
  const add = (id, area, problems, okDetail, fix) =>
    items.push({ id, area, ok: !problems.length, detail: problems.length ? problems.join('; ') : okDetail, fix: problems.length ? fix : '' });

  // 1. repository
  const git = args => safeRun('git', ['-C', claudeHome, ...args]);
  const repo = [];
  const remotes = git(['remote', '-v']);
  if (remotes.status !== 0) repo.push('não é um repositório git');
  else {
    if (!/claude-setup/.test(remotes.stdout)) repo.push('sem remoto claude-setup');
    const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']).stdout.trim();
    if (branch !== 'main') repo.push(`branch é ${branch || 'desconhecida'}, esperado main`);
    const behind = git(['rev-list', '--count', 'HEAD..origin/main']);
    const n = Number(behind.stdout.trim());
    if (behind.status !== 0 || Number.isNaN(n)) repo.push('não deu para comparar com origin/main');
    else if (n > 0) repo.push(`${n} commit(s) atrás de origin/main`);
  }
  add('repo', 'repositório', repo, 'git em main, remoto claude-setup, em dia', 'git -C ~/.claude pull (se não for clone: ver "Instalar no Linux" no README)');

  // 2. files
  const missingFiles = FILES.filter(f => !exists(p(f)));
  add('files', 'arquivos', missingFiles.map(f => `falta ${f}`), 'arquivos do setup presentes', 'git -C ~/.claude pull (ou restaurar o arquivo do repositório)');

  const settings = json(p('settings.json'));

  // 3. hook
  const registered = (event, file) => Array.isArray(settings?.hooks?.[event]) && settings.hooks[event].some(e => (e.hooks || []).some(h => String(h.command || '').includes(file)));
  const hookProblems = [];
  if (!registered('PreToolUse', 'hooks/guard.mjs')) hookProblems.push('PreToolUse sem hooks/guard.mjs em settings.json');
  for (const ev of ['SubagentStart', 'SubagentStop', 'PostToolUse']) if (!registered(ev, 'hooks/agent-return.mjs')) hookProblems.push(`${ev} sem hooks/agent-return.mjs em settings.json`);
  for (const ev of ['SessionStart', 'PreToolUse']) if (!registered(ev, 'hooks/skill-nudge.mjs')) hookProblems.push(`${ev} sem hooks/skill-nudge.mjs em settings.json`);
  add('hook', 'hook', hookProblems, 'guard.mjs, agent-return.mjs e skill-nudge.mjs registrados', 'restaurar settings.json do repositório: git -C ~/.claude checkout -- settings.json');

  // 4. plugins
  const plug = [];
  const plugFix = [];
  for (const pl of PLUGINS) {
    if (!settings?.enabledPlugins?.[pl.key]) plug.push(`${pl.key} não habilitado`);
    if (!exists(p('plugins', 'cache', pl.market))) plug.push(`${pl.key} não instalado`);
    else continue;
    plugFix.push(`claude plugin marketplace add ${pl.repo}`, `claude plugin install ${pl.key}`);
  }
  if (plug.length && !plugFix.length) plugFix.push('restaurar enabledPlugins em settings.json do repositório');
  add('plugins', 'plugins', plug, 'superpowers e ponytail instalados', [...new Set(plugFix)].join('; '));

  // 5. agents
  const roles = json(p('skills', 'delegate', 'roles.json')) || {};
  const entries = Object.entries(roles).filter(([k, v]) => !k.startsWith('_') && v && typeof v === 'object');
  const agentNames = [...new Set(entries.map(([, v]) => v.agent).filter(Boolean))];
  const noAgent = agentNames.filter(a => !exists(p('agents', `${a}.md`)) && !exists(p('agents', 'on-demand', `${a}.md`)));
  add('agents', 'agentes', noAgent.map(a => `falta agents/${a}.md`), 'agentes de roles.json existem', 'git -C ~/.claude pull');

  // 6. codex sync
  const cdx = [];
  if (!exists(join(codexHome, 'AGENTS.md'))) cdx.push('falta AGENTS.md no Codex');
  const codexAgents = [...new Set(entries.filter(([, v]) => (v.executor === 'codex' || v.codex) && v.agent).map(([, v]) => v.agent))];
  for (const a of codexAgents) {
    const f = join(codexHome, 'agents', `${a}.toml`);
    let first = null;
    try { first = read(f).split(/\r?\n/, 1)[0]; } catch { /* missing */ }
    if (first === null) cdx.push(`falta agents/${a}.toml no Codex`);
    else if (first !== MARKER) cdx.push(`${a}.toml sem a marca generated-by`);
  }
  for (const f of list(join(codexHome, 'agents'))) {
    if (!f.endsWith('.toml') || codexAgents.includes(f.slice(0, -5))) continue;
    try { if (read(join(codexHome, 'agents', f)).split(/\r?\n/, 1)[0] === MARKER) cdx.push(`${f} sobra no Codex`); } catch { /* ignore */ }
  }
  add('codex', 'codex', cdx, 'Codex sincronizado', SYNC);

  // 7. tools
  const tools = [];
  for (const t of ['node', 'git', 'gh', 'codex', 'rtk', 'agent-browser']) {
    const r = safeRun(t, ['--version']);
    if (r.status !== 0) tools.push(`${t} não responde`);
    else if (t === 'node' && Number((/v?(\d+)/.exec(r.stdout) || [])[1]) < 24) tools.push(`node ${r.stdout.trim()} (precisa 24 ou maior)`);
  }
  add('tools', 'ferramentas', tools, 'node, git, gh, codex, rtk e agent-browser ok', 'instalar o que falta (node 24+: https://nodejs.org; gh: https://cli.github.com; codex: npm i -g @openai/codex; rtk: winget install rtk-ai.rtk ou brew install rtk; agent-browser: npm i -g agent-browser@0.41.2 && agent-browser install)');

  // 8. gh accounts
  const local = json(p('context', 'config.json'));
  const config = { ...(json(p('hooks', 'guard.config.json')) || {}), ...(local || {}) };
  const accounts = [...new Set(Object.values(config.accounts || {}))].filter(a => /^[\w-]+$/.test(a));
  const noAcc = accounts.filter(a => safeRun('gh', ['auth', 'token', '--user', a]).status !== 0);
  add('gh', 'github', noAcc.map(a => `conta ${a} sem login no gh`), 'contas do gh logadas', 'gh auth login');

  // 9. ssh aliases listed in the local context (config.json "ssh")
  const aliases = (Array.isArray(config.ssh) ? config.ssh : []).filter(a => /^[\w.-]+$/.test(a));
  const noAlias = aliases.filter(a => {
    const r = safeRun('ssh', ['-G', a]);
    const host = (/^hostname (.+)$/m.exec(r.stdout) || [])[1]?.trim();
    return !(r.status === 0 && host && host !== a);
  });
  add('ssh', 'ssh', noAlias.map(a => `apelido ${a} não definido`), aliases.length ? `apelidos ${aliases.join(', ')} definidos` : 'nenhum apelido ssh pedido pelo contexto', 'criar "Host <apelido>" (com HostName, User e IdentityFile) em ~/.ssh/config');

  // 9b. local context (warning only: the setup works without it)
  items.push({ id: 'context', area: 'contexto', ok: true, fix: '', detail: exists(p('context', 'CONTEXT.md')) ? 'contexto local em ~/.claude/context' : 'sem contexto local (~/.claude/context); setup roda genérico' });

  // 10. default model (warning only)
  const model = settings?.model;
  items.push({ id: 'model', area: 'modelo', ok: true, fix: '', detail: model && model !== 'opus' ? `modelo padrão local é ${model}; o repositório usa opus` : 'modelo padrão opus' });
  return items;
}

function realEnv() {
  const home = homedir();
  return {
    claudeHome: process.env.CLAUDE_HOME || pjoin(home, '.claude'),
    codexHome: process.env.CODEX_HOME || pjoin(home, '.codex'),
    home, platform: process.platform,
    // shell on Windows so .cmd shims (gh, codex) resolve; args are constants or validated names
    run: (cmd, args) => { const r = spawnSync(cmd, args, { encoding: 'utf8', shell: process.platform === 'win32', timeout: 15000 }); return { status: r.error ? 127 : r.status, stdout: r.stdout || '' }; },
    exists: existsSync,
    read: path => readFileSync(path, 'utf8'),
    list: dir => { try { return readdirSync(dir); } catch { return []; } },
  };
}

function main() {
  const items = check(realEnv());
  const missing = items.filter(i => !i.ok);
  if (process.argv.includes('--json')) console.log(JSON.stringify(items, null, 2));
  else {
    for (const i of items) {
      console.log(`${i.ok ? 'ok   ' : 'FALTA'} [${i.area}] ${i.detail}`);
      if (!i.ok) console.log(`       correção: ${i.fix}`);
    }
    console.log(missing.length ? `\n${missing.length} item(ns) faltando de ${items.length}.` : `\nTudo certo (${items.length} itens).`);
  }
  process.exit(missing.length ? 1 : 0);
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main();
