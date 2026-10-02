---
name: feedback-matar-processo-por-pid
description: "Agentes só encerram os processos que eles mesmos iniciaram, pelo PID; nunca por nome de imagem (taskkill /IM node.exe)"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 761cf411-ee43-4bd5-ad77-9804a06e2252
  modified: 2026-09-30T01:14:39.901Z
---

**Regra:** subagente ou controlador só encerra os processos que ele mesmo iniciou, pelo **PID**. Na hora de iniciar, guarda o PID, ou filtra pela linha de comando. É proibido usar `taskkill /IM node.exe`, `taskkill /IM chrome.exe`, `pkill node` e qualquer outra forma de encerrar por nome.

**Why:** em 29/09/2026, um implementador rodou `taskkill /F /IM node.exe /T` para parar o próprio `next dev` e derrubou todos os Node da máquina do Alify: os servidores MCP do shadcn e os runtimes do Codex, entre outros. Antes disso, outro subagente já tinha derrubado o Chrome dele ([[feedback-chrome-isolado]]).

**How to apply:** todo brief de implementador que suba um processo (dev server, Chrome headless, worker) leva esta linha: "Stop only the processes you started, by PID (save it when you start them); never kill by image name." No PowerShell, o jeito seguro é filtrar por `CommandLine` com o caminho do repo ou do perfil temporário.
