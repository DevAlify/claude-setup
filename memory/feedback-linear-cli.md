---
name: feedback-linear-cli
description: Linear pelo linear-cli (schpet/linear-cli, comando `linear`) por padrão quando sai mais econômico que o conector MCP; ele também deleta e arquiva issue, o que o conector não faz
metadata:
  type: feedback
---

Para mexer no Linear, preferir o `linear` (schpet/linear-cli) quando ele resolver com menos chamadas ou menos tokens que o conector MCP: listar, criar, atualizar, comentar e, só nele, `linear issue delete` (vai para a lixeira) e `linear issue archive`. O conector MCP continua valendo quando for mais simples (ex.: busca com filtros, anexos, imagens).

**Why:** pedido do Alify em 12/11/2026: "instala esse aqui também pra poder ter a capacidade de deletar, e se for mais econômico a preferência pode ser ele".

**How to apply:** o login é por workspace com chave de API pessoal (`linear auth login`, uma vez por workspace; `--workspace <slug>` escolhe). Antes de deletar, mostrar a issue e pedir o ok. Instalação: binário da release oficial em `~/.local/bin/linear`, conferido pelo `.sha256` (ver README).
