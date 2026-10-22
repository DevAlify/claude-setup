---
name: start
description: Use no início de toda sessão de execução (chat novo em Sonnet) e antes de qualquer onda de tarefas. Monta o contexto mínimo: Status do plano, issues do Linear em andamento e uso da semana do Codex e do Claude. Trigger: /start, "começa", "continua o plano".
---

# Começar uma sessão

O contexto mora em arquivos, não no chat anterior. Esta skill traz só o necessário, em poucas linhas.

1. **Plano.** Se o pedido citar um plano, leia **apenas** a seção `## Status` dele (`grep -n "^## Status" -A 20 <plano>`). Sem plano citado: liste `docs/superpowers/plans/` e `docs/plans/` do repositório atual por data e pergunte qual.
2. **Linear.** Liste as issues em "In Progress" e "In Review" do time do repositório (workspace `syphrax`). Uma linha por issue.
3. **Uso.** Rode `node ~/.claude/skills/delegate/delegate.mjs usage --claude`. Resuma em 3 linhas: Codex (5h, semanal, rotas que mudaram), Claude (`main:` por modelo, `sub:` total). Se alguma rota estiver em `wait` ou `reserved`, diga qual.
4. **Modelo.** Se a sessão for de execução e o modelo atual não for Sonnet, avise: "esta sessão é de execução; troque para Sonnet com /model sonnet". Se for de decisão e não for Opus, avise o inverso.
5. **Siga.** Com o plano identificado, use `superpowers:subagent-driven-development` (despachando pela skill `delegate`) a partir do próximo passo do Status. Ao fim da onda, atualize `## Status` e o Linear antes de encerrar.

Não leia código, diff, log ou `meta.json` inteiro nesta etapa. Resultado de execução vem de `delegate.mjs summary <id>`.
