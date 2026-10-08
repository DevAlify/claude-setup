# claude-config

Setup do Claude Code do Alify: regras da casa (`CLAUDE.md`), `settings.json`, agentes, skills e memória.
A máquina principal é o Windows. A VM só faz pull.

## Instalar na VM (Linux)

```bash
cd ~/.claude
git init -b main
git remote add origin https://github.com/syphraax/claude-config.git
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

- **Da empresa:** `memory/`, com o índice `memory/MEMORY.md` importado pelo `CLAUDE.md`. Carrega em qualquer repositório, no Windows e na VM.
- **De um projeto:** `projects/<caminho-do-projeto>/memory/` (o nome vem do caminho do projeto). Todos os projetos do Windows vão para o git. Os da VM (caminhos que começam com `-`) ficam fora.
A VM nunca faz commit nem push neste repo, só pull.
