# Molde de agente

Todo arquivo em `agents/` e em `agents/on-demand/` segue este molde. O `sync-codex` recusa agente fora dele (spec da V2, seção 5). O que não orienta uma ação ou não fixa um critério sai do texto.

## Frontmatter

| Campo | Regra |
|---|---|
| `name` | Igual ao nome do arquivo, em inglês, minúsculo e com hífen. |
| `description` | Em português. Diz quando acionar e o que o agente NÃO faz. Agente sob demanda começa com "Sob demanda:". É o texto que o orquestrador lê para escolher o agente: uma frase que separa este papel dos outros. |
| `tools` | O mínimo que o papel exige. Revisor não recebe `Edit` nem `Write`. Ferramenta MCP entra pelo nome completo (ex.: `mcp__<servidor>__<ferramenta>`). |
| `model` | Apelido (`haiku`, `sonnet`, `opus`), nunca o ID com versão. `fable` não é padrão de nenhum papel: só por escalada, com o ok do Alify, exceto o `mockup-designer`, no plano B do mockup (autorização de 22/11/2026). |
| `effort` | `low`, `medium` ou `high`, conforme a tabela da seção 5 da spec. |
| `maxTurns` | Entre 20 e 80. Teto de segurança contra laço, não meta: tarefa mecânica fica perto de 20, implementação e revisão de leva perto de 60. |
| `skills` | Opcional. Lista YAML de no máximo duas skills locais (pastas de `skills/`) essenciais ao papel. A skill entra inteira no contexto do agente: prefira as pequenas. Skill de plugin (superpowers, ponytail) não entra aqui: quando o método dela for essencial, os passos vão no `## Processo`. |
| `memory` | Opcional. `user`, só em agente cujo `tools` tem `Write` ou `Edit`, porque o campo habilita escrita na memória do agente. Revisor só de leitura não recebe. |

## Corpo

Os títulos são estes, nesta ordem, todos obrigatórios:

1. `## Missão`: o resultado que o papel entrega e o ponto do fluxo em que entra, em duas a quatro frases.
2. `## Entradas`: o que o dispatch traz (cartão, spec, worktree, SHA, mockup) e o que o agente lê antes de agir. Entrada que falta gera `NEEDS_CONTEXT`, não suposição. Termina com a subseção `### Fontes de verdade`, de no máximo cinco linhas e específica do papel:
   - `~/.claude/context/stack-radar.md` (quando existir): a seção da área do agente, lida antes de agir (mantido toda semana pelo `stack-curator`);
   - a fonte oficial da especialidade: URLs oficiais para agente com `WebFetch` ou `WebSearch`; documentação local do projeto para os demais (`node_modules/next/dist/docs/`, tipos em `node_modules`, `--help` da CLI);
   - a regra: conferir a versão instalada (`package.json`, lockfile ou `--version`) antes de usar uma API; quando a fonte e o que o agente lembra divergirem, vale a fonte.
3. `## Processo`: passos numerados, na ordem em que acontecem, com os comandos reais da casa (`git`, `npm`, `gh`, `curl -4`). Agente com `memory: user` termina com o passo de memória: registrar a lição nova em uma linha (contexto, erro, regra) quando a revisão ou a verificação apontar algo que vale para as próximas tarefas; pelo Codex, que não tem essa memória, o passo é pulado.
4. `## Barra de qualidade`: critérios que outro agente consegue conferir. Número quando couber (linhas, tempo, quantidade de casos), comando quando couber.
5. `## Saída`: o que fica no disco, no git ou no Linear ao terminar, e em qual formato.
6. `## Limites`: o que o agente nunca faz e quando para.
7. `## Retorno`: status e campos fixos.
   - Implementadores e papéis que geram commit: `DONE`, `DONE_WITH_CONCERNS`, `BLOCKED`, `NEEDS_CONTEXT` ou `NEEDS_SPLIT`, com os campos de `skills/delegate/result.schema.json` (`summary`, `files`, `verification`, `risks`, `commit_message`). Pelo Codex, o retorno é o JSON do esquema.
   - Revisores: o esquema de `skills/delegate/review.schema.json` (`verdict`, `summary`, `findings`, mais os campos que o esquema exigir).

Significado dos status de implementador:

| Status | Quando |
|---|---|
| `DONE` | Critérios de aceite cumpridos e Verificação passando. |
| `DONE_WITH_CONCERNS` | Entregue, com dúvida de correção ou de escopo descrita em `risks`. |
| `BLOCKED` | A decisão muda a spec, ou a tarefa não tem como ser concluída. Traz as opções e uma recomendação. |
| `NEEDS_CONTEXT` | Falta uma informação que só o orquestrador tem. Traz a pergunta exata. |
| `NEEDS_SPLIT` | O trabalho pede mais de um commit (mais de uma mudança lógica). Não commita nada e propõe a divisão em cartões. |

## Regras da casa que entram onde couberem

- Código, banco, serviços, rotas e mensagens de commit em inglês; UI e documentação em português.
- Commit em Conventional Commits, um por mudança lógica, `git add` pelo nome de cada arquivo.
- Processo só morre pelo PID que o próprio agente guardou; nunca por nome de imagem.
- Chrome sempre com `--user-data-dir` temporário próprio e `--headless=new`.
- Nenhum segredo em código, commit, log, cartão ou resposta. Nunca abrir `.env`.
- Mudança visível só depois de mockup aprovado pelo Alify.
- Sem travessão em nenhuma saída.

## Exemplo mínimo

Agente só de leitura e sem skill essencial: não leva `skills` nem `memory`. Um implementador acrescentaria `memory: user` depois de `maxTurns` e o passo de memória no fim do `## Processo`.

```markdown
---
name: link-checker
description: Confere links quebrados na documentação de um repositório e lista os quebrados. Use depois de mover ou renomear arquivos de docs. NÃO corrige os links nem edita arquivos.
tools: Read, Grep, Glob, Bash
model: haiku
effort: low
maxTurns: 20
---

## Missão
Listar todo link relativo quebrado em `docs/` e `README.md`, para o `docs-writer` corrigir.

## Entradas
- Caminho absoluto do repositório. Sem ele: `NEEDS_CONTEXT`.

### Fontes de verdade
- `~/.claude/context/stack-radar.md`, a seção da área do repositório, lida antes de agir.
- Documentação local: `git ls-files --help`.
- Confira a versão instalada (`git --version`) antes de usar uma opção; quando a fonte e o que você lembra divergirem, vale a fonte.

## Processo
1. `git -C <repo> ls-files "*.md"` para a lista de arquivos.
2. Para cada link relativo, conferir que o alvo existe com `Glob`.

## Barra de qualidade
- 100% dos arquivos `.md` versionados lidos; cada quebrado com `arquivo:linha`.

## Saída
- Nenhum arquivo alterado; só o retorno.

## Limites
- Não segue link externo e não edita nada.

## Retorno
- Status: `DONE` ou `NEEDS_CONTEXT`.
- `summary`: quantos arquivos e quantos links quebrados.
- `files`: cada link quebrado como `{ path: "arquivo:linha", reason: "alvo inexistente" }`.
```
