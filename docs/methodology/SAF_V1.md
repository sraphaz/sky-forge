# Skyforge Assessment Framework v1.0.0

Fonte da verdade: [`methodology/saf/v1.0.0.yaml`](../../methodology/saf/v1.0.0.yaml). Este texto explica as decisões. Estado: **provisória**.

## Objeto

Avalia projeto, prática, decisão e evidência em **um commit**. Não avalia valor humano, moral, espiritual ou político, nem autoria humana ou por IA.

O SAF não substitui os Índices SKY. SKY mede a intenção de uma proposta; SAF mede o que um repositório demonstra. As notas não se convertem (ADR-0008).

## Estados de um critério

`scored` (0 a 4), `not_applicable` ou `insufficient_evidence`. O terceiro nunca vira zero. Nota zero exige ausência **constatada**, e a evidência registra o que foi procurado.

## Fórmula

```
nota(d)       = 100 × Σ peso·(nota/4) / Σ peso         sobre critérios pontuados de d
cobertura(d)  = Σ peso pontuado / Σ peso aplicável
cobertura     = Σ W(d)·cobertura(d) / Σ W(d)           sobre dimensões aplicáveis
índice        = Σ W(d)·cobertura(d)·nota(d) / Σ W(d)·cobertura(d)
faixa         = [índice·cobertura, índice·cobertura + 100·(1 − cobertura)]
```

A dimensão pesa na proporção do que foi avaliado nela; uma dimensão com um único critério medido não vale por uma inteira. A faixa mostra onde o índice ficaria se tudo o que falta fosse 0 ou 4.

O índice só é publicado quando: a análise é profunda, a cobertura é de 70% ou mais e cada dimensão essencial (A, B, C, E) tem ao menos 50%.

## Confiança

Alta, média ou baixa descreve a força da evidência: medição direta, sinal indireto ou declaração do próprio projeto. **Não é probabilidade.** Só poderá ser lida assim depois de validação empírica.

## Avaliação semântica

Usada em 4 critérios puros (A7, B6, C6, G5) e 8 híbridos. O modelo devolve nota, justificativa e citações. O motor confere cada citação no arquivo; sem citação válida, sem nota. Em critério híbrido, o modelo move o resultado medido no máximo um nível para baixo ou dois para cima.

## Regras cruzadas

- Promessa sem implementação (E3 ≤ 1) limita propósito a 2 e alegações de impacto a 1.
- Credencial exposta (C1 = 0) limita proteção de dados a 1.
- Resultado sem evidência é descartado.

## Impacto

Três colunas que nunca se misturam: **declarado**, **potencial** e **demonstrado**. Estrelas e downloads não entram em critério algum. Participação externa indica uso, não efeito.

## Rankings

Doze temas, por tipo e estágio de projeto. Usam só a análise inicial, gratuita e igual para todos. O carregador recusa uma metodologia que inclua critério pago em ranking. "Inovação" está fechado: não há critério calibrado.

## Limites conhecidos

- Os sinais reconhecem convenções comuns em português e inglês. Boa prática fora delas pode não ser vista.
- Acoplamento só é calculado para JavaScript, TypeScript e Python.
- Vulnerabilidades: lockfiles npm e pnpm, e `requirements` com versão exata.
- O histórico do Git não é lido. Não há cobertura de linhas, consumo de energia nem emissões, porque o código não é executado.

## Mudar a metodologia

Copie o arquivo para `vX.Y.Z.yaml`, altere, rode os testes e registre o motivo. O banco guarda o hash de cada versão e recusa uma versão publicada que tenha mudado. Comparações só usam resultados da mesma versão.
