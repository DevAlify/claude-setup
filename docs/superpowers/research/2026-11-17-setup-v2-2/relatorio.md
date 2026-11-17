# Setup V2.2: relatório de decisões

**Data:** 17/11/2026. **Issue:** UMB-230. **Pedido:** enriquecer o setup, avaliar skills do skills.sh (como o RTK) e explicar por que cada melhoria ajuda, com nota de força e estimativa de antes e depois. As decisões são do Claude, por pedido do Alify.

**Como ler a nota de força:** de 0 a 10, é o impacto esperado vezes a confiança na evidência. 8 ou mais: adotar já. 5 a 7: adotar, medir e rever em quatro semanas. Abaixo de 5: não adotar agora.

## 1. O que a medição mostrou (antes)

Fonte: transcripts locais dos últimos 7 dias (10 a 17/11), `delegate.mjs usage --claude` e `rtk discover`, lidos em 17/11/2026.

| Medida | Valor |
|---|---|
| Chamadas ao modelo no Claude | 523 na sessão principal (470 em Fable, 53 em Opus) e 1.513 em subagentes (964 Sonnet, 537 Opus, 12 Haiku) |
| Cache lido | cerca de 475 milhões de tokens; saída, cerca de 2,9 milhões |
| Subagentes abertos | 61. Destes, 29 eram `general-purpose` (48%); dos 32 papéis, só 6 apareceram |
| Gasto dos subagentes por papel (medido com o `byAgent` novo) | `general-purpose`: 924 chamadas e 207,5 milhões de tokens de cache lido, cerca de 79% de tudo o que os subagentes leram. Depois vêm `workflow-subagent` (24,2 milhões), `security-reviewer` (11,6), `backend-engineer` (5,7), `tech-lead` (5,1) e `release-verifier` (3,1). O `cross-reviewer` usou só 0,3 |
| Saída de terminal | Bash: cerca de 1,7 milhão de tokens em 3.343 chamadas. PowerShell: 146 mil em 377 |
| Origem dessa saída | `cat` (cerca de 538 mil tokens), `grep` (530 mil), `ls` (108 mil), `git log`, `git diff` e `gh api` |
| `rtk discover` (estimativa do próprio RTK) | 6.796 comandos Bash, cerca de 1,2 milhão de tokens economizáveis por semana |
| Contexto fixo por chamada | cerca de 200 skills listadas (cerca de 140 de 11 plugins sincronizados de vendas, jurídico, RH, marketing etc.), 54 servidores de plugin sem login e cerca de 900 nomes de ferramentas de conectores |
| Incidentes da semana | UMB-225 (hotfix Urgente de segurança) ficou 5 dias parado sem ninguém ser avisado. No piloto do hotfix, a revisão do Codex falhou nos 4 repositórios com `model_not_found`, e a ponte tratou como falha comum, sem dizer a causa |

## 2. Por que os quatro itens propostos são bons

1. **Medição por papel.** A regra da casa diz que um papel do núcleo sem ganho em quatro semanas sai, mas nada media o uso por papel. A primeira leitura já mostra o problema: o `general-purpose` ficou com 79% do gasto dos subagentes, e quase todo o trabalho delegado não passa pelos papéis especializados, que têm contrato, ferramentas mínimas e modelo escolhido por custo. Sem a medida, a poda dos 32 papéis é palpite. Com ela, fica visível qual papel nunca é chamado, qual gasta mais e onde o orquestrador cai no genérico.
2. **Regras em código.** Princípio da própria V2: regra sem exceção vira código, porque texto no `CLAUDE.md` o modelo pode esquecer sob pressão, e um hook não esquece. Os três buracos desta semana eram de regra só em texto: commit e push na `main` (o README listava isso como limite do guard), a causa escondida do `model_not_found` e o Urgente parado sem aviso.
3. **Avaliação dos agentes.** São 32 prompts sem teste de regressão. Hoje, modelo e esforço de cada papel são escolha, não medida. Na linha de base de 08 a 22/10/2026 (`skills/delegate/SKILL.md`, seção Medição), o Codex gastou 41% da cota em revisão: se o Sol em esforço baixo acha os mesmos bugs que o médio, a decisão economiza sem perder qualidade; se não acha, a casa sabe onde subir.
4. **Dieta de contexto.** Tudo o que fica listado no começo da conversa é relido em toda chamada, pela sessão principal e pelos subagentes. Plugins de vendas e jurídico não servem ao trabalho da casa, ocupam janela de contexto e competem na escolha de skill: quanto mais skills parecidas, maior a chance de o modelo acionar a errada.

## 3. Skills e ferramentas avaliadas

Fonte: ranking do skills.sh (Todos, Em alta e Quentes), busca da API do skills.sh por tema e o `SKILL.md` e os metadados de cada repositório de origem, todos lidos em 17/11/2026.

### Adotadas

| Item | Força | Por que soma | Evidência |
|---|---|---|---|
| **RTK** (`rtk-ai/rtk` 1.2.0, ferramenta e hook) | **8** | Comprime a saída dos comandos antes de ela entrar na conversa. Lista só as falhas do teste, agrupa `grep` por arquivo e enxuga `git log` e `ls`. Cada saída fica na conversa e é relida em toda chamada seguinte, então cortar na entrada rende várias vezes. Ganha mais do que qualquer skill, porque age em todo comando, de todo agente, sem ninguém lembrar. | 86,8 mil estrelas, Apache-2.0, telemetria desligada por padrão, hook nativo no Windows desde a 0.37.2. O hook só reescreve o Bash, que é 92% da saída de terminal da casa. A documentação diz que o RTK reduz o contexto do diff, e o revisor precisa dele completo; por isso `git diff`, `git show`, `cat`, `head` e `tail` ficam fora da reescrita (`hooks/rtk-config.toml`), o que foi conferido no hook. Teste local: não altera `cat` de código (481 linhas antes e depois). O hook não devolve `allow`, então não passa por cima do guard. |
| **agent-browser** (`vercel-labs/agent-browser` 0.41.2, CLI e skill) | **8** | O `acceptance-tester` e o `ux-reviewer` já mandam usar o agent-browser "quando instalado", e ele não estava instalado. Em vez de screenshot ou DOM inteiro, ele devolve a árvore de acessibilidade com refs curtas: é o que faltava no piloto de 27/10, que caiu com um QA de Playwright de cerca de 900 mil tokens. | 52 mil estrelas, 1,48 milhão de instalações, Apache-2.0. Usa o Chrome próprio em `~/.agent-browser` e isola o navegador por `--session`. Só se liga ao Chrome do usuário com `--cdp` ou `--auto-connect`, que a casa não usa. Versão fixada com 14 dias de publicação. |
| **Dieta de plugins e conectores** (`settings.json`) | **7** | Desliga os 11 plugins sincronizados de negócio (`<nome>@synced: false`) e nega 4 conectores fora da stack (Vercel, Supabase, Canva e Three.js). Libera, por estimativa, cerca de 8 a 10 mil tokens por chamada (contagem dos nomes de skills e ferramentas listados numa sessão; confirmar com `/context` antes e depois) e tira skills concorrentes da escolha. | Documentação oficial do Claude Code (plugins/loading e mcp). Nenhum desses plugins é exigido pela organização (`claude plugin list`), e nenhum é citado pelo setup. Reverter é apagar uma linha. |
| **supabase-postgres-best-practices** (`supabase/agent-skills`) | **6** | Pré-carregada no `migration-engineer`. Regras de Postgres em qualquer hospedagem: índice sem travar a tabela, lock em `ALTER`, conexões e consultas lentas. A regra de duas fases da casa diz quando migrar; esta skill diz como não derrubar produção na hora. Rollback do Coolify não desfaz migração, então o erro aqui custa caro. | 488 mil instalações, MIT, da Supabase, "for Postgres running anywhere". As notas específicas da Supabase (RLS etc.) vêm separadas. |
| **security-review** (`getsentry/skills`) | **5** | Pré-carregada no `security-reviewer`. Exige seguir o dado até a entrada antes de apontar algo e só reporta o que tiver confiança alta. Traz guias do OWASP e de JavaScript e Next.js. Menos falso positivo deixa a revisão de segurança mais curta e mais levada a sério. | 23,7 mil instalações, Apache-2.0, do time de segurança do Sentry. Varredura do conteúdo: os comandos perigosos que aparecem são exemplos de ataque citados no guia. Força 5 porque o agente da casa já tem checklist próprio; o ganho precisa aparecer na medição. |

### Não adotadas

| Item | Força | Por que não |
|---|---|---|
| Context7 (`upstash/context7`) | 4 | Agregador de terceiros. A regra da casa é fonte oficial primeiro, e a pesquisa já usa a documentação oficial pelo WebFetch. Rever se o custo de consultar documentação aparecer na medição. |
| `mattpocock/skills` (grill-me, tdd, code-review etc.) | 2 | Muito populares, mas repetem o processo do superpowers. Duas skills de processo para a mesma etapa competem e geram passo duplicado. |
| `webapp-testing`, `playwright-cli` | 3 | Cobrem o mesmo que o agent-browser, que os agentes da casa já citam. |
| `antfu/skills@vitest` | 3 | O modelo conhece bem o Vitest, e a skill é referência genérica. |
| Skills da Cloudflare e da Resend | 4 | Oficiais e boas, mas para tarefa rara na casa (o Worker do monitor, os e-mails). Instalar quando houver demanda. |
| `next-cache-components-adoption` (oficial do Next.js) | 4 | Só vale se a casa adotar Cache Components. O hotfix mostrou que nenhum dos 4 produtos usa `use cache`. |

## 4. O que foi feito

Branches no `DevAlify/claude-setup`, todas com revisão cruzada do Codex e revisão final do `tech-lead`:

| Mudança | Onde | Força |
|---|---|---|
| Uso do Claude por papel (`byAgent` em `usage --claude`) | `skills/delegate/delegate.mjs` | 6 |
| `model_not_found` vira `model_unavailable`, com a dica "confira a conta logada no Codex" | `skills/delegate/delegate.mjs` | 7 |
| O guard trata `rtk`, `rtk proxy` e `rtk bypass` como prefixos transparentes e nega commit e push na `main`/`master` dos repositórios dos donos (o primeiro commit de repositório novo passa) | `hooks/guard.mjs` | 7 |
| Skill `start` abre com Urgente parado há 48 h e os papéis que mais gastaram | `skills/start/SKILL.md` | 5 |
| Três skills copiadas sem alteração, pré-carga em dois agentes, hook do RTK, dieta de plugins e conectores | `skills/`, `agents/`, `settings.json` | ver seção 3 |
| `setup-doctor` confere `rtk` e `agent-browser` | `skills/setup-doctor/` | 6 |
| Instalados nesta máquina: RTK 1.2.0 (winget) e agent-browser 0.41.2 com o Chrome dele | máquina | |

**O que ficou de fora, e por quê:**

- `isolation: worktree` nos implementadores. Conflita com as worktrees que o orquestrador e a ponte já criam, e com o nome de branch que a casa usa (`feat/*`). Sem incidente que justifique. A regra de "nada direto na `main`" no guard resolve o mesmo risco com menos.
- Hook de parada para o implementador. Outra sessão criou nesta semana o `agent-return.mjs`, que já segura no SubagentStop o agente que termina sem o bloco Retorno.
- Avaliação dos agentes. Ficou para depois do hotfix, porque Claude e Codex dividem a mesma janela de 5 horas e a correção de segurança tinha prioridade. O hook de retorno já grava status por papel, o que serve de base para essa avaliação.

## 5. Antes e depois

| Dimensão | Antes | Depois | O que mudou |
|---|---|---|---|
| Medição | 4 | 6 | Uso por papel. Os quatro números semanais ainda saem à mão |
| Regras em código | 6 | 8 | `main` protegida, guard enxergando o RTK, causa do erro do Codex explícita (e o hook de retorno, de outra sessão) |
| Custo de contexto | 4 | 7 | RTK no Bash e dieta de plugins e conectores |
| Ferramentas de QA | 3 | 7 | agent-browser instalado, como os revisores já esperavam |
| Especialistas (migração e segurança) | 6 | 7 | Duas skills de fonte confiável pré-carregadas |
| Alerta e operação | 3 | 5 | Urgente parado aparece no `start`. Ainda falta aviso ativo |
| **Média** | **4,3** | **6,7** | |

Estimativas por semana, com o uso desta semana:

| Medida | Antes | Depois (estimativa) | Como conferir |
|---|---|---|---|
| Saída de terminal relida na conversa | cerca de 1,7 milhão de tokens | menos 0,4 a 0,7 milhão (`grep`, `git log`, `ls`, `gh`, testes). A conta do RTK diz 1,2 milhão, mas inclui `cat`, que fica fora para o revisor ver o texto exato | `rtk gain` depois de 7 dias |
| Contexto fixo por chamada | estimativa de 8 a 10 mil tokens de plugins e conectores sem uso (não medida) | perto de zero | `/context` numa sessão nova |
| Cache lido pela listagem fixa | cerca de 16 a 20 milhões de tokens (cerca de 2 mil chamadas) | cerca de 4% a menos do total lido | `usage --claude` na semana que vem |
| QA de tela | screenshot e DOM, até cerca de 900 mil tokens numa rodada (27/10) | snapshot de acessibilidade, uma ordem de grandeza menor (estimativa, não medida) | `byAgent` do `acceptance-tester` e do `ux-reviewer` |

**Próxima alavanca, pela medição:** o maior gasto não está nos papéis da casa, está no `general-purpose`, que as sessões usam para pesquisar, montar radar e executar blocos inteiros de plano. Recomendação para a próxima rodada: a skill `delegate` e o `start` passam a exigir o papel especializado quando ele existe e a justificar o `general-purpose` no prompt; em quatro semanas, comparar o `byAgent`. Força 7, porque o número é medido, não estimado.

## 6. O que depende do Alify

1. **Atualizar o `~/.claude` desta máquina.** Ele está atrás da `origin/main` desde a mudança para o setup genérico (contexto da empresa em `DevAlify/claude-context`). Há arquivos com alteração local, entre eles `memory/umbra-infra-segredos.md`, que a `origin` apagou, e o `settings.json`. Por isso eu não dei pull: o pull pede decidir o destino desses arquivos. Passos: `git -C ~/.claude stash`, `git -C ~/.claude pull`, clonar o `claude-context` em `~/.claude/context` e depois `git stash pop`, conferindo o `settings.json`. Até lá, nada desta V2.2 vale nesta máquina, a não ser as duas ferramentas instaladas.
2. **Reiniciar o Claude Code depois do pull**, para os plugins desligados saírem e o hook do RTK entrar. Conferir com `/context` e, em 7 dias, com `rtk gain`.
3. **Achados do hotfix que não são do setup** (estão no relatório da UMB-225): a verificação de segurança do CI (Penumbra) está vermelha na `main` dos 4 produtos por achados antigos (zod, minimatch e o conflito do eslint), e os PRs do Dependabot se acumulam sem triagem. Node das imagens, Postgres 15.19 e 17.11 e Docker 29.8.1 estão abaixo das versões corrigidas.

## Não sei

- A economia real do RTK nesta casa: a estimativa é do próprio RTK e o teste foi pequeno. O `rtk gain` responde em uma semana.
- O nome exato dos conectores para o `deniedMcpServers` ("claude.ai Vercel" etc.). Saiu do padrão da documentação. Se o nome não bater, a regra simplesmente não age; confirmar com `/mcp`.
- Se a lista de ferramentas adiadas também entra nos subagentes. Afeta só o tamanho do ganho da dieta, não a decisão.
