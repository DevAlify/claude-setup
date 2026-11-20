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
| review (cruzada) | outro fornecedor | pelo nível, até a Fase 2. Codex: `review --level <nível>`, com Sol low no simples, medium na média e high na alta. Claude: `cross-reviewer` Sonnet com `effort: medium` no simples e `high` na média e na alta | cross-reviewer |
| final-review | Claude | Opus, uma chamada | tech-lead (ou o revisor automático do contexto local, nos PRs que ele cobre) |
| security-review por leva | Claude | Sonnet | security-reviewer |

Se esta tabela e o `roles.json` divergirem, vale o `roles.json`. O `roles.json` descreve o time inteiro (modelo, esforço e agente de cada papel), em três tipos de função:
- **Executor codex** (frontend, backend, migration, devops, test, docs, ai, integration, mobile, performance, mechanical, mockup): a ponte roda o Codex, com plano B no Claude (`fallback`) e teto semanal (`maxWeekly`). As que têm fallback Claude entram na contagem da proporção dos últimos 7 dias; mockup e review ficam fora.
- **Executor claude com equivalente Codex** (campo `codex` com modelo e esforço: requirements, architect, plan, debug, security-review, seo-i18n-review, final-review): rodam no Claude. Para rodar no Codex, ponha `Executor: codex` no cartão: a ponte usa o modelo e o esforço do campo `codex` e o corpo do agente da função, com worktree, commit e verificação como em qualquer execução Codex. Essas execuções não entram na contagem da proporção.
- **Executor claude só Claude** (campo `claudeOnly` com o motivo: internet, navegador, rede ou banco): pesquisa, verificação, pentest e afins. `Executor: codex` nelas é recusado, sem criar worktree. Qualquer valor de `Executor:` diferente de `codex` também é recusado; sem o campo, função de executor Claude segue recusada pela ponte ("runs on claude, not codex").

## Transição para a V3 (fluxo por gravidade)
A V3 (`docs/superpowers/specs/2026-11-19-fluxo-por-gravidade-design.md`) entra em fases. Nesta fase (Fase 1):
- **`Gravidade:` e `Risco:` convivem no cartão.**
  - `Risco: alto` vale como alta, e `Risco: normal` como média, salvo quando o plano marcar simples.
  - O nível segue a §4 da spec: pior efeito, alcance e recuperação comprovada. Tamanho pede divisão, e na dúvida vale o nível maior.
  - Um ajuste direto, sem plano, é classificado do mesmo jeito: o orquestrador registra o nível com uma linha de motivo.
  - **O nível só sobe.** A revisão cruzada pode subir o nível de uma tarefa, e a contagem de rodadas continua. Tarefa que vira alta depois de implementada fica bloqueada até provar que o teste de aceitação falha na base e passa no HEAD (`test-engineer`), com o desvio do TDD registrado no PR.
- **Continuam as proteções e exceções de hoje:** a exceção do PR só de texto (passo 9) e a trava de segurança do último PR da leva (passo 10).
- **O `tech-lead` (ou o revisor automático, onde ele cobre) revisa todo merge, inclusive o simples.** O simples só fica sem ele na Fase 3, repositório por repositório.
- **PR em trânsito** segue a regra da sua abertura ou migra de forma explícita.

## Regras fixas
- Subagente Claude sempre com o agente da casa do cartão (`agent` no `roles.json`), nunca `general-purpose` no lugar dele.
- O orquestrador não lê código, diff, log nem `meta.json` inteiro. Resultado de execução vem de `node ~/.claude/skills/delegate/delegate.mjs summary <id>` (até 12 linhas).
- O Astra só roda em `mockup` e, por exceção com o ok do Alify, como revisor do plano (seção "Revisão geral do planejamento"). No Plus, são de 5 a 45 mensagens por 5 horas.
- Revisão cruzada sempre do outro fornecedor, com **teto pelo nível**: no simples, 1 rodada e 1 conferência; na média e na alta, 2 rodadas (a 2ª incremental). **Nunca se reabre ciclo:** depois do teto, vale o passo 6.
- Higgsfield (vídeo ou imagem para mockup animado) roda pelo MCP do Claude: consulte o saldo (`balance`) e informe o custo antes de cada geração. Por padrão, o mockup é HTML com animação de scroll, sem Higgsfield.
- Nada de segredo no cartão. Processos só morrem pelo `pid` do `meta.json`.
- **Uma lente por revisor (V3):** cada revisão responde à pergunta da sua lente (tabela da §6 da spec).
  - A cruzada responde se concorda, se algo vai quebrar e se o PR cumpre o cartão e o plano.
  - O `tech-lead` responde pela integração e decide a média e a alta.
  - A segurança olha a exposição no uso, e o auditor de dependências olha o pacote.
  - Aceite e UX olham a tela.
  - **Achado fora da lente:** Critical ou Important demonstrável vai com a evidência ao dono da lente, que decide uma vez. O achado fica visível até a decisão.
- **WIP e "puxar antes de empurrar" (V3):**
  - até 5 tarefas em andamento, com no máximo 2 implementações simultâneas por fornecedor;
  - revisão pendente e fila de merge vêm antes de um despacho novo;
  - a onda deixa de ser lote: a sessão puxa a próxima tarefa pronta;
  - o orquestrador é dono do pedido da abertura até o deploy verificado, e cada espera registra o dono, a próxima ação e desde quando (no `## Status` e no Linear).
- **Divisão da implementação:** `_routing.share` em `roles.json` começa em 40% Claude e 60% Codex. Para funções com fallback Claude, a ponte decide nesta ordem: `Requer:` preenchido envia ao Claude; teto semanal do Codex atingido usa o fallback; teto de tokens do Claude atingido mantém no Codex; por fim, a proporção envia ao Claude se sua fração estiver abaixo da configurada. Sem decisões nos últimos 7 dias, a primeira vai ao Codex.
  - `Requer:` é opcional: `mcp`, `internet`, `navegador`, separados por vírgula. Qualquer valor preenchido tem precedência sobre proporção e tetos.
  - `_routing.claudeWeeklyTokenCap` fica `null` (desligado) até a linha de base definir o número. Quando numérico, compara o total de tokens de saída do Claude nos últimos 7 dias, somado em todos os modelos e tipos; total maior ou igual ao teto mantém a tarefa no Codex, salvo as duas regras anteriores.
  - A proporção conta decisões de toda função de executor Codex com plano B no Claude (`frontend`, `backend`, `mechanical`, `migration`, `devops`, `test`, `ai`, `integration`, `mobile`, `performance`, `docs`) nos últimos 7 dias: execuções do Codex e reservas para o Claude, inclusive por requisito ou teto. `reserved` não cria worktree nem chama o Codex; o orquestrador abre o subagente Claude indicado em `routedTo`.
  - **Mesma tarefa, mesmo fornecedor.** Os cartões de uma tarefa, e as tarefas que disputam o mesmo arquivo, vão em série, com `Base:` na branch do anterior, e passam pela ponte como qualquer cartão. Requisitos e tetos valem mais que repetir o fornecedor.
    - Se o anterior rodou no Codex e a ponte devolver `reserved` só por proporção (nenhum teto atingido), redespache com `DELEGATE_IGNORE_RESERVE=1`, o motivo "mesma tarefa de <id>" e o aviso ao Alify.
    - **Autoria mista:** se o teto ou a reserva trocar o fornecedor no meio da tarefa, o PR é no mínimo média, e cada parte é revisada pelo fornecedor que não a escreveu.
    - **Registro de autoria:** a autoria de cada commit vem do registro da ponte (`executor` e `routedTo` no `meta.json` de cada cartão) e vai no corpo do PR, uma linha por commit (`<sha> <fornecedor>`). Num PR misto, cada parte tem a sua cruzada registrada no PR.
- **Reserva de revisão (decisão do Alify, 05/10/2026, A + C; plano B sem Opus desde 21/10/2026).**
  - **Uma coleta por onda:** a saída de `node ~/.claude/skills/delegate/delegate.mjs usage --claude` que a skill `start` mostra (inclui os limites do Codex) vale para a onda inteira; a ponte confere o uso sozinha a cada despacho. Rode de novo só se a capacidade mudar no meio (`rate_limited`, `waiting` ou `reserved` por teto).
  - **Teto semanal por função:** mockup 40%, frontend/backend 70%, mechanical 85%. Revisão sempre liberada.
  - **Plano B ordenado, nunca em Opus:** mockup vai para Sol medium até 70% e depois para `wait` (fica na fila até o reinício semanal; `waiting` na saída); frontend/backend vão para Claude Sonnet com o mesmo agente (`reserved`); mechanical vai para Claude Haiku. `DELEGATE_IGNORE_RESERVE=1` força o papel original, ignorando proporção e tetos, mas preservando `Requer:`, só com motivo explícito e aviso ao Alify.
  - **Limite zerado no meio da onda:** o Claude segue desenvolvendo e a revisão cruzada vira pendência no Linear ("revisão Codex pendente"). Nada entra em `main` sem a revisão cruzada aprovada.

## Fluxo

Antes do cartão: bug passa primeiro pelo `debugger`, que devolve a causa raiz provada e a correção mínima sugerida; o cartão de correção leva a causa raiz e a correção sugerida no `Objetivo` e inclui o teste que falha que o `debugger` devolveu no Retorno (caminho e conteúdo, ou os passos exatos). A worktree do cartão nasce da base e não herda nada da branch de depuração, que você descarta (`git worktree remove`) depois de copiar o diagnóstico e o teste para o cartão. Demanda nova sem critérios de aceite verificáveis volta para o `requirements-analyst`.

1. **Cartão.** Quando o plano aprovado traz o bloco da tarefa (o `planner` escreve um por tarefa), monte o cartão a partir dele sem reescrever o conteúdo: passe os rótulos `- **Campo:**` para o formato `Campo:` de `~/.claude/skills/delegate/card-template.md`, complete `Issue` e `Spec/plano` pelo cabeçalho do plano e `Repositório` e `Base` pela sessão, e confira os campos obrigatórios antes do despacho. Sem bloco no plano, copie o template e preencha todos os campos. `Repositório` é o caminho absoluto. `Gravidade:` segue a seção "Transição para a V3", com `Risco:` ao lado. Toda tarefa alta, inclusive a promovida e o ajuste direto alto, usa `Risco: alto` e passa pelo gate de segurança do passo 6a. A `Verificação` roda fora da sandbox, depois do commit, na worktree, e precisa funcionar em cmd e em bash. O timeout é de 10 minutos; `DELEGATE_SKIP_VERIFY=1` pula essa etapa. Sem novo commit, a ponte não roda a Verificação. Antes do Codex, a ponte instala as dependências npm com `npm ci` na worktree, fora da sandbox e com rede, se houver `package-lock.json` e não houver `node_modules`. A saída fica em `<run>/install.txt`; `DELEGATE_SKIP_INSTALL=1` pula a instalação. Um cartão descreve uma mudança lógica e gera um commit.

**Uma tarefa é uma entrega e um PR.**
- Os cartões da tarefa são encadeados: cada um parte da branch do anterior (`Base: agent/<id-do-cartão-anterior>`). O mesmo fornecedor, dono da tarefa, faz todos.
- Ficam juntos os cartões que compartilham o aceite e se desfazem juntos.
- Expandir e contrair banco seguem em PRs separados.
2. **Linear.** Mova a issue para "In Progress".
3. **Despachar em background:** `node ~/.claude/skills/delegate/delegate.mjs run <card.md>` com `run_in_background`. No máximo duas implementações simultâneas de cada lado (Codex e Claude). Os cartões de uma tarefa vão em série, cada um depois do anterior; tarefas diferentes vão em paralelo. Você é avisado quando termina; não faça polling.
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
5a. **Documentação, antes da revisão.** Quando a mudança pedir, abra o `docs-writer` (Haiku) na worktree do último cartão da tarefa. Os casos são: nome público novo ou removido, variável de ambiente, comando, decisão de arquitetura, ou repositório com `CHANGELOG.md`.
   - Ele faz um commit `docs:` próprio, antes da revisão cruzada (passo 6), para que uma revisão cubra tudo.
   - Commit depois da aprovação invalida o `final-review`.
6. **Revisão cruzada (teto pelo nível, sem ciclo reaberto).** Roda uma vez por tarefa, sobre a branch do último cartão, que traz todos os commits.
   - A base da revisão é a base da tarefa (a `Base:` do primeiro cartão), nunca a branch do cartão anterior.
   - Num PR misto, cada fornecedor revisa os commits do outro, pelo registro de autoria.
   - O revisor recebe todos os cartões da tarefa, com os commits de cada um, e confere cada parte pelos critérios e arquivos permitidos do cartão dela.
     - Até a Task 13 (`--card`), a revisão do Codex sobre uma tarefa do Claude com mais de um cartão roda pela conferência só leitura (abaixo), com todos os cartões no brief.
     - Tarefa de um cartão segue pela ponte.
   - Para código do Codex, abra um subagente Claude com `subagent_type: cross-reviewer`, apontando para todos os cartões, a worktree, o diff `git -C <worktree> diff <base-resolvida>` e o histórico `git -C <worktree> log <base-resolvida>..HEAD`. O retorno segue `review.schema.json`.
   - `APPROVE` libera o passo 7.
   - `CHANGES_REQUIRED` exige correção via `resume` e uma conferência incremental: passe ao revisor os achados e o SHA revisado, e peça que confira só esses achados e o diff da correção.
   - **Força pelo nível, até a Fase 2:**
     - Codex revisando: `review --level <nível da tarefa>` (`simples`, `media` ou `alta`), que dá Sol low, medium ou high.
     - Claude revisando: `effort: medium` no simples e `high` na média e na alta.
     - Na alta, a cruzada exige também a evidência do pior modo de falha indicado no cartão e a prova de aceitação.
   - **Teto:** no simples, 1 rodada e essa conferência; na média e na alta, 2 rodadas (a 2ª é a conferência).
   - **Depois do teto, nunca um ciclo novo.** Critical ou Important ainda demonstrado (teste que falha ou passos exatos) é corrigido na mesma branch.
     - No simples, a tarefa sobe para média (a contagem continua) e o `tech-lead` decide.
     - Na média e na alta, quem confere a correção é o fornecedor oposto ao autor dela.
     - Correção do Codex: o `tech-lead` confere e decide na mesma chamada.
     - Correção do Claude: o Codex confere o delta pela conferência do delta (abaixo), em Sol alto, com o parecer reprovado e a reprodução de cada achado. O `tech-lead` assina a decisão usando esse parecer.
     - Registre no PR, por SHA, quem conferiu o delta e quem decidiu.
   - **Conferência do delta (só leitura).** Vale depois do teto e sempre que um gate muda o HEAD depois de uma aprovação, inclusive depois de um `APPROVE`, porque a ponte só aceita `--previous` depois de `CHANGES_REQUIRED`.
     - Quem confere é o fornecedor oposto ao autor do delta. Pelo Codex, o comando é `node ~/.claude/skills/delegate/delegate.mjs review <worktree> --delta <id-anterior>`: ele aceita um parecer `APPROVE` ou `CHANGES_REQUIRED`, roda em Sol alto e só leitura, e o resultado vale para o SHA novo, sem contar rodada nova. `--delta` recebe o id de uma revisão regular (`review` ou `--previous`), nunca o de outra conferência do delta, porque a ponte recusa delta de delta. Se o parecer anterior já for um delta e o HEAD mudou de novo, o fornecedor oposto ao autor da mudança faz uma conferência manual só leitura (`codex exec ... -s read-only`, com o brief restrito ao novo delta); o parecer é registrado para o HEAD atual antes do PR, e o `tech-lead` decide na revisão final.
     - Sem a ponte, e até a Task 13 na conferência de tarefa com vários cartões (sem id anterior para `--delta`, e o prompt da ponte não leva os cartões), o recurso manual é `codex exec -m gpt-6.2-sol -c model_reasoning_effort=high -s read-only -C <worktree> -`, com o brief na entrada padrão. Nessa 1ª revisão manual, o brief traz a base resolvida do primeiro cartão, `git diff <base>..HEAD`, `git log <base>..HEAD` e todos os cartões; parecer e SHA anteriores só entram quando existem. Registre a linha no PR.
     - O brief traz o último parecer (aprovado ou reprovado), a reprodução de cada achado quando houver, `git diff <SHA-anterior>..HEAD` e os cartões. Ele pede um resultado por achado e um veredito para o HEAD.
     - **Pelo Claude:** `cross-reviewer` com o SHA anterior, o parecer e o delta.
   - **Achado que continua demonstrável depois disso:** `BLOCKED` no `## Status` e no Linear, com a evidência e o dono. Se o PR já estiver aberto, ponha a label `no-automerge` **antes** de comentar os achados.
   - O resto: registre os achados abertos no PR e deixe a revisão final decidir.
6a. **Gates com gatilho, na worktree, antes do PR.** Cada um só roda quando a condição existe, em paralelo quando houver mais de um, e trabalha na worktree: o dispatch traz o caminho dela, o SHA e a base resolvida (`git -C <worktree> diff <base>`); o PR ainda não existe. Tarefa com tela ou fluxo de usuário passa pelo `acceptance-tester` (cada critério de aceite conferido na aplicação rodando); mudança visível passa pelo `ux-reviewer`, depois do aceite, recebendo a pasta de evidência que o `acceptance-tester` gravou (uma passada de navegador por tela); diff que altera `package.json` ou o lockfile passa pelo `dependency-auditor`; tarefa alta (`Risco: alto`, pelo maior nível entre o declarado, o piso dos caminhos e o efeito conjunto) passa pelo `security-reviewer` (Sonnet), que por isso vem antes da revisão final. `CHANGES_REQUIRED` ou critério com `FAIL` volta ao implementador via `resume`, com teto próprio, separado do teto da cruzada: cada gate tem uma passada e uma conferência da correção na sua lente; o que ficar aberto vai no corpo do PR. `BLOCK` do `security-reviewer` segura o PR: ele não abre, os achados voltam ao implementador via `resume` (no teto do gate) e o PR só segue com nova revisão de segurança em `APPROVE` ou `APPROVE_WITH_NOTES`; Critical ou Important que sobrar vira issue no Linear e vai ao Alify. Se um gate gerar commit de correção depois da cruzada, esse delta passa pela conferência do delta (passo 6) antes do PR, preservando a contagem. A cruzada tem de cobrir o HEAD publicado.
7. **PR.** Use a conta do dono do repositório sem trocar a conta ativa do `gh`: prefixe os comandos com `GH_TOKEN=$(gh auth token --user <conta>)`, com a conta do dono tirada de `accounts` em `~/.claude/context/config.json`. Antes de publicar, confira que a última aprovação da cruzada é do HEAD atual. Dê push na branch do último cartão da tarefa (`agent/<id>`), que traz todos os commits, e abra o PR com `gh pr create`, terminando o corpo com a linha de atribuição da sessão. Achados abertos da revisão cruzada vão no corpo. Todo PR elegível ao merge automático abre com a label `no-automerge`: o revisor automático revisa com ela, e ela só sai pelo passo 11. PR cuja branch parte da branch de outro PR abre mirando essa branch, com a label `no-automerge` (o revisor automático não pode mergeá-lo nessa base); antes do merge, depois do merge do PR de que depende, mire a `main` (`gh pr edit <n> --base main`), rode o passo 8a de novo e peça a revisão final sobre a nova base; a label só sai pelas condições do passo 11.
8. **Linear.** Mova a issue para "In Review" e comente com o link do PR e a linha `summary:` do resumo.
8a. **Integração, antes da revisão final.** Rode `GH_TOKEN=$(gh auth token --user <conta>) node ~/.claude/skills/delegate/delegate.mjs integrate <worktree> origin/main --cmd "<Verificação do cartão>"` (a conta do dono do repositório, de `accounts` no contexto local) (ele atualiza a `origin/main` com `git fetch` antes de juntar) e comente no PR a linha que ele imprime (`integrate: PASS head=<sha> base=<sha>`). `FAIL` volta ao implementador via `resume`. Verificação que só roda no CI (suíte que pede banco): rode o que roda localmente (typecheck, lint, testes sem banco) e comente `integrate: PASS parcial head=<sha> base=<sha> sem: <itens>`; o PR fica com `no-automerge` e a revisão final decide com essa lista à vista. Nos repositórios do revisor automático, rode o `integrate` antes de abrir o PR (passo 7); enquanto o CI estiver parado, o PR abre com `no-automerge` e segue o fluxo manual.
9. **Revisão final (`tech-lead` ou revisor automático).** Ela aprova; o merge é o passo 11 (o último PR da leva espera antes pela segurança, passo 10).
   - Padrão: agente `tech-lead` (Opus), uma chamada, recebendo os achados da cruzada (e o comentário do revisor automático, se houver). Aprovada, registre a aprovação no PR com a linha que o `tech-lead` devolve: `gh pr comment <n> --body "final-review: APPROVE tech-lead <sha>"`, com o SHA do último commit do PR. Sem esse comentário, o hook de merge nega o passo 11. Commit novo depois da aprovação pede revisão e comentário novos.
   - Revisor automático: se o contexto local (`~/.claude/context/CONTEXT.md`) descrever um bot que revisa e mergeia PR `feat/*` (código do Claude) numa org, ele faz a revisão final desses PRs; não chame o `tech-lead`. Até a Task 18, o merge desses PRs é manual (abaixo e passo 11). Se ele recusar (ex.: por tamanho), use `delegate.mjs review` como revisão final e registre no PR qual revisão aprovou antes do passo 11.
     - **Até a Task 18**, o Argos não publica a linha `final-review` e não retoma um SHA que a label `no-automerge` bloqueou.
     - Com o veredito de aprovação dele para o HEAD, o orquestrador registra `final-review: APPROVE argos <sha>`, citando o comentário do Argos, e faz o merge à mão no passo 11.
   - PR só de texto pequeno (só arquivos `.md`, até 20 linhas alteradas, somando adicionadas e removidas em `git diff --numstat origin/main...HEAD`, nenhum código e nenhuma regra de revisão ou merge; fica fora o PR que toca `CLAUDE.md`, `AGENTS.md`, `skills/delegate/`, `agents/` ou `hooks/`, e o PR que o revisor automático cobre, onde a revisão dele é a final): um `APPROVE` já na 1ª rodada do `delegate.mjs review <worktree> origin/main --level <nível da tarefa>` vale como revisão final, sem `tech-lead`, se o `headSha` aprovado for o HEAD do PR e a worktree estava limpa durante a revisão (`git status --porcelain` vazio antes e depois), porque a ponte revisa também alteração local. Registre `final-review: APPROVE codex <sha>` só no passo 11, logo antes do merge, depois do `integrate` em `PASS` completo para o par atual. `CHANGES_REQUIRED` na 1ª rodada, commit novo, outro diff contra a `main`, `PASS parcial` ou CI parado levam à revisão final padrão.
   - Sem revisão aprovada, não sai merge.
10. **Segurança por leva.** A de `Risco: alto` já rodou no passo 6a. **Antes do último merge:** o último PR da leva (épico ou plano) é aberto com a label `no-automerge`, que segura o merge automático do revisor automático, quando houver. Com o resto da leva já integrado, abra `subagent_type: security-reviewer` (Sonnet) na branch desse PR. `APPROVE` ou `APPROVE_WITH_NOTES`: as notas viram issues no Linear e o PR segue para o passo 11. `BLOCK`: o último PR fica parado, a label continua e os achados viram issues no Linear; Critical em código já integrado vira hotfix prioritário. Se esse último PR também tem `Risco: alto` e o resto da leva já está integrado quando ele chega ao passo 6a, um só despacho do `security-reviewer` pode cobrir os dois gates: passe os dois intervalos, o da tarefa (`<base>..<SHA da tarefa>`) e o da leva integrada (do SHA da `main` anterior ao primeiro PR da leva até o SHA atual da `main`, que contém os PRs já integrados). O parecer vale para os dois gates só se confirmar a cobertura dos dois intervalos; o `BLOCK` continua segurando o PR antes de abrir, e SHA ou base que mudem depois pedem a revisão de novo.
11. **Merge.** Antes, rode `git -C <worktree> fetch origin` e confira a linha `integrate:`: se a `origin/main` atual não for a base dela ou o HEAD do PR mudou, rode o passo 8a de novo. **A `no-automerge` só sai quando nenhuma pendência resta:** o PR mira a `main`; o `integrate` vale para o par atual; a revisão final aprovou esse par (o `final-review: APPROVE`, ou, onde o revisor automático é a revisão final, o veredito dele para o HEAD, publicado com a label ainda ativa; com `PASS parcial`, ela decidiu sobre a lista do que ficou de fora); a segurança da leva aprovou, se é o último PR; e não há `BLOCKED`. Com `PASS parcial` ou CI parado, o merge é manual e a label sai imediatamente antes do `gh pr merge`, porque o guard nega o merge com ela. Nos outros casos, o Claude faz o merge à mão assim que a revisão final aprova. Nos PRs do revisor automático, isso vale até a Task 18, porque o Argos não retoma um SHA que a label bloqueou. Logo antes do `gh pr merge`, comente no PR a linha de registro (coleta da V3, seção "Medição"): `review-record: nivel-inicial=<simples|media|alta> nivel=<simples|media|alta> cruzada=<APPROVE|CHANGES_REQUIRED> rodadas=<n> final=<APPROVE|CHANGES_REQUIRED|dispensada> so-final=<n> chamadas=codex:<n>,claude:<n>`. Use `final=dispensada` só quando não houve revisor final separado: na exceção do PR de texto, em que a final é o `APPROVE` do Codex na cruzada, e, na Fase 3, no simples. No merge pelo revisor automático, a ordem é esta:
- o PR abriu com a `no-automerge` (passo 7);
- o revisor automático revisa com a label e publica o veredito para o HEAD;
- o orquestrador registra `final-review: APPROVE argos <sha>`, citando esse veredito (passo 9);
- o orquestrador comenta o `review-record:` com esse `final=`;
- no último PR da leva, o orquestrador cumpre a segurança;
- só então ele tira a label e faz o merge à mão, porque o Argos não retoma um SHA que a label bloqueou (até a Task 18).

Sempre com merge commit (`gh pr merge <n> --merge`), nunca squash.
12. **Limpeza** depois do merge: `git worktree remove <worktree>`. Atualize `## Status` do plano e o Linear antes de encerrar a sessão.

13. **Pós-deploy.** Em repositório com deploy no merge, abra o `release-verifier` (Haiku) depois do merge: ele confere o health check, roda o smoke de um fluxo crítico e comenta o resultado na issue do Linear.

## Código feito pelo Claude
Para revisar com o Codex o que um subagente Claude fez: `node ~/.claude/skills/delegate/delegate.mjs review <worktree> [base] --level <simples|media|alta>` em background. O `--level` é obrigatório: sem a flag, vale o nível do `run` daquela worktree, e sem registro vale `alta`. Trabalho do Claude reservado não tem `run` do Codex, por isso a flag é obrigatória nele. Simples dá Sol low, média medium e alta high; outro valor que não `simples`, `media` ou `alta` é recusado. A 2ª rodada não baixa o nível da 1ª e só é aceita depois de uma 1ª com `CHANGES_REQUIRED`. A 2ª rodada é `review <worktree> [base] --level <nível atual da tarefa> --previous <id-da-1ª>`; o nível só sobe, e a ponte não desce abaixo do nível da 1ª. O Codex recebe os achados anteriores e só confere a correção. A 3ª é recusada pela ponte (`max review rounds`). Depois do teto, ou quando um gate muda o HEAD depois de uma aprovação, vale a conferência do delta do passo 6 (`review <worktree> --delta <id-anterior>`). O parecer sai em `<run>/review.json`, com `APPROVE` ou `CHANGES_REQUIRED` em `meta.status`; leia pelo `summary <id>`. Ambos os vereditos retornam código de saída 0; confira o veredito antes de prosseguir.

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

## Medição
`delegate.mjs usage` mostra os limites do Codex, a proporção configurada e a contagem de decisões de implementação dos últimos 7 dias por fornecedor (`codex`, `claude`). Com `--claude`, mostra também os tokens do Claude por modelo e por tipo (`main:` é a sessão de orquestração; `sub:` são subagentes) e, em `byAgent`, os tokens dos subagentes por tipo de agente (`backend-engineer`, `cross-reviewer`; sem meta, `unknown`). Toda segunda-feira, a primeira sessão de execução posta na issue "Uso semanal" do Linear os quatro números, cada um com a conta que o gerou: tempo da issue aberta até o merge, com a espera por revisão separada; consumo por entrega (tokens da semana, por fornecedor, divididos pelos PRs mergeados); fração de deploys que pediram hotfix ou rollback; e achados que só a revisão final pegou (os que a cruzada não tinha apontado). Linha de base (08 a 22/10/2026, 14 dias, cada mensagem contada uma vez): `main:opus` 75% do consumo do Claude (2,14 bi de cache lido), subagentes 25% (0,67 bi); Codex 41% em revisão.

`byAgent` inclui a contagem de subagentes e a mediana de cache lido por papel, e `topAgents` lista até cinco subagentes com mais cache lido na janela, com papel, descrição do despacho quando disponível, chamadas e cache lido.

**Registro por PR (coleta da V3).** O `review-record:` do passo 11 guarda, para cada PR:
- o nível de gravidade, o inicial e o final (`nivel-inicial` mantém o candidato a simples mesmo quando ele foi promovido);
- o resultado da cruzada e as rodadas;
- o resultado da final;
- `so-final`, os Critical e Important que só o `tech-lead` achou, sem a cruzada ter apontado;
- as chamadas por fornecedor.

Nos PRs simples, enquanto o `tech-lead` ainda revisa todo merge (Fase 1), `so-final` é o teste natural de que o simples aguenta ficar só com a cruzada (spec `docs/superpowers/specs/2026-11-19-fluxo-por-gravidade-design.md`, §10). A agregação vem com `delegate.mjs metrics`, na Fase 2.

## Comandos
`delegate.mjs integrate <worktree> [base] [--cmd "<comando>"]` junta o HEAD da branch com a base em uma worktree temporária, atualiza `origin/main` quando usada como base, roda a verificação indicada ou `npm test` e informa `PASS` ou `FAIL` com os dois SHAs.

## Logs
Cada execução fica em `%LOCALAPPDATA%/agent-runs/<id>/` no Windows e `~/.local/state/agent-runs/<id>/` no Linux (ou `AGENT_RUNS_DIR`): `card.md`, `prompt.md`, `install.txt` (quando há instalação), `events.jsonl`, `stderr.txt`, `final.json` ou `review.json`, `meta.json` (inclui `usage` com os tokens, `failReason`, `headSha` e `round` nas revisões).
