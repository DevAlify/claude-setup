---
name: feedback-retorno-garantido-dos-agentes
description: "Agente despachado tem de devolver retorno visível; retorno vazio, falha ou parada nunca passa em silêncio; avisar o Alify quando os agentes concluírem"
metadata:
  node_type: memory
  type: feedback
  originSessionId: dcae9e65-029e-47fd-a9be-77648b014ef3
  modified: 2026-11-16T13:40:00.000Z
---

Todo despacho de agente (Agent, Workflow, ponte do Codex) precisa de retorno garantido e visível para o orquestrador e para o Alify. Não pode existir pedido sem visibilidade do que aconteceu com ele.

**Why:** em 13/11/2026, numa rodada de revisão por workflow, três pesquisadores bateram no teto de passos e voltaram vazios. O roteiro do workflow pulou duas trilhas sem avisar, e o problema só apareceu quando o Alify perguntou como estavam as coisas. Palavras dele, no mesmo dia: "Eles precisam ter um hook e garantir o retorno das comunicações com você, viu! Não pode ter coisa perdida onde só pede mas não tem visibilidade." E: "Me avisa quando os agentes concluírem."

**How to apply:**
- Em roteiro de workflow, conferir o retorno de cada `agent()`: vazio ou sem linha de Status dispara `log()` na hora e uma nova tentativa com escopo menor. Trilha pulada nunca é silenciosa.
- Em toda rodada longa, armar um vigia (ferramenta Monitor sobre o `journal.jsonl` do workflow): uma linha por agente que termina, alerta em retorno vazio e em parada sem atividade.
- Pedir a cada agente que grave o arquivo de saída cedo e complete depois, e manter o escopo de pesquisa pequeno (poucas perguntas por agente).
- Avisar o Alify quando a rodada terminar, dizendo o que saiu, o que falhou e o que foi refeito.
- O hook `hooks/agent-return.mjs` (aprovado pelo Alify em 13/11/2026, feito em 16/11/2026) registra o início e o fim de cada subagente e segura, uma vez, o agente da casa que tenta parar sem o bloco Retorno. Ele não cobre agente cortado pelo limite de turnos: num teste real, em uma execução, o evento de fim não disparou nesse caso. Também não foi testado com agente de Workflow nem em segundo plano. Nesses casos continuam valendo as guardas acima.
