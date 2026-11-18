// Stand-in for the Codex CLI in tests: emits a thread and usage, writes the -o file.
import { readFileSync, writeFileSync, appendFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const out = args[args.indexOf('-o') + 1];
const prompt = readFileSync(0, 'utf8');
if (process.env.FAKE_CODEX_FAIL === 'events') {
  console.log(JSON.stringify({ type: 'thread.started', thread_id: 'thread-123' }));
  console.log(JSON.stringify({ type: 'turn.failed', error: { message: 'You’ve hit your usage limit. Upgrade to Pro (https://chatgpt.com/explore/pro)' } }));
  process.exit(1);
}
if (process.env.FAKE_CODEX_FAIL === 'capacity') {
  console.log(JSON.stringify({ type: 'turn.failed', error: { message: 'Selected model is at capacity. Please try a different model.' } }));
  process.exit(1);
}
if (process.env.FAKE_CODEX_FAIL === 'model') {
  console.log(JSON.stringify({ type: 'turn.failed', error: { message: 'model_not_found' } }));
  process.exit(1);
}
if (process.env.FAKE_CODEX_FAIL) {
  process.stderr.write('error: usage limit reached');
  process.exit(1);
}
console.log(JSON.stringify({ type: 'thread.started', thread_id: 'thread-123' }));
console.log(JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 10, cached_input_tokens: 4, output_tokens: 2 } }));
writeFileSync(join(out, '..', 'received-prompt.txt'), prompt);
if (out.endsWith('review.json')) {
  writeFileSync(out, process.env.FAKE_CODEX_BAD_FINAL ? 'not json' : JSON.stringify({ verdict: process.env.FAKE_CODEX_VERDICT ?? 'APPROVE', summary: 'reviewed', findings: [] }));
} else if (out.endsWith('.json')) {
  // Break the worktree's git repo so any later `git -C <worktree>` call fails,
  // simulating a broken sandbox for the commit-error test.
  if (process.env.FAKE_CODEX_BREAK_GIT) rmSync(join(process.cwd(), '.git'), { force: true });
  // Append, not overwrite: a resumed round must leave a genuinely new diff so
  // the bridge has something to commit again.
  if (!process.env.FAKE_CODEX_NO_CHANGE) appendFileSync(join(process.cwd(), 'fake-change.txt'), 'change\n');
  writeFileSync(out, process.env.FAKE_CODEX_BAD_FINAL
    ? 'not json'
    : JSON.stringify({ status: process.env.FAKE_CODEX_STATUS ?? 'DONE', summary: `prompt had ${prompt.length} chars`, files: [], verification: { command: 'true', output: '' }, risks: 'none', commit_message: process.env.FAKE_CODEX_NO_MESSAGE ? '' : 'chore: fake change' }));
} else {
  writeFileSync(out, 'no findings');
}
