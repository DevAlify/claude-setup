---
name: start
description: Use no início de toda sessão de execução (chat novo em Sonnet) e antes de qualquer onda de tarefas. Monta o contexto mínimo: Status do plano, issues do Linear em andamento e uso da semana do Codex e do Claude. Trigger: /start, "começa", "continua o plano".
---

# Começar uma sessão

O contexto mora em arquivos, não no chat anterior. Esta skill traz só o necessário, em poucas linhas.

1. **Plano.** Se o pedido citar um plano, leia **apenas** a seção `## Status` dele (`grep -n "^## Status" -A 20 <plano>`). Sem plano citado: liste `docs/superpowers/plans/` e `docs/plans/` do repositório atual por data e pergunte qual.
2. **Linear.** Liste as issues em "In Progress" e "In Review" do time do repositório (workspace definido no contexto local, `~/.claude/context/CONTEXT.md`). Uma linha por issue. Depois, em todos os times do workspace, as issues com prioridade Urgente que não estão em Done nem Canceled e não mudam há mais de 48 horas (`updatedAt`). Se houver alguma, abra a resposta com elas: "Urgente parado: <issue>, <título>, sem movimento desde <data>". Urgente parado vem antes do plano da sessão.
3. **Uso.** Rode `node ~/.claude/skills/delegate/delegate.mjs usage --claude`. Resuma o Codex (5h, semanal, rotas que mudaram) e o Claude (`main:` por modelo, `sub:` total e os três papéis que mais gastaram em `byAgent`; `general-purpose` entre eles indica papel especializado que não foi chamado). Use os limites de `_routing.parallel` no `roles.json`. Se o uso semanal do Codex passar de 60%, reduza o paralelo do Codex para 3 execuções. Se alguma rota estiver em `wait` ou `reserved`, diga qual. Se for segunda-feira e a issue "Uso semanal" não tiver o resumo da semana, poste os quatro números da seção "Medição" da skill `delegate` antes de seguir.
4. **Status contra o git.** Se o `## Status` marcar como pendente algo cujo PR já foi mergeado (`gh pr list --state merged --limit 10`), avise e corrija o Status antes de seguir.
4a. **Resumo do dia (V3).** Em até 6 linhas:
   - o que foi entregue desde o último resumo;
   - o item mais antigo em andamento, por que ele espera e quem age;
   - a fase do ciclo de cada tarefa em andamento. As fases são Início (direção), Meio (execução e revisão), Fim (merge e verificação) e Mudança (nível que subiu, emenda ou `BLOCKED`).

   No Linear, a fase vai no label `fase:<início|meio|fim|mudança>`, que o orquestrador mantém. Fora do resumo, aviso imediato ao Alify só para incidente ou decisão dele.
4b. **Fila de PRs.** Nos repositórios com PR pronto, rode `node ~/.claude/skills/delegate/delegate.mjs queue <repo>` em simulação e resuma as decisões em uma linha por PR. Uma linha `queue: <repo>#<n> merged <oid>` pede a cadeia depois do merge (passos 12 e 13 da skill `delegate`). Rode novamente com `--apply` somente se a saída do próprio comando disser explicitamente que o repositório está em `valer` e não está pausado. Não leia nem interprete `gravity-map.json` manualmente para decidir aplicar.

   Se a entrada estiver ausente, o modo for `aviso`, o repositório estiver pausado ou a saída não disser explicitamente `valer`, nunca use `--apply`. Nunca retome uma pausa; isso é feito pelo `--resume`, com evidência. Se `delegate.mjs` não reconhecer `queue`, pule este passo com a nota "fila ainda não instalada".
4c. **Segurança periódica.** Em cada repositório da sessão, veja a última linha `security-audit:` na issue "Auditoria de segurança" do Linear. Se ela tem mais de 7 dias, ou não existe, despache o `security-reviewer` em modo periódico sobre a `main`, com o intervalo do `<até>` dessa linha até o HEAD atual da `main` (na primeira vez, desde o último merge auditado que o plano indicar). Registre na issue a linha `security-audit: <de>..<até> <veredito>` que ele devolver. Critical vira issue de hotfix, com prioridade Urgente. Não ative nada que ele liste em "continua desligado".
5. **Modelo.** Se a sessão for de execução e o modelo atual não for Sonnet, avise: "esta sessão é de execução; troque para Sonnet com /model sonnet". Se for de decisão e não for Opus, avise o inverso.
6. **Siga.** Com o plano identificado, use `superpowers:subagent-driven-development` (despachando pela skill `delegate`, que decide por tarefa entre Codex e Claude; quando ela devolve `reserved`, abra o subagente Claude com o agente indicado) a partir do próximo passo do Status. Um cartão por mudança lógica e um commit por cartão; uma tarefa vira um PR. Ao fim de cada tarefa, atualize `## Status`, o Linear e o label de fase antes de puxar a próxima. Depois das revisões pendentes e da fila de merge, puxe a tarefa que mais devolve horas ao Alify, mesmo que seja a mais difícil; em empate, priorize a que destrava outras, sem dar esforço extra a tarefa fácil e pequena, conforme `memory/feedback-prioridade-impacto.md`.

Não leia código, diff, log ou `meta.json` inteiro nesta etapa. Resultado de execução vem de `delegate.mjs summary <id>`.
