---
name: handoff
description: Escreve o documento de passagem da sessão atual para a próxima sessão continuar o trabalho. Use no fim de uma sessão de decisão ou de execução, pelo comando /handoff.
argument-hint: "Para que a próxima sessão vai servir?"
disable-model-invocation: true
---

# Passagem de sessão

Adaptada de `mattpocock/skills@handoff`; o aviso de copyright e a licença MIT do original estão em `LICENSE`, nesta pasta.

Escreva um documento de passagem que resuma a conversa atual, para um agente novo continuar o trabalho sem o chat.

- **Onde salvar:** `~/.local/state/handoffs/<AAAA-MM-DD>-<HHMM>-<assunto-em-kebab>.md` (no Windows, `%LOCALAPPDATA%\handoffs\`). Nunca em `/tmp` (some no reinício), em pasta compartilhada como `/var/tmp`, nem dentro do repositório.
- **Só o dono lê:** crie a pasta com `mkdir -p -m 700` e o arquivo com permissão `600` (`umask 077` antes de gravar).
- **Nunca sobrescreva:** se o arquivo já existir, acrescente um sufixo (`-2`, `-3`) ao nome.
- **Não duplique** o que já está em spec, plano, ADR, issue, commit ou diff: cite o caminho ou a URL. O estado do plano continua no `## Status` dele e no Linear; atualize os dois antes e aponte para eles.
- **Conteúdo, nesta ordem:** objetivo da próxima sessão; estado atual (feito, em andamento, travado); decisões tomadas nesta conversa que ainda não estão em arquivo, com o porquê; próximo passo exato; armadilhas encontradas; seção "Skills sugeridas", com as skills que a próxima sessão deve carregar.
- **Remova segredos e dados pessoais** (tokens, senhas, chaves, CPF, telefone, e-mail de terceiros).
- Se o usuário passou argumentos, eles descrevem o foco da próxima sessão: ajuste o documento a esse foco.

Ao terminar, responda com o caminho completo do arquivo e a frase para abrir a próxima sessão: `leia <caminho> e continue`.
