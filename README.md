# claude-config

Setup do Claude Code do Alify: regras da casa (`CLAUDE.md`), `settings.json`, agentes, skills e memória.
A máquina principal é o Windows. A VM só faz pull.

## Instalar na VM (Linux)

```bash
cd ~/.claude
git init -b main
git remote add origin https://github.com/DevAlify/claude-config.git
git fetch origin
git reset --hard origin/main      # sobrescreve só os arquivos versionados
git branch -u origin/main

claude plugin marketplace add obra/superpowers-marketplace
claude plugin install superpowers@superpowers-marketplace
claude plugin marketplace add DietrichGebert/ponytail
claude plugin install ponytail@ponytail
uv tool install graphifyy         # CLI que a skill graphify usa
```

## Atualizar

```bash
cd ~/.claude && git pull
```

## Memória

A memória fica em `projects/<caminho-do-projeto>/memory/`, e o nome dessa pasta vem do caminho do projeto no Windows.
Na VM, essas pastas são **só para leitura**, como contexto da empresa. Cada projeto da VM tem a sua própria memória, que o git ignora.
A VM nunca faz commit nem push neste repo, só pull.
