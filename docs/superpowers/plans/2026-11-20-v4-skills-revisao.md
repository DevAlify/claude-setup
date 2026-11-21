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
