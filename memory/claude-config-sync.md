---
name: claude-config-sync
description: "~/.claude é o repo pessoal DevAlify/claude-setup (saiu da org syphraax em 20/10/2026); após mudar regras/settings/skills/agentes/memória, commit+push e avisar o Alify para dar pull nas outras máquinas"
metadata:
  type: project
---

O `~/.claude` do Windows é o repo git **DevAlify/claude-setup** (privado). Até 20/10/2026 era syphraax/claude-config; o Alify transferiu para a conta pessoal porque os sócios têm setups próprios. É o setup central do Alify, para usar em qualquer máquina ou conta com Claude ou Codex. Para ajudar alguém, ele clona, zipa e envia.

O `.gitignore` é uma lista branca: CLAUDE.md, settings.json, agents/, skills/, docs/, memory/ (memória da empresa, importada pelo CLAUDE.md) e projects/*/memory/ (memória por projeto, inclusive a pessoal). Roda nas máquinas pessoais do Alify, Windows e Linux.

**Why:** um setup só, pessoal, sem copiar arquivo na mão.

**How to apply:** mudança em arquivo versionado (inclusive memória nova) vai por branch e PR no claude-setup, com revisão cruzada e merge pelo Claude. O Argos não cobre repo pessoal; a revisão é pelo `delegate.mjs review`. Antes de subir, conferir que nada sensível entrou (credenciais, .env, valor de token). No fim, avisar: "atualizei o claude-setup, dá um `git pull` no `~/.claude` das outras máquinas". Ver também [[github-account-devalify]].
