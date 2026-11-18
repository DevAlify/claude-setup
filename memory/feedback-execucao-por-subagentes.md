---
name: feedback-execucao-por-subagentes
description: "Ao executar um plano, sempre subagent-driven-development (subagentes + revisor), sem perguntar inline vs subagente"
metadata:
  node_type: memory
  type: feedback
  originSessionId: e112c96a-2914-4bc0-b186-e17f23ffc2da
  modified: 2026-10-01T16:27:04.035Z
---

Ao terminar um plano, executar sempre por subagentes (superpowers:subagent-driven-development), com um revisor depois. Não oferecer a escolha "inline vs subagentes".

**Why:** o Alify disse que prefere sempre subagentes e depois um revisor (01/10/2026).

**How to apply:** depois do plano aprovado e da revisão geral do Codex, a execução abre em chat novo, em Sonnet, com a skill `start`, e segue o subagent-driven-development com as regras da seção "Superpowers dentro da casa" do `CLAUDE.md`: a revisão cruzada do outro fornecedor é o revisor de cada tarefa, nunca abaixo de sonnet ([[codex-modelos-e-creditos]]).
