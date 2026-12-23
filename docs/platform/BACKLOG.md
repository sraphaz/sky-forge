# Roadmap incremental e backlog

Item só sai quando o critério de aceite está atendido (mesma regra do [ROADMAP](../_meta/ROADMAP.md)).

## Entregue nesta branch
Fases 1 a 5 da missão em ambiente de demonstração. Ver [RELATORIO](RELATORIO.md).

## Antes de qualquer uso público

| ID | Item | Critério de aceite |
|---|---|---|
| P-01 | Decidir licença e local do código da plataforma | Decisão registrada em ADR antes do merge |
| P-02 | Criar o GitHub App e validar login e instalação | Uma conta real entra, autoriza um repositório privado e revoga |
| P-03 | Validar a leitura por IA com chamadas reais | 10 execuções do mesmo commit; variação por critério e custo publicados em CALIBRACAO |
| P-04 | Revisão jurídica: LGPD, termos, perfis não reivindicados | Textos aprovados; base legal documentada |
| P-05 | Rodar o harness PowerShell na branch | `run-harness.ps1` verde e grafo de agentes regenerado |
| P-06 | Construir a imagem e ensaiar restauração | Imagem sobe; backup restaurado com relatório legível |

## Site

| ID | Item | Critério de aceite |
|---|---|---|
| S-01 | Conferir a carta com a API real do GitHub depois de publicar | Três perfis lidos sem erro, inclusive um grande |
| S-02 | Entrar com GitHub e com Google | GitHub amplia o limite, lê mais projetos e permite autorizar repositórios privados um a um. Google cria a conta, e a pessoa vincula o GitHub depois. Exige a plataforma hospedada e os aplicativos registrados em nome do dono: o GitHub Pages não guarda segredo |
| S-03 | Instalar a seção de README em um perfil real depois do merge | Seção criada, atualizada na semana seguinte e removida sem deixar resto |
| S-04 | Site em inglês | Todas as páginas públicas com os dois idiomas |
| S-06 | Interpretar temas e propósito com IA | Concordância com leitura humana medida em 20 projetos |

## Antes de cobrar

| ID | Item | Critério de aceite |
|---|---|---|
| V-01 | Adaptador do provedor escolhido (ADR-0013) | Compra, recusa, renovação, cancelamento, troca de plano (encerrar a cobrança antiga) e reembolso no modo de teste do provedor |
| V-02 | Nota fiscal e e-mails de cobrança | Cada pagamento gera documento fiscal |
| V-03 | Teste de preço com 10 pessoas | Decisão registrada em nova versão de `commercial/` |

## Depois

| ID | Item | Critério de aceite |
|---|---|---|
| D-01 | Calibração com avaliadores humanos | Concordância medida; metodologia v1.1 |
| D-02 | Integração opcional com pull requests e pipelines | Comentário de diferença de nota, desligado por padrão |
| D-03 | Unificar `sky assess` e `sky-evaluate` | Um comando; sessões antigas legíveis |
| D-04 | Acoplamento para C#, Dart, Go e Java | Grafo com teste por linguagem |
| D-05 | Postgres e trabalhador separado | Gatilho da ADR-0010 atingido |
| D-06 | Reivindicar perfil de organização | Papel de administração confirmado no GitHub |
| D-07 | Critério calibrado de inovação | Tema aberto só com concordância medida |
| D-08 | Acompanhar vulnerabilidades do Astro e `svgo` | `npm audit --omit=dev` sem item alto |
