# Linha de base: tempo por PR (GitHub, 05 a 19/11/2026)

Método: PRs mergeados entre 05 e 19/11/2026 (`gh search prs --merged`) nas orgs DevAlify, syphraax e clinic-cursos. Para cada PR, o tempo vai do primeiro commit (o mais antigo em `pulls/<n>/commits`) até o merge. O tempo da abertura do PR até o merge é mostrado à parte. Os dados da Clinic incluem o trabalho feito na máquina Linux.

| Grupo | PRs | 1º commit → merge, mediana | 1º commit → merge, p90 | Abertura → merge, mediana | Abertura → merge, p90 |
|---|---:|---:|---:|---:|---:|
| syphrax e DevAlify | 60 | 1,1 h | 12 h | 0,4 h | 10,9 h |
| Clinic | 177 | 0,2 h | 7,4 h | 0,1 h | 2,2 h |

Por repositório (1º commit → merge):

| Repositório | PRs | Mediana | p90 |
|---|---:|---:|---:|
| claude-setup | 33 | 0,7 h | 2,6 h |
| umbra-genoma-loja | 17 | 9,4 h | 31,5 h |
| claude-context | 6 | 0,1 h | 1,6 h |
| infra (Clinic) | 107 | 0,2 h | 3,8 h |
| erp-clinic-cursos | 53 | 0,1 h | 20,8 h |
| erp-clinic | 6 | 1,2 h | 70,4 h |
| editorial-setup | 5 | 5,1 h | 16,6 h |

Distribuição (1º commit → merge): syphrax e DevAlify com 30 PRs em até 1 h, 16 de 1 a 4 h, 11 de 4 a 24 h e 3 acima de 24 h; Clinic com 139, 14, 18 e 6.

Leitura:
- Dentro de um PR, a mediana já é curta.
- O que pesa é a cauda (um em cada dez PRs leva de meio dia a três dias) e a quantidade de PRs por entrega.
- Fica de fora o tempo entre um PR e o próximo da mesma entrega, que o GitHub não mostra. O tempo por pedido vem do Linear e ainda não foi medido.
