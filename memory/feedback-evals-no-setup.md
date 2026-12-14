---
name: feedback-evals-no-setup
description: "Toda melhoria no setup passa por eval: agentes têm teste e nota, cobrindo o harness inteiro"
metadata:
  type: feedback
---

O Alify quer um controle permanente de evals no setup: a cada melhoria (agente, skill, hook, ponte, modelo, regra), os agentes têm testes e notas, para a qualidade não cair sem ninguém ver. O alvo é a engenharia de harness inteira, não só os prompts dos agentes.

**Why:** troca de modelo, skill de terceiros atualizada ou regra nova mudam o comportamento dos agentes, e hoje nada mede isso (pedido de 14/12/2026).

**How to apply:** enquanto o sistema de evals não existir, avisar no PR do setup que a mudança entrou sem nota. Depois de existir, mudança no harness só entra com o resultado do eval comparado ao anterior.
