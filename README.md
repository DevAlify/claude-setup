# claude-setup

Setup de trabalho do Alify para o Claude Code e o Codex: regras da casa, time de agentes, skills, plugins, ponte entre os dois fornecedores e preferências de trabalho. Este repositório é a pasta `~/.claude` dele e roda nas máquinas pessoais, no Windows e no Linux.

O setup é genérico: não guarda empresa, infra, contas nem projetos. Esse contexto fica em `~/.claude/context/`, um repositório à parte e privado (`DevAlify/claude-context`), que o setup importa quando existe. Ver [Contexto local](#contexto-local).

## Índice

1. [Como o setup funciona](#como-o-setup-funciona)
2. [O que tem em cada pasta](#o-que-tem-em-cada-pasta)
3. [Agentes](#agentes)
4. [Papéis e modelos](#papéis-e-modelos)
5. [Travas automáticas](#travas-automáticas)
6. [Skills](#skills)
7. [Tarefas comuns](#tarefas-comuns)
8. [Memória](#memória)
9. [Convenções do repositório](#convenções-do-repositório)
10. [Contexto local](#contexto-local)
11. [Instalar no Linux](#instalar-no-linux)
12. [Medição](#medição)
13. [Evolução do setup](#evolução-do-setup)

## Como o setup funciona

Os princípios da casa estão no [CLAUDE.md](CLAUDE.md), que o Claude Code carrega em toda sessão; o passo a passo de cada etapa fica na skill ou no agente que a executa (a execução, na skill `delegate`). O desenho da V2 está na [spec](docs/superpowers/specs/2026-11-11-setup-v2-design.md). Em resumo, são três fluxos:

| Fluxo | Quando | Quem | Saída |
|---|---|---|---|
| 1. Planejamento com prova | Escolha de stack, infraestrutura, provedor, modelo de dados, autenticação, dinheiro ou decisão difícil de reverter | Sessão de decisão (Opus medium) com a skill `plan-with-proof`: pesquisadores só dos eixos da demanda (stack, infraestrutura, risco), `architect`, `verifier`, `planner` | Relatórios com fonte, ADR, veredito do verificador, spec e plano |
| 2. Execução diluída e atômica | Todo plano aprovado | Sessão de execução (Sonnet, skill `start`). O Claude orquestra e o Codex executa as funções de implementação, pela ponte `delegate`. Vai ao Claude (fallback) quando o Codex atinge o teto semanal ou o cartão tem `Requer:` | Um commit por cartão, numa worktree e numa branch por tarefa |
| 3. Revisão, merge e pós-deploy | Toda entrega | Revisão única por PR, do fornecedor que não executou, com teto de rodadas pelo nível (simples, média, alta). A final é a leve (`cross-reviewer` no código do Codex, `codex` no do Claude) no simples e na média, e o `tech-lead` na alta. `security-reviewer` na alta. `release-verifier` e `docs-writer` como hoje | Aprovação registrada no PR, merge com merge commit, health check e smoke conferidos |

Demanda sem escolha de tecnologia segue o caminho curto: brainstorming, spec e plano, sem o Fluxo 1. Nos dois caminhos, o pacote do planejamento vai num PR só e recebe uma revisão geral do Codex (`delegate.mjs review --plan`), de até duas rodadas, antes da execução. Onde o superpowers e a casa cobrem a mesma etapa, vale a casa (seção "Superpowers dentro da casa" do `CLAUDE.md`).

O contexto mora em arquivos (spec, plano, Linear e memória), nunca no chat. Cada etapa abre um chat novo.

## O que tem em cada pasta

| Caminho | Conteúdo |
|---|---|
| `CLAUDE.md` | Regras da casa. Vale em todos os repositórios. |
| `settings.json` | Permissões, modelo padrão, plugins, hooks e regras do modo automático. |
| `agents/` | Os 24 agentes do núcleo, um arquivo por agente. |
| `agents/on-demand/` | Os nove agentes que só entram quando a demanda pede. |
| `agents/product/` | A linha de produto: três revisores de regra de negócio, fluxo ou mockup, sob demanda. |
| `hooks/` | `guard.mjs`, o hook de travas, com a configuração e os testes. |
| `skills/delegate/` | Ponte para o Codex: `SKILL.md`, `roles.json`, `delegate.mjs`, `sync-codex.mjs`, esquemas e testes. |
| `skills/plan-with-proof/` | O Fluxo 1 e os modelos de relatório, de ADR e de pre-mortem. |
| `skills/start/` | Abertura de sessão de execução. |
| `skills/` (demais) | Skills de design, grafo de código e apoio. Ver [Skills](#skills). |
| `memory/` | Preferências de trabalho, com índice em `memory/MEMORY.md`. |
| `context/` | Contexto local (fora do git; clone do `DevAlify/claude-context`). |
| `docs/agent-template.md` | O molde que todo agente segue. |
| `agent-memory/` | Memória própria dos agentes que escrevem. |
| `skills/setup-doctor/` | Verificador do setup: compara a máquina com este repositório. |
| `docs/superpowers/specs/`, `plans/` e `research/` | Specs, planos e pesquisas das mudanças do próprio setup. |

O `.gitignore` é uma lista de permissão: só o que está na tabela vai para o git. Credenciais, sessões e caches ficam fora.

## Agentes

São 33 agentes: 24 no núcleo e 9 sob demanda. Todo agente segue o [molde](docs/agent-template.md): frontmatter com `name`, `description`, `tools`, `model`, `effort` e `maxTurns` (e, quando cabe, `skills` e `memory`), e o corpo com Missão, Entradas, Processo, Barra de qualidade, Saída, Limites e Retorno. O `sync-codex.mjs` recusa agente fora do molde.

Cada papel tem o modelo do Claude e o equivalente do Codex. A equivalência: Opus corresponde ao Sol em esforço alto, Sonnet ao Sol, Haiku ao Luna; o Fable só por escalada e como padrão do mockup; o Astra só como fallback do mockup e por escalada. Onde aparece "só Claude", o papel precisa de algo que a área isolada do Codex não tem.

### Núcleo

| Agente | Área | Claude | Codex | Papel |
|---|---|---|---|---|
| [requirements-analyst](agents/requirements-analyst.md) | Produto | Opus, medium | Sol, high | Transforma o pedido em brief com critérios de aceite verificáveis. |
| [stack-researcher](agents/stack-researcher.md) | Pesquisa | Opus, high | só Claude (internet) | Pesquisa linguagens, frameworks e bibliotecas, com fonte por afirmação. |
| [infra-researcher](agents/infra-researcher.md) | Pesquisa | Opus, high | só Claude (internet) | Pesquisa infraestrutura, provedores, limites e preço, e faz a conta de capacidade. |
| [risk-researcher](agents/risk-researcher.md) | Pesquisa | Sonnet, high | só Claude (internet) | Segurança, LGPD, dependência de fornecedor e custo de saída. |
| [architect](agents/architect.md) | Arquitetura | Opus, high (Fable por escalada) | Sol, high (Astra por escalada) | Decide em ADR com pelo menos três alternativas e faz o pre-mortem. |
| [verifier](agents/verifier.md) | Arquitetura | Sonnet, high | só Claude (internet) | Abre cada fonte, refaz cada conta e tenta refutar a decisão. |
| [planner](agents/planner.md) | Arquitetura | Opus, medium | Sol, high | Fatia a spec aprovada em cartões atômicos. |
| [mockup-designer](agents/mockup-designer.md) | Design | Fable, high (padrão) | Astra, high (fallback) | Mockup para aprovação antes de qualquer mudança visível. |
| [ux-reviewer](agents/ux-reviewer.md) | Design | Sonnet, medium | só Claude (navegador) | Fidelidade ao mockup, estados, teclado, contraste e larguras, em todo PR com mudança visível. |
| [backend-engineer](agents/backend-engineer.md) | Engenharia | Sonnet, medium | Sol, medium | Implementa backend a partir de spec ou plano aprovado. |
| [frontend-implementer](agents/frontend-implementer.md) | Engenharia | Sonnet, medium | Sol, medium | Transcreve mockup aprovado em componentes de produção. |
| [migration-engineer](agents/migration-engineer.md) | Engenharia | Sonnet, high | Sol, high | Mudança de esquema de banco em duas fases. |
| [devops-engineer](agents/devops-engineer.md) | Engenharia | Sonnet, medium | Sol, medium | Pipeline, Dockerfile, plataforma de deploy e borda, com health check. |
| [debugger](agents/debugger.md) | Engenharia | Opus, high | Sol, high | Reproduz e prova a causa raiz de todo bug antes da correção. Não corrige. |
| [mechanical](agents/mechanical.md) | Engenharia | Haiku, low | Luna, low | Tarefa mecânica, sem decisão de desenho. |
| [test-engineer](agents/test-engineer.md) | Qualidade | Sonnet, medium | Sol, medium | Teste de aceitação antes da implementação, em tarefa de risco alto. |
| [acceptance-tester](agents/acceptance-tester.md) | Qualidade | Sonnet, medium | só Claude (navegador) | Confere cada critério de aceite na aplicação rodando. |
| [cross-reviewer](agents/cross-reviewer.md) | Qualidade | Sonnet, medium | Sol, low ou medium | Revisão única e final do simples e da média feitos pelo Codex. Itera com o executor até o teto. Não edita. |
| [tech-lead](agents/tech-lead.md) | Qualidade | Opus, medium | Sol, high | Revisão final da alta, do PR misto em `valer` fora de nível liberado e revisão sombra (sem veto). |
| [security-reviewer](agents/security-reviewer.md) | Segurança | Sonnet, high | Sol, high | Segurança em toda tarefa de risco alto e auditoria periódica da main. Não edita. |
| [dependency-auditor](agents/dependency-auditor.md) | Segurança | Sonnet, low | só Claude (internet) | Licença, manutenção e vulnerabilidade de dependência nova. |
| [release-verifier](agents/release-verifier.md) | Operações | Haiku, low | só Claude (rede e Linear) | Health check e smoke depois do merge. |
| [docs-writer](agents/docs-writer.md) | Operações | Haiku, low | Luna, low | Changelog e documentação, em commit próprio. |
| [stack-curator](agents/stack-curator.md) | Conhecimento | Sonnet, medium | só Claude (internet) | Mantém o radar da stack toda semana e abre PR com o que mudou. |

### Sob demanda

| Agente | Área | Claude | Codex | Papel |
|---|---|---|---|---|
| [pentester](agents/on-demand/pentester.md) | Segurança | Opus, high | só Claude (rede) | Teste de intrusão, só com escopo assinado. |
| [incident-responder](agents/on-demand/incident-responder.md) | Operações | Opus, high | só Claude (ssh e rede) | Incidente em produção: impacto, mitigação proposta, linha do tempo e postmortem. |
| [ai-engineer](agents/on-demand/ai-engineer.md) | Engenharia | Sonnet, medium | Sol, medium | Integra modelo de linguagem num produto, com o provedor já decidido. |
| [integration-engineer](agents/on-demand/integration-engineer.md) | Engenharia | Sonnet, medium | Sol, medium | API e webhook de terceiro. |
| [mobile-engineer](agents/on-demand/mobile-engineer.md) | Engenharia | Sonnet, medium | Sol, medium | Uso em celular além do responsivo; PWA primeiro. |
| [performance-engineer](agents/on-demand/performance-engineer.md) | Engenharia | Sonnet, medium | Sol, medium | Lentidão medida: mede antes, muda o mínimo, mede depois. |
| [data-analyst](agents/on-demand/data-analyst.md) | Dados | Sonnet, low | só Claude (acesso a banco) | Responde pergunta com número, só leitura. |
| [seo-i18n-reviewer](agents/on-demand/seo-i18n-reviewer.md) | Sites | Sonnet, low | Sol, low | Paridade entre idiomas, metadados e texto jurídico no lugar certo. |
| [dba](agents/on-demand/dba.md) | Dados | Opus, high | Sol, high | Modelagem PostgreSQL: desenha o modelo, mantém `docs/database.md` e revisa nomes, tipos, índices e comentários da migração antes de aplicar. Não aplica migração. |

### Linha de produto

Revisam regra de negócio, fluxo ou mockup antes da spec, cada um por um lado, só leitura. Rodam em paralelo o financeiro e o de operação; o gestor fecha, com os dois pareceres na mão.

| Agente | Área | Claude | Codex | Papel |
|---|---|---|---|---|
| [finance-specialist](agents/product/finance-specialist.md) | Produto | Opus, high | só Claude (internet) | Controladoria: caixa e DRE certos, sem contagem dupla, segregação de funções, com fonte oficial. |
| [product-operator](agents/product/product-operator.md) | Produto | Opus, high | só Claude (navegador) | Rotina de quem usa: o que trava o balcão, o que fica de fora e o que construir primeiro pelo uso real. |
| [business-manager](agents/product/business-manager.md) | Produto | Opus, high | só Claude (internet) | Gestor da companhia: valor, custo, risco e prazo; resolve as divergências e devolve as decisões do dono. |

Especialista de um único projeto fica em `<repositório>/.claude/agents/`, não aqui.

### Especialistas atualizados

- **Fontes de verdade.** Todo agente lê, antes de agir, a seção dele no radar da stack (`~/.claude/context/stack-radar.md`, quando existir), a documentação oficial ou a documentação local do projeto, e a versão instalada no repositório. Quando a fonte e o que o modelo lembra divergirem, vale a fonte.
- **Skills pré-carregadas.** No máximo duas por agente, só quando são essenciais ao papel (por exemplo `shadcn` no `frontend-implementer`).
- **Memória própria.** Agente que já escreve guarda as lições da área em `agent-memory/<nome>/`. Revisor não tem memória própria, para continuar só leitura.
- **Radar semanal.** O `stack-curator` roda toda semana numa rotina da nuvem do Claude Code, atualiza o radar, confere as skills de terceiros contra a origem e abre PR com o que mudou.

### Gates

| Gate | Quem | Quando |
|---|---|---|
| Critérios de aceite verificáveis | `requirements-analyst` | Antes da spec, em toda demanda que não seja ajuste pequeno |
| Spec aprovada | Alify | Antes de implementar |
| Prova do planejamento | `verifier` | Quando há escolha de tecnologia ou decisão difícil de reverter |
| Mockup aprovado | Alify | Antes de qualquer mudança visível |
| Causa raiz provada | `debugger` | Em todo bug, antes do cartão de correção |
| Comando destrutivo | Hook | Sempre |
| Commit atômico | Hook e ponte | Sempre |
| Verificação por commit | Ponte | Em toda execução do Codex |
| Revisão única, código do Codex | `cross-reviewer` no simples e na média, que também é a final; `tech-lead` na alta, que também é a final, com `security-reviewer` antes | Em todo PR, com teto pelo nível (simples: 1 rodada e 1 conferência; média e alta: 2) e sem ciclo reaberto |
| Revisão única, código do Claude (fallback) | Codex, com `review --level <nível>`. No simples e na média, o `APPROVE` do Codex é a final; na alta, a final é do `tech-lead`, com `security-reviewer` antes | Em todo PR. PR misto: cada parte pelo fornecedor que não a escreveu, com as duas cruzadas no HEAD; em `aviso` (simples e média), a final é o `cross-reviewer`; em `valer`, a final leve só vale em nível listado em `v4Levels`, e fora dele é o `tech-lead` |
| Aceite na aplicação rodando | `acceptance-tester` | Em tarefa com tela ou fluxo de usuário |
| Revisão de UX | `ux-reviewer` | Em todo PR com mudança visível |
| Dependência nova | `dependency-auditor` | Quando o PR altera `package.json` ou o lockfile |
| Segurança | `security-reviewer` | Em tarefa alta, antes da final, e auditoria periódica da main a cada 7 dias (passo 4c da skill `start`) |
| Revisão final | Leve no simples e na média (`cross-reviewer` no código do Codex, `codex` no do Claude); `tech-lead` na alta | Em todo PR. Em `valer`, a leve só vale em nível liberado; fora dele, o `tech-lead` |
| Merge | Hook e, em `valer`, a fila (`delegate.mjs queue`) | Em todo `gh pr merge`; a fila faz o merge quando o repositório está em `valer` |
| Pós-deploy | `release-verifier` | Depois de todo merge com deploy |

## Papéis e modelos

A fonte única é o [roles.json](skills/delegate/roles.json). Se outra tabela divergir dele, vale o `roles.json`.

| Função | Executor | Modelo e esforço | Agente | Teto semanal | Plano B |
|---|---|---|---|---|---|
| `spec` | Claude | Opus | (brainstorming, writing-plans) | | |
| `mockup` | Claude | Fable, high | mockup-designer; skills de design | 40% (só do Astra) | Codex Astra high, com `Executor: codex` no cartão, quando o plano do Claude não tem o Fable; sem os dois, Opus no esforço máximo ou Sol high |
| `frontend` | Codex ou Claude | gpt-6.2-sol, medium, ou Sonnet | frontend-implementer | 70% | o outro fornecedor |
| `backend` | Codex ou Claude | gpt-6.2-sol, medium, ou Sonnet | backend-engineer | 70% | o outro fornecedor |
| `mechanical` | Codex ou Claude | gpt-6-luna, low, ou Haiku | mechanical; ponytail | 85% | o outro fornecedor |
| `review` | o fornecedor que não implementou | gpt-6.2-sol: low no simples, medium na média, high na alta (`--level`); Claude: Sonnet | cross-reviewer | sempre liberada | |
| `final-review` | Claude, na alta (e no PR misto fora de nível liberado) | Opus, medium (no Codex, gpt-6.2-sol, high) | tech-lead | | |

No simples e na média, a final leve depende do modo. Em `aviso`, que vale para todos os repositórios hoje, a final é a própria revisão única: `cross-reviewer` quando o Codex executou, `APPROVE` do Codex quando o Claude executou. Em `valer`, a final leve só vale em nível listado em `v4Levels`; fora dele, a final é do `tech-lead`. O PR misto segue a mesma regra, com as duas cruzadas no HEAD. Na alta, a final é sempre do `tech-lead`.

O `roles.json` descreve o time inteiro em três tipos de função: executor Codex com plano B no Claude, executor Claude com equivalente no Codex (o cartão força o Codex com `Executor: codex`) e só Claude. A tabela acima mostra as funções de implementação e de revisão mais usadas.

**Quem implementa cada tarefa**, nesta ordem: o campo `Requer:` do cartão manda para o Claude; o fornecedor acima do teto cede ao outro; o restante vai para o Codex. O paralelismo segue `_routing.parallel` no `roles.json`: até 5 execuções do Codex e 2 do Claude, respeitadas pelo orquestrador.

Nos agentes do Claude, o modelo segue o apelido (`haiku`, `sonnet`, `opus`). O `fable` só entra por escalada, com o ok do Alify, exceto o `mockup-designer`, em que é o padrão (autorização de 22 e 23/11/2026); indisponível, o papel de escalada roda em `opus` e o mockup vai ao Astra.

## Travas automáticas

O hook [guard.mjs](hooks/guard.mjs) roda antes de todo comando de terminal do Claude Code (Bash e PowerShell). Está registrado em `settings.json`. A configuração base (`hooks/guard.config.json`, vazia) é sobrescrita por `~/.claude/context/config.json`, onde ficam os `owners` e as `accounts` da máquina.

A regra de merge de cada repositório vem do `skills/delegate/gravity-map.json` de `origin/main`, lido por `git show`. Se a leitura falhar ou o mapa estiver inválido, o guard nega o merge e diz como sair.

| Regra | Onde vale | O que faz |
|---|---|---|
| Comando destrutivo | Em qualquer repositório | Nega apagar raiz, home ou drive, `taskkill /IM`, `Stop-Process -Name`, reset de banco do Prisma, script da internet direto no shell e `DROP` ou `TRUNCATE` por linha de comando. Pede confirmação em `push --force`, `reset --hard`, `clean -f`, `checkout -- .` e afins. |
| Commit atômico | Repositórios dos donos listados em `owners` | Nega `git add -A`, `git add .`, `git commit -a` e mensagem fora do formato Conventional Commits. |
| Nada direto na main | Repositórios dos donos listados em `owners` | Nega `git commit` estando na `main` ou `master` (o primeiro commit de repositório vazio passa) e `git push` com destino `main` ou `master`. |
| Gate de merge | Repositórios dos donos listados em `owners` | Nega `gh pr merge` com squash ou rebase, com a label `no-automerge` ou sem a aprovação registrada no PR. |

A aprovação registrada é um comentário no PR, no formato `final-review: APPROVE <revisor> <sha>`. O sinal leva o SHA completo do último commit (40 hexadecimais) e só vale publicado pela conta do dono do repositório. Em `aviso`, a linha `final-review` só vale com `cross-reviewer`, `codex` ou `tech-lead` como revisor. `GUARD_MERGE_GATE=off` desliga só o gate.

**Gravidade e modos.** O nível do PR sobe pelo piso dos caminhos (os `default` e as `rules` do `gravity-map.json` de `origin/main`, e o `.claude/gravity.json` do repositório, também lido da `origin/main`) e por `Risco: alto`. Alguns caminhos exigem gates: `dependencias` quando muda `package.json` ou o lockfile, e `seguranca` na tarefa alta. O modo de cada repositório vem do mapa:

- `aviso` é o modo de todos os repositórios hoje. O orquestrador faz o merge com a final da tabela de assinaturas.
- `valer` faz o merge pela fila (`delegate.mjs queue`). Só liga depois da observação de 10 PRs simples em pelo menos 5 dias, com `so-final=0`.
- A fila pausa um repositório inteiro, ou só o nível simples. Os comandos estão em [Pausar ou retomar a fila](#pausar-ou-retomar-a-fila-de-um-repositório).

Limites: o hook analisa texto. Comando ofuscado, script em arquivo e merge por `gh api` não são vistos. Ele segura erro e pressa; não é controle de segurança.

## Skills

| Skill | Para quê |
|---|---|
| `delegate` | Despachar tarefa para o Codex, revisar e levar até o merge. |
| `start` | Abrir sessão de execução: Status do plano, Linear e uso da semana. |
| `plan-with-proof` | Planejamento com pesquisa, decisão em ADR e verificação independente. |
| `setup-doctor` | Conferir e completar o setup ao trocar de conta ou de máquina. |
| `graphify` | Grafo de conhecimento do código. Consultar o grafo antes de abrir arquivos. |
| `design-taste-frontend`, `high-end-visual-design`, `impeccable`, `redesign-existing-projects` | Desenho e revisão de interface. |
| `getdesign` | Extrair o `design.md` de um site de referência. |
| `web-design-guidelines` | Checklist de acessibilidade, foco, formulários e estados. |
| `humanizer` | Tirar marcas de texto gerado por IA. |
| `find-skills` | Achar e instalar skills. |
| `reverse-engineer-anything` | Engenharia reversa com o REA. |
| `shadcn` | Skill oficial do shadcn: componentes, CLI e registry. O shadcn é o padrão de componentes da casa. |
| `vercel-react-best-practices` | Regras de desempenho para React e Next.js, da Vercel. |
| `next-dev-loop` | Verificar mudanças com o `next dev` rodando. Oficial do Next.js. |
| `next-bundle-optimizer` | Analisar e reduzir o bundle. Oficial do Next.js. |
| `agent-browser` | Navegador para agentes (snapshot da árvore de acessibilidade com refs, sem screenshot). Usado pelo `acceptance-tester` e pelo `ux-reviewer`. O conteúdo vem do próprio CLI (`agent-browser skills get core`); sempre com `--session` próprio, nunca `--cdp` nem `--auto-connect`. |
| `supabase-postgres-best-practices` | Regras de Postgres (índice, lock, conexão, migração), da Supabase, para Postgres em qualquer lugar. Pré-carregada no `migration-engineer` e no `dba`. |
| `security-review` | Revisão de segurança só com achado de alta confiança, com guias OWASP e de JavaScript, do Sentry. Pré-carregada no `security-reviewer`. |

Skills de terceiros são copiadas sem alteração, e o commit que adiciona cada uma registra o repositório e a revisão de origem. Correção local, quando a revisão acha erro na skill, vai em commit próprio (`fix(skills): ...`). Origens: `web-design-guidelines`, `vercel-react-best-practices` (`vercel-labs/agent-skills`), `find-skills` (`vercel-labs/skills`), `shadcn` (`shadcn-ui/ui`), `next-dev-loop` e `next-bundle-optimizer` (`vercel/next.js`), `agent-browser` (`vercel-labs/agent-browser`, tag da versão instalada), `supabase-postgres-best-practices` (`supabase/agent-skills`), `security-review` (`getsentry/skills`).

### Plugins

Os plugins não ficam em `skills/`: são instalados à parte (ver [Instalar no Linux](#instalar-no-linux)) e ativados em `settings.json`. Eles fornecem o processo e a régua de escopo que o `CLAUDE.md` manda seguir.

**superpowers** (`obra/superpowers-marketplace`): o processo de trabalho.

| Skill | Para quê |
|---|---|
| `brainstorming` | Explorar a intenção e o desenho antes de qualquer trabalho criativo. |
| `writing-plans` | Transformar uma spec em plano antes de mexer no código. |
| `executing-plans` | Executar um plano em outra sessão, com pontos de revisão. |
| `subagent-driven-development` | Executar as tarefas independentes de um plano com subagentes. |
| `dispatching-parallel-agents` | Rodar em paralelo tarefas sem estado compartilhado. |
| `test-driven-development` | Teste antes do código, em funcionalidade e em correção de bug. |
| `systematic-debugging` | Investigar a causa de um bug antes de propor correção. |
| `verification-before-completion` | Exigir o comando e a saída como prova antes de dizer "pronto". |
| `requesting-code-review`, `receiving-code-review` | Pedir revisão e receber revisão com rigor. |
| `using-git-worktrees` | Isolar o trabalho em worktree. |
| `finishing-a-development-branch` | Decidir como integrar a branch quando os testes passam. |
| `writing-skills` | Criar e testar skills. |
| `using-superpowers` | Regra de procurar e usar as skills antes de responder. |

**ponytail** (`DietrichGebert/ponytail`): a régua de escopo. Fica ativo em toda sessão por hooks próprios.

| Skill | Para quê |
|---|---|
| `ponytail` | Solução mínima: YAGNI, biblioteca padrão primeiro, nada de abstração não pedida. |
| `ponytail-review` | Revisar o diff só para achar excesso de engenharia. |
| `ponytail-audit` | A mesma caça ao excesso, no repositório inteiro. |
| `ponytail-debt` | Juntar os comentários `ponytail:` num registro de dívida. |
| `ponytail-gain`, `ponytail-help` | Placar de impacto e cartão de referência dos comandos. |

## Tarefas comuns

### Criar ou alterar um agente

1. Copie o [molde](docs/agent-template.md) para `agents/<nome>.md` (ou `agents/on-demand/<nome>.md`) e preencha o frontmatter (`name`, `description`, `tools`, `model`, `effort`, `maxTurns`) e as sete seções. O `model` vale quando o agente roda no Claude.
2. Se o agente for executar no Codex, aponte uma função do `roles.json` para ele (campo `agent`). No Codex, o modelo e o esforço vêm da função, não do agente.
3. Rode `node ~/.claude/skills/delegate/sync-codex.mjs` para o Codex receber a mudança. Ele valida o molde, confere que as skills citadas no `roles.json` existem no Codex e remove agente gerado que ficou órfão.
4. Abra branch e PR neste repositório, com revisão única e revisão final, como manda a skill [delegate](skills/delegate/SKILL.md).
5. Depois do merge, dê pull nas outras máquinas e rode o `sync-codex.mjs` nelas.

### Alterar uma regra da casa

Edite o `CLAUDE.md`, rode o `sync-codex.mjs` (ele gera o `~/.codex/AGENTS.md` a partir do `CLAUDE.md` e do índice da memória) e siga os passos 4 e 5 acima.

### Sincronizar com o Codex

```bash
node ~/.claude/skills/delegate/sync-codex.mjs
```

Gera os agentes em `~/.codex/agents/`, copia as skills listadas em `SKILLS` no próprio script e escreve o `~/.codex/AGENTS.md`. A pasta `~/.codex` não é versionada: tudo nela que vem deste repositório é gerado.

### Conferir o setup numa conta ou máquina nova

```bash
node ~/.claude/skills/setup-doctor/doctor.mjs
```

O script só lê. Ele compara a máquina com este repositório (arquivos, hook registrado, plugins, agentes citados no `roles.json`, Codex sincronizado, ferramentas, contas do GitHub e apelido ssh) e imprime a correção de cada item que falta. Aplique uma correção por vez e rode de novo até sair com 0. O que é por conta e o script não vê: os conectores do claude.ai e as rotinas agendadas na nuvem.

### Pausar ou retomar a fila de um repositório

A fila é o `delegate.mjs queue`. Com `--pause`, a fila para o repositório inteiro; com `--level simples`, só o nível simples. O motivo e a evidência são obrigatórios e não aceitam quebra de linha.

Na máquina onde a pausa foi gravada, o efeito depende do modo do repositório:

- em `valer`, o guard nega o `gh pr merge` do repositório pausado. Com o nível simples pausado, um PR simples só sai com `final-review: APPROVE tech-lead` no SHA completo do HEAD;
- em `aviso`, o guard só mostra o motivo como aviso, e quem segura o merge é a fila.

```bash
node ~/.claude/skills/delegate/delegate.mjs queue <repoDir> --pause "<motivo>"
node ~/.claude/skills/delegate/delegate.mjs queue <repoDir> --pause "<motivo>" --level simples
node ~/.claude/skills/delegate/delegate.mjs queue <repoDir> --resume "<evidência>"
node ~/.claude/skills/delegate/delegate.mjs queue <repoDir> --resume "<evidência>" --level simples
```

Sem opção, o comando só simula a fila. Na fila, a pausa vale em `aviso` e em `valer`. Ela fica no estado desta máquina: em outra máquina, repita o `--pause`. A evidência é o que prova a recuperação (o link do run verde, o commit da correção ou o PR do teste) e fica registrada para auditoria; a fila não a confere.

### Despachar uma tarefa

Siga a skill [delegate](skills/delegate/SKILL.md): cartão a partir do `card-template.md`, `delegate.mjs run` em segundo plano e leitura do resultado por `delegate.mjs summary <id>`.

## Memória

- **Preferências de trabalho:** `memory/`, com o índice `memory/MEMORY.md` importado pelo `CLAUDE.md`. Vale em qualquer empresa ou projeto.
- **Empresa e projetos:** `~/.claude/context/memory/` e `~/.claude/context/projects/`, no contexto local. A memória automática de projeto do Claude Code (`~/.claude/projects/`) fica fora do git do setup.
- **Formato:** um arquivo por fato, com frontmatter (`name`, `description`, `metadata.type`) e uma linha no índice.
- Pendência e tarefa vão para o Linear, nunca para a memória.

## Convenções do repositório

- **Mudança versionada:** branch, PR, revisão única, revisão final e merge. Nada direto na `main`.
- **Commits:** em inglês, um por mudança lógica, no formato Conventional Commits (`feat`, `fix`, `docs`, `chore`, com escopo quando ajuda, por exemplo `fix(delegate): ...`).
- **Branches:** `agent/<id>` para trabalho do Codex (o `id` já traz a issue e a função), `feat/*` para trabalho do Claude, `fix/*` e `chore/*` para correção e manutenção, `docs/*` e `memory/*` para documentação e memória.
- **Specs e planos:** `docs/superpowers/specs/AAAA-MM-DD-<tema>-design.md` e `docs/superpowers/plans/AAAA-MM-DD-<tema>.md`. Todo plano termina com `## Status`.
- **Merge:** com merge commit, nunca squash.
- **Conta do GitHub:** a conta segue o dono do repositório, sem trocar a conta ativa do `gh`, pelo mapa `accounts` do contexto local: `GH_TOKEN=$(gh auth token --user <conta>) git push`.
- **Idioma:** código, commits, rotas e banco em inglês. Documentação e interface em português.
- **Segredos:** nunca no repositório, no chat ou em log.

## Contexto local

Tudo que é de uma empresa, máquina ou projeto fica em `~/.claude/context/`, fora do git do setup:

| Arquivo | Uso |
|---|---|
| `CONTEXT.md` | Empresa, infra, contas, Linear, grafos. Importado pelo `CLAUDE.md`. |
| `config.json` | `owners` e `accounts` (hook e doctor) e `ssh` (apelidos que o doctor confere). |
| `memory/`, `projects/` | Memória de empresa e de projetos. |
| `stack-radar.md` | Radar da stack, mantido pelo `stack-curator`. |

Sem essa pasta, o setup roda igual, só que sem contexto: o hook não trava commit em nenhum repositório e o doctor não pede apelido ssh. Trocar de empresa, ou plugar um "cérebro" central no futuro, é trocar o que está nessa pasta.

## Instalar no Linux

```bash
cd ~/.claude
git init -b main
git remote add origin https://github.com/DevAlify/claude-setup.git
git fetch origin
git reset --hard origin/main      # sobrescreve só os arquivos versionados
git branch -u origin/main

claude plugin marketplace add obra/superpowers-marketplace
claude plugin install superpowers@superpowers-marketplace
claude plugin marketplace add DietrichGebert/ponytail
claude plugin install ponytail@ponytail
uv tool install graphifyy         # CLI que a skill graphify usa
brew install rtk                  # RTK (no Windows: winget install rtk-ai.rtk); o settings.json chama o hook dele
mkdir -p ~/.config/rtk && cp ~/.claude/hooks/rtk-config.toml ~/.config/rtk/config.toml   # Linux; git diff, git show, cat, head e tail fora da reescrita (no Windows: %APPDATA%\rtk\config.toml)
npm i -g agent-browser@0.41.2 && agent-browser install   # navegador dos revisores de tela
gh repo clone DevAlify/claude-context ~/.claude/context   # contexto local (opcional)
# linear-cli (schpet/linear-cli): binário da release, conferido pelo checksum
V=v3.1.0; F=linear-x86_64-unknown-linux-gnu.tar.xz; D=$(mktemp -d)
gh release download $V -R schpet/linear-cli -p "$F*" -D $D && (cd $D && sha256sum -c $F.sha256 && tar -xJf $F) \
  && install -m 755 $D/linear-x86_64-unknown-linux-gnu/linear ~/.local/bin/linear
linear auth login                 # uma vez por workspace do Linear, com a chave de API pessoal

node ~/.claude/skills/delegate/sync-codex.mjs   # leva agentes, skills e regras para o Codex
node ~/.claude/skills/setup-doctor/doctor.mjs   # confere o que ainda falta nesta máquina
```

Para atualizar:

```bash
cd ~/.claude && git pull
node ~/.claude/skills/delegate/sync-codex.mjs   # se o pull mudou agente, skill, CLAUDE.md ou o índice da memória
```

## Medição

```bash
node ~/.claude/skills/delegate/delegate.mjs usage --claude
```

Mostra os limites do Codex e os tokens do Claude dos últimos 7 dias, por modelo e por tipo (`main:` é a sessão de orquestração, `sub:` são subagentes). A skill `start` roda esse comando no início de cada sessão.

## Evolução do setup

| Data | Mudança | Documento |
|---|---|---|
| 14/12/2026 | Astra passa a `gpt-6.3-astra` (testado no Codex CLI 0.177.4); skills de terceiros e graphify atualizados | este PR |
| 23/11/2026 | V3, fase 2: fila de merge (`delegate.mjs queue`), pausa por repositório e por nível, segurança periódica no lugar da trava da leva, SHA completo nos sinais de aprovação, Argos aposentado | [plano](docs/superpowers/plans/2026-11-19-fluxo-por-gravidade.md) |
| 20/11/2026 | V4: o Codex executa, o Claude orquestra; uma revisão por PR, do fornecedor que não executou; fallback no Claude pelo teto semanal ou `Requer:` | [plano do braço](docs/superpowers/plans/2026-11-20-v4-codex-braco.md), [plano da revisão](docs/superpowers/plans/2026-11-20-v4-skills-revisao.md) |
| 19/11/2026 | V3, fase 1: gravidade (simples, média, alta) define a força da revisão; uma lente por revisor; tarefa vira um PR; sem ciclo reaberto; fila de merge nas fases 2 e 3 | [spec](docs/superpowers/specs/2026-11-19-fluxo-por-gravidade-design.md) |
| 18/11/2026 | Codex nos modelos `gpt-6.2-sol` e `gpt-6.2-astra` (testados no Codex CLI 0.169.0; a 0.159.3 não os aceitava) | PR 52 |
| 17/11/2026 | V2.2: uso por papel, travas da `main` e do RTK, RTK e agent-browser, dieta de plugins e conectores, skills de Postgres e de segurança | [relatório](docs/superpowers/research/2026-11-17-setup-v2-2/relatorio.md) |
| 12/11/2026 | Setup genérico: contexto de empresa, infra, contas e projetos sai para `DevAlify/claude-context` (`~/.claude/context/`) | PR "setup genérico" |
| 12/11/2026 | V2.1: 32 agentes com equivalente no Codex, especialistas atualizados, radar semanal e verificador do setup | [plano](docs/superpowers/plans/2026-11-12-setup-v2-1.md) |
| 12/11/2026 | V2: time de 18 papéis, planejamento com prova, Claude e Codex implementam, commit atômico e travas | [spec](docs/superpowers/specs/2026-11-11-setup-v2-design.md) |
| 21/10/2026 | Fluxo econômico: sessões separadas, teto de duas rodadas de revisão | [spec](docs/superpowers/specs/2026-10-21-fluxo-economico-design.md) |
| 01/10/2026 | Orquestração multimodelo: o Claude orquestra e o Codex executa | [spec](docs/superpowers/specs/2026-10-01-orquestracao-multimodelo-design.md) |
