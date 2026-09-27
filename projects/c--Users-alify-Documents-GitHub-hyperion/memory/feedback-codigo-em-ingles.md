---
name: feedback-codigo-em-ingles
description: "Padrão de desenvolvimento — código, banco, serviços e rotas sempre em inglês; UI e docs em português"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 761cf411-ee43-4bd5-ad77-9804a06e2252
  modified: 2026-09-27T21:12:20.426Z
---

Código, nomes de tabelas/colunas, serviços (contêineres, workers), rotas e funções sempre em inglês. A interface para o usuário e a documentação ficam em português.

**Why:** o Alify definiu como padrão de desenvolvimento durante o design do backoffice (27/09/2026).

**How to apply:** ao propor modelo de dados, nomes de serviço ou funções, já escrever em inglês (ex.: `accounts`, `deals`, `can(user, module, action)`), mesmo quando a conversa é em português. Relacionado: [[umbra-infra]].
