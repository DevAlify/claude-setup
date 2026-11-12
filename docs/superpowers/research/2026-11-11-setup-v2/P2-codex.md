# P2: o que o Codex CLI oferece hoje e como dividir trabalho entre dois fornecedores

Pesquisa de 11/11/2026. Somente leitura. Fontes oficiais: `developers.openai.com/codex` redireciona com 308 para `learn.chatgpt.com/docs` (testado agora). As páginas citadas abaixo estão em `https://learn.chatgpt.com/codex/...`. A ajuda local vem de `codex --help` e das ajudas dos subcomandos na versão instalada.

## (a) O que o Codex oferece e os limites

**Versão instalada:** `codex-cli 0.159.3` (`codex --version`). A memória registra 0.159 em 01/10 (`memory/codex-modelos-e-creditos.md:11`).

### Subagentes e agentes customizados
- O que são: "A delegated agent that Codex starts to handle a specific task." (/codex/agent-configuration/subagents)
- Agente customizado: "standalone TOML files under `~/.codex/agents/` for personal agents or `.codex/agents/` for project-scoped agents". Os campos obrigatórios são `name`, `description` e `developer_instructions`. Os campos `model` e `model_reasoning_effort` do arquivo "take precedence" (mesma página).
- Agentes prontos: `default`, `worker` e `explorer` (mesma página).
- **Limite de isolamento:** "Subagents inherit the parent turn's current sandbox and approval settings"; "A custom agent file can't replace those settings". Um revisor "somente leitura" só é garantido pela sandbox do processo pai (mesma página).
- **Paralelismo:** o teto é `agents.max_concurrent_threads_per_session` ("excluding the primary"). O valor padrão não está documentado (mesma página e /codex/config-file/config-reference).
- **Custo:** "subagent workflows consume more tokens than comparable single-agent runs" (mesma página).
- **Escrita em paralelo:** "Be more careful with parallel write-heavy workflows, because agents editing code at once can create conflicts". A página recomenda paralelismo para leitura: exploração, testes, triagem e resumo (mesma página).
- Flags locais: `multi_agent` está stable/true e `multi_agent_v2` está stable/false (`codex features list`).
- Uso no setup: o `sync-codex.mjs` já converte os agentes `.md` do Claude em `~/.codex/agents/<nome>.toml` e gera o `~/.codex/AGENTS.md` (`skills/delegate/sync-codex.mjs:38-43`).

### exec (modo não interativo)
- "By default, `codex exec` runs in a read-only sandbox"; para editar, usa-se `--sandbox workspace-write`. `--full-auto` "is no longer supported" (/codex/non-interactive-mode).
- `--json` gera eventos JSONL, `--output-schema` restringe a resposta final a um JSON Schema, `-o` grava a última mensagem e `exec resume` continua uma sessão (mesma página; `codex exec --help`).
- Precisa de um repositório Git: "Codex requires commands to run inside a Git repository to prevent destructive changes" (mesma página).
- Flags locais úteis: `--worktree` ("Run the session in a new managed Git worktree"), `--ephemeral`, `--ignore-user-config`, `--ignore-rules`, `-p/--profile` e `--approve-for-me` (`codex exec --help`).
- A ponte usa exatamente isto: `exec -m <modelo> -c model_reasoning_effort=<esforço> -s workspace-write -C <worktree> --json --output-schema ... -o final.json -` (`skills/delegate/delegate.mjs:164-165`).

### Sandbox (o que muda na divisão de trabalho)
- Rede: "the default `workspace-write` sandbox mode keeps network access turned off unless you enable it in your configuration" (/docs/agent-approvals-security). O cartão já assume isso (`skills/delegate/SKILL.md:38`).
- `.git`: "`<writable_root>/.git` is protected as read-only" e "Protection is recursive" (mesma página). Por isso a ponte faz o commit fora da sandbox (`delegate.mjs:249-250`; `memory/codex-modelos-e-creditos.md:21`).
- Windows: "Codex uses the native Windows sandbox when you run in PowerShell"; no WSL2, ele usa a implementação de Linux (/codex/sandboxing).

### review
- Local: `codex review` aceita `--uncommitted`, `--base <BRANCH>`, `--commit <SHA>` e instruções livres (`codex review --help`). Também há `codex exec review` (`codex exec --help`).
- `/review` "starts a dedicated reviewer that reads the selected diff" sem mexer na árvore de trabalho. A opção `review_model` em `config.toml` troca o modelo da revisão, que por padrão é "the current session model" (/codex/code-review; config-reference).
- No GitHub, a revisão é feita com `@codex` ou com revisão automática pelo conector. Só ela entra na cota de Code Review: "Reviews run locally or outside GitHub count toward your general usage limits" (/codex/pricing).
- Hoje a ponte não usa `codex review`. Ela usa `exec -s read-only` com `review.schema.json` (`delegate.mjs:170-171`), o que dá um veredito estruturado e permite a 2ª rodada incremental.

### Perfis
- Perfil de configuração: "`$CODEX_HOME/profile-name.config.toml`; select one with `--profile profile-name`" (config-reference). A ajuda local diz: "Layer $CODEX_HOME/<name>.config.toml on top of the base user config" (`codex --help`).
- Perfil de permissão: `[permissions.<name>]` com `default_permissions`. Os perfis prontos são `:read-only`, `:workspace` e `:danger-full-access`, e há `extends` e regras de domínio de rede (/codex/permissions).

### Hooks
- São 14 eventos, entre eles `SessionStart`, `PreToolUse`, `PostToolUse`, `SubagentStart`, `SubagentStop` e `Stop`. Ficam em `~/.codex/hooks.json`, `config.toml` ou `<repo>/.codex/hooks.json` (/codex/hooks).
- Limites: "Non-managed hooks must be reviewed and trusted before they run". Um hook alterado é ignorado até receber confiança de novo. "Treat tool hooks as a useful guardrail, not a complete enforcement boundary". `WebSearch` não passa por hooks. Os handlers `prompt` e `agent` "are parsed but skipped" (mesma página).
- Windows: existe o campo `commandWindows` (mesma página). Flag local: `hooks` está stable/true (`codex features list`).
- A flag `--dangerously-bypass-hook-trust` existe para automação (`codex exec --help`).

### Nuvem
- "Each task has its own workspace and can keep working while your computer is asleep". O ambiente é configurável, com repositório, script de instalação e rede com domínios permitidos (/codex/cloud).
- Pela CLI: `codex cloud exec --env <ENV_ID> [--attempts N (best-of-N)] [--branch]`, além de `status`, `list`, `diff` e `apply` (`codex cloud --help`; `codex cloud exec --help`). A CLI marca esse recurso como `[EXPERIMENTAL]`.
- Custo: "Local messages and cloud chats share your plan's usage allowance". Uma tarefa na nuvem pode consumir mais da cota (/codex/pricing). Isso confirma `memory/codex-modelos-e-creditos.md:17`.

### Outros recursos locais relevantes
- `codex mcp` gerencia servidores MCP (STDIO e HTTP) em `[mcp_servers.<nome>]` (/codex/extend/mcp; `codex --help`).
- `codex queue` põe mensagens na fila de uma sessão existente, e `codex agents` lista sessões do daemon local (`codex queue --help`; `codex agents --help`).
- A opção `--search` liga a busca na web nativa (`codex --help`).

### Planos, modelos e créditos (/codex/pricing, lido agora)
| Modelo | Plus: mensagens por 5 h | Créditos por 1 milhão de tokens (entrada / entrada em cache / saída) |
|---|---|---|
| GPT-6 Astra | 5-45 | 250 / 25 / 1.250 |
| GPT-6.1 Sol | 15-160 | 50 / 2,5 / 250 |
| **GPT-6.1 Terra** | 35-285 | 25 / 1,25 / 125 |
| GPT-6 Luna | 350-3.000 | 2,5 / 0,25 / 12,5 |

- Sobre o limite semanal, a página só diz que ele "may apply", sem números. Pro: "currently have no five-hour limit", em planos de US$ 100, 200 e 500 (mesma página).
- **Novidade em relação à memória:** o modelo intermediário GPT-6.1 Terra custa metade do Sol e tem cerca do dobro de mensagens. Ele não está no `roles.json`.

## (b) Como o Alify usa hoje

- **Papéis** (`skills/delegate/roles.json:2-8`, `SKILL.md:10-21`):
  - mockup: Astra high, sem agente, com as skills de design;
  - frontend: Sol medium com `frontend-implementer`;
  - backend: Sol medium com `backend-engineer`;
  - mechanical: Luna low com ponytail;
  - revisão cruzada: Sol low, ou medium com `Risco: alto`;
  - spec e final-review de `agent/*`: Claude Opus;
  - final-review de `feat/*`: Argos com Sol high.
- **Tetos semanais:** mockup 40%, frontend/backend 70%, mechanical 85%. A revisão fica sempre liberada (`roles.json:4-7`; `memory/feedback-reserva-revisao-codex.md:11`).
- **Plano B, nunca em Opus** (`roles.json`; `feedback-reserva-revisao-codex.md:12`):
  - mockup vai para Sol medium e depois para `wait`;
  - frontend/backend vão para Claude Sonnet com o mesmo agente;
  - mechanical vai para Claude Haiku;
  - `rate_limited` vai direto para o plano B.
- **Isolamento atual:** cada cartão ganha `git worktree add -b agent/<id>` em `<pai>/.worktrees/<repo>-<id>` (`delegate.mjs:301-304`). A ponte roda `npm ci` fora da sandbox (`delegate.mjs:312-315`). No fim, faz **um commit por execução** com `git add -A` e o `commit_message` do modelo (`delegate.mjs:249-250`). O `SKILL.md:38` manda juntar "tarefas pequenas da mesma natureza" num cartão só, ou seja, num commit só.
- **Concorrência:** "No máximo dois trabalhos pesados ao mesmo tempo" (`SKILL.md:40`).
- **Números registrados:**
  - 1º E2E (01/10): Luna low, 33 s, cerca de 102 mil tokens de entrada, 79 mil deles em cache (`memory/codex-modelos-e-creditos.md:21`).
  - Linha de base de 08 a 22/10, 14 dias: `main:opus` foi 75% do consumo do Claude, com 2,14 bi de cache lido; subagentes foram 25%, com 0,67 bi; o Codex gastou 41% em revisão (`SKILL.md:70`; `memory/fluxo-de-sessoes.md:17`).
  - A revisão de código do Claude levava em média 3,2 rodadas, com máximo de 20. Das 42 falhas da ponte, 38 eram "usage limit" lidas como `failed`. As 3 contas Pro do Claude duravam de 2,5 a 3,5 dias (`memory/fluxo-de-sessoes.md:8`).
  - O limite semanal do Codex reiniciou em 04/10, e "como a contagem funciona ainda não está claro" (`memory/codex-modelos-e-creditos.md:25`).

## (c) Critérios objetivos: quem implementa cada tarefa

A regra é aplicada em ordem, e a primeira que casar decide. Tudo pode ser medido no despacho.

1. **Precisa de MCP do Claude, conector, internet ou navegador na execução?** Então quem implementa é o **Claude**. A sandbox `workspace-write` da ponte não tem rede (/docs/agent-approvals-security; `SKILL.md:38`), e Higgsfield, Linear, `getdesign` e `web-design-guidelines` rodam só no Claude (CLAUDE.md global, seção Front-end).
2. **Faz parte da decisão (spec, plano, arquitetura, BLOCKED que muda a spec)?** Então fica no **Claude Opus**, na sessão de decisão (`fluxo-de-sessoes.md:10`).
3. **Capacidade restante:** `usage` acima do teto da função manda para o plano B do `roles.json`, e `rate_limited` manda direto para o outro fornecedor (`roles.json`; `SKILL.md:34,47`). **Proposta para a V2:** usar o mesmo critério ao contrário. Se o Claude estiver perto do fim da semana (`usage --claude`) e o Codex abaixo do teto, o trabalho vai para o Codex. Hoje não há teto do lado do Claude. Ver "Não confirmado".
4. **Tipo de tarefa (custo x benefício):**
   - mecânica (renomear, configurar, migrar padrão repetitivo): Luna, ou Haiku no plano B;
   - tarefa bem especificada, com arquivos e verificação offline: Codex Sol;
   - tarefa que depende de muito contexto vivo da sessão, de iteração rápida com o Alify ou de ferramenta local do Claude: Claude Sonnet.
5. **Risco:** `Risco: alto` (dinheiro, segurança, auth, migração) não muda quem implementa, mas eleva a revisão: Sol medium no Codex e `fable` como 2ª revisão final só com o ok do Alify (CLAUDE.md global; `SKILL.md:18`).
6. **Diluição explícita para a V2:** quando duas tarefas independentes do mesmo plano estiverem prontas, uma vai para o Codex e a outra para um subagente Claude. As duas cotas correm ao mesmo tempo, e cada uma é revisada pelo outro fornecedor.
7. **Invariante:** a revisão cruzada é sempre do outro fornecedor, com 2 rodadas no máximo. Código do Codex é revisado pelo `cross-reviewer` Sonnet. Código do Claude é revisado por `delegate.mjs review` (`SKILL.md:51,64`). Merge em `main` só com aprovação (`feedback-reserva-revisao-codex.md:14`).

## (d) Riscos de rodar os dois implementando em paralelo no mesmo repositório

| Risco | Evidência | Como evitar |
|---|---|---|
| Dois agentes editando o mesmo arquivo geram conflito | "agents editing code at once can create conflicts" (/codex/agent-configuration/subagents) | O cartão traz `Arquivos permitidos` disjuntos entre as tarefas da onda; a ponte já marca `outOfScope` (`delegate.mjs:246-248`) |
| Mesma branch em dois lugares | `git worktree add` "will refuse to create the worktree" se a branch já está em uso (git-scm.com/docs/git-worktree); "A branch checked out in one worktree can't be checked out in another" (/codex/environments/git-worktrees) | Uma branch por tarefa: `agent/<id>` para o Codex e `feat/<id>` para o Claude, cada uma na sua worktree |
| Estado compartilhado entre worktrees | "all refs starting with `refs/` are shared" e "the repository `config` file is shared across all worktrees" (git-scm.com/docs/git-worktree) | Nunca rodar `git config` sem `--worktree` dentro de uma tarefa; não apagar nem renomear branches de outra tarefa |
| Commit grande e misturado | A ponte faz um único `git add -A` por execução (`delegate.mjs:249`), e `SKILL.md:38` agrupa tarefas num cartão | V2: um cartão por mudança lógica, ou a ponte faz um commit por item do cartão. Ver a recomendação 3 |
| Arquivos "quentes" (lockfile, migrações numeradas, rotas, barrel files, i18n) | Inferência de engenharia, sem fonte oficial | O plano marca esses arquivos como seriais: só uma tarefa por onda pode tocá-los, e a outra faz rebase depois do merge |
| Custo e tempo de `npm ci` por worktree | `delegate.mjs:312-315` | Aceitar o custo (isolamento vale mais) ou usar `DELEGATE_SKIP_INSTALL=1` quando a tarefa não roda testes |
| Revisor que deveria só ler acaba editando | Os subagentes do Codex herdam a sandbox do pai, e o arquivo do agente "can't replace those settings" (/codex/agent-configuration/subagents) | Manter a revisão em processo próprio com `-s read-only` (`delegate.mjs:171`) |
| Acúmulo de worktrees | `git worktree remove` só remove worktrees limpas (git-scm) | Manter o passo 12 de limpeza (`SKILL.md:61`) e rodar `git worktree prune` semanal |
| Mais de dois trabalhos pesados derrubando a cota | `SKILL.md:40`; subagentes gastam mais tokens (/codex/agent-configuration/subagents) | Teto fixo de 2 implementações Codex e 2 Claude por onda, com o resto em fila |

## Não confirmado

- O valor padrão de `agents.max_concurrent_threads_per_session` e a existência de `agents.max_depth`: não aparecem na referência lida.
- Números do limite semanal do Codex: a página oficial diz só "may apply". Também não está confirmado se o Terra conta no mesmo pote semanal com o mesmo peso por mensagem.
- Se servidores MCP do Codex ficam sujeitos à sandbox ou à rede: a página de MCP não diz.
- Se hooks do Git (`.git/hooks`) disparam na worktree criada pela ponte com o mesmo efeito do checkout principal: não li `githooks`.
- A flag `--worktree` do `codex exec` aparece na ajuda local, mas a página de worktrees documenta só o app desktop. Não está confirmado se ela cria uma branch ou um HEAD destacado na CLI (no app: "Worktrees start in a detached HEAD state").
- Relatos de terceiros de rede desligada no Windows mesmo com a configuração ligada (github.com/openai/codex/issues/56194): é fonte não oficial e não foi testado aqui.
- Qualidade do Terra contra Sol e Luna nas nossas tarefas: não há medição.
- Um teto de consumo semanal do lado do Claude: não existe hoje na memória nem no `roles.json`.

## O que isso implica para a V2

1. **Diluir de verdade.** O `roles.json` ganha uma regra de roteamento por saldo nos dois sentidos. Hoje o Claude só entra como plano B. Na V2, com duas tarefas independentes prontas, uma vai para cada fornecedor (critério c.6), e a revisão cruzada continua sempre pelo outro.
2. **Testar o GPT-6.1 Terra** num papel novo, `light` (frontend ou backend de risco baixo, testes, refatoração guiada), e como candidato à revisão cruzada `low`. Ele custa metade do Sol (/codex/pricing). Decidir depois de medir 1 semana com `usage`, sem trocar às cegas.
3. **Commits atômicos na ponte.** Remover "tarefas pequenas vão num cartão só" (`SKILL.md:38`), ou fazer o schema devolver `commits: [{files, message}]` e a ponte commitar por grupo em vez de um único `git add -A`. Mensagem em conventional commits e uma linha `Refs: <issue>` em cada commit.
4. **Um agente Codex por papel em `~/.codex/agents/*.toml`**, com `model` e `model_reasoning_effort` fixados no próprio arquivo. A documentação garante a precedência. O `sync-codex.mjs` já gera esses arquivos (`sync-codex.mjs:38-43`), então basta incluir o modelo e o esforço do `roles.json` neles.
5. **Perfis do Codex** (`$CODEX_HOME/<nome>.config.toml` com `-p`) para `impl`, `review` e `research`. O perfil `research` é read-only com `--search` e serve à pesquisa de planejamento, sem gastar Opus em buscas simples. Revisão continua num processo separado `-s read-only`, porque o subagente herda a sandbox do pai.
6. **Hooks como guarda-corpo, não como trava**, nos dois lados:
   - Codex: `PreToolUse` bloqueia `git commit` com vários escopos e escrita fora de `Arquivos permitidos`;
   - `Stop` exige a verificação rodada;
   - lembrar que todo hook alterado precisa de nova confiança (/codex/hooks).
7. **Paralelismo seguro:**
   - uma worktree e uma branch por tarefa;
   - `Arquivos permitidos` disjuntos verificados pelo orquestrador antes de despachar a onda;
   - arquivos quentes marcados como seriais no plano;
   - teto de 2 e 2 implementações simultâneas.
8. **Não usar a nuvem do Codex** como padrão: ela divide a cota e consome mais. Ela fica para casos que precisam de rede no ambiente ou de best-of-N (`--attempts`) em uma decisão difícil, com aviso de custo.
9. **Atualizar a memória** `codex-modelos-e-creditos.md`: versão 0.159.3, URL oficial nova (`learn.chatgpt.com`), modelo Terra, `codex mcp`, `codex cloud exec`, `--worktree` e perfis.
