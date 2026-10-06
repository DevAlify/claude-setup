---
name: feedback-reserva-revisao-codex
description: Reserva do Codex por função (A + C, 05/10/2026): mockup 40%, frontend/backend 70%, mechanical 85%, plano B ordenado no roles.json e revisão sempre liberada.
metadata:
  type: feedback
---

Decisão do Alify em 05/10/2026: A + C, teto por função com plano B determinístico no `roles.json`, substituindo o teto único de 70% escolhido em 04/10/2026.

- **Antes de despachar:** rodar `delegate.mjs usage`, que lê `rate_limits` no log de sessão do Codex (`~/.codex/sessions`).
- **Tetos semanais:** mockup 40%, frontend/backend 70%, mechanical 85%. Revisão sempre liberada.
- **Plano B ordenado:** mockup vai para Codex Sol high até 70%, depois Claude Opus; frontend/backend vão para Claude Sonnet com o mesmo agente; mechanical vai para Claude Haiku. `run` e `resume` seguem o `roles.json`; destino Claude devolve `reserved` indicando modelo e agente. Leituras vencidas contam 0%; `usage` mostra as rotas atuais.
- **Limite zerado mesmo assim:** o Claude segue desenvolvendo, e a revisão do Codex vira pendência no Linear, disparada quando o limite voltar.
- **Merge em `main` (produção):** só com a revisão cruzada aprovada. Isso nunca muda.

**Why:** em 03 e 04/10/2026 a revisão travou por falta de limite. O Astra custa muito mais, e um teto único deixava um mockup consumir o fim da semana. Tetos por função e plano B preservam a reserva e tornam a troca previsível.

**How to apply:** em toda onda de tarefas com o delegate. Ver [[codex-modelos-e-creditos]] e [[feedback-execucao-por-subagentes]].
