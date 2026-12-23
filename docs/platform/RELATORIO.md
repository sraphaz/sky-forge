# Relatório da entrega

Branch `feat/skyforge-platform`, 2026-12-23. Nada foi implantado, contratado ou cobrado.

## Preservado

Nenhum arquivo existente de CLI, agentes, skills, schemas, profiles, plugins ou showcase foi alterado, exceto acréscimos em `AGENTS.md`, `README.md`, `CONTRIBUTING.md` e `CHANGELOG.md`. O showcase compila. No plugin Archify, 14 de 15 testes passam; o que falta exige `pwsh` e falha do mesmo modo em `main` neste ambiente.

## Critérios de aceite do MVP

| # | Critério | Demonstração | GitHub real |
|---|---|---|---|
| 1–2 | Perfil, projetos e contribuições | Sim | Código pronto; busca por usuário não testada (bloqueada no ambiente) |
| 3–4 | Avaliação inicial com evidências e limites | Sim | Sim, em `sraphaz/sky-forge` |
| 5–6 | Perfil compartilhável e rankings voluntários | Sim | Depende de login real |
| 7–9 | Selecionar, estimar e simular compra | Sim | Venda só em sandbox |
| 10–12 | Executar, acompanhar e receber relatório | Sim | Motor sim; leitura por IA não exercitada |
| 13–14 | Evidência rastreável e histórico | Sim | Sim |
| 15 | Controle de acesso e créditos | Sim, com testes | Depende de login real |

## Implementado

- Metodologia SAF v1: 8 dimensões, 42 critérios, português e inglês.
- Motor com CLI `sky-evaluate`, IA opcional com citação conferida e teto de custo.
- Index: busca, portfólio, papéis, radar, soma de dois perfis, exploração, 12 temas, níveis e 11 conquistas.
- Assessment: estimativa, execução com progresso e cancelamento, relatório, exportação, histórico e contestação.
- Contas, organizações, recorrência, créditos, assinatura, avulsa, privacidade, exportação e exclusão.
- API, webhooks, auditoria, retenção e CI.

## Simulado

- Pessoas, projetos e pagamentos do modo demonstração, com aviso em todas as telas, em exportações e na API.
- Login do modo demonstração.

## Pendências e riscos

| Risco | Gravidade | Situação |
|---|---|---|
| Leitura por IA nunca executada com modelo real | Alta | P-03. Sem ela, 4 critérios ficam sem nota |
| Metodologia pouco calibrada; sete erros achados em oito repositórios reais | Alta | Marcada como provisória; contestação disponível |
| Login e instalação do GitHub App sem teste real | Alta | P-02 |
| Avaliar publicamente quem não pediu | Alta | Perfil não reivindicado fica fora de rankings e buscadores; exige revisão jurídica |
| Código comercial sob MIT em repositório público | Média | P-01 |
| Uso em contratação apesar do aviso | Média | Aviso no rodapé, no relatório e na política |
| Harness PowerShell não executado aqui | Média | P-05 |
| Vulnerabilidades em dependências transitivas do Astro (`svgo`, `domutils`) | Baixa | Usadas na compilação, sem receber dado de usuário; D-08 |
| Uma instância e `node:sqlite` experimental | Baixa | ADR-0010 |
