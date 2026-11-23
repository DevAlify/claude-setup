import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { decide, realDeps } from "../guard.mjs";

const config = { owners: ["DevAlify"], accounts: { DevAlify: "DevAlify" } };
const SHA = "a".repeat(40);
const POLICY_MAIN = "b".repeat(40);
const POLICY_URL = "https://github.com/DevAlify/claude-setup/pull/5";
const MATCHED_MERGE = `gh pr merge 5 --merge --match-head-commit ${SHA}`;
const GRAVITY_MAP_REF = "refs/remotes/origin/main:skills/delegate/gravity-map.json";
const REPO = "DevAlify/claude-setup";
const gravityMap = new URL("../../skills/delegate/gravity-map.json", import.meta.url);
const runsDir = process.env.AGENT_RUNS_DIR
  ?? join(process.env.LOCALAPPDATA ?? join(homedir(), ".local", "state"), "agent-runs");
const stateFile = join(runsDir, "queue", "devalify-claude-setup.json");

const info = (overrides = {}) => ({
  url: POLICY_URL,
  headRefOid: SHA,
  reviewDecision: "",
  labels: [],
  comments: [],
  ...overrides,
});

function realMerge({ mode = "valer", prChanges, guardConfig = config, state, rawState } = {}) {
  const map = JSON.parse(readFileSync(gravityMap, "utf8"));
  map.repos[REPO].mode = mode;
  const pr = info({ ...docsPr, ...prChanges });
  const deps = realDeps("/x", guardConfig, {
    now: () => 0,
    readQueueState: (path) => {
      assert.equal(path, stateFile);
      if (rawState !== undefined) return rawState;
      if (state !== undefined) return JSON.stringify(state);
      throw Object.assign(new Error("fixture state missing"), { code: "ENOENT" });
    },
    exec: (bin, args) => {
      if (bin === "git" && args[0] === "show") {
        assert.deepEqual(args, ["show", GRAVITY_MAP_REF]);
        return JSON.stringify(map);
      }
      if (bin === "git") {
        assert.deepEqual(args, ["remote", "get-url", "origin"]);
        return `https://github.com/${REPO}.git`;
      }
      assert.equal(bin, "gh");
      if (args[0] === "auth") return "fixture-token\n";
      if (args[0] === "api") {
        assert.equal(args.at(-1), `repos/${REPO}/git/ref/heads/main`);
        return `${POLICY_MAIN}\n`;
      }
      assert.deepEqual(args.slice(0, 2), ["pr", "view"]);
      return JSON.stringify({
        ...pr,
        comments: pr.comments.map(({ body, author }) => ({ body, author: { login: author } })),
      });
    },
  });
  return decide({ tool: "Bash", command: MATCHED_MERGE, cwd: "/x" }, { ...deps, env: {} });
}

const sign = (body, author = "DevAlify") => ({ body, author });
const simpleSignals = [
  sign(`cross-review: APPROVE cross-reviewer ${SHA}`),
  sign(`integrate: PASS head=${SHA} base=${POLICY_MAIN}`),
  sign(`final-review: APPROVE cross-reviewer ${SHA}`),
];
const docsPr = {
  body: "Gravidade: simples",
  comments: simpleSignals,
  changedFiles: 1,
  files: [{ path: "docs/x.md", changeType: "MODIFIED" }],
};
const repoPause = { paused: true, reason: "maintenance window" };
const simplePause = { pausedLevels: { simples: { reason: "review pause" } } };
const techLead = `final-review: APPROVE tech-lead ${SHA}`;

test("guard-queue: 1 valer blocks a paused repository", () => {
  const result = realMerge({ state: repoPause, prChanges: { comments: [...simpleSignals, sign(techLead)] } });
  assert.equal(result?.decision, "deny");
  assert.match(result.reason, /pausado.*maintenance window/i);
  assert.match(result.reason, /queue <repo> --resume/);
});

for (const [scenario, approval] of [
  ["missing", null],
  ["abbreviated", sign(`final-review: APPROVE tech-lead ${SHA.slice(0, 7)}`)],
  ["stale", sign(`final-review: APPROVE tech-lead ${POLICY_MAIN}`)],
  ["from an unapproved author", sign(techLead, "other-user")],
  ["inside a code fence", sign("```\n" + techLead + "\n```")],
  ["from Argos", sign(`final-review: APPROVE argos ${SHA}`, "argos-da-casa")],
]) {
  test(`guard-queue: 1 valer blocks a simple floor when tech-lead approval is ${scenario}`, () => {
    const result = realMerge({
      state: simplePause,
      guardConfig: { ...config, argosAuthor: "argos-da-casa" },
      prChanges: { comments: [...simpleSignals, ...(approval ? [approval] : [])] },
    });
    assert.equal(result?.decision, "deny");
    assert.match(result.reason, /simples pausado.*review pause/i);
    assert.match(result.reason, /final-review.*tech-lead/);
  });
}

test("guard-queue: 1 valer allows a paused simple floor with tech-lead approval for the current HEAD", () => {
  const result = realMerge({ state: simplePause, prChanges: { comments: [...simpleSignals, sign(techLead)] } });
  assert.equal(result, null, result?.reason);
});

for (const [floor, path] of [["media", "CLAUDE.md"], ["alta", "hooks/guard.mjs"]]) {
  test(`guard-queue: 1 a simple pause leaves the ${floor} floor unaffected`, () => {
    const result = realMerge({
      state: simplePause,
      guardConfig: { ...config, argosAuthor: "argos-da-casa" },
      prChanges: {
        files: [{ path, changeType: "MODIFIED" }],
        comments: [...simpleSignals, sign(`final-review: APPROVE argos ${SHA}`, "argos-da-casa"),
          sign(`gate: seguranca PASS ${SHA}`)],
      },
    });
    assert.equal(result, null, result?.reason);
  });
}

test("guard-queue: 1 a simple path floor is still paused when the declared level is higher", () => {
  const result = realMerge({
    state: simplePause,
    guardConfig: { ...config, argosAuthor: "argos-da-casa" },
    prChanges: {
      body: "Gravidade: media",
      comments: [...simpleSignals, sign(`final-review: APPROVE argos ${SHA}`, "argos-da-casa")],
    },
  });
  assert.equal(result?.decision, "deny");
  assert.match(result.reason, /simples pausado/);
});

for (const [scenario, state] of [["missing", undefined], ["resumed", { paused: false, reason: repoPause.reason }]]) {
  test(`guard-queue: 1 valer allows an eligible PR when queue state is ${scenario}`, () => {
    const result = realMerge({ state });
    assert.equal(result, null, result?.reason);
  });
}

test("guard-queue: 1 valer denies a merge when queue state is malformed JSON", () => {
  const result = realMerge({ rawState: "{invalid" });
  assert.equal(result?.decision, "deny");
  assert.ok(result.reason.includes(stateFile), result.reason);
});

for (const state of [repoPause, simplePause]) {
  test(`guard-queue: 1 aviso reports a ${state.paused ? "repository" : "simple floor"} pause without denying`, () => {
    const result = realMerge({ mode: "aviso", state });
    assert.equal(result?.decision, undefined, result?.reason);
    assert.match(result?.warning ?? "", /pausado/);
    assert.ok(result.warning.includes(state.reason ?? state.pausedLevels.simples.reason));
  });
}

test("guard-queue: 1 the displayed reason has no controls and is limited to 200 characters", () => {
  const result = realMerge({
    state: { paused: true, reason: "\n\u001b\u0085\u202e" + "x".repeat(201) + "end" },
  });
  assert.equal(result?.decision, "deny");
  assert.doesNotMatch(result.reason, /[\p{Cc}\p{Cf}]/u);
  assert.match(result.reason, /x{200}(?!x)/);
  assert.doesNotMatch(result.reason, /x{201}|xend/);
});

for (const path of ["package.json", "app/package-lock.json"]) {
  const files = [{ path, changeType: "MODIFIED" }];

  test(`guard-queue: 2 valer requires the dependency gate for ${path}`, () => {
    const result = realMerge({ prChanges: { files } });
    assert.equal(result?.decision, "deny");
    assert.match(result.reason, /gate dependencias sem resultado/);
  });

  test(`guard-queue: 2 valer accepts the current HEAD dependency gate for ${path}`, () => {
    const result = realMerge({ prChanges: {
      files,
      comments: [...simpleSignals, sign(`gate: dependencias PASS ${SHA}`)],
    } });
    assert.equal(result, null, result?.reason);
  });
}

test("guard-queue: 2 valer keeps declared gates when inferring the dependency gate", () => {
  const result = realMerge({ prChanges: {
    files: [{ path: "package.json", changeType: "MODIFIED" }],
    body: "Gravidade: simples\nGates: aceite",
    comments: [...simpleSignals, sign(`gate: dependencias PASS ${SHA}`)],
  } });
  assert.equal(result?.decision, "deny");
  assert.match(result.reason, /gate aceite sem resultado/);
});

test("guard-queue: 2 valer requires no extra gate for a docs-only PR", () => {
  const result = realMerge();
  assert.equal(result, null, result?.reason);
});

test("guard-queue: 2 valer requires high-level plus declared gates when files are unavailable", () => {
  const result = realMerge({ prChanges: {
    files: undefined,
    body: "Gravidade: simples\nGates: aceite",
    comments: [...simpleSignals, sign(techLead)],
  } });
  assert.equal(result?.decision, "deny");
  assert.match(result.reason, /gate seguranca sem resultado/);
  assert.match(result.reason, /gate aceite sem resultado/);
  assert.doesNotMatch(result.reason, /gate dependencias/);
});
