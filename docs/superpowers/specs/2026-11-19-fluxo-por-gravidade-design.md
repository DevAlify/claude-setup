# V3: fluxo por gravidade

**Status:** spec v2, depois da 1ª rodada do revisor do plano (Astra). **Data:** 19/11/2026. **Direção:** Alify. **Autor:** Claude (sessão de decisão).
**Apoio:** `docs/superpowers/research/2026-11-19-fluxo-por-gravidade/` (dados de revisão, linha de base, desenho v1 e parecer do Astra).

É uma reorganização do fluxo central. Por isso entra como versão nova (V3), planejada, e não como remendo da V2.6.

## 1. Objetivo
Aprovar e mergear do jeito certo sem passar por revisão o tempo todo:
- a força da revisão acompanha a gravidade da tarefa;
- cada revisor tem uma lente própria;
- o merge sai sozinho quando as condições do nível estão cumpridas.

O Alify cuida da direção, não da fila.

### Critérios de aceite
1. Todo plano novo traz, por tarefa, o nível (simples, média ou alta) e o motivo. Tarefa simples responde às três perguntas da §4.
2. Nenhum ciclo de revisão cruzada é reaberto. Por tarefa, vale no máximo 1 rodada mais 1 conferência (simples) ou 2 rodadas (média e alta), conferido nos registros da ponte.
3. A partir da Fase 3, um PR simples chega ao merge com 1 chamada de revisão no caso típico. PR médio ou alto só entra com a aprovação do `tech-lead` registrada no HEAD, ou a do Codex no caso da §7.3.
4. O guard nega todo merge que não cumpre as condições do nível, e cada ensaio da §9 tem um teste.
5. Tempo do 1º commit ao merge no p90, medido em duas semanas da Fase 3: simples até 2 h, média até 8 h, alta até 24 h. São metas propostas; a linha de base está na §2.
6. Nas quatro semanas de piloto, nenhum Critical ou Important escapado é atribuível a PR simples, ou a reversão da §10 foi aplicada.

## 2. Problema e dados
O Alify toca cerca de 5 tarefas em paralelo, e 5 coisas levam um dia para andar.

**Revisões (ponte, 14 dias, máquina Windows):**
- 91 revisões do Codex para 17 implementações.
- A revisão gastou mais tokens que a implementação: 33M contra 28M.
- 75% das revisões foram em regra de texto do setup.
- 10 ciclos de cruzada foram reabertos, e a 2ª rodada aprova 40%.
- Três PRs de regra de 19/11 custaram 8, 8 e 2 chamadas de revisão.

**Tempo por PR (GitHub, 05 a 19/11, do 1º commit ao merge; detalhes em `linha-de-base.md`):**
| Grupo | PRs | Mediana | p90 |
|---|---:|---:|---:|
| syphrax e DevAlify | 60 | 1,1 h | 12 h |
| ↳ claude-setup | 33 | 0,7 h | 2,6 h |
| ↳ umbra-genoma-loja | 17 | 9,4 h | 31,5 h |
| Clinic | 177 | 0,2 h | 7,4 h |
| ↳ infra | 107 | 0,2 h | 3,8 h |
| ↳ erp-clinic-cursos | 53 | 0,1 h | 20,8 h |

**Leitura.** Dentro de um PR, a mediana já é curta. O que pesa é:
- (a) a cauda: um em cada dez PRs leva de meio dia a três dias;
- (b) a quantidade de PRs por entrega: o setup teve 33 PRs em 14 dias, cada um com a pilha inteira de revisão;
- (c) o tempo entre um PR e o próximo, que o GitHub não mostra.

O tempo por pedido, que vem do Linear, ainda não foi medido (§13).

**Causas no fluxo atual (`skills/delegate/SKILL.md`):**
- toda tarefa paga a proteção máxima, em série (passos 6 a 11);
- a revisão é feita por cartão;
- o merge é manual, com `integrate` refeito a cada merge;
- os revisores se sobrepõem: a cruzada e o `tech-lead` releem o mesmo diff, a segurança roda por tarefa e de novo por leva, e a cruzada rediscute na implementação o desenho que o plano devia ter fechado;
- a regra cresce por remendo, como no passo 11.

## 3. Decisões do Alify
1. Gravidade no lugar de risco, em três níveis: simples, média e alta.
2. Tarefa simples fica só com a revisão cruzada, feita pelo outro modelo (Claude ou Codex).
3. O `tech-lead` audita antes do merge e decide o merge de tudo que for médio ou acima.
4. A revisão cruzada serve para o outro responsável dizer se concorda e se algo vai quebrar. Quanto maior a gravidade, mais força se investe nela.
5. O planejamento é onde a direção pede atenção, então passa sempre pelo brainstorming (superpowers). Na implementação, a atenção é não quebrar nada e manter a segurança.
6. Complexidade demais é sinal de reorganização numa versão nova.
7. A ativação é em fases, e a trilha simples começa pelo setup e pela Carreira.

## 4. Gravidade
Gravidade é o custo de um erro: o pior efeito plausível, quem ele alcança e se a recuperação está comprovada. Tamanho não é gravidade: PR grande pede divisão.

| Nível | Quando | Exemplos |
|---|---|---|
| **Simples** | O erro é barato, percebido logo e desfeito sem perda; a tarefa responde às três perguntas abaixo | texto e estilo, documentação, teste, componente isolado, ferramenta interna, refatoração coberta por teste |
| **Média** | Usuário ou outro sistema percebe o comportamento, mas sem dinheiro, segurança, dado pessoal ou efeito irreversível | funcionalidade comum, API, tela sem dado sensível, regra do setup fora de revisão e merge |
| **Alta** | Dinheiro, segurança, auth e sessão, dado pessoal, migração de banco, infra de produção, integração com efeito real (e-mail, pagamento, WhatsApp), regra de revisão, merge ou guard | — |

**As três perguntas da tarefa simples:** quem é afetado se der errado? Como percebemos o erro? Como desfazemos, e esse caminho já funcionou? Sem resposta verificável, a tarefa é média.

- **Quem classifica:** o `planner` propõe o nível e o motivo de cada tarefa, e o Alify confirma ao aprovar o plano. Num ajuste direto, sem plano, o orquestrador registra o nível com uma linha de justificativa, e o guard aplica o mesmo piso.
- **Nível do PR:** o maior entre seus cartões, o diff real e o efeito conjunto.
- **Piso por caminho:** um mapa de pastas e arquivos sensíveis por repositório (um padrão global com ajuste local) define o nível mínimo.
  - Padrão: `migrations/`, `auth/`, `.github/workflows/`, `Dockerfile` e `infra/` são alta.
  - No setup: `hooks/` e `skills/delegate/` são alta; `CLAUDE.md` e `agents/` são média.
  - PR que altera o próprio mapa é alto.
- **O nível só sobe.** A revisão cruzada pode subir o nível de uma tarefa. Tarefa que vira alta depois de implementada fica bloqueada até provar que o teste de aceitação falha na base e passa no HEAD, com o desvio do TDD registrado.
- **Transição de nome:** o campo `Risco:` vira `Gravidade:` no cartão, na ponte e nos agentes. Enquanto isso, `Risco: alto` vale como alta e `Risco: normal`, como média.

## 5. O ciclo: início, meio, fim e mudança
Cada tarefa mostra no Linear e no resumo diário em que fase do ciclo está.

### Início: direção (atenção do Alify)
1. Brainstorming (superpowers), brief e spec aprovada. O Fluxo 1 (`plan-with-proof`) entra quando há escolha de stack, infra, provedor, modelo de dados, auth ou dinheiro.
2. Plano com o nível de cada tarefa. Plano que mexe em revisão, merge ou guard traz exemplos do que libera e do que bloqueia.
3. **Uma revisão do plano**, a única que discute o desenho.
   - Por padrão, Sol em esforço alto.
   - Por exceção, o Astra, quando o plano muda o processo da casa ou traz decisão alta difícil de reverter, com o ok do Alify registrado.
   - Ganha uma função própria, `plan-review`, no `roles.json`.
4. O Alify aprova o plano. Ajuste pequeno e óbvio pula direto para o meio, como simples.

### Meio: execução e revisão
1. **Uma tarefa é uma entrega e um PR.**
   - Os cartões viram commits encadeados na mesma branch: cada cartão parte da branch do anterior pela `Base:`.
   - O mesmo fornecedor, dono da tarefa, faz todos os cartões, e a ponte registra quem fez cada commit.
   - Ficam juntos os cartões que compartilham o aceite e se desfazem juntos. Expandir e contrair banco continuam em PRs separados.
2. **WIP:** até 5 tarefas em andamento, com no máximo 2 implementações simultâneas por fornecedor.
3. **Puxar, não empurrar.**
   - Revisão pendente e fila de merge vêm antes de um despacho novo.
   - A onda deixa de ser lote: a sessão puxa a próxima tarefa pronta.
   - O orquestrador é dono do pedido da abertura até o deploy verificado. Cada espera registra o dono, a próxima ação e desde quando espera.
4. O `docs-writer` roda antes da revisão, para que uma revisão cubra tudo.
5. **A revisão segue o nível** (§7), com os especialistas do assunto (§6).

### Fim: merge e depois
1. **A fila faz o merge** quando as condições do nível estão cumpridas (§8). Nos níveis médio e alto, quem decide é o `tech-lead`. No simples, vale a aprovação da cruzada.
2. Em repositório com deploy, o `release-verifier` confere o SHA publicado, a saúde e o fluxo crítico. A fila só libera o próximo deploy daquele repositório depois desse smoke.
3. Em incidente, o `incident-responder` escolhe a recuperação que serve para os dados e os efeitos externos. Rollback de imagem não desfaz migração nem recolhe e-mail enviado.
4. **Resumo diário para o Alify:** o que foi entregue, o item mais antigo, por que ele espera e quem age. Aviso imediato só para incidente ou decisão dele.
5. **Segurança periódica da `main`**, semanal ou ao fim de um épico, sem bloquear PR.
   - Registra o intervalo coberto e encaminha o achado ao dono. Critical vira hotfix.
   - Mudanças que só ficam seguras em conjunto entram desligadas e só são ativadas depois de conferidas juntas.

### Mudança
- **Na tarefa:**
  - o nível pode subir (§4);
  - defeito dentro da spec volta ao implementador, com evidência;
  - lacuna que muda a decisão aprovada volta ao plano como emenda, com dono, e suspende os PRs afetados;
  - o que muda a spec vai ao Alify.
- **Na casa:** abre-se uma versão nova (brainstorming, spec, plano e revisão do plano) quando uma regra produz decisões incompatíveis, retrabalho recorrente (a mesma regra corrigida duas vezes em revisão) ou um merge liberado indevidamente.
  - O caso vira teste do comportamento esperado.
  - O princípio fica no CLAUDE.md, o como fica na skill da etapa, e nada se repete. O CLAUDE.md fica perto de 10 KB.

## 6. Lentes de revisão
| Quem | Responde | Não faz | Quando |
|---|---|---|---|
| Máquina: testes, lint, CI, `integrate`, varredura de segredos | Funciona e junta com a `main`? | não julga nada além disso | sempre |
| Revisor do plano | O desenho está certo, completo e executável? | não revisa código | uma vez por plano |
| `verifier` | As fontes e as contas do ADR se sustentam? | não critica o desenho | no Fluxo 1 |
| Cruzada (outro fornecedor) | O outro responsável concorda? Algo vai quebrar? O PR cumpre o cartão e o plano, com teste que falha quando quebra? Em regra, confere os exemplos de libera e bloqueia | não rediscute o desenho | sempre |
| Especialistas: segurança, aceite, UX, dependências | A sua área | nada fora dela | pelo assunto, em qualquer nível; segurança sempre na alta |
| `tech-lead` | Como a mudança se encaixa no sistema e na casa; decide o merge | não relê linha por linha nem refaz testes e atomicidade | na média e na alta, antes do merge |
| `release-verifier` | Subiu e funciona em produção? | não corrige | depois do merge, com deploy |
| Argos (syphraax, por prefixo de branch) | Substitui o `tech-lead` onde cobre e publica um `final-review` verificável | não faz merge (a fila faz) | conforme o nível |

- **Achado fora da lente:** Critical ou Important demonstrável vai com a evidência ao dono da lente, que decide uma vez. O achado fica visível até a decisão.
- O UX continua rodando depois do aceite, usando a evidência dele.
- Os arquivos dos papéis (`cross-reviewer`, `tech-lead` e especialistas) mudam junto com esta tabela.

## 7. Revisão por nível

### 7.1 Força
| | Simples | Média | Alta |
|---|---|---|---|
| Antes de implementar | — | — | teste de aceitação que falha (`test-engineer`) |
| Cruzada: Codex revisando Claude | Sol em esforço baixo | Sol em esforço médio | Sol em esforço alto |
| Cruzada: Claude revisando Codex | `cross-reviewer` Sonnet, esforço médio | Sonnet, esforço alto | Sonnet, esforço alto |
| Rodadas | 1, mais 1 conferência da correção | até 2 (a 2ª só confere a correção) | até 2 |
| Segurança | se o assunto pedir | se o assunto pedir | sempre |
| Quem decide o merge | a cruzada | o `tech-lead` | o `tech-lead` |
| Chamadas antes do merge (sem tela nem dependência) | típico 1, pior 2 (depois sobe para média) | típico 2, pior 4 | típico 3, pior 6 |

Tela soma aceite e UX, e dependência nova soma o auditor de dependências. Cada especialista roda uma vez e, depois de uma correção, confere só o que mudou na sua lente.

### 7.2 Teto
Não existe ciclo reaberto. Depois do teto, achado Critical ou Important ainda demonstrado é corrigido na mesma branch.
- **Na simples:** a tarefa sobe para média, e o `tech-lead` decide.
- **Na média e na alta:** vale a §7.3.

Achado que continua demonstrável depois disso vira `BLOCKED`, com evidência e dono.

### 7.3 Quem confere a correção depois do teto
O fornecedor oposto ao autor da correção confere o diff desde a reprovação e a reprodução do achado, e registra a aprovação no HEAD.
- **Correção do Codex:** o `tech-lead` confere junto com a decisão de merge.
- **Correção do Claude:** a revisão final é do Codex (Sol em esforço alto), que confere a correção e o PR integrado na mesma chamada.

Os dois pareceres ficam explícitos.

## 8. Fila de merge e guard
- **Um único responsável pelo merge em cada repositório: a fila**, que é um comando da ponte.
  - A fila nativa do GitHub exige proteção de branch ou ruleset (documentação oficial), e repositório privado nas orgs gratuitas da casa não tem proteção de branch. Por isso a fila é da ponte.
  - Na Clinic, o plano da org não foi conferido (§13).
- **Condições para entrar no merge:**
  - em todo nível: aprovação do outro fornecedor sobre o HEAD limpo (a cruzada ou, depois do teto, a conferência da §7.3), gates do assunto concluídos e `integrate` contra a `main` que vai receber o merge commit;
  - média e alta: também o `final-review` do `tech-lead` (ou do Codex, pela §7.3) no HEAD;
  - alta: também a aprovação da segurança.
- **Quando algo muda depois da aprovação:**
  - commit novo pede conferência do que mudou;
  - se só a base andou, a fila refaz o `integrate`;
  - se a resolução de um conflito mudou comportamento, a cruzada confere a correção;
  - `PASS parcial` ou CI parado tiram o PR do nível simples.
- **Primeira versão simples:** ordem de chegada, e dependência explícita segura o PR filho. Repriorização pelo Linear e empilhamento automático só entram quando a espera medida pedir.
- **Pausa:** se a `main` quebrar ou o `release-verifier` falhar, a fila pausa aquele repositório e avisa. Os outros repositórios seguem. Ela retoma quando o dono registra a recuperação e a evidência.
- **Depois do merge, em cadeia:** `release-verifier`, atualização do Linear, limpeza da worktree e uma linha no resumo.
- **O guard confere por nível:** as condições acima, o piso por caminho e o nível declarado. O merge é sempre com merge commit.
- **Argos:** só deixa de fazer merge depois de provar que publica o `final-review` esperado. Até lá, os repositórios dele seguem no fluxo atual.

## 9. Ensaios antes de ativar
Em cada repositório, com a fila em simulação (ela decide, mas não faz merge), ensaiar:
- aprovação vencida;
- base que andou;
- conflito corrigido;
- gate ausente;
- Argos fora do ar ou recusando;
- reinício da fila depois de um merge já feito, sem entregar duas vezes.

Se a simulação liberar um merge indevido, o caso vira teste antes de ativar.

## 10. Medição e reversão
- **O que medir**, por pedido e por PR, separado por repositório e nível:
  - espera por revisão: início da revisão menos o momento em que ficou pronto para revisão;
  - espera por merge: o merge menos o último gate aprovado;
  - tempo de entrega: o deploy verificado (ou o merge) menos a abertura do pedido;
  - mediana, p90 e idade dos itens abertos;
  - deploys com hotfix ou rollback, divididos pelos deploys verificados;
  - tarefas simples que subiram de nível, divididas pelas simples revisadas;
  - defeitos escapados, atribuídos a uma etapa.
- **Quando reverter:**
  - Critical ou Important escapado atribuível a PR simples: a categoria sobe para média no mapa, com análise;
  - a política liberou um merge indevido: o nível simples pausa naquele repositório até o caso virar teste;
  - mais de 10% das simples subiram de nível em duas semanas: o critério do `planner` aperta.
- **Quem pausa:** o Alify, ou o orquestrador sozinho quando um gatilho de reversão acontece.

## 11. Fases
1. **Fase 1, em texto, já.** É compatível com o guard de hoje, e o `tech-lead` continua antes de todo merge, inclusive no simples. Entram:
   - níveis no `planner` e no cartão;
   - tarefa como PR, com cartões encadeados;
   - teto sem ciclo reaberto (§7.2 e §7.3);
   - lentes nos papéis e força da cruzada por nível;
   - segurança periódica da `main` no lugar da trava do último PR;
   - revisor do plano e exemplos de libera e bloqueia;
   - `docs-writer` antes da revisão;
   - puxar antes de empurrar, com WIP;
   - resumo diário com a fase de cada tarefa.
2. **Fase 2, em código, com TDD:**
   - `Gravidade:` na ponte, aceitando `Risco:` na transição;
   - mapa de piso por caminho;
   - guard por nível;
   - fila em simulação, com os ensaios da §9;
   - medição por pedido e por PR;
   - `final-review` publicado pelo Argos, no repositório `ops`, em PR próprio.
3. **Fase 3, ativação por repositório:** o nível simples fica só com a cruzada e a fila passa a fazer o merge.
   - Primeiro no setup (fora dos caminhos de piso) e na Carreira.
   - Produto e Clinic entram depois de uma semana sem escape.
   - A reversão fica ativa.

PR em trânsito numa mudança de fase segue a regra da sua abertura ou migra de forma explícita.

## 12. O que sai
- A onda como lote, que vira fluxo contínuo com WIP.
- O ciclo de cruzada reaberto.
- A trava do último PR da leva pela segurança.
- A exceção do PR só de texto (#69, #70), que vira o nível simples na Fase 3.
- O emaranhado de condições do passo 11 e a dança da label `no-automerge`, que viram as condições da fila.
- O PR só para ajuste Minor sem efeito concreto: ele entra junto na próxima mudança.

## 13. Não sei
- Quantas tarefas vão cair em cada nível.
- Se Sol em esforço baixo basta como única revisão do simples. A medição da §10 decide.
- O tempo por pedido (Linear) e a parte da Clinic que roda no Linux: as revisões de lá não estão nos dados.
- O plano da org `clinic-cursos` no GitHub.
- Quanto tempo a mudança economiza no total.

## Anexo: o que mudou desde a 1ª rodada do revisor do plano
| Ponto do Astra | Como ficou |
|---|---|
| A fila poderia mergear o que ninguém aprovou | aceito: condições completas por nível (§8) |
| Gravidade misturada com tamanho; promoção tardia contra o TDD | aceito: pior efeito, alcance e recuperação; tamanho pede divisão; prova na base e no HEAD (§4) |
| Dados sem tempo de espera e sem Clinic | aceito em parte: a linha de base do GitHub já foi medida, inclusive a Clinic (§2); o tempo por pedido fica para a Fase 2 |
| Lentes ainda colidem nos arquivos dos papéis | aceito (§6) |
| Fora da lente, só Critical | aceito: Important demonstrável também (§6) |
| Exemplos de libera e bloqueia em plano de regra | aceito (§5, Início) |
| Gatilhos de reorganização por contagem | aceito: sinais de resultado (§5, Mudança) |
| Fila v1 simples, smoke antes do próximo deploy, dono e retomada | aceito (§5 e §8) |
| Recuperação de incidente | aceito (§5, Fim) |
| Ordem de ativação: medir e simular antes de mudar regra | ajustado: a Fase 1 só tira repetição e mantém o `tech-lead` antes de todo merge; o que muda quem libera o merge espera código e simulação (§11) |
| Começar só pelo setup | ajustado: setup e Carreira, por decisão do Alify (§3) |
| Dois níveis | mudou por decisão do Alify: três níveis, e o especialista entra pelo assunto, em qualquer nível (§4 e §7) |
| Auditoria diária na trilha rápida | saiu por decisão do Alify: o simples fica só com a cruzada; a proteção vem do piso por caminho, das três perguntas e da cruzada que pode subir o nível (§4) |
