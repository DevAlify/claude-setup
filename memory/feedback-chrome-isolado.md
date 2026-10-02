---
name: feedback-chrome-isolado
description: Screenshots e testes com Chrome headless — sempre instância isolada (--user-data-dir próprio); nunca rodar chrome.exe sem ela nem matar processos do Chrome
metadata:
  node_type: memory
  type: feedback
  originSessionId: 96832b1e-4314-4cfc-aa23-ba69166b802b
  modified: 2026-09-26T14:34:19.559Z
---

Em 26/09/2026 um subagente rodou `chrome.exe --version` para achar o Chrome. O comando se conectou ao Chrome
pessoal do Alify, que estava aberto. Ao encerrar a tarefa em segundo plano, o agente derrubou **todos** os
`chrome.exe` do Alify, com as abas dele.

**Why:** o Chrome do Windows reaproveita a instância aberta quando não recebe um `--user-data-dir` próprio.
Encerrar esse processo fecha o navegador inteiro do usuário, e o trabalho não salvo se perde.

**How to apply:**
- Toda chamada de Chrome, headless ou não, leva `--user-data-dir` numa pasta temporária própria, mais
  `--headless=new`. Isso vale também para descobrir a versão: use o caminho do executável, nunca rode ele solto.
- Nunca use `TaskStop`, `taskkill` ou `kill` em processo do Chrome sem confirmar que ele pertence à instância
  isolada.
- Ponha essa regra em todo dispatch de subagente que for tirar screenshot.

Related: [[feedback-mockup-antes-front]]
