---
name: codex-modelos-e-creditos
description: "Modelos do Codex (Astra/Sol/Luna), custo oficial por modelo, local x nuvem e como delegar pelo CLI"
metadata:
  node_type: memory
  type: reference
  originSessionId: e112c96a-2914-4bc0-b186-e17f23ffc2da
  modified: 2026-10-01T17:38:52.484Z
---

Codex (conta do Alify, créditos que renovam): CLI `codex` instalado via npm (0.159 em 01/10/2026; 0.169.0 desde 17/11/2026, testada com os modelos 6.2); o app desktop já estava logado. Decisão do Alify (01/10): Codex só pelo CLI/IDE com o Claude orquestrando; o app do ChatGPT fica só para assinatura e limites.

Modelos (17/11/2026): **gpt-6.2-astra** = o mais potente, compete com o **Fable** (não com o Opus; correção do Alify). **gpt-6.2-sol** = carro-chefe. **gpt-6-luna** = rápido/barato. Os 6.2 entraram no `roles.json` em 17/11, no lugar do `gpt-6.1-sol` e do `gpt-6-astra`. Em 14/12/2026 o Astra passou a `gpt-6.3-astra` (testado no CLI 0.177.4); o `gpt-6.2-sol` e o `gpt-6-luna` seguem os mais novos.

**Lição (17/11/2026):** modelo novo que responde `model_not_found` ("is not supported when using Codex with a ChatGPT account") pode ser só o **CLI desatualizado**, não a conta. O `gpt-6.2-sol` e o `gpt-6.2-astra` davam esse erro no CLI 0.159.3 e passaram a responder no 0.169.0. Antes de concluir que o modelo não está disponível, atualizar o CLI (`npm i -g @openai/codex@<versão>`). O app desktop e a extensão do VS Code têm binário próprio e não se atualizam com isso.

Limites oficiais, Plus, mensagens locais por 5h (learn.chatgpt.com/docs/pricing, 01/10/2026): Astra 5-45, Sol 15-160, Luna 350-3.000. Luna custa ~20x menos que Sol por token (Sol 50/2,5/250 créditos por milhão de input/cached/output; Luna 2,5/0,25/12,5). Astra é escasso: só como fallback do mockup (o padrão é o Claude Fable desde 23/11/2026) e para decisão difícil.

Local e nuvem **dividem o mesmo pote**, e tarefa na nuvem gasta mais. Por isso o Codex roda **local** e o Claude roda na nuvem dele (mesmo limite em qualquer lugar). Sites de terceiros diziam o contrário: errado.

O `config.toml` tinha `model_reasoning_effort = "high"` como padrão: era isso que comia as sessões no app.

Delegar: usar a skill `delegate` (`~/.claude/skills/delegate`): cartão → `node delegate.mjs run <card>` em background; a função no `roles.json` fixa modelo/esforço/agente; a ponte commita (a sandbox do Codex deixa o `.git` só leitura). Primeiro E2E real em 01/10/2026: Luna/low, 33 s, ~102k tokens de entrada (79k em cache), PR DevAlify/umbra-web#27. Não existe mais `codex mcp-server`; há `codex remote-control` (daemon) e `codex queue`.

Créditos do ciclo vencem em 03/10/2026.

**Limite semanal**, além do de 5h. O semanal reiniciou em 04/10/2026, e o próximo reinício é por volta de 08/10. Como a contagem funciona ainda não está claro; ver no próprio Codex (`/status` ou no painel de uso).

**Regra do Alify (04/10/2026):** o roteamento segue o normal. Se o limite de um dos lados acabar no meio do trabalho, o outro continua desenvolvendo e a revisão cruzada fica **pendente** para quando aquele lado voltar. O trabalho não para. Merge em `main` (produção) só com a revisão cruzada aprovada (desde 19/11/2026, achado Critical ou Important ainda demonstrado depois da 2ª rodada também trava o merge, para não deixar entrar em produção um defeito grave que ainda se demonstra depois das duas rodadas; ver [[feedback-reserva-revisao-codex]]).

Esta nota é da conta do Alify e não precisa ir para o `claude-config`.

Relacionado: [[pago-avisar-antes]], [[feedback-matar-processo-por-pid]], [[feedback-fonte-oficial-primeiro]].
