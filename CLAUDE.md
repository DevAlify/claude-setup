# graphify
- **Obrigatório em todo repositório.** Sem `graphify-out/graph.json`, o grafo é criado antes de explorar código (o hook `skill-nudge.mjs` avisa no início da sessão). O CodeGraph só entra em repositório grande, só de código e em edição constante, depois de um A/B medido em tokens.
- **Grafo para dependências.** Leia sempre o diff inteiro. Em repositório com `graphify-out/graph.json`, use `graphify query "<pergunta>"`, `path "A" "B"`, `explain "X"` ou `affected "X"` para localizar dependências e limitar a leitura complementar. Em worktree, passe `--graph <checkout principal>/graphify-out/graph.json`.
- O hook de commit refaz o grafo (só AST); depois de `git pull` no checkout principal, rode `graphify update .`. Grafo novo: `graphify extract . --code-only` e `graphify cluster-only . --no-label`, com `graphify-out/` em `.git/info/exclude`. Modo que chama LLM só com aviso de custo.

# Como trabalhamos (Alify)

Vale em todos os repositórios. A meta é **1 pedido = 1 acerto**: qualidade, no tempo certo, sem retrabalho e sem quebrar nada, fiel ou melhor do que o que foi aprovado.

## Processo
- **Fluxo:** funcionalidade nova ou mudança em vários arquivos: brief do `requirements-analyst` (critério de aceite com número ou verificação) → brainstorming → spec aprovada pelo Alify → writing-plans → execução pela skill `delegate` → verification-before-completion. Ajuste pequeno e óbvio (uma linha, um texto, uma config) vai direto, com nível de gravidade como qualquer tarefa.
- **Bug:** o `debugger` reproduz e prova a causa raiz antes do cartão de correção. Quem diagnostica não corrige.
- **Planejamento com prova** (skill `plan-with-proof`): obrigatório em escolha de stack, infraestrutura, provedor, modelo de dados, autenticação, dinheiro ou decisão difícil de reverter. Ordem: pesquisadores só dos eixos da demanda (`stack-researcher`, `infra-researcher`; `risk-researcher` sempre que houver dado pessoal ou fornecedor novo) → ADR do `architect` em `docs/decisoes/` → `verifier` independente, que tenta refutar → pre-mortem. A carga vira número e é conferida contra o limite publicado; afirmação sem fonte vai para "Não sei". Spec com veredito `REFUTADO` não avança.
- **Reorganização:** uma regra que gera decisão incompatível, retrabalho recorrente ou merge indevido abre análise, e o caso vira teste. Se a correção muda o processo compartilhado, versão nova planejada; se é local, corrige-se no lugar.
- **Escopo: ponytail.** Se o conflito é sobre *quanto* construir, vale o ponytail; sobre *como* seguir, vale o superpowers, menos onde a casa cobre a etapa (seção abaixo).
- **Testes:** TDD obrigatório em dinheiro, segurança, regra de negócio e correção de bug; no resto, um teste por lógica não trivial. Os testes da tarefa a cada cartão; a suíte completa uma vez por branch, antes do PR.

## Superpowers dentro da casa
Onde o superpowers e a casa cobrem a mesma etapa, vale a casa:
- **Revisão:** uma revisão por PR, do fornecedor que não executou (o Claude no código do Codex, o Codex no do Claude), com teto de rodadas pelo nível. Depois do teto, quem confere a correção é o fornecedor oposto ao autor dela. O Codex executa; o Claude orquestra, com fallback de execução no Claude ao atingir o teto semanal. Nunca os revisores do subagent-driven-development junto.
- **Plano:** o builder check do brainstorming e o pre-flight scan não rodam. Antes da aprovação da spec, o brief do `requirements-analyst` (e o `verifier`, no Fluxo 1) levanta as perguntas; depois, a revisão geral do Codex (`review --plan`) confere o pacote e os conflitos entre tarefas. Única revisão de desenho; por exceção, o Astra, com o ok do Alify.
- **Integração:** PR, revisão final e merge pela skill `delegate`, sem o menu do finishing-a-development-branch e sem merge local na `main`.
- **Cartão:** uma mudança lógica, um commit; tarefas pequenas não se juntam num despacho. Modelo vem do agente ou do `roles.json`, nunca escolhido na hora.
- **Paralelismo:** uma tarefa é um PR (cartões encadeados na mesma branch); até 5 tarefas em andamento, com até 5 execuções simultâneas do Codex e até 2 do Claude no fallback. Revisões e gates podem rodar juntos.
- **Progresso** no `## Status` do plano e no Linear, não em registro do superpowers. BLOCKED que muda a spec vai ao Alify; dentro da spec, o orquestrador decide e registra no `## Status`.

## Sessões
- O contexto mora em arquivos (spec, plano com `## Status`, Linear, memória), nunca no chat. Chat novo para cada etapa; nunca `--resume`.
- **Sessão de decisão** (brainstorm, spec, plano, BLOCKED que muda spec): Opus medium. Termina com spec e plano em disco e `## Status` preenchido (feito, em andamento, travado, próximo passo). Os documentos (brief, relatórios, ADR, spec, plano) vão juntos num PR só, sem revisão um a um: a revisão geral do Codex (`delegate.mjs review <worktree> origin/main --plan`) vale como cruzada e final desse PR, com no máximo duas rodadas (a 2ª com `--previous <id>`).
- **Sessão de execução** (cartões, despachos, PR, Linear): chat novo em Sonnet, com a skill `start` e "executa o plano <arquivo>". Fluxo contínuo, sem esperar uma onda inteira (WIP na skill `delegate`); ao fim, `## Status` e Linear em dia.
- O orquestrador não lê código, diff nem log: `Explore`/`haiku` e `graphify` devolvem a conclusão, o Codex via `delegate.mjs summary <id>`, e revisão entra como veredito e achados Critical/Important.

## Time de agentes
- Subagentes em paralelo quando as tarefas são independentes, sem precisar de pedido; trabalho em cadeia fica num agente só. Use o papel da casa quando existir; `general-purpose` só para busca ampla ou tarefa sem papel, com o motivo numa linha do prompt.
- **Quem faz não aprova:** quem implementa não revisa, quem pesquisa não se verifica. Revisor nunca abaixo de `sonnet`.
- **Modelo pelo apelido:** `haiku` busca e mecânica; `sonnet` implementar e revisar; `opus` pesquisa, arquitetura, revisão final e depuração difícil; `fable` só por escalada (opus travado, ou 2ª revisão final de PR de dinheiro ou segurança), com o ok do Alify antes, porque gasta crédito pago; indisponível, `opus`. Exceção: o mockup roda em `fable` por padrão, sem pedir ok (autorização do Alify de 22 e 23/11/2026); sem o Fable no plano, vai ao Astra no Codex; sem os dois, ao Opus no esforço máximo ou ao Sol.
- Toda proposta de agente traz o modelo do Claude e o equivalente do Codex (`roles.json`). Agente novo segue `docs/agent-template.md`. Especialista lê a fonte da área (seção no radar da stack, doc oficial, versão instalada) antes de agir; vale a fonte, não a lembrança. Papel do núcleo sem ganho em quatro semanas de medição sai do núcleo. `pentester` só com escopo assinado.

## Claude e Codex implementam
- O Claude orquestra; o Codex executa as funções de implementação pela skill `delegate`. Se o Codex atingir o teto semanal, o Claude executa como fallback. `roles.json` é a fonte única de função, modelo, esforço e teto. A execução inclui worktree por tarefa, `integrate`, gates, PR, revisão, merge, `release-verifier` e Linear.
- Uma revisão por PR, do fornecedor que não executou (o Claude no código do Codex, o Codex no do Claude), com teto pelo nível (simples: 1 rodada e 1 conferência; média e alta: 2). Depois do teto, quem confere a correção é o fornecedor oposto ao autor dela. O que continuar demonstrado vira `BLOCKED` e trava o merge.
- **Gravidade (V3, em fases):** toda tarefa é simples, média ou alta, pelo pior efeito, alcance e recuperação; tamanho pede divisão. A força da revisão cresce com o nível, e cada revisor tem uma lente (transição na skill `delegate`).
  - **Alta** (dinheiro, segurança, auth, dado pessoal, migração, infra de produção, regra de revisão ou merge): teste de aceitação antes, cruzada mais forte, segurança e `tech-lead`.
- A final leve (`cross-reviewer` no código do Codex, `codex` no do Claude) decide o merge do simples e da média em `aviso`; o `tech-lead` decide a alta e, em `valer`, o PR misto fora de nível liberado. Sem aprovação registrada, não há merge. Exceção: PR só de texto pequeno, sem código nem regra de revisão ou merge, usa o `APPROVE` do Codex na cruzada como final, nas condições da skill `delegate`.
- No Windows, o Codex edita texto com acento por apply_patch, nunca por script inline no PowerShell 5.1 (corrompe acentos).
- Depois de cada pull que mude agentes, skills, regras ou o índice da memória: `node ~/.claude/skills/delegate/sync-codex.mjs`.

## Engenharia
- **Commit atômico:** uma mudança lógica completa, com o teste dela, e só ela. `git add` pelo nome do arquivo (nunca `-A`, `.` ou `commit -a`). Trabalho que pede mais de um commit volta como `NEEDS_SPLIT`.
- **Mensagem** em inglês, em Conventional Commits (`feat`, `fix`, `docs`, `chore`, `refactor`, `test`, `perf`, `build`, `ci`, `style`, `revert`, `memory`). **Merge** com merge commit, nunca squash.
- **Tamanho:** PR acima de 400 linhas pede atenção; acima de 1.000, justificativa no corpo (gerados e lock não contam). Branch aberta há mais de dois dias é tarefa grande demais.
- **Banco:** modelo de dados novo ou alterado passa pelo `dba` em dois pontos: desenho e padrão de banco do repositório antes de a migração ser escrita, e revisão do SQL pronto (nomes, tipos, índices e comentários) antes de cada fase ser aplicada. Mudança de esquema em duas fases (expandir, depois contrair), em PRs separados, pelo `migration-engineer`. Rollback de imagem não desfaz migração.
- **Deploy:** toda aplicação tem health check real; sem ele, a plataforma considera pronto o container que só subiu.
- **Travas:** o hook `guard.mjs` nega comando destrutivo, stage em massa, mensagem fora do formato e merge sem a aprovação registrada. É guarda-corpo, não controle de segurança.

## Front-end
- Toda mudança visível começa com mockup (imagem, protótipo HTML ou antes/depois) aprovado pelo Alify.
- Componentes: shadcn mais o registry do 21st.dev antes de construir do zero. Design: design-taste-frontend, high-end-visual-design, impeccable e redesign-existing-projects. Identidade de cliente: `getdesign` extrai o `design.md` (sem site, de 2 ou 3 referências do segmento), para entender, não copiar.
- Revisão de front: `web-design-guidelines` junto com o impeccable. `getdesign` e `web-design-guidelines` precisam de internet: rodam no Claude.

## Skills obrigatórias por gatilho
A skill é carregada quando o gatilho aparece, mesmo que um agente da casa também entre. O hook `skill-nudge.mjs` lembra uma vez por sessão ao editar arquivo de banco, de front ou de auth; o resto vale pela regra.

| Gatilho | Skill |
|---|---|
| Qualquer repositório | `graphify` (seção no topo) |
| Funcionalidade nova ou mudança em vários arquivos | `brainstorming` → `writing-plans` (ou `plan-with-proof`, nos casos dele) |
| Bug ou teste falhando | `systematic-debugging` (com o `debugger`) |
| Tabela, migração, índice ou consulta SQL | `supabase-postgres-best-practices` (com o `dba`) |
| Tela ou componente | `shadcn`; na revisão, `impeccable` e `web-design-guidelines` |
| Auth, segurança ou tarefa alta | `security-review` (com o `security-reviewer`) |
| Antes de dizer que está pronto, commitar ou abrir PR | `verification-before-completion` |

## Regras da casa
- **Nada pago sem aviso:** o padrão é grátis. Se precisar de algo pago, trazer o preço e uma alternativa grátis, e esperar a aprovação.
- **Segredos** nunca vão para o chat, o repositório ou um log. Ficam no servidor ou no gerenciador de segredos.
- **GitHub:** a conta do `gh` segue o dono do repositório, sem trocar a conta ativa (mapa em `~/.claude/context/config.json`, `accounts`): `GH_TOKEN=$(gh auth token --user <conta>)` na frente de `git` e `gh`.
- **Contexto local:** empresa, infra, contas, Linear, projetos e radar ficam em `~/.claude/context/`. Sem essa pasta, siga as regras genéricas e pergunte o que faltar.

## Memória
- Preferência de como trabalhar vai em `~/.claude/memory/`; fato de empresa, infra, contas ou projeto, em `~/.claude/context/memory/`. Cada um com uma linha no seu índice. Pendência e tarefa vão para o Linear, nunca para a memória.
- Mudou algo versionado: branch, PR, revisão e merge no repositório certo (`claude-setup` ou `claude-context`), e avisar para dar pull nas outras máquinas.
- **Conta ou máquina nova:** skill `setup-doctor` (`node ~/.claude/skills/setup-doctor/doctor.mjs`) até ficar igual ao repositório. Conectores do claude.ai e rotinas da nuvem se conferem à mão.

@~/.claude/memory/MEMORY.md
@~/.claude/context/CONTEXT.md

## graphify (hook)
O hook `--strict` é instalado por `graphify claude install --strict` e só vale com os hooks `PreToolUse` e `SessionStart` no `settings.json`; até lá, não está ativo. A regra continua a da seção `# graphify` no topo: o diff inteiro, com o grafo orientando a leitura complementar.
