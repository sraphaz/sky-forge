# ADR-0013 — Provedor de pagamento

> Status: **proposta** — depende de decisão e contratação por uma pessoa · 2026-12-23

## Contexto
A venda começa no Brasil, com intenção internacional. É preciso cobrar avulso e assinatura. Hoje só existe o sandbox, atrás da interface `BillingProvider`.

## Dados consultados em 2026-12-23
Confirme no contrato: tarifas mudam e parte veio de comparadores.

| | Stripe | Asaas |
|---|---|---|
| Pix | 1,19% ([Chargeflow](https://www.chargeflow.io/payment-processors/stripe-brazil)) | R$ 1,99 por Pix recebido ([Quasa](https://quasa.io/pt/media/asaas-ou-iugu-tarifa-publicada-vence-ate-o-volume-pedir-proposta)) |
| Cartão à vista | Não confirmado em fonte oficial | R$ 0,49 + 2,99% (mesma fonte) |
| Cartão internacional | +2% (mesma fonte) | Não verificado |
| Pix Automático | Não verificado | Pela API ([Hackceleration](https://hackceleration.com/pt/labs/funcionalidades/gateway-de-pagamento-recorrente)) |
| Nota fiscal de serviço | Não verificado | Oferecida |

## Proposta
Começar pelo **Stripe**, porque um único provedor cobre Brasil e exterior. Reavaliar o Asaas se a maioria dos clientes for brasileira e pedir Pix recorrente ou nota automática.

## Consequências
- Implementar `createCheckout`, `parseWebhook` e `cancelAtPeriodEnd`; o domínio não muda.
- Antes de vender: empresa ativa, conta aprovada, nota fiscal, termos de uso e política de reembolso.

## Alternativas consideradas
Dois provedores desde o início (dobra conciliação e suporte); Mercado Pago (tarifas de assinatura não confirmadas nesta pesquisa).
