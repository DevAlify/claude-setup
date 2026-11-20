# V3, fluxo por gravidade: plano de implementação

> **Para quem executa:** use a skill `delegate` (cartões, ponte, revisão cruzada, `integrate`, revisão final, merge). Os passos usam caixas `- [ ]` para acompanhar.

**Objetivo:** instalar a V3. A força da revisão passa a seguir a gravidade da tarefa (simples, média, alta), cada revisor fica com uma lente, uma tarefa vira um PR, nenhum ciclo de revisão é reaberto, e a fila faz o merge quando as condições do nível estão cumpridas.

**Arquitetura:** três ondas.
- **Onda 1 (Fase 1):** muda o texto das regras (CLAUDE.md, skills e agentes) dentro do que a ponte de hoje já cumpre.
- **Onda 2 (Fase 2):** cria o código que garante a regra: nível na ponte, mapa de piso, política de merge compartilhada pelo guard e pela fila, fila em simulação e medição.
- **Onda 3 (Fase 3):** ativa repositório por repositório, conforme o critério.

**Stack:** Node 24 (ESM, `node:test`), Markdown, `gh`, `git`, Codex CLI.

**Spec:** `docs/superpowers/specs/2026-11-19-fluxo-por-gravidade-design.md` (v3, aprovada pelo Alify em 19/11/2026).

## Restrições globais
- Commit atômico, em inglês, no formato Conventional Commits. `git add` pelo nome do arquivo. Merge com merge commit.
- Código com TDD. Tarefa de nível alto começa pelo teste de aceitação que falha (`test-engineer`).
- Verificação de toda tarefa deste repositório: `node --test "skills/delegate/test/*.test.mjs" "hooks/test/*.test.mjs"`.
- Regra de transição (spec §11) valendo em toda a Onda 1:
  - `Risco:` e `Gravidade:` convivem;
  - a exceção do PR só de texto e a trava de segurança do último PR da leva continuam;
  - o `tech-lead` revisa todo merge, inclusive o simples.
- Depois de cada merge que mude agentes, skills, CLAUDE.md ou o índice da memória: `node ~/.claude/skills/delegate/sync-codex.mjs`.
- No Windows, o Codex edita texto com acento por apply_patch.

## Onda 1: regras em texto (Fase 1)
Um PR (`feat/v3-fase-1`), um commit por tarefa, na ordem abaixo. Repositório: `~/.claude`. Nível do PR: alta, porque toca `skills/delegate/` e regra de revisão e merge.

### Task 1: registro de revisão por PR (a coleta)
- **Função:** docs
- **Gravidade:** alta. Motivo: muda o passo de merge da skill `delegate`.
- **Objetivo:** antes do merge, o orquestrador comenta no PR uma linha `review-record:` com nível, resultado da cruzada, rodadas, resultado da final, achados que só a final pegou e chamadas por fornecedor. Esses comentários são a coleta da spec §10 a partir do primeiro PR da Onda 1.
- **Arquivos permitidos:** `skills/delegate/SKILL.md`
- **Verificação:** `grep -n "review-record:" skills/delegate/SKILL.md` e a suíte.
- **Critérios de aceite:**
  1. O passo 11 manda comentar, antes do `gh pr merge`, exatamente o formato `review-record: nivel=<simples|media|alta> cruzada=<APPROVE|CHANGES_REQUIRED> rodadas=<n> final=<APPROVE|CHANGES_REQUIRED|dispensada> so-final=<n> chamadas=codex:<n>,claude:<n>`.
  2. A seção "Medição" explica que `so-final` conta os Critical e Important achados só pelo `tech-lead`, e que, entre os PRs simples, esse número é o teste natural da spec §10.

### Task 2: níveis de gravidade ao lado do Risco
- **Função:** docs
- **Gravidade:** média. Motivo: muda cartão e planner, sem mexer em merge.
- **Objetivo:** cartão e plano passam a declarar `Gravidade:` (simples, média, alta), com motivo e as três perguntas no simples, mantendo `Risco:` durante a transição. A skill ganha a regra de transição.
- **Arquivos permitidos:** `skills/delegate/card-template.md`, `agents/planner.md`, `skills/delegate/SKILL.md`
- **Verificação:** `grep -n "Gravidade:" skills/delegate/card-template.md agents/planner.md` e a suíte.
- **Critérios de aceite:**
  1. O template traz a linha `Gravidade: simples | media | alta (motivo; no simples, responda: quem é afetado, como percebemos o erro, como desfazemos)` logo acima de `Risco:`.
  2. O `planner` classifica pela spec §4: pior efeito, alcance e recuperação; tamanho pede divisão; os exemplos de piso por caminho; a fronteira simples × média no mesmo componente; e o nível do PR é o maior entre os cartões. Ele escreve `Gravidade:` e `Risco:` (alta vira `alto`; o resto, `normal`).
  3. A skill abre com a seção "Transição para a V3", reproduzindo a regra da spec §11, e diz que ajuste direto é classificado como qualquer tarefa.

### Task 3: tarefa como PR, com cartões encadeados
- **Função:** docs
- **Gravidade:** alta. Motivo: muda a unidade de revisão e o PR.
- **Objetivo:** uma tarefa vira um PR. Os cartões são encadeados pela `Base:` (cada um parte da branch do anterior), feitos pelo mesmo fornecedor, e a cruzada roda uma vez, sobre a branch final. PR com autoria mista é no mínimo média, e cada parte é revisada pelo outro fornecedor. O `docs-writer` roda antes da cruzada.
- **Arquivos permitidos:** `skills/delegate/SKILL.md`
- **Verificação:** `grep -n -e "Base:" -e "autoria mista" skills/delegate/SKILL.md` e a suíte.
- **Critérios de aceite:**
  1. Os passos 1, 3 e 7 descrevem o encadeamento, com o exemplo `Base: agent/<id-do-cartão-anterior>`.
  2. O passo 6b (docs) passa a vir antes do passo 6 (cruzada).
  3. A regra "Mesmo arquivo" é absorvida por esta e sai como bloco separado.

### Task 4: WIP, puxar antes de empurrar e dono da espera
- **Função:** docs
- **Gravidade:** média. Motivo: muda a ordem de trabalho, sem mexer em merge.
- **Objetivo:**
  - até 5 tarefas em andamento, com no máximo 2 implementações por fornecedor;
  - revisão pendente e merge vêm antes de um despacho novo;
  - a onda deixa de ser lote;
  - cada espera registra dono, próxima ação e desde quando.
- **Arquivos permitidos:** `skills/delegate/SKILL.md`, `CLAUDE.md`
- **Verificação:** `grep -n -e "WIP" -e "Puxar" skills/delegate/SKILL.md` e a suíte.
- **Critérios de aceite:**
  1. A skill traz a regra nas "Regras fixas".
  2. A linha "Uma onda por sessão" do CLAUDE.md passa a "fluxo contínuo: a sessão puxa a próxima tarefa pronta".

### Task 5: teto sem ciclo reaberto e autoridade depois do teto
- **Função:** docs
- **Gravidade:** alta. Motivo: muda quem encerra uma reprovação.
- **Objetivo:** aplicar a spec §7.2 e §7.3:
  - simples: 1 rodada mais 1 conferência; média e alta: até 2 rodadas;
  - depois do teto, a correção fica na mesma branch;
  - o simples sobe para média, preservando a contagem;
  - correção do Codex: o `tech-lead` confere e decide;
  - correção do Claude: o Codex confere o delta (`review --previous`), e o `tech-lead` assina;
  - cada SHA registra quem conferiu e quem decidiu;
  - o que continuar demonstrável vira `BLOCKED`, sem ciclo novo.
- **Arquivos permitidos:** `skills/delegate/SKILL.md`, `agents/tech-lead.md`, `agents/cross-reviewer.md`, `CLAUDE.md`
- **Verificação:** `grep -n "ciclo" skills/delegate/SKILL.md CLAUDE.md` (nenhuma frase manda reabrir o ciclo) e a suíte.
- **Critérios de aceite:**
  1. O passo 6 e a seção "Código feito pelo Claude" seguem a spec §7.2 e §7.3.
  2. O `tech-lead.md` ganha o caso "correção depois do teto": reproduz o achado e confere o delta desde a reprovação.
  3. A linha de achado bloqueante do CLAUDE.md segue a nova regra.

### Task 6: força da cruzada por nível
- **Função:** docs
- **Gravidade:** média. Motivo: muda o esforço da revisão, não quem libera.
- **Objetivo:** usar a spec §7.1 com o que a ponte já oferece:
  - Codex revisando: simples usa `review` sem `--risk` (Sol baixo); média e alta usam `review --risk alto` (Sol médio);
  - Claude revisando: `cross-reviewer` com `effort: medium` no simples e `high` na média e na alta;
  - na alta, a cruzada exige evidência do pior modo de falha do cartão e a prova de aceitação.
- **Arquivos permitidos:** `skills/delegate/SKILL.md`, `agents/cross-reviewer.md`
- **Verificação:** `grep -n -e "effort" -e "--risk alto" skills/delegate/SKILL.md` e a suíte.
- **Critérios de aceite:** a tabela de funções e o passo 6 trazem o mapeamento acima, marcado como "até a Fase 2".

### Task 7: uma lente por revisor
- **Função:** docs
- **Gravidade:** alta. Motivo: muda o que a revisão final confere.
- **Objetivo:** aplicar a tabela da spec §6 nos papéis:
  - o `tech-lead` deixa de ler o diff inteiro e de refazer testes e atomicidade, e fica com integração, risco sistêmico e coerência com a casa, decidindo o merge da média e da alta;
  - a cruzada responde se concorda, se algo vai quebrar e se o PR cumpre o cartão e o plano (em regra, contra os exemplos de libera e bloqueia);
  - a segurança olha a exposição no uso;
  - o auditor de dependências olha o pacote;
  - achado fora da lente (Critical ou Important demonstrável) vai ao dono da lente.
- **Arquivos permitidos:** `agents/tech-lead.md`, `agents/cross-reviewer.md`, `agents/security-reviewer.md`, `agents/dependency-auditor.md`, `skills/delegate/SKILL.md`
- **Verificação:** `grep -n -i "lente" agents/tech-lead.md agents/cross-reviewer.md skills/delegate/SKILL.md` e a suíte.
- **Critérios de aceite:**
  1. A "Barra de qualidade" e o processo do `tech-lead` não pedem mais releitura linha a linha nem a repetição de testes e atomicidade.
  2. Cada papel cita a sua lente e o que não faz.

### Task 8: revisão do plano como única revisão de desenho
- **Função:** docs
- **Gravidade:** alta. Motivo: muda a revisão do planejamento.
- **Objetivo:**
  - a revisão do plano é a única que discute o desenho (Sol alto por padrão; Astra por exceção, com o ok do Alify registrado);
  - plano que mexe em revisão, merge ou guard traz exemplos do que libera e do que bloqueia;
  - lacuna de desenho achada tarde vira emenda do plano.
- **Arquivos permitidos:** `skills/delegate/SKILL.md`, `skills/plan-with-proof/SKILL.md`, `agents/planner.md`
- **Verificação:** `grep -n -i "libera" agents/planner.md skills/delegate/SKILL.md` e a suíte.
- **Critérios de aceite:**
  1. A "Revisão geral do planejamento" e o passo do `plan-with-proof` trazem a lente e a exceção do Astra.
  2. A regra "O Astra só roda em mockup" passa a citar a exceção do revisor do plano.

### Task 9: resumo diário com a fase do ciclo
- **Função:** docs
- **Gravidade:** simples. Motivo: muda só o relatório. Quem é afetado: o Alify. Como percebemos: no próximo `start`. Como desfazemos: revertendo o commit.
- **Objetivo:** o `start` mostra o que foi entregue, o item mais antigo, por que ele espera e quem age, e a fase do ciclo de cada tarefa (Início, Meio, Fim, Mudança). Aviso imediato só para incidente ou decisão do Alify.
- **Arquivos permitidos:** `skills/start/SKILL.md`
- **Verificação:** `grep -n -e "Início" -e "item mais antigo" skills/start/SKILL.md` e a suíte.
- **Critérios de aceite:** o passo de resumo segue a spec §5 (Fim, item 4).

### Task 10: CLAUDE.md, memória e README com os princípios da V3
- **Função:** docs
- **Gravidade:** média. Motivo: muda a regra geral, mas o detalhe está nas skills.
- **Objetivo:** o CLAUDE.md passa a dizer, em princípio:
  - os três níveis e quem decide;
  - a força da revisão pelo nível;
  - uma lente por revisor;
  - a revisão de desenho só no plano;
  - ajuste direto classificado como qualquer tarefa;
  - reorganização por sinal de resultado;
  - a transição.

  As memórias que falam de revisão final, de onda e de duas rodadas são atualizadas, assim como a linha do README sobre o fluxo.
- **Arquivos permitidos:** `CLAUDE.md`, `memory/fluxo-de-sessoes.md`, `memory/feedback-economia-com-qualidade.md`, `memory/feedback-reserva-revisao-codex.md`, `memory/codex-modelos-e-creditos.md`, `memory/MEMORY.md`, `README.md`
- **Verificação:** `wc -c CLAUDE.md` (até 11.000 bytes), `grep -n "Gravidade" CLAUDE.md` e a suíte.
- **Critérios de aceite:**
  1. Nenhuma frase do CLAUDE.md contradiz as skills da Onda 1.
  2. O CLAUDE.md fica em até 11 KB.

### Fechamento da Onda 1
- [ ] Cruzada do Codex sobre o PR inteiro (`review <worktree> origin/main --risk alto`), com o teto da V3.
- [ ] `integrate` com a suíte.
- [ ] Revisão final do `tech-lead`, `review-record:` e merge.
- [ ] `sync-codex.mjs` e aviso de pull nas outras máquinas.

## Onda 2: código que garante a regra (Fase 2)
Um PR por tarefa, todas no `~/.claude`. As tarefas 11, 12 e 15 são independentes e podem rodar em paralelo (até 2 por fornecedor). A 13 depende da 11, e a 14 depende da 11 e da 13. A 16 vem depois da 13.

### Task 11: módulo de gravidade e mapa de piso
- **Função:** backend
- **Gravidade:** alta. Motivo: define o piso que o guard vai aplicar.
- **Objetivo:** criar `skills/delegate/gravity.mjs` com:
  - `normalizeLevel(cardText)`: lê `Gravidade:` ou converte `Risco:`; ausente vira `media`;
  - `loadPolicy(repoDir)`: junta `skills/delegate/gravity-map.json` com o `.claude/gravity.json` do repositório, lido de `origin/main` por `git show`;
  - `floorLevel(changedPaths, policy)`;
  - `effectiveLevel(declared, floor)`.

  O mapa global traz os padrões da spec §4 e, por repositório, `mode` (`aviso` ou `valer`) e `deploy` (true ou false). PR que altera um mapa é alto.
- **Arquivos permitidos:** `skills/delegate/gravity.mjs`, `skills/delegate/gravity-map.json`, `skills/delegate/test/gravity.test.mjs`
- **Verificação:** a suíte.
- **Critérios de aceite:**
  1. Há testes para: `Risco: alto` virando alta; ausência virando média; `migrations/x.sql` subindo simples para alta; política lida de `origin/main` mesmo com a branch alterando o mapa; PR que altera o mapa virando alto.
  2. O `test-engineer` escreve os testes antes.

### Task 12: nível na ponte e esforço da revisão
- **Função:** backend
- **Gravidade:** alta. Motivo: muda o esforço da revisão e o revisor do plano.
- **Objetivo:**
  - `review` aceita `--level simples|media|alta`, com esforço baixo, médio e alto; `--risk alto` vale como `--level alta`;
  - `review --plan` usa a nova função `plan-review` (Sol alto) do `roles.json`;
  - `--astra --ok "<motivo>"` usa o Astra e grava o motivo no `meta.json`;
  - o `meta.json` registra `level`;
  - o `run` grava o nível do cartão (`normalizeLevel`);
  - `review --card <card.md>` põe o cartão no prompt, porque hoje a revisão do Codex não recebe o cartão, embora o `cross-reviewer.md` mande lê-lo;
  - `review` faz `fetch` da base antes de comparar, como o `integrate` já faz, porque hoje usa `origin/<base>` sem `fetch`.
- **Arquivos permitidos:** `skills/delegate/delegate.mjs`, `skills/delegate/roles.json`, `skills/delegate/test/delegate.test.mjs`
- **Verificação:** a suíte.
- **Critérios de aceite:**
  1. Há testes para cada nível com o esforço certo, o alias `--risk alto`, o `--astra` sem `--ok` recusado e o `--plan` com `plan-review`.
  2. O `test-engineer` escreve os testes antes.

### Task 13: política de merge compartilhada e guard por nível
- **Função:** backend
- **Gravidade:** alta. Motivo: decide quem libera o merge.
- **Objetivo:** criar `skills/delegate/merge-policy.mjs` com `evaluateMerge({ level, headSha, mainSha, comments, labels, mode })`, que devolve `{ ok, reasons }` pela spec §8.
  - Formatos de comentário:
    - `cross-review: <VEREDITO> <revisor> <sha>`;
    - `gate: <aceite|ux|dependencias|seguranca> <RESULTADO> <sha>`;
    - `final-review: APPROVE <revisor> <sha>`;
    - `integrate: PASS head=<sha> base=<sha>`.
  - Regras:
    - média e alta exigem `final-review` de `tech-lead` ou `argos`;
    - alta exige `gate: seguranca` que autoriza;
    - simples sem final só quando a função receber `mode: 'valer'`;
    - a exceção do PR só de texto continua aceita até a Fase 3.
  - O guard passa a usar `evaluateMerge` no gate de merge, que hoje é a função interna `mergeRule` de `hooks/guard.mjs`. Ela recebe o `prInfo` pelos `deps`, e os testes usam `decide(input, deps)` com os stubs de `mk()`. Com `mode: 'aviso'` (padrão), o guard só avisa e não nega; com `mode: 'valer'`, nega. A liberação por `reviewDecision === "APPROVED"` e a negação por `no-automerge`, squash e rebase continuam.
- **Arquivos permitidos:** `skills/delegate/merge-policy.mjs`, `skills/delegate/test/merge-policy.test.mjs`, `hooks/guard.mjs`, `hooks/test/guard.test.mjs`
- **Verificação:** a suíte.
- **Critérios de aceite:**
  1. Há testes para os ensaios da spec §9 que cabem na política: aprovação vencida, gate reprovado presente, base que andou, gate ausente, ajuste direto simples em documentação e ajuste mínimo em regra de merge.
  2. O comportamento atual do guard continua igual com `mode: 'aviso'`.
  3. O `test-engineer` escreve os testes antes.

### Task 14: fila de merge em simulação
- **Função:** backend
- **Gravidade:** alta. Motivo: faz o merge.
- **Objetivo:** criar `delegate.mjs queue <repo> [--apply]`.
  - Ela lista os PRs abertos por ordem de chegada; `Depende de #<n>` no corpo segura o filho.
  - Para cada PR: calcula o nível (declarado no corpo, mais o piso pelo diff); refaz o `integrate` se o par HEAD e `main` mudou; avalia `evaluateMerge`; imprime `queue: <repo>#<n> MERGE|WAIT|BLOCK <motivos>`.
  - Com `--apply`, e só se o repositório estiver em `valer`, faz `gh pr merge <n> --merge --match-head-commit <sha>`.
  - Em repositório com `deploy`, espera `smoke: PASS <sha>` do merge anterior.
  - Pausa e retoma por repositório (arquivo em `agent-runs/queue/`); reinício sem merge duplicado.
- **Arquivos permitidos:** `skills/delegate/delegate.mjs`, `skills/delegate/queue.mjs`, `skills/delegate/test/queue.test.mjs`, `skills/delegate/test/fake-gh.mjs`
- **Verificação:** a suíte.
- **Critérios de aceite:**
  1. Há testes, com um `gh` falso, para: a ordem e a dependência; a base que anda enquanto a fila grava; o reinício depois de um merge feito; a pausa por `main` quebrada; a espera do smoke; `--apply` em `aviso` sem fazer merge.
  2. O `test-engineer` escreve os testes antes.

### Task 15: medição
- **Função:** backend
- **Gravidade:** média. Motivo: só lê dados.
- **Objetivo:** criar `delegate.mjs metrics [--since AAAA-MM-DD]`, que lê pelo `gh` os PRs mergeados e os comentários `review-record:`. Por repositório e nível, ele mostra:
  - mediana e p90 do 1º commit ao merge;
  - espera por merge;
  - PRs simples observados e `so-final`;
  - chamadas por fornecedor.
- **Arquivos permitidos:** `skills/delegate/metrics.mjs`, `skills/delegate/delegate.mjs`, `skills/delegate/test/metrics.test.mjs`
- **Verificação:** a suíte.
- **Critérios de aceite:** um teste da agregação com dados fixos (percentis e soma do `so-final` por nível).

### Task 16: segurança periódica no lugar da trava da leva
- **Função:** docs
- **Gravidade:** alta. Motivo: tira uma trava de segurança.
- **Objetivo:**
  - o `security-reviewer` ganha o modo periódico sobre a `main` (semanal ou ao fim de um épico), que registra o intervalo coberto e encaminha os achados;
  - o `start` dispara esse modo quando ele não rodou na semana;
  - o passo 10 da skill troca a trava do último PR por esse modo;
  - a regra de "mudança que só fica segura em conjunto entra desligada" entra no passo 10.
- **Arquivos permitidos:** `agents/security-reviewer.md`, `skills/delegate/SKILL.md`, `skills/start/SKILL.md`
- **Verificação:** a suíte.
- **Critérios de aceite:** a trava do último PR só sai junto com o modo periódico, no mesmo commit.

## Onda 3: ativação por repositório (Fase 3)
- [ ] **Critério de cada repositório**, que o Alify fixa antes de ativar. A proposta para o setup e para a Carreira: pelo menos 10 PRs simples observados na Onda 1, em pelo menos 5 dias, com `so-final = 0` (nenhum Important achado só pelo `tech-lead`).
- [ ] **Ensaios da spec §9** em simulação: `queue` sem `--apply` e guard em `aviso`, no setup e na Carreira.
- [ ] **Ativar** `mode: valer` no `gravity-map.json` para o setup e para a Carreira, num commit próprio e nível alto. No mesmo PR, a exceção do PR só de texto (#69 e #70) sai do CLAUDE.md e da skill.
- [ ] **Produto e Clinic:** simulação própria e o mesmo critério antes de ativar. Os repositórios do Argos só ativam depois que ele publicar o `final-review` e desligar o merge automático (PR próprio em `syphraax/ops`).

## Rastreio
| Requisito da spec | Tarefas |
|---|---|
| §4 Gravidade, piso, transição | 2, 11, 12 |
| §5 Início: revisão do plano, exemplos | 8, 12 |
| §5 Meio: tarefa como PR, WIP, puxar | 3, 4 |
| §5 Fim: fila, smoke, resumo | 9, 14 |
| §5 Fim: segurança periódica | 16 |
| §5 Mudança | 10 |
| §6 Lentes | 7 |
| §7 Força e teto | 5, 6, 12 |
| §8 Fila e guard | 13, 14 |
| §9 Ensaios | 13, 14, Onda 3 |
| §10 Medição | 1, 15 |
| §11 Fases e transição | 2, Onda 3 |
| §12 O que sai | 3, 16, Onda 3 |

## Status
- **Feito:** spec v3 aprovada pelo Alify (19/11/2026), depois de duas rodadas do Astra; este plano.
- **Em andamento:** Onda 1.
- **Travado:** nada.
- **Próximo passo:** PR da Onda 1 (tarefas 1 a 10). Depois, tarefas 11, 12 e 15 em paralelo.
