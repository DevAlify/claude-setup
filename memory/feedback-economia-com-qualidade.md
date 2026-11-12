---
name: feedback-economia-com-qualidade
description: Economizar tokens e limites sem perder qualidade; cortar só repetição, nunca as proteções que pegam erro
metadata:
  type: feedback
---

Regras de economia aprovadas pelo Alify em 08/10/2026, com a condição explícita de que a qualidade não caia.

**O que fica (são as proteções que pegam erro real):**
- TDD em toda lógica nova.
- Revisão cruzada de cada entrega pelo outro fornecedor.
- Revisão final do branch inteiro pelo fornecedor que não implementou (`tech-lead`, ou o revisor automático descrito no contexto local, quando houver) antes do merge.
- Suíte completa e build antes do merge.

**O que muda (era repetição):**
1. **Plano:** uma revisão forte do plano pelo Opus antes de construir. Não ficar em rodadas sucessivas de revisão de plano no Codex; o Codex revisa código.
2. **Pasta de trabalho:** sempre a partir da versão mais nova do branch (`git fetch` e partir do remoto). Uma pasta criada sobre plano velho já custou uma rodada inteira de correção.
3. **Paralelismo:** no máximo dois trabalhos pesados ao mesmo tempo. Suíte completa uma vez por branch, antes do merge; nas tarefas, só os testes da tarefa.
4. **Modelo por tarefa:** pesquisa e sessão de execução com Sonnet; Opus medium na sessão de decisão (spec, plano, decisões difíceis) e na revisão final de `agent/*`.
5. **Tarefas pequenas da mesma natureza:** vários cartões no mesmo PR, um commit por cartão. Até 12/11/2026 a regra era juntar num cartão só; o Alify revogou porque misturava alterações num commit e dificultava rastrear e reverter.

**Desempate:** se um corte ameaçar a qualidade, a qualidade vence.

**Why:** em 07/10/2026 houve desperdício real: 5 rodadas de revisão no plano da proposta, uma pasta de trabalho criada sobre plano velho, suítes em paralelo dando falhas falsas e os limites do Codex (5 h) e do Opus (semanal) estourados. Os erros reais daquele dia foram todos pegos por TDD, revisão cruzada e revisão final, que continuam.

**How to apply:** ao orquestrar qualquer plano, siga os itens acima. Ver [[feedback-execucao-por-subagentes]] e [[feedback-reserva-revisao-codex]].
