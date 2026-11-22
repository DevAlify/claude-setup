# V4: o Codex como braço de execução

**Estado:** decisões confirmadas pelo Alify em 20/11/2026 ("Confirmo a V4"). Esta spec registra o que foi combinado e como entra em vigor; o plano é `docs/superpowers/plans/2026-11-20-v4-codex-braco.md`.

**Base:** a V3 (`2026-11-19-fluxo-por-gravidade-design.md`) continua valendo em tudo o que esta spec não muda: níveis, piso por caminho, teto de rodadas, conferência do delta, `integrate`, fila em `aviso` e as fases de ativação.

## 1. Por que mudar (o que se viu em 20/11/2026)

- **A divisão do trabalho entre os dois fornecedores gerou a maior parte do atrito.** A regra de proporção (Claude com pelo menos 40% das decisões) trocou o fornecedor no meio de tarefas. Isso trouxe:
  - redespachos com `DELEGATE_IGNORE_RESERVE`, cuja variável vazou para a suíte e quebrou a Verificação;
  - testes guardados em stash por estarem fora do escopo do cartão;
  - worktrees criadas à mão a cada reserva;
  - a autoria mista, com duas revisões cruzadas por tarefa.
- **Quando o Codex implementa, o PR passa por duas revisões do Claude:** a cruzada (Sonnet, até 2 rodadas) e a do `tech-lead` (Opus). Uma delas sobra.
- **O `integrate` não é revisão.** Ele roda os testes do próprio autor sobre o código juntado com a `main`. Pega conflito e quebra entre PRs (três hoje), mas não pega erro de lógica.
- **A revisão do Claude achou a maior parte dos Important do dia.** A segurança achou os dois mais graves: o código de PR de terceiro rodando antes da autorização, e o `--card` capaz de mandar um `.env` ao Codex.

## 2. Decisões do Alify (20/11/2026)

1. **O Codex executa.** Implementação e testes vão para o Codex, que toca uma frente com os subagentes dele, seguindo o setup. O limite de execuções simultâneas sobe (seção 4).
2. **O Claude orquestra e revisa.** Em toda sessão, o Claude orquestra, revisa e cuida de segurança, pesquisa e texto. Quando o Codex bate o teto, o Claude executa entre os subagentes.
3. **Uma revisão por PR, do fornecedor que não executou (o Claude no código do Codex, o Codex no do Claude)**, em vez de duas.
4. **Ficam sempre:** o `integrate` em todo PR e a segurança na alta.
5. **Teto do Codex:** o Claude executa e o Codex revisa, para quem fez não aprovar.
6. **Economia da revisão:** o grafo vira requisito dos revisores, e as skills que barateiem a revisão são pesquisadas no skills.sh (seção 7).

## 3. Papéis

| Quem | Faz |
|---|---|
| Claude, orquestrador (todas as sessões) | Divide, escreve cartões, despacha, decide dentro da spec, publica as linhas de parecer no PR e cuida do Linear e do `## Status`. Não lê código nem diff. |
| Codex, o braço | As funções de execução do `roles.json`: implementação, testes, mecânica e texto de código. Usa os papéis sincronizados pelo `sync-codex`. O mockup segue no Codex (Astra), como hoje, até a decisão do Alify, porque a recomendação de 20/11 o listou no Claude sem mudar o roteamento atual. |
| Agentes do Claude | Revisão (`cross-reviewer`, `tech-lead`), `security-reviewer`, pesquisa e o que pedir internet, navegador ou skill só do Claude (`Requer:`). |
| Claude, fallback | Executa só quando o Codex está no teto. Agente e modelo vêm do `roles.json` (`routedTo`): Sonnet nas funções de código e de teste, Haiku em `mechanical` e `docs`, como hoje. |

## 4. Execução

- **Roteamento:** as funções de execução vão sempre para o Codex. A regra de proporção sai (Task 2).
  - O `Requer:` do cartão continua mandando: tarefa que precisa de internet, navegador ou skill só do Claude vai para o Claude.
  - O teto semanal por função (`maxWeekly`) continua: acima dele, a ponte reserva a execução para o Claude (motivo `ceiling`).
- **Paralelismo:**
  - até 5 tarefas em andamento;
  - o Codex com até 5 execuções simultâneas;
  - o Claude, no fallback, com até 2.
  - Os números valem pelo texto da skill desde a Task 1. Depois da Task 2, passam a vir de `roles.json` (`_routing.parallel`).
  - Tarefas que disputam o mesmo arquivo continuam em série.
- **Freio do teto:** com o uso semanal do Codex acima de 60%, o orquestrador baixa o paralelo do Codex para 3.
- **Fallback:** quando a ponte devolve `reserved`:
  - ela mesma cria a worktree e a branch (Task 3);
  - quando o agente do Claude termina, o orquestrador registra o fim com `delegate.mjs settle <id> DONE|BLOCKED --commit <sha>`;
  - uma reserva sem `settle` é trabalho abandonado, e não entrega.
- **PR com partes dos dois fornecedores.** Acontece quando um cartão tem `Requer:` ou quando a troca é por teto:
  - os cartões seguem em série na mesma branch;
  - cada parte é revisada pelo fornecedor que não a escreveu;
  - a final é a do revisor do Claude da tabela da seção 5 pelo nível do PR, sobre o HEAD, depois de as duas revisões aprovarem.
- **Registro do executor:**
  - o corpo de todo PR da V4 traz `Fluxo: V4`, `Executor: codex|claude|misto` e a linha `Cartões: <id> <executor>, ...`, escritos pelo orquestrador a partir da saída da ponte de cada despacho (`executor` ou `routedTo`). Isso vale também antes da Task 3, quando a reserva ainda não grava o executor no `meta.json`;
  - a política de merge lê as duas linhas (Task 6);
  - a medição conta um PR misto como uma entrega `misto`, ligando os cartões pela cadeia de `Base:` gravada no `meta.json` (Task 3).

## 5. Revisão

**Uma revisão por PR**, sempre feita pelo fornecedor que não executou, com o teto de rodadas da V3 (simples: 1 rodada e 1 conferência; média e alta: 2). Quem itera com o executor é o próprio revisor.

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

- **`review-record:`:** `cruzada` e `final` vêm das revisões registradas, e `chamadas` conta as chamadas de revisão de cada fornecedor.
- **Compatibilidade:**
  - em `aviso`, o guard aceita a linha `final-review` de qualquer revisor, como hoje;
  - hoje, em `valer`, a política de merge (`merge-policy.mjs`) só aceita `tech-lead` ou Argos como final de média;
  - a Task 6 faz o guard e a fila passarem ao avaliador o `Fluxo:` e o `Executor:` do corpo do PR e os níveis liberados do repositório (`v4Levels` no `gravity-map.json`);
  - em `aviso`, a final leve de simples e média vale desde a Task 1; `v4Levels` (`gravity-map.json`, Task 6) controla só o `valer`, onde a final leve só vale num nível liberado. Fora dele, exige `tech-lead` ou `argos`;
  - a política passa a validar as combinações desta tabela, com o executor tirado da linha `Cartões:` (um `Executor:` divergente bloqueia):
    - a cruzada sempre do fornecedor oposto ao executor de cada parte, com as duas cruzadas no PR misto;
    - a final pesada (`tech-lead` ou `argos`) aceita em qualquer nível e para qualquer executor, desde que a cruzada esteja certa;
    - a final leve (`cross-reviewer` ou `codex`) aceita só no simples e na média, do fornecedor oposto ao executor e num nível liberado;
    - as regras da V3 para PR sem `Fluxo: V4`.
  - A Task 6 bloqueia a Onda 3.
- **Depois do teto:**
  - a correção é conferida pelo fornecedor oposto ao autor dela;
  - quando o Codex confere e existe o id de um parecer da ponte, é `review --delta <id>`;
  - quando não existe esse id (o parecer anterior foi de um agente do Claude), é a conferência manual só leitura (`codex exec ... -s read-only`), com o parecer do Claude, o SHA revisado e o diff da correção;
  - o que continuar demonstrado vira `BLOCKED`, e quem decide é o revisor final da tabela.
- **Exceção do PR só de texto pequeno:** continua como na V3.

## 6. O que fica igual e o que sai

- **Fica:**
  - níveis, piso por caminho e promoção tardia;
  - teto de rodadas, conferência do delta e `BLOCKED` depois do teto;
  - `integrate` em todo PR;
  - teste de aceitação antes e segurança na alta;
  - `release-verifier`;
  - fila em `aviso`;
  - as fases de ativação da V3, com a evidência ajustada na seção 8.
  - Também continuam bloqueando o `valer` a UMB-244, a UMB-245, a UMB-246, a UMB-248 e a UMB-249.
- **Sai:**
  - a regra de proporção;
  - a revisão cruzada como etapa separada da final;
  - o redespacho com `DELEGATE_IGNORE_RESERVE` para manter o fornecedor, depois da Task 2;
  - o limite de 2 implementações simultâneas por fornecedor.

## 7. Economia da revisão

- **O revisor lê o diff inteiro, sempre.** O grafo serve antes, para localizar dependências e chamadores e limitar a leitura complementar. Em repositório com `graphify-out/graph.json`, `tech-lead`, `cross-reviewer` e `security-reviewer` rodam `graphify affected <arquivos do diff>` e `graphify query` antes de abrir arquivos fora do diff. Na worktree, passam `--graph <checkout principal>/graphify-out/graph.json`. O grafo de código não cobre Markdown nem arquivos novos da worktree, e por isso não substitui a leitura do diff.
- **Grafo no `claude-setup`.** Ganha o grafo, grátis e só da árvore de sintaxe, e entra na lista do contexto local. O `claude-context` fica de fora, porque é quase todo Markdown e o grafo de código não ajuda ali.
- **Escopo menor por revisão.** `--card`, `--level` e `--delta`, todos já na ponte.
- **Skills do skills.sh.** O relatório da pesquisa é a Task 5. Adotar uma skill de terceiros é cartão próprio, com custo e risco de cadeia de suprimento à vista, e pede o ok do Alify se custar algo.

## 8. Riscos, medição e reversão

| Risco | Mitigação |
|---|---|
| O teto semanal do Codex vira o limite de vazão, e o paralelo maior o gasta mais rápido. | O freio de 60%, o fallback no Claude e o `usage` no início de cada sessão. |
| O limite de 5 horas do Opus pesa mais. | O `tech-lead` só na alta, o grafo antes de abrir arquivos fora do diff e uma chamada por rodada. |
| Uma camada a menos no simples e na média. | A revisão sombra (abaixo) e a medição de escapes por nível. |
| O mesmo executor em quase tudo concentra os pontos cegos dele. | A revisão é sempre do outro fornecedor, e os gates seguem com lente própria. |
| O token da conta no ambiente do Codex ou da Verificação. | O `review` recebe a base como SHA, depois de um `fetch` autenticado à parte, e só roda se esse `fetch` passou. A Task 3b, a primeira tarefa de código, tira os tokens (`GH_TOKEN`, `GITHUB_TOKEN`) e as variáveis `DELEGATE_*` do ambiente da Verificação e do comando do `integrate`. |

- **Evidência para a ativação (substitui o `so-final = 0` da V3 na Onda 3).**
  - Os 10 primeiros PRs simples e os 10 primeiros de média da V4 ganham também uma revisão sombra do `tech-lead`, sem poder de veto.
  - Depois deles, 1 de cada 5.
  - Cada sombra concluída é registrada no PR como `shadow-review: APPROVE|CHANGES_REQUIRED tech-lead <sha> achados=<n>`, onde `n` é o número de Critical e Important que só ela achou. Só conta a sombra cujo `<sha>` é igual ao HEAD mergeado.
  - Por decisão da revisão do PR #93, um achado fora do HEAD mergeado zera a amostra da sombra. Esta regra é mais rígida que a letra original desta seção.
  - A medição conta as sombras à parte do `so-final` (Task 7). PR sem sombra não entra na amostra; PR com sombra e `achados=0` entra como observado sem achado.
  - **O cartão de ativação da Onda 3 só libera um nível quando:**
    - a amostra daquele nível tem pelo menos 10 PRs com sombra, numa janela de pelo menos 5 dias;
    - a sombra não achou nenhum Critical nem Important que a revisão única deixou passar.

    Liberar um nível é pôr esse nível em `v4Levels` do repositório. Um achado zera a contagem daquele nível e o tira de `v4Levels`, então a final volta ao `tech-lead` com o repositório ainda em `valer`, até uma nova amostra limpa. A conferência vem depois da UMB-249.
- **Escape.** O orquestrador:
  - atribui o escape na issue dele, registrando o PR de origem e se a revisão única deixou passar;
  - aciona a volta do `tech-lead` como final da média quando a atribuição é à revisão única;
  - avisa o Alify.

  É o gatilho de reversão da V3, §10, com o dono definido.

## 9. Transição

A V4 entra por partes, cada uma no merge da sua tarefa:

| Merge | O que passa a valer | Até lá |
|---|---|---|
| Task 1 (texto) | a revisão única com as assinaturas; o paralelismo e o freio, com os números no texto; as linhas `Fluxo: V4` e `Executor:` no corpo do PR; a conferência manual sem id; o `review` com base em SHA, condicionado ao `fetch` | V3 |
| Task 3b (ambiente), a primeira tarefa de código, junto da Task 1 | Verificação e `integrate` sem tokens nem `DELEGATE_*` | o `integrate` da Task 1 e o da própria 3b são feitos à mão: `fetch` autenticado, worktree temporária com o merge da base sem commit, e a verificação rodada com `env -u GH_TOKEN -u GITHUB_TOKEN`. O orquestrador registra a linha `integrate: PASS head=<sha> base=<sha>`. Nenhum outro PR entra antes da 3b; a Task 4 pode correr junto, mas o `integrate` e o merge dela esperam a 3b. |
| Task 2 (roteamento) | sem reserva por proporção; os números do paralelo vêm de `roles.json`; a skill `start` deixa de ler `_routing.share` | uma reserva por proporção é contornada com `DELEGATE_IGNORE_RESERVE=1`, com o motivo "V4, Task 2 pendente" |
| Task 3 (reserva) | a ponte cria a worktree na reserva; `settle` registra a entrega; a cadeia de `Base:` liga o PR misto | worktree à mão |
| Tasks 6 e 7 (política e sombra) | as assinaturas da V4 valem em `valer`; a amostra da sombra é medida | só `aviso` |

- **PR em trânsito:** segue a regra da sua abertura. PR sem a linha `Fluxo: V4` no corpo segue a V3.
- **Da V3, já estão na `main`:** a Onda 1 e as Tasks 11, 12, 13, 14, 15, 16, 17 e 17a (PRs #74 a #87). As Tasks 18, 19 e 20 e a Onda 3 seguem no plano da V3, executadas pelo fluxo da V4.

## 10. Fora do escopo

- **Ativar o `valer` em qualquer repositório:** segue na Onda 3 da V3, com a evidência da seção 8.
- **Mudar os níveis, o piso ou o teto de rodadas.**
- **Mudar o Argos:** segue na Task 18 da V3.
- **Instalar uma skill de terceiros:** é um cartão próprio, depois do relatório.
