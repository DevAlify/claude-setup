---
name: umbra-escala-internacional
description: Alify plans to sell Umbra software products internationally, not only BR services — this shapes backend, data residency and hosting decisions, not the marketing site
metadata:
  type: project
---

Em 2026-09-22 o Alify disse que está começando a pensar em **escalar software
(produtos) para o mercado internacional**, não só no Brasil. É diferente do que
já estava decidido: o estúdio de serviços bilíngue (BR + exterior) com o site
institucional em PT/EN.

**Why:** vender produto de software fora do Brasil muda a camada de backend e
de dados, não o site. O site já aguenta tráfego global (Cloudflare na borda,
pt/en). O que muda é o que ainda não existe: onde vivem o backend e o banco de
um produto, e sob qual regime de dados.

**How to apply:**
- Não rearquitetar o site por causa disso — ele já serve.
- Quando o primeiro produto for definido, decidir ANTES de construir:
  residência de dados (GDPR para cliente EU, LGPD, leis estaduais dos EUA),
  multi-região ou região única, faturamento e impostos internacionais.
- Os sites rodam na Hostinger (Coolify + Cloudflare Tunnel, ver [[umbra-infra]]).
  Produto internacional em produção pede outra base: AWS é o padrão da fase paga
  (ADR 0003). Oracle Always Free é só laboratório.
- Nomear repositórios para múltiplos produtos (`umbra-web`, `umbra-api`, um por
  produto) para não colidir.

Related: [[umbra-empresa]]
