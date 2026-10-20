---
name: linear-workspace-certo
description: Linear — the right workspace is `syphrax` (formerly `umbraa`) (teams Umbraa and Sypher); `hyperionint` is the wrong one; check before creating issues
metadata:
  node_type: memory
  type: feedback
  originSessionId: 96832b1e-4314-4cfc-aa23-ba69166b802b
  modified: 2026-09-25T19:33:55.271Z
---

Em 2026-09-25 criei um card (HYP-8) no workspace **`hyperionint`**, time "Hyperion
Intelligence", achando que era o board da Umbra. **Era o workspace errado**: o Alify usa
outro workspace e pediu para apagar o card com urgência. A integração do Linear não apaga
cards; esvaziei o conteúdo, cancelei, e ele apagou pelo app.

**Why:** o conector do claude.ai estava ligado a outra conta ou workspace, e um card com
detalhes da empresa foi parar num lugar onde não devia estar.

**How to apply:** antes de criar ou editar qualquer coisa no Linear, rodar `list_teams` e
**confirmar com o Alify** que o workspace e o time estão certos. Se aparecer `hyperionint`,
parar: é o workspace errado. Vale o mesmo cuidado para outros conectores (Gmail, Drive,
Resend, Railway, Vercel) antes de escrever neles. Related: [[umbra-empresa]]

**Corrigido em 2026-09-25:** o Alify reconectou; o workspace certo é **`umbraa`**, com os times
**Umbraa** (board da Umbra) e **Sypher**. O card do e-mail da SypherWay virou UMB-5.

**Renomeado em 2026-10-20:** o workspace `umbraa` passou a se chamar **`syphrax`** (URL linear.app/syphrax), com os mesmos times. O workspace **`Umbra`** é pessoal do Alify (projeto Syndra) e é acessado pela conexão MCP `linear-umbra`, não pelo conector do claude.ai. Ver [[syndra-projeto]].
