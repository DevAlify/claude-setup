import { test } from "node:test";
import assert from "node:assert/strict";
import { decide } from "../guard.mjs";

const SHA = "a".repeat(40);
const REPO = "example-org/shop";
const config = { owners: ["example-org"], accounts: { "example-org": "owner" }, reviewWaiver: { [REPO]: "validate" } };
const file = (path, more = {}) => ({ path, changeType: "MODIFIED", additions: 5, deletions: 5, ...more });
const TEST = "apps/api/src/sales/total.spec.ts";
const SCREEN = "apps/web/app/sidebar.tsx";
const green = [{ name: "validate", status: "COMPLETED", conclusion: "SUCCESS" }, { name: "docs", status: "COMPLETED", conclusion: "SKIPPED" }];

function merge(kind, files, pr = {}, { command = `gh pr merge 5 --merge --match-head-commit ${SHA}`, mode = "aviso", cfg = config } = {}) {
  return decide({ tool: "Bash", command, cwd: "/x" }, {
    config: cfg, env: {}, remoteOwner: () => "example-org",
    mergePolicy: () => ({ mode, rules: [{ pattern: ".github/**", level: "alta" }, { pattern: "**/auth/**", level: "alta" }] }),
    prInfo: () => ({
      url: `https://github.com/${REPO}/pull/5`, headRefOid: SHA, reviewDecision: "", labels: [], body: "", checks: green,
      comments: [{ body: `review-waiver: ${kind} ${SHA}`, author: "owner" }],
      files, changedFiles: files.length, ...pr,
    }),
  });
}
const allowed = (result) => assert.notEqual(result?.decision, "deny", result?.reason);
const denied = (result, reason) => { assert.equal(result?.decision, "deny"); assert.match(result.reason, reason); };

test("waiver: test, text and simple screen merge without a reviewer", () => {
  allowed(merge("teste", [file(TEST), file("infra-tests/test_backup.py")]));
  allowed(merge("texto", [file("docs/guide.md")]));
  allowed(merge("tela-simples", [file(SCREEN), file("apps/web/app/globals.css"), file("apps/web/app/sidebar.spec.ts")]));
});

test("waiver: files outside the kind keep the reviewer", () => {
  for (const [kind, path] of [
    ["teste", "apps/api/src/sales/total.ts"], ["teste", SCREEN], ["teste", ".github/workflows/ci.yml"],
    ["teste", "apps/api/src/auth/login.spec.ts"],
    ["texto", "CLAUDE.md"], ["texto", "docs/AGENTS.md"], ["texto", "skills/delegate/SKILL.md"], ["texto", TEST],
    ["tela-simples", "apps/api/src/sales/total.ts"], ["tela-simples", "apps/web/app/lib/total.ts"], ["tela-simples", "apps/web/package.json"],
    ["tela-simples", "apps/web/app/payment-form.tsx"], ["tela-simples", "apps/web/app/login/page.tsx"],
    ["tela-simples", "apps/web/app/fiscal/screen.tsx"], ["tela-simples", "apps/web/app/student-permissions.tsx"],
  ]) denied(merge(kind, [file("docs/ok.md"), file(path)]), /review-waiver/);
});

test("waiver: big screens, removed tests, renames and partial file lists keep the reviewer", () => {
  denied(merge("tela-simples", [file(SCREEN, { additions: 150, deletions: 60 })]), /200/);
  denied(merge("teste", [file(TEST, { changeType: "DELETED" })]), /review-waiver/);
  denied(merge("teste", [file(TEST, { changeType: "RENAMED" })]), /review-waiver/);
  denied(merge("teste", [file(TEST)], { changedFiles: 2 }), /review-waiver/);
  denied(merge("teste", []), /review-waiver/);
});

test("waiver: automatic checks stay mandatory", () => {
  const run = (name, status, conclusion) => ({ name, status, conclusion });
  for (const checks of [
    undefined, [], [run("validate", "IN_PROGRESS", "")], [run("validate", "COMPLETED", "FAILURE")], [run("validate", "COMPLETED", "SKIPPED")],
    [run("web", "COMPLETED", "SUCCESS")], [...green, run("web", "COMPLETED", "CANCELLED")], [...green, run("web", "QUEUED", "")],
  ]) denied(merge("teste", [file(TEST)], { checks }), /testes automáticos/);
});

test("waiver: only the owner account, on the exact HEAD, in a listed repository in aviso", () => {
  const comment = (body, author = "owner") => ({ comments: [{ body, author }] });
  denied(merge("teste", [file(TEST)], comment(`review-waiver: teste ${SHA}`, "someone")), /sem revisão final/);
  denied(merge("teste", [file(TEST)], comment(`review-waiver: teste ${"b".repeat(40)}`)), /sem revisão final/);
  denied(merge("teste", [file(TEST)], comment(`> review-waiver: teste ${SHA}`)), /sem revisão final/);
  denied(merge("outro", [file(TEST)]), /sem revisão final/);
  denied(merge("teste", [file(TEST)], {}, { command: "gh pr merge 5 --merge" }), /match-head-commit/);
  for (const cfg of [{ ...config, reviewWaiver: undefined }, { ...config, reviewWaiver: { "example-org/other": "validate" } }])
    denied(merge("teste", [file(TEST)], {}, { cfg }), /review-waiver/);
  assert.equal(merge("teste", [file(TEST)], {}, { mode: "valer" })?.decision, "deny");
});

test("waiver: a pending label, requested changes or declared high risk keep the reviewer", () => {
  denied(merge("teste", [file(TEST)], { labels: ["no-automerge"] }), /no-automerge/);
  denied(merge("teste", [file(TEST)], { reviewDecision: "CHANGES_REQUESTED" }), /review-waiver/);
  denied(merge("teste", [file(TEST)], { body: "Gravidade: alta" }), /review-waiver/);
  denied(merge("teste", [file(TEST)], { body: "Risco: alto" }), /review-waiver/);
});
