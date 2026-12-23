# ADR-0011 — Pagar não influencia reconhecimento

> Status: aceita · 2026-12-23

## Contexto
Rankings, níveis e conquistas perdem o sentido se a análise paga render mais pontos. Uma análise profunda encontra mais evidência, então usá-la favoreceria assinantes mesmo sem intenção.

## Decisão
Ranking, XP e conquistas leem **somente** a análise inicial, gratuita e igual para todos. A regra é imposta em três pontos: o carregador recusa metodologia com critério profundo em ranking, `themeScore` rejeita análise profunda e `xpEvents` devolve vazio. Um teste compara o estado antes e depois de assinar.

## Consequências
- (+) Promessa verificável por qualquer pessoa.
- (−) Critérios que dependem de leitura do código ficam fora dos rankings.
- (−) A assinatura precisa se vender pelo diagnóstico, não por status.

## Alternativas consideradas
Permitir ambas com selo (a vantagem continuaria); exigir análise paga para ranking (exclui quem não pode pagar).
