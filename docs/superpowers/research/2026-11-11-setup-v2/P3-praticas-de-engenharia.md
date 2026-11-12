# P3: práticas de engenharia que o setup V2 deve carregar e fazer cumprir

Pesquisa feita em 11/11/2026. Cada afirmação tem a fonte ao lado (URL lida agora ou arquivo local com linha). Proposta minha aparece marcada como **Proposta**.

Legenda de enforcement (do mais fraco ao mais forte):
- **Texto**: regra no CLAUDE.md, no agente ou na skill. O modelo pode ignorar.
- **Cartão**: campo obrigatório no cartão da tarefa (a ponte pode recusar cartão incompleto).
- **Hook CC**: hook do Claude Code (`PreToolUse` etc.), bloqueia a ação do agente Claude.
- **Hook git**: `commit-msg`/`pre-commit` no repositório (lefthook ou husky); vale para Claude, Codex e humano.
- **CI**: verificação automática no PR (GitHub Actions). É o único gate que não depende de quem escreveu o código.

## 0. Estado atual do setup (o que já existe)

- A ponte do Codex faz `git add -A` e **um commit por cartão** com a `commit_message` devolvida pelo modelo: `C:/Users/alify/.claude/skills/delegate/delegate.mjs:249-250`. A mensagem é pedida "no padrão conventional commits" só por texto no prompt: `delegate.mjs:158`.
- Arquivo fora de "Arquivos permitidos" **também entra no commit**; só rebaixa o status para `DONE_WITH_CONCERNS`: `delegate.mjs:246-249`.
- Agentes Claude commitam "na branch atual com mensagem em inglês no padrão do repo": `agents/backend-engineer.md:34`, `agents/frontend-implementer.md:40`. Nenhuma regra de atomicidade.
- Cartão já tem Risco, Arquivos permitidos, Critérios de aceite e Verificação: `skills/delegate/card-template.md:5-11`.
- `settings.json` global não tem nenhum hook (busca por `hooks|PreToolUse|commit` sem resultado).
- Org GitHub no plano Free: "proteção de branch e rulesets não funcionam em repositório privado. A API responde 403": `memory/github-org-syphraax.md:25`.

## 1. Commits atômicos

- Git: `git add -p` serve para "Interactively choose hunks of patch between the index and the work tree and add them to the index" (https://git-scm.com/docs/git-add).
- Revert: "Given one or more existing commits, revert the changes that the related patches introduce, and record some new commits" (https://git-scm.com/docs/git-revert). Commit que mistura duas mudanças não se reverte pela metade.
- Bisect: "uses a binary search algorithm to find which commit in your project's history introduced a bug"; `git bisect run` usa saída 0 = bom, 1-127 (menos 125) = ruim, 125 = pula (https://git-scm.com/docs/git-bisect). Por isso **todo commit precisa compilar e passar nos testes**: commit quebrado vira 125 e cega a busca.
- Conventional Commits, FAQ sobre commit que cabe em mais de um tipo: "Go back and make multiple commits whenever possible" (https://www.conventionalcommits.org/en/v1.0.0/).
- Google: refatoração em mudança separada de feature ou bug fix (https://google.github.io/eng-practices/review/developer/small-cls.html).

**Regra verificável**: cada commit tem um único tipo Conventional e um único escopo, e o build + testes passam nele isolado.

**Como detectar mistura** (Proposta, heurística, sem ferramenta oficial que faça isso):
- subject com "and"/"e", vírgula ou dois verbos; corpo com lista de mudanças sem relação;
- diff que toca pastas de domínios diferentes, ou mistura arquivos de formatação em massa com lógica;
- commit com rename/move + mudança de lógica no mesmo arquivo.

**Enforcement**:
- Hook git `commit-msg` (commitlint) recusa subject fora do padrão. Não detecta mistura semântica.
- CI: job que roda build + testes **em cada commit do PR** (`git rebase --exec "<verificação>" origin/main` ou loop por `git rev-list`), não só no HEAD. Garante bisect útil.
- Ponte do Codex (mudança de código na V2): recusar commit quando houver arquivo fora de "Arquivos permitidos", em vez de commitar e marcar concern; e permitir uma lista `commits[]` no schema de resultado (mensagem + arquivos) para o Codex devolver mais de um commit por cartão.
- Revisor (cross-reviewer/tech-lead): item do checklist "cada commit é uma mudança lógica; refatoração separada de comportamento".
- **Onde texto não basta**: "commit atômico" só por regra no CLAUDE.md não muda nada, porque a ponte faz `git add -A` (`delegate.mjs:249`). O controle tem que estar no tamanho do cartão e na ponte.

## 2. Mensagens (Conventional Commits)

- Formato: `<type>[optional scope]: <description>` + corpo e rodapés opcionais (https://www.conventionalcommits.org/en/v1.0.0/).
- `feat` = nova funcionalidade, `fix` = correção; `fix` vira PATCH, `feat` vira MINOR, `BREAKING CHANGE` (rodapé) ou `!` vira MAJOR (mesma fonte).
- commitlint "helps your team adhere to a commit convention" e sugere lintar "right when they are authored" e no CI (https://commitlint.js.org/). Hook com husky: `npx --no -- commitlint --edit $1` em `.husky/commit-msg` (https://commitlint.js.org/guides/local-setup.html).
- Lefthook é "a Git hooks manager" com config YAML por evento (https://lefthook.dev/).

**Regra verificável**: `commitlint` passa em todos os commits do PR; rodapé `Refs: <ISSUE-ID>` do Linear presente (Proposta, para rastreabilidade).

**Enforcement**: hook git `commit-msg` + job de CI `commitlint --from origin/main --to HEAD`. O hook local pode ser pulado com `--no-verify`; por isso o CI repete.

## 3. Branch curta e PR pequeno

- Branch de feature curta: "the branch should only last a couple of days"; "Any longer than two days, and there is a risk of the branch becoming a long-lived feature branch"; para agentes, "the unit is one developer and their coding agents" (https://trunkbaseddevelopment.com/short-lived-feature-branches/).
- DORA (trunk-based): "Have three or fewer active branches", "Merge branches to trunk at least once a day", sem code freeze (https://dora.dev/capabilities/trunk-based-development/).
- DORA (small batches): trabalho em "hours to a couple days"; lote de "longer than a week to complete and check is too big"; lotes pequenos são "a safety net for AI adoption" (https://dora.dev/capabilities/working-in-small-batches/).
- Google: "100 lines is usually a reasonable size for a CL" e "1000 lines is usually too large"; "one self-contained change"; testes no mesmo CL (https://google.github.io/eng-practices/review/developer/small-cls.html).

**Regra verificável**: PR com até ~400 linhas alteradas (fora lockfile e gerados) e branch com até 2 dias; acima disso, o PR precisa de justificativa no corpo. (O número 400 é Proposta, entre os 100 "razoável" e 1000 "grande demais" do Google.)

**Enforcement**:
- Cartão: campo "Tamanho estimado" e "Fatiamento" no plano; o planejador quebra tarefa > 1 dia.
- CI: job que lê `git diff --shortstat origin/main...HEAD` e falha (ou rotula `size/L`) acima do limite.
- Squash merge "combines" os commits em um só; rebase merge mantém "all commits ... individually" (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/about-merge-methods-on-github). **Decisão para a V2**: se os commits do PR são atômicos e testados, usar rebase merge; squash apaga a granularidade que se trabalhou para ter.

## 4. Revisão de código: o que o revisor confere

Google lista: design, funcionalidade, complexidade, testes ("Will the tests actually fail when the code is broken?"), nomes, comentários (o porquê, não o quê), estilo (opcionais marcados "Nit:"), documentação (https://google.github.io/eng-practices/review/reviewer/looking-for.html).

**Regra verificável**: o parecer cobre cada item do checklist com OK/achado; achado tem arquivo:linha e severidade.

**Enforcement**: `review.schema.json` já existe na ponte (`skills/delegate/review.schema.json`); V2 adiciona campos obrigatórios por item do checklist (design, testes-falham-quando-quebra, complexidade, docs, commits atômicos, migração reversível, segredos). Schema obriga o revisor a responder cada item; texto livre não obriga.

## 5. Testes

- TDD: escrever o teste da próxima parte, fazer passar, refatorar (https://martinfowler.com/bliki/TestDrivenDevelopment.html).
- Pirâmide: "Write tests with different granularity" e "The more high-level you get the fewer tests you should have"; testes rápidos nas primeiras etapas do pipeline (https://martinfowler.com/articles/practical-test-pyramid.html).
- Google: CL que muda lógica vem com teste novo ou atualizado (small-cls, acima).

**O que roda em cada etapa** (Proposta, derivada da pirâmide):
| Etapa | Roda | Tempo alvo |
|---|---|---|
| pre-commit (hook git) | lint + typecheck + segredos nos arquivos staged | segundos |
| commit-msg | commitlint | segundos |
| PR (CI) | unitários + integração + build + commitlint + tamanho + segredos | minutos |
| pós-deploy | smoke de 1 fluxo crítico + health check | minutos |

**Regra verificável (TDD em dinheiro/segurança/bug, já regra da casa)**: no PR, existe um commit `test:` que falha sozinho antes do commit `fix:`/`feat:`. Verificável no CI rodando os testes no commit do teste (deve falhar) e no seguinte (deve passar). Proposta; dá trabalho, aplicar só a `Risco: alto`.

## 6. Integração contínua e gates

- Proteção de branch oferece "Require status checks before merging", "Require pull request reviews before merging", "Require linear history", "Require merge queue", "Require deployments to succeed before merging" (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches).
- Rulesets aparecem "for customers on GitHub Team and GitHub Enterprise plans" e podem "control commit metadata, such as commit messages" (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets).
- Plano Team lista "Protected branches", "Required pull request reviewers" e "Code owners" em repositórios privados; Free para organizações tem privados "with a limited feature set" (https://docs.github.com/en/get-started/learning-about-github/githubs-plans).
- Actions: Free para organizações tem "$12 USD of included compute usage per month"; Team, "$18 USD"; repositório público usa runner padrão de graça (mesma fonte).

**Consequência**: no Free com repositório privado, o CI **roda mas não bloqueia o merge**: a memória registra 403 ao ligar proteção (`memory/github-org-syphraax.md:25`). O gate real precisa ser o agente que faz o merge.

**Enforcement**:
- Hook CC `PreToolUse` com matcher `Bash` e `if: "Bash(gh pr merge*)"`: script consulta `gh pr checks` e `gh pr view --json reviewDecision` e nega com `permissionDecision: "deny"` se algo não estiver verde. Hooks `PreToolUse` "Can block it" via exit 2 ou `permissionDecision` deny; o campo `if` é "best-effort" e a doc diz para usar o sistema de permissões para allow/deny rígido; hook que estoura tempo não bloqueia salvo `"onFailure": "block"` (https://code.claude.com/docs/en/hooks).
- Também negar no hook: `git push --force` para `main`, `git commit --no-verify`, `git push origin main` direto.
- Argos (pr-reviewer do servidor) deve recusar merge com check vermelho. **Onde texto não basta**: sem plano Team, só hook + Argos seguram; humano no navegador continua podendo mergear.

## 7. ADR para decisões

- AD é "a justified design choice that addresses a functional or non-functional requirement that is architecturally significant"; ADR "captures a single AD and its rationale"; modelo popularizado por Nygard (2011) (https://adr.github.io/).

**Regra verificável**: PR que muda stack, provedor, contrato público, esquema de banco ou modelo de auth inclui `docs/adr/NNNN-titulo.md` (Contexto, Decisão, Consequências, Alternativas).
**Enforcement**: campo do cartão "Decisão arquitetural: sim/não"; se sim, CI checa que o diff contém arquivo novo em `docs/adr/`. Na sessão de decisão (Opus), a spec referencia o ADR. Encaixa direto na frente P4 (pesquisa de mercado): o ADR é onde a pesquisa e os cenários ficam registrados.

## 8. Versionamento e changelog

- SemVer: MAJOR para "incompatible API changes", MINOR para funcionalidade "backward compatible", PATCH para correções compatíveis; "Major version zero (0.y.z) is for initial development" (https://semver.org/).
- Ferramentas listadas pela própria spec do Conventional Commits para changelog/release: semantic-release, standard-version, conventional-changelog, git-cliff, commitizen e outras (https://www.conventionalcommits.org/en/about/).

**Regra verificável**: changelog e tag gerados a partir dos commits, nunca à mão.
**Enforcement**: CI de release (Proposta: git-cliff ou semantic-release; escolher na sessão de decisão). Para site/app sem consumidor de API externo, versionar é opcional; vale mais para pacotes e APIs (design system, backoffice API).

## 9. Migrações reversíveis

- Parallel change (expand/contract): "a pattern to implement backward-incompatible changes to an interface in a safe manner", em três fases: expandir, migrar clientes, contrair; "Most database refactorings follow the parallel change pattern" (https://martinfowler.com/bliki/ParallelChange.html).
- Coolify: rollback "deploys an older application image" e "does not reverse database migrations, restore persistent storage, or change external services" (https://coolify.io/docs/applications/deployments/rollbacks).

**Consequência**: no nosso deploy, rollback de imagem só é seguro se o esquema atual for compatível com o código anterior. Logo: migração destrutiva (drop/rename de coluna) nunca no mesmo PR da mudança de código que deixa de usar a coluna.
**Regra verificável**: PR com migração tem `Risco: alto`, migração só aditiva (expand) ou contração num PR separado depois que o código novo está em produção; down-migration ou plano de restauração descrito.
**Enforcement**: CI detecta arquivo em pasta de migração e exige label/linha no corpo "Fase: expand|contract"; script simples procura `DROP`/`RENAME` em migração de PR marcado `expand` e falha. Revisor tem o item no checklist.

## 10. Segredos

- Push protection "prevent hardcoded credentials ... from ever being pushed"; no nível de usuário cobre repositórios públicos; no nível de repositório "requires GitHub Secret Protection" (https://docs.github.com/en/code-security/secret-scanning/introduction/about-push-protection).
- Gitleaks: "detecting secrets like passwords, API keys, and tokens in git repos, files", com hook do framework pre-commit; o mantenedor diz que está "feature complete" e o desenvolvimento passa ao Betterleaks (https://github.com/gitleaks/gitleaks).

**Regra verificável**: scanner de segredos passa no pre-commit e no CI; `.env*` no `.gitignore`.
**Enforcement**: hook git pre-commit (scanner) + job de CI. Hook CC `PreToolUse` em `Edit|Write` negando caminho `.env*` (agentes já têm a regra só em texto: `agents/backend-engineer.md:25`). Em repositório privado no Free não há push protection do GitHub confirmada, então o scanner local + CI é a defesa.

## 11. Definição de pronto

- Scrum Guide: DoD é "a formal description of the state of the Increment when it meets the quality measures required for the product"; o que não cumpre "cannot be released or even presented" (https://scrumguides.org/scrum-guide.html).

**DoD da V2** (Proposta, cada item checável): commits atômicos e commitlint ok; CI verde em todos os commits; testes novos que falham sem a mudança; revisão cruzada aprovada; ADR se houve decisão; migração com fase declarada; deploy feito e smoke pós-deploy ok; Linear atualizado.
**Enforcement**: o schema do resultado (`result.schema.json`) e do PR trazem a DoD como campos booleanos com evidência (comando + saída). Hook CC `Stop`/`SubagentStop` pode checar a presença dos campos (eventos existem na lista da doc de hooks; o comportamento de bloqueio desses eventos não foi verificado, ver "Não confirmado").

## 12. Rollback e verificação pós-deploy

- Coolify espera "the replacement container's health check to pass" antes de remover o antigo; "Without a health check, Coolify treats a successfully started container as ready"; "A health check proves only what its command or endpoint tests"; rolling update "not supported for Docker Compose applications" (https://coolify.io/docs/knowledge-base/rolling-updates).
- Após rollback, a doc manda conferir domínio, logs, health check e um fluxo crítico (https://coolify.io/docs/applications/deployments/rollbacks).

**Regra verificável**: toda app tem endpoint de health que testa dependências reais (banco), configurado no Coolify; todo deploy roda um smoke de 1 fluxo crítico e registra resultado.
**Enforcement**: campo do cartão "Verificação pós-deploy: <comando/URL>"; checklist de PR; o monitor existente pode executar o smoke. Rollback = redeploy de imagem anterior (manual) + migração compatível (item 9).

## 13. Métricas DORA

Definições (https://dora.dev/guides/dora-metrics/):
- Change lead time: "from committed to version control to deployed in production".
- Deployment frequency: "number of deployments over a given period".
- Failed deployment recovery time: tempo para recuperar de deploy que "requires immediate intervention".
- Change fail rate: "ratio of deployments that require immediate intervention".
- Deployment rework rate: deploys "unplanned but happen as a result of an incident in production".

**Enforcement**: só faz sentido medir se os dados saem sozinhos. Proposta: script semanal (já existe resumo semanal no Linear pela regra da casa) que lê PRs mergeados (`gh pr list --state merged --json mergedAt,createdAt`), deploys do Coolify e issues com label `incident`/`hotfix`. Não automatizar antes de ter 1 mês de dados manuais; ponytail.

## O que isso implica para a V2

1. **Atomicidade é problema da ponte, não do CLAUDE.md.** Mudar `delegate.mjs`: (a) recusar commit com arquivo fora de "Arquivos permitidos" (hoje commita, `delegate.mjs:246-250`); (b) aceitar `commits[]` (mensagem + arquivos) no `result.schema.json` e commitar em sequência; (c) rodar a Verificação depois de cada commit e falhar se quebrar. Para Claude, regra no agente + hook git.
2. **Cartão pequeno = commit pequeno.** No writing-plans, cada cartão vira no máximo 1 dia e ~400 linhas (DORA small batches, Google small CLs). Campos novos no cartão: `Tamanho estimado`, `Decisão arquitetural: sim/não`, `Migração: nenhuma|expand|contract`, `Verificação pós-deploy`.
3. **Kit padrão por repositório** (uma tarefa mecânica para Luna por repo): `lefthook.yml` com `commit-msg` (commitlint config-conventional) e `pre-commit` (lint, typecheck, scanner de segredos nos staged); workflow `.github/workflows/pr.yml` com commitlint do range, testes em cada commit, build, tamanho do PR, segredos, checagem de ADR/migração. Hook git vale para Claude, Codex e humano; o CI repete porque `--no-verify` existe.
4. **Gate de merge por hook do Claude Code**, porque no Free privado a proteção de branch não liga (`memory/github-org-syphraax.md:25`): `PreToolUse` em `Bash(gh pr merge*)` nega se checks não estiverem verdes ou sem aprovação; nega também `--no-verify`, push direto em `main` e force push; `onFailure: "block"`. Avaliar o plano Team só se o risco de merge manual pelo navegador justificar (pago: trazer preço antes).
5. **Revisor com checklist em schema**: estender `review.schema.json` com os itens do Google (design, funcionalidade, complexidade, testes que falham, nomes, comentários, docs) + commits atômicos, migração expand/contract, segredos, ADR. Campo obrigatório em vez de texto livre.
6. **Rebase merge, não squash**, nos PRs com commits atômicos; squash só em PR de 1 commit ou histórico sujo.
7. **ADR em `docs/adr/`** como saída obrigatória da sessão de decisão quando houver escolha de stack/provedor (liga com P4: a pesquisa de mercado e os cenários entram no ADR).
8. **Migração**: expand e contract em PRs separados; rollback do Coolify não desfaz migração, então isso é pré-requisito para rollback funcionar.
9. **Pós-deploy**: health check real em toda app no Coolify + smoke de 1 fluxo; sem isso, container que só subiu conta como pronto.
10. **DORA**: começar só com lead time e change fail rate no resumo semanal do Linear, a partir do `gh`; o resto quando houver dados.

## Não confirmado

- Se no GitHub Free para organizações os **status checks obrigatórios e rulesets** ficam indisponíveis em privados: a página de planos só lista proteção no Team, sem dizer que falta no Free; a única evidência é a memória local (403 da API).
- Se **push protection** de segredos funciona em repositório privado de org Free sem GitHub Secret Protection.
- Se os hooks `Stop`/`SubagentStop` do Claude Code conseguem impedir o término quando a DoD não está completa (só confirmei que os eventos existem e que `PreToolUse` bloqueia).
- Se o Codex CLI tem hooks equivalentes; por isso o controle do Codex fica na ponte e nos hooks git.
- Comando exato do gitleaks em pre-commit sem o framework pre-commit (`gitleaks git --pre-commit --staged`) e licença do gitleaks-action para organizações: o README lido não traz.
- Limite exato de linhas para PR além do 100/1000 do Google: o 400 deste relatório é proposta.
- Detecção automática de commit não atômico: não achei ferramenta oficial; as heurísticas do item 1 são propostas.
- Qual ORM/ferramenta de migração os projetos usam (afeta como checar `DROP`/`RENAME`): não verificado nos repositórios.
