# graphify
- **graphify** (`~/.claude/skills/graphify/SKILL.md`): grafo de conhecimento do código. Trigger: `/graphify`.
- **Grafo primeiro.** Repositório com `graphify-out/graph.json` (backoffice, hyperion, monitor, sites-preview, sypherway-web): para entender código, achar quem chama o quê ou o impacto de uma mudança, rode antes `graphify query "<pergunta>"`, `graphify path "A" "B"`, `graphify explain "X"` ou `graphify affected "X"`, e só depois abra os arquivos que o grafo apontou.
- **Em worktree** (`.worktrees/...`), o grafo não existe na pasta: passe `--graph <checkout principal>/graphify-out/graph.json`.
- **Atualização:** o hook de commit do checkout principal refaz o grafo sozinho (só AST, sem LLM, em segundo plano), mas não roda no `git pull`: depois de um pull no checkout principal, rode `graphify update .`. Grafo novo num repositório: `graphify extract . --code-only` e depois `graphify cluster-only . --no-label`, com `graphify-out/` em `.git/info/exclude`. Nunca rodar modos que chamam LLM sem aviso de custo.

# Como trabalhamos (Alify, Umbra e SypherWay)

Vale em todos os repositórios. A meta é **1 pedido = 1 acerto**: qualidade, no tempo certo, sem retrabalho e sem quebrar nada, fiel ou melhor do que o que foi aprovado.

## Processo e escopo
- **Processo: superpowers.** Funcionalidade nova ou mudança em vários arquivos segue brainstorming → spec aprovada → writing-plans → subagent-driven-development → verification-before-completion. Bug passa pelo `debugger` (método systematic-debugging) antes de qualquer mudança: quem diagnostica não é quem corrige. Ajuste pequeno e óbvio (uma linha, um texto, uma config) vai direto.
- **Planejamento com prova (skill `plan-with-proof`).** Obrigatório quando a demanda envolve escolha de stack, infraestrutura, provedor, modelo de dados, autenticação ou dinheiro, ou qualquer decisão difícil de reverter. Três pesquisadores em paralelo (`stack-researcher`, `infra-researcher`, `risk-researcher`), decisão do `architect` em ADR, verificação independente do `verifier` e pre-mortem. A carga vira número e é conferida contra o limite publicado do provedor. Afirmação sem fonte lida na hora sai do texto ou vai para a seção "Não sei". A spec não avança com veredito `REFUTADO`.
- **Escopo: ponytail.** Plano e código do tamanho mínimo que resolve. Se o conflito é sobre *quanto* construir, vale o ponytail; se é sobre *como* seguir, vale o superpowers.
- **Testes:** TDD obrigatório em dinheiro, segurança, regra de negócio e correção de bug. No resto, um teste só por lógica não trivial.

## Sessões (decisão do Alify, 21/10/2026)
- O contexto mora em arquivos (spec, plano com `## Status`, Linear, memória), nunca no chat. Chat novo para cada etapa; nunca `--resume`.
- **Sessão de decisão** (brainstorm, spec, plano, BLOCKED que muda spec): **Opus medium**. Termina com spec e plano em disco e `## Status` preenchido.
- **Sessão de execução** (cartões, despachos, PR, Linear): **Sonnet**, aberta com a skill `start` e "executa o plano <arquivo>". Uma onda por sessão; ao fim, atualizar `## Status` e o Linear.
- Todo plano termina com a seção `## Status` (feito, em andamento, travado, próximo passo).
- O orquestrador não lê código, diff nem log: `Explore`/`haiku` e `graphify` devolvem a conclusão; resultado do Codex vem de `delegate.mjs summary <id>`; parecer de revisão entra como veredito, resumo e achados Critical/Important.
- `fable` só por escalada (ver "Time de agentes"), com o ok do Alify antes, porque gasta crédito pago. Se o `fable` estiver indisponível, o papel roda em `opus`.
- Medição: `delegate.mjs usage --claude` no início de cada onda e um resumo semanal no Linear com quatro números: tokens por fornecedor, rodadas de revisão por tarefa, tempo da issue aberta até o merge e fração de merges que precisaram de correção depois.

## Time de agentes (V2, 12/11/2026)
- Desenvolver como um time: subagentes em paralelo sempre que as tarefas forem independentes (subagent-driven-development, dispatching-parallel-agents). Nesse fluxo, abrir subagentes não precisa de pedido. Trabalho em cadeia dependente fica num agente só.
- **Time completo nos dois fornecedores.** O `~/.claude/skills/delegate/roles.json` lista os 32 papéis com o modelo do Claude e o equivalente do Codex (Opus corresponde ao Sol em esforço alto, Sonnet ao Sol, Haiku ao Luna; Astra, como o Fable, só por escalada e no mockup). Papel que precisa de internet, navegador, banco, ssh ou Linear roda só no Claude. Toda proposta de agente traz os dois modelos.
- **Especialista atualizado.** Antes de agir, o agente lê as fontes de verdade da área dele: a seção dele em `~/.claude/docs/stack-radar.md`, a documentação oficial ou a documentação local do projeto, e a versão instalada no repositório. Quando a fonte e o que o modelo lembra divergirem, vale a fonte. O `stack-curator` atualiza o radar toda semana, numa rotina da nuvem do Claude Code, e abre PR com o que mudou. Agente que já escreve guarda as lições da área na memória própria; revisor não tem memória própria, para continuar só leitura.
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
- Revisão cruzada sempre do outro fornecedor: o que o Codex fez é revisado por um subagente Claude (`cross-reviewer`, `sonnet` ou acima); o que um subagente Claude fez é revisado por `delegate.mjs review`. O parecer confere também: o teste falha quando o código quebra, cada commit é atômico e nada fora do escopo foi tocado. **Duas rodadas no máximo:** a 1ª completa, a 2ª incremental (`--previous <id>`: só os achados anteriores e o diff da correção); não há 3ª, a revisão final decide. No Codex, `Risco: alto` no cartão (dinheiro, segurança, auth, migração) revisa com Sol medium; o resto, Sol low.
- Revisão final pelo fornecedor que não implementou: PR `feat/*` (código do Claude) é revisado e mergeado pelo **Argos** (`syphraax/ops/pr-reviewer`, com as travas dele); PR `agent/*` (código do Codex) passa pelo `tech-lead` (Opus, uma chamada, com os achados do Argos e da cruzada) e o Claude faz o merge. Repositório fora da org `syphraax` (ex.: `claude-setup`): `tech-lead` e merge pelo Claude. Sem revisão aprovada, não sai merge. PR que depende de outro mira a `main` antes do merge.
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
- **Banco:** toda mudança de esquema vai em duas fases (expandir, depois contrair), em PRs separados, pelo `migration-engineer`. O rollback do Coolify não desfaz migração.
- **Deploy:** toda aplicação tem health check real. Sem ele, o Coolify considera pronto o container que só subiu.
- **Decisão registrada:** toda decisão de planejamento com prova gera um ADR em `docs/decisoes/` do repositório.
- **Travas automáticas:** o hook `~/.claude/hooks/guard.mjs` nega ou pede confirmação em comando destrutivo, nega stage em massa e mensagem fora do formato nos repositórios da casa, e nega `gh pr merge` sem a aprovação registrada. É guarda-corpo contra erro e pressa, não controle de segurança.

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
- **GitHub:** há duas contas logadas no `gh`. A conta é escolhida pelo dono do repositório, sem trocar a conta ativa: repositórios de `DevAlify`, `syphraax` e `umbraas` usam a conta `DevAlify`. Para `git` e `gh`, rode o comando com o token dela: `GH_TOKEN=$(gh auth token --user DevAlify) git push` (o mesmo prefixo vale para `gh pr create`, `gh pr merge` e afins).
- **Linear:** workspace da empresa `syphrax` (antigo `umbraa`), times Umbraa e Sypher. O `Umbra` (linear.app/umbrasi) é o workspace pessoal do Alify (Solvos e Syndra), acessado pela conexão MCP `linear-umbra`. O `hyperionint` é o errado.
- **Landing pages captam leads:** texto jurídico (privacidade, termos) fica só na página dedicada, nunca espalhado pelas páginas de venda.
- **Empresa:** Sypher Way & Umbra Ltda., CNPJ 69.341.042/0001-92 (atividades desde 25/09/2026). Desde 07/10/2026 opera com uma marca só, **syphrax** (sempre minúsculo): software, IA, segurança, sites e sistemas. Não vende serviços de marketing. Umbra e SypherWay são marcas históricas; domínios e nomes técnicos ainda em uso (`umbraa.dev`, `sypherway.com.br`) ficam até uma migração planejada.

## Memória
- Fato ou regra que vale para a empresa toda (pessoas, infra, contas, decisões, feedback de como trabalhar) vai em `~/.claude/memory/`, com uma linha no índice abaixo. Só o que é exclusivo de um projeto fica na memória daquele projeto.
- Pendência e tarefa vão para o Linear, nunca para a memória.
- Mudou algo versionado no `~/.claude`: branch, PR, revisão cruzada e merge no `claude-setup`. Depois, avisar para dar pull nas outras máquinas.
- **Conta ou máquina nova:** rode `node ~/.claude/skills/setup-doctor/doctor.mjs` (skill `setup-doctor`) e instale o que faltar até o setup ficar igual ao repositório. Conectores do claude.ai e rotinas da nuvem são por conta e precisam ser conferidos à mão.

@~/.claude/memory/MEMORY.md
