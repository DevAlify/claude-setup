---
name: umbra-infra
description: Estado atual da infraestrutura da Umbra e da SypherWay — VPS Hostinger com Coolify self-hosted atrás do Cloudflare Tunnel, apps no ar, borda, e-mail, domínios, monitor e backoffice
metadata:
  type: project
  modified: 2026-10-02
---

Estado em 02/10/2026. Pendências não ficam aqui: estão no Linear (workspace syphrax). Onde ficam segredos e scripts: [[umbra-infra-segredos]].

**VPS:** Hostinger KVM 4, `srv2009963.hstgr.cloud`, IPv4 `2.25.248.100`, Ubuntu 26.04.1, 4 vCPU / 15 GiB / 193 GB. Veio em Boston, não no Brasil, e o plano real está a confirmar (UMB-74).
- SSH só por chave e com algoritmos modernos. UFW libera só a 22, com regras ufw-docker em `after.rules` **e** `after6.rules` (sem a de IPv6 o Docker abre portas pelo IPv6).
- Atualizações automáticas, fail2ban e Traefik 3.7.13.

**Coolify 4.3.23 self-hosted** (o Coolify Cloud não é usado; o pagamento por engano foi reembolsado). O painel abre em **coolify.syphrax.dev**, atrás do Cloudflare Access (login Google, só alify@umbraa.dev; desde 10/10), e o cadastro de usuários está desligado. No túnel: `/app/` → 6001 (tempo real), `/terminal/ws` → 6002 e o resto → 8000. O túnel SSH continua como reserva.
- Apps: servidor `9chxyrslqp6d009ykwn2kuwv`; `umbra-web` = `zou49osjhoefwuktqjuvsbpz`; `sypherway-web` = `or7qgeovjm56nykqd70nmu1t`; backoffice (compose) = `mzojpmamcevmnhiykiso4san`.
- Dockerfile na porta 3000, com domínios em `http://`: a Cloudflare faz o TLS, e `is_force_https_enabled=false` evita loop. O healthcheck é `/robots.txt` em `127.0.0.1` (com `localhost` a busybox tenta o ::1 e falha).
- Deploy: push na `main` → webhook assinado em `hooks.umbraa.dev` → build. Cada repo tem deploy key somente leitura.
- App em compose: variável nova só vale depois de um **redeploy** (`POST /deploy`); o `/restart` não aplica.
- A API do Coolify fica sem `allowed_ips`, porque o gateway do Docker quebraria os scripts.

**Cloudflare:**
- Túnel `umbra-vps` (`deddc948-81a3-45d7-9aa1-f9bcc65c01c7`), com `cloudflared` 2026.9.3 fixado e `--network host`. Os sites vão para `localhost:80` (Traefik); `hooks.umbraa.dev` só aceita a rota do webhook, o resto é 404.
- Na borda: www→apex, http→https, TLS 1.2 mínimo, CAA nas 3 zonas e DNSSEC.
- Single Redirects: `docs.umbraa.dev` e `devops.umbraa.dev` vão para o backoffice.
- Rate limit (a única regra grátis da zona): POST em `/api/contact` e `/api/auth/*`, 5 por 10 s por IP.
- Cache de `/pt`, `/en` e `/es` por 5 min; `/` e a API ficam fora. Um deploy leva até 5 min para aparecer; para ver na hora, purgar o cache.
- O Web Analytics é injetado na borda, e a CSP libera `static.cloudflareinsights.com`.
- O token da API tem filtro de IP (só a VPS): chamar sempre com `curl -4`. Ele fica global por decisão do Alify; não reabrir.
- Access: equipe `morning-tooth-fb95`. O IdP Google reaproveita o cliente OAuth do backoffice (redirect `https://morning-tooth-fb95.cloudflareaccess.com/cdn-cgi/access/callback`). Se o segredo do Google mudar, atualizar também no Access. Apps: `waha.syphrax.dev` e `coolify.syphrax.dev`, com a política "Somente Alify". Painel interno novo segue o mesmo padrão via `/root/.cloudflared/panel-access.py`, que cria o app e a política **antes** da rota no túnel e do DNS. O `painel.umbraa.dev` foi desativado, e o devops agora vive no backoffice.

**E-mail:** Google Workspace, com 1 conta paga e aliases grátis (`contato@`, `privacidade@`, `privacy@`, `security@`, `suporte@`). MX, SPF, DKIM (2048) e DMARC `p=none` publicados (subir para quarantine: UMB-73). O formulário envia pela Resend na região sa-east-1, com `CONTACT_TO=contato@umbraa.dev`.

**Domínios:**
- `umbraa.dev`: Cloudflare Registrar, vence 23/09/2027, **auto-renovação desligada**;
- `umbraa.com.br`: Registro.br, vence 22/09/2027, faz 301 para `/pt`;
- `sypherway.com.br`: Registro.br, vence 24/09/2028.

**Monitor (UMB-15):** Worker `umbra-monitor` com cron por minuto e D1 `umbra-monitor` (tabelas `checks(site, ts, ok, status, ms)` e `state(site, fails, down)`). O código fica em `Documents/GitHub/monitor` e em `/root/monitor` na VPS; o redeploy é `git archive` para a VPS e `bash deploy.sh`. Para consultar, rodar na VPS, com o token pelo ambiente e nunca na linha de comando:
```
cd /root/monitor && export CLOUDFLARE_API_TOKEN="$(cat /root/.cloudflare/token)" CLOUDFLARE_ACCOUNT_ID=791ff0612e898c7e937f300dee23b737 && docker run --rm --network bridge -v "$PWD":/app -w /app -e CLOUDFLARE_API_TOKEN -e CLOUDFLARE_ACCOUNT_ID node:24-alpine ./node_modules/.bin/wrangler d1 execute umbra-monitor --remote --config=wrangler.deploy.toml --json --command "SELECT ..."
```

**Backoffice no ar** (Fases 1B e 1C, syphraax/backoffice):
- Login próprio com Google (ADR 0005).
- Worker: sincroniza a cada hora; às 07:00 avisa das tarefas e limpa as sessões vencidas; às 08:00 (seg–sex) manda o resumo pela Resend.
- DevOps: o coletor `umbra-ops-collect` roda pelo cron a cada 5 min, e os logins SSH vêm do journal (o Ubuntu 26.04 não tem `last`). O resultado fica em `/var/lib/umbra-ops`, que o worker monta como `/ops:ro`.
- Docs: os arquivos ficam em `/data/backoffice-files` (dono 1001), montado em `/files`.

**Backup:** VPS + Google Drive, via rclone e criptografado (UMB-27), mais o snapshot semanal da Hostinger. Sem R2. Ver [[backoffice-docs-devops-storage]].

**Ops (08/10/2026):** repo `syphraax/ops`, projeto Ops no Coolify.
- **Argos** (`pr-reviewer`, app `l5lpwnxedorbodi2oepfnv2o`): é o revisor de PRs. Ver [[github-org-syphraax]].
- **WAHA** (serviço `4ia0tokmqlfqsy7l00tzhr5x`, engine GOWS): roda em `127.0.0.1:3010`. O painel abre em **waha.syphrax.dev** (Access, só alify@umbraa.dev), com um segundo login: `admin` e a senha.
  - A chave da API e a senha do painel ficam em /root/secrets. O Core aceita uma sessão só (`default`).
  - Desde 10/10 a sessão usa o **número pessoal do Alify**: `WHATSAPP_DOWNLOAD_MEDIA=false` e nenhum webhook.
  - O GOWS devolve os grupos com `Name` e `JID`, não `subject` e `id`. O `?exclude=participants` tira os telefones da lista.
- **Íris** (`ops/iris`): CLI Python instalada em /opt/iris, com o link /usr/local/bin/iris.
  - Envia **só** para o grupo "Sypher Way - Umbra" (com hífen), dentro da comunidade "Sypher Way | Umbra". A comunidade e o grupo de avisos dela usam o nome com "|". O casamento é exato e único: com 0 ou 2+ grupos, não envia nada e manda um e-mail para alify@umbraa.dev, no máximo 1 a cada 24 h.
  - Comandos: `iris send`, `iris report diario|semanal`, `iris groups`, `iris check`.
  - A config fica em /root/secrets/iris.json (0400), com destinos numa lista fixa.
  - O cron roda em UTC (a VPS está em Etc/UTC), às 11:00 de seg a sex e às 20:00 na sexta.
  - Os reports vêm de `GET /api/reports/whatsapp`, com o token `REPORTS_TOKEN`.
- **Lição:** `git archive` no Windows converte para CRLF por causa do autocrlf. Para mandar arquivos à VPS, usar `git -c core.autocrlf=false archive`.
- **Lição:** o token da Cloudflare só aceita IPv4. Script Python na VPS precisa forçar `AF_INET` (o `urllib` tenta IPv6 e recebe "Authentication error").
- **Lição (Coolify):** o `docker compose` roda dentro de um container auxiliar do Coolify.
  - Um caminho de arquivo do host no compose não existe lá, como `seccomp=/root/...` e qualquer arquivo lido pelo cliente compose. Esse arquivo tem que vir do checkout do repositório, com caminho relativo.
  - O que o daemon resolve funciona com recurso do host, como `apparmor=<perfil>` e bind mounts.
  - Foi isso que derrubou o Argos por cerca de 20 minutos em 09/10.
- **site syphrax.dev:** app `ntaq2dcud8dxr16tlpp7jgdh` no projeto syphrax do Coolify.
  - umbraa.dev, sypherway.com.br e umbraa.com.br redirecionam (301) para ele desde 09/10. O script é `/root/.cloudflared/redirect-syphrax.py`.
  - umbra-web e sypherway-web ficam como fallback.
  - O monitor checa só syphrax.dev.
- **E-mails:** o Workspace tem só alify@, contato@, financeiro@, gustavo@ e paulo@ (corte de custo em 09/10). Os públicos (privacidade, segurança e suporte) vão para contato@. Os remetentes de sistema (site@, backoffice@, comercial@) não precisam de caixa.

**Domínio syphrax.dev:** zona no padrão de borda, Resend verificada (sa-east-1) e alias no Workspace com MX, SPF, DKIM e DMARC. O site e a migração estão na UMB-124. A Cloudflare bloqueia com 403 o User-Agent padrão do Python-urllib, então script em Python que chama os nossos domínios manda um User-Agent próprio.

**Clientes:** a infraestrutura fica na conta do cliente. A empresa não hospeda nem mantém projetos de clientes: desenvolve na infraestrutura deles, e a cobrança segue esse modelo (decisão confirmada pelo Alify em 07/10/2026). Por isso o DevOps do backoffice monitora só a nossa VPS. Aviso de site de cliente fora do ar, se vier, é outro mecanismo. AWS é o padrão da fase paga, e a Oracle paga é opção de custo. A conta Oracle grátis (tenancy `umbraa`) é só laboratório.

**Auto mode:** o classificador bloqueia ações de produção ("Production Deploy", "Modify Shared Resources"). Nesse caso, o Alify roda o script ou libera a permissão.

Related: [[umbra-empresa]], [[pago-avisar-antes]], [[sypherway-site]], [[umbra-design-arquitetura]]
