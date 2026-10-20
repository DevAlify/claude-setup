---
name: solvos-motor-sync
description: Motor de sincronização do Solvos — plano A (fontes públicas, do zero) aprovado; plano B (engenharia reversa completa do Linear) é escolha do Alify
metadata:
  type: project
---

Aprovado em 20/10/2026: motor de sincronização próprio no estilo Linear (bootstrap local em IndexedDB, grafo reativo, fila de transações, log com syncId, grupos de sincronização, conflito por campo + Yjs no texto).

Plano A: estudar fontes públicas (wzhudev/reverse-linear-sync-engine, palestras do Tuomas Artman) e escrever do zero, sem copiar código. Plano B, por escolha do Alify, que assume o risco: engenharia reversa completa do app do Linear, nunca com a conta da umbraa.

**How to apply:** seguir o plano A; só ir para o B se o Alify pedir. Código do Linear não entra no repo nos dois casos. Ver [[solvos-projeto-pessoal]].
