---
name: delegate
description: Use when routing a task from an approved spec or plan (or a mechanical task) between Codex and Claude, following roles.json requirements and weekly limits. Covers writing the task card, running the bridge in the background, reading the schema-checked summary, one review per PR, PR, final review by the provider that did not implement, and Linear updates.
---

# Delegar ao Codex

O Claude orquestra; as funções de execução vão sempre para o Codex, salvo `Requer:` ou teto semanal, com fallback no Claude. O mockup é a exceção: roda no Claude Fable por padrão. Quem faz o quê está fixado em `roles.json`, que é a fonte única. Nunca escolha modelo ou esforço na hora.

| Função | Executor | Modelo / esforço | Agente |
|---|---|---|---|
| sessão de decisão (spec, plano) | Claude, chat | Opus medium | (brainstorming, writing-plans) |
| sessão de execução (esta skill) | Claude, chat | Sonnet | (start, executing-plans) |
| mockup | Claude; Codex no fallback | Claude: Fable / high; Codex: gpt-6.2-astra / high | mockup-designer; skills de design |
| frontend | Codex; Claude no fallback | Codex: gpt-6.2-sol / medium; Claude: Sonnet | frontend-implementer |
| backend | Codex; Claude no fallback | Codex: gpt-6.2-sol / medium; Claude: Sonnet | backend-engineer |
| mechanical | Codex; Claude no fallback | Codex: gpt-6-luna / low; Claude: Haiku | mechanical; ponytail |
| revisão única e final | fornecedor oposto ao executor | ver tabelas de revisão V4 abaixo | `cross-reviewer`, `tech-lead` ou Codex |
| security-review periódica | Claude | Sonnet | security-reviewer |

Se esta tabela e o `roles.json` divergirem, vale o `roles.json`. As funções de execução (frontend, backend, migration, devops, test, docs, ai, integration, mobile, performance, mechanical e outras de execução) vão sempre para o Codex, com fallback no Claude quando o Codex atinge o teto semanal (`maxWeekly`).
- O `Requer:` do cartão continua mandando: tarefa que precisa de internet, navegador ou skill só do Claude vai para o Claude.
- `DELEGATE_IGNORE_RESERVE=1` fura somente o teto do Codex, nunca um `Requer:`. Use apenas com autorização do Alify para furar o teto. Antes do despacho, o orquestrador registra no `## Status` do plano a data, o escopo e a frase do Alify; a frase registrada é a que autoriza furar o teto. Passe a variável só no comando (`DELEGATE_IGNORE_RESERVE=1 node ~/.claude/skills/delegate/delegate.mjs run <card>`), nunca com `export`.
- O teto semanal por função continua; acima dele, a ponte reserva a execução para o Claude (motivo `ceiling`).
- O mockup roda no Claude Fable com o agente `mockup-designer`, sem pedir ok (decisão do Alify de 23/11/2026). O `run` do cartão devolve `reserved` com o motivo `default`, e o orquestrador despacha o `mockup-designer` na worktree da reserva. Se o plano do Claude não tiver o Fable, o cartão volta com `Executor: codex` e roda no Astra `high`. Sem o Fable e sem o Astra (modelo indisponível, `rate_limited` ou acima do teto de 40% da semana), vale o `lastResort` do `roles.json`: o `mockup-designer` em Opus no esforço máximo e, se o plano do Claude também não tiver Opus, o Sol `high` no Codex. As funções Claude sem equivalente Codex continuam no Claude.
- **PR misto:** cartões em série na mesma branch; cada parte é revisada pelo fornecedor que não a escreveu. A revisão final segue a regra de PR misto na tabela de assinaturas.

## Paralelismo V4

- Até 5 tarefas em andamento.
- Codex: até 5 execuções simultâneas.
- Claude no fallback: até 2 execuções simultâneas.
- Se o uso semanal do Codex passar de 60%, o orquestrador reduz o paralelo do Codex para 3.
- Os limites do Codex e do Claude vêm de `_routing.parallel` em `roles.json`.
- Tarefas que disputam o mesmo arquivo continuam em série.

## Revisão V4

Uma revisão por PR, feita pelo fornecedor que não executou, com o teto de rodadas da V3: simples, 1 rodada e 1 conferência; média e alta, 2 rodadas. Quem itera com o executor é o próprio revisor.

| Executou | Nível | Revisão (itera) | Final | Também roda |
|---|---|---|---|---|
| Codex | simples | `cross-reviewer` (Sonnet) | o mesmo revisor | `integrate` |
| Codex | média | `cross-reviewer` (Sonnet) | o mesmo revisor | `integrate` e os gates com gatilho |
| Codex | alta | `tech-lead` (Opus) | o `tech-lead` | teste de aceitação antes, `security-reviewer` antes da final e `integrate` |
| Claude (fallback) | simples ou média | Codex, `review --level <nível> --card <cartões>` | o `APPROVE` do Codex | `integrate` |
| Claude (fallback) | alta | Codex, `review --level alta --card <cartões>` | o `tech-lead` | `security-reviewer` e `integrate` |
| Partes dos dois | o do PR | cada parte pelo outro fornecedor | o revisor do Claude da linha "Codex" do mesmo nível | o mesmo da linha "Codex" do nível |

**Assinaturas.** O orquestrador publica as linhas, sempre para o HEAD atual:

| Caso | `cross-review: APPROVE` | `final-review: APPROVE` |
|---|---|---|
| Codex executou (simples, média) | `cross-reviewer <sha>` | `cross-reviewer <sha>` |
| Codex executou (alta) | `tech-lead <sha>` | `tech-lead <sha>` |
| Claude executou (simples, média) | `codex <sha>` (o `headSha` do parecer da ponte é o HEAD) | `codex <sha>` |
| Claude executou (alta) | `codex <sha>` | `tech-lead <sha>` |
| Partes dos dois | duas linhas no HEAD: `codex <sha>` e o revisor do Claude | o revisor do Claude da tabela |
| Repositório do Argos | o revisor do fornecedor oposto (no PR misto, as duas linhas) | em `aviso`, o orquestrador registra `argos <sha>` citando o parecer, só com `APPROVE` do Argos sem Critical ou Important no HEAD; em `valer`, quem publica é o próprio Argos (Task 18 da V3), e a final dele prevalece |

Em `aviso`, hoje o modo de todos os repositórios, a final leve (`cross-reviewer` no código do Codex, `codex` no do Claude) é a final do simples e da média desde o merge da Task 1, e o orquestrador faz o merge com ela. `v4Levels` (`gravity-map.json`, Task 6) controla somente o `valer`, que é o merge automático da fila. Em `valer`, a final leve só vale num nível listado em `v4Levels`; fora dele, a final é pesada (`tech-lead` ou `argos`). Até a Task 6, nenhum nível está liberado e nenhum repositório está em `valer`.

O `gravity-map.json` que decide o `mode`, o `v4Levels` e o `requireV4` é o de `origin/main` do `~/.claude`, lido por `git show`, tanto pela fila quanto pelo guard. Uma edição local ou uma branch do setup não muda a regra. Valor inválido em qualquer um dos três campos bloqueia, em vez de virar o padrão. Se o guard não conseguir ler o mapa, ele nega o merge: rode `git fetch` no `~/.claude`.

Num PR misto simples ou médio, em `aviso` a final leve é `cross-reviewer` com as duas cruzadas no HEAD; `v4Levels` controla somente `valer`, onde a final leve só vale em nível listado, e fora dele a final é pesada (`tech-lead` ou `argos`). Hoje todos os repositórios estão em `aviso` e nenhum nível está liberado até a Task 6.

- No PR, registre `Fluxo: V4`, `Executor: codex|claude|misto` e `Cartões: <id> <executor>, ...`, a partir da saída da ponte de cada despacho (`executor` ou `routedTo`).
- `review-record:` registra nível, cruzadas, final, rodadas, `so-final` e chamadas.
- A revisão sombra do `tech-lead` não tem veto. Os 10 primeiros PRs simples e os 10 primeiros de média de cada repositório da V4 recebem sombra; depois, 1 de cada 5. Registre `shadow-review: APPROVE|CHANGES_REQUIRED tech-lead <sha> achados=<n>`; só conta se o SHA for o HEAD mergeado. O orquestrador é dono da atribuição de escape: registra o PR de origem, se a revisão única deixou passar, aciona a volta do `tech-lead` como final da média quando aplicável e avisa o Alify.

Nos PRs sorteados para a sombra, o merge espera a linha `shadow-review:` do HEAD.

## Fluxo por gravidade (V3)
A V3 (`docs/superpowers/specs/2026-11-19-fluxo-por-gravidade-design.md`) define os níveis, o piso e o teto. As regras V4 de execução e revisão estão descritas acima.
- **`Gravidade:` e `Risco:` convivem no cartão.**
  - `Risco: alto` vale como alta, e `Risco: normal` como média, salvo quando o plano marcar simples.
  - O nível segue a §4 da spec: pior efeito, alcance e recuperação comprovada. Tamanho pede divisão, e na dúvida vale o nível maior.
  - Um ajuste direto, sem plano, é classificado do mesmo jeito: o orquestrador registra o nível com uma linha de motivo.
  - **O nível só sobe.** A revisão cruzada pode subir o nível de uma tarefa, e a contagem de rodadas continua. Tarefa que vira alta depois de implementada fica bloqueada até provar que o teste de aceitação falha na base e passa no HEAD (`test-engineer`), com o desvio do TDD registrado no PR.
- **Continuam as proteções e exceções de hoje:** a exceção do PR só de texto (passo 9). A trava de segurança do último PR da leva saiu: no lugar dela, vale a segurança periódica (passo 10).
- A revisão final segue a tabela V4; onde o Argos cobre PRs, valem as assinaturas da tabela de revisão.
- **PR em trânsito** segue a regra da sua abertura ou migra de forma explícita.

Na V4, a linha `recheck:` só confere uma correção depois do teto; ela não substitui a revisão única do fornecedor oposto.

## Regras fixas
- Subagente Claude sempre com o agente da casa do cartão (`agent` no `roles.json`), nunca `general-purpose` no lugar dele.
- O orquestrador não lê código, diff, log nem `meta.json` inteiro. Resultado de execução vem de `node ~/.claude/skills/delegate/delegate.mjs summary <id>` (até 12 linhas).
- O Astra só roda como fallback do `mockup` (cartão com `Executor: codex`) e, por exceção com o ok do Alify, como revisor do plano (seção "Revisão geral do planejamento"). No Plus, são de 5 a 45 mensagens por 5 horas.
- Revisão única sempre do fornecedor oposto ao executor, com **teto pelo nível**: no simples, 1 rodada e 1 conferência; na média e na alta, 2 rodadas (a 2ª incremental). **Nunca se reabre ciclo:** depois do teto, vale o passo 6.
- Higgsfield (vídeo ou imagem para mockup animado) roda pelo MCP do Claude: consulte o saldo (`balance`) e informe o custo antes de cada geração. Por padrão, o mockup é HTML com animação de scroll, sem Higgsfield.
- Nada de segredo no cartão. Processos só morrem pelo `pid` do `meta.json`.
- **Uma lente por revisor:** cada revisão responde à pergunta da sua lente (tabela da §6 da spec V3).
  - `cross-reviewer` responde se concorda, se algo vai quebrar e se o PR cumpre os cartões e o plano.
  - O `tech-lead` responde pela integração quando indicado pela matriz V4.
  - A segurança olha a exposição no uso, e o auditor de dependências olha o pacote.
  - Aceite e UX olham a tela.
  - **Achado fora da lente:** Critical ou Important demonstrável vai com a evidência ao dono da lente, que decide uma vez. O achado fica visível até a decisão.
- **WIP e "puxar antes de empurrar":**
  - até 5 tarefas em andamento, com paralelismo por fornecedor conforme a seção Paralelismo V4;
  - revisão pendente e fila de merge vêm antes de um despacho novo;
  - a onda deixa de ser lote: a sessão puxa a próxima tarefa pronta;
  - o orquestrador é dono do pedido da abertura até o deploy verificado, e cada espera registra o dono, a próxima ação e desde quando (no `## Status` e no Linear).
- **Execução V4:** as funções de execução vão ao Codex; `Requer:` e teto semanal mantêm as exceções e o fallback descritos acima. Cartões da tarefa e arquivos disputados seguem em série. A autoria mista segue as tabelas V4 de revisão e assinaturas.
- **Reserva de revisão (decisão do Alify, 05/10/2026, A + C; plano B sem Opus desde 21/10/2026).**
  - **Uma coleta por onda:** a saída de `node ~/.claude/skills/delegate/delegate.mjs usage --claude` que a skill `start` mostra (inclui os limites do Codex) vale para a onda inteira; a ponte confere o uso sozinha a cada despacho. Rode de novo só se a capacidade mudar no meio (`rate_limited`, `waiting` ou `reserved` por teto).
  - **Teto semanal por função:** mockup 40% (vale para o Astra, no fallback), frontend/backend 70%, mechanical 85%. Revisão sempre liberada.
  - **Plano B ordenado, nunca em Opus (exceção: o último recurso do mockup):** o mockup tem ordem própria, descrita acima (Fable, depois Astra, depois Opus `max` ou Sol `high`); frontend/backend vão para Claude Sonnet com o mesmo agente (`reserved`); mechanical vai para Claude Haiku. Para uma reserva `reserved`, o subagente Claude trabalha na worktree e na branch `agent/<id>` criada pela ponte (`meta.worktree`, visível em `delegate.mjs summary <id>`), sem criar outra worktree à mão. Ao terminar, o orquestrador roda `node ~/.claude/skills/delegate/delegate.mjs settle <id> DONE --commit <sha>` ou `node ~/.claude/skills/delegate/delegate.mjs settle <id> BLOCKED`. `settle DONE` exige um commit novo sobre a base. Sem `settle`, a reserva não conta na medição nem como parte de um PR `misto`.
  - **Limite zerado no meio da onda:** o Claude segue desenvolvendo; a revisão pelo Codex vira pendência no Linear. Nada entra em `main` sem a revisão aprovada.

## Fluxo

Antes do cartão: bug passa primeiro pelo `debugger`, que devolve a causa raiz provada e a correção mínima sugerida; o cartão de correção leva a causa raiz e a correção sugerida no `Objetivo` e inclui o teste que falha que o `debugger` devolveu no Retorno (caminho e conteúdo, ou os passos exatos). A worktree do cartão nasce da base e não herda nada da branch de depuração, que você descarta (`git worktree remove`) depois de copiar o diagnóstico e o teste para o cartão. Demanda nova sem critérios de aceite verificáveis volta para o `requirements-analyst`.

1. **Cartão.** Quando o plano aprovado traz o bloco da tarefa (o `planner` escreve um por tarefa), monte o cartão a partir dele sem reescrever o conteúdo: passe os rótulos `- **Campo:**` para o formato `Campo:` de `~/.claude/skills/delegate/card-template.md`, complete `Issue` e `Spec/plano` pelo cabeçalho do plano e `Repositório` e `Base` pela sessão, e confira os campos obrigatórios antes do despacho. Sem bloco no plano, copie o template e preencha todos os campos. `Repositório` é o caminho absoluto. `Gravidade:` segue a seção "Transição para a V3", com `Risco:` ao lado. Toda tarefa alta, inclusive a promovida e o ajuste direto alto, usa `Risco: alto` e passa pelo gate de segurança do passo 6a. A `Verificação` roda fora da sandbox, depois do commit, na worktree, e precisa funcionar em cmd e em bash. O timeout é de 10 minutos; `DELEGATE_SKIP_VERIFY=1` pula essa etapa. Sem novo commit, a ponte não roda a Verificação. Antes do Codex, a ponte instala as dependências npm com `npm ci` na worktree, fora da sandbox e com rede, se houver `package-lock.json` e não houver `node_modules`. A saída fica em `<run>/install.txt`; `DELEGATE_SKIP_INSTALL=1` pula a instalação. Um cartão descreve uma mudança lógica e gera um commit.

**Uma tarefa é uma entrega e um PR.**
- Os cartões da tarefa são encadeados: cada um parte da branch do anterior (`Base: agent/<id-do-cartão-anterior>`). O mesmo fornecedor, dono da tarefa, faz todos.
- Ficam juntos os cartões que compartilham o aceite e se desfazem juntos.
- Expandir e contrair banco seguem em PRs separados.
2. **Linear.** Mova a issue para "In Progress".
3. **Despachar em background:** `node ~/.claude/skills/delegate/delegate.mjs run <card.md>` com `run_in_background`. Use o paralelismo V4: até 5 tarefas; Codex até 5 execuções; Claude até 2 no fallback. Se o uso semanal do Codex passar de 60%, reduza o paralelo do Codex para 3. Os limites do Codex e do Claude vêm de `_routing.parallel` em `roles.json`. Os cartões de uma tarefa vão em série, cada um depois do anterior; tarefas diferentes vão em paralelo. Você é avisado quando termina; não faça polling.
4. **Ler o resumo:** `delegate.mjs summary <id>`. Só abra `<run>/final.json`, `stderr.txt` ou `events.jsonl` se o resumo não bastar para decidir.
5. **Agir pelo status:**
   - `DONE`: revisão única (passo 6).
   - `DONE_WITH_CONCERNS`: revisão única focada na dúvida. `outOfScope` lista arquivos fora de `Arquivos permitidos`, guardados no stash `delegate:<id> out-of-scope` da worktree quando `stashed: true`.
   - `NEEDS_SPLIT`: não houve commit nem stash. Divida o cartão conforme a proposta em `summary` e remova a worktree com `git worktree remove <worktree>` (preserve eventuais alterações antes de remover).
   - `NEEDS_CONTEXT`: escreva a resposta num arquivo e rode `delegate.mjs resume <id> <msg.md>` em background. Uma linha `Verificação:` na mensagem substitui a Verificação do cartão.
   - `BLOCKED` dentro da spec: decida e mande a decisão via `resume`. `BLOCKED` que muda a spec (arquitetura, auth, dinheiro, migração destrutiva): leve ao Alify com opções e a sua recomendação, numa sessão de decisão se a mudança for grande.
   - `rate_limited`: sem redespachar, o subagente com o modelo de plano B da função (`roles.json`) trabalha na worktree da execução com o mesmo agente da casa e, ao fim, o orquestrador roda `settle <id> DONE --commit <sha>` ou `settle <id> BLOCKED` para registrar a decisão na medição. A revisão do Codex fica pendente no Linear.
   - `reserved` / `waiting`: a mensagem diz o motivo e o destino. `reserved` executa no subagente Claude indicado em `routedTo`, com o mesmo agente da casa, na worktree e branch `agent/<id>` criadas pela ponte (`meta.worktree`, visível em `delegate.mjs summary <id>`). Ao terminar, o orquestrador roda `node ~/.claude/skills/delegate/delegate.mjs settle <id> DONE --commit <sha>` ou `node ~/.claude/skills/delegate/delegate.mjs settle <id> BLOCKED`. `settle DONE` exige um commit novo sobre a base. Sem `settle`, a reserva não conta na medição nem como parte de um PR `misto`. `waiting` deixa a issue em "Todo" com o comentário "aguardando reinício semanal do Codex em <data>".
   - `failed` com `failReason: capacity`: redespache uma vez. Outro `failed`: leia `summary`, depois `stderr.txt`; se houver `installError`, `install.txt`. Corrija o cartão e despache de novo uma única vez. Falhou de novo: BLOCKED. `failed` com `failReason: model_unavailable` não se redespacha: vira BLOCKED com a dica do `summary` (confira a conta logada no Codex com `codex login` ou atualize o Codex CLI com `npm i -g @openai/codex`; Sol e Astra exigem assinatura).
   - **Mockup:** o `run` devolve `reserved` com o motivo `default`: despache o `mockup-designer` (Fable) na worktree da reserva e, ao fim, compare os arquivos do commit com os `Arquivos permitidos` do cartão e rode `settle <id> DONE --commit <sha>` ou `settle <id> BLOCKED`. Confira no retorno do subagente o modelo usado: se o despacho falhar porque o plano do Claude não tem o Fable, ou se o retorno disser que o agente trocou de modelo, trate como sem o Fable. Nesse caso, rode `settle <id> BLOCKED`, remova a worktree e despache o cartão de novo com `Executor: codex` (Astra `high`). Com `Requer:` no cartão, não use `Executor: codex`, porque a ponte devolve o cartão ao Fable: sem o Fable, o `mockup-designer` roda em Opus no esforço máximo na worktree da reserva padrão. Quando o Astra não roda (`rate_limited`, `failed` com `model_unavailable`, ou `reserved` com o motivo `ceiling`), o mockup não vira BLOCKED: o `mockup-designer` roda em Opus no esforço máximo, na worktree da execução (no despacho, `model: opus` e `effort: max`). Se o plano do Claude também não tiver Opus, rode o Sol à mão nessa worktree, com `codex exec -m gpt-6.2-sol -c model_reasoning_effort=high -s workspace-write -C <worktree> -` e o `<run>/prompt.md` na entrada padrão (sem ele, o `<run>/card.md` seguido do corpo de `agents/mockup-designer.md`, sem o frontmatter). Esse passo roda fora da ponte: use um ambiente sem `GH_TOKEN`, `GITHUB_TOKEN`, `NPM_TOKEN` e `NODE_AUTH_TOKEN`, não instale dependência, compare o `git status` com os `Arquivos permitidos` do cartão e commite só pelo nome dos arquivos. Com `Requer:` no cartão, não use o Sol à mão: o mockup fica `BLOCKED` e volta ao Alify. Com `rate_limited` ou `reserved`, feche com `settle`; com `failed` (`model_unavailable`), o commit fica na branch da execução e a decisão não entra na medição.
   - `failed` com `commitError`: o trabalho já está na worktree. Corrija a causa ali e commite à mão com o `commit_message` do `final.json`. Não redespache.
   - `failed` com `verifyError`: a Verificação falhou; o commit está preservado na worktree. Leia as últimas 20 linhas em `verifyError` e corrija via `resume`. Uma linha `Verificação:` na mensagem substitui o comando do cartão.
5a. **Documentação, antes da revisão.** Quando a mudança pedir, abra o `docs-writer` (Haiku) na worktree do último cartão da tarefa. Os casos são: nome público novo ou removido, variável de ambiente, comando, decisão de arquitetura, ou repositório com `CHANGELOG.md`.
   - Ele faz um commit `docs:` próprio, antes da revisão (passo 6), para que uma revisão cubra tudo.
   - Commit depois da aprovação invalida o `final-review`.
6. **Revisão única V4 (teto pelo nível, sem ciclo reaberto).** Roda uma vez por PR, sobre a branch do último cartão, que traz todos os commits. As tabelas de papéis e assinaturas acima definem o revisor e a final. O `review` nunca roda em comando separado do `fetch` e não leva `GH_TOKEN` nem `GITHUB_TOKEN` no ambiente.
   - A base da revisão é a base da tarefa (a `Base:` do primeiro cartão), nunca a branch do cartão anterior.
   - Num PR misto, cada fornecedor revisa os commits do outro, pelo registro de autoria. No PR misto simples ou médio, em `aviso` a final é o `cross-reviewer`, com as duas cruzadas no HEAD; em `valer`, ele só é final num nível liberado, e fora dele a final é do `tech-lead`. Na alta, a final é sempre do `tech-lead`.
   - O revisor recebe todos os cartões da tarefa, com os commits de cada um, e confere cada parte pelos critérios e arquivos permitidos do cartão dela.
     - Para revisão pelo Codex de execução do Claude, use sempre a ponte com `--card` e todos os cartões: `GH_TOKEN=$(gh auth token --user <conta>) git -C <wt> fetch origin main && base=$(git -C <wt> rev-parse origin/main) && node ~/.claude/skills/delegate/delegate.mjs review <wt> "$base" --level <nível> --card <cartões>`. Na 2ª rodada, repita o prefixo `fetch && base=... &&` e acrescente `--previous <id-anterior>` ao comando `review`. Para revisão do plano, use `GH_TOKEN=$(gh auth token --user <conta>) git -C <wt> fetch origin main && base=$(git -C <wt> rev-parse origin/main) && node ~/.claude/skills/delegate/delegate.mjs review <wt> "$base" --plan`.
     - A conferência manual só vale depois do teto, quando o parecer anterior foi de um agente do Claude e não há id de parecer da ponte; nunca como 1ª revisão nem como final leve. A 1ª revisão do Codex sempre passa pela ponte com `--card`. Se cabível, use `codex exec -m gpt-6.2-sol -c model_reasoning_effort=high -s read-only -C <worktree> -`; o brief inclui cartões, base, diff, verificação, SHA do HEAD e worktree limpa. Registre também o SHA que o Codex leu.
   - Para código do Codex, use `cross-reviewer` no simples e na média, e `tech-lead` na alta. Passe todos os cartões, a worktree, o diff inteiro `git -C <worktree> diff <base-resolvida>` e o histórico `git -C <worktree> log <base-resolvida>..HEAD`. O retorno segue `review.schema.json`.
   - `APPROVE` libera o passo 7.
   - `CHANGES_REQUIRED` exige correção via `resume` e uma conferência incremental: passe ao revisor os achados e o SHA revisado, e peça que confira só esses achados e o diff da correção.
   - **Força pelo nível:**
     - Codex revisando: `review --level <nível da tarefa>` (`simples`, `media` ou `alta`), que dá Sol low, medium ou high.
     - Claude revisando: `effort: medium` no simples e `high` na média e na alta.
   - Na alta, o revisor único exige também a evidência do pior modo de falha indicado no cartão e a prova de aceitação.
   - **Teto:** no simples, 1 rodada e essa conferência; na média e na alta, 2 rodadas (a 2ª é a conferência).
   - **Depois do teto, nunca um ciclo novo.** Critical ou Important ainda demonstrado (teste que falha ou passos exatos) é corrigido na mesma branch.
   - No simples, a tarefa sobe para média (a contagem continua) e o revisor único itera até o teto; em `valer`, num nível não liberado ou se o caso exigir final pesada, o `tech-lead` decide.
     - Na média e na alta, quem confere a correção é o fornecedor oposto ao autor dela.
   - Correção do Codex: o `tech-lead` confere e decide quando ele for o revisor final pela matriz V4.
     - Correção do Claude: o Codex confere o delta pela conferência do delta (abaixo), em Sol alto, com o parecer reprovado e a reprodução de cada achado. O `tech-lead` assina a decisão usando esse parecer.
     - Registre no PR, por SHA, quem conferiu o delta e quem decidiu.
   - **Conferência do delta (só leitura).** Vale depois do teto e sempre que um gate muda o HEAD depois de uma aprovação, inclusive depois de um `APPROVE`, porque a ponte só aceita `--previous` depois de `CHANGES_REQUIRED`.
     - Quem confere é o fornecedor oposto ao autor do delta. Pelo Codex, o comando é `node ~/.claude/skills/delegate/delegate.mjs review <worktree> --delta <id-anterior>`: ele aceita um parecer `APPROVE` ou `CHANGES_REQUIRED`, roda em Sol alto e só leitura, e o resultado vale para o SHA novo, sem contar rodada nova. `--delta` recebe o id de uma revisão regular (`review` ou `--previous`), nunca o de outra conferência do delta, porque a ponte recusa delta de delta. Se o parecer anterior já for um delta e o HEAD mudou de novo, o fornecedor oposto ao autor da mudança faz uma conferência manual só leitura (`codex exec ... -s read-only`, com o brief restrito ao novo delta); o parecer é registrado para o HEAD atual antes do PR, e o `tech-lead` decide na revisão final.
     - Sem a ponte, o recurso manual é `codex exec -m gpt-6.2-sol -c model_reasoning_effort=high -s read-only -C <worktree> -`, com o brief na entrada padrão. O brief traz a base resolvida do primeiro cartão, `git diff <base>..HEAD`, `git log <base>..HEAD` e todos os cartões; parecer e SHA anteriores só entram quando existem. Registre a linha no PR.
     - O brief traz o último parecer (aprovado ou reprovado), a reprodução de cada achado quando houver, `git diff <SHA-anterior>..HEAD` e os cartões. Ele pede um resultado por achado e um veredito para o HEAD.
     - **Pelo Claude:** `cross-reviewer` com o SHA anterior, o parecer e o delta.
   - **Achado que continua demonstrável depois disso:** `BLOCKED` no `## Status` e no Linear, com a evidência e o dono. Se o PR já estiver aberto, ponha a label `no-automerge` **antes** de comentar os achados.
   - O resto: registre os achados abertos no PR e deixe o revisor final da matriz V4 decidir.
6a. **Gates com gatilho, na worktree, antes do PR.** Cada um só roda quando a condição existe, em paralelo quando houver mais de um, e trabalha na worktree: o dispatch traz o caminho dela, o SHA e a base resolvida (`git -C <worktree> diff <base>`); o PR ainda não existe. Tarefa com tela ou fluxo de usuário passa pelo `acceptance-tester` (cada critério de aceite conferido na aplicação rodando); mudança visível passa pelo `ux-reviewer`, depois do aceite, recebendo a pasta de evidência que o `acceptance-tester` gravou (uma passada de navegador por tela); diff que altera `package.json` ou o lockfile passa pelo `dependency-auditor`; tarefa alta (`Risco: alto`, pelo maior nível entre o declarado, o piso dos caminhos e o efeito conjunto) passa pelo `security-reviewer` (Sonnet), que por isso vem antes da revisão final. `CHANGES_REQUIRED` ou critério com `FAIL` volta ao implementador via `resume`, com teto próprio, separado do teto da revisão única: cada gate tem uma passada e uma conferência da correção na sua lente; o que ficar aberto vai no corpo do PR. `BLOCK` do `security-reviewer` segura o PR: ele não abre, os achados voltam ao implementador via `resume` (no teto do gate) e o PR só segue com nova revisão de segurança em `APPROVE` ou `APPROVE_WITH_NOTES`; Critical ou Important que sobrar vira issue no Linear e vai ao Alify. Se um gate gerar commit de correção depois da revisão, esse delta passa pela conferência do delta (passo 6) antes do PR, preservando a contagem. A revisão precisa cobrir o HEAD publicado.
7. **PR.** Use a conta do dono do repositório sem trocar a conta ativa do `gh`: prefixe os comandos com `GH_TOKEN=$(gh auth token --user <conta>)`, com a conta do dono tirada de `accounts` em `~/.claude/context/config.json`. O corpo do PR inclui `Fluxo: V4`, `Executor: codex|claude|misto` e `Cartões: <id> <executor>, ...`, escritos pelo orquestrador a partir da saída da ponte de cada despacho (`executor` ou `routedTo`). Antes de publicar, confira que a última aprovação da revisão é do HEAD atual. Dê push na branch do último cartão da tarefa (`agent/<id>`), que traz todos os commits, e abra o PR com `gh pr create`, terminando o corpo com a linha de atribuição da sessão. Achados abertos da revisão vão no corpo. Todo PR elegível ao merge automático abre com a label `no-automerge`: o revisor automático revisa com ela, e ela só sai pelo passo 11. PR cuja branch parte da branch de outro PR abre mirando essa branch, com a label `no-automerge` (o revisor automático não pode mergeá-lo nessa base); antes do merge, depois do merge do PR de que depende, mire a `main` (`gh pr edit <n> --base main`), rode o passo 8a de novo e peça a revisão final sobre a nova base; a label só sai pelas condições do passo 11.
8. **Linear.** Mova a issue para "In Review" e comente com o link do PR e a linha `summary:` do resumo.
8a. **Integração, antes da revisão final.** Rode `GH_TOKEN=$(gh auth token --user <conta>) node ~/.claude/skills/delegate/delegate.mjs integrate <worktree> origin/main --cmd "<Verificação do cartão>"` (a conta do dono do repositório, de `accounts` no contexto local; o comando atualiza `origin/main` com `git fetch` antes de juntar). O prefixo do token fica somente no comando `node`, sem `export`; a ponte limpa os tokens antes de executar `--cmd`. Comente no PR a linha impressa (`integrate: PASS head=<sha> base=<sha>`). `FAIL` volta ao implementador via `resume`. Verificação que só roda no CI (suíte que pede banco): rode o que roda localmente (typecheck, lint, testes sem banco) e comente `integrate: PASS parcial head=<sha> base=<sha> sem: <itens>`; o PR fica com `no-automerge` e a revisão final decide com essa lista à vista. Nos repositórios do revisor automático, rode o `integrate` antes de abrir o PR (passo 7); enquanto o CI estiver parado, o PR abre com `no-automerge` e segue o fluxo manual.
9. **Revisão final V4.** A final é a da tabela de assinaturas (seção Revisão V4): em `aviso`, a final leve no simples e na média (`cross-reviewer` no código do Codex, `codex` no do Claude) e o `tech-lead` na alta; em `valer`, a final leve só vale num nível liberado, e fora dele a final é do `tech-lead`. No PR misto simples ou médio, a final é o `cross-reviewer`, com as duas cruzadas no HEAD, nas mesmas condições. A final aprova; o merge é o passo 11.
   - Uma aprovação vale para o SHA atual. Publique sempre o SHA completo do HEAD, com 40 hexadecimais (`git rev-parse HEAD`; o `commit=` do `summary` é abreviado e não serve): em `valer`, um sinal com SHA abreviado não vale. Registre a assinatura correspondente à tabela: `cross-reviewer <sha>`, `codex <sha>`, `tech-lead <sha>` ou `argos <sha>`. Commit novo depois da aprovação pede revisão e comentário novos.
   - Revisor automático: se o contexto local (`~/.claude/context/CONTEXT.md`) descrever um bot que revisa e mergeia PR `feat/*` numa org, aplique as assinaturas Argos da tabela V4. Até a Task 18, o merge desses PRs é manual (abaixo e passo 11). Se ele recusar (ex.: por tamanho), use o revisor final apropriado da tabela e registre no PR qual revisão aprovou antes do passo 11.
     - **Até a Task 18**, o Argos não publica a linha `final-review` e não retoma um SHA que a label `no-automerge` bloqueou.
      - Com o veredito de aprovação dele para o HEAD, o orquestrador registra `final-review: APPROVE argos <sha>` só com APPROVE do Argos sem Critical ou Important no HEAD, citando o comentário do Argos, e faz o merge à mão no passo 11.
   - PR só de texto pequeno (só arquivos `.md`, até 20 linhas alteradas, somando adicionadas e removidas em `git diff --numstat origin/main...HEAD`, nenhum código e nenhuma regra de revisão ou merge, em qualquer caminho, inclusive `memory/` e `docs/`; fica fora o PR que toca `CLAUDE.md`, `AGENTS.md`, `skills/delegate/`, `agents/` ou `hooks/`, e o PR que o revisor automático cobre, onde a revisão dele é a final): um `APPROVE` já na 1ª rodada do `review` com `--level <nível da tarefa>` vale como revisão final, sem `tech-lead`, se o `headSha` aprovado for o HEAD do PR e a worktree estava limpa durante a revisão (`git status --porcelain` vazio antes e depois), porque a ponte revisa também alteração local. Registre `final-review: APPROVE codex <sha>` só no passo 11, logo antes do merge, depois do `integrate` em `PASS` completo para o par atual. Rode `GH_TOKEN=$(gh auth token --user <conta>) git -C <worktree> fetch origin main && base=$(git -C <worktree> rev-parse origin/main) && node ~/.claude/skills/delegate/delegate.mjs review <worktree> "$base" --level <nível da tarefa>` para a 1ª rodada; `CHANGES_REQUIRED` na 1ª rodada, commit novo, outro diff contra a `main`, `PASS parcial` ou CI parado levam à revisão final da tabela.
   - Um PR que só fica seguro junto com outro PR entra desligado (flag desligada, modo `aviso`, configuração ausente), e a revisão final confere isso antes de aprovar. Ligar depois é um PR próprio (passo 11).
   - Sem revisão aprovada, não sai merge.
10. **Segurança periódica.** A de `Risco: alto` já rodou no passo 6a, por tarefa. No lugar da antiga trava do último PR da leva, o `security-reviewer` roda em modo periódico sobre a `main` de cada repositório, uma vez por semana, disparado pelo passo 4c da skill `start`. Ele revisa o intervalo desde a última auditoria como um conjunto e devolve a linha `security-audit: <dono/repositório> <de>..<até> <veredito>`, que o orquestrador registra na issue "Auditoria de segurança" do Linear, junto com a lista "continua desligado". Critical vira issue de hotfix prioritária. Important vira issue no Linear; quando a correção é desligar algo que entrou ligado sem o par, vira cartão de correção com prioridade Alta. Uma mudança que só fica segura em conjunto com outra entra desligada (flag desligada, modo `aviso`, configuração ausente) e só é ativada depois de o modo periódico conferir as duas juntas e listar a mudança em "pode ativar". `BLOCK` no modo periódico não desfaz merge: abre o hotfix e segura a ativação.
11. **Merge.** Antes, rode `git -C <worktree> fetch origin` e confira a linha `integrate:`: se a `origin/main` atual não for a base dela ou o HEAD do PR mudou, rode o passo 8a de novo. **A `no-automerge` só sai quando nenhuma pendência resta:** o PR mira a `main`; o `integrate` vale para o par atual; a revisão final aprovou esse par (o `final-review: APPROVE`, ou, onde o revisor automático é a revisão final, o veredito dele para o HEAD, publicado com a label ainda ativa; com `PASS parcial`, ela decidiu sobre a lista do que ficou de fora); e não há `BLOCKED`. Com `PASS parcial` ou CI parado, o merge é manual e a label sai imediatamente antes do `gh pr merge`, porque o guard nega o merge com ela. Nos outros casos, o Claude faz o merge à mão assim que a revisão final aprova. Nos PRs do revisor automático, isso vale até a Task 18, porque o Argos não retoma um SHA que a label bloqueou. Logo antes do `gh pr merge`, comente no PR a linha de registro (coleta da V3, seção "Medição"): `review-record: nivel-inicial=<simples|media|alta> nivel=<simples|media|alta> cruzada=<APPROVE|CHANGES_REQUIRED> rodadas=<n> final=<APPROVE|CHANGES_REQUIRED|dispensada> so-final=<n> chamadas=codex:<n>,claude:<n>`. Use `final=dispensada` só quando não houve revisor final separado: na exceção do PR de texto, em que a final é o `APPROVE` do Codex na cruzada, e, na Fase 3, no simples. No merge pelo revisor automático, a ordem é esta:
- o PR abriu com a `no-automerge` (passo 7);
- o revisor automático revisa com a label e publica o veredito para o HEAD;
- o orquestrador registra `final-review: APPROVE argos <sha>`, citando esse veredito (passo 9);
- o orquestrador comenta o `review-record:` com esse `final=`;
- só então ele tira a label e faz o merge à mão, porque o Argos não retoma um SHA que a label bloqueou (até a Task 18).

Sempre com merge commit (`gh pr merge <n> --merge`), nunca squash. Antes do `gh pr merge` à mão, rode `delegate.mjs queue <repo>` em simulação: com `pausado=sim`, não faça o merge; com o nível simples pausado, um PR de piso simples só entra com a final do `tech-lead` ou do Argos. Um PR que liga algo que entrou desligado (flag, modo `valer`, configuração) só sai com a linha `security-audit:` mais recente do repositório listando essa mudança em "pode ativar".
12. **Limpeza** depois do merge: `git worktree remove <worktree>`. Atualize `## Status` do plano e o Linear antes de encerrar a sessão. Quando o merge sai pela fila, ela imprime `queue: <repo>#<n> merged <oid>`: ao ver essa linha, siga a mesma cadeia (esta limpeza, o `## Status`, o Linear e, em repositório com deploy, o passo 13).

13. **Pós-deploy.** Em repositório com deploy no merge, abra o `release-verifier` (Haiku) depois do merge: ele confere o health check, roda o smoke de um fluxo crítico e comenta o resultado na issue do Linear.

## Código feito pelo Claude
O bloco seguinte mostra a sequência em shell POSIX, com o valor de token omitido no exemplo:
`GH_TOKEN=$(gh auth token --user <conta>) git -C <wt> fetch origin main && base=$(git -C <wt> rev-parse origin/main) && node ~/.claude/skills/delegate/delegate.mjs review <wt> "$base" --level <nível> --card <cartões>`
Os detalhes de rodadas, nível e arquivos do parecer continuam abaixo. O `review` nunca roda em comando separado do `fetch` e não leva `GH_TOKEN` nem `GITHUB_TOKEN` no ambiente. A 2ª rodada repete `GH_TOKEN=$(gh auth token --user <conta>) git -C <wt> fetch origin main && base=$(git -C <wt> rev-parse origin/main) &&` antes do comando `review ... --previous <id-da-1ª>`. A revisão `--plan` segue o mesmo prefixo antes de `review <wt> "$base" --plan`.
O `--level` é obrigatório: sem a flag, vale o nível do `run` daquela worktree, e sem registro vale `alta`. Trabalho do Claude reservado não tem `run` do Codex, por isso a flag é obrigatória nele. Simples dá Sol low, média medium e alta high; outro valor que não `simples`, `media` ou `alta` é recusado. A 2ª rodada não baixa o nível da 1ª e só é aceita depois de uma 1ª com `CHANGES_REQUIRED`. A 2ª rodada é `review <worktree> "$base" --level <nível atual da tarefa> --card <cartões> --previous <id-da-1ª>`; o nível só sobe, e a ponte não desce abaixo do nível da 1ª. O Codex recebe os achados anteriores e só confere a correção. A 3ª é recusada pela ponte (`max review rounds`). Depois do teto, ou quando um gate muda o HEAD depois de uma aprovação, vale a conferência do delta do passo 6 (`review <worktree> --delta <id-anterior>`). O parecer sai em `<run>/review.json`, com `APPROVE` ou `CHANGES_REQUIRED` em `meta.status`; leia pelo `summary <id>`. Ambos os vereditos retornam código de saída 0; confira o veredito antes de prosseguir.

## Revisão geral do planejamento
No fim da sessão de decisão, use `delegate.mjs review <worktree> [base] --plan` para revisar em uma rodada o pacote de planejamento reunido em um único PR (Sol alto, função `plan-review`) e registre a aprovação como revisão final desse PR com `final-review: APPROVE codex <sha>`.

`CHANGES_REQUIRED`: corrija e rode `--previous <id>` (2ª e última rodada, incremental). Plano que muda de forma relevante depois do `APPROVE`: nova revisão `--plan` completa, sem `--previous`. Se a 2ª rodada terminar com pendência, o `tech-lead` decide numa chamada.

**Única revisão de desenho (V3).**
- É a revisão do plano que discute o desenho. Na implementação, a cruzada confere o PR contra o plano e não rediscute o desenho.
- Lacuna de desenho achada tarde vira emenda do plano, com dono, e suspende os PRs afetados.
- Plano que mexe em revisão, merge ou guard traz exemplos do que a regra libera e do que bloqueia. Eles são os casos de teste da regra e a base da cruzada.
- **Por exceção, o Astra:** quando o plano muda o processo da casa ou traz decisão alta difícil de reverter, a revisão do plano é do Astra, com o ok do Alify registrado no PR.
- **Sol alto e o Astra por exceção:** `review --plan` roda em Sol alto (função `plan-review`). O Astra só entra com `--astra --ok "<motivo>"`, com o ok do Alify. Nos repositórios do revisor automático descrito no contexto local, a revisão dele é a revisão geral.

## Mudou um agente, uma skill de design ou o CLAUDE.md?
Rode `node ~/.claude/skills/delegate/sync-codex.mjs` para o Codex receber a mudança. Ele gera também o `~/.codex/AGENTS.md`, com a instrução de ler a preferência de trabalho ao vivo em `~/.claude/memory/` (e uma cópia do índice como reserva) e de guardar fato de empresa, infra, contas ou projeto em `~/.claude/context/memory/`.

## Pausa e reversão
Em `valer`, numa execução com `--apply`, a fila pausa um repositório sozinha quando o CI da `main` quebra e, em repositório com `deploy: true`, quando o `release-verifier` publica `smoke: FAIL` ou quando o sinal `smoke:` não chega no tempo limite. O dono também pausa e retoma à mão, sempre com registro:

- `delegate.mjs queue <repo> --pause "<motivo>"` pausa o repositório inteiro. Vale em `aviso` e em `valer`, e funciona com a fila rodando: a execução relê a pausa antes de cada merge.
- `delegate.mjs queue <repo> --pause "<motivo>" --level simples` pausa só o nível simples. Enquanto durar, um PR simples só entra com `final-review: APPROVE` do `tech-lead` ou do Argos no HEAD.
- `delegate.mjs queue <repo> --resume "<evidência>"` retoma o repositório. Com `--level simples`, retoma só o nível. A evidência é o que prova a recuperação: o link do run verde, o commit da correção ou o PR do teste novo. A fila não confere a evidência: ela fica registrada para auditoria. A fila grava o motivo anterior e a evidência no estado e imprime `queue: <repo> RETOMADO ...`; o orquestrador copia essa linha para o `## Status` do plano.
- Um `smoke: FAIL` prevalece sobre um `smoke: PASS` posterior do mesmo SHA. Só o `--resume` da pausa causada por esse FAIL o reconhece: uma retomada por outro motivo, ou só do nível, não reconhece FAIL nenhum.
- A pausa manual fica no estado local desta máquina e só segura a fila: o guard e o merge à mão não a consultam sozinhos. Em outra máquina, repita o `--pause`, ou use o PR no mapa, que é a alavanca durável. O motivo e a evidência não aceitam quebra de linha nem outro caractere de controle.

Quem pausa: o Alify, ou o orquestrador sozinho quando um gatilho da tabela acontece (spec da V3, §10). Quem retoma: o dono do repositório.

| Gatilho | O que fazer | Dono |
|---|---|---|
| A política liberou um merge indevido | `queue <repo> --pause "<motivo>" --level simples`, na hora. O caso vira teste. Só então `--resume "<PR do teste>" --level simples`. | O orquestrador pausa e avisa o Alify. |
| Critical ou Important escapado, atribuível a um PR simples | PR no `skills/delegate/gravity-map.json` que sobe o piso do caminho para `media` nas `rules` do repositório, com a análise no corpo. | O orquestrador abre; o `tech-lead` revisa, porque é regra de merge. |
| Mais de 10% das simples subiram de nível em 14 dias | `delegate.mjs metrics` imprime a linha `gatilho: planner`. PR que aperta o critério de simples em `agents/planner.md`, com registro no `## Status` do plano. | O orquestrador. |
| CI da `main` quebrado, `smoke: FAIL` ou tempo limite do smoke | A fila pausa sozinha, em `valer` e com `--apply`. Depois da correção ou do rollback, `--resume "<evidência>"`. | O dono do repositório. |

**Volta a `aviso`.** Um PR que põe `mode: aviso` no repositório, no `gravity-map.json`, devolve o merge ao fluxo de `aviso`: o orquestrador faz o merge à mão, com a aprovação registrada no HEAD, e o guard só avisa o que a regra nova negaria. A fila deixa de fazer merge quando cada máquina roda `git fetch` no `~/.claude`. Enquanto esse PR não entra, `queue <repo> --pause "<motivo>"` segura a fila na hora. Num repositório do Argos, pause a fila antes do merge desse PR: o Argos lê o mapa da `main` na hora e volta a fazer merge enquanto a fila de uma máquina sem `git fetch` ainda está em `valer`.

## Medição
`delegate.mjs usage` mostra os limites do Codex e a contagem de decisões por fornecedor nos últimos 7 dias. Com `--claude`, mostra também os tokens do Claude por modelo e por tipo (`main:` é a sessão de orquestração; `sub:` são subagentes) e, em `byAgent`, os tokens dos subagentes por tipo de agente (`backend-engineer`, `cross-reviewer`; sem meta, `unknown`). Toda segunda-feira, a primeira sessão de execução posta na issue "Uso semanal" do Linear os quatro números, cada um com a conta que o gerou: tempo da issue aberta até o merge, com a espera por revisão separada; consumo por entrega (tokens da semana, por fornecedor, divididos pelos PRs mergeados); fração de deploys que pediram hotfix ou rollback; e achados que só a revisão sombra pegou, sem apontamento da revisão única. Linha de base (08 a 22/10/2026, 14 dias, cada mensagem contada uma vez): `main:opus` 75% do consumo do Claude (2,14 bi de cache lido), subagentes 25% (0,67 bi); Codex 41% em revisão.

`byAgent` inclui a contagem de subagentes e a mediana de cache lido por papel, e `topAgents` lista até cinco subagentes com mais cache lido na janela, com papel, descrição do despacho quando disponível, chamadas e cache lido.

**Registro por PR (coleta da V3).** O `review-record:` do passo 11 guarda, para cada PR:
- o nível de gravidade, o inicial e o final (`nivel-inicial` mantém o candidato a simples mesmo quando ele foi promovido);
  - o resultado da revisão única e as rodadas;
- o resultado da final;
  - `so-final`, os Critical e Important que só a revisão sombra achou e que a revisão única deixou passar;
- as chamadas por fornecedor.

Nos PRs simples e médios da V4, `so-final` mede os achados que a revisão sombra encontrou e a revisão única deixou passar. A agregação vem com `delegate.mjs metrics`.

## Comandos
`delegate.mjs integrate <worktree> [base] [--cmd "<comando>"]` junta o HEAD da branch com a base em uma worktree temporária, atualiza `origin/main` quando usada como base, roda a verificação indicada ou `npm test` e informa `PASS` ou `FAIL` com os dois SHAs.

## Logs
Cada execução fica em `%LOCALAPPDATA%/agent-runs/<id>/` no Windows e `~/.local/state/agent-runs/<id>/` no Linux (ou `AGENT_RUNS_DIR`): `card.md`, `prompt.md`, `install.txt` (quando há instalação), `events.jsonl`, `stderr.txt`, `final.json` ou `review.json`, `meta.json` (inclui `usage` com os tokens, `failReason`, `headSha` e `round` nas revisões).
