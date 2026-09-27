---
name: claude-config-sync
description: "~/.claude é o repo privado DevAlify/claude-config; após mudar regras/settings/skills/agentes/memória, commit+push e avisar o Alify para dar pull na VM"
metadata:
  node_type: memory
  type: project
  originSessionId: 15729502-3701-4a1c-9051-987d3011fed9
  modified: 2026-09-27T02:10:29.235Z
---

Desde 26/09/2026 o `~/.claude` do Windows é um repo git (DevAlify/claude-config, privado), com um `.gitignore` que só deixa passar CLAUDE.md, settings.json, agents/, skills/ e as pastas projects/*/memory/ do GitHub-root e do hyperion. O Windows é a máquina principal. Uma VM Linux (VirtualBox, outra conta Claude Pro, trabalhando em ERPs para clientes) só faz pull.

**Why:** o Alify quer as duas sessões com as mesmas regras, skills e memória, sem copiar arquivo na mão.

**How to apply:** sempre que eu mudar um arquivo versionado (incluindo gravar memória nova), rodar `git -C ~/.claude add -A && commit && push` e avisar no fim da resposta: "atualizei o claude-config, dá um `git pull` no `~/.claude` da VM". Antes de subir, conferir se nada sensível entrou (credenciais, .env). Ver também [[github-account-devalify]].
