# ADR-0010 — SQLite e fila no mesmo processo

> Status: aceita, com gatilho de revisão · 2026-12-23

## Contexto
O produto ainda não tem usuários. Banco gerenciado, fila externa e cache separado custariam operação antes de haver receita. O domínio exige transação entre fila, créditos e cobrança.

## Decisão
SQLite pelo módulo nativo do Node e trabalhador no processo web, com fila em tabela, concessão com prazo e retomada. Todo acesso passa por `src/server/db.ts`.

## Consequências
- (+) Reservar crédito e criar execução é uma transação só.
- (+) Backup é copiar um arquivo.
- (−) Uma instância por banco. Duas instâncias duplicariam o trabalhador.
- (−) `node:sqlite` ainda é marcado como experimental no Node 22.

## Quando rever
Migrar para Postgres quando ocorrer o primeiro: necessidade de duas instâncias, mais de 50 análises profundas por dia ou banco acima de 10 GB.

## Alternativas consideradas
Postgres desde o início (custo e operação sem demanda); arquivos no Git, como na ADR-0002 (inadequado a dado pessoal, cobrança e concorrência).
