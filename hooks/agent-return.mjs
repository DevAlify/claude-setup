#!/usr/bin/env node
// SubagentStart / SubagentStop / PostToolUse(Agent, SubagentHandback) hook: records metadata for every
// subagent and stops a house agent once when it ends without the Retorno block. Fails open on any error.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import { pathToFileURL } from "node:url";

// Longest first: the alternation must not stop at DONE inside DONE_WITH_CONCERNS.
export const VALUES = [
  "DONE_WITH_CONCERNS", "NEEDS_REVISION", "NEEDS_CONTEXT", "NEEDS_SPLIT", "DONE", "BLOCKED", "OK", "FAILED", "UNVERIFIED",
  "APPROVE_WITH_NOTES", "APPROVE", "CHANGES_REQUIRED", "BLOCK",
  "PROVADO_COM_RESSALVAS", "PROVADO", "REFUTADO",
];
// key, optional bold/backtick/quote noise, separator, noise, then a contract value
const RETURN_RE = new RegExp(`\\b(?:status|veredito|verdict)[*\`"']*\\s*[:=][\\s*\`"']*(${VALUES.join("|")})\\b`, "i");

// Returns the status or verdict value when the text carries a Retorno block, else "".
export function detect(text) {
  const m = typeof text === "string" ? RETURN_RE.exec(text) : null;
  return m ? m[1].toUpperCase() : "";
}

const REASON =
  "Você terminou sem o bloco Retorno do seu contrato. Reenvie agora o retorno completo no formato do seu agente, " +
  "começando pela linha de status (Status: DONE, DONE_WITH_CONCERNS, BLOCKED, NEEDS_CONTEXT ou NEEDS_SPLIT; " +
  "revisor: verdict; verifier: Veredito) e depois os campos pedidos. Se travou, devolva BLOCKED ou NEEDS_CONTEXT com a pergunta exata.";

const returnsDir = () =>
  process.env.AGENT_RETURNS_DIR ?? join(process.env.LOCALAPPDATA ?? join(homedir(), ".local", "state"), "agent-returns");

function isHouseAgent(type, cwd) {
  if (typeof type !== "string" || !/^[A-Za-z0-9._-]+$/.test(type)) return false;
  const home = process.env.AGENT_DIRS
    ? process.env.AGENT_DIRS.split(delimiter)
    : [join(homedir(), ".claude", "agents"), join(homedir(), ".claude", "agents", "on-demand")];
  if (typeof cwd === "string" && cwd) home.push(join(cwd, ".claude", "agents"));
  return home.some((d) => existsSync(join(d, `${type}.md`)));
}

const clip = (v) => (typeof v === "string" ? v.slice(0, 100) : "");

export function handle(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const ev = input.hook_event_name;
  const file = join(returnsDir(), `${clip(input.session_id).replace(/[^\w.-]/g, "_") || "unknown"}.jsonl`);
  const append = (rec) => {
    try {
      mkdirSync(returnsDir(), { recursive: true });
      appendFileSync(file, `${JSON.stringify({ ts: new Date().toISOString(), ...rec })}\n`);
    } catch {
      // a broken log must never hold an agent
    }
  };
  const priorReturn = (id) => {
    try {
      return readFileSync(file, "utf8").split("\n").some((l) => {
        if (!l) return false;
        const r = JSON.parse(l);
        return r.event === "handback" && r.agent_id === id && r.has_return === true;
      });
    } catch {
      return false;
    }
  };
  const agent_id = clip(input.agent_id);
  const agent_type = clip(input.agent_type);

  if (ev === "SubagentStart") {
    append({ event: "start", agent_id, agent_type });
  } else if (ev === "PostToolUse" && input.tool_name === "SubagentHandback") {
    const status = detect(input.tool_input?.message);
    append({ event: "handback", agent_id, agent_type, has_return: !!status, status });
  } else if (ev === "PostToolUse" && input.tool_name === "Agent") {
    const r = input.tool_response ?? {};
    append({ event: "agent_tool", agent_id: clip(r.agentId), tool_status: clip(r.status) });
  } else if (ev === "SubagentStop") {
    const status = detect(input.last_assistant_message);
    const has_return = !!status || (agent_id !== "" && priorReturn(agent_id));
    const blocked = !has_return && input.stop_hook_active !== true && isHouseAgent(input.agent_type, input.cwd);
    append({ event: "stop", agent_id, agent_type, has_return, status, blocked });
    if (blocked) return { decision: "block", reason: REASON };
  }
  return null;
}

function main() {
  try {
    let raw = "";
    try {
      raw = readFileSync(0, "utf8");
    } catch {
      return;
    }
    const out = handle(JSON.parse(raw));
    if (out) process.stdout.write(JSON.stringify(out));
  } catch {
    // fail open
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
