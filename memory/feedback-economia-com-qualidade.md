---
name: feedback-economia-com-qualidade
description: Economizar tokens e limites sem perder qualidade; V4 deixa execução no Codex, orquestração e uma revisão por PR no Claude, com fallback e paralelismo definidos
metadata:
  type: feedback
---

Regras de economia aprovadas pelo Alify em 08/10/2026, com a condição explícita de que a qualidade não caia.

**O que fica (são as proteções que pegam erro real):**
- TDD obrigatório em dinheiro, segurança, regra de negócio e correção de bug; no resto, um teste por lógica não trivial (regra do `CLAUDE.md`).
- Uma revisão por PR, do fornecedor que não executou (o Claude no código do Codex, o Codex no do Claude), com teto pelo nível e as assinaturas da skill `delegate`. Depois do teto, quem confere a correção é o fornecedor oposto ao autor dela.
- Exceção do PR só de texto pequeno, sem código nem regra de revisão ou merge: o `APPROVE` do Codex na cruzada vale como final nas condições completas da skill `delegate`.
- Suíte completa e build antes do merge.

**O que muda (era repetição):**
1. **Plano:** uma revisão geral do Codex sobre o pacote do planejamento, uma rodada, no fim da sessão de decisão (`delegate.mjs review --plan`; decisão do Alify, 18/11/2026). Nada de revisão documento por documento nem de rodadas sucessivas.
2. **Pasta de trabalho:** sempre a partir da versão mais nova do branch (`git fetch` e partir do remoto). Uma pasta criada sobre plano velho já custou uma rodada inteira de correção.
3. **Paralelismo V4:** até 5 tarefas em andamento, Codex até 5 execuções simultâneas e Claude até 2 no fallback. Suíte completa uma vez por branch, antes do merge; nas tarefas, só os testes da tarefa.
4. **Modelo por tarefa:** o agente ou o `roles.json` decide (pesquisadores de stack e infra em Opus, de risco em Sonnet); sessão de execução com Sonnet; Opus medium na sessão de decisão e na revisão final.
5. **Tarefas pequenas da mesma natureza:** vários cartões no mesmo PR, um commit por cartão. Até 12/11/2026 a regra era juntar num cartão só; o Alify revogou porque misturava alterações num commit e dificultava rastrear e reverter.

**Desempate:** se um corte ameaçar a qualidade, a qualidade vence.

**Why:** em 07/10/2026 houve desperdício real: 5 rodadas de revisão no plano da proposta, uma pasta de trabalho criada sobre plano velho, suítes em paralelo dando falhas falsas e os limites do Codex (5 h) e do Opus (semanal) estourados. Os erros reais daquele dia foram todos pegos por TDD, revisão cruzada e revisão final, que continuam.

**How to apply:** ao orquestrar qualquer plano, siga os itens acima. Ver [[feedback-execucao-por-subagentes]] e [[feedback-reserva-revisao-codex]].
