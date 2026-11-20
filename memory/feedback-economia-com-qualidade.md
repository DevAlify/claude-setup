---
name: feedback-economia-com-qualidade
description: Economizar tokens e limites sem perder qualidade; cortar só repetição, nunca as proteções que pegam erro
metadata:
  type: feedback
---

Regras de economia aprovadas pelo Alify em 08/10/2026, com a condição explícita de que a qualidade não caia.

**O que fica (são as proteções que pegam erro real):**
- TDD obrigatório em dinheiro, segurança, regra de negócio e correção de bug; no resto, um teste por lógica não trivial (regra do `CLAUDE.md`).
- Revisão cruzada de cada entrega pelo outro fornecedor.
- Revisão final do branch inteiro (`tech-lead`, ou o revisor automático descrito no contexto local, quando houver) antes do merge. Exceção (decisão do Alify, 19/11/2026): PR só de texto pequeno (até 20 linhas alteradas, só arquivos `.md`, nenhum código e nenhuma regra de revisão ou merge) usa o `APPROVE` do Codex na cruzada como revisão final, como o PR de planejamento, nas condições da skill `delegate`. Na V3, o `tech-lead` decide média e alta; o simples só fica com a cruzada a partir da Fase 3.
- Suíte completa e build antes do merge.

**O que muda (era repetição):**
1. **Plano:** uma revisão geral do Codex sobre o pacote do planejamento, uma rodada, no fim da sessão de decisão (`delegate.mjs review --plan`; decisão do Alify, 18/11/2026). Nada de revisão documento por documento nem de rodadas sucessivas.
2. **Pasta de trabalho:** sempre a partir da versão mais nova do branch (`git fetch` e partir do remoto). Uma pasta criada sobre plano velho já custou uma rodada inteira de correção.
3. **Paralelismo:** no máximo duas implementações simultâneas de cada lado (V2, 12/11/2026). Suíte completa uma vez por branch, antes do merge; nas tarefas, só os testes da tarefa.
4. **Modelo por tarefa:** o agente ou o `roles.json` decide (pesquisadores de stack e infra em Opus, de risco em Sonnet); sessão de execução com Sonnet; Opus medium na sessão de decisão e na revisão final.
5. **Tarefas pequenas da mesma natureza:** vários cartões no mesmo PR, um commit por cartão. Até 12/11/2026 a regra era juntar num cartão só; o Alify revogou porque misturava alterações num commit e dificultava rastrear e reverter.

**Desempate:** se um corte ameaçar a qualidade, a qualidade vence.

**Why:** em 07/10/2026 houve desperdício real: 5 rodadas de revisão no plano da proposta, uma pasta de trabalho criada sobre plano velho, suítes em paralelo dando falhas falsas e os limites do Codex (5 h) e do Opus (semanal) estourados. Os erros reais daquele dia foram todos pegos por TDD, revisão cruzada e revisão final, que continuam.

**How to apply:** ao orquestrar qualquer plano, siga os itens acima. Ver [[feedback-execucao-por-subagentes]] e [[feedback-reserva-revisao-codex]].
