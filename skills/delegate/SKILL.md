---
name: delegate
description: Use when a task from an approved spec or plan (or a mechanical task) should run on the Codex CLI instead of a Claude subagent, following the role table in roles.json (mockup, frontend, backend, mechanical, review). Covers writing the task card, running the bridge in the background, reading the schema-checked result, cross-review, PR and Linear updates.
---

# Delegar ao Codex

O Claude orquestra; o Codex executa. Quem faz o quê está fixado em `roles.json`, que é a fonte única. Nunca escolha modelo ou esforço na hora.

| Função | Executor | Modelo / esforço | Agente |
|---|---|---|---|
| spec | Claude | Opus | (brainstorming, writing-plans) |
| mockup | Codex | gpt-6-astra / high | nenhum; skills de design |
| frontend | Codex | gpt-6.1-sol / medium | frontend-implementer |
| backend | Codex | gpt-6.1-sol / medium | backend-engineer |
| mechanical | Codex | gpt-6-luna / low | nenhum; ponytail |
| review | outro fornecedor | Codex: gpt-6.1-sol / medium; Claude: Sonnet | requesting-code-review |
| final-review | Claude | Opus | tech-lead |

Se esta tabela e o `roles.json` divergirem, vale o `roles.json`.

## Regras fixas
- O Astra só roda em `mockup` (no Plus: de 5 a 45 mensagens por 5 horas).
- O revisor é sempre de outro fornecedor: código do Codex é revisado por um subagente Claude Sonnet; código do Claude, pelo `delegate.mjs review`.
- Higgsfield (vídeo ou imagem para mockup animado) roda pelo MCP do Claude: consulte o saldo (`balance`) e informe o custo antes de cada geração. Por padrão, o mockup é HTML com animação de scroll, sem Higgsfield.
- Nada de segredo no cartão. Processos só morrem pelo `pid` do `meta.json`.

## Fluxo
1. **Cartão.** Copie `~/.claude/skills/delegate/card-template.md` para o scratchpad e preencha todos os campos. `Repositório` é o caminho absoluto; `Verificação` é um comando que roda sem rede (a sandbox `workspace-write` bloqueia a rede).
2. **Linear.** Mova a issue para "In Progress".
3. **Despachar em background:** `node ~/.claude/skills/delegate/delegate.mjs run <card.md>` com `run_in_background`. A linha `started <id> pid=<pid> run=<dir>` vai para o stderr. Você é avisado quando termina; não faça polling.
4. **Ler o resultado:** `<run>/meta.json` (status, uso de tokens, worktree, branch, `commit`, `commitError`, `changedFiles`) e `<run>/final.json` (o retorno validado pelo schema).
5. **Agir pelo status:**
   - `DONE`: revisão cruzada (passo 6).
   - `DONE_WITH_CONCERNS`: revisão cruzada focada na dúvida.
   - `NEEDS_CONTEXT`: escreva a resposta num arquivo e rode `delegate.mjs resume <id> <msg.md>` em background.
   - `BLOCKED` dentro da spec: decida e mande a decisão via `resume`. `BLOCKED` que muda a spec (arquitetura, auth, dinheiro, migração destrutiva): leve ao Alify com opções e a sua recomendação.
   - `failed`: leia `<run>/stderr.txt` e `events.jsonl`, corrija o cartão e despache de novo uma única vez. Falhou de novo: trate como BLOCKED.
   - `failed` com `commitError` no meta.json: o trabalho do Codex já está na worktree. Corrija a causa ali (ex.: hook de pre-commit sem node_modules) e commite à mão com o `commit_message` do `final.json`. Não redespache.
   - `rate_limited`: espere a janela ou rode a mesma tarefa num subagente Claude da mesma função (Sonnet + o mesmo agente).
6. **Revisão cruzada.** Para código do Codex, abra um subagente Claude Sonnet com o prompt de revisor do superpowers (`subagent-driven-development/task-reviewer-prompt.md`), apontando para a worktree e o diff `git -C <worktree> diff origin/<base>...HEAD`. Achado crítico: mande a correção via `resume`, no máximo 2 rodadas (a ponte bloqueia a terceira). Depois disso, BLOCKED.
7. **PR.** Confira `gh auth status` (conta DevAlify), dê push na branch `agent/<id>` e abra o PR com `gh pr create`, terminando o corpo com a linha de atribuição da sessão.
8. **Linear.** Mova a issue para "In Review" e comente com o link do PR e o resumo do `final.json`.
9. **Revisão final** com o agente `tech-lead`. Aprovada, o próprio Claude faz o merge (`gh pr merge`). Sem revisão aprovada, não sai merge.
10. **Limpeza** depois do merge: `git worktree remove <worktree>`.

## Código feito pelo Claude
Para revisar com o Codex o que um subagente Claude fez: `node ~/.claude/skills/delegate/delegate.mjs review <worktree> [base]` em background. O parecer sai em `<run>/review.md`.

## Mudou um agente ou uma skill de design?
Rode `node ~/.claude/skills/delegate/sync-codex.mjs` para o Codex receber a mudança.

## Logs
Cada execução fica em `%LOCALAPPDATA%/agent-runs/<id>/` no Windows e `~/.local/state/agent-runs/<id>/` no Linux (ou `AGENT_RUNS_DIR`): `card.md`, `prompt.md`, `events.jsonl`, `stderr.txt`, `final.json` ou `review.md`, `meta.json` (inclui `usage` com os tokens).
