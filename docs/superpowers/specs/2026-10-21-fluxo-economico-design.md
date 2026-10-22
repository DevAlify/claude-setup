# Fluxo econômico: mesma qualidade, menos cota

Data: 2026-10-21. Aprovado pelo Alify nesta data (sessão isolada sobre o setup).

## Problema

Medição de 14 dias (07 a 21/10/2026):

- Claude: a **sessão de orquestração em Opus é 75% de todo o consumo** (2,14 bi de tokens relidos de cache, 4 mil chamadas). Todos os subagentes somados: 0,67 bi. (Números corrigidos em 22/10: a primeira medição contava cada mensagem várias vezes.) O chat que o Alify abre relê um contexto enorme a cada chamada. Três contas Pro duram de 2,5 a 3,5 dias cada.
- Codex: 413 execuções. **295 revisões sobre código do Claude** (41% dos tokens do Codex) contra 118 implementações. Média de 3,2 rodadas de revisão por entrega, máximo 20. A trava de 2 rodadas só existe no `resume`, não no `review`.
- Ponte: **38 das 42 falhas eram "usage limit"**, mas chegaram como `failed` (a mensagem fica em `events.jsonl`, e a ponte só olha o `stderr`). A skill manda redespachar e depois tratar como BLOCKED: duas tentativas perdidas e a tarefa acaba no Claude.
- Plano B: com o Codex acima do teto, **mockup cai em Claude Opus**, o recurso mais caro.
- Revisão final duplicada: o **Argos** (`syphraax/ops/pr-reviewer`, Codex Sol high na VPS) já revisa todo PR e mergeia `feat/*` sozinho com travas; o `tech-lead` (Opus) revisava em cima.

## Princípio

**O Opus pensa e decide; nunca lê, nunca espera, nunca mói.** Trabalho duro e manual para modelo que trabalha; arquitetura e decisão para modelo alto. O contexto mora em arquivos (plano, Linear, memória), nunca no chat.

## Decisões

### 1. Dois tipos de sessão

| Sessão | Modelo | Conteúdo |
|---|---|---|
| **Decisão** | Opus, esforço medium | brainstorm, spec, plano, BLOCKED que muda spec, revisão forte do plano |
| **Execução** | Sonnet | cartões, despachos, leitura de resumos, PR, Linear, limpeza |

Regra: decisão = Opus, chat novo; execução = Sonnet, chat novo; nunca `--resume`. Uma onda por sessão. Fable só por escalada, com o ok do Alify antes (crédito pago).

### 2. Dieta de contexto do orquestrador

- Não lê código, diff nem log. `Explore`/`haiku` e `graphify` devolvem conclusão.
- Resultado de execução pelo `delegate.mjs summary <id>` (até 12 linhas), nunca `meta.json` + `final.json` inteiros.
- Parecer de revisão entra como `verdict` + `summary` + achados Critical/Important; o resto fica no arquivo.
- Todo plano termina com `## Status` (feito, em andamento, travado, próximo passo). A sessão de execução atualiza ao fim da onda. A sessão nova começa pela skill `start`: Status do plano, issues do Linear em andamento e `delegate.mjs usage`.

### 3. Revisão cruzada por tarefa

- **Rodada 1:** completa, pelo outro fornecedor (código do Codex → Claude Sonnet `cross-reviewer`; código do Claude → `delegate.mjs review`).
- **Rodada 2:** incremental. O revisor recebe os achados da rodada 1 e o SHA revisado, confere cada achado e só procura defeito novo no diff da correção.
- **Rodada 3 não existe.** Vai para a revisão final decidir.
- **Esforço por risco** (só no Codex): `Risco: alto` no cartão (dinheiro, segurança, auth, migração) → Sol medium; o resto → Sol low.
- O que não muda: TDD, suíte completa e build antes do merge, teto de 2 rodadas no `resume`.

### 4. Revisão final: pelo fornecedor que não implementou

| Branch | Quem implementou | Revisão final | Merge |
|---|---|---|---|
| `feat/*` | Claude | **Argos** (Sol high, já roda) | Argos, com as travas atuais |
| `agent/*` | Codex | `tech-lead` (Opus, uma chamada, recebe achados do Argos e da cruzada) | Claude, após APPROVE |

O `tech-lead` deixa de rodar em `feat/*`. PR grande demais para o Argos segue a regra já existente (`delegate.mjs review` + registro no PR).

### 5. Ponte

- `turn.failed` com "usage limit" em `events.jsonl` → `status: rate_limited` (plano B imediato, sem redespacho).
- `turn.failed` com "at capacity" → `status: failed`, `failReason: capacity`; a skill manda redespachar uma vez.
- Plano B **nunca** cai em Opus. `mockup`: Astra high → Sol medium (até 70%) → `wait` (fica na fila até o reinício semanal; `DELEGATE_IGNORE_RESERVE=1` força). `frontend`/`backend` → Claude Sonnet com o mesmo agente. `mechanical` → Claude Haiku.
- `review` (Codex local): Sol low por padrão; Sol medium com `--risk alto`.

### 6. Segurança

Agente `security-reviewer` (Claude Sonnet, só leitura): OWASP Top 10, segredos, auth e sessão, validação na borda, LGPD (dado pessoal, finalidade, texto legal × código), dependências com CVE, headers/CSP. Roda **uma vez por leva grande** (épico ou fim de plano) e sob demanda em aplicação existente. Critical vira issue no Linear e segura o último PR da leva; em código já integrado, vira hotfix prioritário. Não substitui a revisão cruzada por tarefa.

### 7. Medição no fluxo

`delegate.mjs usage --claude`: tokens dos últimos 7 dias por modelo e por tipo (orquestração × subagente), lidos de `~/.claude/projects/**/*.jsonl`. Entra no `start` e num resumo semanal postado no Linear. Em 7 dias, comparar com a linha de base acima.

## Fora de escopo

- Trocar o plano das contas (comparar 3×Pro com 1×Max 5x depois da primeira semana medida, com preço da página oficial).
- Mudar o prompt ou o código do Argos. Pendência separada: confirmar na VPS se o Argos usa conta de Codex dedicada (`codex login status` no runner); se dividir o pote local, baixar `CODEX_EFFORT` para `medium` fora de caminhos sensíveis.
- `executing-plans` é skill do plugin superpowers; a regra do `## Status` fica no CLAUDE.md, não na skill.

## Critérios de aceite

- `node --test skills/delegate/test/` passa, com testes novos para: classificação de `turn.failed`, `wait` no `route`, `summary`, `review --previous` com teto, `review --risk`, `usage --claude`.
- `delegate.mjs usage` mostra `mockup` roteando para `wait` com 70% de uso semanal.
- CLAUDE.md global, `delegate/SKILL.md`, memória e índice refletem as decisões 1 a 7.
- `sync-codex.mjs` roda sem erro depois das mudanças (o `security-reviewer` é só do Claude; o sync não o espelha).
- PR no `claude-setup` com revisão cruzada aprovada; aviso para dar pull na VM.
