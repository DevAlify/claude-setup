---
name: backoffice-docs-devops-storage
description: "Decisões de 29/09 sobre o docs (área do backoffice em docs.umbraa.dev), o devops como seção, arquivos no disco da VPS e backup no Drive"
metadata:
  node_type: memory
  type: project
  originSessionId: 761cf411-ee43-4bd5-ad77-9804a06e2252
  modified: 2026-09-29T23:36:39.308Z
---

O Alify decidiu em 2026-09-29:

- **Docs:** é uma área do próprio backoffice, servida também em `docs.umbraa.dev` (mesmo app, roteado pelo host), atrás do mesmo login Google @umbraa.dev e da matriz de permissões. Tem cinco seções:
  1. Arquitetura, sincronizada do repo `architecture-design`, que vira privado;
  2. Marca, um mini-drive do brand kit com pastas, prévia, download e upload;
  3. Design system, a página viva do `su-design-system`;
  4. Documentação técnica, com specs, ADRs e runbooks em Markdown;
  5. Contratos, só os modelos. Contrato assinado é dado de negócio e entra na Fase 3, ligado ao cliente.
- **DevOps:** o painel de devops deve virar uma "seção", no exemplo dele `devops.umbraa.dev`. Hoje o painel roda como Worker em `painel.umbraa.dev`, atrás do Access. Ele deve mostrar o indicador de disco da VPS.
- **Arquivos:** ficam no disco da VPS (200 GB). Quando encher, uma tarefa futura define um servidor de arquivos.
- **Backup:**
  - Destino: VPS mais o Drive do Workspace, via rclone e criptografado. O snapshot semanal da Hostinger continua.
  - Não usar R2 agora: exige cartão cadastrado.
  - O Drive pode guardar também backup das aplicações e dos documentos; o armazenamento do Drive cresce sob demanda.
  - A maior preocupação dele são os **bancos**.

**Why:** reaproveitar o login e a identidade visual do backoffice sai de graça e é mais seguro que montar SSO entre sistemas. Evitar cartão sem necessidade segue a regra [[pago-avisar-antes]].

**How to apply:** o backup UMB-27 segue a ADR 0004 com o R2 trocado pela VPS. O docs e o devops passam por brainstorming, spec e mockup antes de qualquer código. Ver também [[umbra-infra]] e [[umbra-design-arquitetura]].
