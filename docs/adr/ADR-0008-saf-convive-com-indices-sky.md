# ADR-0008 — O SAF convive com os Índices SKY

> Status: aceita · 2026-12-23

## Contexto
O repositório já tem uma régua aberta (SPI, HCE, GAP, CWB, UXD, MPI) para **propostas** em fase de intake. A plataforma precisa avaliar **repositórios existentes**.

## Decisão
Criar o Skyforge Assessment Framework como metodologia separada, em `methodology/saf/`. As duas compartilham princípios (evidência antes de nota, versão declarada, intenção diferente de impacto) e não compartilham número. Nenhuma tela converte uma na outra.

## Consequências
- (+) Scores SKY anteriores continuam válidos; a governança do método SKY §6 é respeitada.
- (+) Cada régua evolui no seu ritmo.
- (−) Dois vocabulários para explicar. A interface da plataforma mostra só o SAF.

## Alternativas consideradas
Estender os índices SKY a código (mudaria o significado de scores publicados); substituir os índices SKY (apagaria funcionalidade existente).
