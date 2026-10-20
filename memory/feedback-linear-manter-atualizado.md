---
name: feedback-linear-manter-atualizado
description: O Linear (workspace syphrax, antigo umbraa) é a fonte da fila de trabalho e deve ser mantido atualizado pelo Claude daqui pra frente
metadata:
  node_type: memory
  type: feedback
  originSessionId: e112c96a-2914-4bc0-b186-e17f23ffc2da
  modified: 2026-10-01T04:36:24.136Z
---

A partir de 01/10/2026, o Linear é a fonte da fila de trabalho dos agentes e o Claude deve mantê-lo em dia: ao começar, concluir ou descobrir que uma issue não bate com a realidade do código, atualizar o status, comentar ou criar a issue.

**Why:** o Alify sente que parte das issues está fora de sincronia com a realidade e quer que o Linear passe a refletir o estado real, já que o router vai ler a fila dele.

**How to apply:** na dúvida, conferir com o código e corrigir a issue (avisando o Alify do que mudou). Usar o workspace certo: [[linear-workspace-certo]].
