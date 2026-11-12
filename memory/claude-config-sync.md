---
name: claude-config-sync
description: "~/.claude é o repo pessoal DevAlify/claude-setup (setup genérico) e ~/.claude/context é o DevAlify/claude-context (contexto local); após mudar algo versionado, branch + PR + merge e avisar para dar pull nas outras máquinas"
metadata:
  type: project
---

O `~/.claude` é o repo git **DevAlify/claude-setup** (privado): o setup de trabalho do Alify, genérico, para usar em qualquer máquina ou conta com Claude ou Codex. Para ajudar alguém, ele clona, zipa e envia. O contexto de empresa e de projetos fica à parte, em `~/.claude/context/` (repo privado **DevAlify/claude-context**), para o setup não carregar nada local.

O `.gitignore` do setup é uma lista branca: CLAUDE.md, settings.json, agents/, skills/, hooks/, docs/ e memory/ (preferências de trabalho, importadas pelo CLAUDE.md). Memória de empresa e de projeto vai para o claude-context. Roda nas máquinas pessoais do Alify, Windows e Linux.

**Why:** um setup só, pessoal e portátil, sem copiar arquivo na mão e sem misturar contexto de empresa.

**How to apply:** mudança em arquivo versionado vai por branch e PR no repositório certo (regra, agente, skill, preferência → claude-setup; empresa, infra, projeto, radar → claude-context), com revisão e merge pelo Claude. Antes de subir, conferir que nada sensível entrou (credenciais, .env, valor de token). No fim, avisar: "atualizei o claude-setup, dá um `git pull` no `~/.claude` das outras máquinas".
