# V4, o Codex como braço de execução: plano de implementação

> **Para quem executa:** use a skill `delegate`. Até o merge da Task 1, os PRs deste plano seguem o fluxo da V3. Depois dele, seguem o da V4.

**Objetivo:** instalar a V4. O Codex executa e o Claude orquestra e revisa, com uma revisão do Claude por PR, mais execuções do Codex em paralelo e o Claude como fallback quando o Codex bate o teto.

**Spec:** `docs/superpowers/specs/2026-11-20-v4-codex-braco-design.md`. Decisões confirmadas pelo Alify em 20/11/2026 ("Confirmo a V4").

**Stack:** Node 24 (ESM, `node:test`), Markdown, `gh`, `git`, Codex CLI, graphify.

**Ordem por impacto** (memória `feedback-prioridade-impacto`):
- **Task 1:** é a que mais devolve horas já no próximo PR, porque corta uma camada de revisão e libera o paralelo.
- **Tasks 2 e 3:** tiram o atrito do roteamento e da reserva. São código e vão em série, porque mexem no mesmo `delegate.mjs`.
- **Tasks 4 e 5:** barateiam a revisão do Opus.

### Task 1: o texto da V4 (skill, agentes, CLAUDE.md, memória)
- **Função:** docs
- **Gravidade:** alta (regra de revisão e de merge).
- **Cartões encadeados:**
  - **1a:** a skill `delegate` e os agentes.
  - **1b:** o `CLAUDE.md` e a memória.
- **Objetivo:**
  - **`skills/delegate/SKILL.md`:**
    - o roteamento sem proporção, com o fallback por teto;
    - o paralelismo: até 5 tarefas, o Codex com até 5 execuções (`_routing.parallel.codex`), o Claude com até 2 no fallback, e o freio para 3 acima de 60% semanal;
    - a revisão única por PR, pela tabela da spec §5, com o registro em duas linhas (`cross-review:` e `final-review:` do mesmo revisor e SHA);
    - a autoria mista só na troca por teto;
    - fora o redespacho com `DELEGATE_IGNORE_RESERVE` para manter o fornecedor.
  - **`agents/cross-reviewer.md`:** passa a ser a revisão final do simples e da média feitos pelo Codex. Itera até o teto e publica as duas linhas.
  - **`agents/tech-lead.md`:** passa a ser a revisão única (itera até 2 rodadas) da alta feita pelo Codex, e a final da alta feita pelo Claude no fallback.
  - **`agents/tech-lead.md`, `agents/cross-reviewer.md` e `agents/security-reviewer.md`:** o grafo primeiro, como requisito (spec §7).
  - **`CLAUDE.md`:** as seções "Superpowers dentro da casa", "Claude e Codex implementam" e "Paralelismo" com a V4.
  - **Memória:** `memory/fluxo-de-sessoes.md`, `memory/feedback-reserva-revisao-codex.md`, `memory/feedback-economia-com-qualidade.md` e as linhas delas em `memory/MEMORY.md`.
- **Arquivos permitidos:**
  - `skills/delegate/SKILL.md`
  - `agents/cross-reviewer.md`
  - `agents/tech-lead.md`
  - `agents/security-reviewer.md`
  - `CLAUDE.md`
  - `memory/fluxo-de-sessoes.md`
  - `memory/feedback-reserva-revisao-codex.md`
  - `memory/feedback-economia-com-qualidade.md`
  - `memory/MEMORY.md`
- **Verificação:**
  - `node -e` que confere no texto:
    - nenhuma regra de "40%" ou de "proporção" de execução;
    - "uma revisão" por PR;
    - `_routing.parallel`;
    - o fallback por teto;
    - "graphify" nos três agentes.
  - E depois do merge, `node ~/.claude/skills/delegate/sync-codex.mjs`.
- **Critérios de aceite:**
  1. A tabela de revisão da spec §5 aparece igual na skill, com o registro em duas linhas.
  2. Nenhum trecho manda duas revisões do Claude no mesmo PR feito pelo Codex.
  3. O `CLAUDE.md` e a memória não contradizem a skill.

### Task 2: roteamento sem proporção
- **Função:** backend
- **Gravidade:** alta (regra de roteamento, `delegate.mjs`).
- **Depende de:** nada; pode correr junto da Task 1, porque os arquivos são outros.
- **Objetivo:**
  - sai a reserva por proporção (`reserve('share', ...)` e a leitura das decisões dos 7 dias para esse fim);
  - em `roles.json`, `_routing.share` vira `_routing.parallel: { "codex": 5, "claude": 2 }`;
  - o teto por função (`maxWeekly`) e o `Requer:` continuam reservando para o Claude.
- **Arquivos permitidos:** `skills/delegate/delegate.mjs`, `skills/delegate/roles.json`, `skills/delegate/test/delegate.test.mjs`
- **Verificação:** a suíte.
- **Critérios de aceite:**
  1. O teste de aceitação vem antes (quem faz não testa). Com o Claude abaixo de 40% das decisões, uma função de execução abaixo do teto vai para o Codex.
  2. Acima do teto, a reserva por teto continua, com o motivo `ceiling`.
  3. Com o `Requer:` de internet, vai para o Claude.
  4. Os testes antigos de proporção saem ou viram teste de "não reserva por proporção", e nenhum teste de teto ou de `Requer:` afrouxa.

### Task 3: a reserva cria a worktree e grava o executor
- **Função:** backend
- **Gravidade:** alta (`delegate.mjs`).
- **Depende de:** Task 2 (mesmo arquivo).
- **Objetivo:**
  - Quando a ponte devolve `reserved` por teto ou por `Requer:`, ela mesma:
    - cria a worktree e a branch `agent/<id>` a partir da `Base:` do cartão;
    - grava no `meta.json` `executor: "claude"`, `branch` e `worktree`.
  - Fecha o item 8 da UMB-247, para a medição atribuir a entrega ao Claude.
  - A Verificação da ponte roda sem as variáveis `DELEGATE_*` do ambiente de quem despachou.
- **Arquivos permitidos:** `skills/delegate/delegate.mjs`, `skills/delegate/test/delegate.test.mjs`
- **Verificação:** a suíte.
- **Critérios de aceite:** teste de aceitação antes:
  1. uma reserva cria a worktree na `Base:` do cartão e grava `executor`, `branch` e `worktree`;
  2. a Verificação de uma execução despachada com `DELEGATE_IGNORE_RESERVE=1` não vê a variável;
  3. `readRoutingDecisions` e `metrics` contam a reserva como entrega do Claude.

### Task 4: o grafo no `claude-setup` e no `claude-context`
- **Função:** devops
- **Gravidade:** média (lista do contexto local; o grafo fica fora do Git).
- **Objetivo:**
  - rodar `graphify extract . --code-only` e `graphify cluster-only . --no-label` nos dois checkouts, com `graphify-out/` em `.git/info/exclude`;
  - acrescentar os dois à lista "Grafos do graphify" do `CONTEXT.md` (repositório `claude-context`);
  - registrar no setup que a worktree usa o grafo do checkout principal.
- **Arquivos permitidos:** `CONTEXT.md` (no repositório `claude-context`)
- **Verificação:** `graphify query "onde a fila decide o merge" --graph <checkout>/graphify-out/graph.json` devolve `queue.mjs`.
- **Critérios de aceite:** os dois grafos existem localmente, a lista está atualizada e nada do `graphify-out/` entra no Git.

### Task 5: skills de revisão do skills.sh
- **Função:** pesquisa e decisão
- **Gravidade:** média (adota ferramenta de terceiros).
- **Objetivo:**
  - anexar a este plano o relatório da pesquisa (até 8 candidatas, com fonte, custo, licença, manutenção e risco de cadeia de suprimento);
  - propor 1 ou 2 para teste;
  - cada adoção vira um cartão próprio, com instalação, um teste de uso numa revisão real e o ganho medido (tokens ou arquivos abertos, antes e depois).
- **Critérios de aceite:**
  - nada pago sem o ok do Alify;
  - nenhuma skill instalada sem o cartão de adoção revisado.

## O que segue da V3
- As Tasks 18, 19 e 20 e a Onda 3 do plano da V3 seguem lá, executadas pelo fluxo da V4.
- A UMB-248 entra na Task 19.
- A UMB-244, a UMB-245, a UMB-246 e a UMB-249 bloqueiam o `valer`.

## Status
- **Feito:** spec e plano da V4 (este PR); V3 até a Task 17a (PRs #74 a #87).
- **Em andamento:** nada além deste PR.
- **Próximo passo:** com este PR mergeado, Task 1, e a Task 2 em paralelo; depois a Task 3 e as Tasks 4 e 5.
