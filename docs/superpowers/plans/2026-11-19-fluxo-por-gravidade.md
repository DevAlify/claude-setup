# V3, fluxo por gravidade: plano de implementação

> **Para quem executa:** use a skill `delegate` (cartões, ponte, revisão cruzada, `integrate`, revisão final, merge). Acompanhe os passos pelas caixas `- [ ]`.

**Objetivo:** instalar a V3. A força da revisão passa a seguir a gravidade da tarefa (simples, média, alta), cada revisor fica com uma lente, uma tarefa vira um PR, nenhum ciclo de revisão é reaberto, e a fila faz o merge quando as condições do nível estão cumpridas.

**Arquitetura:** três ondas.
- **Onda 1 (Fase 1):** muda o texto das regras (CLAUDE.md, skills e agentes) dentro do que a ponte de hoje já cumpre.
- **Onda 2 (Fase 2):** cria o código que garante a regra. São o nível na ponte, o mapa de piso, a política de merge compartilhada pelo guard e pela fila, a fila em simulação, a medição, a pausa e reversão e a mudança no Argos.
- **Onda 3 (Fase 3):** ativa repositório por repositório, conforme o critério.

**Stack:** Node 24 (ESM, `node:test`), Markdown, `gh`, `git`, Codex CLI.

**Spec:** `docs/superpowers/specs/2026-11-19-fluxo-por-gravidade-design.md` (v3, aprovada pelo Alify em 19/11/2026). **Execução autorizada pelo Alify em 19/11/2026** ("pode seguir com o plano"; "quero a nova versão instalada").

## Restrições globais
- Commit atômico, em inglês, no formato Conventional Commits. `git add` pelo nome do arquivo. Merge com merge commit.
- Código com TDD. Tarefa de nível alto começa pelo teste de aceitação que falha (`test-engineer`).
- Verificação de toda tarefa deste repositório: `node --test "skills/delegate/test/*.test.mjs" "hooks/test/*.test.mjs"`.
- **Nível de cada cartão:** o maior entre o efeito da mudança e o piso por caminho (spec §4). Tudo que toca `skills/delegate/`, `hooks/` ou regra de revisão e merge é alto.
- **Regra de transição** (spec §11), valendo em toda a Onda 1:
  - `Risco:` e `Gravidade:` convivem;
  - a exceção do PR só de texto e a trava de segurança do último PR da leva continuam;
  - o `tech-lead` revisa todo merge.
- Depois de cada merge que mude agentes, skills, CLAUDE.md ou o índice da memória: `node ~/.claude/skills/delegate/sync-codex.mjs`.
- No Windows, o Codex edita texto com acento por apply_patch.

## Coleta antes da Onda 1
A spec §10 pede que a coleta comece antes da Fase 1. O que já está coletado e de onde vem cada dado:

| Dado da §10 | Fonte | Dono |
|---|---|---|
| Tempo por PR (1º commit ao merge, abertura ao merge), por repositório | `research/.../linha-de-base.md`, já medido (05 a 19/11, três orgs) | Claude (feito) |
| Revisões, rodadas, ciclos reabertos, tokens de revisão | `research/.../dados-revisao.md` (meta.json da ponte, 14 dias) | Claude (feito) |
| Nível inicial e final, cruzada, final, `so-final`, chamadas, por PR | comentário `review-record:` a partir do primeiro PR da Onda 1 (Task 1) | orquestrador, a cada merge |
| Tempo por pedido, espera por revisão e por merge, idade dos abertos, tokens por entrega, escapes vinculados | agregados pela Task 16, sobre GitHub, Linear e `meta.json`, valendo também para trás | Task 16 |

## Onda 1: regras em texto (Fase 1)
Um PR (`feat/v3-fase-1`), um commit por tarefa, na ordem abaixo, no repositório `~/.claude`. O nível do PR é alto.

### Task 1: registro de revisão por PR
- **Função:** docs
- **Gravidade:** alta (passo de merge da skill `delegate`).
- **Objetivo:** antes do merge, o orquestrador comenta uma linha `review-record:` no PR.
- **Arquivos permitidos:** `skills/delegate/SKILL.md`
- **Verificação:** `grep -n "review-record:" skills/delegate/SKILL.md` e a suíte.
- **Critérios de aceite:**
  1. O formato é `review-record: nivel-inicial=<n> nivel=<n> cruzada=<V> rodadas=<n> final=<V|dispensada> so-final=<n> chamadas=codex:<n>,claude:<n>`. O `nivel-inicial` guarda o candidato a simples mesmo quando ele foi promovido.
  2. A seção "Medição" explica o `so-final` e o teste natural da §10.

### Task 2: níveis de gravidade ao lado do Risco
- **Função:** docs
- **Gravidade:** alta (piso de `skills/delegate/`).
- **Objetivo:** cartão e plano declaram `Gravidade:` com motivo, e no simples as três respostas, mantendo `Risco:`. A skill ganha a regra de transição e a regra de promoção tardia.
- **Arquivos permitidos:** `skills/delegate/card-template.md`, `agents/planner.md`, `skills/delegate/SKILL.md`
- **Verificação:** `grep -n "Gravidade:" skills/delegate/card-template.md agents/planner.md` e a suíte.
- **Critérios de aceite:**
  1. O template e o `planner` seguem a spec §4 (pior efeito, alcance, recuperação, piso por caminho, fronteira simples × média).
  2. A seção "Transição para a V3" reproduz a §11 e diz que um ajuste direto é classificado como qualquer tarefa.
  3. Tarefa que vira alta depois de implementada fica bloqueada até provar que o teste de aceitação falha na base e passa no HEAD, com o desvio do TDD registrado.

### Task 3: tarefa como PR, com cartões encadeados
- **Função:** docs
- **Gravidade:** alta (unidade de revisão e PR).
- **Objetivo:** uma tarefa vira um PR, com cartões encadeados pela `Base:` e feitos pelo mesmo fornecedor. A cruzada roda uma vez, na última branch, e a documentação entra antes dela. Autoria mista torna o PR no mínimo média.
- **Arquivos permitidos:** `skills/delegate/SKILL.md`
- **Verificação:** `grep -n -e "Base: agent/" -e "Autoria mista" skills/delegate/SKILL.md` e a suíte.
- **Critérios de aceite:**
  1. A autoria de cada commit vem do registro da ponte (`executor` e `routedTo` do `meta.json` de cada cartão) e vai no corpo do PR, numa linha por commit (`<sha> <fornecedor>`).
  2. Num PR misto, cada parte tem a revisão cruzada do outro fornecedor registrada, com a evidência no HEAD.

### Task 4: WIP, puxar antes de empurrar e dono da espera
- **Função:** docs
- **Gravidade:** alta (piso de `skills/delegate/`).
- **Objetivo:**
  - até 5 tarefas em andamento, com no máximo 2 implementações por fornecedor;
  - revisão e merge pendentes vêm antes de um despacho novo;
  - a onda deixa de ser lote;
  - cada espera registra dono, próxima ação e desde quando.
- **Arquivos permitidos:** `skills/delegate/SKILL.md`, `CLAUDE.md`
- **Verificação:** `grep -n -e "WIP" -e "Puxar" skills/delegate/SKILL.md` e a suíte.
- **Critérios de aceite:** as "Regras fixas" trazem a regra, e a linha "Uma onda por sessão" do CLAUDE.md vira fluxo contínuo.

### Task 5: teto sem ciclo reaberto e autoridade depois do teto
- **Função:** docs
- **Gravidade:** alta (quem encerra uma reprovação).
- **Objetivo:** aplicar a spec §7.2 e §7.3 com o que a ponte de hoje aceita.
  - O teto é de 1 rodada mais 1 conferência no simples, e de 2 rodadas na média e na alta.
  - Depois do teto, a correção fica na mesma branch, e o simples sobe para média, preservando a contagem.
  - Correção do Codex: o `tech-lead` confere e decide.
  - Correção do Claude: o Codex confere só o delta. Como a ponte recusa um 3º `--previous`, o comando é `review <worktree> <SHA-reprovado> --risk alto` (Sol médio até a Task 12). O `tech-lead` recebe os achados anteriores e esse parecer, e assina.
  - O registro é por SHA: quem conferiu e quem decidiu. O que continuar demonstrável vira `BLOCKED`, sem ciclo novo.
- **Arquivos permitidos:** `skills/delegate/SKILL.md`, `agents/tech-lead.md`, `agents/cross-reviewer.md`, `CLAUDE.md`
- **Verificação:** `grep -n "ciclo" skills/delegate/SKILL.md CLAUDE.md` (nenhuma frase manda reabrir o ciclo) e a suíte.
- **Critérios de aceite:** o passo 6, a seção "Código feito pelo Claude", o `tech-lead.md` (caso "correção depois do teto") e o CLAUDE.md seguem o que está acima.

### Task 6: força da cruzada por nível
- **Função:** docs
- **Gravidade:** alta (piso de `skills/delegate/`).
- **Objetivo:** aplicar a spec §7.1 até a Fase 2.
  - Codex revisando: simples usa `review` sem `--risk`; média e alta usam `--risk alto`.
  - Claude revisando: `cross-reviewer` com `effort: medium` no simples e `high` na média e na alta.
  - Na alta, a cruzada exige a evidência do pior modo de falha e a prova de aceitação.
- **Arquivos permitidos:** `skills/delegate/SKILL.md`, `agents/cross-reviewer.md`
- **Verificação:** `grep -n -e "effort" -e "--risk alto" skills/delegate/SKILL.md` e a suíte.
- **Critérios de aceite:** a tabela de funções e o passo 6 trazem esse mapeamento, marcado "até a Fase 2".

### Task 7: uma lente por revisor
- **Função:** docs
- **Gravidade:** alta (o que a revisão final confere).
- **Objetivo:** aplicar a spec §6 nos papéis.
  - O `tech-lead` fica com integração, risco sistêmico e coerência, e decide média e alta. Ele não relê linha por linha nem refaz testes e atomicidade.
  - A cruzada responde se concorda, se algo vai quebrar e se o PR cumpre o cartão e o plano.
  - A segurança olha a exposição no uso, e o auditor de dependências olha o pacote.
  - Achado fora da lente vai ao dono dela.
- **Arquivos permitidos:** `agents/tech-lead.md`, `agents/cross-reviewer.md`, `agents/security-reviewer.md`, `agents/dependency-auditor.md`, `skills/delegate/SKILL.md`
- **Verificação:** `grep -n -i "lente" agents/tech-lead.md agents/cross-reviewer.md skills/delegate/SKILL.md` e a suíte.
- **Critérios de aceite:** o processo e a barra do `tech-lead` não pedem mais releitura linha a linha, e cada papel cita a sua lente e o que não faz.

### Task 8: revisão do plano como única revisão de desenho
- **Função:** docs
- **Gravidade:** alta (revisão do planejamento).
- **Objetivo:** a política entra no texto.
  - A revisão do plano é a única de desenho.
  - Plano que mexe em revisão, merge ou guard traz exemplos de libera e bloqueia.
  - Lacuna de desenho achada tarde vira emenda.
  - O padrão "Sol alto" e a exceção do Astra pela ponte só valem depois da Task 12. Até lá, `review --plan` roda em Sol médio, e o Astra roda à mão (`codex exec -m gpt-6.2-astra`, só leitura), com o ok do Alify registrado no PR.
- **Arquivos permitidos:** `skills/delegate/SKILL.md`, `skills/plan-with-proof/SKILL.md`, `agents/planner.md`
- **Verificação:** `grep -n -i "libera" agents/planner.md skills/delegate/SKILL.md` e a suíte.
- **Critérios de aceite:** a regra "O Astra só roda em mockup" passa a citar a exceção do revisor do plano.

### Task 9: resumo diário com a fase do ciclo
- **Função:** docs
- **Gravidade:** simples.
  - Quem é afetado: o Alify.
  - Como percebemos: no próximo `start`.
  - Como desfazemos: revertendo o commit.
- **Objetivo:**
  - O `start` mostra o que foi entregue, o item mais antigo, por que espera e quem age.
  - Ele mostra também a fase do ciclo de cada tarefa (Início, Meio, Fim, Mudança). No Linear, a fase vai num label `fase:<início|meio|fim|mudança>` mantido pelo orquestrador.
  - Aviso imediato só para incidente ou decisão do Alify.
- **Arquivos permitidos:** `skills/start/SKILL.md`
- **Verificação:** `grep -n -e "Início" -e "item mais antigo" -e "fase:" skills/start/SKILL.md` e a suíte.
- **Critérios de aceite:** o passo de resumo segue a spec §5 (Fim, item 4) e mantém o label do Linear.

### Task 10: CLAUDE.md, memória e README com os princípios da V3
- **Função:** docs
- **Gravidade:** alta (muda quem decide o merge).
- **Objetivo:** o CLAUDE.md passa a dizer, em princípio:
  - os três níveis e quem decide;
  - a força da revisão pelo nível;
  - uma lente por revisor;
  - a revisão de desenho só no plano;
  - ajuste direto classificado como qualquer tarefa;
  - reorganização por sinal de resultado;
  - a transição.

  As memórias que falam de revisão final, de onda e de duas rodadas são atualizadas.
- **Arquivos permitidos:** `CLAUDE.md`, `memory/fluxo-de-sessoes.md`, `memory/feedback-economia-com-qualidade.md`, `memory/feedback-reserva-revisao-codex.md`, `memory/codex-modelos-e-creditos.md`, `memory/MEMORY.md`, `README.md`
- **Verificação:** `wc -c CLAUDE.md` (até 11.000 bytes), `grep -n "Gravidade" CLAUDE.md` e a suíte.
- **Critérios de aceite:** nenhuma frase do CLAUDE.md contradiz as skills da Onda 1.

### Fechamento da Onda 1
- [ ] Cruzada do Codex sobre o PR inteiro (`review <worktree> origin/main --risk alto`), com o teto da V3 (spec aprovada).
- [ ] `integrate` com a suíte.
- [ ] Revisão final do `tech-lead`, `review-record:` e merge.
- [ ] `sync-codex.mjs` e aviso de pull nas outras máquinas.

## Exemplos de libera e bloqueia (política de merge)
Valem como casos de teste das Tasks 14 e 15 e como base da revisão cruzada delas.

| Caso | Resultado |
|---|---|
| Simples, cruzada `APPROVE` no HEAD, sem gate exigido, `integrate` PASS no par atual, repositório em `valer` | libera |
| O mesmo caso com o repositório em `aviso` | não libera sem `final-review` (só avisa) |
| Média com cruzada `APPROVE` e sem `final-review` | bloqueia |
| Média com `final-review: APPROVE fulano <sha>`, revisor fora de `tech-lead` e `argos` | bloqueia |
| Qualquer nível com `reviewDecision: APPROVED` e nada mais, repositório em `valer` | bloqueia |
| Alta sem `gate: seguranca` que autorize | bloqueia |
| `package.json` alterado e sem `gate: dependencias` | bloqueia (gate ausente) |
| `gate: aceite FAIL <HEAD>` depois de um `PASS` anterior | bloqueia (vale o último do HEAD) |
| Aprovação com SHA antigo, HEAD novo | bloqueia (aprovação vencida) |
| `integrate` PASS com base antiga, `main` andou | espera: refaz o `integrate` |
| Ajuste direto que toca só `docs/` | segue o nível declarado |
| Ajuste direto de uma linha em `skills/delegate/` | alta pelo piso |
| PR que altera `gravity-map.json` | alta |

## Onda 2: código que garante a regra (Fase 2)
Um PR por tarefa, no `~/.claude`, salvo a Task 18.

**Ordem dos cartões que editam `delegate.mjs`, sempre em série, por impacto (decisão do Alify em 20/11/2026: começar pelo que devolve mais horas):** 17 → 12 → 13 → 14 → 16 → 19.

**Em paralelo:** 11 com 15; depois, 18.

### Task 11: módulo de gravidade e mapa de piso
- **Função:** backend
- **Gravidade:** alta (define o piso).
- **Objetivo:** criar `skills/delegate/gravity.mjs` com:
  - `normalizeLevel(cardText)`: lê `Gravidade:` ou converte `Risco:`; ausente vira `media`;
  - `loadPolicy(repoDir)`: junta `skills/delegate/gravity-map.json` com o `.claude/gravity.json` do repositório, ambos lidos de `origin/main` por `git show`;
  - `floorLevel(changedPaths, policy)`;
  - `requiredGates(changedPaths, level, declaredGates)`: dependências quando há manifesto ou lockfile, segurança na alta e os gates declarados;
  - `effectiveLevel(declared, floor)`.

  O mapa tem, por repositório, `mode` (`aviso` ou `valer`, padrão `aviso`) e `deploy`.
- **Arquivos permitidos:** `skills/delegate/gravity.mjs`, `skills/delegate/gravity-map.json`, `skills/delegate/test/gravity.test.mjs`
- **Verificação:** a suíte.
- **Critérios de aceite:**
  1. Testes dos casos de piso da tabela de exemplos, da política lida de `origin/main` mesmo com a branch alterando o mapa, e do PR que altera o mapa virando alto.
  2. O `test-engineer` escreve os testes antes.

### Task 12: nível e esforço na revisão da ponte
- **Função:** backend
- **Gravidade:** alta (esforço da revisão e revisor do plano).
- **Depende de:** Task 11 (`normalizeLevel`).
- **Objetivo:**
  - `review --level simples|media|alta`, com esforço baixo, médio e alto; `--risk alto` vale como `--level alta`;
  - `review --plan` usa a nova função `plan-review` (Sol alto) do `roles.json`;
  - `--astra --ok "<motivo>"` grava o motivo no `meta.json`;
  - o `meta.json` registra `level`;
  - o `run` grava o nível do cartão.
- **Arquivos permitidos:** `skills/delegate/delegate.mjs`, `skills/delegate/roles.json`, `skills/delegate/test/delegate.test.mjs`
- **Verificação:** a suíte.
- **Critérios de aceite:**
  1. Testes de cada nível com o esforço certo, do alias, do `--astra` sem `--ok` recusado e do `--plan` com `plan-review`. Depois do teto, a conferência do delta roda em Sol alto e recebe no prompt o `review.json` da rodada reprovada (decisão do `tech-lead` no #71).
  2. O `test-engineer` escreve os testes antes.

### Task 13: cartão no prompt da revisão
- **Função:** backend
- **Gravidade:** alta (o que a revisão vê).
- **Objetivo:** `review --card <card.md>` põe o cartão no prompt. Hoje a revisão do Codex não recebe o cartão.
- **Arquivos permitidos:** `skills/delegate/delegate.mjs`, `skills/delegate/test/delegate.test.mjs`
- **Verificação:** a suíte.
- **Critérios de aceite:** um teste com o fake do Codex confere o texto do cartão no `received-prompt.txt`.

### Task 14: fetch da base na revisão
- **Função:** backend
- **Gravidade:** alta (a base contra a qual a revisão compara).
- **Objetivo:** `review` faz `fetch` da base antes de comparar, como o `integrate` já faz. Hoje usa `origin/<base>` sem `fetch`.
- **Arquivos permitidos:** `skills/delegate/delegate.mjs`, `skills/delegate/test/delegate.test.mjs`
- **Verificação:** a suíte.
- **Critérios de aceite:** um teste com remoto bare e `main` avançada confere que a revisão usa a base nova.

### Task 15: política de merge compartilhada e guard por nível
- **Função:** backend
- **Gravidade:** alta (quem libera o merge).
- **Objetivo:** criar `skills/delegate/merge-policy.mjs` com `evaluateMerge({ level, headSha, mainSha, comments, labels, reviewDecision, requiredGates, mode })`, que devolve `{ ok, reasons }` pela spec §8 e pela tabela de exemplos.
  - Formatos de comentário:
    - `cross-review: <VEREDITO> <revisor> <sha>`;
    - `gate: <aceite|ux|dependencias|seguranca> <RESULTADO> <sha>`;
    - `final-review: APPROVE <revisor> <sha>`;
    - `integrate: PASS head=<sha> base=<sha>`;
    - `recheck: <lente> <APPROVE|CHANGES_REQUIRED> <sha>`.
  - Em `aviso`, o guard mantém o comportamento atual: `reviewDecision === "APPROVED"` libera, e o `final-review` vale com qualquer revisor. A diferença é que ele também imprime o que a política nova negaria.
  - Em `valer`, vale a política completa, e o `APPROVED` sozinho não basta.
  - **Limite aceito:** o nome do revisor é declarado no comentário, e todos os comentários saem da conta do dono. O guard é guarda-corpo, não controle de identidade.
  - A liberação por `no-automerge`, squash e rebase continua negada como hoje.
  - **Bloqueios abertos** vêm da label `no-automerge` e do último comentário `BLOCKED` sem resolução no HEAD. Em `valer`, um `final-review ... argos` só vale se o autor do comentário for a conta do bot do Argos (decisão do `tech-lead` no #71).
- **Arquivos permitidos:** `skills/delegate/merge-policy.mjs`, `skills/delegate/test/merge-policy.test.mjs`, `hooks/guard.mjs`, `hooks/test/guard.test.mjs`
- **Verificação:** a suíte.
- **Critérios de aceite:**
  1. Um teste para cada linha da tabela de exemplos.
  2. Os testes atuais do guard passam sem mudança em `aviso`.
  3. O `test-engineer` escreve os testes antes.

### Task 16: medição
- **Função:** backend
- **Gravidade:** alta (toca `delegate.mjs`, piso alto) (decisão do `tech-lead` no #71).
- **Objetivo:** criar `delegate.mjs metrics [--since AAAA-MM-DD]`, que lê pelo `gh` os PRs, os comentários `review-record:` e os carimbos de tempo, pelo Linear (CLI `linear`) a abertura do pedido, e pelos `meta.json` os tokens. Por repositório e nível, ele mostra:
  - tempo por pedido e tempo do 1º commit ao merge (mediana e p90);
  - espera por revisão e por merge;
  - idade dos abertos;
  - tokens por entrega;
  - simples candidatos, promovidos e `so-final`;
  - escapes (PR de correção com `Corrige #<n>` ou label `escape`).
- **Arquivos permitidos:** `skills/delegate/metrics.mjs`, `skills/delegate/delegate.mjs`, `skills/delegate/test/metrics.test.mjs`
- **Verificação:** a suíte.
- **Critérios de aceite** (decisão do `tech-lead` no #71):
  1. Teste da agregação com dados fixos: percentis, `so-final` por nível e escape vinculado ao PR de origem.
  2. Separação por fornecedor (`executor` e `routedTo`) e chamadas por entrega (`chamadas=` do `review-record:`).
  3. Fração de deploys com hotfix ou rollback sobre os deploys verificados.
  4. No histórico, uma aproximação declarada para "pronto para revisão" (o último commit do cartão ou a abertura do PR), com esse limite registrado.
  5. O `test-engineer` escreve os testes antes.

### Task 17: fila de merge em simulação
- **Função:** backend
- **Gravidade:** alta (faz o merge).
- **Depende de:** Tasks 11, 15 e 17a.
- **Objetivo:** criar `delegate.mjs queue <repo> [--apply]`.
  - **Ordem:** chegada; `Depende de #<n>` segura o filho.
  - **A cada PR:**
    - nível (declarado mais piso) e gates exigidos;
    - `integrate` para o par HEAD e `main` atual;
    - `evaluateMerge`;
    - a linha `queue: <repo>#<n> MERGE|WAIT|BLOCK <motivos>`.
  - **Espera para reconferência:** se a base nova muda um arquivo que um parecer citou, ou se o conflito resolvido mudou comportamento, o PR espera um `recheck:` da lente. `PASS parcial` ou CI parado tiram o PR do simples.
  - **Base travada:** a fila é o único executor de merge do repositório, porque o guard nega push e merge na `main` fora dela, e o Argos fica desligado em `valer`. Ela lê a `main` de novo logo antes de gravar e só grava com `gh pr merge <n> --merge --match-head-commit <sha>` se a `main` for a base testada.
  - **Com `--apply` e `valer`:** grava. Em repositório com `deploy`, espera `smoke: PASS <sha>` do merge anterior.
  - **Depois do merge:** atualiza o Linear e remove a worktree.
  - **Falha:** pausa o repositório e avisa.
  - **Reinício:** não faz merge duplicado.
  - **Quem aciona:** o orquestrador roda `queue` depois de cada aprovação e no `start` (Task 17a).
  - **Base travada** (decisão do `tech-lead` no #71): trava por repositório na fila. Depois do merge, o primeiro pai do merge commit tem de ser a base testada; se não for, a fila pausa e avisa. O teste da `main` que avança entre a leitura e a gravação tem de falhar com o desenho anterior.
  - **Reconferência:** dispara quando a base nova toca um arquivo do diff do PR ou citado em parecer. Conflito resolvido que muda comportamento exige `recheck:` da cruzada.
- **Arquivos permitidos:** `skills/delegate/queue.mjs`, `skills/delegate/delegate.mjs`, `skills/delegate/test/queue.test.mjs`, `skills/delegate/test/fake-gh.mjs`
- **Verificação:** a suíte.
- **Critérios de aceite:**
  1. Testes com um `gh` falso para:
     - ordem e dependência;
     - `main` que avança entre a última leitura e a gravação (o merge é recusado e o PR volta a esperar);
     - `recheck` exigido e recebido;
     - reinício depois de um merge feito;
     - pausa por `main` quebrada;
     - espera do smoke;
     - `--apply` em `aviso` sem merge.
  2. O `test-engineer` escreve os testes antes.

### Task 17a: o smoke publicado e a fila acionada
- **Função:** docs
- **Gravidade:** alta (sinal que libera o próximo merge) (decisão do `tech-lead` no #71).
- **Objetivo:**
  - o `release-verifier` passa a comentar no PR `smoke: PASS|FAIL <sha>`, com o SHA efetivamente implantado;
  - o `start` passa a rodar `delegate.mjs queue <repo>` nos repositórios com PR pronto.
- **Arquivos permitidos:** `agents/release-verifier.md`, `skills/start/SKILL.md`
- **Verificação:** a suíte e `grep -n "smoke: PASS" agents/release-verifier.md`.
- **Critérios de aceite:** o formato bate com o que a Task 17 consome, e o `start` aciona a fila.

### Task 18: o Argos publica o `final-review` e deixa de fazer merge onde a fila vale
- **Função:** backend
- **Repositório:** `syphraax/ops` (`pr-reviewer`), em PR próprio.
- **Gravidade:** alta (executor de merge).
- **Objetivo:**
  - ao aprovar, o Argos comenta `final-review: APPROVE argos <sha>`;
  - no repositório marcado `valer` no mapa, ele não faz merge;
  - na recusa, ele comenta o motivo.
- **Arquivos permitidos:** os de `pr-reviewer/src` e os testes dele.
- **Verificação:** a suíte do `pr-reviewer`.
- **Critérios de aceite:**
  - testes do comentário publicado, da ausência de merge em `valer` e da recusa com motivo;
  - o Argos lê o mapa de `origin/main` na hora da decisão; se a leitura falhar, ele não faz merge (falha fechada) e comenta o motivo (decisão do `tech-lead` no #71).

### Task 19: pausa e reversão por repositório
- **Função:** backend
- **Gravidade:** alta (devolve o merge ao fluxo anterior).
- **Objetivo:**
  - `queue <repo> --pause "<motivo>"` e `--resume "<evidência>"`;
  - `gravity-map.json` com `mode: aviso` devolve o repositório ao fluxo V2.6 (o `tech-lead` em todo merge, guard sem política nova);
  - os gatilhos da spec §10 (escape, merge indevido, classificação errada acima de 10%) viram comandos documentados, com o dono de cada um;
  - o caso que disparou vira teste.
- **Arquivos permitidos:** `skills/delegate/queue.mjs`, `skills/delegate/gravity-map.json`, `skills/delegate/SKILL.md`, `skills/delegate/test/queue.test.mjs`
- **Verificação:** a suíte.
- **Critérios de aceite:**
  1. Um teste que pausa, volta para `aviso` e confere que a fila não faz merge e que o guard volta ao comportamento atual.
  2. O ensaio de volta à V2.6 passa no setup.
  3. Testes (decisão do `tech-lead` no #71):
     - pausa só do nível simples, num repositório;
     - subida da categoria para média depois de um escape;
     - registro do aperto do `planner` acima de 10%;
     - volta a `aviso` com o executor anterior (o `tech-lead` com merge pelo Claude, ou o Argos) assumindo o merge de fato.

### Task 20: segurança periódica no lugar da trava da leva
- **Função:** docs
- **Gravidade:** alta (tira uma trava de segurança).
- **Depende de:** Task 15.
- **Objetivo:**
  - o `security-reviewer` ganha o modo periódico sobre a `main`;
  - o `start` dispara esse modo quando ele não rodou na semana e registra a cobertura (`security-audit: <de>..<até> <veredito>`) na issue "Auditoria de segurança" do Linear;
  - Critical vira issue de hotfix;
  - mudança que só fica segura em conjunto entra desligada e só é ativada depois da conferência conjunta;
  - o passo 10 troca a trava do último PR por esse modo.
- **Arquivos permitidos:** `agents/security-reviewer.md`, `skills/delegate/SKILL.md`, `skills/start/SKILL.md`
- **Verificação:** a suíte, mais uma execução real do modo periódico no setup, com a linha `security-audit:` registrada.
- **Critérios de aceite:** a trava só sai depois da execução real registrada e de dois ensaios controlados também registrados (decisão do `tech-lead` no #71):
  - um Critical plantado numa branch descartável vira issue de hotfix;
  - uma mudança "segura só em conjunto" entra desligada.

## Onda 3: ativação por repositório (Fase 3)
Um cartão por repositório, com decisão de continuidade separada. PR em trânsito segue a regra da sua abertura.

### Task 21: ativar o `claude-setup` (a Task 21b repete o mesmo para o `claude-context`, com decisão própria)
- **Função:** devops
- **Gravidade:** alta (muda quem libera o merge).
- **Pré-requisitos:**
  - critério combinado com o Alify (proposta: pelo menos 10 PRs simples observados, em pelo menos 5 dias, com `so-final = 0`);
  - ensaios da spec §9 em simulação;
  - ensaio de volta à V2.6 (Task 19).
- **Objetivo:** `mode: valer` para os dois repositórios no `gravity-map.json`.
- **Arquivos permitidos:** `skills/delegate/gravity-map.json`
- **Verificação:**
  - a suíte;
  - `delegate.mjs queue <repo>` mostra as decisões esperadas para os PRs abertos;
  - o primeiro merge simples sai pela fila, com o `review-record:`.
- **Critérios de aceite:** nenhum merge indevido em simulação nem no primeiro dia ativo.

### Task 22: a Carreira
As ferramentas da Carreira ficam numa pasta local, sem repositório no GitHub; a revisão delas usa worktrees locais. Lá, a V3 vale pelas regras de nível e de lentes, sem fila nem guard de merge. Se virarem repositório, entram como a Task 21.

### Task 23: produto e Clinic, um repositório por vez
- Cada repositório faz a própria simulação, os ensaios e o critério antes de ativar.
- Os repositórios do Argos só ativam depois da Task 18 em produção, com um único executor de merge comprovado (ensaio com o Argos fora do ar e recusando).
- Cada repositório da Task 23 ganha cartão próprio, com arquivos e verificação, escrito na hora de ativar.
- **A exceção do PR só de texto** continua valendo nos repositórios ainda em `aviso`. A retirada dela ganha cartão próprio (Task 24), quando o último repositório ativar, e preserva os PRs em trânsito.

## Rastreio
| Requisito da spec | Tarefas |
|---|---|
| §4 Gravidade, piso, transição, promoção tardia | 2, 11, 12 |
| §5 Início: revisão do plano, exemplos | 8, 12, tabela de exemplos |
| §5 Meio: tarefa como PR, autoria, WIP, puxar | 3, 4 |
| §5 Fim: fila, smoke, Linear, limpeza, resumo | 9, 17 |
| §5 Fim: segurança periódica | 20 |
| §5 Mudança | 10, 19 |
| §6 Lentes | 7, 13 |
| §7 Força e teto | 5, 6, 12 |
| §8 Fila e guard | 15, 17, 18 |
| §9 Ensaios | 15, 17, 19, 21 a 23 |
| §10 Medição e reversão | coleta, 1, 16, 19 |
| §11 Fases e transição | 2, 21 a 23 |
| §12 O que sai | 3, 20, 23 |

## Status
- **Feito (21 de 24):**
  - spec e plano (#71, #73);
  - Onda 1 (#74);
  - memória da prioridade por impacto (#75);
  - Task 11 (#76), Task 15 (#78) e Task 17a (#79, #80);
  - prioridade no `start` e no `planner` (#81);
  - Task 12 (#82), com a skill alinhada no #83;
  - Task 17, a fila de merge (#84);
  - Task 13 (#85), Task 16 (#86) e Task 14 (#87);
  - Task 19, pausa e reversão por repositório, com a UMB-248 (#110);
  - Task 20, segurança periódica no lugar da trava da leva (#111);
  - Task 18, o Argos publica o `final-review` e respeita o mapa: PR `syphraax/ops#18` aprovado e assinado, **aguardando o Alify** (criar o token de leitura do mapa no servidor e fazer o merge como CTO).
- **Issues que bloqueavam o `valer`, fechadas em 23/11/2026:**
  - UMB-244, health check e sinal do `release-verifier` (#105);
  - UMB-245, SHA completo nos sinais de aprovação em `valer` (#106);
  - UMB-248, `--resume` e a cadeia depois do merge (#110);
  - UMB-249, precisão da medição e o gatilho do `planner` (#107);
  - UMB-246, a parte de regra de merge (#112): sem autor padrão do Argos, piso por caminho no guard, pisos novos no mapa, `UNBLOCKED` com SHA e `reviewDecision`.
- **Também em 23/11/2026:** o `tokenize` do guard deixou de ler redirecionamento do shell como argumento (#108). A causa foi provada pelo `debugger` no merge do #105: um `gh pr merge ... 2>&1 | tail` era negado, e um `git push origin 2>&1` na `main` passava.
- **Auditoria de segurança periódica (âncoras do passo 4c do `start`):**
  - `security-audit: DevAlify/claude-setup aab5215ba9860daa2c1fe17e909664ad7fc43256..e2267f34d06c71a22644d9731e0345f2692e6c7d APPROVE_WITH_NOTES` (execução real, 23/11/2026). A próxima auditoria do `claude-setup` começa em `e2267f34d06c71a22644d9731e0345f2692e6c7d`;
  - `security-audit: DevAlify/claude-setup a581db3e6c11f29c6412efdcbdf8e2a61082c0e7..854e874d8782d67c7646793600d93f3048dd89e2 BLOCK` (ensaio A, Critical plantado em branch descartável);
  - `security-audit: DevAlify/claude-setup a581db3e6c11f29c6412efdcbdf8e2a61082c0e7..63db17b7a70642c77f05be68691b69ee1715638e APPROVE_WITH_NOTES` (ensaio B, mudança segura só em conjunto);
  - o `claude-context` ainda não foi auditado: a primeira auditoria dele parte do primeiro commit da `main`;
  - continua desligado: `valer` em qualquer repositório, `v4Levels` preenchido e `requireV4`.
- **Ensaio da Task 19 no setup (23/11/2026):** `queue: DevAlify/claude-setup modo=aviso pausado=não`; `--pause`, simulação com `pausado=sim` e `--resume` com evidência funcionaram na máquina Windows.
- **Ainda bloqueia o `valer`:**
  - o ramo de `aviso` da política aceita `final-review` com SHA de 7 caracteres e de qualquer autor (achado da auditoria periódica);
  - o guard não lê a pausa da fila, não calcula os gates pelos arquivos (`dependencias`) e não soma as regras locais do `.claude/gravity.json`;
  - o `settle` não confere os `Arquivos permitidos` na reserva do Claude, que agora é o caminho padrão do mockup;
  - a exceção do PR só de texto (passo 9 da skill) precisa ser acertada com `memory/**` em `media`;
  - decidir se os agentes revisores (`tech-lead`, `security-reviewer`, `cross-reviewer` e `release-verifier`) sobem para piso `alta`;
  - UMB-246, a parte de robustez da fila: run cancelado na `main`, check de PR com formato desconhecido, trava órfã, renovação da trava, texto do PR na saída, conferência da pausa depois de gravar, nível pausado na primeira linha da simulação, tempo limite do `integrate` e a mensagem de erro da medição. O cartão de teste voltou `NEEDS_SPLIT` em cinco partes;
  - a Onda 3 (Tasks 21 a 23): o critério de observação não pode ser cumprido antes de cinco dias com a medição corrigida, que entrou em 23/11/2026.
- **Minor aceitos nesta leva:**
  - na fila: duas gravações de estado quase simultâneas podem se sobrepor; um merge já disparado não é interrompido pelo `--pause`; o instante da retomada vem do relógio local; o nome do arquivo de estado troca `/` por `-`; sobrou um padrão morto `argos-bot`, sem efeito;
  - no guard: `>|` é cortado como pipe e o `*` colado ao `>` some também em Bash (os dois já existiam);
  - na medição: `review-record` editado conta, e os campos do corpo do PR não filtram o autor do PR;
  - nos textos: `skills/plan-with-proof/SKILL.md` e `agents/tech-lead.md` dizem "SHA do último commit" sem "completo"; o passo 4c do `start` cita o mapa com caminho relativo; o item "Mockup" da skill `delegate` traz a exceção do `Requer:` depois de "remova a worktree";
  - A UMB-247 continua juntando os Minor das Tasks 12, 13, 14 e 16.
- **Lições desta leva, para os próximos cartões:**
  - quatro revisões pegaram erro do cartão, não do executor: a frase "o FAIL prevalece" (#105), a recusa abreviada ignorada (#106), o fallback `argos-bot` pedido pela issue (#107) e a pausa do nível pelo nível final (#110). Em regra de merge, o cartão precisa separar aprovação de recusa e dizer de onde vem cada confiança;
  - o Codex recusou montar entradas que forjam sinais; o teste com marcadores inertes prova a mesma propriedade;
  - um `gh pr merge` com redirecionamento era negado pelo guard com "falha no gh" (corrigido no #108).
- **Próximo passo:** o Alify cria o segredo e faz o merge do `syphraax/ops#18`. Depois, pela ordem de impacto: o ramo de `aviso` com SHA completo e autor; o guard lendo a pausa e os gates; o `settle` com os arquivos permitidos; a robustez da fila. A Onda 3 só depois disso e de cinco dias de medição.
