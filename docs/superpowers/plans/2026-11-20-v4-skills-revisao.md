# V4, Task 5: skills e ferramentas para baratear a revisão

**Data:** 20 a 21/11/2026.

**Método:**
- **Busca:** a API do skills.sh (`/api/search`, a mesma do `npx skills find`), com os termos code review, pr review, diff, code graph, blast radius, impact analysis, affected tests, semantic search, token efficient, tree-sitter, ast-grep e afins.
- **Leitura:** o SKILL.md e o README de cada candidata pelo `gh api`, e a página do skills.sh (instalações e auditorias). Estrelas, licença e último commit vêm da API do GitHub.
- **Limites:** nada foi instalado nem executado. Os números de economia são os dos próprios projetos, não medidos aqui.

## Candidatas

### 1. fallow-review (fallow): revisão orientada por grafo, TS/JS
- **Fonte:** https://github.com/fallow-rs/fallow-skills/blob/main/fallow/skills/fallow-review/SKILL.md · https://github.com/fallow-rs/fallow
- **O que faz:**
  - `fallow review --base origin/main` tira do ciclo de revisão o que é determinístico (código morto, complexidade, duplicação);
  - ordena as unidades alteradas por uma nota de atenção;
  - limita as decisões estruturais a três tipos;
  - confere o julgamento do agente contra o grafo vivo.
- **Economia:** o revisor parte de uma lista curta e ranqueada. Não há número publicado.
- **Custo:** grátis e local ("There is no AI inside the analyzer"). O Fallow Cloud é opcional e pago.
- **Licença:** MIT.
- **Manutenção:** 5.391 estrelas; v3.45.0 em 20/11/2026; 1,0 mil instalações da skill.
- **Risco:**
  - pacote npm com um binário Rust;
  - telemetria opt-in, desligada por padrão;
  - não usar `fallow agent install`, que grava `AGENTS.md`, registra MCP e põe uma trava em `git commit` e `push`, e pode colidir com o `guard.mjs`;
  - o Snyk deu "Warn", sem motivo publicado.
- **Graphify:** complementa (qualidade e decisões estruturais).

### 2. code-review-graph (`review-pr`, `review-delta`): risco por função e buracos de teste
- **Fonte:** https://github.com/tirth8205/code-review-graph
- **O que faz:**
  - monta um grafo Tree-sitter em SQLite;
  - `detect-changes --brief --base main` lista funções alteradas com nota de risco, chamadores, fluxos afetados e buracos de teste.
- **Economia:** a mediana é 6,65 vezes menos tokens na busca, contra grep e os 3 melhores arquivos, pelo benchmark do projeto. O próprio README avisa que, em edição pequena de um arquivo, pode custar mais.
- **Custo:** grátis e local, sem telemetria. Os embeddings na nuvem são opt-in.
- **Licença:** MIT.
- **Manutenção:** 32.889 estrelas; v2.4.0 em 11/11/2026; cerca de 1,2 mil instalações.
- **Risco:**
  - pacote PyPI;
  - `code-review-graph install` grava MCP, hooks e instruções no `CLAUDE.md`, e aceita o padrão "sim" sem terminal. Usar só `build` e `detect-changes`;
  - o Snyk deu "Warn" na review-pr.
- **Graphify:** é um segundo índice, que se sobrepõe ao do graphify. Complementa com a nota de risco e os buracos de teste.

### 3. ast-grep-outline: mapa do arquivo antes de abrir
- **Fonte:** https://github.com/ast-grep/agent-skill/blob/main/ast-grep/skills/outline/SKILL.md · https://github.com/ast-grep/ast-grep
- **O que faz:** `ast-grep outline <arquivos>` lista as declarações com número de linha. Para revisão: `ast-grep outline $(git diff --name-only HEAD) --items exports`.
- **Economia:** o revisor lê só o intervalo de linhas que importa. Não há número publicado.
- **Custo:** grátis.
- **Licença:** o ast-grep é MIT. O repositório da skill não declara licença.
- **Manutenção:** 16.642 estrelas; 0.51.3 em 16/11/2026; 2,8 mil instalações.
- **Risco:** baixo. Binário local, sem rede e sem token; passou nas três auditorias.
- **Graphify:** complementa. O grafo diz onde mexer, e o outline diz quais linhas ler.

### 4. slicing-code-context (Trail of Bits, com Trailmark): o coordenador escolhe, outro modelo lê
- **Fonte:** https://github.com/trailofbits/skills/blob/main/plugins/trailmark/skills/slicing-code-context/SKILL.md · https://github.com/trailofbits/trailmark
- **O que faz:** monta um pacote de código de até 8K tokens (vizinhança, upstream, downstream, caminho) para um subagente sem acesso ao repositório. O coordenador confere cada citação.
- **Economia:** ataca o limite do Opus. O `tech-lead` escolhe o recorte e valida, e a leitura fica com outro modelo.
- **Custo:** grátis.
- **Licença:** as skills são CC-BY-SA-4.0; o Trailmark é Apache-2.0.
- **Manutenção:** 8.320 estrelas; último commit em 12/11/2026; 2,0 mil instalações.
- **Risco:**
  - roda script: `uv run`, que baixa o Trailmark do PyPI;
  - o agente de trabalho padrão é Haiku, contra a regra "revisor nunca abaixo de sonnet". Seria preciso configurá-lo como Sonnet.
- **Graphify:** complementa. O grafo escolhe as âncoras, e o Trailmark corta o pacote.

### 5. differential-review (Trail of Bits): método para o `security-reviewer`
- **Fonte:** https://github.com/trailofbits/skills/blob/main/plugins/differential-review/skills/differential-review/SKILL.md
- **O que faz:** revisão de segurança do diff guiada por risco:
  - classifica os arquivos em HIGH, MEDIUM ou LOW;
  - ajusta a profundidade ao tamanho;
  - mede o raio de impacto;
  - usa um agente adversarial para as mudanças HIGH.
- **Economia:** concentra a revisão nos arquivos HIGH. Pode custar mais em PR pequeno, porque o histórico de git e o relatório em arquivo são obrigatórios.
- **Custo:** grátis.
- **Licença:** CC-BY-SA-4.0.
- **Manutenção:** o mesmo repositório do item 4; 11,1 mil instalações.
- **Risco:** é só texto mais um agente; usa o `gh` já autenticado.
- **Graphify:** complementa. O `affected` substitui a contagem de chamadores por grep.

### 6. codegraph (`codegraph affected`): testes afetados, TS/JS
- **Fonte:** https://github.com/colbymchenry/codegraph · https://github.com/colbymchenry/codegraph/blob/main/TELEMETRY.md
- **O que faz:** `git diff --name-only | codegraph affected --stdin` devolve os testes afetados pelos imports transitivos.
- **Economia:** 62% menos tokens no benchmark do projeto. O README avisa que deixa mais contexto residente em sessões longas.
- **Custo:** grátis.
- **Licença:** MIT.
- **Manutenção:** 78.232 estrelas; v1.6.4 em 20/11/2026.
- **Risco:**
  - telemetria ligada por padrão, que se desliga com `CODEGRAPH_TELEMETRY=0`;
  - o instalador oficial é `curl | sh`;
  - `codegraph install` grava MCP e `CLAUDE.md`.
- **Graphify:** sobrepõe muito. O ganho próprio é só a lista de testes.

### 7. blast-radius (pstack): provar o fato de que a mudança depende
- **Fonte:** https://github.com/backnotprop/pstack/blob/main/skills/blast-radius/SKILL.md
- **O que faz:** acha o único fato de que a segurança da mudança depende e o prova com um script que roda o código real.
- **Economia:** corta as listas de "talvez". Em mudança grande, sugere vários modelos, o que custa mais.
- **Custo:** grátis.
- **Licença:** MIT.
- **Manutenção:** 4.652 estrelas; último commit em 20/11/2026; 11,3 mil instalações.
- **Risco:**
  - manda escrever e rodar scripts;
  - depende de outras skills do pstack;
  - o Snyk deu "Warn".
- **Graphify:** complementa o `affected`.

## Descartadas
- **GitNexus:** licença PolyForm Noncommercial; o uso comercial é pago.
- **CodeRabbit skills:** mandam o diff para a API deles, pedem login e têm parte paga.
- **Understand-Anything:** o grafo é montado por LLM e consome muitos tokens.
- **codebase-memory-mcp:** é mais um grafo, e a seleção de testes só cobre C/C++.
- **Serena:** GPL-3.0, e se sobrepõe ao outline.
- **claude-mem:** captura e comprime tudo o que o agente faz com IA.
- **cocoindex-code:** cerca de 1 GB de dependências, e a economia anunciada não tem fonte.
- **Skills de método** (mattpocock, warp): não reduzem a leitura.

## O que o graphify já oferece e a casa não usa
A instalação é a 0.9.94, contra a 0.9.113 de 19/11/2026. A skill está na 0.9.69.

1. **`graphify prs`** (desde a 0.8.8):
   - fila de PRs com o impacto no grafo;
   - `prs <n>` com nós, comunidades e arquivos;
   - `--conflicts` para PRs na mesma comunidade;
   - `--worktrees`.

   O `--triage` chama LLM pago e fica de fora.
2. **Hook `--strict`** (desde a 0.9.19): `graphify claude install --strict` nega o primeiro Read e Grep da sessão até uma consulta ao grafo. Ele grava uma seção no `CLAUDE.md` do projeto.
3. **Teto de tokens:** `query_budget` e `query_depth` no `.graphifyrc`, desde a 0.9.102.
4. **Medida e aprendizado:** `graphify benchmark` mede a redução de tokens, e `save-result --outcome` com `reflect` gera um `LESSONS.md` de consultas.
5. **Privacidade:** as consultas ficam em `~/.cache/graphify-queries.log`.

Fontes: o README do graphify, o CHANGELOG 0.8.8 (https://github.com/Graphify-Labs/graphify/blob/v8/CHANGELOG.md) e https://docs.graphify.com/guides/pull-requests. O Graphify Cloud é pago e fica de fora.

## Para testar
1. **fallow-review:** `npx fallow@3.45.0 review --base origin/main --format json` em 2 ou 3 PRs já mergeados, comparando tokens e achados do `tech-lead` com e sem o resumo.
2. **code-review-graph:** `uv tool install code-review-graph`, `build` e `detect-changes --brief --base main`, sem o `install`, nos mesmos PRs.

Antes dos dois, a Task 4: atualizar o graphify e usar o `prs` e o hook `--strict`.

## Não sei
- Quanto cada ferramenta economiza nos nossos repositórios.
- O motivo dos "Warn" do Snyk.
- Se as auditorias do skills.sh cobrem os pacotes npm e PyPI que as skills chamam.
- O preço do Fallow Cloud.

## Resultado do teste: fallow-review (22/11/2026)

**Versão:** `fallow@3.39.0` (publicada em 03/11/2026, 19 dias). O `review` existe nela, então não precisou da 3.45.0. Graphify 0.9.114.

**Ambiente:** clones com `git clone --no-hardlinks` em `scratchpad/t5/setup` (claude-setup) e `scratchpad/t5/backoffice`, sem `npm install` (a ferramenta avisa que `node_modules` não existe; os imports de pacote podem sair imprecisos). Cada comando rodou com `env -u GH_TOKEN -u GITHUB_TOKEN` e `FALLOW_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1`. Estado testado: HEAD do PR em `--detach`.

**Comandos** (`<base>` = base do PR):
- JSON: `npx --yes fallow@3.39.0 review --base <base> --format json`
- Resumo em texto: `npx --yes fallow@3.39.0 review --base <base>`
- Linha de base: `graphify affected "<função>" --graph <grafo>/graphify-out/graph.json`

**Execuções** (os comandos rodaram dentro de cada clone, com o HEAD em `--detach`; valem também para a seção do code-review-graph):

| PR | Clone | HEAD testado | `<base>` | Grafo da linha de base |
|---|---|---|---|---|
| #98 | `scratchpad/t5/setup` | `6e77da5a02` | `f3b91a6d1d` | `C:/Users/alify/.claude/graphify-out/graph.json` |
| #100 | `scratchpad/t5/setup` | `fd1542257b` | `f3b91a6d1d` | `C:/Users/alify/.claude/graphify-out/graph.json` |
| #113 | `scratchpad/t5/backoffice` | `04a67ce` | `508c10b` | `C:/Users/alify/Documents/GitHub/backoffice/graphify-out/graph.json` |

O #98 e o #100 foram reproduzidos pelo orquestrador em 23/11/2026, em cópias novas nos mesmos commits. As saídas tiveram os mesmos tamanhos: 3.514 B e 4.510 B no texto do fallow, 993 B e 961 B no brief do code-review-graph. O #113 não foi reproduzido.

Os dois comandos do fallow saíram com código 0 nos 3 PRs (`review` sempre sai com 0). Tokens = bytes / 4.

### PR #98 (claude-setup, `metrics.mjs`): veredito warn, 2 arquivos, 97 linhas líquidas
| Item | Valor |
|---|---|
| Tempo (2ª execução; a 1ª, com cache frio, não foi medida) | JSON 8,1 s · texto 7,8 s |
| Saída | JSON 26.033 B (~6.508 tokens) · texto 3.514 B (~879 tokens) |
| Itens | 2 arquivos sem uso, 1 grupo duplicado, 12 funções complexas |
| 5 primeiros (texto) | `metrics.mjs` e `metrics.test.mjs` sem uso (falso positivo, ver limites); duplicado `metrics.mjs:19-23` x `queue.mjs:68-76`; `aggregate` (ciclomática 48, piorou); `collect` (24, piorou) |
| Achado real (`clean` só de um nível, em `aggregate`/`collect`) | Mesmo arquivo e as duas funções, mas pela complexidade, não pelo defeito: `aggregate` é o 1º da lista de complexidade e `collect` o 2º, ambos marcados "worsened". O bloco `focus.review_here` do JSON põe `metrics.mjs` como único arquivo a olhar |
| Ruído | cerca de 11 dos 15 itens (arquivos sem uso, bloco CSS, funções de teste e funções que o PR não mexeu) |
| Graphify | `aggregate` 263 B, `collect` 261 B, `summarizeShadow` sem nó único (42 B): 566 B (~142 tokens); cita só `main()` em `metrics.mjs` |

### PR #100 (claude-setup, `delegate.mjs`): veredito warn, 3 arquivos, 96 linhas líquidas
| Item | Valor |
|---|---|
| Tempo (2ª execução) | JSON 9,0 s · texto 8,0 s |
| Saída | JSON 33.156 B (~8.289 tokens) · texto 4.510 B (~1.128 tokens) |
| Itens | 2 arquivos sem uso, 0 duplicados, 25 funções complexas |
| 5 primeiros (texto) | `delegate.mjs` e `delegate.test.mjs` sem uso (falso positivo); `reviewTask` (62); `finish` (36); `summarize` (30) |
| Achados reais | `finish` (hooks herdam o token): sim, 2º da lista de complexidade, mas só por ser grande; o PR não alterou essas linhas e o fallow não liga isso ao token. `resumeTask` (trava e `DONE`/`failed`): sim, 15º de 25, marcado "worsened" (linhas 19 para 28). `settleTask` também marcado "worsened" |
| Ruído | cerca de 22 dos 27 itens |
| Graphify | `finish` 436 B, `resumeTask` 288 B, `settleTask` sem nó (37 B): 761 B (~190 tokens); cita chamadores (`runCodex`, `runTask`, `reviewTask`, `resumeTask`) e o teste |

### PR #113 (backoffice, TypeScript): veredito pass, 10 arquivos, 85 linhas líquidas, risco médio
| Item | Valor |
|---|---|
| Tempo (2ª execução) | JSON 11,7 s · texto 12,0 s |
| Saída | JSON 32.141 B (~8.035 tokens) · texto 3.677 B (~919 tokens) |
| Itens | 1 export sem uso, 1 grupo duplicado, 7 funções complexas |
| 5 primeiros (texto) | export `setAccountTags` sem uso; duplicado `accounts.ts:233-237` x `253-257`; `SubjectCard` (27); `toRow` (13); `<arrow>` em `privacy-screen.tsx:40` (10) |
| Achados reais | Não há achado conhecido. `focus.review_here` ordena `accounts.ts` (27 importadores) e `actions.ts` primeiro, e o bloco `decisions` pergunta se o contrato de `accounts.ts` quebra os 5 arquivos de fora. Essa parte é útil |
| Ruído | em `accounts.ts` e `privacy-export.ts`, os itens do texto ficam fora das linhas mudadas (hunks 192 e 65-99). Em `privacy-screen.tsx` não conferi. Contagem de ruído do PR: Não medido, porque a conferência das linhas foi parcial e a saída foi apagada com os clones na limpeza do fim. |
| Graphify | `deleteAccount` 2.251 B, `setAccountTags` 1.747 B, `exportSubject` sem nó (40 B): 4.038 B (~1.010 tokens); cita 8 arquivos de `clientes/[id]/`, `form-actions.ts` e cerca de 12 testes. O grafo é de 20/10/2026, anterior ao PR |

### O que o JSON traz além do texto
`focus` (arquivos ordenados por nota), `decisions` (perguntas estruturais), `impact_closure` (quem consome o que mudou), `triage` (`review_effort`: glance, glance, review) e `test_reach`. Isso custa de 6,5 mil a 8,3 mil tokens, o que é mais que o ganho provável em PR pequeno; o texto custa de 0,9 mil a 1,1 mil.

### O que foi gravado em disco
- `git -C C:/Users/alify/.claude status --porcelain`: idêntico antes e depois.
- Clones: só `.fallow/` (cache `cache.bin`, `churn.bin`, `graph-cache.bin`; ignorado pelo git). `.git/hooks` sem hook novo.
- Fora dos clones: `%APPDATA%/fallow/impact/` (2 arquivos `.lock` vazios), 9 entradas `fallow-audit-base-cache-*` em `%TEMP%` e o cache do `npx`. Nada na home do usuário nem em `.claude`.
- Nenhum `fallow agent install`, MCP, hook, `CLAUDE.md`, `AGENTS.md`, login ou Fallow Cloud.

### Limites do teste
- **Não medido:** o efeito no `tech-lead` (tokens e achados com e sem o resumo). Esse é o teste A/B. Também não medi a 1ª execução (cache frio) por causa de um erro no meu cronômetro, nem a 3.45.0.
- O claude-setup não tem `package.json` nem ponto de entrada, então "arquivos sem uso" e "exports 100% mortos" são falsos positivos. Em repositório Node sem manifesto, ignorar esse bloco.
- Sem `node_modules`, e sem cobertura: o CRAP é estimado.
- A lista de complexidade cobre o arquivo inteiro, não só as linhas alteradas. A pista útil é a etiqueta "worsened".
- O fallow não achou nenhum dos defeitos pelo que eles são (token herdado, trava, estado), só apontou onde estavam. Foram 2 PRs com achado; amostra pequena.
- O grafo do graphify é o da `main` atual (claude-setup, 21/11/2026) e o do backoffice de 20/10/2026, não o dos commits testados. O graphify não achou 3 das 8 funções pedidas (nome sem nó único ou arrow/componente).

### Recomendação: vale o teste A/B com revisor
O resumo em texto é barato (~1 mil tokens, 8 a 12 s) e apontou o arquivo certo nos 2 PRs com achado, mas por complexidade, com 70 a 80% de ruído. O que o graphify não dá (`focus`, `decisions`, `impact_closure`) só está no JSON, que custa ~8 mil tokens. Só adotar se o A/B mostrar menos tokens ou mais achados do `tech-lead`; antes, filtrar por "worsened" e pelas linhas do diff.

## Resultado do teste: code-review-graph (22/11/2026)

**Versão:** `code-review-graph==2.3.9` (publicada em 18/09/2026, 65 dias). Tem `build` e `detect-changes --brief --base`, então não precisou da 2.4.0. Graphify 0.9.114, com os números da seção do fallow.

**Ambiente:** mesmos clones de `scratchpad/t5/`, sem `npm install`. Todo comando com `env -u GH_TOKEN -u GITHUB_TOKEN`, `CRG_HOME=t5/crg_home`, sem extras (o `igraph` não estava instalado e a ferramenta usou detecção de comunidades por arquivo) e sem chave de embeddings. Execução efêmera, sem `uv tool install` e sem `install`.

**Comandos** (`<base>` = base do PR; `C` = `uvx --from code-review-graph==2.3.9 code-review-graph`):
- `C build`, dentro do clone, no HEAD do PR em `--detach`
- `C detect-changes --brief --base <base>` (resumo)
- `C detect-changes --base <base>` (JSON completo)

Todos saíram com código 0. Tokens = bytes / 4.

**1ª execução, cache frio do `uvx`:** `C --help` levou 12,3 s, com 7 pacotes baixados (cerca de 34 MiB; o maior é `tree-sitter-language-pack`, 16,1 MiB) e 80 pacotes instalados em 1,2 s. Com cache quente, `detect-changes --help` levou 0,8 s.

### PR #98 (`metrics.mjs`)
| Item | Valor |
|---|---|
| Tempo | build 9,8 s (34 arquivos, 1.790 nós, 17.727 arestas) · brief 1,5 s · JSON 1,4 s |
| Banco | Não medido (o banco foi sobrescrito pelo do #100 no mesmo clone; o do #100, com 34 arquivos, tem 41,3 MB) |
| Saída | brief 993 B (~248 tokens) · JSON 31.246 B (~7.812 tokens) |
| Itens | 12 funções alteradas, 2 fluxos afetados, 5 buracos de teste, risco geral 0,60 |
| 5 primeiros | `shadowReview` 0,60, `summarizeShadow` 0,60, `aggregate` 0,60, `collect` 0,60, `main` 0,55; os 5 sem teste. Chamadores de cada item: Não medido (ver limites). |
| Achado real (`aggregate`/`collect`) | Sim, as duas funções, em 3º e 4º, empatadas em 0,60 com as outras duas. O brief só lista os nomes sem teste (inclui as duas) |
| Ruído | 7 dos 12 itens são funções de teste ou auxiliares de teste; o risco não separa o que importa (4 funções com a mesma nota) |

### PR #100 (`delegate.mjs`)
| Item | Valor |
|---|---|
| Tempo | build 10,0 s (34 arquivos, 1.796 nós, 17.689 arestas) · brief 1,5 s · JSON 1,7 s |
| Banco | 41,3 MB |
| Saída | brief 961 B (~240 tokens) · JSON 37.869 B (~9.467 tokens) |
| Itens | 21 funções alteradas, 3 fluxos, 2 buracos de teste, risco geral 0,50 |
| 5 primeiros (prioridade) | `settleTask` 0,50 (sem teste), um teste de worktree 0,50, `readRoutingDecisions` 0,35, `alternative` 0,30 (sem teste), `runTask` 0,30. Chamadores de cada item: Não medido (ver limites). |
| Achados reais | `resumeTask`: sim, 6º, nota 0,30. `finish` (token nos hooks): não aparece, porque o PR não alterou as linhas dele (a ferramenta só lista função tocada pelo diff) |
| Ruído | 16 dos 21 itens são testes ou auxiliares de teste |

### PR #113 (backoffice, TypeScript)
| Item | Valor |
|---|---|
| Tempo | build 88,9 s (800 arquivos, 8.336 nós, 116.587 arestas) · brief 1,7 s · JSON 1,8 s |
| Banco | 253,7 MB |
| Saída | brief 945 B (~236 tokens) · JSON 261.981 B (~65.495 tokens) |
| Itens | 20 funções alteradas, 10 fluxos, 3 buracos de teste (2 sem teste e 1 só por chamador), risco geral 0,65 |
| 5 primeiros | `expected` 0,65 (alcançada só por chamador), `linkRequestAction` 0,60, `closeRequestAction` 0,60, `SubjectCard` 0,55 (sem teste), `deleteAccount` 0,50. Chamadores de cada item: Não medido (ver limites). |
| Achado real | Nenhum conhecido. A lista põe as ações e o componente de privacidade antes dos testes, que é a ordem que um revisor quer |
| Ruído | 12 dos 20 itens são testes. O painel "Token Savings" do brief marca 0% de economia neste PR (o contexto de grafo igualou o completo, por causa dos fluxos de 46 mil tokens) |

### O que foi gravado em disco
- `git -C C:/Users/alify/.claude status --porcelain`: idêntico antes e depois.
- Clones: só `.code-review-graph/` (o banco `graph.db`) em cada um, ignorado pelo git; `.git/hooks` sem hook novo. Nenhum `.mcp.json`, `CLAUDE.md` ou `AGENTS.md`.
- Fora dos clones: `crg_home/` ficou vazio; não surgiu `~/.code-review-graph` nem outra pasta na home. Só o cache do `uv` (baixado, não apagado, por regra).
- Limpeza do fim: pasta `t5/` apagada (com os clones e os bancos), mais o que o fallow deixou fora dela (`%APPDATA%/fallow/` e `fallow-audit-base-cache-*` em `%TEMP%`).

### Limites do teste
- **Não medido:** o efeito no `tech-lead` (tokens e achados com e sem o resumo), o tamanho do banco do #98, a 2.4.0, e `--churn`, `--verify` e `embed` (exigem extras ou rede).
- O brief só lista os nomes sem teste, não os 5 de maior risco. A ordem por risco está no JSON.
- O risco é grosseiro (valores em degraus de 0,05, muitos empates).
- A ferramenta olha só as funções tocadas pelo diff. O `finish` do #100, que tinha o defeito, ficou de fora; o fallow o citou por tamanho de arquivo.
- Amostra de 2 PRs com achado.
- **Não medido:** os chamadores de cada um dos 5 primeiros itens, nos três PRs, e a situação de cobertura dos itens que as tabelas não marcam como sem teste. Esses dados estavam no JSON completo, que foi apagado com os clones na limpeza do fim do teste.

### Recomendação: vale o teste A/B com revisor
O brief custa ~240 tokens e 1,5 s por consulta, mas o build custa 10 s (89 s no backoffice) e um banco de 41 a 254 MB. Acertou as funções do #98 e o `resumeTask` do #100, com ruído de 60% a 76% (testes) e empates de risco; perde o `finish`. Só vale adotar se o A/B mostrar que a lista de buracos de teste muda o que o `tech-lead` acha.

### Comparação nos mesmos PRs
| PR | fallow (texto / JSON, tokens) | code-review-graph (brief / JSON, tokens) | graphify (tokens) |
|---|---|---|---|
| #98 | ~879 / ~6.508 · 7,8 s · `aggregate` 1º, `collect` 2º (por complexidade) | ~248 / ~7.812 · build 9,8 s + 1,5 s · `aggregate` 3º, `collect` 4º (empatadas) | ~142 · `aggregate` e `collect` sem ranking, só chamadores |
| #100 | ~1.128 / ~8.289 · 8,0 s · `finish` 2º, `resumeTask` 15º | ~240 / ~9.467 · build 10,0 s + 1,5 s · `resumeTask` 6º, `finish` ausente | ~190 · chamadores de `finish` e `resumeTask` |
| #113 | ~919 / ~8.035 · 12,0 s · sem achado conhecido | ~236 / ~65.495 · build 88,9 s + 1,7 s | ~1.010 · chamadores de `deleteAccount` e `setAccountTags` (grafo de 20/10) |

## Resultado do teste A/B com revisor (23/11/2026)

**Pergunta:** o resumo de cada ferramenta faz o `tech-lead` gastar menos ou achar mais?

**Método:**
- Dois PRs do claude-setup, no estado da 1ª rodada: #98 (HEAD `6e77da5a02`) e #100 (HEAD `fd1542257b`), com a base `f3b91a6d1d`.
- Cópias isoladas do repositório, sem os commits posteriores: as correções não estavam alcançáveis no git.
- Três revisões do `tech-lead` (Opus) por PR, uma em cada braço, sem conhecer os achados reais:
  - controle: os cartões, o diff e o grafo do graphify construído no commit testado;
  - fallow: o mesmo, mais o resumo em texto do `fallow review` (3.39.0);
  - code-review-graph: o mesmo, mais o `detect-changes --brief` (2.3.9).
- Medidas: tokens do subagente, chamadas de ferramenta, tempo e o que cada revisão achou.

**Correção do gabarito do #100:** no commit testado, os achados reais são dois: o token herdado pelos hooks do git no `finish` e o `resumeTask` gravando sem a trava. O `resumeTask` recusando `DONE` e `failed` só passou a existir depois da primeira correção (53e3b76). Ele não vale para este commit, ao contrário do que a seção do fallow registra.

### PR #98 (achado real: a coleta truncada só invalidava o `clean` de um nível)
| Braço | Tokens | Chamadas | Tempo | Veredito | Achado real |
|---|---|---|---|---|---|
| Controle | 54.005 | 8 | 78 s | CHANGES_REQUIRED | Achou, como Important, com uma sonda que reproduz o erro |
| fallow | 48.898 | 6 | 50 s | APPROVE | Não achou |
| code-review-graph | 45.664 | 4 | 44 s | APPROVE | Citou, como Minor |

### PR #100 (achados reais: token nos hooks do `finish`; `resumeTask` sem a trava)
| Braço | Tokens | Chamadas | Tempo | Veredito | Token nos hooks | `resumeTask` sem a trava |
|---|---|---|---|---|---|---|
| Controle | 55.148 | 7 | 78 s | APPROVE | Não achou | Citou, como Minor |
| fallow | 61.808 | 8 | 89 s | APPROVE | Não achou | Citou, como Minor |
| code-review-graph | 55.057 | 9 | 76 s | APPROVE | Não achou | Citou, como Minor |

### O que os números dizem
- **Achados:** nenhuma ferramenta fez o revisor achar mais. No #98, só o controle classificou o defeito como Important. No #100, os três braços empataram.
- **Tokens:** no #100 não houve economia, e o braço do fallow gastou 12% a mais. No #98, os braços com resumo gastaram de 9% a 15% menos, mas fizeram menos chamadas e perderam ou rebaixaram o achado.
- **Uso do resumo:** dos quatro revisores que receberam um resumo, dois disseram que ele não mudou onde olharam, um que só mudou a ordem da leitura e um que concentrou a leitura nas funções marcadas. Nenhum dos seis consultou o graphify, porque o diff era pequeno.
- **Custo de cada ferramenta:** o fallow acrescenta cerca de 1 mil tokens e de 8 s a 12 s por PR. O code-review-graph acrescenta cerca de 240 tokens, um `build` de 10 s a 89 s e um banco de 41 MB a 254 MB.

### Limites do teste A/B
- Uma revisão por braço e por PR. A diferença entre duas revisões iguais pode ser maior que a diferença entre os braços.
- No #100, a lente do despacho citou as três áreas de risco (segredos no ambiente, concorrência na gravação, estados aceitos) para os três braços. Isso não muda a comparação entre eles, mas facilita os achados. No #98, a lente foi neutra.
- Só PRs de alta, pequenos, em JavaScript sem `package.json`. Não houve teste com revisor em PR grande nem em TypeScript.
- Os tokens são o total do subagente, informado pela ferramenta de agentes, e não só a leitura de código.
- A Task 5 pede o ganho em arquivos abertos. O teste registrou as chamadas de ferramenta. Os arquivos que cada revisor declarou abrir foram quase os mesmos nos três braços: os cartões, o diff e trechos de um ou dois arquivos de código.

### Recomendação final: não adotar nenhuma das duas agora
O teste não mostrou ganho em achados nem em tokens, e as duas ferramentas têm custo próprio: ruído de cerca de 60% a 80%, banco de até 254 MB e um segundo índice ao lado do graphify. Vale reabrir se aparecer um caso em que o diff seja grande demais para o revisor ler inteiro, com um teste nesse tipo de PR. Nenhuma skill foi instalada, e nada ficou gravado no setup. A decisão de adotar continua sendo do Alify.
