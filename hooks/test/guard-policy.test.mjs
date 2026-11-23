import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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

const info = (overrides = {}) => ({
  url: POLICY_URL,
  headRefOid: SHA,
  reviewDecision: "",
  labels: [],
  comments: [],
  ...overrides,
});
const run = (command, overrides) => decide({ tool: "Bash", command, cwd: "/x" }, {
  config,
  env: {},
  remoteOwner: () => "DevAlify",
  ...overrides,
});
const policyMerge = (pr, deps = {}) => run(MATCHED_MERGE, {
  prInfo: () => info({ mainSha: POLICY_MAIN, requiredGates: [], ...pr }),
  ...deps,
});

function realMerge({ mode = "valer", prChanges, guardConfig = config }) {
  const map = JSON.parse(readFileSync(gravityMap, "utf8"));
  map.repos[REPO].mode = mode;
  const pr = info(prChanges);
  const deps = realDeps("/x", guardConfig, {
    now: () => 0,
    read: () => JSON.stringify(map),
    exec: (bin, args) => {
      if (bin === "git" && args[0] === "show" && args[1] === LOCAL_POLICY_REF) {
        const stderr = `fatal: path '${LOCAL_POLICY_PATH}' does not exist in 'refs/remotes/origin/main'\n`;
        throw Object.assign(new Error(stderr.trim()), { status: 128, stderr });
      }
      if (bin === "git" && args[0] === "ls-tree") {
        assert.deepEqual(args, ["ls-tree", "refs/remotes/origin/main", "--", LOCAL_POLICY_PATH]);
        return "";
      }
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
const argosPr = (author) => ({
  body: "Gravidade: media\nGates: aceite",
  files: [{ path: "docs/x.md", changeType: "MODIFIED" }],
  changedFiles: 1,
  comments: [
    sign(simpleSignals[0].body, author),
    sign(simpleSignals[1].body, author),
    sign(`gate: aceite PASS ${SHA}`, author),
    sign(`final-review: APPROVE argos ${SHA}`, author),
  ],
});
const policyMode = (mode) => ({ policyMode: () => mode });

test("valer-gaps: A. guard in valer rejects all four Argos signals without a configured author", () => {
  const result = realMerge({ prChanges: argosPr("argos-bot") });
  assert.equal(result?.decision, "deny");
  assert.match(result.reason, /falta cross-review/i);
  assert.match(result.reason, /falta integrate/i);
  assert.match(result.reason, /gate aceite sem resultado/i);
  assert.match(result.reason, /falta final-review/i);
});

test("valer-gaps: A. guard in valer accepts all four signals from the configured Argos author", () => {
  const result = realMerge({
    prChanges: argosPr("argos-da-casa"),
    guardConfig: { ...config, argosAuthor: "argos-da-casa" },
  });
  assert.equal(result, null, result?.reason);
});

const avisoDeps = {
  ...policyMode("aviso"),
  config: { ...config, argosAuthor: "house-argos" },
};

for (const [description, sha, author] of [
  ["a seven-character HEAD prefix from the owner", SHA.slice(0, 7), "DevAlify"],
  ["a full HEAD SHA from an unapproved author", SHA, "example-author"],
]) {
  test(`aviso-strict: D guard denies merge with only ${description}`, () => {
    const result = policyMerge({ comments: [sign(`final-review: APPROVE tech-lead ${sha}`, author)] }, avisoDeps);
    assert.equal(result?.decision, "deny", JSON.stringify(result));
    assert.match(result.reason, /sem revisão final válida/);
  });
}

test("aviso-strict: D guard allows the repository owner to approve the full HEAD SHA", () => {
  const result = policyMerge({ comments: [sign(`final-review: APPROVE tech-lead ${SHA}`)] }, avisoDeps);
  assert.equal(result?.decision, undefined, result?.reason);
});

const simplePr = {
  body: "Gravidade: simples",
  comments: simpleSignals,
};
const sensitivePr = { ...simplePr, changedFiles: 1, files: [{ path: "hooks/guard.mjs", changeType: "MODIFIED" }] };
const docsPr = { ...simplePr, changedFiles: 1, files: [{ path: "docs/x.md", changeType: "MODIFIED" }] };

function assertHighRequirements(message) {
  assert.match(message, /final-review APPROVE de tech-lead ou Argos/i);
  assert.match(message, /gate seguranca sem resultado/i);
}

test("valer-gaps: B. guard in valer applies the high path floor to a PR declared simple", () => {
  const result = realMerge({ prChanges: sensitivePr });
  assert.equal(result?.decision, "deny");
  assertHighRequirements(result.reason);
});

test("valer-gaps: B. guard in valer accepts the same simple approvals for a docs-only PR", () => {
  const result = realMerge({ prChanges: docsPr });
  assert.equal(result, null, result?.reason);
});

test("valer-gaps: B. guard in valer requires high-level evidence when the PR file list is unavailable", () => {
  const result = realMerge({ prChanges: simplePr });
  assert.equal(result?.decision, "deny");
  assertHighRequirements(result.reason);
});

test("valer-gaps: B. guard in aviso allows the merge but warns using the high path floor", () => {
  const result = realMerge({ mode: "aviso", prChanges: sensitivePr });
  assert.equal(result?.decision, undefined, result?.reason);
  assert.equal(typeof result?.warning, "string", "Expected a high-level merge policy warning");
  assertHighRequirements(result.warning);
});

const renamedPr = { ...docsPr, files: [{ path: "docs/guard-old.mjs", changeType: "RENAMED" }] };

test("valer-gaps: F. guard in valer requires high-level evidence for a renamed file", () => {
  const result = realMerge({ prChanges: renamedPr });
  assert.equal(result?.decision, "deny");
  assertHighRequirements(result.reason);
  const ordinaryPr = { ...renamedPr, files: [{ ...renamedPr.files[0], changeType: "MODIFIED" }] };
  assert.equal(realMerge({ prChanges: ordinaryPr }), null);
});

test("valer-gaps: F. guard in aviso keeps allowing a renamed file", () => {
  const result = realMerge({ mode: "aviso", prChanges: renamedPr });
  assert.equal(result?.decision, undefined, result?.reason);
});

for (const [scenario, changedFiles] of [
  ["a truncated list", 2],
  ["a missing count", undefined],
  ["a nonnumeric count", "1"],
]) {
  test(`valer-gaps: F. guard in valer requires high-level evidence for ${scenario}`, () => {
    const result = realMerge({ prChanges: { ...docsPr, changedFiles } });
    assert.equal(result?.decision, "deny");
    assertHighRequirements(result.reason);
  });
}
