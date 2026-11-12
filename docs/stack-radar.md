# Radar da stack

Edição de 12/11/2026 (UMB-224, primeira rodada). Mantido pelo agente stack-curator, toda semana. Cada fonte foi aberta em 12/11/2026; versão "em uso" vem do `package-lock.json` (resolvida) dos repositórios locais. Siglas: BO = backoffice, SX = syphrax-web, SW = sypherway-web, HY = hyperion, MO = monitor.

## Next.js
| Repositório | Em uso | Estável atual |
|---|---|---|
| BO, SW | 16.4.0 | 16.4.6 (09/11/2026) |
| SX | 16.3.8 | 16.4.6 |
| HY | 16.3.5 | 16.4.6 |

O que muda para a casa:
- Todos os quatro estão em faixa com RCE crítico não autenticado (16.4.1 corrige `use cache` com typed arrays e o otimizador de imagem com SVG). Subir já para 16.4.6. https://github.com/vercel/next.js/releases/tag/v16.4.1 (12/11/2026)
- 16.4.5 corrige 7 avisos médios (vazamento entre usuários em `use cache`, bypass de SVG, cookie HttpOnly em rotas Edge, injeção de resposta entre clientes em self-hosted). https://github.com/vercel/next.js/releases/tag/v16.4.5 (12/11/2026)
- 16.4.2 a 16.4.6 são só backports de correção, sem item de quebra nas notas. https://github.com/vercel/next.js/releases (12/11/2026)
- SX e HY pulam de 16.3.x para 16.4: ler o anúncio antes. https://nextjs.org/blog/next-16-4 (não lido nesta rodada, ver "Não confirmado")

## React
| Repositório | Em uso | Estável atual |
|---|---|---|
| BO, SX, SW | 19.3.0 | 19.3.1 (14/10/2026) |
| HY | 19.2.8 | 19.2.9 (linha 19.2) ou 19.3.1 |

O que muda para a casa:
- Aviso crítico GHSA-xqc2-xf4c-x3h3 (RCE não autenticado em React Server Components) e GHSA-h3gv-c5rc-p453 (DoS em Server Functions) atingem 19.0.0 a 19.3.0. Corrigidos em 19.3.1 e 19.2.9. Todos os quatro repositórios estão afetados. https://github.com/facebook/react/security/advisories (12/11/2026)
- React 19.3 (09/09/2026) traz View Transitions, Fragment Refs e Trusted Types, sem item de quebra no resumo do blog. https://react.dev/blog (12/11/2026)

## Node e TypeScript
| Item | Em uso | Estável atual |
|---|---|---|
| Node (máquina local) | v24.21.0 | 24.22.3 LTS (10/11/2026); a página também marca 26.13.1 como Latest LTS |
| Node (imagens) | `node:24-alpine` em BO, SX, SW, HY (tag flutuante, versão efetiva só no build) | 24.22.3 |
| `engines` | SX e `ops/pr-reviewer`: `>=24`; os demais sem `engines` | |
| TypeScript | 5.9.3 em todos | 7.0.2 (tag de 20/08/2026; 7.0 anunciado em 08/07/2026); última 6.x: 6.0.3 |

O que muda para a casa:
- Node 24.21.0 está atrás do pacote de segurança de 11/11/2026 (7 altas, ver Segurança). Rebuild das imagens puxa 24.22.3 se o cache não segurar a camada. https://nodejs.org/en/blog/vulnerability/november-2026-security-releases (12/11/2026)
- Node 22 segue com patch (22.23.5), mas o CI do `erp-clinic-cursos` fixa 22.23.4. https://nodejs.org/en/about/previous-releases (12/11/2026)
- TypeScript 7 é o compilador nativo: `strict` e `types: []` por padrão, `moduleResolution node`, `baseUrl` e `esModuleInterop=false` viram erro, e ele não traz API (ferramentas que usam a API, como typescript-eslint, pedem `@typescript/typescript6`). Pular de 5.9 para 7 exige revisar o `tsconfig` e o lint. https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/ (12/11/2026)
- 7.1 está em beta (20/10/2026), com a API nova prevista. Sem pressa: 5.9.3 funciona hoje. https://devblogs.microsoft.com/typescript/ (12/11/2026)

## Postgres
| Item | Em uso | Estável atual |
|---|---|---|
| Servidor | não registrado em `umbra-infra.md` | 18.7, 17.12, 16.16, 15.20, 14.25 (12/11/2026) |
| Driver `pg` (BO) | 8.23.1 | não verificado |

O que muda para a casa:
- Registrar a versão do Postgres em uso na memória de infra: sem ela não dá para dizer se o aviso de hoje atinge a casa.
- Postgres 14 chega ao fim do suporte hoje, 12/11/2026. https://www.postgresql.org/support/versioning/ (12/11/2026)
- Atualização de segurança de 12/11/2026 corrige 8 CVEs (ver Segurança). https://www.postgresql.org/support/security/ (12/11/2026)

## Drizzle
| Pacote | Em uso (BO) | Estável atual |
|---|---|---|
| drizzle-orm | 0.45.4 | 0.45.4 (08/10/2026) |
| drizzle-kit | 0.31.11 | 0.31.11 (21/09/2026) |

O que muda para a casa:
- Nada a fazer: em dia. A linha 1.0 está só em release candidate (v1.0.0-rc.5, 21/10/2026), não estável. https://github.com/drizzle-team/drizzle-orm/releases (12/11/2026)

## Auth.js
| Item | Em uso (BO) | Estável atual |
|---|---|---|
| next-auth | 4.24.15 | 4.24.15 (20/07/2026); v5 segue em beta (5.0.0-beta.32) |

O que muda para a casa:
- Em dia na linha 4. O 4.24.15 corrige 3 avisos (homóglifo em e-mail, cookies de OAuth ligados ao provedor, `getToken()` com Bearer malformado). https://github.com/nextauthjs/next-auth/releases (12/11/2026)
- O `package.json` do BO lista `next-auth` e `jose`; a memória diz que o login do backoffice é próprio (jose). Conferir se `next-auth` ainda é usado.

## shadcn
| Repositório | Em uso | Estável atual |
|---|---|---|
| HY | CLI `shadcn` 4.21.0 | 4.23.0 (27/10/2026) |

O que muda para a casa:
- Changelog de setembro/2026 traz o `cn` embutido e o comando `shadcn migrate cn`; a própria página diz "Nothing breaks". https://ui.shadcn.com/docs/changelog (12/11/2026)
- AI SDK Elements está sendo descontinuado, sem urgência de migrar. https://ui.shadcn.com/docs/changelog (12/11/2026)
- HY declara também a dependência `cn` ^0.3.0: pacote npm de mesmo nome, diferente do utilitário do shadcn. Conferir se é intencional.

## Testes
| Pacote | Em uso | Estável atual |
|---|---|---|
| vitest | 5.0.3 (BO, SX, SW), 5.0.2 (MO), 5.0.1 (HY) | 5.1.0 (02/11/2026) |
| @playwright/test (BO) | 1.64.0 | 1.65.0 (05/11/2026) |

O que muda para a casa:
- GHSA-p458-7748-mcp3 (médio): o servidor do Vitest 5.0.0-beta.6 a 5.0.4 aplica errado o `server.fs.deny` e pode servir `.env`, chaves e `.git`. Corrigido em 5.0.5. Todos os cinco repositórios estão em faixa afetada. https://github.com/vitest-dev/vitest/security/advisories (12/11/2026)
- 5.1.0 acrescenta `--last-failed` e `--since-last-run`, sem item de quebra visto. https://github.com/vitest-dev/vitest/releases/tag/v5.1.0 (12/11/2026)
- Notas do Playwright 1.65 não foram lidas (ver "Não confirmado").

## Coolify e Cloudflare Tunnel
| Item | Em uso (memória de infra de 02/10/2026) | Estável atual |
|---|---|---|
| Coolify | 4.3.23 | v4.7.5 (10/11/2026) |
| cloudflared | 2026.9.3 | 2026.11.0 (12/11/2026) |
| Traefik | 3.7.13 | não verificado |

O que muda para a casa:
- Coolify 4.5.0 (quebra): tokens de API passam a exigir a capacidade `deploy` para tarefas agendadas, proxy e efeitos no servidor; sai `POST /api/v1/enable`; Compose com `scale` ou `replicas` maior que 1 é rejeitado. Os scripts da casa usam a API do Coolify. https://github.com/coollabsio/coolify/releases/tag/v4.5.0 (12/11/2026)
- 4.6.0 (quebra): todo delete pela API ou MCP exige a capacidade `delete` (ou `root`). https://github.com/coollabsio/coolify/releases/tag/v4.6.0 (12/11/2026)
- 4.7.0 (quebra): deploys de webhook enfileirados e mais antigos são cancelados por padrão quando chega um push novo; o item do Reverb `/app/` do 4.6.0 pode tocar a rota do túnel (lido só até o trecho citado). https://github.com/coollabsio/coolify/releases/tag/v4.7.0 (12/11/2026)
- 4.4.0 deixa de expor o painel do Traefik em configurações novas (reiniciar o proxy aplica) e traz dezenas de correções de injeção de comando. https://github.com/coollabsio/coolify/releases/tag/v4.4.0 (12/11/2026)
- cloudflared 2026.11.0: a nota publicada só traz checksums; não há mudança confirmada. https://github.com/cloudflare/cloudflared/releases/tag/2026.11.0 (12/11/2026)

## Docker
| Item | Em uso | Estável atual |
|---|---|---|
| Docker Engine (VPS) | não registrado | 29.9.3 (03/11/2026) |
| Imagem base | `node:24-alpine` (BO, SX, SW, HY) | ver Node |

O que muda para a casa:
- 29.9.3 corrige CVEs de CPU em parse de chave RSA, pânico em zstd e perda de regras de rede overlay criptografada após `firewalld`; 29.8.2 corrige o fallback inseguro de registry por DNS falso. Sem item de quebra listado. https://docs.docker.com/engine/release-notes/29/ (12/11/2026)
- Registrar a versão do Docker da VPS na memória de infra.

## GitHub Actions
| Item | Em uso | Atual |
|---|---|---|
| Ações (BO, SX, SW, HY, MO) | fixadas por SHA completo | runner 2.338.2 (26/10/2026) |
| `ops/.github/workflows/ci.yml` | `actions/checkout@v4` e `actions/setup-node@v4` (tag móvel) | |

O que muda para a casa:
- Em 02/12/2026 o GitHub bloqueia `pull_request_target` por padrão em repositórios públicos; os repositórios locais não usam o gatilho e o bloqueio não vale para privados. https://github.blog/changelog/2026-11-02-pull_request_target-blocked-by-default-december-2/ (12/11/2026)
- Lockfiles de workflow estão em GA desde 28/10/2026 (só o título foi lido). https://github.blog/changelog/label/actions/ (12/11/2026)
- Fixar por SHA as duas ações do `ops` para alinhar com os outros repositórios.

## Segurança
Avisos oficiais publicados que atingem as versões em uso (todos com correção disponível):

| Projeto | Aviso | Em uso atingido | Corrigido em |
|---|---|---|---|
| Next.js | RCE crítico `use cache` (GHSA-673q-mjm6-r5xr) e otimizador de imagem SVG (GHSA-2464-fhr4-w9xw); DoS em Server Actions (GHSA-p3m5-59mp-jv5r) | BO, SW 16.4.0; faixa até 16.4.0 | 16.4.1 |
| Next.js | 7 médios de cache, SVG e cookie HttpOnly (16.4.5); inclui GHSA-pc58-hwjq-p385 | todos (até 16.4.4) | 16.4.5 |
| Next.js | RCE crítico em `next/og` (GHSA-vcvr-r3jv-pc5j) | HY 16.3.5 | 16.3.6 |
| Next.js | vazamento entre parâmetros raiz (GHSA-h694-7cp9-m8p3) | só a versão 16.3.0 exata, nenhum repositório | 16.3.8 |
| React | RCE crítico em Server Components (GHSA-xqc2-xf4c-x3h3), DoS (GHSA-h3gv-c5rc-p453) | todos (19.2.8 e 19.3.0) | 19.2.9 e 19.3.1 |
| Node | 7 altas em HTTP/2, TLS e llhttp (CVE-2026-123863, -123864, -123865, -123866, -126051, -123872, -123874) | Node 24.21.0 | 24.22.3 |
| Postgres | 5 altas de execução de código (CVE-2026-120147 a -120151, CVSS 8.8) e 120153 (7.2) | versão do servidor não registrada | 18.7, 17.12, 16.16, 15.20, 14.25 |
| Vitest | GHSA-p458-7748-mcp3 (médio, `fs.deny`) | todos | 5.0.5 |
| Docker | GHSA-6jhp-7446-hf7f (alto, overlay criptografada) | versão do servidor não registrada | 29.9.3 |

Fontes (12/11/2026): https://github.com/vercel/next.js/security/advisories, https://github.com/facebook/react/security/advisories, https://nodejs.org/en/blog/vulnerability/november-2026-security-releases, https://www.postgresql.org/support/security/, https://github.com/vitest-dev/vitest/security/advisories, https://github.com/moby/moby/security/advisories.

Coolify: os avisos de julho/2026 foram corrigidos em v4.0.0-beta.474, anterior à 4.3.23 em uso. https://github.com/coollabsio/coolify/security/advisories (12/11/2026)

## IA
- Nenhum SDK de modelo (`@anthropic-ai/*`, `openai`, `ai`, `@ai-sdk/*`, `@google/genai`) nas dependências de BO, SX, SW, HY e MO. O Argos (`ops/pr-reviewer`) não tem dependências e chama as CLIs do Claude e do Codex. Verificado em 12/11/2026 nos `package.json` locais.
- Claude Code 2.1.321 (09/11/2026) tornou `claude-fable-5-2` o modelo Fable padrão. https://github.com/anthropics/claude-code/blob/main/CHANGELOG.md (12/11/2026)

## Claude Code
| Item | Em uso | Estável atual |
|---|---|---|
| Claude Code CLI | não confirmado (`claude` fora do PATH deste ambiente) | 2.1.322 (10/11/2026) |

O que muda para a casa:
- 2.1.321 corrige execução de Bash somente leitura fora do sandbox sem pedido de permissão, regras `deny` que não valiam para `cp` e `mv` em diretório, e vazamento de segredos de OAuth de MCP em redirecionamento. https://github.com/anthropics/claude-code/blob/main/CHANGELOG.md (12/11/2026)
- Avisos oficiais recentes (corrigidos até 2.1.251: corrida na ferramenta Edit; 2.1.179: bypass do SHA de plugin; 2.1.163: fuga de sandbox por worktree). Conferir a versão instalada. https://github.com/anthropics/claude-code/security/advisories (12/11/2026)
- Campos de frontmatter dos agentes (`effort`, `maxTurns`, `memory`) não foram conferidos contra https://code.claude.com/docs/en/sub-agents nesta rodada.

## Codex CLI
| Item | Em uso | Estável atual |
|---|---|---|
| codex-cli | 0.159.3 (`codex --version`) | 0.167.2 (11/11/2026) |

O que muda para a casa:
- Oito versões atrás. As notas de 0.167.x listam só recursos novos (central de agentes, setup de Vertex AI), sem quebra. https://github.com/openai/codex/releases (12/11/2026)
- As notas de 0.160 a 0.166 não foram lidas (ver "Não confirmado").

## Skills de terceiros
Só relato; nada foi atualizado.

| Skill | Origem registrada no commit | Origem tem commits novos na pasta? |
|---|---|---|
| `vercel-react-best-practices` | vercel-labs/agent-skills `skills/react-best-practices` em 1a2c79d; patch local 3d52f8f | Não. Último commit da pasta: dc8367e (14/04/2026), anterior a 1a2c79d. Em dia |
| `shadcn` | shadcn-ui/ui `skills/shadcn` em dd41d19; patch local cedf3c3 | Não. Último commit da pasta: 4233ed1 (14/10/2026), anterior a dd41d19. Em dia |
| `next-dev-loop` | vercel/next.js `skills/next-dev-loop` em f32d1ac | Não verificável: o SHA f32d1ac não existe no GitHub. Último commit da pasta: d2defa0 (04/11/2026) |
| `next-bundle-optimizer` | vercel/next.js `skills/next-bundle-optimizer` em f32d1ac | Não verificável (mesmo SHA). Último commit da pasta: 7812b03 (27/10/2026) |
| `web-design-guidelines` | commit 40cb281 não registra origem (o frontmatter cita autor vercel, versão 1.0.0) | Não verificável |
| `find-skills` | commit 7737862 (setup inicial) não registra origem | Não verificável |

Fonte (12/11/2026): `gh api repos/<dono>/<repo>/commits` e `compare`, somente leitura, e `git log` da worktree.

## Não confirmado
- Versão do Postgres em uso e do Docker Engine da VPS (não registradas em `umbra-infra.md`; a VPS não foi acessada). Sem elas, o impacto dos avisos de Postgres e Docker fica em aberto.
- Coolify 4.3.23, cloudflared 2026.9.3 e Traefik 3.7.13 vêm da memória de 02/10/2026, não de leitura ao vivo.
- Claude Code em uso: `claude --version` falhou (comando fora do PATH deste ambiente).
- Texto completo do anúncio Next.js 16.4 e dos itens de quebra entre 16.3 e 16.4.
- Notas de versão do Playwright 1.65, do Codex 0.160 a 0.166 e do cloudflared 2026.9.3 a 2026.11.0 (o corpo publicado só tem checksums).
- Datas de fim de vida do Node 22, 24 e 26 (a página oficial de EOL não traz as datas).
- Compatibilidade do Next.js 16 e do eslint-config-next com TypeScript 7.
- Campos de frontmatter dos agentes contra a doc oficial de subagentes (passo 5 do processo) e SDKs de modelo na versão atual (não há SDK em uso).
- Origem do `web-design-guidelines` e do `find-skills`; SHA f32d1ac das skills do Next.js.
- Versão efetiva do Node nas imagens (`node:24-alpine` é tag flutuante) e se `next-auth` ainda é importado no backoffice.
