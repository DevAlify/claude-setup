---
name: setup-v2-registro
description: O que é o setup de agentes, onde está a fonte de verdade, como o contexto local se encaixa e o que fazer ao trocar de conta do Claude ou de máquina (rodar o setup-doctor e instalar o que faltar)
metadata:
  type: project
---

O setup de agentes do Alify é o repositório `DevAlify/claude-setup`, que é a pasta `~/.claude`. Desde 12/11/2026 está na V2 (PR 41) e na V2.1. Ele é genérico: só ferramentas, time de agentes, skills, plugins, a ponte Claude↔Codex e as preferências de trabalho.

**Fonte de verdade, nesta ordem:** `README.md` (visão geral e instalação), `CLAUDE.md` (regras), `skills/delegate/roles.json` (o time inteiro: função, executor, modelo do Claude, equivalente do Codex, teto e proporção), `docs/agent-template.md` (molde dos agentes) e `docs/superpowers/specs/2026-11-11-setup-v2-design.md` (desenho).

**Contexto local:** empresa, infra, contas, projetos, radar da stack e configuração da máquina ficam em `~/.claude/context/` (repositório privado `DevAlify/claude-context`, fora do git do setup). O `CLAUDE.md` importa `~/.claude/context/CONTEXT.md` quando existe (e ele importa o índice da memória de lá); o hook e o doctor leem `~/.claude/context/config.json`. Sem essa pasta, o setup funciona igual, só que sem contexto.

**O que compõe o setup:** 32 agentes (núcleo em `agents/`, sob demanda em `agents/on-demand/`); os três fluxos (planejamento com prova, execução dividida entre Claude e Codex, revisão e pós-deploy); o hook `hooks/guard.mjs` registrado no `settings.json`; a ponte `skills/delegate`; as skills `plan-with-proof`, `start` e `setup-doctor`; os plugins `superpowers` e `ponytail`.

**Ao trocar de conta do Claude ou de máquina (pedido do Alify em 12/11/2026):** rode `node ~/.claude/skills/setup-doctor/doctor.mjs`. Se faltar algo, instale e deixe igual ao repositório, uma correção por vez, até o script sair com 0. Não pergunte antes de corrigir o que o script aponta, com duas exceções: nunca troque a conta ativa do `gh` e nunca sobrescreva alteração local não commitada (mostre e pergunte).

**O que é por conta e o script não vê:** os conectores do claude.ai (Linear e afins) e as rotinas agendadas na nuvem do Claude Code (como a do radar semanal); em outra conta elas precisam ser recriadas ou conferidas.

**O que é por máquina e fica fora do git:** `~/.ssh/config`, o login das contas no `gh`, a pasta `~/.claude/context/` e a pasta `~/.codex`, que é gerada pelo `sync-codex.mjs`.

Ver [[feedback-agentes-time-completo]] e [[claude-config-sync]].
