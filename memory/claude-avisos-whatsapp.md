---
name: claude-avisos-whatsapp
description: Avisos do Claude ao Alify vão para o grupo de WhatsApp "Claude - Avisos" via WAHA da VPS
metadata:
  type: reference
---

O Alify pediu (23/10/2026) para ser avisado no WhatsApp quando trabalhos terminarem, no grupo **"Claude - Avisos"** (JID `120363414256013136@g.us`), enviado pelo WAHA da VPS (sessão `default`, número pessoal dele; chave em `/root/secrets/waha-api-key`, só na VPS).

Script pronto: `C:/Users/alify/Documents/GitHub/Carreira/Ferramentas/avisar.py "texto"` (faz SSH com `~/.ssh/umbra_oracle` e chama `POST /api/sendText` localmente na VPS).

**How to apply:** ao concluir uma entrega ou precisar dele, mande um aviso curto nesse grupo. Não confundir com o grupo da Íris ("Sypher Way - Umbra"). Ver [[umbra-infra]].
