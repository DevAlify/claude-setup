# Pesquisa: <tema> (<eixo: stack | infra | risco>)

Data: <AAAA-MM-DD>. Agente: <nome>. Modelo: <modelo>.

Regras deste documento:
- Toda afirmação factual leva `[Fn]` na linha e uma entrada na Tabela de fontes.
- Padrão de evidência, em ordem: medição própria, documentação oficial datada, página oficial de preço, benchmark reproduzível. Fonte secundária só serve de pista e leva `[secundária]`. Memória do modelo nunca conta como prova.
- Afirmação sem trecho que a sustente sai do texto e vai para "Não sei".
- Preço sempre em duas colunas, promoção e renovação, com prazo de contrato e moeda. Opção gratuita sempre aparece.
- Limite sempre com o plano (Free, Pro, Enterprise) e se é "padrão, ajustável".

## Pergunta e escopo
<a pergunta que este eixo responde, em até 3 linhas, e o que fica de fora>

## Premissas numéricas
Copiadas do brief. Premissa sem número: "não informado no brief".
- Pico: <n> usuários, <n> ações por minuto por usuário, latência-alvo p95 <n> ms, conexões longas <n>
- Dados: <n> GB hoje, <n> GB em 12 meses, tipo (pessoal, sensível, financeiro), RPO <n>, RTO <n>
- Região e LGPD: <onde ficam os dados>; transferência internacional: <sim ou não>
- Orçamento (BRL/mês): mínimo <n>, esperado <n>, teto <n>

## Requisitos derivados
| Requisito | Conta | Valor | Limite publicado | Fonte | Folga (limite ÷ valor) |
|---|---|---|---|---|---|
| λ no pico (req/s) | usuários × ações/min ÷ 60 | | | | |
| L em voo | λ × W (s), × fator de pico <n> | | | | |
| Conexões ao banco | pool × instâncias | | `max_connections` | [F_] | |
| Conexões longas | sessões simultâneas no pico | | timeout do proxy | [F_] | |
| vCPU e RAM | <base da estimativa> | | plano | [F_] | |

Folga abaixo de 2,0: <itens> exigem teste de carga com o perfil <λ, duração, endpoint>.

## Candidatos
| Opção | O que é | Preço promoção | Preço renovação | Limites relevantes | Saída e dependência | Fontes |
|---|---|---|---|---|---|---|
| <linha de base da casa> | | | | | | |
| <alternativa> | | | | | | |
| <alternativa gratuita> | | | | | | |

Custo mensal (BRL), só no eixo de infra:
| Opção | Mínimo promo / renov. | Esperado promo / renov. | Pico 10x promo / renov. |
|---|---|---|---|

## Medições
<script, ambiente, data e resultado; ou "nenhuma medição feita">

## Riscos observados
| Risco | Opção | Probabilidade | Impacto | Mitigação | Fonte |
|---|---|---|---|---|---|

## Tabela de fontes
| Id | URL | Acesso | Trecho literal (até 25 palavras) | Tipo (medição, oficial, preço, benchmark, secundária) | Confiança (alta, média, baixa) |
|---|---|---|---|---|---|

## Não sei
| Pergunta | O que foi tentado (URL e erro, busca feita) | Como resolver (medição, pergunta ao fornecedor, eixo responsável) |
|---|---|---|
