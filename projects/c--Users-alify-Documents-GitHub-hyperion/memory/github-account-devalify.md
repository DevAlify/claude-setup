---
name: github-account-devalify
description: A conta do GitHub do Alify é DevAlify; conferir gh auth status antes de criar repo ou dar push
metadata:
  node_type: memory
  type: project
  originSessionId: 15729502-3701-4a1c-9051-987d3011fed9
  modified: 2026-09-27T05:20:04.916Z
---

A conta ativa do Alify no GitHub é **DevAlify**, e é a única logada no `gh` e no Git Credential Manager desta máquina (conferido em 27/09/2026). O `git config --global user.email` é `alify.alves@hotmail.com`, e o email da conta Claude é alify.lopes@gmail.com.

**Why:** um repo criado ou um push feito na conta errada vai parar no lugar errado, com commits atribuídos a outra identidade.

**How to apply:** antes de criar ou dar push em qualquer repo, rodar `gh auth status`. Se não for DevAlify, parar e pedir para ele rodar `gh auth login` com a DevAlify.

Related: [[hyperion-project]]
