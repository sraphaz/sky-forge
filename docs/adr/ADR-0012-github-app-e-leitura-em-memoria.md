# ADR-0012 — GitHub App e leitura em memória

> Status: aceita · 2026-12-23

## Contexto
Um OAuth App só acessa repositórios privados com o escopo `repo`, que dá leitura e **escrita em todos**.

## Decisão
Um GitHub App faz login e acesso. Permissões: Contents e Metadata, leitura. A pessoa escolhe repositórios no GitHub e confirma um a um no Skyforge. O token da pessoa é usado uma vez e descartado; o de instalação é gerado por execução, para um repositório. O código é lido como tarball em memória e nunca executado.

## Consequências
- (+) O pior vazamento possível é limitado: não há token guardado.
- (+) Sem execução, não é preciso ambiente isolado neste momento.
- (−) Sem execução, não há cobertura de testes nem medição de desempenho.
- (−) Issues e pull requests de repositório privado não são lidos; os critérios D5 e H3 ficam sem evidência nesses casos.

## Alternativas consideradas
Token pessoal (amplo demais); clonar em disco (mais superfície e limpeza).
