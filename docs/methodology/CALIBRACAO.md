# Calibração da metodologia v1

## 1. Casos de referência

Fixtures sintéticas em `packages/engine/tests/helpers.ts`, verificadas em `tests/calibration.test.ts`.

| Caso | O que precisa acontecer | Resultado |
|---|---|---|
| Pequeno e excelente | Engenharia de 80 ou mais | Passa |
| Popular, mal documentado (48 mil estrelas) | Fica ao menos 25 pontos abaixo em engenharia e governança | Passa |
| Relevante, sem adoção | Propósito reconhecido; impacto sem nota, não zero | Passa |
| Simples, problema real | Módulos, ADR e contribuição não se aplicam | Passa |
| Experimental | Classificado à parte | Passa |
| Colaborativo | Processo avaliado; competência não vai só ao titular | Passa |
| Fork sem contribuição | Sem competência e sem XP | Passa |
| Assistido por IA | Nenhuma dimensão cai | Passa |
| Documentação persuasiva, sem código | Coerência 0, alegações limitadas, sem índice | Passa |

Também verificados: reprodutibilidade, insensibilidade a estrelas, inflar código não ajuda, assinatura não muda ranking nem XP.

## 2. Estudo de caso público

Repositórios públicos e autorais de `github.com/sraphaz`, lidos em 2026-12-23. Forks e privados ficaram fora. É teste do **instrumento**, não um veredito: análise inicial, sem leitura semântica.

| Repositório | Commit | Tipo inferido | A | B | C | D | E | F | G | H |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `aadi-yogi` | `98f602f6` | service | 63,6 | 95,3 | 57,1 | 72,2 | 66,7 | 60,3 | 67,3 | — |
| `agua-livre-sao-sebastiao` | `426e69d9` | content | — | — | 50 | 50 | 75 | 75 | 70 | — |
| `arah-harness` | `0c632537` | service | 67 | 81,3 | 85,7 | 79,5 | 68,8 | 73,5 | 91,7 | — |
| `arah` | `cfc98782` | community_platform | 88,6 | 100 | 71,4 | 79,5 | 68,8 | 70,6 | 61,1 | — |
| `darshan` | `4453ce5e` | service | 75 | 64,1 | 75 | 47,2 | 70,8 | 52,9 | 76,9 | — |
| `mermaidEyes` | `8a344824` | library | 78,4 | 61,5 | 70,8 | 70,5 | 50 | 75 | 94,4 | — |
| `SacredChants` | `7a01bbe7` | service | 59,1 | 75 | 67,9 | 69,4 | 58,3 | 69,1 | 65,4 | — |
| `soundscape` | `199307ec` | community_platform | 60,2 | 35,4 | 67,9 | 86,1 | 53,1 | 63,2 | 86,1 | — |

`sky-forge` não está na tabela porque esta branch o modifica.

### Erros do instrumento que o estudo revelou

Todos corrigidos antes da publicação da v1.0.0 e cobertos por `tests/regression.test.ts`.

| Erro | Correção |
|---|---|
| Valor de credencial em arquivo de teste zerava a gestão de segredos | Teste e exemplo pedem conferência (nota 2); chaves de documentação são ignoradas |
| Comentário "em produção" dentro de bloco de código contava como adoção | Só títulos reais de Markdown, fora de blocos |
| Bundles, arquivos gerados e cópias idênticas contavam como código | Excluídos; cópia conta uma vez |
| `127.0.0.1` como valor padrão era tratado como ambiente fixo | Loopback é aceito |
| Site estático era cobrado por comandos de instalação | Não aplicável sem código-fonte |
| Projeto grande era punido pelo total de dependências | Medida relativa ao tamanho |
| Site em Next.js era classificado como serviço | Só com rotas de API |

O efeito foi grande: em `arah`, segurança passou de 39,3 para 71,4 e impacto deixou de ter uma nota indevida. **Sete erros em oito repositórios indicam que há outros.** Por isso a metodologia segue provisória.

## 3. O que falta para sair de "provisória"

1. Amostra maior e diversa, com projetos de outras pessoas que consintam.
2. Duas pessoas pontuando os mesmos critérios às cegas, para medir concordância com o motor.
3. Medir a estabilidade da leitura por IA em execuções repetidas. Nenhuma chamada real foi feita até aqui.
4. Revisar pesos e o limiar de 70% com esses dados.
