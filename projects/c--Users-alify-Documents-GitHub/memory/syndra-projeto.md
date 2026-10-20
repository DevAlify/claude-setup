---
name: syndra-projeto
description: "Syndra (nome de trabalho), plataforma agro por satélite do Alify fora da syphrax; repo, Linear, stack e hospedagem decididos em 20/10/2026"
metadata:
  node_type: memory
  type: project
  originSessionId: a7f4e222-94e2-46ed-9237-a1441ae88067
  modified: 2026-10-20T20:47:20.975Z
---

Projeto pessoal do Alify (Grupo SYNDRA, com mais duas pessoas), separado da syphrax. Nome "Syndra" é provisório (conflita com personagem do LoL); decidir depois.

- **Repo:** `umbraas/syndra` (org GitHub `umbraas`, Free, privada), clone em `Documents/GitHub/syndra`. Dossiê HEMAV e revisão cruzada em `docs/research/`. Fontes originais da HEMAV (source map) ficam só em `Documents/Codex/2026-10-19/fla/work/`, nunca no repo.
- **Linear:** workspace próprio "Umbra" (só o Alify), separado do `syphrax`. Acesso pela conexão MCP `linear-umbra` do Claude Code (o conector do claude.ai fica no `syphrax`). Não usar os times do `syphrax` para a Syndra.
- **Stack aprovada:** Next.js + shadcn + MapLibre + Auth.js; FastAPI (Python) monolito modular; Postgres+PostGIS com RLS por organização; **Redis** (pedido do Alify) com Dramatiq para fila e cache; Sentinel-2 COG via STAC aberto (AWS) + TiTiler; API sem estado para escalar atrás do Traefik.
- **Hospedagem:** começa na VPS da empresa só para desenvolver; depois VPS própria da Syndra na **Hetzner** (fallback Oracle se o cliente exigir dado no Brasil). Custo de dado/infra entra no preço ao cliente.
- **Primeiro cliente:** existe, quem conhece é outro sócio; cultura, região e requisitos pendentes. MVP = cadastro de talhões + Sentinel + índices + clima + alertas.

**Why:** o Alify quer validar com o primeiro cliente e depois escalar, sem misturar com a syphrax.
**How to apply:** trabalho da Syndra vai para o repo e o Linear acima; não seguir a infra/org da syphrax por padrão.
