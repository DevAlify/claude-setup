---
name: feedback-reserva-revisao-codex
description: Reserva do Codex por função (A + C, 05/10/2026): na V4, Codex executa e Claude orquestra; teto semanal leva fallback de execução ao Claude; revisão por PR do fornecedor oposto; paralelismo conforme roles.json.
metadata:
  type: feedback
---

Decisão do Alify em 05/10/2026: A + C, teto por função com plano B determinístico no `roles.json`, substituindo o teto único de 70% escolhido em 04/10/2026.

- **Antes de despachar:** rodar `delegate.mjs usage`, que lê `rate_limits` no log de sessão do Codex (`~/.codex/sessions`).
- Tetos semanais por função e destinos de fallback seguem `roles.json`. Na V4, o Codex executa e o Claude orquestra; quando o Codex atinge o teto semanal, o Claude executa como fallback. Uma revisão por PR é feita pelo fornecedor que não executou (Claude no código Codex, Codex no código Claude); o esforço segue o nível.
- **Paralelismo V4:** até 5 tarefas, Codex até 5 execuções simultâneas e Claude até 2 no fallback.
- **Merge em `main` (produção):** só com a revisão aprovada. Depois do teto, quem confere a correção é o fornecedor oposto ao autor dela; o que continuar demonstrado vira `BLOCKED` e trava o merge.
- **Plano B ordenado V4:** o mockup roda no Claude Fable por padrão e, sem o Fable, no Astra (Codex) até 40% da semana; acima disso ou sem o Astra, em Opus no esforço máximo ou no Sol (decisão do Alify de 23/11/2026); frontend/backend vão para Claude Sonnet com o mesmo agente; mechanical vai para Claude Haiku. Limite zerado no meio da onda: Claude continua desenvolvendo, revisão do Codex vira pendência no Linear e nada entra em `main` sem revisão aprovada.

  Motivo: não deixar entrar em produção um defeito grave demonstrado, sem a revisão em loop da V2.5.

**Why:** em 03 e 04/10/2026 a revisão travou por falta de limite. O Astra custa muito mais, e um teto único deixava um mockup consumir o fim da semana. Tetos por função e plano B preservam a reserva e tornam a troca previsível.

**How to apply:** em toda tarefa com o delegate. Ver [[codex-modelos-e-creditos]] e [[feedback-execucao-por-subagentes]].
