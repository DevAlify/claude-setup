---
name: fluxo-de-sessoes
description: Decisão de 21/10/2026: sessão de decisão em Opus medium e chat novo por etapa, contexto em arquivos; na execução V4, Claude orquestra e Codex executa, com fallback no Claude ao atingir o teto semanal; revisão pelo fornecedor que não executou e teto pelo nível; até 5 tarefas, 5 execuções Codex e 2 do Claude no fallback.
metadata:
  type: feedback
---

Decisões do Alify em 21/10/2026, depois da medição de 14 dias: a sessão de orquestração em Opus era 75% do consumo do Claude (3 contas Pro durando de 2,5 a 3,5 dias), 41% do Codex ia para revisar código do Claude (média de 3,2 rodadas, máximo 20) e 38 de 42 falhas da ponte eram "usage limit" lidas como `failed`.

- **Sessão de decisão** (brainstorm, spec, plano, BLOCKED de spec): Opus medium, chat novo. Termina com spec, plano e `## Status` em disco.
- **Sessão de execução** (cartões, despachos, PR, Linear): Sonnet, chat novo, aberto com a skill `start`. Claude orquestra e Codex executa; se o Codex atingir o teto semanal, Claude assume como fallback. Até 5 tarefas em andamento, 5 execuções simultâneas Codex e 2 do Claude no fallback (V4). Nunca `--resume`.
- O orquestrador não lê código, diff, log nem `meta.json` inteiro: subagentes e `delegate.mjs summary` devolvem a conclusão.
- **Revisão V4:** uma revisão por PR, do fornecedor que não executou (o Claude no código do Codex, o Codex no do Claude), teto pelo nível: simples, 1 rodada e 1 conferência; média e alta, 2 rodadas. Nunca se reabre ciclo. Depois do teto, quem confere a correção é o fornecedor oposto ao autor dela, conforme a skill `delegate`.
- Exceção do PR só de texto pequeno, sem código nem regra de revisão ou merge: condições completas na skill `delegate`; o `APPROVE` do Codex na cruzada vale como final quando elegível.
- `security-reviewer` (Sonnet) em toda tarefa alta, uma vez por semana sobre a `main` (modo periódico, desde 23/11/2026) e sob demanda.
- Plano B nunca em Opus, exceto no último recurso do mockup. O mockup roda no Claude Fable por padrão; sem o Fable no plano, no Astra (Codex); sem os dois, em Opus no esforço máximo ou no Sol (decisão do Alify de 23/11/2026).
- `delegate.mjs usage --claude` no início de cada sessão e resumo semanal no Linear. Linha de base (08 a 22/10/2026): `main:opus` 75% do consumo, 2,14 bi de cache lido em 14 dias.
- Fable só por escalada, com o ok do Alify antes (crédito pago), exceto o `mockup-designer`, em que é o padrão (autorização de 22 e 23/11/2026). Contas: 3×Pro; comparar com 1×Max 5x depois da primeira semana medida, com preço da página oficial.

**Why:** o dinheiro, não o trabalho, era o limite; e os cortes acima tiram repetição, não proteção (TDD, cruzada, final e suíte continuam).

**How to apply:** em toda sessão. Ver [[feedback-reserva-revisao-codex]], [[feedback-economia-com-qualidade]] e [[codex-modelos-e-creditos]].
