import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, delimiter } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const HOOK = join(ROOT, 'hooks', 'agent-return.mjs');
const SENTINEL = 'SENTINELWORD';
const RET = 'Status: DONE\nsummary: ok';

function sandbox() {
  const base = mkdtempSync(join(tmpdir(), 'agent-return-'));
  const agents = join(base, 'agents');
  const returns = join(base, 'returns');
  mkdirSync(agents);
  writeFileSync(join(agents, 'backend-engineer.md'), '---\nname: backend-engineer\n---\n');
  const run = (input, extraEnv = {}) =>
    spawnSync(process.execPath, [HOOK], {
      input: typeof input === 'string' ? input : JSON.stringify({ session_id: 's/1', cwd: base, agent_id: 'a1', ...input }),
      encoding: 'utf8',
      env: { ...process.env, AGENT_RETURNS_DIR: returns, AGENT_DIRS: agents, ...extraEnv },
    });
  const log = () => {
    try {
      const f = readdirSync(returns);
      assert.equal(f.length, 1);
      return readFileSync(join(returns, f[0]), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    } catch (e) {
      if (e.code === 'ENOENT') return [];
      throw e;
    }
  };
  return { base, returns, run, log, done: () => rmSync(base, { recursive: true, force: true }) };
}

const stop = (o = {}) => ({ hook_event_name: 'SubagentStop', agent_type: 'backend-engineer', stop_hook_active: false, last_assistant_message: 'all good', ...o });

test('stop with Retorno does not block and logs has_return true', () => {
  const s = sandbox();
  const r = s.run(stop({ last_assistant_message: `Done.\n\n- Status: \`DONE_WITH_CONCERNS\`\n${SENTINEL}` }));
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '');
  const [l] = s.log();
  assert.equal(l.event, 'stop');
  assert.equal(l.has_return, true);
  assert.equal(l.status, 'DONE_WITH_CONCERNS');
  assert.equal(l.blocked, false);
  s.done();
});

test('stop without Retorno from a house agent blocks once with the documented JSON', () => {
  const s = sandbox();
  const r = s.run(stop());
  assert.equal(r.status, 0);
  const out = JSON.parse(r.stdout);
  assert.equal(out.decision, 'block');
  assert.match(out.reason, /Retorno/);
  assert.match(out.reason, /Status/);
  assert.deepEqual(s.log().map((l) => [l.event, l.has_return, l.blocked]), [['stop', false, true]]);
  s.done();
});

test('stop_hook_active true never blocks', () => {
  const s = sandbox();
  const r = s.run(stop({ stop_hook_active: true }));
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '');
  assert.equal(s.log()[0].blocked, false);
  s.done();
});

test('agent outside the house is logged and never blocked', () => {
  const s = sandbox();
  for (const t of ['general-purpose', '', 'plugin:thing', '../etc/passwd']) {
    const r = s.run(stop({ agent_type: t }));
    assert.equal(r.status, 0);
    assert.equal(r.stdout, '');
  }
  const l = s.log();
  assert.equal(l.length, 4);
  assert.ok(l.every((x) => x.has_return === false && x.blocked === false));
  s.done();
});

test('house agent is also found in the cwd .claude/agents folder', () => {
  const s = sandbox();
  mkdirSync(join(s.base, '.claude', 'agents'), { recursive: true });
  writeFileSync(join(s.base, '.claude', 'agents', 'local-one.md'), '');
  const r = s.run(stop({ agent_type: 'local-one' }));
  assert.equal(JSON.parse(r.stdout).decision, 'block');
  s.done();
});

test('SubagentHandback delivery with Retorno, then closing text only, does not block', () => {
  const s = sandbox();
  const p = s.run({ hook_event_name: 'PostToolUse', tool_name: 'SubagentHandback', agent_type: 'backend-engineer', tool_input: { message: `${RET}\n${SENTINEL}` } });
  assert.equal(p.status, 0);
  assert.equal(p.stdout, '');
  const r = s.run(stop({ last_assistant_message: 'Report delivered.' }));
  assert.equal(r.stdout, '');
  const l = s.log();
  assert.deepEqual(l.map((x) => [x.event, x.has_return]), [['handback', true], ['stop', true]]);
  s.done();
});

test('handback without Retorno does not excuse the stop, and another agent_id does not either', () => {
  const s = sandbox();
  s.run({ hook_event_name: 'PostToolUse', tool_name: 'SubagentHandback', agent_type: 'backend-engineer', tool_input: { message: 'just prose' } });
  assert.equal(JSON.parse(s.run(stop()).stdout).decision, 'block');
  const s2 = sandbox();
  s2.run({ hook_event_name: 'PostToolUse', tool_name: 'SubagentHandback', agent_id: 'other', agent_type: 'backend-engineer', tool_input: { message: RET } });
  assert.equal(JSON.parse(s2.run(stop()).stdout).decision, 'block');
  s.done();
  s2.done();
});

test('start and Agent delivery log one line each', () => {
  const s = sandbox();
  s.run({ hook_event_name: 'SubagentStart', agent_type: 'backend-engineer' });
  s.run({ hook_event_name: 'PostToolUse', tool_name: 'Agent', agent_id: undefined, tool_input: { prompt: SENTINEL }, tool_response: { status: 'async_launched', agentId: 'bg9', content: [{ type: 'text', text: SENTINEL }] } });
  const l = s.log();
  assert.equal(l.length, 2);
  assert.equal(l[0].event, 'start');
  assert.equal(l[0].agent_id, 'a1');
  assert.equal(l[1].event, 'agent_tool');
  assert.equal(l[1].agent_id, 'bg9');
  assert.equal(l[1].tool_status, 'async_launched');
  s.done();
});

test('invalid stdin, unknown event and missing fields exit 0 silently', () => {
  const s = sandbox();
  for (const input of ['not json', '', '[]', 'null', JSON.stringify({ hook_event_name: 'Nope' }), JSON.stringify({ hook_event_name: 'SubagentStop' })]) {
    const r = s.run(input);
    assert.equal(r.status, 0, input);
    assert.equal(r.stdout, '', input);
  }
  s.done();
});

test('unwritable log folder fails open', () => {
  const s = sandbox();
  writeFileSync(join(s.base, 'file'), '');
  const r = s.run(stop(), { AGENT_RETURNS_DIR: join(s.base, 'file', 'sub') });
  assert.equal(r.status, 0);
  assert.equal(JSON.parse(r.stdout).decision, 'block');
  s.done();
});

test('the log never contains message text', () => {
  const s = sandbox();
  s.run({ hook_event_name: 'SubagentStart', agent_type: 'backend-engineer', prompt: SENTINEL });
  s.run({ hook_event_name: 'PostToolUse', tool_name: 'SubagentHandback', agent_type: 'backend-engineer', tool_input: { message: `${RET} ${SENTINEL}` } });
  s.run({ hook_event_name: 'PostToolUse', tool_name: 'Agent', tool_input: { prompt: SENTINEL }, tool_response: { status: 'completed', agentId: 'a1', content: SENTINEL } });
  s.run(stop({ last_assistant_message: `${SENTINEL} nothing`, agent_transcript_path: `/x/${SENTINEL}.jsonl`, transcript_path: `/x/${SENTINEL}` }));
  const raw = readFileSync(join(s.returns, readdirSync(s.returns)[0]), 'utf8');
  assert.ok(raw.length > 0);
  assert.ok(!raw.includes(SENTINEL));
  s.done();
});

test('session id is sanitised into the file name', () => {
  const s = sandbox();
  s.run({ session_id: '../../x y', hook_event_name: 'SubagentStart', agent_type: 'a' });
  assert.deepEqual(readdirSync(s.returns), ['.._.._x_y.jsonl']);
  s.done();
});

// ---- real contracts ----

const { detect, VALUES } = await import(pathToFileURL(HOOK).href);

function retornoSections() {
  const out = [];
  for (const dir of ['agents', 'agents/on-demand']) {
    for (const f of readdirSync(join(ROOT, dir)).filter((n) => n.endsWith('.md'))) {
      const txt = readFileSync(join(ROOT, dir, f), 'utf8');
      const m = txt.match(/^## Retorno\s*\n([\s\S]*?)(?=^## |(?![\s\S]))/m);
      out.push({ f: `${dir}/${f}`, section: m ? m[1] : null });
    }
  }
  return out;
}

test('every agent contract asks for a return form the detector recognises', () => {
  const sections = retornoSections();
  assert.ok(sections.length >= 30);
  for (const { f, section } of sections) {
    assert.ok(section, `${f}: no Retorno section`);
    const lines = section.split('\n');
    const keyed = lines.filter((l) => /\b(status|verdict|veredito)\b/i.test(l));
    assert.ok(keyed.length, `${f}: Retorno names no status or verdict`);
    let checked = 0;
    for (const l of keyed) {
      const isStatus = /status/i.test(l) && !/verdict/i.test(l);
      const key = /veredito/i.test(l) ? 'Veredito' : isStatus ? 'Status' : 'verdict';
      const body = isStatus ? l.replace(/\([^)]*\)/g, '') : l;
      const tokens = body.match(/\b[A-Z][A-Z_]{3,}\b/g) || [];
      for (const t of tokens) {
        if (t === 'JSON') continue;
        assert.ok(VALUES.includes(t), `${f}: contract value ${t} is not recognised`);
        const sample = key === 'verdict' ? `{"verdict": "${t}"}` : `- **${key}**: \`${t}\``;
        assert.ok(detect(sample), `${f}: form for ${t} not detected`);
        checked++;
      }
    }
    assert.ok(checked, `${f}: no contract value found`);
  }
});

test('detector accepts the plain, bold, backtick and JSON forms and rejects prose', () => {
  for (const ok of ['Status: DONE', '- Status: `BLOCKED`', '**Status:** NEEDS_SPLIT', '- `verdict`: `APPROVE`', '{"verdict": "CHANGES_REQUIRED"}', 'Veredito: PROVADO_COM_RESSALVAS', 'Status: OK']) assert.ok(detect(ok), ok);
  for (const no of ['', 'all done, status is fine', 'Status: maybe', 'I am DONE', 'previous_status: DONE', 'old_verdict: APPROVE', 'xveredito: PROVADO']) assert.ok(!detect(no), no);
});
