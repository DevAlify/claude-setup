# P6: mapa do setup atual (claude-setup, base para a V2)

Lido em 11/11/2026, só leitura. Raiz: `C:/Users/alify/.claude` (abreviada `~/.claude`). Caminhos `arquivo:linha` são relativos à raiz. Nada aqui vem de web: esta frente é só o estado local.

## (a) Fluxo atual, da ideia ao merge

| # | Etapa | Quem | Modelo | Fonte |
|---|---|---|---|---|
| 1 | Brainstorm → spec aprovada → writing-plans (plano com `## Status`) | Claude, sessão de decisão (chat novo) | Opus medium | CLAUDE.md:12, :18, :20 |
| 2 | Abrir sessão de execução com skill `start`: lê só `## Status`, issues In Progress/In Review, `usage --claude`, confere o modelo | Claude, chat novo | Sonnet | skills/start/SKILL.md:10-14 |
| 3 | Escrever cartão (template) por tarefa; "tarefas pequenas da mesma natureza vão num cartão só" | orquestrador | Sonnet | skills/delegate/SKILL.md:38 |
| 4 | Issue no Linear → "In Progress" | orquestrador | Sonnet | SKILL.md:39 |
| 5 | `delegate.mjs run <card>` em background (máx. 2 pesados ao mesmo tempo); a ponte roteia pela reserva | ponte → Codex | ver tabela de funções abaixo | SKILL.md:40; delegate.mjs:291-324 |
| 6 | Ler `summary <id>` (≤12 linhas), agir pelo status (resume, plano B, redespacho único) | orquestrador | Sonnet | SKILL.md:41-50; delegate.mjs:381-401 |
| 7 | Revisão cruzada, outro fornecedor, teto 2 rodadas (2ª incremental) | Codex→Claude `cross-reviewer` Sonnet; Claude→`delegate.mjs review` Sol low/medium | | SKILL.md:51, :64 |
| 8 | Push da branch, `gh pr create`, Linear "In Review" | orquestrador | Sonnet | SKILL.md:52-53 |
| 9 | Revisão final pelo fornecedor que não implementou | `agent/*`: `tech-lead` (Opus, 1 chamada); `feat/*`: Argos (Sol high, VPS) revisa e mergeia; fora da org: `tech-lead` | | SKILL.md:54-58; CLAUDE.md:41 |
| 10 | Segurança por leva: último PR com label `no-automerge`, `security-reviewer` | Claude | Sonnet | SKILL.md:59; agents/security-reviewer.md:5 |
| 11 | Merge (`gh pr merge`), worktree removida, `## Status` e Linear atualizados | orquestrador / Argos | | SKILL.md:60-61 |

Tabela de funções (fonte única `skills/delegate/roles.json:1-9`; a tabela do SKILL.md:10-21 cede a ela, :23):
- `spec` Claude opus; `final-review` Claude opus + `tech-lead`.
- `mockup` Codex gpt-6-astra/high, sem agente, skills de design, teto 40%, plano B Sol medium → `wait`.
- `frontend` / `backend` Codex gpt-6.1-sol/medium + `frontend-implementer`/`backend-engineer`, teto 70%, plano B Claude sonnet com o mesmo agente.
- `mechanical` Codex gpt-6-luna/low, skill ponytail, teto 85%, plano B Claude haiku.
- `review` Codex Sol low (`riskEffort` medium com `Risco: alto`), agente `cross-reviewer`.

Os 5 agentes (`agents/*.md`): `backend-engineer` (sonnet, edita, :5), `frontend-implementer` (sonnet, edita, só transcreve mockup aprovado, :11-18), `cross-reviewer` (sonnet, só leitura, JSON do review.schema, :21-30), `security-reviewer` (sonnet, só leitura, veredito APPROVE/APPROVE_WITH_NOTES/BLOCK, :26), `tech-lead` (opus, só leitura, com WebFetch/WebSearch, :4-5). Nenhum agente de pesquisa/arquitetura no planejamento: a sessão de decisão é o próprio chat Opus.

Regra que a V2 quer mudar: "Subagente Claude implementando só quando o Codex estiver sem limite (`rate_limited`), fora do ar ou quando a tarefa precisar de algo que só existe aqui" (CLAUDE.md:42) e "Toda implementação de spec ou plano aprovado ... vai para o Codex" (CLAUDE.md:37).

## (b) Contratos existentes

**Cartão** (`skills/delegate/card-template.md:1-11`): `Issue`, `Função`, `Repositório` (caminho absoluto), `Base`, `Risco: normal|alto`, `Spec/plano`, `Objetivo` (1 a 3 linhas), `Arquivos permitidos` (globs), `Critérios de aceite` (lista), `Verificação` (comando sem rede). Obrigatórios na ponte: Issue, Função, Repositório, Objetivo, Critérios de aceite, Verificação (delegate.mjs:14, :142-147). `Base` cai em `main` (:304). Sem segredo no cartão (SKILL.md:30).

**Prompt montado pela ponte** (delegate.mjs:151-160): corpo do agente + "Use as skills: ..." + cartão + "Não faça commit: a ponte commita ... commit_message (uma linha em inglês no padrão conventional commits)".

**Retorno de execução** (`result.schema.json:1-26`, imposto com `--output-schema`, delegate.mjs:164-165): `status` ∈ DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT; `summary`; `files[{path,reason}]`; `verification{command,output}`; `risks`; `commit_message`. Os agentes Claude devolvem o mesmo em texto (agents/backend-engineer.md:48-55).

**Status da ponte além do schema** (delegate.mjs:239, :295-296, :435): `failed` (com `failReason: capacity`, `commitError`, `installError`), `rate_limited`, `reserved` (destino Claude), `waiting` (fila até o reinício semanal), `running`. Saída 1 para failed/rate_limited/reserved/waiting; 0 para o resto, inclusive `CHANGES_REQUIRED` (SKILL.md:64).

**Revisão** (`review.schema.json:1-24`): `verdict` ∈ APPROVE | CHANGES_REQUIRED; `summary`; `findings[{severity: Critical|Important|Minor, file, line (int), problem, fix}]`. Rodada 2 só depois de rodada 1 com CHANGES_REQUIRED; 3ª recusada (delegate.mjs:356-357). Resume tem teto próprio `MAX_FIX_ROUNDS = 2` (:13, :334).

**Resumo para o orquestrador** (delegate.mjs:381-401): até 12 linhas de 200 caracteres: id/status/modelo/commit, worktree/branch, erros, outOfScope, summary, verificação (1ª linha), riscos, até 5 arquivos, achados não Minor.

**Logs**: `%LOCALAPPDATA%/agent-runs/<id>/` com card.md, prompt.md, install.txt, events.jsonl, stderr.txt, final.json/review.json, meta.json (usage, failReason, headSha, round) (SKILL.md:73).

## (c) Como a ponte commita hoje

- Worktree nova por `run`: `<pai-do-repo>/.worktrees/<repo>-<id>`, branch `agent/<id>`, id = `<issue>-<função>-<base36>`, a partir de `origin/<Base>` depois de `git fetch` (delegate.mjs:299-304, :214-216). Worktree existente é erro (:302).
- O Codex roda em `workspace-write` e não commita (o `.git` fica só leitura na sandbox: memory/codex-modelos-e-creditos.md:21). Ao terminar com DONE/DONE_WITH_CONCERNS, a ponte faz `git add -A` e **um** `git commit -m <commit_message>` com trailer `Co-Authored-By: Codex (<modelo>)` (delegate.mjs:241-251, :173-174).
- Arquivo fora de `Arquivos permitidos` só rebaixa para DONE_WITH_CONCERNS; **entra no commit mesmo assim** (`add -A` vem depois, :246-249).
- Cada `resume` (correção ou resposta a NEEDS_CONTEXT) gera **mais um** commit no mesmo branch (mesma `finish`, :344). Revisão não commita (sandbox `read-only`, :170-171).
- Resultado: **um commit por execução, que é um commit por cartão** (mais um por rodada de correção). A granularidade é decidida pelo tamanho do cartão, não por mudança lógica.
- Conflito com commit atômico: SKILL.md:38 ("Tarefas pequenas da mesma natureza vão num cartão só") e memory/feedback-economia-com-qualidade.md:21 juntam várias alterações num cartão, logo num único commit de uma linha. Um cartão de 3 renomeações vira 1 commit misturado; reverter uma exige reverter as 3. **Sim, conflita** com o pedido (3) da V2. A regra existe por economia (menos despachos), não por qualidade (mesmo arquivo, :25).
- No caminho Claude (subagente), a regra é só "Commitar na branch atual com mensagem em inglês no padrão do repo" (agents/backend-engineer.md:34; frontend-implementer.md:40), sem regra de granularidade. Os planos do superpowers dizem "Cada tarefa é um commit" (docs/superpowers/plans/2026-10-21-fluxo-economico.md:7) e trazem o `git commit -m` pronto em cada tarefa (ex.: plano 2026-10-01:291, :545; plano 2026-10-21:139, :239).

## (d) Decisões do Alify que a V2 respeita ou revoga explicitamente

| Decisão | Data | Fonte |
|---|---|---|
| Processo superpowers; escopo ponytail; TDD em dinheiro, segurança, regra de negócio, bug | | CLAUDE.md:12-14 |
| Sessão de decisão Opus medium, execução Sonnet, chat novo, nunca `--resume`, uma onda por sessão, `## Status` em todo plano | 21/10 | CLAUDE.md:16-20; memory/fluxo-de-sessoes.md:10-11 |
| Orquestrador não lê código/diff/log; resultado via `summary` | 21/10 | CLAUDE.md:21; spec 2026-10-21:158-163 |
| Modelos Claude pelo apelido; `fable` só por escalada com ok prévio (crédito pago) | 16/10, 21/10 | CLAUDE.md:22, :27-31 |
| Revisor nunca abaixo de `sonnet` | | CLAUDE.md:33 |
| "Claude orquestra, Codex executa"; Claude implementa só como plano B (**alvo de revogação na V2**) | 01/10 | CLAUDE.md:36-42; spec 2026-10-01:7 |
| Revisão cruzada de outro fornecedor, 2 rodadas no máximo, esforço por risco | 21/10 | CLAUDE.md:40; spec 2026-10-21:165-171 |
| Revisão final pelo fornecedor que não implementou: Argos em `feat/*`, `tech-lead` em `agent/*` e fora da org | 21/10 | CLAUDE.md:41; spec 2026-10-21:173-180 |
| Reserva A + C: tetos 40/70/85%, revisão sempre liberada, plano B nunca em Opus, mockup espera | 05/10, 21/10 | memory/feedback-reserva-revisao-codex.md:8-14 |
| Merge em `main` só com revisão cruzada aprovada; limite zerado = revisão vira pendência no Linear | 04/10 | memory/codex-modelos-e-creditos.md:27 |
| Economia sem perder qualidade: mantém TDD, cruzada, final, suíte; corta repetição; "qualidade vence" no desempate | 08/10 | memory/feedback-economia-com-qualidade.md:10-23 |
| Máx. 2 trabalhos pesados em paralelo; suíte completa uma vez por branch | 08/10 | idem:19 |
| Tarefas pequenas da mesma natureza num cartão (**conflita com commit atômico**) | 08/10 | idem:21 |
| Uma revisão forte do plano pelo Opus; nada de rodadas de revisão de plano no Codex | 08/10 | idem:17 |
| Execução sempre por subagentes + revisor, sem perguntar | 01/10 | memory/feedback-execucao-por-subagentes.md:11 |
| `security-reviewer` por leva, BLOCK segura o último PR | 21/10 | CLAUDE.md:32 |
| Codex local (mesmo pote que a nuvem), só via CLI | 01/10 | memory/codex-modelos-e-creditos.md:11, :17 |
| Astra só em mockup | 01/10 | SKILL.md:27 |
| Mockup aprovado antes de qualquer mudança visível; revisão de UX antes do ok | 26/09, 13/10 | memory/feedback-mockup-antes-front.md:8-23 |
| shadcn + 21st.dev; Magic MCP é pago | 01/10 | memory/feedback-front-bibliotecas-componentes.md:11-15 |
| Auth.js estável padrão (backoffice é exceção) | 28/09 | memory/feedback-auth-padrao.md:11-13 |
| Código em inglês, UI/docs em português; chat em português; "Resposta objetiva:" no fim | 27/09, 03/10, 30/10 | memory/feedback-codigo-em-ingles.md:11; feedback-responder-em-portugues.md:8; feedback-resposta-objetiva.md:8 |
| Nada pago sem aviso; fonte oficial primeiro | 22/09, 01/10 | memory/pago-avisar-antes.md:11; feedback-fonte-oficial-primeiro.md:11 |
| Processos só morrem por PID; Chrome sempre isolado | 29/09, 26/09 | memory/feedback-matar-processo-por-pid.md:11; feedback-chrome-isolado.md:19-23 |
| Linear é a fila dos agentes, mantido em dia; workspace `syphrax` | 01/10, 20/10 | memory/feedback-linear-manter-atualizado.md:11; linear-workspace-certo.md:27 |
| `~/.claude` = repo pessoal DevAlify/claude-setup; mudança por branch+PR+cruzada; avisar pull na VM | 20/10 | memory/claude-config-sync.md:8-14 |
| Sem vault Obsidian; conhecimento pelo graphify de cada projeto | 16/09 | memory/sem-vault-grafos-por-projeto.md:11 |
| Org GitHub free: sem proteção de branch em privado; proteção é processo | 08/10 | memory/github-org-syphraax.md:25 |
| Plano "plano primeiro" num PR `feat/*`: label `no-automerge` (Argos mergeia na hora) | 13/10 | memory/github-org-syphraax.md:23 |

## (e) Consumo registrado

- Linha de base Claude (08 a 22/10, 14 dias, cada mensagem contada uma vez): `main:opus` 75% do consumo, 2,14 bi de cache lido; subagentes 25% (0,67 bi). Fonte: SKILL.md:70; spec 2026-10-21:137.
- 3 contas Pro duravam 2,5 a 3,5 dias cada (spec 2026-10-21:137). Comparar 3×Pro com 1×Max 5x ficou fora de escopo (:199; memory/fluxo-de-sessoes.md:18).
- Codex (mesma janela): 413 execuções, 295 revisões sobre código do Claude (41% dos tokens do Codex) contra 118 implementações; média 3,2 rodadas de revisão por entrega, máximo 20; 38 de 42 falhas eram "usage limit" lidas como `failed` (spec 2026-10-21:138-139).
- Primeiro E2E: Luna/low, 33 s, ~102k tokens de entrada (79k em cache) (memory/codex-modelos-e-creditos.md:21).
- Limites Plus por 5h (registrados em 01/10, fonte citada lá: learn.chatgpt.com/docs/pricing): Astra 5-45, Sol 15-160, Luna 350-3.000; Luna ~20x mais barato que Sol (idem:15). Não reconferido nesta frente.
- Tetos semanais por função: mockup 40%, frontend/backend 70%, mechanical 85%; revisão sem teto (roles.json:4-8).
- Ferramenta: `delegate.mjs usage --claude` lê `rate_limits` dos logs em `~/.codex/sessions` e tokens Claude de `~/.claude/projects/**/*.jsonl` dos últimos 7 dias (delegate.mjs:32-84).

## (f) Pontos frágeis e lacunas

1. **Granularidade de commit = tamanho do cartão** (seção c). Nenhum contrato pede commits por mudança lógica; `commit_message` é uma linha só (result.schema.json:24; delegate.mjs:158).
2. **`git add -A` commita arquivo fora do escopo** e lixo da worktree; o `outOfScope` só avisa (delegate.mjs:246-249).
3. **Claude só implementa como plano B**: os agentes `backend-engineer`/`frontend-implementer` existem, mas o fluxo normal não os usa no Claude (CLAUDE.md:42). Não há regra de divisão de trabalho Claude x Codex por tipo de tarefa.
4. **Nenhum papel de pesquisa no planejamento**: nenhum agente faz pesquisa de mercado/stack/provedor com prova e cenários; só o `tech-lead` tem WebSearch, e só na revisão final (agents/tech-lead.md:4).
5. **Status de planos desatualizado**: plano 2026-10-21 marca Task 9 como pendente (:28), mas o PR #33 foi mergeado em 22/10 (`git log`: 46e918e). O plano 2026-10-01 não tem `## Status` e mantém 42 caixas `- [ ]` (grep). A spec 2026-10-01 diz "Status: aguardando revisão" (:3) e cita `delegate.ps1`, `sync-codex.ps1` e `syphraax/claude-config` (:75-77, :101, :128), todos superados (plano 2026-10-01:26-27; memory/claude-config-sync.md:8).
6. **Pendências sem confirmação**: issues "Argos com conta dedicada" e "Uso semanal" ficaram fora porque só o Linear pessoal estava conectado (plano 2026-10-21:28, :899-902).
7. **Modelos Codex fixos por nome** em roles.json (gpt-6-astra, gpt-6.1-sol, gpt-6-luna), ao contrário da regra de apelidos do Claude (CLAUDE.md:27).
8. **Id de cartão sem issue**: mecânica sem issue gerou branch `agent/nenhuma-backend-...` (merge do PR #11, `git log` 8e51a93); rastreio Linear↔commit some.
9. **Sandbox sem rede**: `Verificação` precisa rodar offline; `npm ci` roda fora da sandbox antes (SKILL.md:38). Testes que dependem de rede ficam sem prova no Codex.
10. **Acentos corrompidos** no Codex via PowerShell 5.1 já custaram uma rodada (CLAUDE.md:38; plano 2026-10-21:27).
11. **sync-codex espelha só agentes de funções Codex** (sync-codex.mjs:38): `security-reviewer` e `tech-lead` não existem no Codex; o Argos tem prompt próprio fora deste repo.
12. **Caminhos de docs divergentes**: `tech-lead` lê `docs/specs/` e `docs/plans/` (agents/tech-lead.md:20); `start` lista `docs/superpowers/plans/` e `docs/plans/` (skills/start/SKILL.md:10); este repo usa `docs/superpowers/`.
13. **Memória com resíduos**: links quebrados (`[[hyperion-project]]` em github-account-devalify.md:17; `[[recolocacao-2026-09]]` em sem-vault-grafos-por-projeto.md:15 só existe em projects/*/memory); `linear-workspace-certo.md:3` descreve `umbraas` como pessoal, e o corpo (:27) corrige para `Umbra`; `sypherway-site.md` descreve marca aposentada; `codex-modelos-e-creditos.md:25` fala do semanal de 08/10 "ainda não claro"; `umbra-infra.md` está datado de 02/10 (:6).
14. **Tabela de funções duplicada** em CLAUDE.md, SKILL.md e roles.json, mantida à mão (SKILL.md:23 admite a divergência possível).
15. **Revisão final por Argos depende de infra externa** (VPS) e de travas que não estão neste repo; PR grande demais cai em `delegate.mjs review` (SKILL.md:56).

## (g) Convenções do repositório

- **Commits**: conventional commits em inglês na maioria: `feat(delegate):` 10, `fix(delegate):` 13, `docs:` 10, `chore:` 6, `memory:` 27, mais variantes livres (`rules:`, `spec:`, `skills:`, "Add memory: ...") (contagem de `git log --format=%s`). Trailer `Co-Authored-By` da sessão (plano 2026-10-21:20); commits da ponte com `Co-Authored-By: Codex (<modelo>)` (delegate.mjs:174). Sem travessão longo em commit (agents/backend-engineer.md:46).
- **Branches**: `agent/<issue>-<função>-<id>` (ponte); `feat/*`, `fix/*`, `chore/*`, `docs/*`, `memory/*`, `config/*` e nomes de tema (`fluxo-economico`) (merges no `git log`). Merge por PR com merge commit ("Merge pull request #N"), `gh pr merge --merge` (plano 2026-10-21:893).
- **Specs** (`docs/superpowers/specs/AAAA-MM-DD-<tema>-design.md`): título, data/autor/status, Objetivo ou Problema, Princípio, Decisões numeradas, Fora de escopo, Critérios de aceite (spec 2026-10-21:1-209). Português, sem travessão longo.
- **Planos** (`docs/superpowers/plans/AAAA-MM-DD-<tema>.md`): cabeçalho do superpowers (Goal, Architecture, Tech Stack, Spec), `## Global Constraints`, `## Desvios da spec`, `## Mapa de arquivos`, `## Status`, `### Task N` com passos em checkbox, teste que falha, comando e saída esperada, e o `git commit` pronto (plano 2026-10-21:1-30; plano 2026-10-01:13-52).
- **Memória**: um arquivo por fato em `memory/`, frontmatter `name`, `description`, `metadata.type` (feedback | project | reference), corpo com regra + **Why:** + **How to apply:** e links `[[...]]`; índice `memory/MEMORY.md` com uma linha por arquivo (ex.: memory/fluxo-de-sessoes.md:1-22; sync-codex.mjs:32). Pendência vai para o Linear, nunca para a memória (CLAUDE.md, seção Memória).
- **Testes da ponte**: `node --test "skills/delegate/test/*.test.mjs"`, Node 24 só com `node:*`, sem dependência npm (plano 2026-10-01:15; plano 2026-10-21:15-17); 84 chamadas `test(`/`it(` em delegate.test.mjs (grep).

## Não confirmado

- Se as issues "Argos: conta de Codex dedicada" e "Uso semanal" foram criadas no Linear `syphrax` (o Status diz que não; não consultei o Linear por regra desta tarefa).
- Se a comparação de 7 dias contra a linha de base (spec 2026-10-21:195) foi feita; não há número posterior no repo.
- Prompt, modelo e travas reais do Argos (vivem em `syphraax/ops`, fora deste repo); "Sol high" vem só de spec 2026-10-21:141 e SKILL.md:20.
- Se a VM deu pull e rodou `sync-codex.mjs` depois do PR #33.
- Limites e preços do Codex citados em 01/10 não foram reconferidos na fonte oficial nesta frente.

## O que isso implica para a V2

1. **Revogar por escrito** CLAUDE.md:37 e :42 ("Codex executa"; Claude só como plano B) e trocar por uma regra de divisão por tipo de tarefa, registrada em `roles.json` (que já tem `executor` por função), para Claude e Codex implementarem em paralelo. A revisão cruzada já cobre os dois sentidos (CLAUDE.md:40-41) e não precisa mudar.
2. **Revogar "tarefas pequenas da mesma natureza num cartão só"** (SKILL.md:38; memory/feedback-economia-com-qualidade.md:21) ou separar cartão de commit: o cartão pode juntar tarefas, mas o retorno passa a ter `commits: [{message, files}]` no `result.schema.json`, e a ponte faz um `git add -- <files>` + commit por item, recusando arquivo não listado ou fora de `Arquivos permitidos` (corrige também o `git add -A`, delegate.mjs:249). Teste novo em `delegate.test.mjs` (é regra de processo com TDD).
3. **Mesma regra para o caminho Claude**: os agentes `backend-engineer`/`frontend-implementer` (:34, :40) ganham "um commit por mudança lógica, conventional commits, corpo explicando o porquê, referência da issue"; o `cross-reviewer` passa a checar commits misturados.
4. **Exigir issue no cartão** (sem `nenhuma`) e pôr o id da issue no corpo do commit, para rastreio commit↔Linear.
5. **Criar o papel de pesquisa no planejamento** (lacuna 4): agente(s) Opus só leitura com WebSearch/WebFetch, contrato de saída com fonte por afirmação e seção "Não confirmado", e um passo de "cenários contra a proposta". Encaixa na sessão de decisão (CLAUDE.md:18) sem mexer na execução.
6. **Manter intactas** as proteções que o Alify já fixou como inegociáveis: TDD onde é obrigatório, cruzada de outro fornecedor com teto 2, revisão final pelo outro fornecedor, suíte antes do merge, plano B sem Opus, `fable` só com ok, mockup antes do front (seção d).
7. **Fonte única de papéis**: gerar a tabela do SKILL.md e do CLAUDE.md a partir do `roles.json` (ou só apontar para ele), em vez de três cópias (lacuna 14).
8. **Limpeza antes da V2** (mecânica, barata): atualizar `## Status` do plano 2026-10-21, pôr Status no plano 2026-10-01 e marcar a spec 2026-10-01 como superada; alinhar `docs/specs` x `docs/superpowers` no `tech-lead` e no `start`; corrigir links quebrados e descrições velhas da memória (lacuna 13).
9. **Medir de novo antes de mudar a distribuição**: rodar `usage --claude` e comparar com a linha de base de 08 a 22/10 (seção e); diluir implementação para o Claude aumenta `sub:` e pode reabrir a questão 3×Pro x Max, que exige preço da página oficial e aprovação (memory/pago-avisar-antes.md:11).
