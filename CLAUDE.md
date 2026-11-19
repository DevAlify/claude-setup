# graphify
- **graphify** (`~/.claude/skills/graphify/SKILL.md`): grafo de conhecimento do código. Trigger: `/graphify`.
- **Grafo primeiro.** Repositório com `graphify-out/graph.json` (a lista fica no contexto local): para entender código, achar quem chama o quê ou o impacto de uma mudança, rode antes `graphify query "<pergunta>"`, `graphify path "A" "B"`, `graphify explain "X"` ou `graphify affected "X"`, e só depois abra os arquivos que o grafo apontou.
- **Em worktree** (`.worktrees/...`), o grafo não existe na pasta: passe `--graph <checkout principal>/graphify-out/graph.json`.
- **Atualização:** o hook de commit do checkout principal refaz o grafo sozinho (só AST, sem LLM, em segundo plano), mas não roda no `git pull`: depois de um pull no checkout principal, rode `graphify update .`. Grafo novo num repositório: `graphify extract . --code-only` e depois `graphify cluster-only . --no-label`, com `graphify-out/` em `.git/info/exclude`. Nunca rodar modos que chamam LLM sem aviso de custo.

# Como trabalhamos (Alify)

Vale em todos os repositórios. A meta é **1 pedido = 1 acerto**: qualidade, no tempo certo, sem retrabalho e sem quebrar nada, fiel ou melhor do que o que foi aprovado.

## Processo e escopo
- **Processo: superpowers.** Funcionalidade nova ou mudança em vários arquivos segue brainstorming → spec aprovada → writing-plans → subagent-driven-development → verification-before-completion. Bug passa pelo `debugger` (método systematic-debugging) antes de qualquer mudança: quem diagnostica não é quem corrige. Ajuste pequeno e óbvio (uma linha, um texto, uma config) vai direto, sem brainstorming.
- **Planejamento com prova (skill `plan-with-proof`).** Obrigatório quando a demanda envolve escolha de stack, infraestrutura, provedor, modelo de dados, autenticação ou dinheiro, ou qualquer decisão difícil de reverter. Pesquisadores em paralelo só nos eixos que a demanda tem (`stack-researcher`, `infra-researcher`; `risk-researcher` sempre que houver dado pessoal ou fornecedor novo), decisão do `architect` em ADR, verificação independente do `verifier` e pre-mortem. A carga vira número e é conferida contra o limite publicado do provedor. Afirmação sem fonte lida na hora sai do texto ou vai para a seção "Não sei". A spec não avança com veredito `REFUTADO`.
- **Escopo: ponytail.** Plano e código do tamanho mínimo que resolve. Se o conflito é sobre *quanto* construir, vale o ponytail; se é sobre *como* seguir, vale o superpowers, menos nas etapas da seção "Superpowers dentro da casa", onde vale a casa.
- **Testes:** TDD obrigatório em dinheiro, segurança, regra de negócio e correção de bug. No resto, um teste só por lógica não trivial.

## Superpowers dentro da casa
O superpowers dá o método: brainstorming, writing-plans, TDD, systematic-debugging, verification-before-completion e a execução por subagentes. Onde ele e a casa cobrem a mesma etapa, vale a casa:
- **Revisão:** por tarefa, a revisão cruzada do outro fornecedor substitui o revisor de tarefa do subagent-driven-development; no fim, a revisão final da casa substitui o revisor final dele. Nunca os dois.
- **Rodadas:** duas, não cinco. O que ficar aberto vai para a revisão final, menos achado bloqueante demonstrado, que trava o merge (ver "Achado bloqueante depois da 2ª rodada").
- **Integração:** PR, revisão final e merge pelos passos da skill `delegate`, sem o menu do finishing-a-development-branch e sem merge local na `main`.
- **Cartão:** uma mudança lógica, um commit. Tarefas pequenas não se juntam num despacho.
- **Modelo:** vem do agente ou do `roles.json`. Não escolher na hora nem subir de modelo sozinho; o `fable` segue só por escalada, com o ok do Alify.
- **Paralelismo:** até duas implementações simultâneas de cada lado, cada uma na sua worktree. Revisões e gates podem rodar juntos.
- **Progresso:** no `## Status` do plano e no Linear, não num registro próprio do superpowers.
- **Bloqueio:** BLOCKED que muda a spec vai ao Alify; dentro da spec, o orquestrador decide e registra no `## Status`.
- **Testes:** os da tarefa a cada cartão; a suíte completa uma vez por branch, antes do PR.
- **Brief:** o brainstorming parte do brief do `requirements-analyst` e não refaz as perguntas já respondidas.
- **Revisão do plano (superpowers 7):** o builder check do brainstorming e o pre-flight scan do subagent-driven-development não rodam. A revisão geral do Codex (`review --plan`) já confere o pacote e os conflitos entre tarefas. Plano que muda de forma relevante depois do `APPROVE` passa por uma nova revisão `--plan` completa.
- **Sessão:** depois do plano aprovado, a execução abre em chat novo, em Sonnet, com a skill `start`; não continua na sessão de decisão.

## Sessões (decisão do Alify, 21/10/2026)
- O contexto mora em arquivos (spec, plano com `## Status`, Linear, memória), nunca no chat. Chat novo para cada etapa; nunca `--resume`.
- **Sessão de decisão** (brainstorm, spec, plano, BLOCKED que muda spec): **Opus medium**. Termina com spec e plano em disco e `## Status` preenchido.
- **Sessão de execução** (cartões, despachos, PR, Linear): **Sonnet**, aberta com a skill `start` e "executa o plano <arquivo>". Uma onda por sessão; ao fim, atualizar `## Status` e o Linear.
- Todo plano termina com a seção `## Status` (feito, em andamento, travado, próximo passo).
- O orquestrador não lê código, diff nem log: `Explore`/`haiku` e `graphify` devolvem a conclusão; resultado do Codex vem de `delegate.mjs summary <id>`; parecer de revisão entra como veredito, resumo e achados Critical/Important.
- `fable` só por escalada (ver "Time de agentes"), com o ok do Alify antes, porque gasta crédito pago. Se o `fable` estiver indisponível, o papel roda em `opus`.
- Medição: `delegate.mjs usage --claude` no início de cada onda e um resumo semanal no Linear com quatro números: tempo da issue aberta até o merge (com a espera por revisão separada); consumo por entrega (tokens da semana, por fornecedor, divididos pelos PRs mergeados); fração de deploys que pediram hotfix ou rollback; e achados que só a revisão final pegou (os que a cruzada não tinha apontado). Por enquanto é só medição: dispensar a revisão final em algum caso pede limiar e decisão própria.

## Time de agentes (V2, 12/11/2026)
- Desenvolver como um time: subagentes em paralelo sempre que as tarefas forem independentes (subagent-driven-development, dispatching-parallel-agents). Nesse fluxo, abrir subagentes não precisa de pedido. Trabalho em cadeia dependente fica num agente só.
- **Papel da casa primeiro.** Ao abrir subagente, use o agente da casa quando existir um para a tarefa (implementar, revisar, depurar, pesquisar, verificar). O `general-purpose` fica para busca ampla ou tarefa sem papel, e o prompt diz em uma linha por que nenhum papel serve. O `byAgent` do `usage --claude` mede: na semana até 17/11, o `general-purpose` ficou com 79% do cache lido pelos subagentes.
- **Time completo nos dois fornecedores.** O `~/.claude/skills/delegate/roles.json` lista os 32 papéis com o modelo do Claude e o equivalente do Codex (Opus corresponde ao Sol em esforço alto, Sonnet ao Sol, Haiku ao Luna; Astra, como o Fable, só por escalada e no mockup). Papel que precisa de internet, navegador, banco, ssh ou Linear roda só no Claude. Toda proposta de agente traz os dois modelos.
- **Especialista atualizado.** Antes de agir, o agente lê as fontes de verdade da área dele: a seção dele no radar da stack (`~/.claude/context/stack-radar.md`, quando existir), a documentação oficial ou a documentação local do projeto, e a versão instalada no repositório. Quando a fonte e o que o modelo lembra divergirem, vale a fonte. O `stack-curator` atualiza o radar toda semana, numa rotina da nuvem do Claude Code, e abre PR com o que mudou. Agente que já escreve guarda as lições da área na memória própria; revisor não tem memória própria, para continuar só leitura.
- **Papel determinístico.** Todo agente segue o molde de `docs/agent-template.md`: entrada fixa, processo numerado, barra de qualidade verificável, saída com formato fixo, ferramentas mínimas, e modelo, esforço e `maxTurns` no frontmatter. Ele entra sempre no mesmo ponto do fluxo.
- **Núcleo (24 papéis, em `~/.claude/agents/`):**
  - Produto e planejamento: `requirements-analyst`, `stack-researcher`, `infra-researcher`, `risk-researcher`, `architect`, `verifier`, `planner`.
  - Execução: `mockup-designer`, `backend-engineer`, `frontend-implementer`, `migration-engineer`, `test-engineer`, `devops-engineer`, `debugger`, `mechanical`.
  - Revisão e entrega: `cross-reviewer`, `acceptance-tester`, `ux-reviewer`, `security-reviewer`, `dependency-auditor`, `tech-lead`, `release-verifier`, `docs-writer`.
  - Conhecimento: `stack-curator`.
- **Sob demanda (em `~/.claude/agents/on-demand/`):** `pentester` (só com escopo assinado), `incident-responder`, `ai-engineer`, `integration-engineer`, `mobile-engineer`, `performance-engineer`, `data-analyst`, `seo-i18n-reviewer`. Entram só quando a demanda pede. Especialista de um único projeto fica em `<repositório>/.claude/agents/`.
- O modelo segue o nível da tarefa, sempre pelo apelido, que acompanha a versão mais nova sozinho:
  - `haiku`: busca e tarefa mecânica;
  - `sonnet`: implementar tarefa bem especificada e revisar;
  - `opus`: pesquisa, arquitetura, revisão final e depuração difícil;
  - `fable`, o modelo mais forte: só por escalada, quando o `opus` travar numa depuração ou num desenho difícil, ou como segunda revisão final de um PR de dinheiro ou segurança. Não é o padrão de nenhuma função; a escalada pede o ok do Alify antes (crédito pago). Indisponível, cai em `opus`.
- `security-reviewer` (Sonnet, só leitura): uma vez por leva grande (épico ou fim de plano), em toda tarefa com `Risco: alto` e sob demanda em aplicação existente. `BLOCK` segura o último PR da leva (o resto já foi integrado); Critical em código já integrado vira hotfix prioritário, e os achados viram issues no Linear.
- Revisor nunca abaixo de `sonnet`: um revisor barato já inventou número de linha.
- Quem faz não aprova: quem pesquisa não se verifica, e quem implementa não revisa.
- Papel do núcleo que não mostrar ganho na medição de quatro semanas sai do núcleo.

## Claude e Codex implementam (automático, sem pedido)
- A implementação de spec ou plano aprovado é dividida entre os dois fornecedores pela skill `delegate`. O `~/.claude/skills/delegate/roles.json` é a fonte única de função, modelo, esforço, agente, teto e proporção. Proporção inicial: 40% Claude e 60% Codex, revista pela medição.
- **Quem pega cada tarefa**, nesta ordem: (1) tarefa que precisa de MCP, internet ou navegador (campo `Requer:` do cartão) vai para o Claude, nas funções que têm o Claude como plano B (`frontend`, `backend` e `mechanical`; o `mockup` fica sempre no Codex); (2) fornecedor acima do teto semanal cede para o outro; (3) as demais seguem a proporção, contada por tarefas despachadas nos últimos sete dias; (4) tarefas que disputam o mesmo arquivo vão em série, para o mesmo fornecedor.
- No Codex, a função fixa modelo e esforço: `mockup` = Astra, `frontend` e `backend` = Sol, `mechanical` = Luna. No Claude, o agente fixa: implementação em `sonnet`, mecânica em `haiku`. Quando a ponte devolve `reserved`, o orquestrador abre o subagente Claude com o mesmo agente.
- Uma worktree e uma branch por tarefa, para os dois fornecedores. No máximo duas implementações simultâneas de cada lado.
- No Windows, o Codex roda comandos pelo Windows PowerShell 5.1, que corrompe acentos em scripts passados inline. Texto com acento se edita com apply_patch (edição direta de arquivo), nunca por script via PowerShell.
- A sessão principal continua com brainstorming, spec, plano, decisões e Linear.
- Revisão cruzada sempre do outro fornecedor: o que o Codex fez é revisado por um subagente Claude (`cross-reviewer`, `sonnet` ou acima); o que um subagente Claude fez é revisado por `delegate.mjs review`. O parecer confere também: o teste falha quando o código quebra, cada commit é atômico e nada fora do escopo foi tocado. **Duas rodadas no máximo:** a 1ª completa, a 2ª incremental (`--previous <id>`: só os achados anteriores e o diff da correção); não há 3ª, a revisão final decide, menos achado bloqueante demonstrado. No Codex, `Risco: alto` no cartão (dinheiro, segurança, auth, migração) revisa com Sol medium; o resto, Sol low.
- **Achado bloqueante depois da 2ª rodada (19/11/2026, decisão do Alify):** Critical ou Important que continua demonstrado (teste que falha ou passos exatos) depois da 2ª rodada vira `BLOCKED`, com o teste e um responsável. O PR não abre (a cruzada roda antes dele); se já estiver aberto, recebe a label `no-automerge` antes de qualquer comentário com os achados, e o `tech-lead` não aprova. O cartão de correção parte da branch do próprio PR, entra como commit novo no mesmo PR e reabre o ciclo: cruzada nova (1ª rodada), `integrate` e revisão final sobre o SHA novo; com a aprovação nova registrada, a label sai. Achado sem demonstração segue para a revisão final decidir.
- **Revisão do planejamento: uma vez, no pacote.** Os documentos do planejamento (brief, relatórios, ADR, spec, plano) não vão um a um para revisão. No fim da sessão de decisão, vão num PR só, e o Codex faz a revisão geral (`node ~/.claude/skills/delegate/delegate.mjs review <worktree> origin/main --plan`), uma rodada, que vale como revisão final desse PR (`final-review: APPROVE codex <sha>`). Nos repositórios do revisor automático do contexto local, a revisão dele é essa. Essa revisão é a revisão cruzada e a final do PR de planejamento. `CHANGES_REQUIRED`: corrija e rode `--previous <id>` (2ª e última rodada, incremental). Plano que muda de forma relevante depois do `APPROVE`: nova revisão `--plan` completa, sem `--previous`. Continuam: o `verifier` do Fluxo 1, a autorrevisão de quem escreve e o ok do Alify na spec. Se a 2ª rodada terminar com pendência, o `tech-lead` decide numa chamada.
- Revisão final de código: o `tech-lead` (Opus, uma chamada, com os achados da cruzada) revisa com foco na integração (como os commits funcionam juntos, a evidência de integração e os riscos em aberto, sem reler cartão por cartão) e o Claude faz o merge. Vale também para código do Claude: o outro fornecedor já revisou na cruzada, e o `tech-lead` é outro modelo, diferente do implementador. Se o contexto local descrever um revisor automático (ex.: um bot que revisa e mergeia PR `feat/*` numa org), ele faz a revisão final dos PRs que cobre, no lugar do `tech-lead`. Sem revisão aprovada, não sai merge. PR que depende de outro mira a `main` antes do merge.
- **Aprovação registrada.** Quando a revisão final aprova, a aprovação vai para o PR como comentário de formato fixo, `final-review: APPROVE <revisor> <sha>`, com o SHA do último commit. O gate de merge confere esse comentário.
- **Reserva de revisão (05/10/2026, A + C):** antes de cada onda, `delegate.mjs usage`. Teto semanal por função no Codex: mockup 40%, frontend/backend 70%, mechanical 85%. Ao atingir o teto, segue o plano B ordenado do `roles.json`, que **nunca cai em Opus**: mockup vai para Sol medium e depois `wait` (fila até o reinício semanal); `rate_limited` vai direto para o plano B, sem redespacho. Revisão sempre liberada. Se o limite zerar, a revisão fica pendente no Linear. Merge em `main` só com a revisão cruzada aprovada. O teto do Claude é em tokens e fica desligado até a medição de linha de base definir o número.
- Depois do merge, o `release-verifier` confere o health check e roda o smoke de um fluxo crítico, e registra o resultado na issue do Linear.
- **Gates com gatilho** (cada um só roda quando a condição existe): `requirements-analyst` antes da spec, em toda demanda que não seja ajuste pequeno (critério de aceite sem número ou verificação não passa); `debugger` em todo bug, antes do cartão de correção (sem causa raiz reproduzida não há correção); `acceptance-tester` depois da revisão cruzada, em tarefa com tela ou fluxo de usuário (cada critério conferido na aplicação rodando); `ux-reviewer` em todo PR com mudança visível; `dependency-auditor` quando o PR altera `package.json` ou o lockfile.
- Se `~/.claude/skills/delegate/SKILL.md` não existir, rodar `git -C ~/.claude pull` antes. Cada máquina roda `node ~/.claude/skills/delegate/sync-codex.mjs` depois de cada pull que mude agentes, skills, regras ou o índice da memória.

## Engenharia
- **Commit atômico.** Um commit contém uma mudança lógica completa, com o teste dela, e só ela. Um cartão descreve uma mudança lógica e gera um commit; tarefas pequenas viram vários cartões no mesmo PR. `git add` é feito pelo nome do arquivo: `git add -A`, `git add .` e `git commit -a` não são usados. Trabalho que pede mais de um commit volta como `NEEDS_SPLIT`.
- **Mensagem de commit:** em inglês, no formato Conventional Commits (`feat`, `fix`, `docs`, `chore`, `refactor`, `test`, `perf`, `build`, `ci`, `style`, `revert`, `memory`, com escopo quando ajuda).
- **Merge:** com merge commit, nunca squash, para preservar os commits atômicos e ainda poder reverter o PR inteiro.
- **Tamanho:** PR acima de 400 linhas alteradas pede atenção; acima de 1.000, justificativa no corpo do PR. Arquivos gerados e de lock não contam. Branch aberta há mais de dois dias é sinal de tarefa grande demais.
- **Banco:** toda mudança de esquema vai em duas fases (expandir, depois contrair), em PRs separados, pelo `migration-engineer`. Rollback de imagem não desfaz migração.
- **Deploy:** toda aplicação tem health check real. Sem ele, a plataforma de deploy considera pronto o container que só subiu.
- **Decisão registrada:** toda decisão de planejamento com prova gera um ADR em `docs/decisoes/` do repositório.
- **Travas automáticas:** o hook `~/.claude/hooks/guard.mjs` nega ou pede confirmação em comando destrutivo, nega stage em massa e mensagem fora do formato nos repositórios dos donos listados em `owners` (`~/.claude/context/config.json`), e nega `gh pr merge` sem a aprovação registrada. É guarda-corpo contra erro e pressa, não controle de segurança. O hook `~/.claude/hooks/agent-return.mjs` registra início e fim de cada subagente (só metadados, em `agent-returns`) e segura uma vez o agente da casa que parar sem o bloco Retorno; falha aberto, nunca prende um agente.

## Front-end
- Toda mudança visível começa com um mockup (imagem, protótipo HTML ou antes/depois) aprovado pelo Alify. Só depois se constrói.
- Usar as skills de design instaladas: design-taste-frontend, high-end-visual-design, impeccable e redesign-existing-projects.
- Componentes: shadcn (skill `shadcn`) mais o registry do 21st.dev antes de construir do zero.
- Referência ou site atual de cliente: `getdesign` extrai o `design.md` (cores, tipografia, componentes) antes do mockup. Serve para entender a identidade, não para copiar site de terceiros. Sem site do cliente, extrair de 2 ou 3 grandes referências de design do segmento.
- Revisão de front: `web-design-guidelines` (checklist da Vercel: acessibilidade, foco, formulários, estados) junto com o impeccable.
- `getdesign` e `web-design-guidelines` precisam de internet: rodam no Claude, não no Codex.

## Regras da casa
- **Nada pago sem aviso:** o padrão é grátis. Se precisar de algo pago, trazer o preço e uma alternativa grátis, e esperar a aprovação.
- **Segredos** nunca vão para o chat, o repositório ou um log. Ficam no servidor ou no gerenciador de segredos.
- **GitHub:** a conta do `gh` segue o dono do repositório, sem trocar a conta ativa. O mapa dono → conta fica em `~/.claude/context/config.json` (`accounts`): rode `git` e `gh` com `GH_TOKEN=$(gh auth token --user <conta>)` na frente.
- **Contexto local:** empresa, infra, contas, Linear, projetos e radar ficam em `~/.claude/context/` (fora do git do setup). Sem essa pasta, siga as regras genéricas e pergunte o que faltar.

## Memória
- Preferência de como trabalhar (vale em qualquer empresa ou projeto) vai em `~/.claude/memory/`, no setup. Fato de empresa, infra, contas ou projeto vai em `~/.claude/context/memory/`, no contexto local. Cada um com uma linha no seu índice.
- Pendência e tarefa vão para o Linear, nunca para a memória.
- Mudou algo versionado: branch, PR, revisão e merge no repositório certo (`claude-setup` para o setup, `claude-context` para o contexto). Depois, avisar para dar pull nas outras máquinas.
- **Conta ou máquina nova:** rode `node ~/.claude/skills/setup-doctor/doctor.mjs` (skill `setup-doctor`) e instale o que faltar até o setup ficar igual ao repositório. Conectores do claude.ai e rotinas da nuvem são por conta e precisam ser conferidos à mão.

@~/.claude/memory/MEMORY.md
@~/.claude/context/CONTEXT.md
