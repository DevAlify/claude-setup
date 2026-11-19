---
name: feedback-reserva-revisao-codex
description: Reserva do Codex por função (A + C, 05/10/2026): mockup 40%, frontend/backend 70%, mechanical 85%, plano B ordenado no roles.json e revisão sempre liberada.
metadata:
  type: feedback
---

Decisão do Alify em 05/10/2026: A + C, teto por função com plano B determinístico no `roles.json`, substituindo o teto único de 70% escolhido em 04/10/2026.

- **Antes de despachar:** rodar `delegate.mjs usage`, que lê `rate_limits` no log de sessão do Codex (`~/.codex/sessions`).
- **Tetos semanais:** mockup 40%, frontend/backend 70%, mechanical 85%. Revisão sempre liberada.
- **Plano B ordenado, nunca em Opus (21/10/2026):** mockup vai para Codex Sol medium até 70% e depois para `wait` (fila até o reinício semanal, status `waiting`); frontend/backend vão para Claude Sonnet com o mesmo agente; mechanical vai para Claude Haiku. `run` e `resume` seguem o `roles.json`; destino Claude devolve `reserved`. Leituras vencidas contam 0%; `usage` mostra as rotas atuais. `rate_limited` (inclusive o "usage limit" que o Codex manda em `turn.failed`) vai direto para o plano B, sem redespacho.
- **Limite zerado mesmo assim:** o Claude segue desenvolvendo, e a revisão do Codex vira pendência no Linear, disparada quando o limite voltar.
- **Merge em `main` (produção):** só com a revisão cruzada aprovada. Isso nunca muda. Desde 19/11/2026 (decisão do Alify, V2.5): depois da 2ª rodada, Critical ou Important ainda demonstrado vira `BLOCKED` e trava o merge até a correção passar pelo ciclo inteiro; antes, a revisão final podia decidir mesmo nesse caso. Motivo: não deixar entrar em produção um defeito grave que ainda se demonstra depois das duas rodadas.

**Why:** em 03 e 04/10/2026 a revisão travou por falta de limite. O Astra custa muito mais, e um teto único deixava um mockup consumir o fim da semana. Tetos por função e plano B preservam a reserva e tornam a troca previsível.

**How to apply:** em toda onda de tarefas com o delegate. Ver [[codex-modelos-e-creditos]] e [[feedback-execucao-por-subagentes]].
