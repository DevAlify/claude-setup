# Orquestração multimodelo: etapa 1 (ponte Claude → Codex)

Data: 01/10/2026 · Autor: Claude (orquestrador) com o Alify · Status: aguardando revisão

## Objetivo

O Claude (nesta sessão, no CLI ou na IDE) orquestra e delega tarefas ao Codex CLI rodando local, de forma **determinística por função**: cada função tem modelo, esforço, agente, skills e critério de pronto fixos. O Alify só entra em três pontos: aprovar a spec, aprovar o mockup e dar o merge.

Critério de sucesso: uma issue real do Linear sai de "Todo" e vira um PR revisado por outro fornecedor sem passo humano no meio, com o log da execução salvo.

## Fora do escopo

- **Íris** (router na VPS que lê o Linear e despacha sozinho): etapa 2, spec própria.
- Kimi K3: é pago (recarga mínima de US$ 1, US$ 3/US$ 15 por milhão de tokens) e fica fora até ser aprovado.
- Sincronizar os MCPs locais com o Claude na nuvem: entra na etapa 2.
- A fila de trabalho (UMB-61 e as outras): começa depois desta etapa.

## Decisões já tomadas

- **O Codex roda local.** Pela doc oficial, local e nuvem dividem o mesmo pote de uso e a nuvem gasta mais (learn.chatgpt.com/docs/pricing, 01/10/2026). O Claude pode rodar na nuvem dele, onde o limite é o mesmo.
- Codex só pelo CLI. O app do ChatGPT fica para assinatura e limites.
- Nada de Kubernetes. Containers só na etapa 2, se precisar.
- Os agentes especialistas são nossos, evoluídos do `krono/.claude/agents/`. Nenhum plugin instalado fornece um.

## 1. Tabela de funções (fonte única)

Arquivo `~/.claude/skills/delegate/roles.json`. O script e a skill leem daqui, e ninguém escolhe modelo na hora.

| Função | Executor | Modelo | Esforço | Agente | Skills | Pronto quando |
|---|---|---|---|---|---|---|
| `spec` | Claude | Opus | — | — | brainstorming, writing-plans | O Alify aprovou a spec |
| `mockup` | Codex | gpt-6-astra | high | frontend-implementer | impeccable, high-end-visual-design, design-taste-frontend | O Alify aprovou o mockup |
| `frontend` | Codex | gpt-6.1-sol | medium | frontend-implementer | as de design + TDD | Build, lint, testes e revisão cruzada passaram |
| `backend` | Codex | gpt-6.1-sol | medium | backend-engineer | TDD, verification-before-completion | Testes, revisão cruzada e checagem de segurança passaram |
| `mechanical` | Codex | gpt-6-luna | low | — | ponytail | O comando de verificação do cartão passou |
| `review` | O outro fornecedor | Claude Sonnet ou `codex exec review` com Sol/medium | medium | — | requesting-code-review | Zero achado crítico |
| `final-review` | Claude | Opus | — | tech-lead | — | Pronto para o merge |

Regras fixas:
- **O revisor é sempre de outro fornecedor.** Código do Codex é revisado pelo Claude Sonnet; código do Claude, por `codex exec review`.
- **Astra só em `mockup`.** No Plus ele tem de 5 a 45 mensagens por 5 horas. O Luna custa cerca de 20 vezes menos que o Sol.
- **Higgsfield** (vídeo ou imagem para mockup animado) roda pelo MCP do Claude, não pelo Codex. Antes de cada geração, o Claude consulta o saldo (`balance`) e informa o custo. Por padrão, o mockup é HTML com animação de scroll sem Higgsfield; só usa quando a peça pede vídeo.

## 2. Cartão de tarefa e contrato de retorno

Cada delegação recebe um cartão em markdown (template em `~/.claude/skills/delegate/card-template.md`):

```
Issue: UMB-XX (link)
Função: backend
Repositório e branch base: <repo> @ main
Spec/plano: <caminho do arquivo aprovado>
Objetivo: <1 a 3 linhas>
Arquivos permitidos: <globs>
Critérios de aceite: <lista verificável>
Verificação: <comando exato, ex.: npm test -- foo>
```

Nenhum segredo vai no cartão.

Retorno obrigatório, no formato do superpowers mais o contrato dos nossos agentes:
- **Status:** DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT
- **Resumo:** o que mudou e por quê, em 2 linhas
- **Arquivos:** caminho e motivo
- **Verificação:** comando executado e saída real
- **Riscos:** o que ficou de fora

Fluxo por status:
- **DONE:** revisão cruzada, depois PR.
- **DONE_WITH_CONCERNS:** revisão cruzada focada na dúvida.
- **NEEDS_CONTEXT:** o Claude responde e o agente continua, com `codex exec resume`.
- **BLOCKED dentro da spec:** o Claude decide.
- **BLOCKED que muda a spec** (arquitetura, auth, dinheiro, migração destrutiva): vai ao Alify com opções e a recomendação do Claude.

## 3. Ponte: `delegate.ps1`

Fica em `~/.claude/skills/delegate/delegate.ps1`. Entrada: `-Card <arquivo> -Role <função> -Repo <caminho>`. O script:

1. Lê o modelo e o esforço da função em `roles.json`. Função desconhecida é erro, sem fallback.
2. Cria a worktree `<repo>/../.worktrees/<repo>-<id>` na branch `agent/<id>`, a partir da `main` atualizada.
3. Roda `codex exec -m <modelo> -c model_reasoning_effort=<esforço> -s workspace-write -C <worktree> --json -o <run>/final.md` com o cartão e o agente da função. O `danger-full-access` nunca é usado.
4. Salva o log em `%LOCALAPPDATA%\agent-runs\<id>\` (`events.jsonl`, `final.md`, `card.md`, `meta.json` com PID, modelo, esforço, início, fim e status).
5. Imprime o `<id>` e o PID. O Claude chama o script em background e é avisado quando ele termina.

Processos só morrem pelo PID salvo, nunca pelo nome.

## 4. Skill `delegate`

Fica em `~/.claude/skills/delegate/SKILL.md`. Ela diz ao Claude quando delegar, como montar o cartão, como chamar o script, como ler o retorno e como rodar a revisão cruzada. Também manda atualizar o Linear: issue em "In Progress" ao despachar e em "In Review" com comentário e link do PR ao abrir o PR.

O papel do Claude orquestrador continua o do subagent-driven-development do superpowers; a skill só troca o "despachar subagente" por "despachar Codex" quando a função manda.

## 5. Agentes especialistas (fonte única, dois formatos)

- `~/.claude/agents/backend-engineer.md` e `~/.claude/agents/frontend-implementer.md`, evoluídos do krono:
  - marca Umbra;
  - sem `ge-finance` e sem `DEBT.md` (débito vira issue no Linear);
  - regras da casa: código em inglês, Auth.js como padrão, TDD em dinheiro, segurança, regra de negócio e bug, LGPD, segredo nunca, escada do ponytail;
  - o frontend ganha shadcn, o registry do 21st.dev e as skills de design;
  - status e contrato da seção 2.
- O `.md` é a fonte. O script `~/.claude/skills/delegate/sync-codex.ps1` gera `~/.codex/agents/<nome>.toml` a partir dele. O esquema exato do TOML é conferido na doc do Codex 0.159 no plano.

## 6. Skills no Codex

O `sync-codex.ps1` também copia para `~/.codex/skills/`: as skills do superpowers, design-taste-frontend, high-end-visual-design, redesign-existing-projects e humanizer (ponytail e impeccable já estão lá). Se o superpowers tiver um plugin oficial para Codex, ele é instalado no lugar da cópia. O script roda de novo sempre que uma skill ou agente mudar.

## 7. Config do Codex

- `model_reasoning_effort`: `"high"` → `"medium"` no `~/.codex/config.toml`. O `high` padrão era o que comia as sessões no app. A ponte sempre passa o esforço explícito.
- `multi_agent` e `hooks` já estão ativos (`codex features list`).

## 8. Erros

| Situação | Comportamento |
|---|---|
| Codex sai com código ≠ 0 ou sem `final.md` | Run marcado `failed`; o Claude lê o log e tenta 1 vez com contexto. Falhou de novo: BLOCKED para o Claude decidir. |
| Limite de uso do Codex estourado | Run `rate_limited`. A tarefa espera ou volta para um subagente Claude da mesma função. |
| Verificação do cartão falha depois de DONE | Volta ao mesmo agente (resume) com a saída do teste. Máximo de 2 rodadas, depois BLOCKED. |
| Worktree já existe | Erro; nunca sobrescreve. |

## 9. Testes

- Autoteste no `delegate.ps1` (`-SelfTest`): função conhecida resolve o modelo e o esforço certos, função desconhecida dá erro e o cartão sem `Verificação` é recusado.
- Ponta a ponta: uma tarefa `mechanical` real (Luna) num repositório nosso, do cartão até o PR com a revisão do Claude. Essa é a verificação de conclusão da etapa.

## 10. Sincronização

Tudo fica em `~/.claude` (repo DevAlify/claude-config): o push é feito e o Alify é avisado para dar pull na VM. O `~/.codex` é gerado pelo `sync-codex.ps1`, então a VM só precisa rodar o script.
