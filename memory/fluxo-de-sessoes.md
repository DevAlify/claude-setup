---
name: fluxo-de-sessoes
description: Decisão de 21/10/2026: sessão de decisão em Opus medium, sessão de execução em Sonnet, chat novo por etapa, contexto em arquivos; revisão com teto pelo nível de gravidade (V3, 19/11/2026); o tech-lead ou o revisor automático do contexto local decide média e alta; security-reviewer por leva até a Fase 2; medição semanal.
metadata:
  type: feedback
---

Decisões do Alify em 21/10/2026, depois da medição de 14 dias: a sessão de orquestração em Opus era 75% do consumo do Claude (3 contas Pro durando de 2,5 a 3,5 dias), 41% do Codex ia para revisar código do Claude (média de 3,2 rodadas, máximo 20) e 38 de 42 falhas da ponte eram "usage limit" lidas como `failed`.

- **Sessão de decisão** (brainstorm, spec, plano, BLOCKED de spec): Opus medium, chat novo. Termina com spec, plano e `## Status` em disco.
- **Sessão de execução** (cartões, despachos, PR, Linear): Sonnet, chat novo, aberto com a skill `start`. Fluxo contínuo, com até 5 tarefas em andamento (V3). Nunca `--resume`.
- O orquestrador não lê código, diff, log nem `meta.json` inteiro: subagentes e `delegate.mjs summary` devolvem a conclusão.
- **Revisão cruzada, teto pelo nível (V3):** simples, 1 rodada e 1 conferência; média e alta, 2 rodadas. Nunca se reabre ciclo.
  - Esforço pelo nível. Até a Fase 2, simples em Sol low; média e alta em Sol medium.
- Revisão final: `tech-lead` (também em código do Claude; o outro fornecedor já revisou na cruzada), ou o revisor automático descrito no contexto local (`~/.claude/context/CONTEXT.md`) nos repositórios que ele cobre. Em PR só de texto pequeno (até 20 linhas alteradas, só arquivos `.md`, nenhum código e nenhuma regra de revisão ou merge), o `APPROVE` do Codex na cruzada vale como final, nas condições da skill `delegate` (19/11/2026). Na V3, o `tech-lead` decide média e alta; o simples só fica com a cruzada a partir da Fase 3.
- `security-reviewer` (Sonnet) uma vez por leva grande e sob demanda.
- Plano B nunca em Opus; mockup espera o reinício semanal.
- `delegate.mjs usage --claude` no início de cada sessão e resumo semanal no Linear. Linha de base (08 a 22/10/2026): `main:opus` 75% do consumo, 2,14 bi de cache lido em 14 dias.
- Fable só por escalada, com o ok do Alify antes (crédito pago). Contas: 3×Pro; comparar com 1×Max 5x depois da primeira semana medida, com preço da página oficial.

**Why:** o dinheiro, não o trabalho, era o limite; e os cortes acima tiram repetição, não proteção (TDD, cruzada, final e suíte continuam).

**How to apply:** em toda sessão. Ver [[feedback-reserva-revisao-codex]], [[feedback-economia-com-qualidade]] e [[codex-modelos-e-creditos]].
