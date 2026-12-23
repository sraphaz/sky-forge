# Modelo de negócio

Preços são **hipóteses**, em [`commercial/v1.yaml`](../../commercial/v1.yaml). Cada pedido guarda a versão comercial usada.

| Oferta | Preço | Inclui |
|---|---:|---|
| Index Free | R$ 0 | Perfil, análise inicial, rankings, níveis e conquistas |
| Assessment avulso | R$ 49 a R$ 99 | Uma análise profunda de um repositório |
| Builder | R$ 79 por mês | 60 créditos, 10 repositórios privados, histórico |
| Teams | R$ 299 por mês | 260 créditos, 15 pessoas, portfólio, recorrência |

## Custo por análise

Teto de IA com `claude-sonnet-5-6` (US$ 2 por milhão de tokens de entrada e US$ 10 de saída, [claude.com/pricing](https://claude.com/pricing), 2026-12-23), 7 agentes, câmbio hipotético de R$ 5,50.

| Classe | Código | Créditos | Avulsa | Uma passada | Teto com retentativa |
|---|---|---:|---:|---:|---:|
| S | até 250 KB | 6 | R$ 49 | US$ 0,27 (R$ 1,50) | US$ 0,55 (R$ 3,00) |
| M | até 1,5 MB | 12 | R$ 69 | US$ 0,48 (R$ 2,62) | US$ 0,95 (R$ 5,24) |
| L | até 6 MB | 22 | R$ 89 | US$ 0,74 (R$ 4,04) | US$ 1,47 (R$ 8,09) |
| XL | até 40 MB | 40 | R$ 99 | US$ 1,05 (R$ 5,78) | US$ 2,10 (R$ 11,55) |

A análise inicial não usa IA. Os valores são tetos calculados, não gasto medido: nenhuma chamada real foi feita. Se todos os 60 créditos do Builder forem para a classe S, são 10 análises e até R$ 30 de IA. O teto por crédito cai nas classes maiores, então esse é o pior caso.

Fora da conta: tarifa de pagamento, impostos, hospedagem, suporte e revisão de contestações.

## O que se vende

Diagnóstico e acompanhamento. Reconhecimento não está à venda (ADR-0011).

## Hipóteses a testar, na ordem

1. Alguém paga R$ 49 por um diagnóstico? Teste com 10 pessoas antes de abrir assinatura.
2. O relatório muda o que a pessoa faz? Sinal: segunda análise em commit diferente.
3. Equipes compram visão de portfólio ou recorrência?

## Licença

O código da plataforma está em um repositório público com licença MIT: qualquer pessoa pode hospedar uma cópia. O método SKY já previa "régua aberta, execução comercial". Mover `apps/platform` para um repositório privado é uma decisão a tomar **antes** de incorporar a branch.
