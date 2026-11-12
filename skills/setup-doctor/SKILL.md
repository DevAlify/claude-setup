---
name: setup-doctor
description: Verify that this machine and Claude account match the claude-setup repository (files, hook, plugins, agents, Codex sync, tools, gh accounts, ssh alias). Use when switching Claude accounts or machines, after a git pull in ~/.claude, when an agent, skill or hook seems to be missing, and on the /setup-doctor command.
---

# setup-doctor

Responde: "o setup desta máquina e desta conta bate com o repositório? o que falta e como corrigir?". O verificador só lê, não altera nada.

1. Rode `node ~/.claude/skills/setup-doctor/doctor.mjs` (com `--json` para saída em JSON).
2. Para cada item `FALTA`, aplique a correção indicada, uma por vez, e rode de novo até o script sair com 0.
3. O script não vê o que é por conta e não por máquina: conectores do claude.ai (como o Linear) e as rotinas agendadas na nuvem do Claude Code. Confira à mão e liste para o dono o que estiver faltando.

Regras:
- Nunca corrija trocando a conta ativa do `gh`.
- Nunca sobrescreva alteração local não commitada: mostre o que há e pergunte antes.
- Um item de modelo padrão diferente de `opus` é só aviso, não falta.
