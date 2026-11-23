import { test } from "node:test";
import assert from "node:assert/strict";
import { decide } from "../guard.mjs";

// Shell redirections are not arguments of the command: the guard must not read them as
// PR selectors (merge gate) nor as refspecs (push to main).
const config = { owners: ["DevAlify"], accounts: { DevAlify: "DevAlify" } };
const SHA = "a".repeat(40);
const run = (command, over = {}) => decide({ tool: "Bash", command, cwd: "/x" }, {
  config,
  env: {},
  remoteOwner: () => "DevAlify",
  branch: () => "feat/x",
  hasCommits: () => true,
  ...over,
});
const REDIRECTS = ["2>&1 | tail -5", ">/dev/null", "2>/dev/null", "2> err.txt", "> out.txt 2>&1", "&>log.txt", "1>&2", "< /dev/null"];

test("merge gate: redirections are not passed to gh pr view as PR selectors", () => {
  const base = `GH_TOKEN=$(gh auth token --user DevAlify) gh pr merge 105 --repo DevAlify/claude-setup --merge --match-head-commit ${SHA}`;
  for (const r of REDIRECTS) {
    let got;
    const prInfo = (args) => ((got = args), { headRefOid: SHA, reviewDecision: "APPROVED", labels: [], comments: [] });
    run(`${base} ${r}`, { prInfo });
    assert.deepEqual(got, ["105", "-R", "DevAlify/claude-setup"], r);
  }
});

test("push to main: a redirection does not hide the current branch", () => {
  for (const r of REDIRECTS) {
    const c = `git push origin ${r}`;
    assert.equal(run(c, { branch: () => "main" })?.decision, "deny", c);
  }
});

test("quoted redirections remain literal in commit messages and merge subjects", () => {
  for (const command of [
    'git commit -m "fix: handle a > b"',
    "git commit -m 'docs: x 2>&1 y'",
    'git commit -m "fix: >"',
    "git commit -m 'docs: 2>&1'",
  ]) {
    assert.equal(run(command), null, command);
  }
  assert.match(run('git commit -m ">x"')?.reason, /Conventional Commits/);

  for (const command of [
    'gh pr merge 105 --repo DevAlify/claude-setup --merge --subject ">x"',
    'gh pr merge --subject ">x" 105 --repo DevAlify/claude-setup --merge',
  ]) {
    const calls = [];
    run(command, {
      prInfo: (args) => {
        calls.push(args);
        return { headRefOid: SHA, reviewDecision: "APPROVED", labels: [], comments: [] };
      },
    });
    assert.deepEqual(calls, [["105", "-R", "DevAlify/claude-setup"]], command);
  }
});
