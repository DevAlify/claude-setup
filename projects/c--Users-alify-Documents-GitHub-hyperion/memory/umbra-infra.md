---
name: umbra-infra
description: Umbra/SypherWay hosting state — Hostinger KVM 4 with self-hosted Coolify (free) behind Cloudflare Tunnel; Oracle free only as lab; client infra in client accounts
metadata:
  node_type: memory
  type: project
  originSessionId: 96832b1e-4314-4cfc-aa23-ba69166b802b
  modified: 2026-09-30T07:20:04.642Z
---

- **Decisão (ADR 0003, 24/09/2026):** Hostinger VPS **KVM 4** (4 vCPU, 16 GB, 200 GB;
  R$ 59,99/mês no plano de 2 anos = R$ 1.439,76, renova a R$ 149,99) — subiu de KVM 2 por
  causa da fusão com a SypherWay (dois sites + backend depois). Datacenter Brasil,
  Ubuntu 24.04 puro. Atualizar a ADR 0003 (diz KVM 2 e
  "proposta") quando comprar.
- **VPS contratada em 25/09:** Hostinger KVM 4, `srv2009963.hstgr.cloud`, IPv4 `2.25.248.100`,
  Ubuntu 26.04.1 LTS (resolute), x86_64, 4 CPU / 15 GiB / 193 GB. **Veio em Boston (EUA)**, não no
  Brasil, e com validade 2026-10-25 (parece plano mensal) — ambos a confirmar com o Alify.
  **Estado em 25/09 (feito pelo Claude):** SSH só por chave
  (`/etc/ssh/sshd_config.d/00-umbra-hardening.conf`); UFW ativo só com 22; **regras
  ufw-docker em `/etc/ufw/after.rules` E `after6.rules`**. Sem a de IPv6, o Docker deixou 80,
  443, 8000 e 6002 abertos pelo IPv6. Teste de fora e reboot confirmam tudo fechado. Atualizações
  automáticas ativas. **Coolify 4.3.23 self-hosted instalado**; admin `alify` /
  `alify.lopes@gmail.com`, senha em `~/.coolify/admin-password.txt` no PC (o seeder exige
  símbolo na senha e falha calado sem ele); cadastro de novos usuários desligado; backup do
  `.env` em `~/.coolify/coolify-server-env-backup.txt`. Painel só por túnel SSH (portas
  8000, 6001 e 6002). Token da Cloudflare em `/root/.cloudflare/token` na VPS, com filtro
  de IP só `2.25.248.100`: usar sempre **`curl -4`** (pelo IPv6 ele é recusado).
- **Coolify Cloud:** o Alify pagou por engano e **pediu reembolso** em 25/09. Usamos o self-hosted. O Alify achou que precisava pagar US$ 5/servidor — isso
  é o Coolify **Cloud** (painel hospedado por eles). Não precisamos.
- **Tráfego:** Cloudflare Tunnel, sem portas 80/443 abertas; painel do Coolify só por túnel
  SSH. As três zonas (`umbraa.dev`, `umbraa.com.br`, `sypherway.com.br`) com DNS na Cloudflare.
- **Chave SSH do servidor:** `~/.ssh/umbra_oracle` (ed25519, sem passphrase, ACL restrita).
  Reaproveitada para a Hostinger.
- **Oracle grátis:** conta existe (tenancy `umbraa`, São Paulo), rede `umbra-vcn` criada, sem
  VM (sem capacidade ARM em 375+ tentativas). Só laboratório, nunca produção. Script de
  tentativa desligado.
- **Cloudflare API:** token em `~/.cloudflare/token` e na VPS. Foi colado no chat em 24/09; em
  25/09 ficou combinado manter com **filtro de IP** (só a VPS) em vez de rolar.
- **E-mail:** Google Workspace (1 conta paga + aliases grátis). DNS do `umbraa.dev` com MX,
  SPF, DKIM (`google._domainkey`, 2048) e DMARC `p=none` publicados em 24/09.
- **Clientes:** infraestrutura na conta do cliente (modelo de Assinatura); AWS como padrão
  na fase paga, Oracle paga como opção de custo.

- **Sites no Coolify (25/09):** servidor `9chxyrslqp6d009ykwn2kuwv` (localhost). Apps
  `umbra-web` = `zou49osjhoefwuktqjuvsbpz` (projeto Umbra) e `sypherway-web` =
  `or7qgeovjm56nykqd70nmu1t` (projeto SypherWay). Dockerfile, porta 3000, domínios `http://`
  (a Cloudflare faz o TLS; `is_force_https_enabled=false`, senão loop), healthcheck
  `/robots.txt` em **`127.0.0.1`** (com `localhost` a busybox tenta o ::1 e falha). Deploy key
  somente leitura por repo; webhook de push para
  `https://hooks.umbraa.dev/webhooks/source/github/events/manual` (segredos em
  `/root/.coolify/github-webhook-secrets.json`). Token root da API do Coolify em
  `/root/.coolify/api-token` (criado via tinker; o arquivo do PC não tem token). Scripts:
  `/root/.coolify/create-apps.py`, `/root/.cloudflared/setup-tunnel.py`.
- **NO AR desde 25/09/2026 ~20h:** https://umbraa.dev e https://sypherway.com.br; `umbraa.com.br`
  → 301 `https://umbraa.dev/pt` na borda. Túnel `umbra-vps` = `deddc948-81a3-45d7-9aa1-f9bcc65c01c7`,
  conector `cloudflare/cloudflared:2026.9.3` (versão fixada; `--network host`, token em
  `/root/.cloudflared/tunnel.env`). Rotas: sites → `localhost:80` (Traefik do Coolify);
  `hooks.umbraa.dev` só `^/webhooks/source/github/events/manual$` → `localhost:8000`, o resto 404.
  Redirects www→apex e http→https **na borda** (o do Traefik saía `http://`). TLS mínimo 1.2;
  rate limit de 5 POST/10s em `/api/contact` do umbraa.dev. DNSSEC ativado nas 3 zonas em 25/09:
  os DS dos `.com.br` ainda precisam ser cadastrados no Registro.br (key tag 2371, alg 13).
- **Deploy automático provado:** push na `main` → webhook assinado → Coolify builda e troca.
  Assinatura falsa é recusada. Na troca de contêiner, 1 de 83 sondagens falhou (<1s). Melhoria
  futura: encerramento gracioso.
- **26/09:** formulário da Umbra funcionando em produção (Resend na região sa-east-1, domínio
  `umbraa.dev` verificado; `CONTACT_TO=contato@umbraa.dev`, alias existe e recebe; chave em
  `/root/.coolify/resend-key`). Testado: envio real 200 e entregue, inválido 422, honeypot 200
  sem envio, rate limit 429 a partir do 6º POST/10s. **Cache na borda:** páginas `/pt`, `/en` e
  `/es` por 5 min (override do `s-maxage` de 1 ano do Next); `/` e a API fora. TTFB caiu de
  ~0,42s para ~0,06s. Um deploy leva até 5 min para aparecer; se precisar na hora, purgar o cache.
- **26/09 (tarde):** DNSSEC **ativo e validando** em `umbraa.com.br` e `sypherway.com.br` (o form
  do Registro.br só pede keytag + digest). `umbraa.dev` está no **Cloudflare Registrar**: o DS é
  publicado sozinho em 1–2 dias (ativado 25/09 23:03 UTC) — conferir com
  `dns.google/resolve?name=umbraa.dev&type=DS`. **Token CF fica global por decisão do Alify**
  ("é seu"); não reabrir. **Backup: só o semanal da Hostinger por decisão dele** (R2 depois).
- **Domínios:** `umbraa.dev` vence 23/09/2027 com **auto-renovação DESLIGADA** no Cloudflare
  Registrar; `umbraa.com.br` vence 22/09/2027; `sypherway.com.br` 24/09/2028 (Registro.br).
- **26/09 (noite):**
  - O Alify confirmou que `privacidade@`, `privacy@`, `security@` e `suporte@` existem no Workspace, e que o
    reembolso do Coolify Cloud chegou.
  - Para ele, a privacidade é um **termo com aceite no formulário** (feature à parte). Landing page não leva texto
    jurídico; só a página dedicada leva.
  - Favicon provisório (kits em Downloads) e Cloudflare Web Analytics (injeção na borda, CSP liberando
    `static.cloudflareinsights.com`) em PRs: cards UMB-20 e UMB-21. O script `web-analytics.py` liga o WA
    depois do deploy.
  - Monitor UMB-15: proposta de Worker + D1 + Resend, aguardando o ok.
  - Backoffice: a pasta `Documents/GitHub/backoffice` tem `CLAUDE.md` e `docs/kickoff.md`, com git local e sem
    remoto; sessão nova. Pagamentos: Asaas no Brasil e Stripe só para o exterior (comentário no UMB-16).
  - Regras globais em `~/.claude/CLAUDE.md`.
- **UMB-23 NO AR (26/09, 22h UTC):** `umbra-web#21` e `sypherway-web#5` foram mergeados com a autorização do
  Alify. O cache foi limpo com `/root/.cloudflared/purge-cache.py`, e tudo foi conferido em produção, inclusive um
  e-mail real com as 3 linhas de registro. O Alify revisa os textos e o visual depois; os screenshots estão em
  `Downloads/revisao-UMB-23`.
- **Pendente: UMB-24.** O servidor não guarda log de acesso, e as duas páginas prometem 6 meses. O script está no PC
  (`~/.coolify/access-logs.py`) e usa a API do Coolify `PUT /servers/{uuid}/proxy/configuration` mais o restart. O
  auto mode bloqueou duas vezes ("Production Deploy" / "Modify Shared Resources"), então o Alify roda, ou libera a
  permissão.
- **O agente global** `~/.claude/agents/tech-lead.md` (opus) faz a revisão final dos PRs.
- **Monitor NO AR (UMB-15, 27/09):**
  - Worker `umbra-monitor`, com cron a cada minuto, D1 `umbra-monitor` e o código em `Documents/GitHub/monitor`
    (cópia em `/root/monitor` na VPS).
  - Para o cron funcionar, foi preciso criar o subdomínio `umbraa.workers.dev` na conta. O Worker fica com
    `workers_dev = false`.
  - **Quando o Alify perguntar pelo monitor, consultar assim, na VPS** (token sempre pelo ambiente, nunca na linha de
    comando):
    ```
    cd /root/monitor && export CLOUDFLARE_API_TOKEN="$(cat /root/.cloudflare/token)" CLOUDFLARE_ACCOUNT_ID=791ff0612e898c7e937f300dee23b737 && docker run --rm --network bridge -v "$PWD":/app -w /app -e CLOUDFLARE_API_TOKEN -e CLOUDFLARE_ACCOUNT_ID node:24-alpine ./node_modules/.bin/wrangler d1 execute umbra-monitor --remote --config=wrangler.deploy.toml --json --command "SELECT ..."
    ```
    Tabelas: `checks(site, ts, ok, status, ms)` e `state(site, fails, down)`.
  - Para redeploy: `git archive` para a VPS e `bash deploy.sh`.
  - **Painel dev-ops (UMB-25)** pronto no mesmo repo (commit 83ad729, 31 testes), SEM deploy: exige Cloudflare Access (o painel responde 403 sem JWT do Access). Falta o Alify ativar o Zero Trust Free; depois preencher ACCESS_TEAM/ACCESS_AUD, descomentar a rota `painel.umbraa.dev` e rodar deploy.sh.
- **Auditoria de segurança 27/09 (UMB-26):** relatório em https://claude.ai/artifact/UbmUcaRdj81pyABx3pwGEK. 0 crítico. Pendente do Alify: 2FA na conta Cloudflare; rodar ou liberar `~/.coolify/harden-2026-09-27.py` (Traefik v3.7, fail2ban, senha no cloud-init, chmod do tunnel.env), que o auto mode bloqueou; DNSSEC do umbraa.dev; Zero Trust. O fix de injeção de cabeçalho no formulário foi mergeado (umbra-web#24).
- **Outra frente (27/09):** uma sessão na VM Linux planeja um **ERP piloto pequeno** que estão vendendo a alguns
  clientes. O escopo foi fechado lá; não é assunto desta sessão.
- **Outros PRs abertos:** `umbra-web#22` (o `docs/pendencias.md` atualizado), para o Alify revisar.
- **DNSSEC do `umbraa.dev`:** ainda sem DS em 26/09 à noite, mais de 24 h depois de ligado. Se passar de 2 dias,
  conferir no painel do Cloudflare Registrar.
- **Cards:** monitor UMB-15, backoffice UMB-16, docs UMB-17, super cérebro UMB-18, agente de suporte UMB-19 (sub
  de UMB-6), WhatsApp SHY-13, favicon UMB-20, analytics UMB-21.
Related: [[umbra-empresa]], [[pago-avisar-antes]], [[sypherway-site]]
- **27/09 (fim):**
  - Script de endurecimento rodado: Traefik 3.7.13, fail2ban, senha off no cloud-init, tunnel.env em 600.
  - SSH só com algoritmos modernos, `ClientAliveInterval 300`; backup em `/root/.coolify/00-umbra-hardening.conf.bak`.
  - DMARC com `rua=contato@` e ainda `p=none`; **em 11/10, subir para quarantine**.
  - CAA nas 3 zonas.
  - Access: equipe `morning-tooth-fb95`, app "Painel dev-ops" em `painel.umbraa.dev` (OTP por e-mail; libera alify.lopes@gmail.com e @umbraa.dev). O painel está NO AR.
  - A API do Coolify fica sem allowed_ips: o gateway do Docker quebraria os scripts.
  - Pendente: DNSSEC do umbraa.dev (os passos estão no UMB-26).
- **Backoffice Fase 1B NO AR (29/09/2026, PR DevAlify/backoffice#2):**
  - Login próprio com Google (ADR 0005), cliente OAuth Interno; credenciais em `/root/.coolify/backoffice-google-oauth` (linha 1 = ID, linha 2 = secret). O Alify testou: login OK.
  - A aplicação do Access do backoffice foi removida, e `ACCESS_*` saiu do Coolify. O Access segue só no `painel.umbraa.dev`.
  - Rate limit: a única regra grátis da zona `umbraa.dev` agora cobre `/api/contact` (POST) **e** `starts_with(path, "/api/auth/")`, com 5 requisições a cada 10 s por IP.
  - Variáveis no Coolify (app `mzojpmamcevmnhiykiso4san`): `GOOGLE_*`, `APP_URL`, `RESEND_API_KEY` e `DIGEST_FROM`.
  - Scripts em `/root/.coolify/`: `backoffice-part3.py` (variáveis), `backoffice-ratelimit.py` e `backoffice-access-off.py`.
  - Worker: sincronização a cada hora; às 07:00 avisa das tarefas e apaga as sessões vencidas; às 08:00, de segunda a sexta, envia o resumo pela Resend.
  - Pendente do Alify: reclassificar status e origem das contas que vieram da 1A. Todas ficaram `lead`/`other`, o que infla o Painel.
  - Arquitetura atualizada no repo `DevAlify/architecture-design` e no artefato, conforme [[umbra-design-arquitetura]].
- **Fase 1C NO AR em 30/09 (backoffice#3): DevOps e Docs.**
  - Coleta do host: `/usr/local/sbin/umbra-ops-collect`, pelo cron `/etc/cron.d/umbra-ops` a cada 5 min. Os logins SSH vêm do journal, porque o Ubuntu 26.04 não tem `last`.
  - Backup: `pg-backup` (cópia em `ops/host/` no repo) chama `umbra-ops-backup-mark`. O resultado fica em `/var/lib/umbra-ops`, que o worker monta como `/ops:ro`.
  - Arquivos do Docs: `/data/backoffice-files`, dono 1001, montado em `/files` no app.
  - Segredos em `/root/.coolify/`:
    - `coolify-readonly-token`: token id 4, só leitura;
    - `github-webhook-docs-secret`;
    - `backoffice-github-token`: fine-grained, **vence em 1 ano**; hoje lê só os repos públicos, falta o Alify incluir `architecture-design` e `backoffice`.
  - Scripts: `backoffice-part4.py` (variáveis de ambiente), `backoffice-redirects.py`, `painel-off.py`.
  - Redirecionamentos 301 de `docs.umbraa.dev` e `devops.umbraa.dev` para o backoffice, em Single Redirects, junto com a regra www→apex.
  - `painel.umbraa.dev` desativado (custom domain do Worker, Access e DNS). O cron do `umbra-monitor` continua.
  - O token da Cloudflare do backoffice (id …6289) ainda está sem Zone/DNS/Analytics Read.
  - Coolify, app em compose: variável nova só vale depois de **redeploy** (`POST /deploy`); o `/restart` não aplica.
