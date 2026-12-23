# Revisão de UX/UI do site (dezembro de 2026)

Três revisões independentes, feitas por agentes de IA sobre telas de computador e celular: estrutura e navegação, visual e acessibilidade, e um percurso simulado de primeira visita (uma pessoa com uma ideia, um desenvolvedor e uma advogada). Não houve teste com pessoas reais. Os achados graves foram conferidos no código antes da mudança.

## Causa central

O menu tratava como quatro destinos iguais dois produtos (carta e plano), uma régua (Propósito) e um exemplo (Projetos). Os três últimos são partes da mesma oferta, e nenhuma tela dizia isso.

## O que mudou

| Página | Antes | Agora |
|---|---|---|
| Início | Abria com a carta e misturava fórmula, siglas e nomes de arquivos | Duas portas: “Já tenho projetos no GitHub” e “Tenho uma ideia de aplicativo” |
| Planejar uma ideia | Aplicativo falso, com botões que não funcionavam; só no fim dizia que roda no computador | Para quem é, onde funciona e quanto custa; sete etapas com o que cada uma produziu no IAutos; guia para começar, com botões de copiar |
| Propósito | Fórmula, siglas e governança, sem ação final | “Que bem a sua ideia pode fazer?”: cinco perguntas, exemplo real, oito desafios e níveis; a régua técnica continua inteira, recolhida no fim |
| Projetos | Galeria e hub mostravam o mesmo projeto | Uma lista; `/hub/` e `/agentes/` redirecionam |
| Projeto | Painel de quem cria, com “90% de maturidade” parecendo software pronto | Problema, proposta, funções por fase, propósito, mercado e construção; quatro abas: Plano, Arquivos, Decisões, Como foi feito |
| Sobre | Descrevia o site como galeria e trazia outra lista de etapas | As duas ofertas e o que acontece com os dados |

Regras que ficam: uma lista de etapas (`landingSteps`), um nome por lente (`lib/purpose.ts`), um padrão de página (`styles/pages.css`), texto em linguagem comum por projeto em `lib/project-pages.ts`, porque `sky publish` reescreve o registro.

## Corrigido junto

- O caminho da pasta no computador de quem publicou aparecia em Arquivos. Saiu da tela, do registro e do `publish-preview.ps1`. Continua no histórico do Git.
- O botão de baixar o pacote apontava para um arquivo que não vai para o site. Agora só aparece quando o arquivo existe, no computador de quem criou.
- Bem-estar coletivo do IAutos mostrava um número com uma só evidência. A régua manda mostrar a faixa.
- Arquivos não abriam pelo teclado. Agora são botões, e o foco fica preso na janela aberta.
- Contraste de 1,4:1 na trilha de agentes; páginas sem `<main>`; menu cortado no celular.

## Conferência

Axe (WCAG 2.2 A e AA) sem falhas em 13 páginas, nos dois temas, em 1280 e 360 px. Testes percorrem todos os links internos e o caminho Início, Planejar, Propósito, Projeto, Arquivos.

## Em aberto

- Os arquivos do IAutos ainda citam o escritório de referência pelo nome. Quem criou precisa confirmar a autorização.
- A página do IAutos mostra o plano de julho de 2026, e não o estado atual do produto.
- Falta um contato para quem se interessar por um projeto.
- Evolução e Design system seguem com linguagem técnica, no rodapé, para quem desenvolve.
- Testar com cinco pessoas reais, de preferência duas que não programam.
