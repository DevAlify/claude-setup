---
name: feedback-auth-padrao
description: Padrão de autenticação nos projetos — Auth.js na versão estável mais recente; exceção do backoffice (login próprio com jose)
metadata:
  node_type: memory
  type: feedback
  originSessionId: 761cf411-ee43-4bd5-ad77-9804a06e2252
  modified: 2026-09-28T06:45:38.943Z
---

Nos sistemas que desenvolvemos (produtos e projetos de clientes), o padrão de autenticação é o **Auth.js (NextAuth) na versão estável mais recente**. Sempre conferir a versão e a compatibilidade com o Next em uso antes de adotar.

Exceção registrada: o backoffice interno (syphraax/backoffice) usa login próprio com Google (OAuth + PKCE, verificação com `jose`, sessões em `app.sessions`), porque já tinha usuários, papéis e auditoria próprios — decidido em 28/09/2026 (ADR 0005 do backoffice).

**Why:** o Alify definiu como padrão da casa ao aprovar a exceção do backoffice.

**How to apply:** em projeto novo que precise de login, propor Auth.js estável como primeira opção; fugir disso só com motivo concreto, registrado em ADR. Relacionado: [[feedback-codigo-em-ingles]].
