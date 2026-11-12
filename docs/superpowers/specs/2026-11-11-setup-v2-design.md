# Setup V2: time de agentes com papel determinístico

**Data:** 11/11/2026
**Estado:** aprovada pelo Alify em 12/11/2026
**Pesquisa de apoio:** `docs/superpowers/research/2026-11-11-setup-v2/` (seis relatórios, cada afirmação com fonte)

## 1. Objetivo

Passar de "o Claude orquestra, o Codex executa" para um time em que os dois fornecedores implementam, com mais agentes, cada um com papel fixo e modelo escolhido por custo e benefício. O setup passa a fazer cumprir commits atômicos e boas práticas de engenharia, e o planejamento passa a pesquisar e provar as escolhas.

O que o Alify pediu, em uma linha cada:

1. Melhorar até três fluxos e diluir o desenvolvimento também para o Claude.
2. O máximo de agentes e subagentes, cada um com papel determinístico e custo x benefício.
3. Nunca enfileirar várias alterações num commit.
4. Boas práticas gerais de desenvolvimento embutidas no setup.
5. No planejamento, modelos mais altos pesquisam o mercado, provam o ponto e se questionam. Sem alucinação.
6. Setup padronizado.

## 2. O que a pesquisa mostrou

Estes são os fatos que moldam o desenho. As fontes completas estão nos relatórios.

| Fato | Fonte | Consequência no desenho |
|---|---|---|
| Um sistema multiagente gasta cerca de 15 vezes os tokens de um chat. Delegar compensa em trabalho independente ou maior que um contexto; em cadeia dependente, um agente sozinho ganhou em todos os casos medidos. | Anthropic, multi-agent research system e guia de custo (P4) | Muitos papéis, poucas chamadas: só se paraleliza trabalho independente. |
| Opus orquestrando subagentes Sonnet custou cerca de um terço a menos com o mesmo resultado. Fable como orquestrador custou 19% a mais sem ganho. Subagentes Haiku em código cortaram 32% do custo e 4 pontos de acerto. | Anthropic, guia de custo (P4) | Opus decide, Sonnet implementa e revisa, Haiku só em tarefa mecânica. Fable continua por escalada. |
| Regra só em texto não é determinística. Regra sem exceção precisa de hook. | Claude Code, best practices (P4) | Commit atômico e gate de merge viram código (ponte e hooks), não parágrafo no `CLAUDE.md`. |
| A ponte faz `git add -A` e um commit por cartão, inclusive de arquivo fora do escopo. A skill manda juntar tarefas pequenas num cartão. | `delegate.mjs:246-250`, `SKILL.md:38` (P6) | Hoje é o próprio setup que mistura alterações num commit. |
| Mesmo os melhores modelos não sustentam as próprias citações em cerca de metade dos casos. Na autorreflexão o modelo se prende à primeira resposta. | ALCE e Degeneration-of-Thought (P5) | Quem pesquisa não se verifica: outro agente abre cada fonte e tenta refutar. |
| No plano Free do GitHub, repositório privado não tem proteção de branch. O CI roda, mas não bloqueia o merge. | Memória `github-org-syphraax` (P3) | O gate de merge precisa ser um hook local em `gh pr merge`, mais o Argos. |
| O rollback do Coolify não desfaz migração de banco. Sem health check, o Coolify considera pronto o container que só subiu. | Documentação do Coolify (P3) | Migração em duas fases e verificação pós-deploy entram no fluxo. |
| Subagente do Claude Code aceita `model`, `effort`, `maxTurns`, `tools`, `skills`, `isolation: worktree` e hooks próprios. Agent Teams é experimental e caro. | Documentação do Claude Code (P1) | Papéis completos no frontmatter e worktree por implementador. Agent Teams fica fora. |

Há uma tensão honesta entre o item 2 do pedido e a pesquisa: mais agentes custam mais. O desenho resolve assim: o time tem muitos papéis, mas cada fluxo chama só os papéis que o tipo da demanda exige, e a medição semanal decide se um papel fica.

## 3. Princípios da V2

1. **Papel determinístico é contrato.** Todo agente tem entrada fixa, saída com esquema, checklist com critério verificável, ferramentas mínimas, e modelo, esforço e `maxTurns` fixos. Ele entra sempre no mesmo ponto do fluxo.
2. **Regra sem exceção vira código.** Vai para a ponte ou para um hook. O `CLAUDE.md` explica a regra; não é ele que a garante.
3. **Um commit, uma mudança lógica.** Vale para o Claude e para o Codex.
4. **Afirmação sem fonte sai do texto.** Vale para pesquisa, spec e parecer.
5. **Quem faz não aprova.** A revisão é sempre do outro fornecedor, e quem pesquisa não se verifica.
6. **Custo medido.** Toda mudança de distribuição tem número antes e depois.

## 4. Os três fluxos

### Fluxo 1: planejamento com prova

Substitui a sessão de decisão simples quando a demanda envolve escolha de tecnologia, stack, infraestrutura, provedor, modelo de dados, autenticação ou dinheiro. Demanda sem essa escolha segue o caminho curto de hoje (brainstorming, spec e plano).

| Passo | Quem | Saída |
|---|---|---|
| 1. Brief | Sessão de decisão (Opus) com o Alify | Problema, restrições e carga esperada em números (conexões simultâneas, pico, volume de dados) |
| 2. Pesquisa em paralelo | `stack-researcher`, `infra-researcher`, `risk-researcher` | Um relatório por eixo, com fonte lida na hora ao lado de cada afirmação |
| 3. Decisão | `architect` | ADR no formato MADR: pelo menos três alternativas, matriz ponderada, conta de capacidade, o que faria mudar de ideia |
| 4. Verificação | `verifier`, com contexto limpo | Abre cada fonte citada, refaz as contas e tenta refutar a recomendação. Devolve `PROVADO`, `PROVADO_COM_RESSALVAS` ou `REFUTADO` |
| 5. Pre-mortem | `architect` | Cenários obrigatórios: carga dez vezes maior, queda do provedor, corte de orçamento, mudança de requisito |
| 6. Spec e plano | Sessão de decisão e `planner` | Spec com o ADR anexado e plano fatiado em tarefas atômicas |

Regras do fluxo:

- **Padrão de evidência, em ordem:** medição própria, documentação oficial datada, página oficial de preço, benchmark reproduzível. Fonte secundária só serve de pista. Memória do modelo nunca conta como prova.
- **Carga vira número.** O "nível de conexões" é convertido em requisições por segundo no pico, conexões simultâneas e uso de pool, e conferido contra os limites publicados do provedor. Folga abaixo de duas vezes exige teste de carga.
- **Preço em duas colunas:** promoção e renovação.
- **Seção "Não sei" obrigatória.** O que não tem fonte fica lá, não no texto.
- **A spec não avança com `REFUTADO`.** Com ressalvas, as ressalvas vão para a spec.

### Fluxo 2: execução diluída e atômica

O Claude deixa de ser plano B e passa a implementar. Para o Codex, a ponte continua sendo o único caminho de despacho. Para o Claude, até a onda 4 o orquestrador abre o subagente e o próprio subagente commita; despachar o Claude pela ponte (`claude -p`) é trabalho da onda 4.

**Quem implementa cada tarefa.** A ponte decide, nesta ordem:

1. A tarefa precisa de MCP, internet ou navegador: Claude.
2. Um dos fornecedores está acima do teto semanal: vai para o outro.
3. Tarefas independentes da mesma onda são divididas entre os dois, na proporção configurada no `roles.json` (proposta inicial: 40% Claude, 60% Codex).
4. Arquivos disputados por duas tarefas são feitos em série, pelo mesmo fornecedor.

A revisão cruzada continua sendo sempre do fornecedor que não implementou.

**Como fica atômico.**

| Regra | Onde é garantida |
|---|---|
| Um cartão descreve uma mudança lógica e gera um commit. Tarefas pequenas da mesma natureza viram vários cartões no mesmo PR, não um cartão só. | `card-template.md` e `SKILL.md` |
| Cada execução gera exatamente um commit. O resultado traz `commit: {message, files}`, e a ponte faz `git add` só dos arquivos listados. Se o trabalho pedir mais de um commit, a execução volta como `NEEDS_SPLIT` e o cartão é dividido. | `result.schema.json` e `delegate.mjs` |
| Arquivo fora de "Arquivos permitidos" não entra no commit: fica listado no resultado e guardado num stash da worktree. A execução volta como `DONE_WITH_CONCERNS` e não reprova por isso. | `delegate.mjs` |
| A Verificação do cartão roda sobre a árvore exata do commit. Depois de commitar, a ponte guarda em stash o que ficou fora do commit e roda a Verificação na mesma worktree, que já tem as dependências instaladas. Se a Verificação falhar, a execução volta como `failed`, com o commit preservado na worktree. | `delegate.mjs` |
| `NEEDS_SPLIT` não gera commit. O orquestrador divide o cartão e remove a worktree. | `delegate.mjs` e `SKILL.md` |
| No Claude, um hook nega `git add -A`, `git add --all`, `git add -u`, `git add .`, `git commit -a` e `git commit -am`, e confere a mensagem no formato Conventional Commits. No Claude não há ponte: a garantia é esse hook mais o campo de atomicidade do parecer. | Hook `PreToolUse` global |
| O merge preserva os commits: merge commit ou rebase, nunca squash. | Hook em `gh pr merge` |

**Isolamento.** Uma worktree e uma branch por tarefa, para os dois fornecedores. No máximo duas implementações simultâneas de cada lado.

**Testes.** O implementador faz TDD. O `test-engineer` entra só em tarefa com `Risco: alto`, para escrever o teste de aceitação antes da implementação.

**Migração de banco.** Sempre em duas fases (expandir, depois contrair), em PRs separados, com a fase declarada no cartão. É o que torna o rollback possível. Quem executa é o `migration-engineer`, em toda tarefa que altera esquema de banco.

**Infraestrutura.** Tarefa que mexe em pipeline, Dockerfile, Coolify ou Cloudflare vai para o `devops-engineer`.

### Fluxo 3: revisão, merge e pós-deploy

| Passo | Quem | O que muda em relação a hoje |
|---|---|---|
| Revisão cruzada | `cross-reviewer` do outro fornecedor | O parecer ganha campos obrigatórios: o teste falha quando o código quebra, cada commit é atômico, nada fora do escopo. Revisa contra a spec, sem opinar sobre estilo. |
| Segurança | `security-reviewer` | Além de uma vez por leva, entra em toda tarefa com `Risco: alto`. Exige saída de varredura de segredos e de dependências. No último PR da leva, a label `no-automerge` continua segurando o merge até o parecer dele. |
| Revisão final | `tech-lead` ou Argos | Sem mudança. |
| Gate de merge | Hook `PreToolUse` em `gh pr merge` | Novo. A revisão final aprovada passa a ser registrada no PR por um comentário de formato fixo: `final-review: APPROVE <revisor> <sha>`. O hook nega o merge se não houver esse comentário com o SHA igual ao último commit do PR, ou uma aprovação nativa do GitHub. Nega também squash e PR com a label `no-automerge`. Substitui a proteção de branch que o plano Free não oferece. Limite conhecido: não cobre merge por `gh api` nem push direto na `main`. |
| Pós-deploy | `release-verifier` | Novo. Depois do merge, confere o health check e roda o smoke de um fluxo crítico. Registra o resultado na issue do Linear. Se falhar, abre o caminho de rollback. |
| Registro | `docs-writer` | Novo. Atualiza changelog e documentação afetada, em commit próprio. |

Em cada repositório de produto, o CI passa a conferir o formato dos commits, rodar os testes e varrer segredos. Ele não bloqueia o merge sozinho (plano Free). A partir da onda 5, o hook de merge também lê o resultado dele; até lá, PR sem checks passa pelo gate só com a revisão registrada.

## 5. O time

Dezoito papéis no núcleo e seis sob demanda. Os cinco agentes atuais continuam, com o frontmatter completado.

### Núcleo

| Agente | Fluxo | Modelo e esforço | Ferramentas | Saída |
|---|---|---|---|---|
| `stack-researcher` | 1 | Opus, high | Leitura e web | Relatório de linguagens, frameworks e bibliotecas, com fonte por afirmação |
| `infra-researcher` | 1 | Opus, high | Leitura e web | Relatório de infraestrutura, provedores, limites e preço, com a conta de capacidade |
| `risk-researcher` | 1 | Sonnet, high | Leitura e web | Relatório de segurança, LGPD, dependência de fornecedor e custo de saída |
| `architect` | 1 | Opus, high | Leitura | ADR em MADR e pre-mortem |
| `verifier` | 1 | Sonnet, high | Leitura e web | Veredito por afirmação e por conta, com a fonte aberta |
| `planner` | 1 | Opus, medium | Leitura | Plano em tarefas atômicas, cada uma com arquivos, verificação e risco |
| `mockup-designer` | 2 | Codex Astra, high | Skills de design | Mockup para aprovação (função `mockup` atual) |
| `backend-engineer` | 2 | Sonnet ou Codex Sol, medium | Leitura, edição e terminal | Commits atômicos e resultado no esquema da ponte |
| `frontend-implementer` | 2 | Sonnet ou Codex Sol, medium | Leitura, edição e terminal | Idem, a partir de mockup aprovado |
| `migration-engineer` | 2 | Sonnet, high | Leitura, edição e terminal | Migração em duas fases, com o caminho de volta testado |
| `test-engineer` | 2 | Sonnet, medium | Leitura, edição e terminal | Teste de aceitação que falha antes da implementação |
| `devops-engineer` | 2 | Sonnet, medium | Leitura, edição e terminal | Pipeline, Dockerfile, Coolify e Cloudflare, com health check |
| `mechanical` | 2 | Haiku ou Codex Luna, low | Leitura, edição e terminal | Tarefa mecânica (função `mechanical` atual) |
| `cross-reviewer` | 3 | Sonnet ou Codex Sol, low | Leitura e terminal | Parecer no esquema de revisão |
| `security-reviewer` | 3 | Sonnet, high | Leitura e terminal | Parecer de segurança com evidência de varredura |
| `tech-lead` | 3 | Opus, medium | Leitura, terminal e web | Revisão final |
| `release-verifier` | 3 | Haiku, low | Leitura e terminal | Resultado do health check e do smoke |
| `docs-writer` | 3 | Haiku, low | Leitura e edição | Changelog e documentação |

### Sob demanda

Ficam definidos, mas só entram quando a demanda pede: `pentester` (exige escopo assinado), `ai-engineer`, `integration-engineer`, `mobile-engineer`, `performance-engineer` e `data-analyst`.

### Padrão de um agente

Todo agente segue o mesmo molde, e um teste do `sync-codex` recusa agente fora dele.

- **Frontmatter:** `name`, `description` (quando acionar e o que não faz), `tools`, `model`, `effort`, `maxTurns`.
- **Corpo:** Missão; Entradas; Processo em passos numerados, com os comandos reais da casa; Barra de qualidade com critério numérico ou verificável; Saída com o esquema; Limites; Retorno com status.
- **Sem texto genérico.** O que não orienta uma ação sai. Esse foi o defeito dos agentes do kit avaliado: cerca de 20% de texto específico.

## 6. Padronização do setup

| Item | Estado atual | V2 |
|---|---|---|
| Tabela de papéis | Três cópias (`CLAUDE.md`, `SKILL.md`, `roles.json`) | `roles.json` é a fonte; as outras duas apontam para ele |
| Frontmatter dos agentes | Só `tools` e `model` | Molde completo, validado |
| `sync-codex.mjs` | Não remove agente órfão; valida só `name` e `description` | Remove órfão gerado, valida o molde, grava modelo e esforço |
| Skills do Codex | O `roles.json` cita `test-driven-development` e `verification-before-completion`, que não estão em `~/.codex/skills` | O sync confere que toda skill citada existe no Codex e falha se não existir |
| `## Status` dos planos | Dois planos antigos desatualizados ou sem Status | Corrigidos; a skill `start` avisa quando o Status contradiz o git |
| Conta do GitHub | A memória diz que DevAlify é a única conta logada; hoje há duas | Memória corrigida; a conta é escolhida pelo dono do repositório, sem trocar a conta ativa |
| Hooks | Nenhum no `settings.json` | Três hooks globais: comando destrutivo, commit atômico, gate de merge |
| Modelo Terra do Codex | Fora do `roles.json` | Teste medido num papel leve antes de decidir |

## 7. Regras atuais que a V2 revoga

| Regra | Onde está | O que passa a valer |
|---|---|---|
| "Toda implementação vai para o Codex" | `CLAUDE.md`, seção Multimodelo | A ponte decide o fornecedor pela regra do Fluxo 2 |
| "Subagente Claude implementando só quando o Codex estiver sem limite" | `CLAUDE.md`, seção Multimodelo | O Claude implementa por padrão a parte dele |
| "Tarefas pequenas da mesma natureza vão num cartão só" | `SKILL.md` do delegate e memória de economia | Um cartão por mudança lógica; vários cartões no mesmo PR |
| "Especialista próprio só quando um trabalho recorrente pedir" | `CLAUDE.md`, Time de agentes | Vale para o grupo sob demanda; o núcleo é fixo |
| `security-reviewer` "uma vez por leva grande" | `CLAUDE.md`, Time de agentes, e `agents/security-reviewer.md` | Uma vez por leva e também em toda tarefa com `Risco: alto` |
| "Conferir `gh auth status`, conta DevAlify, antes de qualquer push" | `CLAUDE.md`, Regras da casa, e `SKILL.md` do delegate | A conta é escolhida pelo dono do repositório, sem trocar a conta ativa |

Continuam valendo sem mudança: sessões separadas de decisão e execução, teto de duas rodadas de revisão, Fable só por escalada, mockup aprovado antes de front, Linear como fila, nada pago sem aviso.

## 8. Custo e medição

A V2 aumenta o número de chamadas. Para não repetir o problema que a medição de outubro mostrou (a sessão principal em Opus era 75% do consumo do Claude), valem estas travas:

- Antes de implementar, rodar `delegate.mjs usage --claude` por sete dias e guardar como linha de base.
- Teto semanal também para o lado do Claude no `roles.json`, que hoje só existe para o Codex.
- O Fluxo 1 completo só roda quando a demanda tem escolha de tecnologia. Sem isso, nenhum pesquisador é chamado.
- Resumo semanal no Linear com quatro números: tokens por fornecedor, rodadas de revisão por tarefa, tempo da issue aberta até o merge, e fração de merges que precisaram de correção depois.
- Papel que não mostrar ganho em quatro semanas sai do núcleo.

## 9. Decisões que são do Alify

Decididas em 12/11/2026:

- **Proporção inicial entre Claude e Codex:** 40% e 60%, revista pela medição.
- **Gate de merge:** hook que nega o merge sem revisão aprovada.
- **Fable no planejamento:** por escalada, com o ok do Alify. Se o Fable estiver indisponível, o papel roda em Opus.
- **Contas do GitHub:** as duas contas (`DevAlify` e `fde1-clinic`) continuam logadas. O setup escolhe a conta pelo dono do repositório e nunca troca a conta ativa: o remoto leva o usuário na URL e cada comando `gh` roda com o token da conta certa.

Autorizadas pelo Alify em 12/11/2026, com os ajustes de boas práticas da revisão do mesmo dia:

1. **Teto semanal do Claude:** 70%, igual ao do Codex.
2. **Quando o Fluxo 1 completo é obrigatório:** escolha de stack, infraestrutura, provedor, modelo de dados, autenticação ou dinheiro, e também qualquer decisão difícil de reverter. Toda decisão desse tipo gera um ADR.
3. **CI nos repositórios de produto:** sim, com os minutos gratuitos do GitHub Actions. Roda lint, testes e varredura de segredos no último commit do PR e confere a mensagem de todos os commits. O teste commit a commit fica na ponte: como cada execução gera um commit só e a Verificação roda na árvore exata dele, todo commit de execução do Codex chega verificado. Commits do Claude, de correção e de documentação são conferidos pelo hook e pela revisão. Se algum repositório estourar a cota gratuita, a decisão volta com o preço.
4. **Grupo sob demanda:** `pentester`, `ai-engineer`, `integration-engineer`, `mobile-engineer`, `performance-engineer` e `data-analyst`.
5. **Conventional Commits como regra:** vira regra no `CLAUDE.md`. É conferida em dois lugares, porque o hook local pode ser pulado: no hook de commit e no CI.
6. **Método de merge:** merge commit, com squash proibido. O merge commit guarda cada commit atômico e ainda marca a fronteira do PR, o que permite reverter o PR inteiro de uma vez.
7. **Tamanho de PR:** aviso acima de 400 linhas alteradas e justificativa obrigatória no corpo do PR acima de 1.000. Arquivos gerados e de lock não contam. Branch aberta há mais de dois dias também gera aviso.
8. **IP da VPS no `settings.json` versionado:** trocar por um apelido em `~/.ssh/config`, que não é versionado.
9. **Modelo Terra do Codex:** testar numa função leve por uma semana antes de entrar no `roles.json`.
10. **Contas do GitHub:** configuração do git por dono do remoto (`includeIf` por URL), que define a credencial e a autoria do commit, mais o token da conta certa em cada comando `gh`. A primeira tarefa da onda 1 testa isso num repositório de cada conta.

Decidido também em 12/11/2026: quatro skills de terceiros entram no setup (`shadcn`, `vercel-react-best-practices`, `next-dev-loop` e `next-bundle-optimizer`). Nenhuma skill "roteadora" de mercado foi adotada.

## 10. Ordem de implementação

Cada onda vira um plano próprio depois que esta spec for aprovada.

| Onda | Conteúdo | Por que nesta ordem |
|---|---|---|
| 1 | Commit atômico na ponte e os três hooks globais | É o pedido mais direto e não depende de agente novo |
| 2 | Molde de agente, validação no `sync-codex`, agentes atuais no molde, limpeza de órfãos e de Status | Base para criar os agentes novos sem divergência |
| 3 | Fluxo 1: pesquisadores, `architect`, `verifier`, `planner` e os modelos de relatório e de ADR | Ganho maior de qualidade nas decisões |
| 4 | Fluxo 2: roteamento entre fornecedores, teto do Claude, `migration-engineer`, `test-engineer`, `devops-engineer` | Depende da onda 1 para os commits |
| 5 | Fluxo 3: campos novos do parecer, `release-verifier`, `docs-writer` e CI nos repositórios | Fecha o ciclo até a produção |

## 11. Fora do escopo

- Esteira de nove etapas, sessão principal como CTO, perfis de escrita por agente e instalação por repositório, do kit avaliado.
- Agent Teams do Claude Code, enquanto for experimental.
- Sessões na nuvem e tarefas agendadas.

## 12. O que não foi confirmado

- Se os hooks `Stop` e `SubagentStop` em forma de comando bloqueiam o término como a documentação descreve para hooks de prompt.
- O valor exato dos limites semanais do Codex e o peso do modelo Terra neles.
- Se a varredura de segredos no push funciona em repositório privado de organização no plano Free.
- A ferramenta de migração usada em cada repositório de produto.
- Nenhuma ferramenta pronta detecta commit não atômico. As regras do Fluxo 2 são desenho próprio e precisam de teste.

## Status

- **Feito:** pesquisa em seis frentes; esta spec.
- **Em andamento:** nada.
- **Travado:** nada. Spec aprovada pelo Alify em 12/11/2026.
- **Próximo passo:** escrever o plano da onda 1 numa sessão de decisão.
