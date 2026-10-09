---
name: github-org-syphraax
description: Repositórios da empresa ficam na organização GitHub syphraax (plano free); DevAlify é admin e faz papel de tech lead/bot
metadata:
  type: reference
---

Desde 08/10/2026, os repositórios da empresa ficam na organização GitHub **syphraax**. São eles: backoffice, umbra-web, sypherway-web, umbra-plataforma, umbra-genoma, umbra-genoma-loja, umbra-genoma-empresa, umbra-conhecimento, su-brandkit, su-design-system, architecture-design e claude-config (privado). Os pessoais (devalify, Projetos, vault, krono-*) ficam na conta DevAlify.

- **Contas e papéis:** a conta **DevAlify** é admin e faz também o papel de tech lead e bot dos agentes, por decisão do Alify. Tokens de serviço dessa conta têm escopo mínimo (fine-grained, só os repositórios e as permissões necessárias).
- **Times:**
  - **Mestre (CTO):** admin.
  - **Sócios** (Paulo COO, Gustavo CCO): triage nos projetos e read no claude-config.
  - **Engenharia:** read, com dois subtimes com escrita, Engenharia Produto e Engenharia Sites e Sistemas.
  - Org privada, permissão base none, 2FA obrigatório.
- **Token fine-grained de serviço:** o resource owner tem de ser a org `syphraax`. Um token da conta pessoal não enxerga os repos privados da org. A permissão Checks não existe para fine-grained (só GitHub App).
- **Argos** (`syphraax/ops/pr-reviewer`, no Coolify): revisor Codex que comenta em todo PR e faz merge sozinho com travas.
  - Não faz merge de PR com a label `no-automerge`, de PR de bot (Dependabot) nem de branch `agent/*`. Esses três o Claude mergeia depois da revisão cruzada.
  - O Codex dele lê o repositório inteiro, num sandbox só de leitura e sem rede, desde 09/10 (UMB-128).
    - No host fica o perfil AppArmor `argos-runner`.
    - O perfil seccomp fica versionado em `ops/pr-reviewer/host/`.
  - Repositório sem CI, como o claude-config, para no "sem CI, merge manual": o Claude faz o merge depois do APPROVE do Argos.
- **Plano free:** proteção de branch e rulesets não funcionam em repositório privado. A API responde 403, "Upgrade to GitHub Pro". Nos privados, a proteção é pelo processo (PR + revisão cruzada + CI). Se o plano virar Team, liga-se a proteção real.
- **Lição:** organização nova vem com chaves de deploy desligadas. Ao transferir, o deploy do Coolify falhou com "Repository not found" até ligar `deploy_keys_enabled_for_repositories` na organização. O Coolify usa uma chave de deploy por repositório, com o endereço `git@github.com:syphraax/<repo>.git`.
- **Webhooks de deploy:** vão para hooks.umbraa.dev e backoffice.umbraa.dev. Atualizar na migração para syphrax.dev.
- **Lição:** código com nome de repo fixo (`DevAlify/...`) quebra em silêncio depois de uma transferência. Foi o caso da área Docs do backoffice, corrigido no #36. Depois de mover um repo, procurar o dono antigo com grep.
