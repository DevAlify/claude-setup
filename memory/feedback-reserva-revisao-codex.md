---
name: feedback-reserva-revisao-codex
description: Reserva de revisão do Codex. Com 70% ou mais do limite semanal usado, o Codex só revisa e os subagentes Claude implementam. Se o limite zerar, a revisão fica pendente e o merge em main espera.
metadata:
  type: feedback
---

Regra escolhida pelo Alify em 04/10/2026, entre 3 opções; ele achou "inteligente e completa".

- **Antes de despachar:** rodar `delegate.mjs usage`, que lê `rate_limits` no log de sessão do Codex (`~/.codex/sessions`).
- **A partir de 70% do semanal:** o Codex fica só com as revisões cruzadas. A implementação vai para subagentes Claude da mesma função. O `run` devolve `reserved`.
- **Limite zerado mesmo assim:** o Claude segue desenvolvendo, e a revisão do Codex vira pendência no Linear, disparada quando o limite voltar.
- **Merge em `main` (produção):** só com a revisão cruzada aprovada. Isso nunca muda.

**Why:** em 03 e 04/10/2026 o Codex gastou o limite implementando, a revisão travou no meio da Fase 4A, e o trabalho ficou parado ou sem revisão. A reserva garante que sempre sobra limite para revisar o código do Claude.

**How to apply:** em toda onda de tarefas com o delegate. Ver [[codex-modelos-e-creditos]] e [[feedback-execucao-por-subagentes]].
