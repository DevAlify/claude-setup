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
| review | outro fornecedor | Codex: gpt-6.1-sol / medium; Claude: Sonnet | cross-reviewer |
| final-review | Claude | Opus | tech-lead |

Se esta tabela e o `roles.json` divergirem, vale o `roles.json`.

## Regras fixas
- O Astra só roda em `mockup` (no Plus: de 5 a 45 mensagens por 5 horas).
- O revisor é sempre de outro fornecedor: código do Codex é revisado por um subagente Claude Sonnet; código do Claude, pelo `delegate.mjs review`.
- Higgsfield (vídeo ou imagem para mockup animado) roda pelo MCP do Claude: consulte o saldo (`balance`) e informe o custo antes de cada geração. Por padrão, o mockup é HTML com animação de scroll, sem Higgsfield.
- Nada de segredo no cartão. Processos só morrem pelo `pid` do `meta.json`.
- **Reserva de revisão (decisão do Alify, 05/10/2026, A + C).**
  - **Antes de cada onda de tarefas:** rode `node ~/.claude/skills/delegate/delegate.mjs usage`. Ele lê o uso dos limites de 5h e semanal no log de sessão do Codex.
  - **Teto por função:** mockup 40%, frontend/backend 70%, mechanical 85%. `run` e `resume` seguem o plano B ordenado do `roles.json`: mockup usa Sol high até 70%, depois Claude Opus; frontend/backend usam Claude Sonnet com o mesmo agente; mechanical usa Claude Haiku. Revisão sempre liberada. Destino Codex herda o teto das funções com o mesmo modelo (Sol 70%); a rota fica em `meta.json`. Destino Claude devolve `reserved` com modelo e agente. `usage` mostra as rotas atuais; leitura vencida conta 0%. `DELEGATE_IGNORE_RESERVE=1` força o papel original, só com motivo explícito.
  - **Se o limite zerar mesmo assim:** o Claude segue desenvolvendo, e a revisão cruzada vira pendência marcada no Linear ("revisão Codex pendente"), disparada quando o limite voltar. Nada entra em `main` sem a revisão cruzada aprovada.

## Fluxo
1. **Cartão.** Copie `~/.claude/skills/delegate/card-template.md` para o scratchpad e preencha todos os campos. `Repositório` é o caminho absoluto; `Verificação` é um comando que roda sem rede (a sandbox `workspace-write` bloqueia a rede). Antes do Codex, a ponte instala as dependências npm com `npm ci` na worktree, fora da sandbox e com rede, se houver `package-lock.json` e não houver `node_modules`. A saída fica em `<run>/install.txt`; `DELEGATE_SKIP_INSTALL=1` pula a instalação.
2. **Linear.** Mova a issue para "In Progress".
3. **Despachar em background:** `node ~/.claude/skills/delegate/delegate.mjs run <card.md>` com `run_in_background`. A linha `started <id> pid=<pid> run=<dir>` vai para o stderr. Você é avisado quando termina; não faça polling.
4. **Ler o resultado:** `<run>/meta.json` (status, uso de tokens, worktree, branch, `commit`, `commitError`, `changedFiles`) e `<run>/final.json` (o retorno validado pelo schema).
5. **Agir pelo status:**
   - `DONE`: revisão cruzada (passo 6).
   - `DONE_WITH_CONCERNS`: revisão cruzada focada na dúvida. Confira `meta.outOfScope`: a ponte commita arquivos fora de `Arquivos permitidos`, registra seus caminhos e rebaixa `DONE` para este status.
   - `NEEDS_CONTEXT`: escreva a resposta num arquivo e rode `delegate.mjs resume <id> <msg.md>` em background. Uma linha `Verificação:` na mensagem substitui a Verificação do cartão e fica em `meta.verification`.
   - `BLOCKED` dentro da spec: decida e mande a decisão via `resume`. `BLOCKED` que muda a spec (arquitetura, auth, dinheiro, migração destrutiva): leve ao Alify com opções e a sua recomendação.
   - `failed`: leia `<run>/stderr.txt` e `events.jsonl`; se houver `meta.installError`, confira `<run>/install.txt`. Corrija o cartão e despache de novo uma única vez. Falhou de novo: trate como BLOCKED.
   - `failed` com `commitError` no meta.json: o trabalho do Codex já está na worktree. Corrija a causa ali (ex.: hook de pre-commit sem node_modules) e commite à mão com o `commit_message` do `final.json`. Não redespache.
   - `rate_limited`: rode a mesma tarefa num subagente Claude da mesma função (Sonnet com o mesmo agente) e deixe a revisão do Codex pendente, conforme a reserva de revisão acima.
   - `reserved`: execute o plano B com o modelo e agente Claude indicados na mensagem. Revisão sempre liberada.
6. **Revisão cruzada.** Para código do Codex, abra um subagente Claude Sonnet com `subagent_type: cross-reviewer`, apontando para o cartão, a worktree, o diff `git -C <worktree> diff <base-resolvida>` e o histórico `git -C <worktree> log <base-resolvida>..HEAD`. O retorno segue `review.schema.json`: `verdict`, `summary` e `findings`. `APPROVE` libera o passo 7; `CHANGES_REQUIRED` exige correção via `resume`, no máximo 2 rodadas (a ponte bloqueia a terceira). Depois disso, BLOCKED.
7. **PR.** Confira `gh auth status` (conta DevAlify), dê push na branch `agent/<id>` e abra o PR com `gh pr create`, terminando o corpo com a linha de atribuição da sessão.
8. **Linear.** Mova a issue para "In Review" e comente com o link do PR e o resumo do `final.json`.
9. **Revisão final** com o agente `tech-lead`. Aprovada, o próprio Claude faz o merge (`gh pr merge`). Sem revisão aprovada, não sai merge.
10. **Limpeza** depois do merge: `git worktree remove <worktree>`.

## Código feito pelo Claude
Para revisar com o Codex o que um subagente Claude fez: `node ~/.claude/skills/delegate/delegate.mjs review <worktree> [base]` em background. A revisão usa o agente `cross-reviewer` em sandbox `read-only`. O parecer sai em `<run>/review.json`, validado por `review.schema.json`, com o veredito `APPROVE` ou `CHANGES_REQUIRED` em `meta.status`. Ambos retornam código de saída 0; confira o veredito antes de prosseguir. Falhas continuam com `failed` ou `rate_limited`.

## Mudou um agente, uma skill de design ou o CLAUDE.md?
Rode `node ~/.claude/skills/delegate/sync-codex.mjs` para o Codex receber a mudança. Ele gera também o `~/.codex/AGENTS.md`, com instrução para ler a memória da empresa ao vivo em `~/.claude/memory/` e uma cópia do índice como reserva.

## Logs
Cada execução fica em `%LOCALAPPDATA%/agent-runs/<id>/` no Windows e `~/.local/state/agent-runs/<id>/` no Linux (ou `AGENT_RUNS_DIR`): `card.md`, `prompt.md`, `install.txt` (quando há instalação), `events.jsonl`, `stderr.txt`, `final.json` ou `review.json`, `meta.json` (inclui `usage` com os tokens).
