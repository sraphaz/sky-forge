# Estratégia de testes

| Camada | Onde | O que prova |
|---|---|---|
| Unidade | `packages/engine/tests/engine.test.ts` | Fórmula, cobertura, tar, ciclos, orçamento, retentativa, progressão |
| Calibração | `calibration.test.ts` | Os nove casos de referência |
| Regressão | `regression.test.ts` | Falsos positivos achados em repositórios reais |
| Integração e segurança | `apps/platform/tests/platform.test.ts` | Isolamento, créditos, webhooks, revogação, cifra, retenção, exclusão, cliente GitHub |
| Ponta a ponta | `apps/platform/e2e/` | Os 13 passos da jornada, HTTP hostil, celular |
| Acessibilidade | Dentro do e2e, com axe | WCAG 2.2 AA automatizável nas telas de desktop |

```sh
cd packages/engine && npm run typecheck && npm test
cd apps/platform && npm run check && npm test && npm run build && npx playwright install chromium && npm run test:e2e
```

`SKY_SHOTS=<pasta>` grava as telas durante o e2e.

Não coberto: chamada real ao provedor de IA, à OSV, ao login e à instalação do GitHub App; carga; leitor de tela com pessoas.
