# Arquitetura da plataforma

```mermaid
flowchart LR
  V[Visitante ou conta] --> W[apps/platform<br/>Astro SSR + API]
  W --> D[(SQLite)]
  W --> F[Fila e trabalhador<br/>no mesmo processo]
  F --> G[GitHub API<br/>só leitura]
  F --> E[packages/engine]
  E --> M[methodology/*.yaml]
  E -. opcional .-> A[Provedor de IA]
  E -. opcional .-> O[OSV.dev]
  W --> B[Interface de cobrança<br/>sandbox]
  C[CLI sky-evaluate] --> E
```

## Partes

| Pasta | Responsabilidade | Não faz |
|---|---|---|
| `methodology/` | Critérios, pesos, rubricas, rankings, progressão | Código |
| `commercial/` | Preços, franquias, classes de tamanho, preço de IA, retenção | Código |
| `packages/engine` | Snapshot, classificação, avaliadores, semântica, consistência, pontuação, recomendações, reconhecimento | Rede do GitHub, banco, contas, dinheiro |
| `apps/platform` | GitHub, contas, fila, cobrança, telas e API | Pontuar |

Index e Assessment são duas **profundidades** (`index`, `deep`) da mesma função `assess()`. Não existe segundo motor.

## Uma execução

1. `quote`/`startIndex` resolve o commit atual. `enqueue` procura a identidade (repositório, commit, hash da metodologia, versão do motor, modelo). Se existe, devolve a mesma execução.
2. Na mesma transação, reserva créditos ou consome a análise avulsa.
3. O trabalhador confere **de novo** a autorização, baixa o tarball em memória e chama o motor.
4. `inventory → deterministic → semantic → consistency → report`. Cada resposta de IA é gravada como checkpoint cifrado.
5. Sucesso grava relatório imutável com hash e transforma a reserva em consumo. Falha ou cancelamento devolve tudo.

Limites: 10 min por execução, 3 tentativas com espera crescente, teto em dólares reservado antes de cada chamada, 90 s por chamada, até 3 chamadas em paralelo e 2 execuções simultâneas. Limite do GitHub adia sem gastar tentativa.

## Modelo de dados

| Entidade pedida | Onde está |
|---|---|
| User, GitHubIdentity, Organization | `users`, `github_identities`, `organizations`, `memberships`, `accounts` |
| Repository, RepositorySnapshot | `repositories`, `repository_grants`, `repository_snapshots` |
| Portfolio, Contribution | `portfolios`, `contributions` |
| Assessment, AssessmentRun | `assessments`, `assessment_runs` |
| AssessmentMethodology, AssessmentCriterion | `methodology/saf/*.yaml`, com versão e hash travados em `methodologies` |
| DimensionScore, CriterionResult | `dimension_scores`, `criterion_results` (projeções numéricas) |
| Evidence, Recommendation, ImpactClaim | Dentro de `assessment_runs.report`, documento imutável com hash; cifrado se privado |
| RankingEntry, Achievement, ExperienceEvent | `ranking_entries`, `achievements`, `experience_events` |
| Plan | `commercial/v2.yaml` |
| Subscription, CreditLedger, BillingEvent | `subscriptions`, `orders`, `entitlements`, `credit_ledger`, `billing_events` |
| AuditLog | `audit_log` |

Gatilhos no banco impedem alterar extrato, auditoria e avaliação concluída. A retenção só pode **apagar** o texto do relatório.

## Segurança

| Ameaça | Controle |
|---|---|
| Código malicioso no repositório | Nada é executado nem gravado em disco; tar lido em memória, links ignorados, limites de tamanho |
| Instruções escondidas para a IA | Conteúdo cercado por marcador aleatório; modelo sem ferramentas de ação; citação conferida no arquivo; modelo não decide aplicabilidade nem escapa do teto determinístico |
| Vazamento de segredo | Credenciais removidas antes de ir à IA e à evidência; o achado mostra só tipo e local |
| Acesso cruzado | Toda leitura passa por `getRun`/`repoFor`; acesso negado responde 404 |
| `installation_id` forjado | A URL de retorno não é prova: um login OAuth confirma o que a pessoa vê |
| Token do GitHub vazado | Nenhum é persistido; o de instalação dura uma hora e vale para um repositório |
| CSRF, XSS, redirecionamento aberto | Origem conferida contra `SKY_BASE_URL`, CSP sem script embutido, escape do Astro, destinos só internos |
| Cobrança duplicada ou valor adulterado | Evento único por provedor, valor conferido com o pedido, lançamento único por referência |
| Injeção de markup em exportação | Texto do repositório é escapado no Markdown |

## Convivência com o que já existia

`apps/platform` pode ser apagado sem afetar o CLI, o showcase ou os pacotes. O núcleo continua sem conhecer consumidor (ADR-0001).
