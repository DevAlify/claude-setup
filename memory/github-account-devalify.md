---
name: github-account-devalify
description: Duas contas no gh (DevAlify e fde1-clinic); repositórios da casa usam a DevAlify pelo token por comando, sem trocar a conta ativa
metadata:
  node_type: memory
  type: project
  originSessionId: 15729502-3701-4a1c-9051-987d3011fed9
  modified: 2026-09-27T05:20:04.916Z
---

Desde 12/11/2026 há **duas contas** logadas no `gh` desta máquina: **DevAlify** (repositórios da casa: `DevAlify`, `syphraax`, `umbraas`) e **fde1-clinic**, que costuma ser a ativa. Interpretação do Claude, não confirmada pelo Alify: a `fde1-clinic` é a conta do trabalho na Clinic Cursos. O git usa o `gh` como gerenciador de credenciais, então a conta ativa decide o push se nada for feito. O `git config --global user.email` é `alify.alves@hotmail.com`, e há duas contas Claude: alify.lopes@gmail.com (a original) e alify@umbraa.dev (desde 02/10/2026, quando a primeira bateu o limite semanal). As duas usam a mesma máquina, o mesmo `~/.claude` e o mesmo histórico de sessões; os conectores do claude.ai (Linear, Higgsfield) são por conta e precisam ser conferidos ao trocar.

**Why:** um repo criado ou um push feito na conta errada vai parar no lugar errado, com commits atribuídos a outra identidade.

**How to apply:** não trocar a conta ativa (decisão do Alify em 12/11/2026: as duas contas ficam). Em repositório da casa, rodar `git` e `gh` com o token da DevAlify no próprio comando: `GH_TOKEN=$(gh auth token --user DevAlify) git push` (testado em 12/11/2026 com `git ls-remote` e `gh api`; `credential.username` e usuário na URL não funcionam com o `gh` como gerenciador de credenciais). O hook `~/.claude/hooks/guard.mjs` usa o mesmo caminho no gate de merge, pelo mapa `accounts` de `hooks/guard.config.json`.

Related: [[hyperion-project]]
