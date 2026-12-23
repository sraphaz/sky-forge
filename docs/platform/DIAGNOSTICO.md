# Diagnóstico do repositório e lacunas de productização

Base analisada: `main` em `e719a5d` (2026-08-08). Método: leitura de `AGENTS.md`, ADRs, método dos índices, scripts, schemas, showcase e CI.

## O que existia

| Parte | O que é | Situação |
|---|---|---|
| `scripts/sky/*.ps1` | CLI PowerShell do funil: intake, elevate, assess, export, publish | Preservado, sem alteração |
| `.agents/`, `.skills/` | Manifestos, coreografia, níveis de autonomia e gates humanos | Preservado; novos manifestos em `.agents/assessment/` |
| Índices SKY (SPI, HCE, GAP, CWB, UXD, MPI) | Régua aberta para **propostas**, antes de existir código | Preservado; convive com o SAF (ADR-0008) |
| `schemas/`, `profiles/`, `plugins/` | Contratos de arquivo e extensão pós-export | Preservado |
| `apps/showcase` | Site Astro estático e modo local de decisão | Preservado; continua compilando |
| `scripts/sky/assess-platform.ps1` | Varredura brownfield: README, docs, CI, testes, stack | Preservado; é o ancestral dos critérios determinísticos |

## O que faltava para virar produto

1. **Motor executável sem IDE.** Os agentes eram instruções para o Cursor; não havia execução em servidor.
2. **Avaliação de código existente.** `assess` contava arquivos por nome e somava pesos fixos, sem evidência por linha.
3. **Servidor, contas, isolamento e persistência.**
4. **Leitura do GitHub.**
5. **Cobrança, créditos e controle de custo.**
6. **Testes automatizados do núcleo** e execução multiplataforma.

## O que foi reaproveitado

- Trilha de evidência e honestidade de escore: "sem evidência não há número exato" virou estado próprio no SAF.
- Separação entre intenção e impacto verificado (método SKY §3).
- Governança por versão: uma régua publicada não muda em silêncio.
- Manifestos `.agent.yaml`, contratos em YAML, auditoria só de acréscimo e gate humano para publicar.
- Astro como tecnologia de interface.
