---
name: umbra-infra-segredos
description: Mapa de onde fica cada segredo e cada script de operação da infra (PC do Alify e VPS) — só caminhos, nunca valores
metadata:
  type: reference
  modified: 2026-10-02
---

Só o **caminho** de cada arquivo, para um agente saber de onde ler sem pedir o segredo no chat. O valor nunca vai para o chat, para log, para a linha de comando nem para o repo: leia do arquivo para uma variável de ambiente.

**PC do Alify (Windows, `~` = `C:\Users\alify`):**
- `~/.ssh/umbra_oracle`: chave SSH ed25519 da VPS, com ACL restrita;
- `~/.cloudflare/token`: token da API da Cloudflare, com filtro de IP só para a VPS (ou seja, do PC não funciona);
- `~/.coolify/admin-password.txt`: senha do admin `alify` do Coolify;
- `~/.coolify/coolify-server-env-backup.txt`: backup do `.env` do Coolify;
- scripts em `~/.coolify/`: `access-logs.py` e `harden-2026-09-27.py`.

**VPS (`root@2.25.248.100`):**
- `/root/.cloudflare/token`: token da Cloudflare;
- `/root/.cloudflared/tunnel.env` (600): token do túnel;
- `/root/.coolify/`:
  - `api-token`: API do Coolify, root;
  - `coolify-readonly-token`: só leitura, id 4;
  - `github-webhook-secrets.json` e `github-webhook-docs-secret`: segredos dos webhooks;
  - `resend-key`: chave da Resend;
  - `backoffice-google-oauth`: linha 1 = client ID, linha 2 = secret;
  - `backoffice-github-token`: fine-grained, vence em 1 ano (permissões que faltam: UMB-75).
- Scripts:
  - em `/root/.coolify/`: `create-apps.py`, `backoffice-part3.py`, `backoffice-part4.py`, `backoffice-ratelimit.py`, `backoffice-access-off.py`, `backoffice-redirects.py` e `painel-off.py`;
  - em `/root/.cloudflared/`: `setup-tunnel.py`, `purge-cache.py` e `panel-access.py` (painel interno atrás do Access: app, política, rota e DNS);
- `/root/secrets/iris.json` (0400): config da Íris (`group_name`, `alert_to`); a chave do Resend do alerta fica em `/root/secrets/iris-resend-key`.
- Host: `/usr/local/sbin/umbra-ops-collect`, `/etc/cron.d/umbra-ops`, `/etc/ssh/sshd_config.d/00-umbra-hardening.conf` (com backup em `/root/.coolify/00-umbra-hardening.conf.bak`).

Related: [[umbra-infra]]
