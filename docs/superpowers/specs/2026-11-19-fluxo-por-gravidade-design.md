# V3: fluxo por gravidade

**Status:** spec v3, aprovada pelo Alify em 19/11/2026, depois das duas rodadas do revisor do plano (Astra). **Data:** 19/11/2026. **Direção:** Alify. **Autor:** Claude (sessão de decisão).
**Apoio:** `docs/superpowers/research/2026-11-19-fluxo-por-gravidade/` (dados de revisão, linha de base, desenho v1 e os dois pareceres do Astra).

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
3. A partir da Fase 3, um PR simples chega ao merge com 1 chamada de revisão no caso típico. PR médio ou alto só entra com a decisão final do `tech-lead` (ou do Argos, onde ele for o substituto designado) registrada no HEAD.
4. O guard nega todo merge que não cumpre as condições do nível, e cada ensaio da §9 tem um teste.
5. Tempo do 1º commit ao merge no p90, medido em duas semanas da Fase 3: simples até 2 h, média até 8 h, alta até 24 h. São metas propostas; a linha de base está na §2.
6. A coleta da §10 começa antes da Fase 1.
7. A Fase 3 só se estende a um repositório depois de cumprir o volume, a janela e o critério de continuidade combinados com o Alify (§10), sem escape atribuível a PR simples. Um escape seguido de reversão prova que a reversão funciona, e não que a categoria pode se estender.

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

**Fronteira entre simples e média, no mesmo componente:** uma correção visual com recuperação comprovada é simples; uma mudança no comportamento de uma ação compartilhada é média.

**As três perguntas da tarefa simples:** quem é afetado se der errado? Como percebemos o erro? Como desfazemos, e esse caminho já funcionou? Sem resposta verificável, a tarefa é média.

- **Quem classifica:** o `planner` propõe o nível e o motivo de cada tarefa, e o Alify confirma ao aprovar o plano. Um ajuste direto, sem plano, pula o planejamento, mas é classificado por esta seção como qualquer tarefa: o orquestrador registra o nível com uma linha de justificativa, e o guard aplica o mesmo piso.
- **Nível do PR:** o maior entre seus cartões, o diff real e o efeito conjunto. PR com commits de fornecedores diferentes (troca de fornecedor no meio da tarefa) é no mínimo média, e cada parte é revisada pelo fornecedor que não a escreveu.
- **Piso por caminho:** um mapa de pastas e arquivos sensíveis por repositório (um padrão global com ajuste local) define o nível mínimo.
  - Padrão: `migrations/`, `auth/`, `.github/workflows/`, `Dockerfile` e `infra/` são alta.
  - No setup: `hooks/` e `skills/delegate/` são alta; `CLAUDE.md` e `agents/` são média.
  - A política (o mapa e as regras de nível) é lida da `main`, nunca da branch do PR. PR que altera o próprio mapa é alto.
- **O nível só sobe.** A revisão cruzada pode subir o nível de uma tarefa, e a promoção preserva a contagem de rodadas. Tarefa que vira alta depois de implementada fica bloqueada até provar que o teste de aceitação falha na base e passa no HEAD, com o desvio do TDD registrado.
- **Transição de nome:** o campo `Risco:` vira `Gravidade:` no cartão, na ponte e nos agentes (regra de transição na §11).

## 5. O ciclo: início, meio, fim e mudança
Cada tarefa mostra no Linear e no resumo diário em que fase do ciclo está.

### Início: direção (atenção do Alify)
1. Brief do `requirements-analyst`, brainstorming (superpowers) e spec aprovada. O Fluxo 1 (`plan-with-proof`) entra quando há escolha de stack, infra, provedor, modelo de dados, auth ou dinheiro.
2. Plano com o nível de cada tarefa. Plano que mexe em revisão, merge ou guard traz exemplos do que libera e do que bloqueia.
3. **Uma revisão do plano**, a única que discute o desenho.
   - Por padrão, Sol em esforço alto.
   - Por exceção, o Astra, quando o plano muda o processo da casa ou traz decisão alta difícil de reverter, com o ok do Alify registrado.
   - Ganha uma função própria, `plan-review`, no `roles.json`. A regra que hoje reserva o Astra ao mockup passa a citar essa exceção, e a reserva da revisão cruzada continua valendo.
4. O Alify aprova o plano. Um ajuste pequeno e óbvio pula o planejamento e é classificado pela §4.
5. Continuam valendo os pré-requisitos do CLAUDE.md:
   - bug passa pelo `debugger` antes do cartão;
   - regra de negócio e correção de bug pedem TDD;
   - mudança visível pede mockup aprovado.

### Meio: execução e revisão
1. **Uma tarefa é uma entrega e um PR.**
   - Os cartões viram commits encadeados na mesma branch: cada cartão parte da branch do anterior pela `Base:`.
   - O mesmo fornecedor, dono da tarefa, faz todos os cartões, e a ponte registra quem fez cada commit. Se o teto ou a reserva trocar o fornecedor no meio da tarefa, vale a regra de autoria mista da §4.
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
5. **Segurança periódica da `main`**, semanal ou ao fim de um épico, sem bloquear PR. Entra na Fase 2, no lugar da trava do último PR da leva.
   - Registra o intervalo coberto e encaminha o achado ao dono. Critical vira hotfix.
   - Mudanças que só ficam seguras em conjunto entram desligadas e só são ativadas depois de conferidas juntas.

### Mudança
- **Na tarefa:**
  - o nível pode subir (§4);
  - defeito dentro da spec volta ao implementador, com evidência;
  - lacuna que muda a decisão aprovada volta ao plano como emenda, com dono, e suspende os PRs afetados;
  - o que muda a spec vai ao Alify.
- **Na casa:** uma regra que produz decisões incompatíveis, retrabalho recorrente ou um merge liberado indevidamente abre uma análise da regra, e o caso vira teste do comportamento esperado.
  - Se a correção pede mudar o processo compartilhado, abre-se uma versão nova (brainstorming, spec, plano e revisão do plano). Se é local, corrige-se no lugar.
  - O princípio fica no CLAUDE.md, o como fica na skill da etapa, e nada se repete. O CLAUDE.md fica perto de 10 KB.

## 6. Lentes de revisão
| Quem | Responde | Não faz | Quando |
|---|---|---|---|
| Máquina: testes, lint, CI, `integrate`, varredura de segredos | Funciona e junta com a `main`? | não julga nada além disso | sempre |
| Revisor do plano | O desenho está certo, completo e executável? | não revisa código | uma vez por plano |
| `verifier` | As fontes e as contas do ADR se sustentam? | não critica o desenho | no Fluxo 1 |
| Cruzada (outro fornecedor) | O outro responsável concorda? Algo vai quebrar? O PR cumpre o cartão e o plano, com teste que falha quando quebra? Em regra, confere os exemplos de libera e bloqueia | não rediscute o desenho | sempre |
| Segurança | A exposição no uso real | não audita o pacote | pelo assunto; sempre na alta |
| Auditor de dependências | O pacote: licença, manutenção, vulnerabilidade | não julga o uso | dependência nova ou atualizada |
| Aceite e UX | O fluxo na aplicação rodando; a fidelidade ao mockup e a acessibilidade | nada fora da tela | mudança com tela |
| `tech-lead` | Como a mudança se encaixa no sistema e na casa; decide o merge | não relê linha por linha nem refaz testes e atomicidade | na média e na alta, antes do merge |
| `release-verifier` | Subiu e funciona em produção? | não corrige | depois do merge, com deploy |
| Argos (syphraax, por prefixo de branch) | Substitui o `tech-lead` onde cobre e publica um `final-review` verificável | não faz merge (a fila faz) | conforme o nível |

- **Achado fora da lente:** Critical ou Important demonstrável vai com a evidência ao dono da lente, que decide uma vez. O achado fica visível até a decisão.
- O UX continua rodando depois do aceite, usando a evidência dele.
- Os arquivos dos papéis mudam junto com esta tabela, inclusive o despacho e o critério de saída. O `tech-lead` deixa de ler o diff inteiro e de refazer testes e atomicidade, e a cruzada passa a responder às perguntas da sua linha.

## 7. Revisão por nível

### 7.1 Força
| | Simples | Média | Alta |
|---|---|---|---|
| Antes de implementar | o que o CLAUDE.md já exige (§5, Início) | idem | idem, mais o teste de aceitação que falha (`test-engineer`) |
| Cruzada: Codex revisando Claude | Sol em esforço baixo | Sol em esforço médio | Sol em esforço alto (na Fase 1, Sol médio, como hoje) |
| Cruzada: Claude revisando Codex | `cross-reviewer` Sonnet, esforço médio | Sonnet, esforço alto | Sonnet, esforço alto |
| O que a cruzada exige a mais | — | — | evidência do pior modo de falha indicado no cartão e da prova de aceitação |
| Rodadas | 1, mais 1 conferência da correção | até 2 (a 2ª só confere a correção) | até 2 |
| Segurança | se o assunto pedir | se o assunto pedir | sempre |
| Quem decide o merge | a cruzada | o `tech-lead` | o `tech-lead` |
| Chamadas distintas antes do merge, sem tela nem dependência | típico 1; pior 2, e a tarefa sobe para média | típico 2; pior 5 | típico 3; pior 7 |

- **Pior caso da média (5):** 2 cruzadas, 1 conferência do delta pelo outro fornecedor e 2 do `tech-lead` (a decisão e a última verificação, se ele pedir mudança).
- **Pior caso da alta (7):** o da média, mais 2 da segurança (o parecer e a reconferência).
- Cada especialista do assunto (aceite, UX, dependências) soma 1 chamada, e mais 1 se precisar reconferir uma correção na sua lente.

### 7.2 Teto
Não existe ciclo reaberto. Depois do teto, achado Critical ou Important ainda demonstrado é corrigido na mesma branch.
- **Na simples:** a tarefa sobe para média, com a contagem de rodadas preservada, e o `tech-lead` decide.
- **Na média e na alta:** vale a §7.3.

Achado que continua demonstrável depois disso vira `BLOCKED`, com evidência e dono.

### 7.3 Quem confere a correção depois do teto
O fornecedor oposto ao autor da correção confere o diff desde a reprovação e a reprodução do achado.
- **Correção do Codex:** o `tech-lead` confere e decide na mesma chamada.
- **Correção do Claude:** o Codex (Sol em esforço alto) confere o delta, e o `tech-lead` (ou o Argos, onde for o substituto designado) assina a decisão final usando essa evidência.

Cada SHA registra quem conferiu o delta e quem decidiu a integração. Na média e na alta, quem decide é sempre o `tech-lead` (ou o Argos), como na §3.

## 8. Fila de merge e guard
- **Um único responsável pelo merge em cada repositório: a fila**, que é um comando da ponte.
  - A fila nativa do GitHub exige proteção de branch ou ruleset (documentação oficial), e repositório privado nas orgs gratuitas da casa não tem proteção de branch. Por isso a fila é da ponte.
  - Em cada repositório, só um executor de merge fica ativo por vez: a fila ou o Argos, nunca os dois.
  - Na Clinic, o plano da org não foi conferido (§13).
- **Condições para entrar no merge:**
  - em todo nível:
    - aprovação do outro fornecedor sobre o HEAD limpo (a cruzada ou, depois do teto, a conferência da §7.3);
    - cada gate acionado com resultado que autoriza (`APPROVE`, `APPROVE_WITH_NOTES` ou `PASS`); `FAIL`, `CHANGES_REQUIRED` e `BLOCK` seguram o merge;
    - nenhum bloqueio aberto;
    - `integrate` contra a `main` que vai receber o merge commit;
  - média e alta: também a decisão final do `tech-lead` (ou do Argos) no HEAD;
  - alta: também a aprovação da segurança.
- **A política é lida da `main`.** A fila registra o HEAD e a base testados e recusa o merge se esse par mudar antes de gravar.
- **Quando algo muda depois da aprovação:**
  - commit novo pede conferência do que mudou;
  - se só a base andou, a fila refaz o `integrate`;
  - se a base mudou um contrato que sustentava um parecer, a fila chama o dono daquela lente;
  - se a resolução de um conflito mudou comportamento, a cruzada confere a correção;
  - `PASS parcial` ou CI parado tiram o PR do nível simples.
- **Primeira versão simples:** ordem de chegada, e dependência explícita segura o PR filho. Repriorização pelo Linear e empilhamento automático só entram quando a espera medida pedir.
- **Pausa:** se a `main` quebrar ou o `release-verifier` falhar, a fila pausa aquele repositório e avisa. Os outros repositórios seguem. Ela retoma quando o dono registra a recuperação e a evidência.
- **Depois do merge, em cadeia:** `release-verifier`, atualização do Linear, limpeza da worktree e uma linha no resumo.
- **O guard confere por nível:** as condições acima, o piso por caminho e o nível declarado. O merge é sempre com merge commit.
- **Argos:** só deixa de fazer merge depois de provar que publica o `final-review` esperado e que o merge automático dele está desligado. Até lá, os repositórios dele seguem no fluxo atual.

## 9. Ensaios antes de ativar
Em cada repositório, com a fila em simulação (ela decide, mas não faz merge), ensaiar:
- aprovação vencida;
- gate reprovado presente;
- base que andou, inclusive enquanto a fila grava;
- conflito corrigido;
- gate ausente;
- Argos fora do ar ou recusando, e a troca entre Argos e fila com um só executor ativo;
- um ajuste direto simples em documentação e um ajuste direto mínimo que altera regra de merge;
- reinício da fila depois de um merge já feito, sem entregar duas vezes;
- volta ao fluxo anterior (V2.6) no repositório.

Se a simulação liberar um merge indevido, o caso vira teste antes de ativar. Produto e Clinic fazem a própria simulação antes de receber a fila.

## 10. Medição e reversão
- **A coleta começa antes da Fase 1.** Por pedido e por PR, separado por repositório, nível e fornecedor:
  - pedidos comparáveis e o tempo de entrega: o deploy verificado (ou o merge) menos a abertura do pedido;
  - espera por revisão (início da revisão menos o momento em que ficou pronto) e espera por merge (merge menos o último gate aprovado);
  - mediana, p90 e idade dos itens abertos;
  - chamadas e tokens por entrega;
  - PRs elegíveis ao simples e PRs observados;
  - **achados que só o `tech-lead` encontrou entre os candidatos a simples.** Na Fase 1 ele ainda revisa todo merge, e esse é o teste natural de que o simples aguenta ficar só com a cruzada;
  - escapes vinculados ao PR de origem (correção, reversão ou incidente), inclusive em ferramenta sem deploy;
  - deploys com hotfix ou rollback, divididos pelos deploys verificados;
  - tarefas simples que subiram de nível, divididas pelas simples revisadas.
- **Antes da Fase 3,** o Alify fixa por repositório o volume mínimo de PRs simples observados, a janela e o critério de continuidade.
- **Quando reverter:**
  - Critical ou Important escapado atribuível a PR simples: a categoria sobe para média no mapa, com análise;
  - a política liberou um merge indevido: o nível simples pausa naquele repositório até o caso virar teste;
  - mais de 10% das simples subiram de nível em duas semanas: o critério do `planner` aperta.

  Uma reversão que funcionou não libera, sozinha, a extensão a outro repositório (§1, critério 7).
- **Quem pausa:** o Alify, ou o orquestrador sozinho quando um gatilho de reversão acontece.

## 11. Fases
**Regra de transição, publicada antes da Fase 1:**
- `Risco:` e `Gravidade:` convivem. `Risco: alto` vale como alta, e `Risco: normal` como média, salvo quando o plano marcar simples.
- As proteções e exceções vigentes continuam: a exceção do PR só de texto e a trava de segurança do último PR da leva.
- Só entra em vigor o que o despacho de hoje consegue comprovar.
- PR em trânsito segue a regra da sua abertura ou migra de forma explícita.

1. **Fase 1, em texto, já.** O `tech-lead` continua antes de todo merge, inclusive no simples. Entram:
   - a coleta da §10, antes das outras mudanças;
   - níveis no `planner` e no cartão, ao lado do `Risco:`;
   - tarefa como PR, com cartões encadeados e a regra de autoria mista;
   - teto sem ciclo reaberto, com a autoridade da §7.3 (a decisão continua com o `tech-lead`, como hoje);
   - lentes nos papéis, com despacho e critério de saída;
   - força da cruzada por nível, dentro do que a ponte já oferece (Sol baixo e médio; Sonnet médio e alto);
   - exemplos de libera e bloqueia nos planos de regra;
   - `docs-writer` antes da revisão;
   - puxar antes de empurrar, com WIP;
   - resumo diário com a fase de cada tarefa.
2. **Fase 2, em código, com TDD:**
   - `Gravidade:` na ponte, aceitando `Risco:`;
   - Sol em esforço alto na revisão e a função `plan-review` no `roles.json`;
   - mapa de piso por caminho, lido da `main`;
   - guard por nível;
   - fila em simulação, com os ensaios da §9;
   - segurança periódica da `main`, que só então substitui a trava do último PR;
   - `final-review` publicado pelo Argos, com o merge automático dele desligado, no repositório `ops`, em PR próprio.
3. **Fase 3, ativação por repositório:** o nível simples fica só com a cruzada e a fila passa a fazer o merge.
   - Setup (fora dos caminhos de piso) e Carreira primeiro, com decisão de continuidade separada para cada um.
   - Cada repositório só ativa depois dos ensaios da §9 e do critério da §10.
   - Produto e Clinic fazem a própria simulação e só entram com o critério cumprido.
   - A reversão fica ativa.

## 12. O que sai
- A onda como lote, que vira fluxo contínuo com WIP.
- O ciclo de cruzada reaberto.
- A trava do último PR da leva pela segurança, na Fase 2.
- A exceção do PR só de texto (#69, #70), que vira o nível simples na Fase 3.
- O emaranhado de condições do passo 11 e a dança da label `no-automerge`, que viram as condições da fila.
- O PR só para ajuste Minor sem efeito concreto: ele entra junto na próxima mudança.

## 13. Não sei
- Quanto tempo e quantos tokens a mudança economiza por entrega. A coleta da §10 responde.
- Se Sol em esforço baixo e Sonnet médio bastam como única cruzada do simples. Os achados que só o `tech-lead` encontrar na Fase 1 respondem.
- Se as metas de p90 por nível são atingíveis em cada repositório: os percentis da linha de base misturam gravidades.
- O plano da org `clinic-cursos` no GitHub e as revisões da Clinic que rodam no Linux.
- Quantas tarefas vão cair em cada nível.

## Anexo A: 1ª rodada do revisor do plano
| Ponto do Astra | Como ficou |
|---|---|
| A fila poderia mergear o que ninguém aprovou | aceito: condições completas por nível (§8) |
| Gravidade misturada com tamanho; promoção tardia contra o TDD | aceito: pior efeito, alcance e recuperação; tamanho pede divisão; prova na base e no HEAD (§4) |
| Dados sem tempo de espera e sem Clinic | aceito em parte: a linha de base do GitHub já foi medida, inclusive a Clinic (§2); a coleta por pedido começa antes da Fase 1 (§10) |
| Lentes ainda colidem nos arquivos dos papéis | aceito (§6) |
| Fora da lente, só Critical | aceito: Important demonstrável também (§6) |
| Exemplos de libera e bloqueia em plano de regra | aceito (§5, Início) |
| Gatilhos de reorganização por contagem | aceito: sinais de resultado, com correção local ou versão nova conforme o caso (§5, Mudança) |
| Fila v1 simples, smoke antes do próximo deploy, dono e retomada | aceito (§5 e §8) |
| Recuperação de incidente | aceito (§5, Fim) |
| Ordem de ativação: medir e simular antes de mudar regra | ajustado: regra de transição; a Fase 1 mantém as proteções e exceções vigentes; o que muda a autorização de merge fica para as Fases 2 e 3 (§11) |
| Começar só pelo setup | ajustado: setup e Carreira, com continuidade separada (§3 e §11) |
| Dois níveis | mudou por decisão do Alify: três níveis, e o especialista entra pelo assunto, em qualquer nível (§4 e §7) |
| Auditoria diária na trilha rápida | saiu por decisão do Alify: o simples fica só com a cruzada; a proteção vem do piso por caminho, das três perguntas, da cruzada que pode subir o nível e do teste natural da Fase 1 (§4 e §10) |

## Anexo B: 2ª rodada do revisor do plano
| Ajuste obrigatório | Como ficou |
|---|---|
| 1. A Fase 1 prometia o que a ponte de hoje não expressa | regra de transição publicada antes; `Risco:` e `Gravidade:` convivem; a exceção do texto e a trava da leva ficam; a força da cruzada fica dentro do que a ponte oferece; autoria mista (§4 e §11) |
| 2. Ajuste direto com classificações opostas | classificado pela §4; os dois casos entram nos ensaios (§4, §5 e §9) |
| 3. Quem assina depois do teto | o `tech-lead` (ou o Argos) sempre decide; o Codex confere o delta do Claude; registro por SHA; a promoção preserva a contagem; tabela de custo recontada (§7) |
| 4. Fila aceitando combinação sem evidência | resultado que autoriza em cada gate, nenhum bloqueio aberto, política lida da `main`, par HEAD e base travado, dono da lente quando o contrato muda, ensaios novos (§8 e §9) |
| 5. Extensão sem medir exposição, qualidade ou economia | coleta antes da Fase 1, achados só do `tech-lead` nos candidatos a simples, escapes vinculados, critério de extensão fixado com o Alify, volta à V2.6 ensaiada (§1, §9, §10 e §11) |
| Também | fronteira entre simples e média no mesmo componente; brief antes do brainstorming; pré-requisitos do CLAUDE.md; pacote e uso separados entre os especialistas; esforço alto da revisão Codex só na Fase 2 (§4 a §7 e §11) |

**Notas de comparação** (8 dimensões, média simples, de 0 a 10):

| Avaliador | V2.6 | Fase 1 | Fase 3 |
|---|---:|---:|---:|
| Astra | 5,50 | 6,00 | 7,75 |
| Claude | 6,3 | 7,1 | 7,9 |

As notas do Astra avaliam a v2, sem as correções deste anexo.
