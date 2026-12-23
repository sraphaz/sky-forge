# Modelo de negócio

Preços são **hipóteses**, em [`commercial/v2.yaml`](../../commercial/v2.yaml). Cada pedido guarda a versão comercial usada. O caminho até a venda está em [ABRIR_VENDA.md](ABRIR_VENDA.md).

| Oferta | Preço | Inclui |
|---|---:|---|
| Grátis | R$ 0 | Carta, perfil, raio-x de projetos públicos com as três primeiras melhorias, rankings |
| Uma análise | R$ 49 (projeto muito grande, R$ 99) | Análise completa de um projeto e plano para o Cursor |
| Pro | R$ 79 por mês | 5 análises, 10 projetos privados, evolução |
| Equipe | R$ 299 por mês | 20 análises, 15 pessoas, 50 projetos privados, recorrência |

Quem compra uma análise e assina o Pro em até 7 dias abate até R$ 49 no primeiro mês, uma vez.

O raio-x não usa IA e não tem custo relevante por uso. Por isso fica livre em projetos públicos, com limite diário só contra abuso.

## Custo por análise

Teto de IA com `claude-sonnet-5-6` (US$ 2 por milhão de tokens de entrada e US$ 10 de saída, [claude.com/pricing](https://claude.com/pricing), 2026-12-23), 7 agentes, câmbio hipotético de R$ 5,50. O teto de saída inclui o raciocínio do modelo, que não pode ser desligado.

| Classe | Código | Análises | Avulsa | Uma passada | Teto com retentativa |
|---|---|---:|---:|---:|---:|
| S | até 250 KB | 1 | R$ 49 | R$ 2,46 | R$ 4,93 |
| M | até 1,5 MB | 1 | R$ 49 | R$ 3,58 | R$ 7,16 |
| L | até 6 MB | 2 | R$ 99 | R$ 5,01 | R$ 10,01 |
| XL | até 40 MB | 2 | R$ 99 | R$ 6,93 | R$ 13,86 |

São tetos calculados, não gasto medido: nenhuma chamada real foi feita.

Sobra no pior caso (todo o saldo usado em projetos da classe M, sempre com retentativa), depois da IA e de uma tarifa de cartão de 3,99% mais R$ 0,39:

| Oferta | Sobra |
|---|---:|
| Uma análise | R$ 39 |
| Pro | R$ 40 |
| Equipe | R$ 144 |

Nessa conta, R$ 5 mil por mês pedem cerca de 126 assinantes do Pro. Fora dela: impostos, hospedagem, suporte e contestações.

## O que se vende

Diagnóstico e acompanhamento. Reconhecimento não está à venda (ADR-0011).

## Hipóteses a testar, na ordem

1. Alguém paga R$ 49 por um diagnóstico? Teste com 10 pessoas antes de abrir assinatura.
2. O relatório muda o que a pessoa faz? Sinal: segunda análise em commit diferente.
3. Equipes compram visão de portfólio ou recorrência?

## Licença

O código da plataforma está em um repositório público com licença MIT: qualquer pessoa pode hospedar uma cópia. O método SKY já previa "régua aberta, execução comercial". Mover `apps/platform` para um repositório privado é uma decisão a tomar **antes** de incorporar a branch.
