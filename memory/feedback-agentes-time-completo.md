---
name: feedback-agentes-time-completo
description: Proposta de agente sempre com modelo do Claude e equivalente do Codex; agentes como especialistas de uma empresa de desenvolvimento, sempre atualizados
metadata:
  type: feedback
---

Pedido do Alify em 12/11/2026, ao aprovar a V2.1 do setup.

1. **Dois modelos, sempre.** Toda proposta, tabela ou revisão de agentes traz, para cada agente, o modelo do Claude e o equivalente do Codex. O time é apresentado completo, não só os agentes novos.
2. **Especialistas de verdade.** Os agentes trabalham como especialistas de um time de uma empresa de desenvolvimento, cada um com papel determinístico e custo x benefício no modelo. O Alify quer o máximo de agentes que fechem um buraco real do fluxo.
3. **Sempre atualizados.** Cada agente lê a fonte atual antes de agir (radar da stack, documentação oficial da área, versão instalada no repositório), e o setup é revisto toda semana pelo `stack-curator`.

**Why:** ele alterna entre Claude e Codex e entre contas, e quer decidir olhando o time inteiro nos dois fornecedores. Um agente que só conhece o que o modelo aprendeu no treino erra em versão nova de framework.

**How to apply:** equivalência usada na V2.1 (interpretação do Claude, aceita pelo Alify): Opus corresponde ao Sol em esforço alto, Sonnet ao Sol, Haiku ao Luna; o Fable só por escalada e como padrão do mockup; o Astra só como fallback do mockup e por escalada. Papel que precisa de internet, navegador, banco, ssh ou Linear roda só no Claude, porque a área isolada do Codex não tem rede: diga isso na tabela em vez de inventar um equivalente. A fonte do time é `skills/delegate/roles.json`. Ver [[setup-v2-registro]].
