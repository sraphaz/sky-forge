# ADR-0014: a leitura pública roda no navegador do visitante

**Status:** proposta · **Data:** 2026-12-23

## Contexto
O site é estático (GitHub Pages) e a plataforma ainda não tem hospedagem. A pessoa precisa conseguir usar o produto a partir do site atual.

## Decisão
O mesmo motor (`packages/engine`) é empacotado para o navegador e roda em um Web Worker. Módulos do Node são trocados por equivalentes em `packages/engine/browser`, só dentro do motor. Os dados vêm da API pública do GitHub e de `raw.githubusercontent.com`, com jsDelivr como reserva.

## Consequências
- Sem servidor, custo ou dado guardado por nós. O resultado fica até uma hora na aba.
- Limite de 60 consultas por hora por conexão, cerca de três perfis. Não pedimos token.
- Leitura por amostra: até 110 arquivos por projeto e seis projetos por perfil. A confiança cai e a página avisa.
- Níveis no site são prévia. Trajetória oficial, rankings e selo exigem a plataforma.
- Mudanças no motor ou na metodologia passam a republicar o site.
