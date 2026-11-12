# claude-setup

Setup de agentes da syphrax para o Claude Code e o Codex: regras da casa, agentes, skills, ponte entre os dois fornecedores e memória da empresa. Este repositório é a pasta `~/.claude` do Alify.

A máquina principal é o Windows. A VM só faz pull.

## Índice

1. [Como o setup funciona](#como-o-setup-funciona)
2. [O que tem em cada pasta](#o-que-tem-em-cada-pasta)
3. [Agentes](#agentes)
4. [Papéis e modelos](#papéis-e-modelos)
5. [Skills](#skills)
6. [Tarefas comuns](#tarefas-comuns)
7. [Memória](#memória)
8. [Convenções do repositório](#convenções-do-repositório)
9. [Instalar na VM](#instalar-na-vm-linux)
10. [Medição](#medição)
11. [Evolução do setup](#evolução-do-setup)

## Como o setup funciona

As regras completas estão no [CLAUDE.md](CLAUDE.md), que o Claude Code carrega em toda sessão. Em resumo:

| Etapa | Onde acontece | Modelo | Saída |
|---|---|---|---|
| Decisão (brainstorming, spec, plano) | Chat do Claude | Opus medium | Spec e plano em `docs/superpowers/`, com `## Status` |
| Execução (cartões, despachos, PR) | Chat novo do Claude, aberto com a skill `start` | Sonnet | Cartões despachados pela skill `delegate` |
| Implementação | Codex, pela ponte `delegate.mjs` | Conforme o `roles.json` | Worktree e branch `agent/<id>` com o trabalho commitado |
| Revisão cruzada | O fornecedor que não implementou | Sonnet ou Sol | Parecer no formato de `review.schema.json`, no máximo duas rodadas |
| Revisão final | `tech-lead` (PR `agent/*` e repositório fora da organização) ou Argos (PR `feat/*`) | Opus ou Sol | Aprovação antes do merge |
| Segurança | `security-reviewer`, uma vez por leva | Sonnet | `APPROVE`, `APPROVE_WITH_NOTES` ou `BLOCK` |

O contexto mora em arquivos (spec, plano, Linear e memória), nunca no chat. Cada etapa abre um chat novo.

## O que tem em cada pasta

| Caminho | Conteúdo |
|---|---|
| `CLAUDE.md` | Regras da casa. Vale em todos os repositórios. |
| `settings.json` | Permissões, modelo padrão, plugins e regras do modo automático. |
| `agents/` | Agentes do Claude Code, um arquivo por agente. |
| `skills/delegate/` | Ponte para o Codex: `SKILL.md`, `roles.json`, `delegate.mjs`, `sync-codex.mjs`, esquemas e testes. |
| `skills/start/` | Abertura de sessão de execução. |
| `skills/` (demais) | Skills de design, grafo de código e apoio. Ver [Skills](#skills). |
| `memory/` | Memória da empresa, com índice em `memory/MEMORY.md`. |
| `projects/<projeto>/memory/` | Memória de um projeto específico. |
| `docs/superpowers/specs/` e `plans/` | Specs e planos das mudanças do próprio setup. |

O `.gitignore` é uma lista de permissão: só o que está na tabela vai para o git. Credenciais, sessões e caches ficam fora.

## Agentes

| Agente | Papel | Ferramentas | Quando entra |
|---|---|---|---|
| [backend-engineer](agents/backend-engineer.md) | Implementa backend a partir de spec ou plano aprovado. Decisão que muda a spec volta como `BLOCKED`. | Leitura, edição e terminal | Função `backend` |
| [frontend-implementer](agents/frontend-implementer.md) | Transcreve mockup aprovado em componentes de produção, com shadcn e 21st.dev. | Leitura, edição e terminal | Função `frontend`, só com mockup aprovado |
| [cross-reviewer](agents/cross-reviewer.md) | Revisão cruzada entre fornecedores. Não edita. | Leitura e terminal | Depois de cada implementação |
| [security-reviewer](agents/security-reviewer.md) | Revisão de segurança: OWASP, segredos, auth, LGPD, dependências. Não edita. | Leitura e terminal | Uma vez por leva e sob demanda |
| [tech-lead](agents/tech-lead.md) | Revisão final de PR `agent/*` e de repositório fora da organização. Não edita nem faz merge. | Leitura, terminal e web | Uma chamada por PR |

Especialista de um único projeto fica em `<repositório>/.claude/agents/`, não aqui.

## Papéis e modelos

A fonte única é o [roles.json](skills/delegate/roles.json). Se outra tabela divergir dele, vale o `roles.json`.

| Função | Executor | Modelo e esforço | Agente | Teto semanal | Plano B |
|---|---|---|---|---|---|
| `spec` | Claude | Opus | (brainstorming, writing-plans) | | |
| `mockup` | Codex | gpt-6-astra, high | nenhum; skills de design | 40% | Sol medium, depois fila |
| `frontend` | Codex | gpt-6.1-sol, medium | frontend-implementer | 70% | Claude Sonnet, mesmo agente |
| `backend` | Codex | gpt-6.1-sol, medium | backend-engineer | 70% | Claude Sonnet, mesmo agente |
| `mechanical` | Codex | gpt-6-luna, low | nenhum; ponytail | 85% | Claude Haiku |
| `review` | Codex | gpt-6.1-sol, low (medium com `Risco: alto`) | cross-reviewer | sempre liberada | |
| `final-review` | Claude | Opus | tech-lead | | |

Nos agentes do Claude, o modelo segue o apelido (`haiku`, `sonnet`, `opus`). O `fable` só entra por escalada, com o ok do Alify.

## Skills

| Skill | Para quê |
|---|---|
| `delegate` | Despachar tarefa para o Codex, revisar e levar até o merge. |
| `start` | Abrir sessão de execução: Status do plano, Linear e uso da semana. |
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

Skills de terceiros são copiadas sem alteração, e o commit que adiciona cada uma registra o repositório e a revisão de origem. Correção local, quando a revisão acha erro na skill, vai em commit próprio (`fix(skills): ...`). Origens: `web-design-guidelines`, `vercel-react-best-practices` (`vercel-labs/agent-skills`), `find-skills` (`vercel-labs/skills`), `shadcn` (`shadcn-ui/ui`), `next-dev-loop` e `next-bundle-optimizer` (`vercel/next.js`).

### Plugins

Os plugins não ficam em `skills/`: são instalados à parte (ver [Instalar na VM](#instalar-na-vm-linux)) e ativados em `settings.json`. Eles fornecem o processo e a régua de escopo que o `CLAUDE.md` manda seguir.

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

1. Escreva ou edite `agents/<nome>.md` com `name`, `description`, `tools` e `model` no frontmatter. O `model` vale quando o agente roda no Claude.
2. Se o agente for executar no Codex, aponte uma função do `roles.json` para ele (campo `agent`). No Codex, o modelo e o esforço vêm da função, não do agente.
3. Rode `node ~/.claude/skills/delegate/sync-codex.mjs` para o Codex receber a mudança.
4. Abra branch e PR neste repositório, com revisão cruzada e revisão final do `tech-lead`.
5. Depois do merge, dê pull na VM e rode o `sync-codex.mjs` lá.

### Alterar uma regra da casa

Edite o `CLAUDE.md`, rode o `sync-codex.mjs` (ele gera o `~/.codex/AGENTS.md` a partir do `CLAUDE.md` e do índice da memória) e siga os passos 4 e 5 acima.

### Sincronizar com o Codex

```bash
node ~/.claude/skills/delegate/sync-codex.mjs
```

Gera os agentes em `~/.codex/agents/`, copia as skills listadas em `SKILLS` no próprio script e escreve o `~/.codex/AGENTS.md`. A pasta `~/.codex` não é versionada: tudo nela que vem deste repositório é gerado.

### Despachar uma tarefa

Siga a skill [delegate](skills/delegate/SKILL.md): cartão a partir do `card-template.md`, `delegate.mjs run` em segundo plano e leitura do resultado por `delegate.mjs summary <id>`.

## Memória

- **Da empresa:** `memory/`, com o índice `memory/MEMORY.md` importado pelo `CLAUDE.md`. Carrega em qualquer repositório, no Windows e na VM.
- **De um projeto:** `projects/<caminho-do-projeto>/memory/`. Os projetos do Windows vão para o git. Os da VM (caminhos que começam com `-`) ficam fora.
- **Formato:** um arquivo por fato, com frontmatter (`name`, `description`, `metadata.type`) e uma linha no índice.
- Pendência e tarefa vão para o Linear, nunca para a memória.

## Convenções do repositório

- **Mudança versionada:** branch, PR, revisão cruzada, revisão final e merge. Nada direto na `main`.
- **Commits:** em inglês. O costume do repositório é o formato Conventional Commits (`feat`, `fix`, `docs`, `chore`, com escopo quando ajuda, por exemplo `fix(delegate): ...`). Um commit por mudança lógica.
- **Branches:** `agent/<id>` para trabalho do Codex (o `id` já traz a issue e a função), `feat/*` para trabalho do Claude, `fix/*` e `chore/*` para correção e manutenção, `docs/*` e `memory/*` para documentação e memória.
- **Specs e planos:** `docs/superpowers/specs/AAAA-MM-DD-<tema>-design.md` e `docs/superpowers/plans/AAAA-MM-DD-<tema>.md`. Todo plano termina com `## Status`.
- **Conta do GitHub:** `DevAlify`. Confira `gh auth status` antes de qualquer push.
- **Idioma:** código, commits, rotas e banco em inglês. Documentação e interface em português.
- **Segredos:** nunca no repositório, no chat ou em log.

## Instalar na VM (Linux)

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

node ~/.claude/skills/delegate/sync-codex.mjs   # leva agentes, skills e regras para o Codex
```

Para atualizar:

```bash
cd ~/.claude && git pull
node ~/.claude/skills/delegate/sync-codex.mjs   # se o pull mudou agente, skill, CLAUDE.md ou o índice da memória
```

A VM nunca faz commit nem push neste repositório, só pull.

## Medição

```bash
node ~/.claude/skills/delegate/delegate.mjs usage --claude
```

Mostra os limites do Codex e os tokens do Claude dos últimos 7 dias, por modelo e por tipo (`main:` é a sessão de orquestração, `sub:` são subagentes). A skill `start` roda esse comando no início de cada onda.

## Evolução do setup

| Data | Mudança | Documento |
|---|---|---|
| 01/10/2026 | Orquestração multimodelo: o Claude orquestra e o Codex executa | [spec](docs/superpowers/specs/2026-10-01-orquestracao-multimodelo-design.md) |
| 21/10/2026 | Fluxo econômico: sessões separadas, teto de duas rodadas de revisão | [spec](docs/superpowers/specs/2026-10-21-fluxo-economico-design.md) |
