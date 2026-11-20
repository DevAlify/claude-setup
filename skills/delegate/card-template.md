Issue: ABC-00 https://linear.app/<workspace>/issue/ABC-00
Função: backend
Repositório: <caminho absoluto do checkout>
Base: main
Gravidade: simples | media | alta (motivo; no simples, responda: quem é afetado, como percebemos o erro, como desfazemos)
Risco: normal | alto (transição para a V3: alta = alto; simples e media = normal)
Requer: <opcional: mcp, internet, navegador, separados por vírgula; deixe vazio se não precisar>
Executor: <opcional; só "codex": roda no Codex uma função de executor Claude que tenha equivalente Codex no roles.json; vazio = roteamento normal>
Spec/plano: <caminho do arquivo aprovado, ou "nenhum" para tarefa mecânica>
Objetivo: <1 a 3 linhas>
Arquivos permitidos: <globs>
Critérios de aceite:
- <critério verificável>
Verificação: <comando exato que prova os critérios, compatível com cmd e bash; roda fora da sandbox depois do commit>
Verificação pós-deploy: <opcional; em repositório com deploy no merge: o fluxo crítico do smoke e onde provar que o commit está em produção>

Um cartão descreve uma mudança lógica e gera um commit; tarefas pequenas viram vários cartões no mesmo PR.
