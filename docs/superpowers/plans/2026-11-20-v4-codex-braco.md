# V4, o Codex como braço de execução: plano de implementação

> **Para quem executa:** use a skill `delegate`. Cada parte da V4 entra em vigor no merge da sua tarefa (spec §9); até lá, vale a regra anterior.

**Objetivo:** instalar a V4. O Codex executa e o Claude orquestra e revisa, com uma revisão por PR, do fornecedor que não executou, mais execuções do Codex em paralelo, o Claude como fallback quando o Codex bate o teto e o graphify inteiro a serviço da revisão.

**Spec:** `docs/superpowers/specs/2026-11-20-v4-codex-braco-design.md`.
- Decisões confirmadas pelo Alify em 20/11/2026 ("Confirmo a V4").
- Em 21/11/2026, o Alify autorizou executar ("mete ficha") e pediu para usar tudo o que o graphify oferece; as partes pagas ficam de fora sem aviso.

**Stack:** Node 24 (ESM, `node:test`), Markdown, `gh`, `git`, Codex CLI, graphify.

**Ordem por impacto** (memória `feedback-prioridade-impacto`):
1. **Task 1 (texto) e Task 3b (ambiente), em paralelo.**
   - A 1 corta uma camada de revisão e libera o paralelo.
   - A 3b é a primeira tarefa de código e fecha o token no ambiente da suíte.
2. **Task 4 (graphify inteiro).** Barateia toda revisão seguinte e corre em paralelo com o resto, mas o `integrate` e o merge dela esperam o merge da 3b.
3. **Tasks 2 e 3, em série depois da 3b**, porque mexem no mesmo `delegate.mjs`.
4. **Tasks 6 e 7:** feitas (PRs #92 e #93); eram pré-requisito da Onda 3 e do `valer`.
5. **Task 5:** o relatório já entrou neste PR. Os testes das duas candidatas vêm depois da Task 4, para medir contra o graphify atualizado.

### Task 1: o texto da V4 (cartões 1a e 1b, encadeados)
- **Função:** docs
- **Gravidade:** alta (regra de revisão e de merge).

**Cartão 1a: skill e agentes**
- **Objetivo:**
  - **`skills/delegate/SKILL.md`:**
    - o roteamento da spec §4 (as funções de execução no Codex, o `Requer:`, o teto e o paralelismo);
    - o paralelismo com os números no texto: até 5 tarefas, o Codex com até 5 execuções, o Claude com até 2 no fallback, e o freio para 3 acima de 60% semanal. Os números vêm de `_routing.parallel`.
    - a revisão única com a tabela da spec §5;
    - as assinaturas por caso, incluindo o PR misto e o Argos (em `aviso`, `argos <sha>` registrado pelo orquestrador só com `APPROVE` sem Critical ou Important; em `valer`, publicado pelo próprio Argos);
    - as linhas `Fluxo: V4` e `Executor:` no corpo do PR;
    - a conferência manual só leitura quando não há id de parecer da ponte;
    - o `review` com a base em SHA, condicionado ao `fetch`: `GH_TOKEN=$(gh auth token --user <conta>) git -C <wt> fetch origin main && base=$(git -C <wt> rev-parse origin/main) && node ... review <wt> "$base" ...`, sem `GH_TOKEN` no comando do `review`, que não roda se o `fetch` falhar;
    - a revisão sombra (registro `shadow-review:`) e o dono da atribuição de escape.
  - **`agents/cross-reviewer.md`:** passa a ser a revisão final do simples e da média feitos pelo Codex, e itera até o teto.
  - **`agents/tech-lead.md`:**
    - a revisão única e final da alta feita pelo Codex (itera até 2 rodadas);
    - a final da alta feita pelo Claude;
    - a revisão sombra sem veto, com a linha `shadow-review:`.
  - **`agents/tech-lead.md`, `agents/cross-reviewer.md` e `agents/security-reviewer.md`:**
    - leem o diff inteiro;
    - antes de abrir arquivos fora do diff, usam o grafo (`graphify affected`, `query`, `explain`, `prs <n>` com `--budget`);
    - registram a consulta útil com `save-result --outcome useful|dead_end|corrected` (spec §7 e Task 4).
- **Arquivos permitidos:**
  - `skills/delegate/SKILL.md`
  - `agents/cross-reviewer.md`
  - `agents/tech-lead.md`
  - `agents/security-reviewer.md`
- **Verificação:** `node -e` que confere:
  - na skill: `Fluxo: V4`, `Executor:`, `Cartões:`, `cross-reviewer <sha>`, `codex <sha>`, `argos <sha>`, "conferência manual" e `shadow-review:`;
  - numa mesma linha da skill, o `fetch`, o `rev-parse` e o `review` encadeados por `&&`, com a frase de que o `review` nunca roda em comando separado do `fetch`;
  - nos três agentes: "graphify", "diff inteiro" e `save-result`;
  - na skill: nenhuma linha com `GH_TOKEN` na frente do `review`.
- **Critérios de aceite:**
  1. As duas tabelas da spec §5 aparecem na skill com o mesmo conteúdo.
  2. Nenhum trecho manda uma segunda revisão do Claude num PR feito só pelo Codex, além da revisão sombra da spec §8.

**Cartão 1b: CLAUDE.md e memória**
- **Objetivo:**
  - **No `CLAUDE.md`:**
    - as seções "Superpowers dentro da casa" (revisão e paralelismo), "Claude e Codex implementam" e "Paralelismo" com a V4;
    - na seção `graphify`: ler o diff inteiro sempre e usar o grafo para localizar dependências e limitar só a leitura complementar. Sai o "abra só o que o grafo apontou".
  - **Na memória:** `memory/fluxo-de-sessoes.md`, `memory/feedback-reserva-revisao-codex.md` e `memory/feedback-economia-com-qualidade.md` atualizados, com as linhas deles em `memory/MEMORY.md`.
- **Arquivos permitidos:**
  - `CLAUDE.md`
  - `memory/fluxo-de-sessoes.md`
  - `memory/feedback-reserva-revisao-codex.md`
  - `memory/feedback-economia-com-qualidade.md`
  - `memory/MEMORY.md`
- **Verificação:** `node -e` que confere no `CLAUDE.md` e nos três arquivos de memória:
  - nenhum "duas implementações simultâneas de cada lado", nenhum "40%" de proporção e nenhum "abra só o que o grafo apontou";
  - a presença de "uma revisão" por PR, do fallback por teto e de "diff inteiro" na seção `graphify`.

  Depois do merge, `node ~/.claude/skills/delegate/sync-codex.mjs`.
- **Critérios de aceite:** nenhuma regra do `CLAUDE.md` ou da memória contradiz a skill do cartão 1a.

### Task 3b: ambiente da Verificação e do `integrate`
- **Função:** backend
- **Gravidade:** alta (segurança: token no ambiente de código de PR).
- **Depende de:** nada. É a primeira tarefa de código e corre junto da Task 1.
- **Objetivo:**
  - o comando da Verificação da ponte e o comando (`--cmd`) do `integrate` rodam sem `GH_TOKEN`, sem `GITHUB_TOKEN` e sem as variáveis `DELEGATE_*`;
  - o `fetch` interno do `integrate` e do `review` continua usando o token do processo pai, só no `git`.
- **Arquivos permitidos:** `skills/delegate/delegate.mjs`, `skills/delegate/test/delegate.test.mjs`
- **Verificação:** a suíte.
- **Critérios de aceite:** teste de aceitação antes.
  1. Uma Verificação despachada com `DELEGATE_IGNORE_RESERVE=1`, `GH_TOKEN` e `GITHUB_TOKEN` no ambiente não vê nenhum dos três.
  2. O `--cmd` do `integrate` também não vê nenhum dos três.
  3. O `fetch` do `integrate` funciona com o token do pai num remoto que o exige (fake).

### Task 2: roteamento sem proporção
- **Função:** backend
- **Gravidade:** alta (regra de roteamento).
- **Depende de:** Task 3b (mesmo arquivo).
- **Objetivo:**
  - sai a reserva por proporção (`reserve('share', ...)` e a leitura das decisões dos 7 dias para esse fim);
  - em `roles.json`, `_routing.share` vira `_routing.parallel: { "codex": 5, "claude": 2 }`. As entradas de função ficam como estão (spec §3);
  - em `skills/start/SKILL.md`, sai a comparação com `_routing.share`, e o passo de uso mostra o freio de 60%.
- **Arquivos permitidos:**
  - `skills/delegate/delegate.mjs`
  - `skills/delegate/roles.json`
  - `skills/delegate/test/delegate.test.mjs`
  - `skills/start/SKILL.md`
- **Verificação:** a suíte, mais um `node -e` que confere que o `start` não cita `_routing.share`.
- **Critérios de aceite:** teste de aceitação antes.
  1. Com o Claude abaixo de 40% das decisões, uma função de execução abaixo do teto vai para o Codex.
  2. Acima do teto, a reserva é por teto, com o motivo `ceiling`.
  3. Com o `Requer:` de internet, a tarefa vai para o Claude.
  4. Nenhum teste de teto ou de `Requer:` afrouxa.

### Task 3: reserva, `settle` e PR misto
- **Função:** backend
- **Gravidade:** alta (`delegate.mjs`).
- **Depende de:** Task 2 (mesmo arquivo).
- **Objetivo:**
  - Quando a ponte devolve `reserved`, ela cria a worktree e a branch `agent/<id>` na `Base:` do cartão e grava `executor: "claude"`, `branch`, `worktree` e `base` no `meta.json`.
  - Toda execução da ponte passa a gravar `base`.
  - `delegate.mjs settle <id> DONE|BLOCKED --commit <sha>` registra o fim: o status sai de `reserved`, e o commit é conferido na branch.
  - A medição liga os cartões de um PR pela cadeia de `base`, a partir da branch do PR. Um PR com cartões dos dois fornecedores conta uma entrega `misto`, uma vez só. A reserva sem `settle` é abandonada e não conta. Fecha o item 8 da UMB-247.
- **Arquivos permitidos:**
  - `skills/delegate/delegate.mjs`
  - `skills/delegate/metrics.mjs`
  - `skills/delegate/test/delegate.test.mjs`
  - `skills/delegate/test/metrics.test.mjs`
- **Verificação:** a suíte.
- **Critérios de aceite:** teste de aceitação antes.
  1. Uma reserva cria a worktree na `Base:` do cartão e grava os quatro campos.
  2. `settle` com um commit fora da branch é recusado.
  3. Um cartão do Claude com `settle DONE`, seguido de um cartão do Codex que publica o PR, gera uma entrega `misto`, contada uma vez.
  4. A reserva sem `settle` não conta.

### Task 6: a política aceita as assinaturas da V4
- **Função:** backend
- **Gravidade:** alta (regra de merge).
- **Bloqueia:** a Onda 3 da V3 (`valer`).
- **Objetivo:**
  - **Leitura:**
    - o guard e a fila leem do corpo do PR as linhas `Fluxo:`, `Executor:` e `Cartões:` e as passam ao avaliador, junto com os níveis liberados do repositório (`v4Levels` no `gravity-map.json`, ao lado do `mode`);
    - o executor vem dos `Cartões:`: cartões dos dois fornecedores fazem o PR misto. Um `Executor:` que diverge dos `Cartões:` bloqueia.
  - **Para `Fluxo: V4`, a política valida:**
    - a cruzada sempre do fornecedor oposto ao executor de cada parte, com as duas cruzadas no PR misto;
    - a final pesada (`tech-lead` ou `argos`), aceita em qualquer nível e para qualquer executor, desde que a cruzada esteja certa;
    - a final leve (`cross-reviewer` ou `codex`), aceita só no simples e na média, só do fornecedor oposto ao executor e só se o nível estiver em `v4Levels`;
    - na alta, só a final pesada.
  - **Sem `Fluxo: V4`:** valem as regras da V3.
- **Arquivos permitidos:**
  - `skills/delegate/merge-policy.mjs`
  - `skills/delegate/test/merge-policy.test.mjs`
  - `skills/delegate/gravity-map.json` (só o campo `v4Levels`, vazio em todo repositório)
  - `skills/delegate/gravity.mjs` (a leitura de `v4Levels`)
  - `skills/delegate/test/gravity.test.mjs`
  - `hooks/guard.mjs`
  - `hooks/test/guard.test.mjs`
  - `skills/delegate/queue.mjs`
  - `skills/delegate/test/queue.test.mjs`
- **Verificação:** a suíte, incluindo `hooks/test`.
- **Critérios de aceite:** teste de aceitação antes, em `valer`.
  1. O mesmo PR de média com `final-review: APPROVE cross-reviewer <HEAD>`, com a média em `v4Levels`, é liberado quando marcado V4 e bloqueado sem a marca.
  2. Os casos de fornecedor:
     - Codex executou uma média, com final `codex`: bloqueia;
     - Claude executou um simples, com final `cross-reviewer`: bloqueia;
     - Claude executou uma alta, com cruzada `codex` e final `tech-lead`: libera;
     - PR misto com as cruzadas `codex` e do revisor do Claude, mais a final da tabela: libera;
     - PR misto com uma só cruzada: bloqueia.
  3. Na alta, `cross-reviewer` como final bloqueia, e `tech-lead` libera.
  4. Uma média V4 com final `cross-reviewer` num repositório sem a média em `v4Levels` bloqueia, e com `tech-lead` libera.
  5. Uma média feita pelo Claude, fora de `v4Levels`, com cruzada `codex` e final `tech-lead`: libera.
  6. `Executor: codex` com `Cartões:` dos dois fornecedores bloqueia, e o mesmo PR com `Executor: misto` e as duas cruzadas libera.
  7. Os exemplos de libera e bloqueia do plano da V3 continuam passando.

### Task 7: a revisão sombra na medição
- **Função:** backend
- **Gravidade:** alta (piso de `skills/delegate/`).
- **Bloqueia:** a Onda 3 da V3.
- **Objetivo:**
  - `metrics` conta as linhas `shadow-review:` por repositório e nível: cobertura (PRs com sombra), achados e janela, à parte do `so-final`;
  - PR sem sombra fica fora da amostra;
  - a amostra de cada nível recomeça depois do último PR com `achados>0`: só contam os PRs com sombra mergeados depois dele, e o achado antigo não bloqueia para sempre.
- **Arquivos permitidos:** `skills/delegate/metrics.mjs`, `skills/delegate/test/metrics.test.mjs`
- **Verificação:** a suíte.
- **Critérios de aceite:** teste de aceitação antes.
  1. Um PR com sombra e `achados=0` no SHA mergeado conta como observado sem achado.
  2. Um PR sem sombra não conta.
  3. Uma sombra de um SHA diferente do HEAD mergeado não conta.
  4. Numa série com um achado no meio, só contam os PRs com sombra depois dele. A amostra volta a ficar limpa quando completa 10 PRs em pelo menos 5 dias.

### Task 4: o graphify inteiro
- **Função:** devops
- **Gravidade:** média (ferramenta local; o grafo fica fora do Git).
- **Objetivo:**
  - **Atualizar:** o graphify da 0.9.94 para a 0.9.113 e a skill (`graphify install --platform agents`), conferindo o changelog de 0.9.94 a 0.9.113 antes.
  - **Grafo do `claude-setup`:** `graphify extract . --code-only` e `cluster-only . --no-label` no checkout `~/.claude`, com `graphify-out/` em `.git/info/exclude`; acrescentar o `claude-setup` à lista do `CONTEXT.md` (repositório `claude-context`).
  - **`.graphifyrc`** com `query_budget` e `query_depth` nos repositórios com grafo, para limitar os tokens de cada consulta.
  - **Hook `--strict`** (`graphify claude install --strict`) nos repositórios com grafo: nega o primeiro Read e Grep da sessão até uma consulta ao grafo. Ele grava uma seção no `CLAUDE.md` do projeto, então entra por PR em cada repositório. O primeiro é o `claude-setup`; nos outros, um cartão por repositório, com o mesmo texto.
  - **`graphify prs <n>`** e `prs --conflicts`, rodados pelo orquestrador e pelos revisores (texto do cartão 1a), sem integração na `queue.mjs` e sem o `--triage`, que chama LLM pago.
  - **`graphify benchmark`** antes e depois, para medir a redução de tokens; e `reflect` periódico sobre o `save-result`, gerando o `LESSONS.md` local.
- **Arquivos permitidos:**
  - `CONTEXT.md` (no `claude-context`)
  - o `CLAUDE.md` do `claude-setup`, só a seção que o `graphify claude install` grava
  - `.graphifyrc` na raiz do `claude-setup`
- **Verificação:**
  - `graphify --version` mostra 0.9.113;
  - `graphify query "queue merge decision" --graph ~/.claude/graphify-out/graph.json` cita `queue.mjs` (em inglês, porque o grafo casa com os nomes do código);
  - `git -C ~/.claude status --porcelain` não lista nada de `graphify-out/`;
  - `graphify benchmark` registrado antes e depois.
- **Critérios de aceite:**
  - nada pago, sem `--triage` e sem Graphify Cloud;
  - a seção que o hook grava no `CLAUDE.md` não contradiz a seção `graphify` do cartão 1b. Se contradisser, vale a do 1b, e o hook roda sem gravar.

### Task 5: skills de revisão do skills.sh
- **Função:** pesquisa
- **Gravidade:** média.
- **Feito neste PR:** o relatório `docs/superpowers/plans/2026-11-20-v4-skills-revisao.md`, com as candidatas, as descartadas, o que o graphify oferece e as 2 propostas para teste.
- **Próximo:** um cartão por candidata (fallow-review e code-review-graph), depois da Task 4. Cada um traz:
  - a instalação só do CLI, sem gravar MCP, hooks ou `CLAUDE.md`;
  - um teste em 2 ou 3 PRs já mergeados;
  - o ganho medido contra o graphify atualizado (tokens e arquivos abertos, antes e depois).
- **Critérios de aceite:** nada pago sem o ok do Alify, e nenhuma skill instalada sem o cartão de adoção revisado.

## O que segue da V3
- As Tasks 18, 19 e 20 e a Onda 3 do plano da V3 seguem lá, pelo fluxo da V4.
- A UMB-248 entra na Task 19.
- Bloqueiam o `valer`: a UMB-244, a UMB-245, a UMB-246 e a UMB-249.

## Status
- **Feito:**
  - Tasks 1, 2, 3, 3b, 4, 5 (relatório), 6 e 7 (PRs #88 a #96);
  - os Minor da V4 nos PRs #97 (`requireV4`), #98 (medição), #99 (mockup e texto), #100 (reserva) e #101 (fechamento);
  - o `mockup-designer` com a quarta skill de design e a prova de melhora (#102);
  - os testes de adoção da Task 5 (#103): fallow e code-review-graph medidos em 3 PRs e num teste A/B com o `tech-lead`. Recomendação: não adotar nenhuma das duas agora. A decisão é do Alify;
  - os quatro pontos de "Antes de qualquer `valer`" (este PR): `mode` e `v4Levels` inválidos bloqueiam, a `policy` injetada na fila é validada, o guard lê o mapa de `origin/main` e o motivo do bloqueio cita o `v4Levels`.
- **Decidido pelo Alify em 22/11/2026:**
  - o mockup roda no Codex com gpt-6.2-astra high;
  - sempre que vai ao Claude (acima do teto, por `Requer:` ou com o Astra indisponível por `rate_limited` ou `model_unavailable`), roda em Fable, sem pedir ok;
  - com o Astra e o Fable indisponíveis pelo plano, vai ao melhor modelo disponível no esforço máximo.
  - o front precisa ficar melhor que o estado atual, com prova e evidência (no `mockup-designer` e na memória, #102).
- **Autorização do `DELEGATE_IGNORE_RESERVE` nesta leva:** Alify, 22/11/2026: 'o limite do codex tá aqui, pode despachar'; vale para os cartões dos Minor da V4. Não foi usada nos PRs #102 em diante: o Codex estava em 24% da semana, com outra conta.
- **Decidido pelo orquestrador neste PR, dentro da spec:**
  - `v4Levels` só aceita `simples` e `media`. `alta` na lista é erro, porque a alta nunca tem final leve;
  - quando o guard não consegue ler o mapa de `origin/main`, ele nega o merge. Antes, o mapa ausente só gerava aviso;
  - o aviso do guard em `aviso` continua mostrando o que o `valer` negaria com o `v4Levels` real do repositório.
- **Revisão sombra:**
  - no #102, a sombra achou um Important que a revisão única deixou passar: uma exigência que o papel não cumpria no Codex, sem rede. A amostra de média do `claude-setup` recomeça do zero;
  - no #103, a sombra não achou nada além da revisão única.
- **Limites conhecidos, antes de qualquer `valer`:**
  - o `hooks/guard.mjs` roda do checkout vivo do `~/.claude`. Só o mapa vem de `origin/main`;
  - a referência local `refs/remotes/origin/main` do `~/.claude` pode ser reapontada à mão (`git update-ref`, `git fetch` com refspec, `git remote set-url`), e o guard não nega esses comandos. É o Important 1 do gate de segurança deste PR, aceito como limite;
  - o mapa de `origin/main` é o da última busca. Depois de mudar o `mode` de um repositório, cada máquina precisa de `git fetch` no `~/.claude`, e o guard não avisa a idade da referência;
  - o `~/.claude/context/config.json` local pode zerar os `owners` e desligar a regra de merge.
- **Minor aceitos:**
  - a cadeia de `base` na medição só reconhece PRs mergeados dentro da janela coletada (afeta tokens, nunca o `clean`);
  - o `unedited()` aceita edição no mesmo segundo da criação;
  - o `settle` de `rate_limited` sem `resume` aceita um commit parcial do Codex (só contagem);
  - execuções do Codex anteriores ao #100 não têm `baseSha` e só fecham com `settle BLOCKED`;
  - a lista `skills` da função mockup no `roles.json` cita três skills, e o `mockup-designer` cita a quarta (`redesign-existing-projects`). Alinhar na próxima mudança do `roles.json`;
  - o guard valida o mapa inteiro, e o `loadPolicy` valida só a entrada do próprio repositório. Uma entrada inválida de outro repositório trava o merge manual, mas não a fila. As duas falham fechado para o repositório da entrada inválida;
  - no teste do guard "applies valer from origin/main over aviso from the live checkout", o mock `read` que sobrou não é mais consultado. A ausência de leitura do checkout vivo é garantida pelo código, não pelo teste;
  - o guard não tem teste com um `git show` real, porque o `exec` é sempre simulado.
- **Decidido pelo Alify em 23/11/2026:** o mockup roda no Claude Fable por padrão; o Astra (Codex) é o fallback, quando o plano do Claude não tem o Fable; sem os dois, Opus no esforço máximo ou Sol. Entrou no #109 e substitui a decisão de 22/11/2026 sobre a rota do mockup.
- **Feito em 23/11/2026:** #105 a #112 no `claude-setup` e o PR `syphraax/ops#18` aprovado, à espera do Alify. O detalhe, as pendências do `valer` e as âncoras da auditoria de segurança estão no `## Status` do plano da V3 (`2026-11-19-fluxo-por-gravidade.md`).
- **Revisão sombra:** os oito PRs desta leva são de nível alto, com o `tech-lead` como revisão única e final, e não contam para a amostra de simples nem de média.
- **Próximo:**
  - retirar o motivo `share` de `readRoutingDecisions` depois de 28/11/2026;
  - as pendências do `valer` listadas no plano da V3;
  - a Onda 3 da V3, depois delas e de cinco dias de medição.
