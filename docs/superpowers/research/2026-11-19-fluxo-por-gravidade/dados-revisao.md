# Dados do fluxo de revisão (14 dias, 05 a 19/11/2026, máquina Windows)

Fonte: `meta.json` e `review.json` de cada execução da ponte (`delegate.mjs`) e log de subagentes do hook `agent-return.mjs` (este só existe desde 18/11). Os 177 PRs da Clinic rodaram na máquina Linux e NÃO estão nestes números.

## Volume
- PRs mergeados (orgs DevAlify e syphraax): 60. Por repositório: claude-setup 33, umbra-genoma-loja 17, claude-context 6, outros 4.
- Execuções de implementação pela ponte: 17 (7 DONE no Codex, 10 `reserved`, que viraram subagente Claude).
- Revisões do Codex (`delegate.mjs review`): 91 (61 de 1ª rodada, 30 de 2ª). Duas foram `--plan`. Por risco: 41 com `Risco: alto`, 50 normais.
- Tokens do Codex: revisão 33,1M, implementação 27,9M.

## Por tipo de repositório
| Tipo | Revisões do Codex | 2ª rodada | CHANGES_REQUIRED | Tokens |
|---|---:|---:|---:|---:|
| Regras do setup (claude-setup, claude-context: Markdown de regras, skills, agentes) | 68 | 23 | 36 | 21,0M |
| Carreira (ferramentas em Python) | 12 | 5 | 11 | 7,4M |
| Código de produto | 11 | 2 | 4 | 4,8M |

## Resultado das rodadas
- 1ª rodada: 19 APPROVE, 33 CHANGES_REQUIRED, 7 failed, 2 rate_limited.
- 2ª rodada: 12 APPROVE, 18 CHANGES_REQUIRED (a 2ª aprova 40%).
- Ciclos de cruzada reabertos pela regra "Important demonstrado depois da 2ª rodada vira BLOCKED e reabre o ciclo": 10.
- Achados: 0 Critical, 92 Important, 17 Minor. 50 das 91 revisões tiveram ao menos um Important.
- Revisões por worktree (uma por cartão ou PR): mediana 2, máximo 12.

## Três PRs de hoje (regras do setup, só Markdown)
- #68 (V2.6, CLAUDE.md enxuto e cortes de etapa, ~130 linhas): 6 revisões do Codex (2 ciclos; o 1º terminou em BLOCKED) e 2 chamadas do tech-lead. O tech-lead pegou 1 Important que a cruzada não viu: no passo 11, a condição para tirar a label `no-automerge` exigia um comentário `final-review` que o revisor automático (Argos) nunca escreve.
- #69 (regra do PR só de texto, 9 linhas): 7 revisões do Codex (3 ciclos) e 1 do tech-lead, que aprovou com 3 Minor.
- #70 (ajustes das 3 Minor, 4 linhas): 1 revisão do Codex (APPROVE) e 1 do tech-lead (APPROVE).
- Padrão observado: em texto de regra, cada rodada achou um caso de borda NOVO (teto furado, comentário de aprovação vencido aceito pelo guard, cadeia de `--previous`, worktree suja). Os achados eram reais, mas a correção de um abria o próximo.

## Subagentes Claude (18 e 19/11 apenas)
tech-lead 8, cross-reviewer 4.

## Proposta do Claude (V2.7), para você avaliar
1. Teto real de duas rodadas: Important demonstrado depois da 2ª é corrigido na mesma branch e quem confere a correção é o tech-lead na revisão final, em vez de reabrir o ciclo de cruzada. O merge continua travado até a final aprovar.
2. Regra e documento em texto ficam com uma rodada de cruzada: as correções da 1ª vão direto para o tech-lead, que confere e faz a final na mesma chamada. Código continua com duas rodadas.
Efeito estimado nos 14 dias: 91 → cerca de 55 revisões do Codex (−40%). PR de regra do setup: 2 chamadas em vez de até 9.
Fica como está: tech-lead em todo PR (a medição de quatro semanas decide).
