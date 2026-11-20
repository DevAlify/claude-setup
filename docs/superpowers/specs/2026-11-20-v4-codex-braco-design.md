# V4: o Codex como braço de execução

**Estado:** decisões confirmadas pelo Alify em 20/11/2026 ("Confirmo a V4"). Esta spec registra o que foi combinado; o plano é `docs/superpowers/plans/2026-11-20-v4-codex-braco.md`.

**Base:** a V3 (`2026-11-19-fluxo-por-gravidade-design.md`) continua valendo em tudo o que esta spec não muda: níveis, piso por caminho, teto de rodadas, conferência do delta, `integrate`, fila em `aviso` e as fases de ativação.

## 1. Por que mudar (o que se viu em 20/11/2026)

- **A divisão do trabalho entre os dois fornecedores gerou a maior parte do atrito.** A regra de proporção (Claude com pelo menos 40% das decisões) trocou o fornecedor no meio de tarefas. Isso trouxe:
  - redespachos com `DELEGATE_IGNORE_RESERVE`, cuja variável vazou para a suíte e quebrou a Verificação;
  - testes guardados em stash por estarem "fora do escopo" do cartão;
  - worktrees criadas à mão a cada reserva;
  - a regra de autoria mista, que exigiu duas revisões cruzadas por tarefa.
- **Quando o Codex implementa, o PR passa por duas revisões do Claude:** a cruzada (Sonnet, até 2 rodadas) e a do `tech-lead` (Opus). Uma delas sobra.
- **O `integrate` não é revisão.** Ele roda os testes do próprio autor sobre o código juntado com a `main` e pega conflito e quebra entre PRs (pegou três hoje), mas não pega erro de lógica.
- **A revisão do Claude achou a maior parte dos Important do dia:**
  - `BLOCKED` escondido atrás de comentário HTML;
  - CI vermelho que não bloqueava;
  - trava que nunca soltava;
  - `meta.json` ilegível rebaixando a revisão.
- **A segurança achou os dois mais graves**, que nenhuma outra etapa pegou:
  - o código de um PR de terceiro rodando na máquina do Alify antes da autorização;
  - o `--card` capaz de mandar um `.env` ao Codex.

## 2. Decisões do Alify (20/11/2026)

1. **O Codex executa.** Implementação e testes vão para o Codex, que toca uma frente com os subagentes dele, seguindo o setup. O limite de execuções simultâneas sobe (seção 4).
2. **O Claude orquestra e revisa.** Em toda sessão, o Claude orquestra, revisa e cuida de segurança, pesquisa, texto e mockup. Quando o Codex bate o teto, o Claude executa entre os subagentes.
3. **Uma revisão do Claude por PR**, em vez de duas.
4. **Ficam sempre:** o `integrate` em todo PR e a segurança na alta.
5. **Teto do Codex:** o Claude executa e o Codex revisa, para quem fez não aprovar.
6. **Economia da revisão:** o grafo (graphify) vira requisito dos revisores, e skills que barateiem a revisão são pesquisadas no skills.sh (seção 7).

## 3. Papéis

| Quem | Faz |
|---|---|
| Claude, orquestrador (todas as sessões) | Divide o trabalho, escreve cartões, despacha, decide dentro da spec, cuida do Linear e do `## Status`. Não lê código nem diff. |
| Codex, o braço | Implementação, testes de aceitação (antes, na alta), correções e texto de código. Usa os papéis sincronizados pelo `sync-codex`. |
| Agentes do Claude | Revisão (`cross-reviewer`, `tech-lead`), `security-reviewer`, pesquisa, `docs-writer` de texto público, `mockup-designer` e o que pedir internet ou navegador (`Requer:`). |
| Claude, fallback | Executa só quando o Codex está no teto, com o mesmo agente da função (`backend-engineer`, `test-engineer` etc.) em Sonnet. |

## 4. Execução

- **Roteamento:** as funções de execução vão sempre para o Codex. A regra de proporção sai.
  - O `Requer:` do cartão continua mandando: quando a tarefa precisa de internet, navegador ou skill só do Claude, vai para o Claude.
  - O teto semanal por função (`maxWeekly`) continua: acima dele, a ponte reserva a execução para o Claude.
- **Paralelismo:**
  - até 5 tarefas em andamento;
  - o Codex com até 5 execuções simultâneas, no número que fica em `roles.json` (`_routing.parallel.codex`);
  - o Claude, no fallback, com até 2.
  - Tarefas que disputam o mesmo arquivo continuam em série. Revisões e gates podem rodar juntos.
- **Freio do teto:** com o uso semanal do Codex acima de 60%, o orquestrador baixa o paralelo do Codex para 3, para o teto não chegar no meio de uma tarefa.
- **Fallback:** quando a ponte devolve `reserved` por teto, ela mesma cria a worktree e a branch e grava no `meta.json` o executor `claude`, a `branch` e a `worktree`. O orquestrador despacha o agente indicado em `routedTo`.
- **Troca no meio da tarefa:** só acontece por teto. Os cartões seguintes vão para o Claude, e cada parte é revisada pelo fornecedor que não a escreveu (a autoria mista fica só nesse caso).

## 5. Revisão

**Uma revisão por PR**, sempre feita pelo fornecedor que não executou, com o teto de rodadas da V3 (simples: 1 rodada e 1 conferência; média e alta: 2). Quem itera com o executor é o próprio revisor. A aprovação dele é a final, exceto onde a tabela diz outra coisa.

| Executou | Nível | Revisão (itera) | Final | Também roda |
|---|---|---|---|---|
| Codex | simples | `cross-reviewer` (Sonnet) | o mesmo revisor | `integrate` |
| Codex | média | `cross-reviewer` (Sonnet) | o mesmo revisor | `integrate` e os gates com gatilho |
| Codex | alta | `tech-lead` (Opus) | o `tech-lead` | teste de aceitação antes, `security-reviewer` antes da final e `integrate` |
| Claude (fallback) | simples ou média | Codex, `review --level <nível> --card <cartões>` | o `APPROVE` do Codex | `integrate` |
| Claude (fallback) | alta | Codex, `review --level alta --card <cartões>` | o `tech-lead` | `security-reviewer` e `integrate` |

- **Registro:** a revisão única publica duas linhas no PR, com o mesmo revisor e o mesmo SHA: `cross-review: APPROVE <revisor> <sha>` e `final-review: APPROVE <revisor> <sha>`. Com isso o guard e a política de merge (`merge-policy.mjs`) seguem iguais, sem código novo. O `review-record:` leva `cruzada` e `final` dessa mesma revisão.
- **Depois do teto:** a correção é conferida pelo fornecedor oposto ao autor dela (`review --delta` quando o Codex confere). O que continuar demonstrado vira `BLOCKED`, e quem decide é o revisor final da tabela.
- **Argos:** nos repositórios dele, continua sendo a revisão final, como hoje.
- **Exceção do PR só de texto pequeno:** continua como na V3.

## 6. O que fica igual e o que sai

- **Fica:**
  - níveis, piso por caminho e promoção tardia;
  - teto de rodadas, conferência do delta e `BLOCKED` depois do teto;
  - `integrate` em todo PR;
  - teste de aceitação antes e segurança na alta;
  - `release-verifier`;
  - fila em `aviso`;
  - as fases e os critérios de ativação da V3.
  - Também continuam bloqueando o `valer` a UMB-244, a UMB-245, a UMB-246, a UMB-248 e a UMB-249.
- **Sai:**
  - a regra de proporção (`_routing.share`);
  - a revisão cruzada como etapa separada da final;
  - a autoria mista fora da troca por teto;
  - o redespacho com `DELEGATE_IGNORE_RESERVE` para manter o mesmo fornecedor;
  - o limite de 2 implementações simultâneas por fornecedor.

## 7. Economia da revisão

- **Grafo primeiro, como requisito dos revisores.** Em repositório com `graphify-out/graph.json`, `tech-lead`, `cross-reviewer` e `security-reviewer` começam por `graphify affected <arquivos do diff>` e `graphify query "<pergunta>"`, e abrem só o que o grafo apontou. Na worktree, passam `--graph <checkout principal>/graphify-out/graph.json`.
- **Grafo onde se revisa mais.** O `claude-setup` e o `claude-context` ganham o grafo, que é grátis e feito só da árvore de sintaxe (`graphify extract . --code-only`), e entram na lista do contexto local.
- **Escopo menor por revisão.** `--card` com os cartões da tarefa, `--level` com a força certa e `--delta` depois do teto, tudo já na ponte.
- **Skills do skills.sh.** A pesquisa das skills que barateiam a revisão sai num relatório anexo ao plano. Adotar uma skill de terceiros é um cartão próprio, com custo e risco de cadeia de suprimento à vista, e pede o ok do Alify se custar algo.

## 8. Riscos, medição e reversão

| Risco | Mitigação |
|---|---|
| O teto semanal do Codex vira o limite de vazão, e o paralelo maior o gasta mais rápido. | O freio de 60% (seção 4), o fallback no Claude e o `usage` no início de cada sessão. |
| O limite de 5 horas do Opus pesa mais. | O `tech-lead` só na alta, o grafo primeiro e uma chamada por rodada. |
| Uma camada a menos no simples e na média. | A medição (Task 16, depois da UMB-249) acompanha escapes por nível. Um escape na média atribuível à revisão única devolve a média ao `tech-lead` como final. |
| O mesmo executor em quase tudo concentra os pontos cegos dele. | A revisão é sempre do outro fornecedor, e os gates (segurança, aceite) seguem com lente própria. |

## 9. Transição

- A V4 passa a valer no merge da Task 1 do plano (o texto da skill `delegate`, dos agentes e do `CLAUDE.md`). PR aberto antes disso segue a regra da sua abertura.
- Da V3 já estão na `main`:
  - a Onda 1;
  - as Tasks 11, 12, 13, 14, 15, 16, 17 e 17a;
  - os PRs #74 a #87.
- O que falta da V3 (Tasks 18, 19, 20 e a Onda 3) segue no plano da V3, executado pelo fluxo da V4.

## 10. Fora do escopo

- **Ativar o `valer` em qualquer repositório:** segue na Onda 3 da V3.
- **Mudar os níveis, o piso ou o teto de rodadas.**
- **Mudar o Argos:** segue na Task 18 da V3.
- **Instalar uma skill de terceiros:** é um cartão próprio, depois do relatório.
