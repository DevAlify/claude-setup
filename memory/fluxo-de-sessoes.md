---
name: fluxo-de-sessoes
description: Decisão de 21/10/2026: sessão de decisão em Opus medium, sessão de execução em Sonnet, chat novo por etapa, contexto em arquivos; revisão com teto de 2 rodadas; revisão final pelo tech-lead ou pelo revisor automático do contexto local; security-reviewer por leva; medição semanal.
metadata:
  type: feedback
---

Decisões do Alify em 21/10/2026, depois da medição de 14 dias: a sessão de orquestração em Opus era 75% do consumo do Claude (3 contas Pro durando de 2,5 a 3,5 dias), 41% do Codex ia para revisar código do Claude (média de 3,2 rodadas, máximo 20) e 38 de 42 falhas da ponte eram "usage limit" lidas como `failed`.

- **Sessão de decisão** (brainstorm, spec, plano, BLOCKED de spec): Opus medium, chat novo. Termina com spec, plano e `## Status` em disco.
- **Sessão de execução** (cartões, despachos, PR, Linear): Sonnet, chat novo, aberto com a skill `start`. Uma onda por sessão. Nunca `--resume`.
- O orquestrador não lê código, diff, log nem `meta.json` inteiro: subagentes e `delegate.mjs summary` devolvem a conclusão.
- Revisão cruzada: 2 rodadas no máximo, a 2ª incremental. Esforço por risco no Codex (`Risco: alto` → Sol medium; resto Sol low).
- Revisão final: `tech-lead` (também em código do Claude; o outro fornecedor já revisou na cruzada), ou o revisor automático descrito no contexto local (`~/.claude/context/CONTEXT.md`) nos repositórios que ele cobre. Em PR só de texto pequeno (até 20 linhas alteradas, só arquivos `.md`, nenhum código e nenhuma regra de revisão ou merge), o `APPROVE` do Codex na cruzada vale como final, nas condições da skill `delegate` (19/11/2026).
- `security-reviewer` (Sonnet) uma vez por leva grande e sob demanda.
- Plano B nunca em Opus; mockup espera o reinício semanal.
- `delegate.mjs usage --claude` no início de cada onda e resumo semanal no Linear. Linha de base (08 a 22/10/2026): `main:opus` 75% do consumo, 2,14 bi de cache lido em 14 dias.
- Fable só por escalada, com o ok do Alify antes (crédito pago). Contas: 3×Pro; comparar com 1×Max 5x depois da primeira semana medida, com preço da página oficial.

**Why:** o dinheiro, não o trabalho, era o limite; e os cortes acima tiram repetição, não proteção (TDD, cruzada, final e suíte continuam).

**How to apply:** em toda sessão. Ver [[feedback-reserva-revisao-codex]], [[feedback-economia-com-qualidade]] e [[codex-modelos-e-creditos]].
