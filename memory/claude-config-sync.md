---
name: claude-config-sync
description: "~/.claude é o repo privado syphraax/claude-config (organização syphraax); após mudar regras/settings/skills/agentes/memória, commit+push e avisar o Alify para dar pull na VM"
metadata:
  node_type: memory
  type: project
  originSessionId: 15729502-3701-4a1c-9051-987d3011fed9
  modified: 2026-09-27T02:10:29.235Z
---

Desde 26/09/2026 o `~/.claude` do Windows é um repo git (syphraax/claude-config, **privado** desde 02/10/2026; antes estava público por engano). O `.gitignore` é uma lista branca: CLAUDE.md, settings.json, agents/, skills/, docs/, memory/ (memória da empresa, importada pelo CLAUDE.md) e projects/*/memory/ dos projetos do Windows. O Windows é a máquina principal. Uma VM Linux (VirtualBox, outra conta Claude, trabalhando em ERPs para clientes) só faz pull.

**Why:** o Alify quer as duas sessões com as mesmas regras, skills e memória, sem copiar arquivo na mão.

**How to apply:** mudança em arquivo versionado (inclusive memória nova) vai por branch e PR no claude-config, com revisão cruzada e merge pelo Claude. Antes de subir, conferir que nada sensível entrou (credenciais, .env, valor de token). No fim, avisar: "atualizei o claude-config, dá um `git pull` no `~/.claude` da VM". Ver também [[github-account-devalify]].
