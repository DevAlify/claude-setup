#!/usr/bin/env node
// Bridge from the Claude orchestrator to the Codex CLI. Deterministic per role:
// the card names the role, roles.json pins model, effort, agent and skills.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const SCHEMA = join(HERE, 'result.schema.json');
export const MAX_FIX_ROUNDS = 2;
const REQUIRED = ['Issue', 'Função', 'Repositório', 'Objetivo', 'Critérios de aceite', 'Verificação'];

const roles = () => JSON.parse(readFileSync(join(HERE, 'roles.json'), 'utf8'));

export function resolveRole(name) {
  const all = roles();
  const role = all[name];
  if (!role) throw new Error(`unknown role "${name}"; known: ${Object.keys(all).join(', ')}`);
  if (role.executor !== 'codex') throw new Error(`role "${name}" runs on ${role.executor}, not codex`);
  return { name, ...role };
}

export function cardField(card, field) {
  return card.match(new RegExp(`^${field}:[ \\t]*(.*)$`, 'm'))?.[1].trim() ?? '';
}

export function validateCard(card) {
  // A field counts when it has a value on its line or a list item right below.
  const missing = REQUIRED.filter(f => !new RegExp(`^${f}:[ \\t]*(\\S|\\r?\\n[ \\t]*- )`, 'm').test(card));
  if (missing.length) throw new Error(`card missing fields: ${missing.join(', ')}`);
  return card;
}

export const stripFrontmatter = md => md.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');

export function buildPrompt({ agentBody, role, card }) {
  return [
    agentBody?.trim(),
    role.skills?.length ? `Use as skills: ${role.skills.join(', ')}.` : '',
    '# Tarefa',
    card.trim(),
    '# Retorno',
    'Rode o comando de Verificação antes de encerrar. A resposta final segue o JSON do schema: status, summary, files, verification, risks.',
  ].filter(Boolean).join('\n\n');
}

const pin = role => ['-m', role.model, '-c', `model_reasoning_effort=${role.effort}`];

// gitDir: the main repo's .git. A worktree commits into it, so the sandbox must allow it.
export const buildExecArgs = ({ role, worktree, gitDir, runDir }) =>
  ['exec', ...pin(role), '-s', 'workspace-write', '-C', worktree, '--add-dir', gitDir, '--json', '--output-schema', SCHEMA, '-o', join(runDir, 'final.json'), '-'];

export const buildResumeArgs = ({ role, threadId, runDir }) =>
  ['exec', 'resume', threadId, ...pin(role), '--json', '--output-schema', SCHEMA, '-o', join(runDir, 'final.json'), '-'];

export const buildReviewArgs = ({ role, base, runDir }) =>
  ['exec', 'review', '--base', base, ...pin(role), '--json', '-o', join(runDir, 'review.md')];

export function parseEvents(text) {
  let threadId = null;
  const usage = { input_tokens: 0, cached_input_tokens: 0, output_tokens: 0 };
  for (const line of text.split(/\r?\n/)) {
    let event;
    try { event = JSON.parse(line); } catch { continue; }
    if (event.type === 'thread.started') threadId = event.thread_id;
    if (event.type === 'turn.completed') for (const key of Object.keys(usage)) usage[key] += event.usage?.[key] ?? 0;
  }
  return { threadId, usage };
}
