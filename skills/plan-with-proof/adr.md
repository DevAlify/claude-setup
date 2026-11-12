# <decisão curta>

Status: proposta | aceita | substituída por <arquivo>
Data: <AAAA-MM-DD>. Autor: architect (<modelo>). Pesquisa: `docs/superpowers/research/<AAAA-MM-DD>-<tema>/`

Formato MADR (https://adr.github.io/madr/). Um ADR registra uma decisão só. Toda nota e todo "must" citam `[Fn]` de um relatório da pasta de pesquisa; o Id é prefixado pelo eixo (`S` stack, `I` infra, `R` risco), por exemplo `[I-F3]`.

## Contexto e problema
<até 10 linhas, com a carga em números copiada do brief>

## Critérios de decisão
Musts (passa ou não passa):
- <LGPD>
- <orçamento máximo na renovação: R$ <n>/mês>
- <capacidade coberta com folga de 2x, ou teste de carga previsto>
- <stack suportada pela casa>

Wants (peso de 1 a 5):
| Critério | Peso |
|---|---|
| | |
| Soma dos pesos | <n> |

## Alternativas consideradas
1. <linha de base da casa>
2. <alternativa>
3. <alternativa>

Excluídas por "must": <alternativa: must reprovado [Fn]>, ou "nenhuma".

## Matriz
| Critério | Tipo | Peso | <A> | <B> | <C> | Fonte |
|---|---|---|---|---|---|---|
| <LGPD> | must | | passa | passa | falha | [R-F_] |
| <custo na renovação> | want | 5 | 4 | 3 | | [I-F_] |
| Total (soma de peso × nota) | | | | | | |

Sensibilidade: trocando os pesos de <critério X> e <critério Y>, o vencedor é <alternativa>. Decisão: estável | frágil.

## Capacidade
| Requisito | Valor | Limite publicado | Folga | Fonte |
|---|---|---|---|---|

Itens com folga abaixo de 2x e o teste de carga previsto: <itens, ou "nenhum">.

## Resultado da decisão
Escolhida: <alternativa>, porque <uma frase>.

### Consequências
- Boas: <...>
- Ruins: <...>
- Trade-offs aceitos: <...>

### Confirmação
O que me faria mudar de ideia, com número e forma de medir:
1. <gatilho mensurável, ex.: p95 acima de <n> ms com 2x a carga, medido por <como>>
2. <gatilho, ex.: renovação acima de R$ <n>/mês>
3. <gatilho opcional>

## Prós e contras das alternativas
### <A>
- Prós: <...> [Fn]
- Contras: <...> [Fn]

## Pre-mortem
Resumo em até 5 linhas; detalhe em `docs/superpowers/research/<AAAA-MM-DD>-<tema>/premortem.md`.

## Verificação independente
Veredito do verifier: PROVADO | PROVADO_COM_RESSALVAS | REFUTADO, em <data>. Afirmações OK <n>/<n>. Contas que batem <n>/<n>. Ressalvas: <lista ou "nenhuma">.

## Não sei
| Pergunta | Por que importa | Como resolver |
|---|---|---|
