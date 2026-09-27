---
name: github-account-devalify
description: Alify's GitHub account is DevAlify; ge-alify is dead and the gh CLI is still authed to it
metadata:
  type: project
---

Alify's active GitHub account is **DevAlify**. The old `ge-alify` account no longer
exists, but as of 2026-09-18 the local `gh` CLI was still authenticated as `ge-alify`
(token scopes: gist, read:org, repo, workflow), and `git config --global user.email`
was `alify.alves@hotmail.com` (their Claude account email is alify.lopes@gmail.com).

**Why:** any repo created or pushed before re-auth lands on the wrong account and
commits get attributed to a dead identity.

**How to apply:** before creating or pushing any repo, run `gh auth status`. If it
says `ge-alify`, stop and ask them to run `gh auth login` for DevAlify first. Never
create the remote under the active account without checking.

Related: [[hyperion-project]]
