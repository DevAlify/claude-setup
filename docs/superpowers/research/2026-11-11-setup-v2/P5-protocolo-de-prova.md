# P5. Protocolo de prova para agentes de planejamento

Pesquisa feita em 11/11/2026. As fontes foram abertas nesta sessão. Quando a página não traz data, vale a data de acesso. "Secundária" marca blog ou curso usado só porque a fonte primária não abriu.

## 1. O que a literatura e a documentação sustentam

| # | Afirmação | Fonte (trecho lido) |
|---|---|---|
| F1 | Deixar o modelo dizer "não sei" reduz muito a informação falsa | Anthropic, Reduce hallucinations: "Explicitly give Claude permission to admit uncertainty. This technique can drastically reduce false information." https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations |
| F2 | Extrair citações literais antes de analisar | mesma página: "ask Claude to extract word-for-word quotes first before performing its task" (para documentos acima de 20 mil tokens) |
| F3 | Afirmação sem citação que a sustente é retirada | mesma página: "If it can't find a quote, it must retract the claim." |
| F4 | Best-of-N: resultados divergentes entre execuções indicam alucinação | mesma página: "Inconsistencies across outputs could indicate hallucinations." |
| F5 | Restringir ao material fornecido | mesma página: "only use information from provided documents and not its general knowledge" |
| F6 | As técnicas reduzem a alucinação, mas não a eliminam | mesma página: "they don't eliminate them entirely. Always validate critical information" |
| F7 | A API de Citations devolve ponteiros válidos e `cited_text` não conta como token de saída | https://platform.claude.com/docs/en/build-with-claude/citations: "citations are guaranteed to contain valid pointers to the provided documents"; "`cited_text` does not count toward your output tokens" |
| F8 | Chain-of-Verification: rascunho, perguntas de checagem, respostas **independentes**, resposta final | arXiv 2309.11495, abstract: "CoVe decreases hallucinations across a variety of tasks" https://arxiv.org/abs/2309.11495 |
| F9 | Mesmo os melhores modelos deixam de sustentar as próprias citações | ALCE, arXiv 2305.14627: "even the best models lack complete citation support 50% of the time" (ELI5) https://arxiv.org/abs/2305.14627 |
| F10 | O modelo chuta porque a avaliação premia o chute e não a abstenção | arXiv 2509.04664: "training and evaluation procedures reward guessing over acknowledging uncertainty" https://arxiv.org/abs/2509.04664 |
| F11 | A autorreflexão trava na primeira resposta (Degeneration-of-Thought); um debate entre agentes ajuda, mas o juiz pode ser parcial se os modelos forem diferentes | arXiv 2305.19118 https://arxiv.org/abs/2305.19118 |
| F12 | Um ADR registra uma única decisão e a justificativa dela | https://adr.github.io/: an ADR "captures a single AD and its rationale"; ASR é "a requirement that has a measurable effect on the architecture" |
| F13 | Seções do template MADR: Context and Problem Statement, Decision Drivers, Considered Options, Decision Outcome, Consequences, **Confirmation**, Pros and Cons of the Options, More Information | https://raw.githubusercontent.com/adr/madr/develop/template/adr-template.md |
| F14 | Pre-mortem: o time parte do princípio de que o projeto já fracassou | HBR 2007, Klein: "team members assume that the project they are planning has just failed" https://hbr.org/2007/09/performing-a-project-premortem |
| F15 | ATAM: método baseado em cenários de atributos de qualidade que levanta *sensitivity points*, *tradeoff points*, riscos e não-riscos | Secundária: slides de curso e artigos que citam CMU/SEI-2000-TR-004 (a página do SEI deu 404). Ex.: https://www.pst.ifi.lmu.de/Lehre/WS0102/architektur/VL9/ATAM.pdf |
| F16 | Matriz ponderada no estilo Kepner-Tregoe: "musts" são filtros de passa ou não passa; "wants" recebem peso e nota | Secundária: "the musts decide who gets to play, but the wants decide who wins" https://www.valuebasedmanagement.net/methods_kepner-tregoe_matrix.html |
| F17 | RPS é uma métrica ruim de capacidade; é melhor medir em recursos (CPU e memória) | Google SRE Book, Handling Overload: "A better solution is to measure capacity directly in available resources." https://sre.google/sre-book/handling-overload/ |
| F18 | Lei de Little: L = λW (concorrência média = vazão × tempo médio), válida só para médias em regime estável | Secundária: https://oneuptime.com/blog/post/2026-09-08-littles-law-rps-latency-concurrency/view. O capítulo Little e Graves (MIT) e o PDF do OCW não abriram |
| F19 | k6 é open source e serve para teste de carga | https://grafana.com/docs/k6/latest/: "Grafana k6 is an open-source, developer-friendly, and extensible performance testing tool" |
| F20 | O padrão de `max_connections` do Postgres é cerca de 100 | PostgreSQL 18.6 docs: "The default is typically 100 connections" https://www.postgresql.org/docs/current/runtime-config-connection.html |
| F21 | `shared_buffers` começa em cerca de 25% da RAM; acima de 40% raramente compensa | https://www.postgresql.org/docs/current/runtime-config-resource.html |
| F22 | Cloudflare Tunnel: 1.000 túneis por conta e 25 réplicas ativas de `cloudflared` por túnel (limites padrão) | https://developers.cloudflare.com/cloudflare-one/account-limits/ |
| F23 | Proxy Read Timeout da Cloudflare: 125 s (HTTP 524), ajustável só no Enterprise | https://developers.cloudflare.com/fundamentals/reference/connection-limits/ |
| F24 | O preço da Hostinger KVM 4 é promocional: US$ 12,99/mês no plano de 24 meses, "Renews at $28.99/mo" (4 vCPU, 16 GB, 200 GB NVMe, 16 TB) | https://www.hostinger.com/vps-hosting (Black Friday, lido em 11/11/2026) |
| F25 | LGPD art. 33: a transferência internacional só é permitida nos casos listados (país adequado, cláusulas-padrão etc.) | https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm |
| F26 | Cláusulas-padrão da ANPD: Resolução CD/ANPD nº 19, de 23/08/2024; adoção sem alterações | https://www.gov.br/anpd/pt-br/assuntos/assuntos-internacionais/transferencia-internacional-de-dados |

Duas lições práticas desta própria pesquisa. Primeira: de memória eu esperaria um timeout de 100 s na Cloudflare, e a página oficial diz 125 s (F23). Segunda: o preço de vitrine da VPS é menos da metade do preço de renovação (F24). Os dois casos mostram por que número de plataforma só entra no plano com fonte aberta na hora.

Estado local: hoje nenhum agente nem spec do setup trata de pesquisa ou evidência. A busca por "pesquis|fonte|alucina|evidência" em `C:/Users/alify/.claude/agents/*.md` e `docs/superpowers/specs/*.md` voltou vazia. Agentes existentes: backend-engineer, cross-reviewer, frontend-implementer, security-reviewer, tech-lead.

## 2. Protocolo

### (a) Padrão de evidência

Hierarquia, da mais forte para a mais fraca:

1. **Medição própria** (k6 ou métrica de produção), com script e resultado versionados (F19, F17).
2. **Documentação oficial ou página de preço oficial**, com URL, data de acesso e trecho literal (F7, F20 a F24).
3. **Paper revisado ou benchmark reproduzível**, com metodologia e versão (F8 a F11).
4. **Fonte secundária** (blog, curso, fórum): só como pista. Precisa do rótulo `[secundária]` e não sustenta sozinha um número que decide algo.
5. **Memória do modelo: não conta como prova.** Pode virar hipótese, nunca afirmação (F5, F10).

Regras:
- Toda afirmação factual leva `[Fn]` na linha. A tabela de fontes registra URL, data de acesso, trecho literal de até 25 palavras e o tipo de fonte (F2, F3).
- Afirmação sem trecho que a sustente sai do texto e vai para "Não sei" (F3).
- Preço precisa dizer se é promocional ou de renovação, o prazo de contrato e a moeda (F24).
- Limite de plano precisa dizer o plano (Free, Pro, Enterprise) e se é "padrão, ajustável" (F22, F23).
- Quando o material é longo e local (PDF, doc), o agente extrai as citações primeiro e analisa depois (F2). Pela API, use Citations (F7).
- **Sem fonte:** escreva "não confirmado". Diga o que foi tentado (URL que deu 403 ou 404, busca sem resultado) e qual medição ou pergunta ao fornecedor resolveria.

### (b) Roteiro de pesquisa: stack, infraestrutura e provedor

Perguntas obrigatórias, cada uma respondida com número ou com "não sei":

1. **Carga:** usuários ativos no pico, requisições por segundo de pico (média e p95), latência-alvo p95, conexões longas (WebSocket, SSE), jobs em fila.
2. **Dados:** volume hoje e em 12 meses, crescimento por mês, tipos de dado (pessoal, sensível, financeiro), retenção e backup (RPO e RTO).
3. **Região e LGPD:** onde os dados ficam e se há transferência internacional. Se houver, qual base do art. 33 se aplica, por exemplo cláusulas-padrão da Res. CD/ANPD 19/2024 (F25, F26).
4. **Custo mensal em faixas:** mínimo, esperado e no pico de 10x, em BRL. Separe o preço promocional do preço de renovação (F24).
5. **Operação:** quem opera, se é self-hosted (Coolify na VPS) ou gerenciado, quanto trabalho de patch, backup e monitoramento isso dá por mês.
6. **Saída do provedor:** formato de exportação, quanto do código fica preso ao fornecedor, custo e tempo estimados da migração.

**De "nível de conexões" a requisito numérico:**
1. Estime o pico de requisições por segundo λ: usuários no pico × ações por minuto ÷ 60. Escreva a premissa.
2. Concorrência média L = λ × W, com W = latência média por camada (F18, secundária). Exemplo: 50 req/s × 0,2 s = 10 requisições em voo. Aplique uma folga para picos e percentis, que a fórmula não cobre (F18).
3. Conexões ao banco: some o pool de cada instância × o número de instâncias e compare com `max_connections` (cerca de 100 por padrão, F20). Se passar, a decisão precisa incluir um pooler.
4. Conexões longas: cada WebSocket ou SSE aberto ocupa um slot durante toda a sessão. Requisição longa atrás da Cloudflare cai em 125 s (F23).
5. Converta tudo em recurso (vCPU e RAM), não só em RPS (F17). Compare com o plano: KVM 4 = 4 vCPU, 16 GB (F24); Postgres usa cerca de 25% da RAM em `shared_buffers` (F21).
6. **Confira contra o limite publicado** de cada componente (F20 a F23), em tabela: requisito, limite, fonte, folga. Se a folga for menor que 2x, o item vira risco.
7. **Prove com medição** quando a folga for apertada ou a decisão for cara: um script k6 com o perfil do passo 1, rodado contra staging, com o resultado anexado (F19).

### (c) Formato da decisão

- Pelo menos **3 alternativas reais**, incluindo "não fazer ou manter como está" quando fizer sentido. Use o template MADR (F13).
- **Matriz ponderada** (F16, secundária):
  - "Musts" são filtros de passa ou não passa: LGPD, orçamento máximo, limite de conexões coberto, stack suportada. Quem não passa sai antes de receber nota.
  - "Wants" recebem peso de 1 a 5, com soma registrada. Nota de 1 a 5 por alternativa, sempre com a fonte. Total = Σ peso × nota.
  - Teste de sensibilidade: troque o peso dos 2 critérios mais pesados. Se o vencedor mudar, a decisão é frágil e isso precisa ser dito (ideia de sensitivity point, F15).
- **Recomendação** em uma frase, mais os trade-offs aceitos (tradeoff points, F15).
- **O que me faria mudar de ideia:** 2 ou 3 gatilhos mensuráveis, por exemplo "p95 acima de 400 ms com 2x a carga" ou "renovação acima de R$ X". Viram a seção *Confirmation* do MADR (F13).
- Um ADR por decisão (F12), salvo em `docs/adr/NNNN-titulo.md`.

### (d) Autoquestionamento

- **Pre-mortem** (F14): "Daqui a 6 meses essa escolha deu errado. Por quê?" Liste pelo menos 5 causas, com probabilidade e impacto, e a mitigação ou o sinal de alerta de cada uma.
- **Cenários obrigatórios**, cada um com resposta e evidência:
  1. **10x de carga:** qual limite estoura primeiro (F20 a F23)? Quanto custa ir para o próximo degrau?
  2. **Queda do provedor** (VPS, Cloudflare, API externa): o que para, qual o RTO e qual o plano B?
  3. **Orçamento cortado pela metade:** qual alternativa ainda passa nos "musts"?
  4. **Requisito muda** (novo país, dado sensível, tempo real): a decisão aguenta ou vira um novo ADR?
  5. **Fim da promoção:** custo no preço de renovação (F24).
- Não basta o mesmo agente revisar a si próprio, por causa do Degeneration-of-Thought (F11). O questionamento sério vem de outro agente (e).

### (e) Verificação independente

Um segundo agente, o **verificador**, recebe só o documento e a tabela de fontes. Ele não vê o raciocínio do autor, porque a checagem independente é a parte que funciona no CoVe (F8). O trabalho dele:
1. **Conferir as citações:** abrir cada URL e confirmar que o trecho existe e sustenta a afirmação. Resultado por item: OK, divergente ou inacessível. Isso é necessário porque modelos erram citação com frequência (F9).
2. **Conferir os números:** recalcular cada conta (λ, L, conexões, custo).
3. **Tentar refutar:** buscar a melhor alternativa que ficou de fora e o pior cenário não tratado.
4. Se possível, o verificador é de outro fornecedor ou modelo. Mas o juiz pode ser parcial entre modelos diferentes (F11), então o critério de aprovação fica escrito: zero citação divergente nos "musts" e todo número recalculado bate.
5. Best-of-N barato em afirmação crítica: fazer a mesma pergunta 2 ou 3 vezes; se as respostas divergirem, marcar `[baixa]` (F4).

### (f) Rótulos de confiança e seção "Não sei"

- `[alta]`: fonte primária lida agora e conferida pelo verificador, ou medição própria.
- `[média]`: fonte primária lida, ainda sem conferência, ou várias fontes secundárias concordando.
- `[baixa]`: só fonte secundária, ou execuções que divergiram.
- `[não sei]`: sem fonte. Vai para a seção final com a ação que resolveria.
- Uma decisão não pode apoiar um "must" em afirmação `[baixa]` ou `[não sei]`. Ou se resolve, ou se pergunta ao Alify.
- Abster-se é resposta válida e esperada (F1, F10).

## 3. Esqueleto: documento de pesquisa

```markdown
# Pesquisa: <tema>  (data, autor-agente, modelo)
## Pergunta e escopo
## Premissas numéricas (fonte ou "estimativa do Alify")
- Pico: __ usuários, __ req/s (p95), latência-alvo p95 __ ms, conexões longas __
- Dados: __ GB hoje, __ GB em 12m, tipo (pessoal/sensível), RPO __ RTO __
- Região/LGPD: __ ; transferência internacional? base do art. 33: __
- Orçamento: faixa mínima __ / esperada __ / teto __ (BRL/mês)
## Requisitos derivados
| Requisito | Conta | Valor | Limite publicado | Fonte | Folga |
## Candidatos encontrados (>= 3)
| Opção | O que é | Preço (promo/renovação) | Limites relevantes | Saída/lock-in | Fontes |
## Medições (se houver): script, ambiente, resultado
## Tabela de fontes
| Id | URL | Acesso | Trecho literal (<=25 palavras) | Tipo | Confiança |
## Não sei
| Pergunta | O que foi tentado | Como resolver |
```

## 4. Esqueleto: documento de decisão (MADR + matriz + pre-mortem)

```markdown
# NNNN. <decisão curta>
Status: proposta | aceita | substituída por NNNN   Data: __
## Context and Problem Statement
## Decision Drivers (musts e wants com peso)
## Considered Options (>= 3)
## Matriz
| Critério | Tipo | Peso | Opção A | Opção B | Opção C | Fonte |
| LGPD ok | must | - | passa | passa | falha | [F_] |
| Custo renovação | want | 5 | 4 | 3 | - | [F_] |
| Total | | | __ | __ | - | |
Sensibilidade: trocando pesos de X e Y, vencedor = __
## Decision Outcome: escolhida __, porque __
### Consequences (boas, ruins, trade-offs aceitos)
### Confirmation (gatilhos que me fariam mudar de ideia + como medir)
## Pre-mortem (>= 5 causas: probabilidade, impacto, mitigação)
## Cenários: 10x carga | queda do provedor | orçamento -50% | requisito muda | fim da promo
## Verificação independente: verificador __, citações OK __/__, números recalculados __, objeções e respostas
## Não sei
```

## 5. Não confirmado

- O ganho de cerca de 30% da "prospective hindsight" (Mitchell, Russo e Pennington, 1989) só aparece em fontes secundárias. O resumo da HBR lido não traz o número.
- O texto primário do ATAM (CMU/SEI-2000-TR-004) não abriu: a página do SEI deu 404. As definições vêm de material secundário (F15).
- O enunciado primário da Lei de Little (Little e Graves, MIT) não abriu: houve redirect e o PDF não renderizou. Usei uma fonte secundária (F18).
- As convenções originais de peso do Kepner-Tregoe (escala de 1 a 10) aparecem só em guias secundários.
- Quantas conexões cada `cloudflared` abre: a página oficial do Tunnel não informa.
- Limite de tamanho de upload por plano na Cloudflare: a página de connection limits manda para a documentação de Cache, que não foi lida.
- Os limites de conexões e workers do Coolify e da stack Next.js 16 na VPS não foram pesquisados nesta frente.

## 6. O que isso implica para a V2

1. **Criar o agente `researcher`** (opus, só leitura e web) com este protocolo no prompt. Ele entrega o documento de pesquisa (seção 3) com a tabela de fontes e a seção "Não sei" obrigatórias. Base: F1, F3, F5.
2. **Criar o agente `verifier`** (sonnet, só leitura e web, contexto separado). Ele abre toda URL citada, recalcula as contas e tenta refutar. Aprova só com zero divergência nos "musts". Base: F8, F9, F11. A regra "revisor nunca abaixo de sonnet" do CLAUDE.md já cobre isso.
3. **ADR obrigatório em decisão de stack, infra ou provedor**: template da seção 4 em `docs/adr/` de cada repo, um ADR por decisão e commit próprio, o que casa com o pedido de commits atômicos. Base: F12, F13.
4. **Gate no brainstorming**: a spec só vai para aprovação com o ADR aceito, a verificação OK e nenhum "must" apoiado em `[baixa]` ou `[não sei]`.
5. **Planilha de capacidade padrão** nos requisitos derivados: λ, L, pool × instâncias contra `max_connections`, timeout de 125 s, réplicas do Tunnel, vCPU e RAM da VPS. Base: F17, F18, F20 a F24. Folga abaixo de 2x exige um teste k6 (F19).
6. **Preço sempre em duas colunas** (promo e renovação) e em BRL. Isso completa a regra "Nada pago sem aviso" e a memória "Fonte oficial primeiro" (F24).
7. **Checagem de LGPD fixa** no roteiro: região dos dados, base do art. 33 e cláusulas-padrão da ANPD (F25, F26).
8. **Custo**: o pesquisador fica em opus (planejamento, onde errar sai caro) e o verificador em sonnet. Best-of-N só em afirmação crítica. fable fica fora do fluxo padrão, como já está no CLAUDE.md.
9. **Ponytail aplicado ao protocolo**: decisão pequena e reversível, como uma lib dentro do mesmo ecossistema, usa um ADR curto, sem pre-mortem completo. O protocolo inteiro vale para decisão cara de reverter: provedor, banco, auth, região de dados.
