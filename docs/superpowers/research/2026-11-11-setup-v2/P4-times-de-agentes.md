# P4. O que o mercado aprendeu sobre times de agentes para desenvolver software

Pesquisa feita em 11/11/2026. Toda afirmação traz a fonte lida nesta sessão (URL e trecho curto) ou o arquivo local (caminho:linha). O que não deu para confirmar está em "Não confirmado".

Fontes principais (abreviadas no texto):
- **[BEA]** Anthropic, Building effective agents: https://www.anthropic.com/engineering/building-effective-agents
- **[MAR]** Anthropic, How we built our multi-agent research system: https://www.anthropic.com/engineering/multi-agent-research-system
- **[SUB]** Claude Code, Subagents: https://code.claude.com/docs/en/sub-agents
- **[BP]** Claude Code, Best practices: https://code.claude.com/docs/en/best-practices
- **[TEAMS]** Claude Code, Agent teams: https://code.claude.com/docs/en/agent-teams
- **[CHOOSE]** Claude Platform, Choosing a model: https://platform.claude.com/docs/en/about-claude/models/choosing-a-model
- **[COST]** Claude Platform, Optimizing for cost and intelligence: https://platform.claude.com/docs/en/about-claude/models/optimizing-for-cost-and-intelligence
- **[OAI]** OpenAI, A practical guide to building agents (PDF): https://cdn.openai.com/business-guides-and-resources/a-practical-guide-to-building-agents.pdf
- **[CDX]** OpenAI Codex, Best practices: https://learn.chatgpt.com/guides/best-practices (redirecionado de developers.openai.com/codex/learn/best-practices)
- **[COG1]** Cognition, Don't Build Multi-Agents: https://cognition.com/blog/dont-build-multi-agents
- **[COG2]** Cognition, Multi-Agents: What's Actually Working: https://cognition.com/blog/multi-agents-working
- **[BMAD]** BMAD Method, Skills and agents: https://docs.bmad-method.org/reference/skills-and-agents/ e repositório https://github.com/bmad-code-org/BMAD-METHOD
- **[SK]** GitHub Spec Kit: https://github.com/github/spec-kit e https://raw.githubusercontent.com/github/spec-kit/main/spec-driven.md
- **[KIRO]** Kiro specs: https://kiro.dev/docs/specs/ e https://kiro.dev/docs/specs/feature-specs/
- **[SP]** Superpowers: https://github.com/obra/superpowers
- **[FAB]** kit da fábrica (só leitura): `.../scratchpad/fabrica-zip/fabrica-de-agentes/.fabrica/spec/equipe.mjs`

---

## (a) Padrões de orquestração e quando cada um vale

Regra geral das três casas: começar simples e só acrescentar agente quando melhorar o resultado de forma medida.
- Anthropic: "finding the simplest solution possible, and only increasing complexity when needed" e adicionar complexidade "_only_ when it demonstrably improves outcomes" [BEA].
- OpenAI: "maximize a single agent's capabilities first" e "often a single agent with tools is sufficient" [OAI p.15].
- Workflow x agente: workflow = "predefined code paths"; agente = LLM que "dynamically direct[s] their own processes" [BEA].

| Padrão | Quando vale (trecho da fonte) | Uso no nosso setup |
|---|---|---|
| Encadeamento (prompt chaining) | "task can be easily and cleanly decomposed into fixed subtasks" [BEA] | spec → plano → tarefas → revisão (já é o superpowers) |
| Roteamento | "distinct categories that are better handled separately" [BEA]; inclui mandar o fácil para modelo barato: "Routing easy/common questions to smaller, cost-efficient models like Claude Haiku" [BEA] | triagem do pedido (bug, ajuste, feature, spike) e escolha de modelo por papel |
| Paralelização (seções ou votação) | "divided subtasks can be parallelized for speed" [BEA] | revisão em paralelo por lente (segurança, desempenho, testes) [TEAMS, "Run a parallel code review"] |
| Orquestrador e trabalhadores | "complex tasks where you can't predict the subtasks needed" [BEA] | sessão principal despacha tarefas do plano |
| Avaliador e otimizador | "clear evaluation criteria" [BEA]; Cognition: "clean context leads to a notable improvement ... generator-verifier loop" [COG2] | implementador + revisor de outro contexto, 2 rodadas |
| Gerente x descentralizado (handoff) | gerente: agentes como ferramentas de um LLM central; descentralizado: "one way transfer" entre pares, bom quando não precisa de síntese central [OAI p.17-21] | gerente (o nosso caso); handoff só em triagem |
| Conselheiro (advisor / smart friend) | modelo menor roda o laço e consulta o maior; "An advisor can help only when the executor consults it" [COST]; Cognition: funciona "when both models are strong" [COG2] | executor Sonnet/Sol com escalada para Opus |

Contra-ponto que vale para código: Cognition defende "Share context" e "Actions carry implicit decisions" e diz que escritores em paralelo dispersam decisões [COG1]; em 2026 mantém que "most of the sexy ideas in that space still don't see meaningful adoption" e que o que funciona são subagentes só de leitura, revisor de contexto limpo, smart friend e gerente com filhos com muita engenharia de contexto [COG2].

## (b) Quando mais agentes ajudam e quando atrapalham (números publicados)

**Custo em tokens**
- Agentes gastam ~4x os tokens de um chat; multiagente, "about 15× more tokens than chats" [MAR].
- O uso de tokens explicou 80% da variância de desempenho no BrowseComp [MAR].
- Agent teams: "use significantly more tokens than a single session"; "Token costs scale linearly" [TEAMS].
- Subagente custa tokens e às vezes tempo: um subagente novo "can end up *slower* than doing the task where you are" e, sendo o mesmo modelo, dá "parallelism or a fresh pair of eyes ... but not a smarter answer" [BP].

**Quando ganhou**
- Pesquisa: Opus como líder e Sonnet como subagentes superaram um Opus sozinho em 90,2% na avaliação interna de pesquisa [MAR].
- Delegação só ganhou em dois casos: "Routine work with a long cost tail" e "Work larger than one context window" [COST].
- Busca de defeitos: Opus 5.5 com subagentes Sonnet 5.5 "cost about a third less than one Claude Opus 5.5 session ... and scored about the same" [COST].

**Quando perdeu**
- "When the work is one dependent chain, or fits in a single context without a long cost tail, the orchestrator's model alone at lower effort came out ahead in every case measured" [COST].
- Código com subagentes Haiku 5.5 sob Opus 5.5 medium: custo -32%, taxa de acerto -4 pontos (IC 95% 1,3 a 7,1), "about what a mix of `low` and `medium` without subagents would give" [COST]. Ou seja: antes de delegar ao barato, testar baixar o esforço.
- Advisor: no benchmark de código, +1,7 ponto ("at the edge of run-to-run noise") por ~2,1x o custo; onde o executor quase não consultava, ficou igual ou pior (Chartography -7 pontos) [COST].
- Multiagente é fraco quando todos precisam do mesmo contexto ou há muitas dependências; "coding tasks" têm menos subtarefas paralelizáveis que pesquisa [MAR].

**Tamanho de time e de tarefa**
- "Start with 3-5 teammates"; "5-6 tasks per teammate"; "Three focused teammates often outperform five scattered ones" [TEAMS].
- "Two teammates editing the same file leads to overwrites. Break the work so each teammate owns a different set of files" [TEAMS].
- Escala de esforço: fato simples = 1 agente com "3-10 tool calls"; pesquisa complexa = "more than 10 subagents with clearly divided responsibilities" [MAR].
- Superpowers: tarefas de "2-5 minutes each", "fresh subagent per task with a review after each" [SP].
- Quando dividir agentes (OpenAI): muitos condicionais no prompt ou ferramentas parecidas; "more than 15 well-defined, distinct tools" funcionam em uns casos, outros falham "with fewer than 10 overlapping tools" [OAI p.15].

## (c) Como definir um papel determinístico

O que as fontes pedem, item a item:

1. **Entrada fixa e fronteira.** "Each subagent needs an objective, an output format, guidance on the tools and sources to use, and clear task boundaries" [MAR]. Teammates "don't inherit the lead's conversation history", então o pedido carrega o contexto [TEAMS].
2. **Saída por arquivo, não por telefone sem fio.** Subagentes gravam o resultado fora e passam referência leve ao coordenador, contra o "game of telephone" [MAR]. Pedir "short summaries back" [BP].
3. **Um papel, uma tarefa.** "Design focused subagents: each subagent should excel at one specific task"; descrição que "single out one subagent", dentro do orçamento de 15.000 tokens de descrições [SUB].
4. **Ferramentas mínimas, imposta pelo harness.** `tools` como allowlist ou `disallowedTools` como denylist [SUB]; revisor com `tools: Read, Grep, Glob` é limite "enforced by Claude Code rather than requested in a prompt" [BP].
5. **Modelo e esforço fixos no arquivo.** Frontmatter aceita `model` (`sonnet`, `opus`, `haiku`, `fable`, ID ou `inherit`) e `effort` (`low` a `max`), além de `maxTurns`, `skills`, `memory`, `hooks`, `permissionMode` [SUB].
6. **Regra sem exceção vira hook, não texto.** CLAUDE.md é não determinístico; hook, deny rule e managed setting são determinísticos [BP]. "If something has to happen every time, make it a hook" [BP]. Stop hook com exit 2 devolve o agente ao trabalho até o check passar [BP]. Para enforcement real, hook `command` ou `http`; hook `prompt`/`agent` "isn't deterministic either" [BP]. Manter o conjunto pequeno: "If you ever find yourself at forty of them, most are probably preferences" [BP].
7. **Checklist curto e com foco.** Revisor contra a spec, "report gaps that affect correctness and skip style"; "A reviewer that's asked to find problems will always find *something*" [BP].
8. **Ponto fixo no fluxo.** Spec Kit: comandos em ordem fixa (`/speckit-constitution`, `-specify`, `-plan`, `-tasks`, `-implement`) [SK]; Kiro: requirements, design, tasks, cada um num arquivo [KIRO].
9. **Ambiguidade marcada, não adivinhada.** Spec Kit exige "[NEEDS CLARIFICATION: specific question]" [SK spec-driven.md]; Kiro usa EARS: "WHEN [condition/event] THE SYSTEM SHALL [expected behavior]" [KIRO feature-specs].
10. **Gates antes de implementar.** Spec Kit "Phase -1: Pre-Implementation Gates" (simplicidade, anti-abstração); exceção vai para "Complexity Tracking" [SK spec-driven.md]. Constituição com "Test-First ... NON-NEGOTIABLE" e "Maximum 3 projects for initial implementation" [SK spec-driven.md].
11. **Profundidade de aninhamento.** Subagente pode criar subagentes até 3 níveis; `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH=1` desliga; ou tirar `Agent` das `tools` [SUB].
12. **Medição.** Começar com ~20 casos reais e LLM-as-judge [MAR]; "Having a good evaluation set is the most important step" para escolher modelo [CHOOSE].

Estado atual do Alify: os 5 agentes declaram só `name`, `tools` e `model` no frontmatter (C:/Users/alify/.claude/agents/*.md:2-5), sem `effort`, `maxTurns` nem `disallowedTools`; o esforço só está fixado no lado do Codex (C:/Users/alify/.claude/skills/delegate/roles.json:3-8).

## (d) Escolha de modelo por papel (custo x benefício)

- Matriz oficial: Fable 5.2 = "highest available capability" (sessões de horas, pesquisa profunda); Opus 5.5 = "Complex agentic coding"; Sonnet 5.5 = "everyday coding, agent ... workloads"; Haiku 5.5 = "lowest latency and price", inclui "subagent tasks" [CHOOSE]. "Most workloads start with Claude Opus 5.5" [CHOOSE].
- **Esforço antes de trocar de modelo:** "Tuning effort is often a better lever than switching models" [CHOOSE]. Opus 5.5 e Haiku 5.5 têm padrão `medium`; Sonnet 5.5 e Fable `high` na API [CHOOSE]. No Claude Code, os quatro "default to `medium`"; subir para `high`/`xhigh` em bug de código alheio, teste instável, mudança de schema; baixar para `low` em idas e vindas rápidas [BP].
- Haiku para subagente simples: "collecting the files that import a module or checking links" [BP]; o Explore embutido usa o modelo da conversa, e um `Explore` próprio com `model: haiku` sobrepõe [SUB].
- Fable custa mais e ganha pouco no meio do laço: como orquestrador "cost 19% more and scored about the same"; sozinho, +1,6 a +5,9 pontos sobre Opus `high` por 1,5x a 2,4x o custo [COST].
- OpenAI: protótipo com o modelo mais capaz em tudo para ter linha de base, depois "try swapping in smaller models" [OAI p.~7]. Codex: tarefas bem delimitadas em esforço baixo, "Extra High for long, agentic, reasoning-heavy tasks" [CDX].
- Sonnet orquestrando e Opus aconselhando só compensa se o executor consulta; medir a taxa de consulta antes [COST].

Mapa sugerido (deduzido das fontes acima, não é recomendação literal de nenhuma delas):

| Papel | Modelo | Esforço | Base |
|---|---|---|---|
| Busca, inventário, links, lint mecânico | haiku / Luna | low | [BP], [CHOOSE] |
| Implementar tarefa bem especificada | sonnet / Sol | medium | [CHOOSE] Sonnet everyday coding |
| Revisor de correção contra spec | sonnet | medium; high se dinheiro/auth | [BP] effort high para casos fáceis de deixar passar |
| Pesquisa e arquitetura na fase de plano | opus | high | [CHOOSE] Opus; [MAR] Opus líder |
| Depuração difícil, revisão final de PR de risco | opus xhigh; fable por escalada | xhigh | [BP], [COST] |

## (e) Papéis que os métodos usam e o que serve a uma empresa de 3 pessoas

| Método | Papéis | Observação |
|---|---|---|
| BMAD (atual) | Analyst (Mary), PM (John), PO (Sofia), Architect (Winston), Developer (Amelia), UX Designer (Sally); Technical Writer "on hiatus" [BMAD] | o Developer acumula revisão (`REVIEW`) e testes (`TESTS`); `bmad-code-review` roda "several independent reviewers" e faz triagem [BMAD]. Pequeno vai direto: "Small changes go straight to build. Complex work gets the depth it needs" [BMAD repo] |
| Spec Kit | sem personas: comandos por fase + constituição [SK] | papel = fase |
| Kiro | sem personas: 3 arquivos por feature, `bugfix.md` para bug [KIRO] | papel = artefato |
| Superpowers | brainstorming, plano, implementador por tarefa, revisão em 2 estágios ("spec compliance, then code quality") [SP] | é o que o Alify já usa |
| Claude Code (exemplos oficiais) | code-reviewer só leitura, debugger, data-scientist, db-reader com hook [SUB] | papéis pequenos e de ferramenta mínima |
| Fábrica [FAB] | 36 agentes em 11 departamentos e 5 squads [FAB:9-29, 248-674] | ver seção seguinte |

Tendência comum: os métodos maduros **encolhem** o elenco (BMAD aposentou o QA separado no v6, conforme resumo de busca, e pôs revisão e testes no Developer [BMAD]; Spec Kit e Kiro nem têm personas). O que se justifica numa empresa pequena: (1) analista/pesquisador de plano, (2) arquiteto, (3) implementador por camada, (4) revisor de correção contra spec, (5) revisor de segurança, (6) explorador barato. PM, PO, SM, release manager e SRE separados são cerimônia para 3 sócios.

## O kit da fábrica (equipe.mjs): o que levar e o que faltava

**Vale levar**
- Contexto efêmero e handoff por arquivo em `docs/esteira/<id>/` [FAB:90]; casa com [MAR] (saída em arquivo) e com "Chat novo para cada etapa" do CLAUDE.md global.
- Segregação: "Quem constrói não aprova, e revisores não editam código" [FAB:92]; e perfis de acesso por papel com ferramentas bloqueadas [FAB:34-71]. Casa com [BP] (revisor só leitura imposto pelo harness).
- "Só o CTO delega; especialistas não criam subagentes" [FAB:94]: vira `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` ou `Agent` fora das `tools` [SUB].
- Briefing padrão com Objetivo, Entradas, Critério de pronto, Saída esperada [FAB:224-231]: é exatamente o "objective, output format, ... boundaries" de [MAR].
- Formato de papel com missão, entradas, checklist, saída, limites e handoff [FAB:244-247]; ADR com "pelo menos duas alternativas" [FAB:138]; requisitos não funcionais "com números e forma de medir" [FAB:142]; todo bug ganha teste de regressão [FAB:206]; spike sai com relatório, "nunca release" [FAB:209].
- Gate verificado por hook ("Um hook devolve o agente ao trabalho") [FAB:91], que [BP] confirma como o meio determinístico.

**O que faltava**
- **Critérios numéricos.** Vários itens dizem só "dentro do orçamento" ou "mínima": "Cobertura mínima do projeto atingida" [FAB:166], "Tempo da suíte dentro do orçamento" [FAB:499], "Erro e latência dentro do SLO" [FAB:189], "Core Web Vitals ... dentro do orçamento" [FAB:381]. Nenhum valor definido.
- **Saída com esquema.** `saida` é só caminho de arquivo [ex. FAB:264, 357]; não há JSON Schema como o que o Alify já tem (`C:/Users/alify/.claude/skills/delegate/result.schema.json`, `review.schema.json`).
- **Comandos concretos.** Fora `node .fabrica/esteira.mjs liberar-a3 <id>` [FAB:200] e `squad on` [FAB:236], nenhum papel diz que comando rodar (typecheck, teste, lint, gitleaks, semgrep): só nomes de ferramenta em texto [FAB:577].
- **Esforço e limites de turno.** `esforco` aparece em 5 de 36 agentes no lado Claude [FAB:323, 350, 572, 586, 599]; nenhum `maxTurns`.
- **Commits atômicos.** Nenhuma regra de commit por tarefa ou de tamanho de diff (busca em REGRAS e PRINCIPIOS [FAB:89-105]).
- **Pesquisa com fonte na fase de plano.** O arquiteto avalia "build ou buy" [FAB:328], mas não há exigência de fonte citada nem de cenários de falha, que é o pedido (4) do Alify.
- **Tamanho e stack.** 36 agentes contra "3-5 teammates" e "Three focused teammates often outperform five scattered ones" [TEAMS]; stack Java/Spring [FAB:365], MCP de Supabase, Vercel e Railway [FAB:76-78] e vault Obsidian [FAB:668], fora da stack do Alify (Coolify, sem vault: memória `sem-vault-grafos-por-projeto.md`).
- **Custo.** Nenhuma regra de quando NÃO paralelizar; [COST] mostra que cadeia dependente perde ao delegar.

---

## Não confirmado

- Lista de papéis do BMAD v4 (Analyst, PM, Architect, SM, Dev, QA com gate PASS/CONCERNS/FAIL/WAIVED) e trilhas Quick Flow "1-15 stories" / BMad Method "10-50+ stories": só vieram de espelhos e resumos de busca; as páginas oficiais lidas (docs.bmad-method.org) redirecionaram e não mostraram esses números.
- Descrição de uma linha de `/speckit.clarify` e `/speckit.analyze` e a marcação `[P]` de tarefas paralelas: o README atual do Spec Kit lista `/speckit-converge` e não mostra esses comandos.
- Guia de boas práticas de Codex sobre commits ou tamanho de diff: a página diz só "one chat per coherent unit of work" [CDX]; nada explícito sobre commit atômico.
- Página oficial de Superpowers sobre commit por tarefa: o README cita "commit" só no ciclo TDD ("watch it pass, commit") [SP]; não li o texto completo do skill.
- Números do guia OpenAI sobre modelos (não há); a página exata da frase de linha de base no PDF foi extraída por texto (linha 155 de `pdftotext`), sem número de página confirmado.
- Ganho medido de revisão multiagente em código: o único número achado é da Cognition ("2 bugs per PR", "~58% ... severe") sobre o produto deles [COG2]; não é comparação controlada.

## O que isso implica para a V2

1. **Elenco pequeno e fixo: 7 papéis Claude, não 36.** `explorer` (haiku, low, só leitura), `researcher` (opus, high, Read/WebSearch/WebFetch, sem Edit), `architect` (opus, high, escreve só em docs/), `frontend-implementer` e `backend-engineer` (sonnet, medium), `spec-reviewer` (sonnet, medium, Read/Grep/Glob), `security-reviewer` (sonnet, high). `tech-lead` (opus, xhigh) fica como revisão final. Base: [TEAMS] 3-5, [SUB] foco e ferramenta mínima, [CHOOSE] matriz.
2. **Frontmatter completo em todo agente:** `model`, `effort`, `maxTurns`, `tools` ou `disallowedTools`. Hoje falta `effort` em todos (C:/Users/alify/.claude/agents/*.md:2-5). Base: [SUB], [CHOOSE] "Tuning effort is often a better lever".
3. **Diluir o desenvolvimento para o Claude por regra de roteamento, não por exceção:** tarefa com cadeia dependente ou que cabe num contexto vai para um implementador só (Claude ou Codex) em esforço menor; só tarefas com arquivos disjuntos vão em paralelo, no máximo 3 de uma vez. Base: [COST] "one dependent chain ... alone at lower effort came out ahead", [TEAMS] arquivos disjuntos. Alternar fornecedor por tarefa mantém a revisão cruzada do CLAUDE.md global.
4. **Planejamento com pesquisa provada (pedido 4):** o `researcher` entrega um arquivo com esquema fixo: opções (mín. 2, como [FAB:138]), cada afirmação com URL e trecho, custo em R$ por mês, cenários de falha (mín. 3) e "Não confirmado". O `architect` lê esse arquivo e escreve o ADR; um segundo `researcher` em contexto limpo tenta derrubar a escolha (padrão de hipóteses concorrentes [TEAMS] e verificador limpo [COG2]). Só em feature nova ou mudança de infra; ajuste pequeno pula (BMAD "Small changes go straight to build").
5. **Commits atômicos como hook, não como texto:** um `PreToolUse` em `git commit` que bloqueia se o diff staged tocar mais de um escopo da tarefa ou passar de N linhas (definir N, ex.: 400), e um `Stop` hook com typecheck e testes. Base: [BP] "If something has to happen every time, make it a hook", Stop hook exit 2. Regras de gosto ficam no CLAUDE.md.
6. **Saída com esquema em todo papel**, reaproveitando `result.schema.json` e `review.schema.json` do delegate também para os subagentes Claude; resultado vai para arquivo e o orquestrador lê só o resumo [MAR].
7. **Critérios numéricos que a fábrica não tinha:** fixar por projeto cobertura mínima, tempo máximo da suíte, orçamento de Web Vitals e tamanho máximo de diff, num arquivo de constituição por repositório (ideia do Spec Kit [SK]), com gates "Phase -1" de simplicidade antes de implementar.
8. **Revisor que não inventa trabalho:** prompt do `spec-reviewer` igual ao de [BP]: comparar contra a spec, só lacunas de correção, "skip style". Mantém as 2 rodadas do setup atual.
9. **Fable só em escalada medida:** [COST] mostra ganho pequeno por 1,5x a 2,4x o custo; manter a regra atual de pedir ok.
10. **Medir antes de crescer:** 20 tarefas reais como conjunto de avaliação [MAR] para comparar Sonnet x Haiku no `explorer` e esforço medium x high no implementador; `/usage` por subagente [BP] para cortar quem não paga o custo.
11. **Aninhamento desligado:** `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH=1` ou `Agent` fora das `tools` dos especialistas, como a "cadeia de comando única" da fábrica [FAB:94], [SUB].
12. **Não ligar agent teams no fluxo padrão:** é experimental, gasta mais tokens e forma times sem pedido quando ligado [TEAMS]; usar só para revisão paralela ou depuração com hipóteses concorrentes.
