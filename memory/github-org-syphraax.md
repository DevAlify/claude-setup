---
name: github-org-syphraax
description: Repositórios da empresa ficam na organização GitHub syphraax (plano free); DevAlify é admin e faz papel de tech lead/bot
metadata:
  type: reference
---

Desde 08/10/2026, os repositórios da empresa ficam na organização GitHub **syphraax**. São eles: backoffice, umbra-web, sypherway-web, umbra-plataforma, umbra-genoma, umbra-genoma-loja, umbra-genoma-empresa, umbra-conhecimento, su-brandkit, su-design-system, architecture-design e claude-config (privado). Os pessoais (devalify, Projetos, vault, krono-*) ficam na conta DevAlify.

- **Contas e papéis:** a conta **DevAlify** é admin e faz também o papel de tech lead e bot dos agentes, por decisão do Alify. Tokens de serviço dessa conta têm escopo mínimo (fine-grained, só os repositórios e as permissões necessárias). Paulo e Gustavo entram no time Engenharia, com escrita.
- **Plano free:** proteção de branch e rulesets não funcionam em repositório privado. A API responde 403, "Upgrade to GitHub Pro". Nos privados, a proteção é pelo processo (PR + revisão cruzada + CI). Se o plano virar Team, liga-se a proteção real.
- **Lição:** organização nova vem com chaves de deploy desligadas. Ao transferir, o deploy do Coolify falhou com "Repository not found" até ligar `deploy_keys_enabled_for_repositories` na organização. O Coolify usa uma chave de deploy por repositório, com o endereço `git@github.com:syphraax/<repo>.git`.
- **Webhooks de deploy:** vão para hooks.umbraa.dev e backoffice.umbraa.dev. Atualizar na migração para syphrax.dev.
