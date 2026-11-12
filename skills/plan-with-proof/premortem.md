# Pre-mortem: <tema>

Data: <AAAA-MM-DD>. Autor: architect (<modelo>). ADR: `docs/decisoes/<AAAA-MM-DD>-<tema>.md`. Veredito do verifier: <PROVADO | PROVADO_COM_RESSALVAS>.

Premissa: daqui a 6 meses, a decisão do ADR deu errado. Por quê?

## Causas (pelo menos 5)
| # | Causa | Probabilidade (baixa, média, alta) | Impacto (baixo, médio, alto) | Sinal de alerta (o que medir) | Mitigação | Fonte |
|---|---|---|---|---|---|---|
| 1 | | | | | | |
| 2 | | | | | | |
| 3 | | | | | | |
| 4 | | | | | | |
| 5 | | | | | | |

## Cenários obrigatórios
Cada resposta cita `[Fn]` de um relatório ou vai para "Não sei".

### 1. Carga 10 vezes maior
- Primeiro limite que estoura: <componente, valor, limite publicado> [Fn]
- Próximo degrau e custo mensal em promoção e renovação: <...> [Fn]
- A escolha aguenta sem novo ADR? <sim ou não, e por quê>

### 2. Queda do provedor
- O que para: <...>
- RTO esperado: <n> e plano B: <...>
- O que já está pronto para o plano B (backup, imagem, DNS): <...>

### 3. Orçamento cortado pela metade
- Custo atual na renovação: R$ <n>/mês. Teto novo: R$ <n>/mês.
- Alternativa que ainda passa em todos os "musts": <alternativa ou "nenhuma"> [Fn]

### 4. Mudança de requisito
- Novo país (dados de cliente fora do Brasil): <aguenta ou vira ADR novo>
- Dado sensível: <aguenta ou vira ADR novo>
- Tempo real (conexões longas): <aguenta ou vira ADR novo>

## Resultado
- A escolha passa nos quatro cenários? <sim | não: cenário e "must" reprovado>
- Mudanças no ADR: <nenhuma | ADR volta para proposta, motivo>

## Não sei
| Pergunta | Como resolver |
|---|---|
