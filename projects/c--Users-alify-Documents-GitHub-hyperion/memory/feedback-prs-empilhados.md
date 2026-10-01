---
name: feedback-prs-empilhados
description: PR empilhado (base = branch de outro PR) sempre mira a main antes de o Alify mergear; nada de commit novo num PR que já foi entregue para merge
metadata:
  node_type: memory
  type: feedback
  originSessionId: e112c96a-2914-4bc0-b186-e17f23ffc2da
  modified: 2026-10-01T18:58:09.263Z
---

Nunca deixar um PR com base em outra branch de feature quando o Alify for mergear: ou o PR já mira a `main`, ou eu troco a base (`gh pr edit <n> --base main`) assim que o PR de baixo entra. E não empurrar commit novo para um PR que já entreguei para ele mergear: abrir um PR separado.

**Why:** em 01/10/2026 o claude-config #2 foi mergeado na branch do #1 em vez da `main`, e uma regra que eu empurrei no #1 depois de pedir o merge ficou de fora. O Alify teve que mergear de novo (#3). Ele cobrou: "tu tem que fazer antes".

**How to apply:** antes de passar os links para o merge, conferir a base de cada PR com `gh pr view --json baseRefName` e deixar todos mirando a `main`, na ordem certa.

**Merge (atualizado em 01/10/2026):** o Alify liberou a permissão `gh pr merge`. Depois de abrir o PR e a **revisão cruzada aprovar** (Codex revisado por subagente Claude, ou Claude revisado por `delegate.mjs review`), eu mesmo faço o merge. Sem revisão cruzada aprovada, o merge não sai.
