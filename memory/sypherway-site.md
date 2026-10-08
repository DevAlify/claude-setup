---
name: sypherway-site
description: "Site da Sypher Way: repo syphraax/sypherway-web (privado) em Documents/GitHub/sypherway-web; pt/en/es, WhatsApp + formulário; design do eclipse (Terra azul = Sypher, lua quente = Umbra)"
metadata:
  type: project
---

Papéis (fundador, 2026-09-24): **Umbra = sustentação** (constrói sites, sistemas,
agentes de IA); **Sypher Way = camada de frente** (publicidade e captação de leads).
A Sypher vende serviço próprio (tráfego pago Meta/Google, criativos, redes sociais,
atendimento de leads no WhatsApp) **e** revende a Umbra, mas **nunca constrói nada**.

Repo: `syphraax/sypherway-web` (privado), pasta `Documents/GitHub/sypherway-web`,
criado 2026-09-24 com a infra do hyperion (Next 16, CI, Penumbra, Dockerfile,
headers, proxy.ts). Entrevista registrada no `PRODUCT.md` de lá.

Decisões da entrevista: nome no texto **"Sypher Way"** (duas palavras; wordmark
"sypher way."); idiomas **pt (padrão/x-default, Brasil primeiro), en, es**; CTA
**WhatsApp + formulário**; domínio `sypherway.com.br`; público amplo (PME local,
profissionais liberais, e-commerce, B2B). Fluxo: PRODUCT.md → mockup HTML
(impeccable) → aprovação → porte.

Tokens do eclipse (dados pelo fundador): fundo `#020107`, superfície `#040711`,
névoa `#1c2b46`; atmosfera `#011d44 #004298 #1173e6 #54a8fb #8ac6f4`; lua
`#9f7d67 #fee7d2 #fffbf6` só no endosso da Umbra; texto `#e0e4ef`, secundário
`#7c94b1`. Botão em `#004298` (9,4:1). Azul só na Sypher.

Em aberto: número do WhatsApp, CNPJ/controlador da Sypher, destino do formulário,
quais pixels e qual consentimento, host, qual logo vale (kit fundido `#42A8F2` em
Downloads/umbra-sypher-way vs lockup "sypher way. | umbra").

Higgsfield (2026-09-25): conta da empresa no plano Plus (workspace bb8cb892…, ~1.010 créditos na compra;
a conta antiga 99aa460a… tem 0 e o conector já ficou preso nela, então conferir `balance` e `list_workspaces`
antes de gerar). O fundador quer sobra de crédito para o desenvolvimento: avisar o custo antes de lotes grandes.
Custos medidos: gpt_image_2_5 medium 1k = 0,5; medium 2k 16:9 = 1; high 2k = 2,75; MiniMax H3 2K 8 s = 16.
Chapas do mockup geradas (Terra, 4 anúncios fictícios, lua) com prompt embutido; prompts em
`sypherway-web/.impeccable/mocks/assets/PROMPTS.md`, originais em `assets/raw/`.

Funil (2026-09-25): parte 1 = landing de atração (jornada da Terra descendo e eclipse Terra/Lua no fim,
com a captação); parte 2 = página de detalhes para leitura (serviços da Sypher + produtos da Umbra com
pacotes e prazos do site da Umbra, captação contextual). Mockups em `.impeccable/mocks/landing.html` e
`detalhes.html`; `no-ar.html` é a versão anterior. Copy rica aprovada como modelo; ajustes o fundador pede depois.

Construído (2026-09-25, pushado na main a pedido do fundador): landing = jornada three.js em 6 atos
(`src/components/journey/scene.ts` + `journey.tsx`), texturas NASA em `public/cosmos`; página sobre em
`/pt/sobre`, `/en/about`, `/es/acerca` com todo o detalhe. Formulário não guarda nada: monta a mensagem
e abre o WhatsApp (número via NEXT_PUBLIC_WHATSAPP, ainda pendente). DESIGN.md escrito. Fundador autorizou
commitar e pushar direto na main neste projeto.

**Why:** anúncio implica pixel e cookie; a Umbra não tem, a Sypher precisa de
consentimento LGPD antes de qualquer pixel carregar.

**How to apply:** não copiar componente nem visual da Umbra; rodar o agente
`legal` do hyperion antes de publicar; copy passa pelo humanizer, sem travessão.
Related: [[umbra-empresa]], [[umbra-infra]], [[pago-avisar-antes]]
