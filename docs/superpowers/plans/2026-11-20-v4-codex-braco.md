# V4, o Codex como braço de execução: plano de implementação

> **Para quem executa:** use a skill `delegate`. Cada parte da V4 entra em vigor no merge da sua tarefa (spec §9); até lá, vale a regra anterior.

**Objetivo:** instalar a V4. O Codex executa e o Claude orquestra e revisa, com uma revisão do Claude por PR, mais execuções do Codex em paralelo e o Claude como fallback quando o Codex bate o teto.

**Spec:** `docs/superpowers/specs/2026-11-20-v4-codex-braco-design.md`. Decisões confirmadas pelo Alify em 20/11/2026 ("Confirmo a V4").

**Stack:** Node 24 (ESM, `node:test`), Markdown, `gh`, `git`, Codex CLI, graphify.

**Ordem por impacto** (memória `feedback-prioridade-impacto`):
1. **Task 1:** corta uma camada de revisão e libera o paralelo já no próximo PR.
2. **Tasks 2, 3b e 3, em série:** mexem no mesmo `delegate.mjs`.
   - a 2 tira o atrito do roteamento;
   - a 3b fecha a exposição de token antes da automação da reserva;
   - a 3 automatiza a reserva.
3. **Task 6:** só precisa estar pronta antes da Onda 3, e bloqueia o `valer`.
4. **Tasks 4 e 5:** barateiam a revisão do Opus. Correm em paralelo com as outras.

### Task 1: o texto da V4 (cartões 1a e 1b, encadeados)
- **Função:** docs
- **Gravidade:** alta (regra de revisão e de merge).

**Cartão 1a: skill e agentes**
- **Objetivo:**
  - **`skills/delegate/SKILL.md`:**
    - o roteamento da spec §4: as funções de execução no Codex, o `Requer:` e o teto, e até a Task 2 o contorno da reserva por proporção;
    - o paralelismo: até 5 tarefas, o Codex com até 5 execuções (`_routing.parallel.codex`), o Claude com até 2 no fallback, e o freio para 3 acima de 60% semanal;
    - a revisão única com a tabela da spec §5;
    - as assinaturas por caso, incluindo o PR com partes dos dois fornecedores e o Argos (`argos <sha>` só com `APPROVE` sem Critical ou Important, a condição pendente do plano da V3);
    - a conferência manual só leitura quando não há id de parecer da ponte;
    - a linha `Fluxo: V4` no corpo do PR;
    - o `review` recebendo a base como SHA depois de um `fetch` autenticado à parte (`GH_TOKEN=$(gh auth token --user <conta>) git -C <wt> fetch origin main`, depois `review <wt> $(git -C <wt> rev-parse origin/main) ...`, sem `GH_TOKEN` no comando do `review`);
    - a revisão sombra da spec §8 e o dono da atribuição de escape.
  - **`agents/cross-reviewer.md`:** passa a ser a revisão final do simples e da média feitos pelo Codex, e itera até o teto.
  - **`agents/tech-lead.md`:**
    - revisão única e final (itera até 2 rodadas) da alta feita pelo Codex;
    - final da alta feita pelo Claude;
    - revisão sombra sem veto.
  - **`agents/tech-lead.md`, `agents/cross-reviewer.md` e `agents/security-reviewer.md`:** lê o diff inteiro, com o grafo antes, para dependências e para a leitura complementar (spec §7).
- **Arquivos permitidos:**
  - `skills/delegate/SKILL.md`
  - `agents/cross-reviewer.md`
  - `agents/tech-lead.md`
  - `agents/security-reviewer.md`
- **Verificação:** `node -e` que confere:
  - na skill: `_routing.parallel`, `Fluxo: V4`, `cross-reviewer <sha>`, `codex <sha>`, `argos <sha>`, "conferência manual" e "sombra";
  - nos três agentes: "graphify" e "diff inteiro";
  - na skill: nenhuma linha que mande `GH_TOKEN` na frente do `review`.
- **Critérios de aceite:**
  1. As duas tabelas da spec §5 aparecem na skill com o mesmo conteúdo.
  2. Nenhum trecho manda duas revisões do Claude num PR feito só pelo Codex.

**Cartão 1b: CLAUDE.md e memória**
- **Objetivo:**
  - as seções "Superpowers dentro da casa" (revisão e paralelismo), "Claude e Codex implementam" e "Paralelismo" do `CLAUDE.md` com a V4;
  - `memory/fluxo-de-sessoes.md`, `memory/feedback-reserva-revisao-codex.md` e `memory/feedback-economia-com-qualidade.md` atualizados;
  - as linhas deles em `memory/MEMORY.md`.
- **Arquivos permitidos:**
  - `CLAUDE.md`
  - `memory/fluxo-de-sessoes.md`
  - `memory/feedback-reserva-revisao-codex.md`
  - `memory/feedback-economia-com-qualidade.md`
  - `memory/MEMORY.md`
- **Verificação:** `node -e` que confere no `CLAUDE.md` e nos três arquivos de memória:
  - nenhum "duas implementações simultâneas de cada lado";
  - nenhum "40%" de proporção;
  - "uma revisão" por PR e o fallback por teto, iguais ao texto da skill do cartão 1a, no mesmo commit da branch.

  Depois do merge, `node ~/.claude/skills/delegate/sync-codex.mjs`.
- **Critérios de aceite:** nenhuma regra do `CLAUDE.md` ou da memória contradiz a skill do cartão 1a.

### Task 2: roteamento sem proporção
- **Função:** backend
- **Gravidade:** alta (regra de roteamento).
- **Depende de:** nada. Corre junto da Task 1, porque os arquivos são outros.
- **Objetivo:**
  - sai a reserva por proporção (`reserve('share', ...)` e a leitura das decisões dos 7 dias para esse fim);
  - em `roles.json`, `_routing.share` vira `_routing.parallel: { "codex": 5, "claude": 2 }`. As entradas de função ficam como estão, incluindo `mockup` no Codex e os fallbacks Haiku de `docs` e `mechanical` (spec §3);
  - em `skills/start/SKILL.md`, sai a comparação com `_routing.share`, e o passo de uso passa a mostrar o freio de 60%.
- **Arquivos permitidos:**
  - `skills/delegate/delegate.mjs`
  - `skills/delegate/roles.json`
  - `skills/delegate/test/delegate.test.mjs`
  - `skills/start/SKILL.md`
- **Verificação:** a suíte, mais um `node -e` que confere que o `start` não cita `_routing.share`.
- **Critérios de aceite:** o teste de aceitação vem antes.
  1. Com o Claude abaixo de 40% das decisões, uma função de execução abaixo do teto vai para o Codex.
  2. Acima do teto, a reserva é por teto, com o motivo `ceiling`.
  3. Com o `Requer:` de internet, a tarefa vai para o Claude.
  4. Os testes antigos de proporção saem ou viram "não reserva por proporção", e nenhum teste de teto ou de `Requer:` afrouxa.

### Task 3b: ambiente da Verificação e do `integrate`
- **Função:** backend
- **Gravidade:** alta (segurança: token no ambiente de código de PR).
- **Depende de:** Task 2 (mesmo arquivo).
- **Objetivo:**
  - o comando da Verificação da ponte e o comando (`--cmd`) do `integrate` rodam sem `GH_TOKEN`, `GITHUB_TOKEN` e sem as variáveis `DELEGATE_*`;
  - o `fetch` interno do `integrate` e do `review` continua usando o token do processo pai, só para o `git`.
- **Arquivos permitidos:** `skills/delegate/delegate.mjs`, `skills/delegate/test/delegate.test.mjs`
- **Verificação:** a suíte.
- **Critérios de aceite:** teste de aceitação antes.
  1. Uma Verificação despachada com `DELEGATE_IGNORE_RESERVE=1` e `GH_TOKEN` no ambiente não vê nenhum dos dois.
  2. O `--cmd` do `integrate` também não vê nenhum dos dois.
  3. O `fetch` do `integrate` ainda funciona com o token do pai num remoto que o exige (fake).

### Task 3: a reserva cria a worktree; `settle` registra a entrega
- **Função:** backend
- **Gravidade:** alta (`delegate.mjs`).
- **Depende de:** Task 3b (mesmo arquivo).
- **Objetivo:**
  - quando a ponte devolve `reserved`, ela cria a worktree e a branch `agent/<id>` na `Base:` do cartão e grava `executor: "claude"`, `branch` e `worktree` no `meta.json`;
  - `delegate.mjs settle <id> DONE|BLOCKED --commit <sha>` registra o fim. O status sai de `reserved`, e o commit é conferido na branch.
  - A medição passa a contar a reserva com `settle DONE` como entrega do Claude, e a reserva sem `settle` como abandonada. Fecha o item 8 da UMB-247.
- **Arquivos permitidos:**
  - `skills/delegate/delegate.mjs`
  - `skills/delegate/metrics.mjs`
  - `skills/delegate/test/delegate.test.mjs`
  - `skills/delegate/test/metrics.test.mjs`
- **Verificação:** a suíte.
- **Critérios de aceite:** teste de aceitação antes.
  1. Uma reserva cria a worktree na `Base:` do cartão e grava os três campos.
  2. `settle` com um commit que não está na branch é recusado.
  3. A medição conta a reserva com `settle DONE` ligada a um PR mergeado como entrega do Claude, e não conta a reserva sem `settle`.

### Task 6: a política aceita as assinaturas da V4
- **Função:** backend
- **Gravidade:** alta (regra de merge).
- **Bloqueia:** a Onda 3 da V3 (`valer`).
- **Objetivo:** em `merge-policy.mjs`, a revisão final aceita os revisores da spec §5 por nível:
  - simples e média: `cross-reviewer`, `codex`, `tech-lead` e `argos`;
  - alta: `tech-lead` e `argos`;
  - a cruzada exige o revisor do fornecedor oposto ao executor, quando o executor está registrado;
  - o resto da política não muda.
- **Arquivos permitidos:** `skills/delegate/merge-policy.mjs`, `skills/delegate/test/merge-policy.test.mjs`
- **Verificação:** a suíte.
- **Critérios de aceite:** teste de aceitação antes, em `valer`:
  1. Média com `final-review: APPROVE cross-reviewer <HEAD>` libera.
  2. Alta com `cross-reviewer` como final bloqueia.
  3. Alta com `tech-lead` libera.
  4. Simples com `codex` como final libera.
  5. Os exemplos de libera e bloqueia do plano da V3 continuam passando.

### Task 4: o grafo do `claude-setup`
- **Função:** devops
- **Gravidade:** média (lista do contexto local; o grafo fica fora do Git).
- **Objetivo:**
  - rodar `graphify extract . --code-only` e `graphify cluster-only . --no-label` no checkout `~/.claude`, com `graphify-out/` em `.git/info/exclude`;
  - acrescentar o `claude-setup` à lista "Grafos do graphify" do `CONTEXT.md` (repositório `claude-context`).
  - A regra de usar o grafo do checkout principal na worktree já está no `CLAUDE.md`.
- **Arquivos permitidos:** `CONTEXT.md` (no repositório `claude-context`)
- **Verificação:**
  - `graphify query "onde a fila decide o merge" --graph ~/.claude/graphify-out/graph.json` cita `queue.mjs`;
  - `git -C ~/.claude status --porcelain` não lista nada de `graphify-out/`.
- **Critérios de aceite:** o grafo existe localmente, a lista está atualizada e nada do `graphify-out/` entra no Git.

### Task 5: relatório das skills de revisão do skills.sh
- **Função:** pesquisa
- **Gravidade:** média (base para adotar ferramenta de terceiros).
- **Objetivo:** um relatório com até 8 candidatas e as 1 ou 2 propostas para teste. Cada adoção vira cartão próprio, com instalação, um teste numa revisão real e o ganho medido (tokens ou arquivos abertos, antes e depois).
- **Arquivos permitidos:** `docs/superpowers/plans/2026-11-20-v4-skills-revisao.md`
- **Verificação:** `node -e` que confere, para cada candidata, as linhas `Fonte:`, `Custo:`, `Licença:`, `Manutenção:` e `Risco:`, e uma seção `Para testar` com 1 ou 2 nomes.
- **Critérios de aceite:**
  - toda afirmação com fonte;
  - nada pago sem o ok do Alify;
  - nenhuma skill instalada neste cartão.

## O que segue da V3
- As Tasks 18, 19 e 20 e a Onda 3 do plano da V3 seguem lá, pelo fluxo da V4.
- A UMB-248 entra na Task 19.
- A UMB-244, a UMB-245, a UMB-246, a UMB-249 e a Task 6 bloqueiam o `valer`.

## Status
- **Feito:** spec e plano da V4 (este PR); V3 até a Task 17a (PRs #74 a #87).
- **Em andamento:** nada além deste PR. A pesquisa da Task 5 começou e parou no limite do Claude.
- **Próximo passo:** com este PR mergeado, as Tasks 1 e 2 em paralelo; depois a 3b, a 3 e a 6; as Tasks 4 e 5 a qualquer momento.
