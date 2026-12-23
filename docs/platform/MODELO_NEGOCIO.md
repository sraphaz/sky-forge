# Modelo de negócio

Preços são **hipóteses**, em [`commercial/v3.yaml`](../../commercial/v3.yaml). Cada pedido guarda a versão comercial usada. O caminho até a venda está em [ABRIR_VENDA.md](ABRIR_VENDA.md).

| Oferta | Preço | Inclui |
|---|---:|---|
| Grátis | R$ 0 | Carta, perfil, raio-x de projetos públicos, rankings |
| Uma análise | R$ 20 por projeto | Análise completa de qualquer tamanho e plano para o Cursor |
| Mensal | R$ 30 por mês | 3 análises, no mesmo projeto ou em projetos diferentes |

O plano Equipe (R$ 299) continua no sistema, fora da página de preços; aparece só para quem criou uma organização. O desconto de avulsa para assinatura saiu da oferta.

## Custo por análise

IA com `claude-sonnet-5-6` (US$ 2 por milhão de tokens de entrada e US$ 10 de saída, [claude.com/pricing](https://claude.com/pricing), 2026-12-23), 7 agentes, câmbio hipotético de R$ 5,50. A saída inclui o raciocínio do modelo.

| Código do projeto | Uma passada | Teto com retentativa |
|---|---:|---:|
| até 250 KB | R$ 2,46 | R$ 4,93 |
| até 1,5 MB | R$ 3,58 | R$ 7,16 |
| até 6 MB | R$ 5,01 | R$ 10,01 |
| até 40 MB | R$ 6,93 | R$ 13,86 |

São tetos calculados, não gasto medido: nenhuma chamada real foi feita.

O que sobra depois da IA e de uma tarifa de cartão de 3,99% mais R$ 0,39, antes de impostos e hospedagem:

| Oferta | Projeto de até 1,5 MB, uma passada | O mesmo, no teto | Projeto de até 40 MB, no teto |
|---|---:|---:|---:|
| Uma análise, R$ 20 | R$ 15 | R$ 12 | R$ 5 |
| Mensal, R$ 30, com as 3 usadas | R$ 18 | R$ 7 | prejuízo de R$ 13 |

Três análises é o limite que cabe em R$ 30. Com cinco, projetos de até 1,5 MB já dariam prejuízo no teto.

## O que se vende

Diagnóstico e acompanhamento. Reconhecimento não está à venda (ADR-0011).

## Hipóteses a testar, na ordem

1. Alguém paga R$ 20 por um diagnóstico? Venda à mão para as primeiras 10 pessoas, sem plataforma.
2. O relatório muda o que a pessoa faz? Sinal: segunda análise em commit diferente.
3. Equipes compram visão de portfólio ou recorrência?

## Licença

O código da plataforma está em um repositório público com licença MIT: qualquer pessoa pode hospedar uma cópia. O método SKY já previa "régua aberta, execução comercial". Mover `apps/platform` para um repositório privado é uma decisão a tomar **antes** de incorporar a branch.
