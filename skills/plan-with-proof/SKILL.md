---
name: plan-with-proof
description: Use in a decision session when the request involves choosing a stack, infrastructure, provider, data model, authentication or money handling, or any decision that is hard to reverse. Runs Flow 1 (brief with load in numbers, researchers in parallel for the axes the demand has, architect ADR in MADR, independent verifier, pre-mortem, spec and atomic plan). Skip it for decisions that are easy to reverse and stay inside the house stack.
---

# Planejamento com prova (Fluxo 1)

Roda na sessão de decisão (Opus medium). O contexto mora nos arquivos da pasta de pesquisa; o chat só carrega os blocos de Retorno dos agentes.

## Quando usar
Obrigatório, e sempre com ADR, quando a demanda envolve qualquer um destes itens:
- escolha de stack (linguagem, framework, biblioteca que muda a arquitetura);
- infraestrutura ou provedor (hospedagem, banco gerenciado, fila, armazenamento, região);
- modelo de dados;
- autenticação;
- dinheiro (cobrança, pagamento, preço);
- qualquer decisão difícil de reverter.

Fora disso (decisão fácil de reverter e dentro da stack da casa), seguir o caminho curto: brainstorming, spec e plano, sem pesquisadores. Na dúvida sobre reversibilidade, perguntar ao Alify antes de despachar: o fluxo completo custa pelo menos seis chamadas de agente.

## Pastas e nomes
- `<tema>`: slug curto em inglês, por exemplo `billing-provider`. `<data>`: dia do brief, `AAAA-MM-DD`.
- Pesquisa: `docs/superpowers/research/<data>-<tema>/` (brief, um relatório por eixo, verifier, premortem).
- ADR: `docs/decisoes/<data>-<tema>.md`. Tudo no repositório da demanda.
- Modelos: `research-report.md`, `adr.md` e `premortem.md`, nesta pasta da skill.

## Passos
1. **Brief, com o Alify.** Abra o `requirements-analyst` com o pedido e o caminho de saída `docs/superpowers/research/<data>-<tema>/brief.md`. O brief é dele e sai no formato do agente (Pedido, Comportamento atual, Critérios de aceite, Carga, Fora do escopo, Perguntas em aberto); o orquestrador não escreve o brief nem usa outro formato. Leve as perguntas em aberto ao Alify e devolva as respostas ao `requirements-analyst`, que atualiza o brief. Cada linha de Carga tem número ou "estimativa do Alify: <n>"; "alto" ou "baixo" não serve. Sem número, perguntar; não despachar.
2. **Pesquisa em paralelo, só dos eixos que a demanda tem.** Numa só mensagem, uma chamada `Agent` por eixo: `stack-researcher` (linguagem, framework, biblioteca, modelo de dados, autenticação), `infra-researcher` (hospedagem, provedor, banco gerenciado, fila, armazenamento, região) e `risk-researcher`, que vai sempre que houver dado pessoal ou fornecedor novo. Eixo que a demanda não tem não é despachado. O prompt de cada uma traz só: caminho do brief, caminho de saída, data de hoje. Ler apenas o bloco de Retorno.
   - `NEEDS_CONTEXT`: responder com o Alify, atualizar o brief e redespachar só aquele pesquisador.
   - `BLOCKED` por opção paga: levar ao Alify o preço (promoção e renovação) e a alternativa gratuita; seguir só com o ok.
3. **Decisão.** Despachar `architect` (passo 3) com os caminhos do brief e da pasta e a lista dos eixos pesquisados. Saída: ADR com `Status: proposta`. Fable só por escalada, com o ok do Alify antes; sem Fable, segue em Opus.
4. **Verificação.** Despachar `verifier` em contexto novo. O prompt traz só os caminhos do ADR, dos relatórios dos eixos pesquisados e do brief: nunca o Retorno do architect, resumo ou opinião da sessão.
   - `PROVADO`: seguir.
   - `PROVADO_COM_RESSALVAS`: seguir; as ressalvas vão literalmente para a spec.
   - `REFUTADO`: ver a seção abaixo.
5. **Pre-mortem.** Despachar `architect` (passo 5) com o caminho do `verifier.md`. Os quatro cenários são obrigatórios: carga 10x, queda do provedor, orçamento cortado pela metade, mudança de requisito. `NEEDS_REVISION`: tratar como `REFUTADO`.
6. **Spec e plano.**
   - Escrever a spec em `docs/superpowers/specs/<data>-<tema>-design.md` com o ADR anexado por link, as ressalvas do verifier e o resumo do pre-mortem.
   - Levar ao Alify. Com o ok, mudar o ADR para `Status: aceita` e registrar a aprovação na spec.
   - Despachar `planner` com os caminhos da spec e do ADR. O plano sai com uma tarefa (`### Task N`, no formato do cartão) por mudança lógica e termina em `## Status`.
   - ADR, relatórios e spec entram em commit próprio (`docs: ...`), separado do plano.
   - **Pacote num PR só.** Brief, relatórios, verifier, pre-mortem, ADR, spec e plano vão juntos num PR; nenhum documento vai a revisão sozinho.
   - **Revisão geral, uma rodada.** `node ~/.claude/skills/delegate/delegate.mjs review <worktree> origin/main --plan` em background. Ela vale como revisão final desse PR: com `APPROVE`, comente no PR `final-review: APPROVE codex <sha>`, com o SHA do último commit. Nos repositórios do revisor automático descrito no contexto local, a revisão dele é essa e o Codex não é chamado. `CHANGES_REQUIRED`: corrija e rode `--previous <id>` (2ª e última rodada, incremental). Plano que muda de forma relevante depois do `APPROVE`: nova revisão `--plan` completa, sem `--previous`.
   - **Única revisão de desenho (V3).** Na implementação, a cruzada confere o PR contra o plano e não rediscute o desenho. Por exceção, a revisão do plano é do Astra, com o ok do Alify registrado no PR. A exceção vale quando o plano muda o processo da casa ou traz decisão alta difícil de reverter. Os detalhes estão na skill `delegate`, em "Revisão geral do planejamento".

## Com REFUTADO
A spec não avança. Duas rodadas de verificação no máximo:
1. Ler a tabela de Afirmações e de Contas do `verifier.md`. Afirmação refutada vinda de um relatório: redespachar só o pesquisador daquele eixo, com os ids refutados. Conta errada ou nota sem fonte: redespachar o `architect` com o caminho do `verifier.md`.
2. Rodar o `verifier` de novo, em contexto novo, com os mesmos caminhos e a lista dos ids da rodada anterior (rodada incremental: só esses ids e o que mudou no ADR).
3. Segundo `REFUTADO`: parar. Levar ao Alify o veredito, os ids refutados e as opções (aceitar com a lacuna registrada, medir antes, mudar a pergunta). Atualizar `## Status` do plano em andamento com "Travado".

## Verificação antes de encerrar
- [ ] Brief com número em toda linha de Carga.
- [ ] Um relatório por eixo despachado, cada um com Tabela de fontes e seção "Não sei".
- [ ] ADR com 3 alternativas ou mais, matriz, sensibilidade, Capacidade e Confirmação.
- [ ] Veredito `PROVADO` ou `PROVADO_COM_RESSALVAS` gravado.
- [ ] Pre-mortem com 5 causas e 4 cenários.
- [ ] Spec aprovada, ADR `aceita` e plano com `## Status`.
- [ ] Pacote num PR só, com a revisão geral aprovada (`final-review: APPROVE codex <sha>`) ou a do revisor automático.
