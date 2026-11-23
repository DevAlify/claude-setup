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
const LOCAL_POLICY_PATH = ".claude/gravity.json";
const LOCAL_POLICY_REF = `refs/remotes/origin/main:${LOCAL_POLICY_PATH}`;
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

function realMerge({
  mode = "valer", prChanges, guardConfig = config, state, rawState, localPolicy,
  checkout = REPO, origin = `https://github.com/${checkout}.git`,
  command = MATCHED_MERGE, onLocalRead, spawn = () => assert.fail("unexpected ssh invocation"),
} = {}) {
  const map = JSON.parse(readFileSync(gravityMap, "utf8"));
  map.repos[REPO].mode = mode;
  const pr = info({ ...docsPr, ...prChanges });
  const deps = realDeps("/x", guardConfig, {
    now: () => 0,
    spawn,
    readQueueState: (path) => {
      assert.equal(path, stateFile);
      if (rawState !== undefined) return rawState;
      if (state !== undefined) return JSON.stringify(state);
      throw Object.assign(new Error("fixture state missing"), { code: "ENOENT" });
    },
    exec: (bin, args, opts) => {
      if (bin === "git" && args[0] === "show" && args[1] === LOCAL_POLICY_REF) {
        assert.equal(opts.cwd, "/x");
        onLocalRead?.();
        if (localPolicy !== undefined) return localPolicy;
        throw new Error("fixture local policy missing");
      }
      if (bin === "git" && args[0] === "ls-tree") {
        assert.deepEqual(args, ["ls-tree", "refs/remotes/origin/main", "--", LOCAL_POLICY_PATH]);
        assert.equal(opts.cwd, "/x");
        return "";
      }
      if (bin === "git" && args[0] === "show") {
        assert.deepEqual(args, ["show", GRAVITY_MAP_REF]);
        return JSON.stringify(map);
      }
      if (bin === "git") {
        assert.deepEqual(args, ["remote", "get-url", "origin"]);
        return origin;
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
  return decide({ tool: "Bash", command, cwd: "/x" }, { ...deps, env: {} });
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

for (const origin of [`git@github-work:${REPO}.git`, `ssh://git@github-work/${REPO}.git`]) {
  test(`ssh-alias: ${origin} applies the simple-level pause`, () => {
    const calls = [];
    const result = realMerge({
      origin,
      state: simplePause,
      command: `${MATCHED_MERGE}; ${MATCHED_MERGE}`,
      spawn: (bin, args, { shell, timeout }) => {
        calls.push({ bin, args, shell, timeout });
        return { status: 0, stdout: "user git\r\nhostname github.com\r\nport 22\r\n" };
      },
    });
    assert.equal(result?.decision, "deny");
    assert.match(result.reason, /pausado.*review pause/i);
    assert.deepEqual(calls, [{ bin: "ssh", args: ["-G", "github-work"], shell: false, timeout: 5000 }]);
  });
}

for (const [scenario, sshResult] of [
  ["another hostname", { status: 0, stdout: "hostname example.com\n" }],
  ["a failed lookup", { status: 1, stdout: "hostname github.com\n" }],
  ["a timeout", { status: null, error: Object.assign(new Error("timeout"), { code: "ETIMEDOUT" }), stdout: "" }],
]) {
  test(`ssh-alias: ${scenario} keeps the checkout unknown`, () => {
    const calls = [];
    const result = realMerge({
      origin: `git@github-work:${REPO}.git`,
      state: simplePause,
      command: `${MATCHED_MERGE}; ${MATCHED_MERGE}`,
      spawn: (_bin, args) => {
        calls.push(args);
        return sshResult;
      },
    });
    assert.equal(result?.decision, "deny");
    assert.match(result.reason, /piso aplicado: alta/i);
    assert.deepEqual(calls, [["-G", "github-work"]]);
  });
}

for (const host of ["github%work", "-github-work"]) {
  test(`ssh-alias: rejects ${host} before invoking ssh`, () => {
    let calls = 0;
    const result = realMerge({
      origin: `ssh://git@${host}/${REPO}.git`,
      spawn: () => {
        calls++;
        return { status: 0, stdout: "hostname github.com\n" };
      },
    });
    assert.equal(result?.decision, "deny");
    assert.match(result.reason, /piso aplicado: alta/i);
    assert.equal(calls, 0);
  });
}

test("guard-queue: 1 valer blocks a paused repository", () => {
  const result = realMerge({ state: repoPause, prChanges: { comments: [...simpleSignals, sign(techLead)] } });
  assert.equal(result?.decision, "deny");
  assert.match(result.reason, /pausado.*maintenance window/i);
  assert.match(result.reason, /Retome com delegate\.mjs queue <repo> --resume "<evidência>"\./);
});

for (const [scenario, approval, guardConfig] of [
  ["missing", null],
  ["abbreviated", sign(`final-review: APPROVE tech-lead ${SHA.slice(0, 7)}`)],
  ["stale", sign(`final-review: APPROVE tech-lead ${POLICY_MAIN}`)],
  ["from an unapproved author", sign(techLead, "other-user")],
  ["inside a code fence", sign("```\n" + techLead + "\n```")],
  ["signed as Argos by the owner", sign(`final-review: APPROVE argos ${SHA}`)],
  ["posted by the former Argos account", sign(techLead, "argos-da-casa"), { ...config, argosAuthor: "argos-da-casa" }],
]) {
  test(`guard-queue: 1 valer blocks a simple floor when tech-lead approval is ${scenario}`, () => {
    const result = realMerge({
      state: simplePause,
      guardConfig,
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
    const files = [{ path, changeType: "MODIFIED" }];
    const comments = [...simpleSignals, sign(`gate: seguranca PASS ${SHA}`)];
    const missingFinal = realMerge({ state: simplePause, prChanges: { files, comments } });
    assert.equal(missingFinal?.decision, "deny");
    assert.doesNotMatch(missingFinal.reason, /simples pausado/);

    const result = realMerge({
      state: simplePause,
      prChanges: { files, comments: [...comments, sign(techLead)] },
    });
    assert.equal(result, null, result?.reason);
  });
}

test("guard-queue: 1 a simple path floor is still paused when the declared level is higher", () => {
  const result = realMerge({
    state: simplePause,
    prChanges: {
      body: "Gravidade: media",
      comments: [...simpleSignals, sign(`final-review: APPROVE argos ${SHA}`)],
    },
  });
  assert.equal(result?.decision, "deny");
  assert.match(result.reason, /simples pausado/);
  assert.match(result.reason, /Retome com delegate\.mjs queue <repo> --resume "<evidência>" --level simples\./);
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

const localHigh = JSON.stringify({ rules: [{ pattern: "docs/**", level: "alta" }] });
const securityGate = sign(`gate: seguranca PASS ${SHA}`);

test("guard-queue: 3 valer requires high evidence for a path covered by the local main policy", () => {
  const result = realMerge({ localPolicy: localHigh });
  assert.equal(result?.decision, "deny");
  assert.match(result.reason, /final-review.*tech-lead/);
  assert.match(result.reason, /gate seguranca sem resultado/);
});

test("guard-queue: 3 valer accepts high evidence for a path covered by the local main policy", () => {
  let readMain = false;
  const result = realMerge({
    localPolicy: localHigh,
    onLocalRead: () => { readMain = true; },
    prChanges: { comments: [...simpleSignals, sign(techLead), securityGate] },
  });
  assert.equal(readMain, true);
  assert.equal(result, null, result?.reason);
});

for (const [scenario, localPolicy] of [
  ["malformed JSON", "{"],
  ["missing pattern", '{"rules":[{"level":"alta"}]}'],
  ["unknown level", '{"rules":[{"pattern":"docs/**","level":"unknown"}]}'],
]) {
  test(`guard-queue: 3 valer treats a local policy with ${scenario} as high`, () => {
    const result = realMerge({ localPolicy });
    assert.equal(result?.decision, "deny");
    assert.match(result.reason, /\.claude\/gravity\.json/);
    assert.match(result.reason, /gate seguranca sem resultado/);
  });
}

const remoteMerge = {
  command: `gh pr merge ${POLICY_URL} --merge --match-head-commit ${SHA}`,
  checkout: "DevAlify/other-repo",
};

test("guard-queue: 3 valer requires high evidence when the target checkout is unknown", () => {
  const result = realMerge(remoteMerge);
  assert.equal(result?.decision, "deny");
  assert.match(result.reason, /checkout/);
  assert.match(result.reason, /final-review.*tech-lead/);
  assert.match(result.reason, /gate seguranca sem resultado/);
});

test("guard-queue: 3 valer requires tech-lead when a remote merge has Argos approval", () => {
  const result = realMerge({
    ...remoteMerge,
    prChanges: {
      comments: [...simpleSignals, sign(`final-review: APPROVE argos ${SHA}`), securityGate],
    },
  });
  assert.equal(result?.decision, "deny");
  assert.match(result.reason, /final-review.*tech-lead/);
});

test("guard-queue: 3 aviso reports an unknown target checkout without denying", () => {
  const result = realMerge({ ...remoteMerge, mode: "aviso" });
  assert.equal(result?.decision, undefined);
  assert.match(result?.warning ?? "", /checkout/);
});

test("guard-queue: 3 aviso reports the local high floor without denying", () => {
  const result = realMerge({ mode: "aviso", localPolicy: localHigh });
  assert.equal(result?.decision, undefined);
  assert.match(result?.warning ?? "", /gate seguranca sem resultado/);
});

test("guard-queue: 3 valer preserves the map floor for edits to the local policy", () => {
  const result = realMerge({
    localPolicy: '{"rules":[{"pattern":".claude/gravity.json","level":"simples"}]}',
    prChanges: { files: [{ path: LOCAL_POLICY_PATH, changeType: "MODIFIED" }] },
  });
  assert.equal(result?.decision, "deny");
  assert.match(result.reason, /final-review.*tech-lead/);
  assert.match(result.reason, /gate seguranca sem resultado/);
});

for (const [scenario, files] of [
  ["an unavailable list", { files: undefined }],
  ["a truncated list", { changedFiles: 2 }],
  ["a missing file count", { changedFiles: undefined }],
  ["a rename", { files: [{ path: "docs/x.md", changeType: "RENAMED" }] }],
]) {
  test(`guard-queue: 4 valer requires declared, security and dependency gates for ${scenario}`, () => {
    const comments = [...simpleSignals, sign(techLead), sign(`gate: dependencias PASS ${POLICY_MAIN}`)];
    const prChanges = { ...files, body: "Gravidade: simples\nGates: aceite", comments };
    const result = realMerge({ prChanges });
    assert.equal(result?.decision, "deny");
    assert.match(result.reason, /gate seguranca sem resultado/);
    assert.match(result.reason, /gate aceite sem resultado/);
    assert.match(result.reason, /gate dependencias sem resultado/);

    const otherGates = [...comments, securityGate, sign(`gate: aceite PASS ${SHA}`)];
    const missingDependencyGate = realMerge({ prChanges: { ...prChanges, comments: otherGates } });
    assert.equal(missingDependencyGate?.decision, "deny");
    assert.match(missingDependencyGate.reason, /gate dependencias sem resultado/);

    const approved = realMerge({ prChanges: {
      ...prChanges,
      comments: [...otherGates, sign(`gate: dependencias PASS ${SHA}`)],
    } });
    assert.equal(approved, null, approved?.reason);
  });
}

for (const risk of ["Risco: alto", "- **Risco:** alta"]) {
  test(`guard-queue: 4 valer treats ${risk} as high despite a medium declaration`, () => {
    const result = realMerge({ prChanges: {
      body: `Gravidade: media\n${risk}`,
      comments: [...simpleSignals, sign(techLead)],
    } });
    assert.equal(result?.decision, "deny");
    assert.match(result.reason, /gate seguranca sem resultado/);
  });
}

test("guard-queue: 4 valer ignores high risk declarations in Markdown examples", () => {
  const result = realMerge({ prChanges: {
    body: "Gravidade: media\n```text\nRisco: alto\n```\n> Risco: alta\n    Risco: alto\n<!--\nRisco: alta\n-->",
    comments: [...simpleSignals, sign(techLead)],
  } });
  assert.equal(result, null, result?.reason);
});

for (const [scenario, prChanges, gate] of [
  ["unknown files", { changedFiles: undefined }, "dependencias"],
  ["high risk", { body: "Gravidade: media\nRisco: alto" }, "seguranca"],
]) {
  test(`guard-queue: 4 aviso reports the missing ${gate} gate for ${scenario} without denying`, () => {
    const result = realMerge({ mode: "aviso", prChanges });
    assert.equal(result?.decision, undefined);
    assert.match(result?.warning ?? "", new RegExp(`gate ${gate} sem resultado`));
  });
}
