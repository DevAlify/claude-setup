# Fluxo por gravidade: desenho (rascunho para a revisão do plano)

19/11/2026 · autor: Claude (sessão de decisão) · direção: Alify · status: rascunho, antes da revisão do plano e da aprovação do Alify

## 1. Problema

O Alify toca cerca de 5 tarefas ao mesmo tempo, e hoje 5 coisas levam um dia para andar. Na avaliação dele, antes, com alguns problemas, corrigir era mais rápido do que passar por todas as revisões de agora.

Dados de 14 dias (`dados.md`; máquina Windows; a Clinic roda no Linux e não entrou):
- 91 revisões do Codex para 17 implementações pela ponte. A revisão gastou mais tokens que a implementação (33M contra 28M).
- 75% das revisões foram em regra de texto do setup. 10 ciclos de cruzada foram reabertos, e a 2ª rodada aprova 40%.
- Três PRs de regra de hoje custaram 8, 8 e 2 chamadas de revisão.

Causas no fluxo atual (`delegate-SKILL.md`):
1. **Toda tarefa paga a proteção máxima.** Cruzada, gates, `integrate`, `tech-lead` e merge rodam em série (passos 6 a 11), seja um texto de botão ou uma migração.
2. **A revisão é por cartão, e cada cartão vira um PR.** O resultado são muitos PRs pequenos, cada um com a pilha inteira de revisão.
3. **O merge é uma fila manual.**
   - Cada merge move a `main`, e os outros PRs refazem o `integrate`.
   - O `tech-lead` revisa um PR por vez.
   - O último PR da leva espera a segurança, preso pela label `no-automerge`.
4. **Revisões se sobrepõem.**
   - A cruzada e o `tech-lead` releem o mesmo diff.
   - A segurança roda por tarefa e de novo por leva.
   - Na regra de texto, a cruzada rediscute um desenho que o plano já devia ter fechado. Foi por isso que o #69 levou 7 revisões.
5. **Regra cresce por remendo.** O passo 11 virou um parágrafo de condições, e cada caso de borda vira mais texto.

## 2. Direção do Alify (decidida)
- Classificar por **gravidade**, não por "risco".
- Duas trilhas: a **rápida**, para gravidade baixa, e a **controlada**, para o que pede atenção. Ao lado delas, uma **fila de merge automática**. O Alify acompanha as duas trilhas.
- O `tech-lead` fica.
- O setup inteiro precisa saber lidar com gravidade, não só a skill de execução.
- O planejamento é onde a direção pede atenção, então sempre passa pelo brainstorming (superpowers). Na implementação, a atenção é não quebrar nada e manter a segurança.
- Complexidade demais é sinal de que a casa precisa ser reorganizada numa nova versão, e não remendada.
- Sem revisões que colidem. O plano estruturado passa pela crítica de um modelo alto, o revisor do plano.

## 3. Princípios
1. **A gravidade decide o caminho.** Gravidade é o custo de um erro: o dano, a dificuldade de desfazer e o alcance. Ela é definida uma vez, no plano, e só pode subir.
2. **Atenção onde rende.** A atenção do Alify vai para a direção (brainstorming, spec e plano com a gravidade de cada tarefa) e para o que muda a spec. Ele recebe resumos e não aprova PR por PR.
3. **Uma lente por revisor.** Cada revisão responde uma pergunta que nenhuma outra responde. O que a máquina prova (testes, lint, `integrate`), nenhum modelo confere.
4. **O desenho é criticado uma vez, no plano.** Na implementação, a revisão confere se o código ou o texto cumpre o plano aprovado, sem rediscutir o desenho. Lacuna de desenho achada tarde vira emenda do plano, não uma rodada nova.
5. **Fluxo contínuo e lotes pequenos.** Uma tarefa é um PR. Primeiro termina, depois começa: revisão e merge pendentes vêm antes de um despacho novo.
6. **Corrigir rápido onde o erro é barato, prevenir onde é caro.** Gravidade baixa entra com uma revisão e é corrigida para frente. Gravidade alta passa pela proteção completa antes do merge.
7. **Regra sem exceção vira código.** Gravidade, aprovações exigidas e merge são conferidos pela ponte, pelo guard e pela fila, não pela memória do orquestrador.
8. **Complexidade é sinal de reorganização.** Uma regra que pede remendo atrás de remendo pede uma nova versão, planejada.

## 4. Gravidade
| | Baixa | Alta |
|---|---|---|
| Critério | Erro barato e reversível em minutos, sem perda de dado, sem dinheiro, sem segurança | Erro caro, difícil de desfazer ou de grande alcance |
| Exemplos | texto e estilo, componente isolado, documentação, teste, refatoração coberta por teste, ferramenta interna, regra do setup que não mexe em revisão, merge ou guard | dinheiro, segurança, auth e sessão, dado pessoal, migração de banco, infra de produção (deploy, DNS, túnel, borda, servidor), integração com efeito real (e-mail, pagamento, WhatsApp), regra de revisão, merge ou guard, PR acima de 400 linhas |

- **Quem classifica:** o `planner` escreve `Gravidade: baixa | alta` e o motivo em cada tarefa, e o Alify confirma ao aprovar o plano.
- **A gravidade só sobe.** Na dúvida, é alta. Um **mapa de gravidade** por repositório lista padrões de caminho (`migrations/`, `auth/`, `.github/workflows/`, `Dockerfile`, `infra/`, `hooks/`, `skills/delegate/`...). Quando o diff de uma tarefa toca um desses caminhos, a ponte e o guard sobem a gravidade para alta sozinhos. O mapa tem um padrão global com ajuste por repositório.
- **O sistema aprende:** se a auditoria diária achar uma tarefa baixa que devia ser alta, o caso entra no mapa e no guia do `planner`.
- A gravidade substitui o campo `Risco:` (normal/alto) no cartão, na ponte e nos agentes.

## 5. Fluxo de ponta a ponta

### 5.1 Direção (atenção do Alify)
- **Demanda nova:** brainstorming (superpowers), brief, spec aprovada e plano com a gravidade de cada tarefa. O Fluxo 1 (`plan-with-proof`) entra quando há escolha de stack, infra, provedor, modelo de dados, auth ou dinheiro.
- **Uma revisão do plano**, que é onde o desenho é criticado.
  - Pacote comum: Sol em esforço alto.
  - Plano que muda o processo da casa ou traz decisão de gravidade alta difícil de reverter: **modelo alto (Astra) como revisor do plano**, com postura crítica e uma posição por ponto.
  - É a única revisão de desenho. O `verifier` do Fluxo 1 continua só conferindo fontes e contas.
- **Ajuste pequeno e óbvio** continua indo direto, como gravidade baixa.

### 5.2 Execução
- **Uma tarefa é uma branch e um PR.** Os cartões da tarefa viram commits encadeados na mesma branch, um commit por cartão, feitos pelo mesmo fornecedor, que é o dono da tarefa. Tarefas diferentes andam em paralelo.
- **WIP:** até 5 tarefas em andamento, com no máximo 2 implementações simultâneas por fornecedor. Revisões e gates rodam em paralelo.
- **Puxar, não empurrar:** o orquestrador termina antes de começar. Revisão pendente e fila de merge vêm antes de um despacho novo.
- **A onda deixa de ser lote:** ninguém espera a onda inteira, e a sessão de execução puxa a próxima tarefa pronta. O `## Status` do plano e o Linear continuam sendo a memória.
- O `docs-writer` roda antes da revisão, para que uma revisão só cubra tudo.

### 5.3 Trilha rápida (gravidade baixa)
1. Implementação, testes da tarefa e CI.
2. **Uma cruzada do outro fornecedor sobre o PR inteiro.** Se pedir mudança, a correção é feita e a mesma cruzada confere só a correção, uma vez. Se o problema persistir, a tarefa sobe para a trilha controlada.
3. Gates só se o gatilho existir, em paralelo com a cruzada: tela leva aceite e UX; manifesto leva dependências.
4. A aprovação da cruzada no HEAD é a aprovação de merge, e a fila faz o merge.
5. **`tech-lead` em auditoria diária, depois do merge.**
   - Uma chamada por dia sobre os PRs de gravidade baixa mergeados desde a última auditoria, com a lente de integração.
   - Achado vira issue de correção, também na trilha rápida. Se for grave, rollback e depois correção.
   - Roda no `start` da primeira sessão do dia, e o resumo vai para o Alify.

Caso típico: 1 revisão antes do merge, mais a parte que cabe ao PR na auditoria do dia.

### 5.4 Trilha controlada (gravidade alta)
1. Teste de aceitação que falha antes da implementação (`test-engineer`), depois implementação e CI.
2. **Cruzada do outro fornecedor**, com esforço maior, em até 2 rodadas (a 2ª incremental).
   - Em paralelo, os especialistas do gatilho: segurança sempre, aceite e UX quando há tela, dependências quando há manifesto.
   - Cada um trabalha na sua lente. Depois de uma correção, só confere o que mudou na sua lente.
3. **`tech-lead` antes do merge**, com a lente de integração e todos os pareceres em mãos.
   - Achado que sobrou depois do teto é corrigido e conferido aqui, pela reprodução e pelo diff desde a reprovação.
   - Se a correção foi feita pelo Claude e o Codex não a viu, a revisão final é do Codex (Sol em esforço alto).
   - O ciclo de cruzada nunca é reaberto.
4. A fila faz o merge, e o `release-verifier` roda depois.

Caso típico: cruzada, segurança e `tech-lead`, ou seja, 3 revisões. Pior caso: 6, antes do merge ou do `BLOCKED`.

### 5.5 Fila de merge automática
- **Um único responsável pelo merge em cada repositório: a fila**, que é um comando da ponte.
  - Ela pega o PR que cumpre as condições da sua trilha, junta com a `main` atual, roda a verificação e faz o merge com merge commit.
  - O próximo PR já pega a `main` nova.
  - Como não há rebase, a aprovação no HEAD continua valendo.
- **Conflito ou `FAIL`** devolvem a tarefa ao dono. Se a correção só resolve o conflito, basta o `integrate` passar. Se muda comportamento, a cruzada confere a correção.
- **Ordem:** prioridade do Linear, depois ordem de chegada. PR empilhado entra depois do PR de que depende, e a fila muda a base sozinha.
- **Pausa sozinha:** se a `main` quebrar ou o `release-verifier` falhar, a fila para naquele repositório e avisa.
- **Depois do merge, em cadeia:** `release-verifier`, atualização do Linear, limpeza da worktree e uma linha no resumo do dia.
- **O guard confere por gravidade.**
  - Baixa: aprovação da cruzada no HEAD e nenhum caminho de gravidade alta no diff.
  - Alta: aprovação do `tech-lead` (ou do revisor do outro fornecedor, no caso descrito em 5.4) e da segurança.
- Com uma fila só, a label `no-automerge` e o passo 11 de hoje ficam bem mais simples.

### 5.6 Depois do merge
- O `release-verifier` roda em todo repositório com deploy.
- Defeito em produção: primeiro rollback, que é o mais reversível, depois correção para frente.
- **A segurança por leva deixa de bloquear o último PR.** Ela vira uma **auditoria de segurança periódica** da `main`, semanal ou ao fim de um épico, sem bloquear nada. Critical vira hotfix. A segurança por tarefa continua bloqueando na trilha controlada.

## 6. Lentes de revisão (sem colisão)
| Quem | Pergunta que responde | O que não faz | Quando |
|---|---|---|---|
| Máquina (testes, lint, CI, `integrate`, varredura de segredos) | Funciona e junta com a `main`? | não julga nada além disso | toda tarefa |
| Revisor do plano | O desenho está certo, completo e executável? | não revisa código | uma vez por plano |
| `verifier` (Fluxo 1) | As fontes e as contas do ADR se sustentam? | não critica o desenho | Fluxo 1 |
| Cruzada | O código ou o texto cumpre o cartão e o plano, sem bug, com teste que falha quando quebra? | não rediscute o desenho nem julga a integração com o resto | toda tarefa |
| Especialistas (segurança, aceite, UX, dependências) | Cada um, a sua área | nada fora da área | por gatilho |
| `tech-lead` | Como a mudança se encaixa no sistema e na casa: integração, riscos sistêmicos, coerência | não relê linha por linha o que a cruzada aprovou | antes do merge (alta) ou na auditoria diária (baixa) |
| `release-verifier` | Subiu e funciona em produção? | não corrige nem faz rollback | depois do merge, com deploy |
| Argos (repositórios da syphraax) | Substitui o `tech-lead` nesses repositórios | não faz merge (a fila faz) | conforme a trilha |

Regra: achado fora da própria lente só entra se for Critical, marcado como "fora da lente".

## 7. Reorganização da casa
- **Gatilhos para parar de remendar** e abrir uma nova versão (brainstorming, spec, plano e revisão do plano):
  - o mesmo passo de skill ou a mesma regra mudou 3 vezes em 14 dias;
  - a revisão de uma regra de texto pediu mudança duas vezes por caso de borda;
  - um passo de skill passou de cerca de 15 linhas, ou o CLAUDE.md passou de 10 KB;
  - um agente ou o orquestrador entendeu errado a mesma regra duas vezes.
- **Uma regra, um lugar:** o princípio fica no CLAUDE.md, o como fica na skill da etapa, e nada se repete.
- Mudança na casa que mexe em revisão, merge ou guard é gravidade alta.

## 8. No dia a dia do Alify
- **Aprova a direção:** spec, plano com a gravidade de cada tarefa, mockup e o `BLOCKED` que muda a spec.
- **Recebe:** um resumo diário (o que entrou por trilha, os achados da auditoria e o que está travado) e um aviso a cada merge da trilha controlada.
- **Não cuida** de revisão nem de merge.

## 9. Medição e reversão
- **O que medir, por trilha:**
  - tempo de "pronto para revisão" até o merge (meta: baixa em até 4 h, no mesmo dia; alta em até 1 dia útil);
  - chamadas de revisão por PR;
  - espera na fila;
  - defeitos que escaparam (Critical ou Important depois do merge, atribuídos à etapa);
  - classificação errada (tarefa baixa que a auditoria diz que era alta).
- **Quando reverter:**
  - um Critical escapou na trilha rápida: a categoria dele passa para alta no mapa, com análise;
  - classificação errada acima de 10% em duas semanas: o critério do `planner` aperta;
  - auditoria diária pulada dois dias seguidos: a trilha rápida pausa.
- Piloto de quatro semanas, junto com os quatro números que já existem.

## 10. Implementação em fases
1. **Regras**, em texto, com uma revisão de fidelidade ao plano:
   - CLAUDE.md: gravidade, trilhas, lentes e reorganização;
   - skill `delegate`: fluxo por trilha;
   - `planner`: gravidade e motivo em cada tarefa;
   - `tech-lead`: modo final e modo auditoria;
   - `cross-reviewer`: lente e revisão por PR;
   - `start`: auditoria do dia e resumo;
   - `roles.json`: esforço por gravidade.

   A exceção do PR de texto (#69, #70) sai e vira um caso da trilha rápida.
2. **Código**, com TDD:
   - a ponte lê `Gravidade:` e aceita `Risco:` durante a transição;
   - mapa de gravidade;
   - cartões encadeados na mesma branch;
   - comando da fila;
   - guard por gravidade;
   - lista da auditoria diária;
   - medição por despacho e por trilha.
3. **Piloto** de quatro semanas, seguido da decisão de manter ou reverter.

## 11. Decisões em aberto (com a minha recomendação)
- **D1. `tech-lead` na trilha rápida:** auditoria diária depois do merge (recomendo), ou revisão antes de todo merge.
- **D2. Gravidade:** o `planner` propõe, o Alify confirma no plano e o mapa sobe sozinho (recomendo).
- **D3. Merge único pela fila**, com o Argos só revisando e registrando o `final-review` (recomendo). A alternativa é o Argos continuar mergeando nos repositórios dele.
- **D4. Segurança por leva** vira auditoria periódica sem bloqueio (recomendo), ou continua segurando o último PR.
- **D5. Revisor do plano:** Astra quando o plano muda o processo ou tem decisão alta difícil de reverter, com o ok do Alify registrado no pedido (recomendo). Sol em esforço alto nos outros casos.
- **D6. Unidade de trabalho:** uma tarefa vira um PR com cartões encadeados (recomendo), ou cada cartão continua sendo um PR.
- **D7. Revisão de regra de texto:** a revisão da implementação confere a fidelidade ao plano, e uma lacuna de desenho vira emenda do plano (recomendo).

## 12. Não sei
- Quantas tarefas vão cair em cada trilha. A Clinic, com 177 PRs em 14 dias, não está nestes dados, e o repositório `infra` tende a gravidade alta.
- Se uma cruzada em Sol de esforço baixo basta como única revisão antes do merge na trilha rápida.
- Se a fila feita pela ponte é melhor que a merge queue do GitHub no plano gratuito das orgs. Não conferi a disponibilidade.
- Quanto custa uma auditoria diária com muitos PRs. Talvez ela precise de um teto por chamada.
