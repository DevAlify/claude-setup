---
name: delegate
description: Use when routing a task from an approved spec or plan (or a mechanical task) between Codex and Claude, following roles.json requirements, weekly limits and implementation share. Covers writing the task card, running the bridge in the background, reading the schema-checked summary, cross-review with a two-round cap, PR, final review by the provider that did not implement, and Linear updates.
---

# Delegar ao Codex

O Claude orquestra; Claude e Codex dividem a implementação pela ponte. Quem faz o quê está fixado em `roles.json`, que é a fonte única. Nunca escolha modelo ou esforço na hora.

| Função | Executor | Modelo / esforço | Agente |
|---|---|---|---|
| sessão de decisão (spec, plano) | Claude, chat | Opus medium | (brainstorming, writing-plans) |
| sessão de execução (esta skill) | Claude, chat | Sonnet | (start, executing-plans) |
| mockup | Codex | gpt-6.2-astra / high | mockup-designer; skills de design |
| frontend | Claude ou Codex, conforme roteamento | Claude: Sonnet; Codex: gpt-6.2-sol / medium | frontend-implementer |
| backend | Claude ou Codex, conforme roteamento | Claude: Sonnet; Codex: gpt-6.2-sol / medium | backend-engineer |
| mechanical | Claude ou Codex, conforme roteamento | Claude: Haiku; Codex: gpt-6-luna / low | mechanical; ponytail |
| review (cruzada) | outro fornecedor | Codex: Sol low, ou Sol medium com `Risco: alto`; Claude: Sonnet | cross-reviewer |
| final-review | Claude | Opus, uma chamada | tech-lead (ou o revisor automático do contexto local, nos PRs que ele cobre) |
| security-review por leva | Claude | Sonnet | security-reviewer |

Se esta tabela e o `roles.json` divergirem, vale o `roles.json`. O `roles.json` descreve o time inteiro (modelo, esforço e agente de cada papel), em três tipos de função:
- **Executor codex** (frontend, backend, migration, devops, test, docs, ai, integration, mobile, performance, mechanical, mockup): a ponte roda o Codex, com plano B no Claude (`fallback`) e teto semanal (`maxWeekly`). As que têm fallback Claude entram na contagem da proporção dos últimos 7 dias; mockup e review ficam fora.
- **Executor claude com equivalente Codex** (campo `codex` com modelo e esforço: requirements, architect, plan, debug, security-review, seo-i18n-review, final-review): rodam no Claude. Para rodar no Codex, ponha `Executor: codex` no cartão: a ponte usa o modelo e o esforço do campo `codex` e o corpo do agente da função, com worktree, commit e verificação como em qualquer execução Codex. Essas execuções não entram na contagem da proporção.
- **Executor claude só Claude** (campo `claudeOnly` com o motivo: internet, navegador, rede ou banco): pesquisa, verificação, pentest e afins. `Executor: codex` nelas é recusado, sem criar worktree. Qualquer valor de `Executor:` diferente de `codex` também é recusado; sem o campo, função de executor Claude segue recusada pela ponte ("runs on claude, not codex").

## Regras fixas
- Subagente Claude sempre com o agente da casa do cartão (`agent` no `roles.json`), nunca `general-purpose` no lugar dele.
- O orquestrador não lê código, diff, log nem `meta.json` inteiro. Resultado de execução vem de `node ~/.claude/skills/delegate/delegate.mjs summary <id>` (até 12 linhas).
- O Astra só roda em `mockup` (no Plus: de 5 a 45 mensagens por 5 horas).
- Revisão cruzada sempre do outro fornecedor, com **duas rodadas no máximo**: a 1ª completa, a 2ª incremental. Não há 3ª: vai para a revisão final decidir, menos achado bloqueante demonstrado, que vira `BLOCKED` (regra do `CLAUDE.md`).
- Higgsfield (vídeo ou imagem para mockup animado) roda pelo MCP do Claude: consulte o saldo (`balance`) e informe o custo antes de cada geração. Por padrão, o mockup é HTML com animação de scroll, sem Higgsfield.
- Nada de segredo no cartão. Processos só morrem pelo `pid` do `meta.json`.
- **Divisão da implementação:** `_routing.share` em `roles.json` começa em 40% Claude e 60% Codex. Para funções com fallback Claude, a ponte decide nesta ordem: `Requer:` preenchido envia ao Claude; teto semanal do Codex atingido usa o fallback; teto de tokens do Claude atingido mantém no Codex; por fim, a proporção envia ao Claude se sua fração estiver abaixo da configurada. Sem decisões nos últimos 7 dias, a primeira vai ao Codex.
  - `Requer:` é opcional: `mcp`, `internet`, `navegador`, separados por vírgula. Qualquer valor preenchido tem precedência sobre proporção e tetos.
  - `_routing.claudeWeeklyTokenCap` fica `null` (desligado) até a linha de base definir o número. Quando numérico, compara o total de tokens de saída do Claude nos últimos 7 dias, somado em todos os modelos e tipos; total maior ou igual ao teto mantém a tarefa no Codex, salvo as duas regras anteriores.
  - A proporção conta decisões de toda função de executor Codex com plano B no Claude (`frontend`, `backend`, `mechanical`, `migration`, `devops`, `test`, `ai`, `integration`, `mobile`, `performance`, `docs`) nos últimos 7 dias: execuções do Codex e reservas para o Claude, inclusive por requisito ou teto. `reserved` não cria worktree nem chama o Codex; o orquestrador abre o subagente Claude indicado em `routedTo`.
- **Reserva de revisão (decisão do Alify, 05/10/2026, A + C; plano B sem Opus desde 21/10/2026).**
  - **Antes de cada onda:** `node ~/.claude/skills/delegate/delegate.mjs usage --claude` (a skill `start` já faz isso).
  - **Teto semanal por função:** mockup 40%, frontend/backend 70%, mechanical 85%. Revisão sempre liberada.
  - **Plano B ordenado, nunca em Opus:** mockup vai para Sol medium até 70% e depois para `wait` (fica na fila até o reinício semanal; `waiting` na saída); frontend/backend vão para Claude Sonnet com o mesmo agente (`reserved`); mechanical vai para Claude Haiku. `DELEGATE_IGNORE_RESERVE=1` força o papel original, ignorando proporção e tetos, mas preservando `Requer:`, só com motivo explícito e aviso ao Alify.
  - **Limite zerado no meio da onda:** o Claude segue desenvolvendo e a revisão cruzada vira pendência no Linear ("revisão Codex pendente"). Nada entra em `main` sem a revisão cruzada aprovada.

## Fluxo

Antes do cartão: bug passa primeiro pelo `debugger`, que devolve a causa raiz provada e a correção mínima sugerida; o cartão de correção leva a causa raiz e a correção sugerida no `Objetivo` e inclui o teste que falha que o `debugger` devolveu no Retorno (caminho e conteúdo, ou os passos exatos). A worktree do cartão nasce da base e não herda nada da branch de depuração, que você descarta (`git worktree remove`) depois de copiar o diagnóstico e o teste para o cartão. Demanda nova sem critérios de aceite verificáveis volta para o `requirements-analyst`.

1. **Cartão.** Copie `~/.claude/skills/delegate/card-template.md` para o scratchpad e preencha todos os campos. `Repositório` é o caminho absoluto; `Risco: alto` para dinheiro, segurança, auth e migração. A `Verificação` roda fora da sandbox, depois do commit, na worktree, e precisa funcionar em cmd e em bash. O timeout é de 10 minutos; `DELEGATE_SKIP_VERIFY=1` pula essa etapa. Sem novo commit, a ponte não roda a Verificação. Antes do Codex, a ponte instala as dependências npm com `npm ci` na worktree, fora da sandbox e com rede, se houver `package-lock.json` e não houver `node_modules`. A saída fica em `<run>/install.txt`; `DELEGATE_SKIP_INSTALL=1` pula a instalação. Um cartão descreve uma mudança lógica e gera um commit; tarefas pequenas viram vários cartões no mesmo PR.
2. **Linear.** Mova a issue para "In Progress".
3. **Despachar em background:** `node ~/.claude/skills/delegate/delegate.mjs run <card.md>` com `run_in_background`. No máximo duas implementações simultâneas de cada lado (Codex e Claude). Você é avisado quando termina; não faça polling.
4. **Ler o resumo:** `delegate.mjs summary <id>`. Só abra `<run>/final.json`, `stderr.txt` ou `events.jsonl` se o resumo não bastar para decidir.
5. **Agir pelo status:**
   - `DONE`: revisão cruzada (passo 6).
   - `DONE_WITH_CONCERNS`: revisão cruzada focada na dúvida. `outOfScope` lista arquivos fora de `Arquivos permitidos`, guardados no stash `delegate:<id> out-of-scope` da worktree quando `stashed: true`.
   - `NEEDS_SPLIT`: não houve commit nem stash. Divida o cartão conforme a proposta em `summary` e remova a worktree com `git worktree remove <worktree>` (preserve eventuais alterações antes de remover).
   - `NEEDS_CONTEXT`: escreva a resposta num arquivo e rode `delegate.mjs resume <id> <msg.md>` em background. Uma linha `Verificação:` na mensagem substitui a Verificação do cartão.
   - `BLOCKED` dentro da spec: decida e mande a decisão via `resume`. `BLOCKED` que muda a spec (arquitetura, auth, dinheiro, migração destrutiva): leve ao Alify com opções e a sua recomendação, numa sessão de decisão se a mudança for grande.
   - `rate_limited`: plano B direto (Claude Sonnet com o mesmo agente), sem redespachar. A revisão do Codex fica pendente no Linear.
   - `reserved` / `waiting`: a mensagem diz o motivo e o destino. `reserved` por proporção, por `Requer:` ou por teto executa no subagente Claude indicado em `routedTo`, com o mesmo tratamento; `waiting` deixa a issue em "Todo" com o comentário "aguardando reinício semanal do Codex em <data>".
   - `failed` com `failReason: capacity`: redespache uma vez. Outro `failed`: leia `summary`, depois `stderr.txt`; se houver `installError`, `install.txt`. Corrija o cartão e despache de novo uma única vez. Falhou de novo: BLOCKED. `failed` com `failReason: model_unavailable` não se redespacha: vira BLOCKED com a dica do `summary` (confira a conta logada no Codex com `codex login` ou atualize o Codex CLI com `npm i -g @openai/codex`; Sol e Astra exigem assinatura).
   - `failed` com `commitError`: o trabalho já está na worktree. Corrija a causa ali e commite à mão com o `commit_message` do `final.json`. Não redespache.
   - `failed` com `verifyError`: a Verificação falhou; o commit está preservado na worktree. Leia as últimas 20 linhas em `verifyError` e corrija via `resume`. Uma linha `Verificação:` na mensagem substitui o comando do cartão.
6. **Revisão cruzada (teto de 2 rodadas).** Para código do Codex, abra um subagente Claude Sonnet com `subagent_type: cross-reviewer`, apontando para o cartão, a worktree, o diff `git -C <worktree> diff <base-resolvida>` e o histórico `git -C <worktree> log <base-resolvida>..HEAD`. O retorno segue `review.schema.json`. `APPROVE` libera o passo 7; `CHANGES_REQUIRED` exige correção via `resume` e **uma** segunda revisão, incremental: passe ao revisor os achados da 1ª e o SHA revisado, e peça que confira só esses achados e o diff da correção. Se a 2ª rodada ainda pedir mudança, não abra 3ª. Critical ou Important ainda demonstrado (teste que falha ou passos exatos): registre `BLOCKED` no `## Status` e no Linear, com a evidência e o responsável pela correção; o PR não abre, e o cartão de correção parte da branch da tarefa e reabre o ciclo (cruzada nova, `integrate`, revisão final). Se o PR já estiver aberto, ponha a label `no-automerge` **antes** de comentar os achados, corrija na branch do PR e só tire a label depois que a nova revisão cruzada, o `integrate` e a revisão final aprovarem o SHA corrigido, com o `final-review` desse SHA registrado. O resto: registre os achados abertos no PR e deixe a revisão final decidir.
6a. **Gates com gatilho, na worktree, antes do PR.** Cada um só roda quando a condição existe, em paralelo quando houver mais de um, e trabalha na worktree: o dispatch traz o caminho dela, o SHA e a base resolvida (`git -C <worktree> diff <base>`); o PR ainda não existe. Tarefa com tela ou fluxo de usuário passa pelo `acceptance-tester` (cada critério de aceite conferido na aplicação rodando); mudança visível passa pelo `ux-reviewer`; diff que altera `package.json` ou o lockfile passa pelo `dependency-auditor`; tarefa com `Risco: alto` passa pelo `security-reviewer` (Sonnet), que por isso vem antes da revisão final. `CHANGES_REQUIRED` ou critério com `FAIL` volta ao implementador via `resume`, dentro do mesmo teto de duas rodadas; o que ficar aberto vai no corpo do PR. `BLOCK` do `security-reviewer` segura o PR: ele não abre, os achados voltam ao implementador via `resume` (no mesmo teto) e o PR só segue com nova revisão de segurança em `APPROVE` ou `APPROVE_WITH_NOTES`; Critical ou Important que sobrar vira issue no Linear e vai ao Alify.
6b. **Documentação, antes do PR.** Quando a mudança pedir (nome público novo ou removido, variável de ambiente, comando, decisão de arquitetura, ou o repositório tem `CHANGELOG.md`), abra o `docs-writer` (Haiku) na worktree, na branch da tarefa: ele faz um commit `docs:` próprio. Tem de ficar pronto antes da revisão final (passo 9), porque commit depois da aprovação invalida o `final-review`.
7. **PR.** Use a conta do dono do repositório sem trocar a conta ativa do `gh`: prefixe os comandos com `GH_TOKEN=$(gh auth token --user <conta>)`, com a conta do dono tirada de `accounts` em `~/.claude/context/config.json`. Dê push na branch `agent/<id>` e abra o PR com `gh pr create`, terminando o corpo com a linha de atribuição da sessão. Achados abertos da revisão cruzada vão no corpo.
8. **Linear.** Mova a issue para "In Review" e comente com o link do PR e a linha `summary:` do resumo.
9. **Revisão final (`tech-lead` ou revisor automático).** Ela aprova; o merge é o passo 11 (o último PR da leva espera antes pela segurança, passo 10).
   - Padrão: agente `tech-lead` (Opus), uma chamada, recebendo os achados da cruzada (e o comentário do revisor automático, se houver). Aprovada, registre a aprovação no PR com a linha que o `tech-lead` devolve: `gh pr comment <n> --body "final-review: APPROVE tech-lead <sha>"`, com o SHA do último commit do PR. Sem esse comentário, o hook de merge nega o passo 11. Commit novo depois da aprovação pede revisão e comentário novos.
   - Revisor automático: se o contexto local (`~/.claude/context/CONTEXT.md`) descrever um bot que revisa e mergeia PR `feat/*` (código do Claude) numa org, ele faz a revisão final desses PRs e, sem a label `no-automerge`, o merge; não chame o `tech-lead`. Se ele recusar (ex.: por tamanho), use `delegate.mjs review` como revisão final e registre no PR qual revisão aprovou antes do passo 11.
   - Sem revisão aprovada, não sai merge.
10. **Segurança por leva.** A de `Risco: alto` já rodou no passo 6a. **Antes do último merge:** o último PR da leva (épico ou plano) é aberto com a label `no-automerge`, que segura o merge automático do revisor automático, quando houver. Com o resto da leva já integrado, abra `subagent_type: security-reviewer` (Sonnet) na branch desse PR. `APPROVE` ou `APPROVE_WITH_NOTES`: as notas viram issues no Linear e o PR segue para o passo 11. `BLOCK`: o último PR fica parado, a label continua e os achados viram issues no Linear; Critical em código já integrado vira hotfix prioritário.
11. **Merge.** Sempre com merge commit (`gh pr merge <n> --merge`), nunca squash. PR comum: o Claude faz o merge assim que a revisão final aprova (onde houver revisor automático, ele mergeia sozinho). Último PR da leva: depois da segurança, tire a label `no-automerge` (o revisor automático mergeia após aprovar) ou faça o merge à mão se ele já aprovou.
12. **Limpeza** depois do merge: `git worktree remove <worktree>`. Atualize `## Status` do plano e o Linear antes de encerrar a sessão.

13. **Pós-deploy.** Em repositório com deploy no merge, abra o `release-verifier` (Haiku) depois do merge: ele confere o health check, roda o smoke de um fluxo crítico e comenta o resultado na issue do Linear.

## Código feito pelo Claude
Para revisar com o Codex o que um subagente Claude fez: `node ~/.claude/skills/delegate/delegate.mjs review <worktree> [base] [--risk alto]` em background. Use `--risk alto` quando o cartão ou o plano marcar `Risco: alto`; outro valor que não `normal` ou `alto` é recusado. A 2ª rodada herda o risco da 1ª e só é aceita depois de uma 1ª com `CHANGES_REQUIRED`. A 2ª rodada é `review <worktree> [base] --previous <id-da-1ª>`: o Codex recebe os achados anteriores e só confere a correção. A 3ª é recusada pela ponte (`max review rounds`). O parecer sai em `<run>/review.json`, com `APPROVE` ou `CHANGES_REQUIRED` em `meta.status`; leia pelo `summary <id>`. Ambos os vereditos retornam código de saída 0; confira o veredito antes de prosseguir.

## Revisão geral do planejamento
No fim da sessão de decisão, use `delegate.mjs review <worktree> [base] --plan` para revisar em uma rodada o pacote de planejamento reunido em um único PR e registre a aprovação como revisão final desse PR com `final-review: APPROVE codex <sha>`.

`CHANGES_REQUIRED`: corrija e rode `--previous <id>` (2ª e última rodada, incremental). Plano que muda de forma relevante depois do `APPROVE`: nova revisão `--plan` completa, sem `--previous`. Se a 2ª rodada terminar com pendência, o `tech-lead` decide numa chamada. Nos repositórios do revisor automático descrito no contexto local, a revisão dele é a revisão geral.

## Mudou um agente, uma skill de design ou o CLAUDE.md?
Rode `node ~/.claude/skills/delegate/sync-codex.mjs` para o Codex receber a mudança. Ele gera também o `~/.codex/AGENTS.md`, com a instrução de ler a preferência de trabalho ao vivo em `~/.claude/memory/` (e uma cópia do índice como reserva) e de guardar fato de empresa, infra, contas ou projeto em `~/.claude/context/memory/`.

## Medição
`delegate.mjs usage` mostra os limites do Codex, a proporção configurada e a contagem de decisões de implementação dos últimos 7 dias por fornecedor (`codex`, `claude`). Com `--claude`, mostra também os tokens do Claude por modelo e por tipo (`main:` é a sessão de orquestração; `sub:` são subagentes) e, em `byAgent`, os tokens dos subagentes por tipo de agente (`backend-engineer`, `cross-reviewer`; sem meta, `unknown`). Toda segunda-feira, a primeira sessão de execução posta um resumo de 5 linhas na issue "Uso semanal" do Linear. Linha de base (08 a 22/10/2026, 14 dias, cada mensagem contada uma vez): `main:opus` 75% do consumo do Claude (2,14 bi de cache lido), subagentes 25% (0,67 bi); Codex 41% em revisão.

`byAgent` inclui a contagem de subagentes e a mediana de cache lido por papel, e `topAgents` lista até cinco subagentes com mais cache lido na janela, com papel, descrição do despacho quando disponível, chamadas e cache lido.

## Comandos
`delegate.mjs integrate <worktree> [base] [--cmd "<comando>"]` junta o HEAD da branch com a base em uma worktree temporária, atualiza `origin/main` quando usada como base, roda a verificação indicada ou `npm test` e informa `PASS` ou `FAIL` com os dois SHAs.

## Logs
Cada execução fica em `%LOCALAPPDATA%/agent-runs/<id>/` no Windows e `~/.local/state/agent-runs/<id>/` no Linux (ou `AGENT_RUNS_DIR`): `card.md`, `prompt.md`, `install.txt` (quando há instalação), `events.jsonl`, `stderr.txt`, `final.json` ou `review.json`, `meta.json` (inclui `usage` com os tokens, `failReason`, `headSha` e `round` nas revisões).
