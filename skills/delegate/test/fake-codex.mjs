// Stand-in for the Codex CLI in tests: emits a thread and usage, writes the -o file.
import { readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const out = args[args.indexOf('-o') + 1];
const prompt = readFileSync(0, 'utf8');
if (process.env.FAKE_CODEX_FAIL) {
  process.stderr.write('error: usage limit reached');
  process.exit(1);
}
console.log(JSON.stringify({ type: 'thread.started', thread_id: 'thread-123' }));
console.log(JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 10, cached_input_tokens: 4, output_tokens: 2 } }));
writeFileSync(out, out.endsWith('.json')
  ? (process.env.FAKE_CODEX_BAD_FINAL ? 'not json' : JSON.stringify({ status: 'DONE', summary: `prompt had ${prompt.length} chars`, files: [], verification: { command: 'true', output: '' }, risks: 'none' }))
  : 'no findings');
