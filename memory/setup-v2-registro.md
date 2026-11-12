---
name: setup-v2-registro
description: O que é o setup V2 da syphrax, onde está a fonte de verdade e o que fazer ao trocar de conta do Claude ou de máquina (rodar o setup-doctor e instalar o que faltar)
metadata:
  type: project
---

O setup de agentes da syphrax é o repositório `DevAlify/claude-setup`, que é a pasta `~/.claude`. Desde 12/11/2026 está na V2 (PR 41) e na V2.1 (UMB-224).

**Fonte de verdade, nesta ordem:** `README.md` (visão geral e instalação), `CLAUDE.md` (regras), `skills/delegate/roles.json` (o time inteiro: função, executor, modelo do Claude, equivalente do Codex, teto e proporção), `docs/agent-template.md` (molde dos agentes) e `docs/superpowers/specs/2026-11-11-setup-v2-design.md` (desenho).

**O que compõe o setup:** 32 agentes (núcleo em `agents/`, sob demanda em `agents/on-demand/`); os três fluxos (planejamento com prova, execução dividida entre Claude e Codex, revisão e pós-deploy); o hook `hooks/guard.mjs` registrado no `settings.json`; a ponte `skills/delegate`; as skills `plan-with-proof`, `start` e `setup-doctor`; os plugins `superpowers` e `ponytail`; o radar `docs/stack-radar.md`, atualizado toda semana pelo `stack-curator` numa rotina da nuvem do Claude Code.

**Ao trocar de conta do Claude ou de máquina (pedido do Alify em 12/11/2026):** rode `node ~/.claude/skills/setup-doctor/doctor.mjs`. Se faltar algo, instale e deixe igual ao repositório, uma correção por vez, até o script sair com 0. Não pergunte antes de corrigir o que o script aponta, com duas exceções: nunca troque a conta ativa do `gh` e nunca sobrescreva alteração local não commitada (mostre e pergunte).

**O que é por conta e o script não vê:** os conectores do claude.ai (Linear `linear-syphrax` e `linear-umbra`) e as rotinas agendadas na nuvem do Claude Code. A rotina semanal do radar foi criada na conta em uso em 12/11/2026; em outra conta ela não aparece e precisa ser recriada ou conferida.

**O que é por máquina e fica fora do git:** `~/.ssh/config` com o apelido `syphrax-vps`, o login das duas contas no `gh` (`DevAlify` e `fde1-clinic`) e a pasta `~/.codex`, que é gerada pelo `sync-codex.mjs`.

Ver [[feedback-agentes-time-completo]], [[claude-config-sync]] e [[github-account-devalify]].
