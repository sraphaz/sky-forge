# ADR-0009 — Motor único em TypeScript, fora do CLI PowerShell

> Status: aceita · 2026-12-23

## Contexto
O CLI é PowerShell e depende de um IDE para os agentes. A plataforma precisa executar em servidor Linux, com testes, concorrência e cancelamento. O repositório já usa Node no showcase e no plugin Archify.

## Decisão
`packages/engine` em TypeScript, executado direto pelo Node (≥ 22.18) sem etapa de build, com uma dependência (`yaml`). Index e Assessment chamam a mesma função com profundidades diferentes. O CLI PowerShell não é reescrito.

## Consequências
- (+) Um motor para plataforma, terminal e futuro CI.
- (+) Coincide com o item "CLI npm multiplataforma" do roadmap.
- (−) Por ora há duas varreduras: `sky assess` (sessão brownfield) e `sky-evaluate` (SAF). Unificar é item de backlog.

## Alternativas consideradas
Chamar PowerShell pelo servidor (frágil e sem controle de recursos); reescrever o CLI (quebraria o que funciona).
