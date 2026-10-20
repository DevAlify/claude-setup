---
name: recolocacao-2026-09
description: "Alify foi desligado da GE Finance em 09/2026 e está em busca de emprego; fonte única dos CVs, manuais e fatos verificados ficam em Carreira/Recolocacao_2026-09"
metadata: 
  node_type: memory
  type: project
  originSessionId: d8dd472b-4c39-4586-94e3-0ebe56f48425
  modified: 2026-09-17T19:19:18.980Z
---

Alify foi desligado da GE Finance (Gestão Ecommerce) em setembro de 2026 e busca recolocação rápida (Engenharia de IA, Software, Dados, Coordenação de TI).

- A cópia local do `ge-finance` foi apagada em 16/09/2026, com autorização dele. Nunca fazer push, PR ou qualquer ação no GitHub `gestaoecommerce`.
- Em 27/09/2026 foram removidos da máquina os restos da GE: a VPN (`~/GeFinance/alify.ovpn`), a chave SSH corporativa (`id_ed25519`, alify@gestaoecommerce.com.br) e os registros de projeto `ge-finance` do Claude e do Codex. O `gh` só tem a DevAlify.
- Fonte única dos CVs: `Carreira/Recolocacao_2026-09/gerar_cvs.py` (gera DOCX e PDF de 14 CVs — 7 trilhas em português e inglês: mestre, IA, software, backend, frontend, dados e coordenação — e verifica ATS; rodar com `uv run --no-project --with python-docx --with pypdf --with pywin32 gerar_cvs.py`). Todo texto existe em pt e en com a mesma chave, e o script falha se faltar uma tradução. Na mesma pasta: auditoria, manuais da Gupy e do LinkedIn, guia de entrevistas e plano do GitHub.
- Fatos confirmados por ele em 17/09/2026: na GE, "Analista de Sustentação Sênior (Software)" formalizado (08/2025-06/2026) e depois "Engenheiro de IA" (07/2026-09/2026); WTEAM foi contrato freelance com Java/Spring no backend e React/Tailwind/Vite no frontend; pós Java Elite (UNIPDS) interrompida; certificado "JavaScript" da Udemy é o curso Full Stack de 240h.

**Why:** a auditoria de 16/09/2026 encontrou afirmações falsas ou sem lastro em CVs gerados por IA: Krono com "assinantes pagantes" (não há nenhum), advisory lock "no fluxo de assinatura" (é no fechamento diário), percentuais da Arcólor (50/80/40/50%), WTEAM "Pleno", pós "concluída" e Krono "2025" (o primeiro commit é de 05/2026).

**How to apply:** ao mexer em CV, LinkedIn, Gupy ou carta, partir do `gerar_cvs.py` e não reintroduzir essas afirmações. Pendentes: mês de saída da WTEAM (maio ou junho de 2025; usado junho) e nível de inglês (ele vai fazer o EF SET depois; usado B2).
