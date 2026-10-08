---
name: umbra-design-arquitetura
description: "Onde vivem o design system, o brand kit e o desenho de arquitetura da Umbra, e a regra de manter a arquitetura atualizada a partir de dois artefatos"
metadata:
  node_type: memory
  type: reference
  originSessionId: 761cf411-ee43-4bd5-ad77-9804a06e2252
  modified: 2026-09-29T18:40:54.137Z
---

Fontes oficiais da Umbra (conta GitHub DevAlify):
- **Design system:** https://github.com/syphraax/su-design-system. Consultar antes de qualquer UI nova, junto com o mockup aprovado ([[feedback-mockup-antes-front]]).
- **Brand kit:** https://github.com/syphraax/su-brandkit. Cores, logo, tipografia e voz da empresa.
- **Arquitetura:** https://github.com/syphraax/architecture-design, com o desenho da arquitetura conforme os artefatos.

**Regra (pedida pelo Alify em 2026-09-29):** manter a arquitetura sempre atualizada. Toda mudança de arquitetura, como serviço novo, infra, integração ou fluxo de dados, atualiza o repo architecture-design usando estes dois artefatos como base:
- https://claude.ai/artifact/C2J4CRNF7XmCqYMd644Nz1
- https://claude.ai/artifact/Fu4DKwxCbTbL72FbtcekDn

**Why:** o desenho da arquitetura é a diretriz da empresa. Se ele fica desatualizado, deixa de valer.

**How to apply:** ao fechar um trabalho que mude a arquitetura (por exemplo, o deploy da Fase 1B do backoffice), ler os dois artefatos com `Artifact` action read, atualizar o que mudou e fazer commit no architecture-design. Ver também [[umbra-infra]].
