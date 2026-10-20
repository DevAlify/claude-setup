---
name: linear-workspace-certo
description: Linear — empresa no workspace `syphrax` (antigo umbraa; times Umbraa e Sypher); `umbraas` é o pessoal do Alify (Solvos); `hyperionint` é o errado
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

**Atualizado em 2026-10-20:** o workspace `umbraa` foi renomeado para **`syphrax`** (empresa, times Umbraa e Sypher). O Alify criou o workspace **`Umbra`** (linear.app/umbrasi), pessoal, para o Solvos e a Syndra. `umbraas` é a organização pessoal no GitHub, não um workspace do Linear. O Claude Code acessa o `Umbra` pela conexão MCP `linear-umbra`; o conector do claude.ai fica no `syphrax`. Nada da empresa vai para o `Umbra` e nada pessoal vai para o `syphrax`. Antes de escrever, conferir em qual workspace o conector está ligado.
