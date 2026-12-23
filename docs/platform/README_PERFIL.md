# Seção do Skyforge no README do perfil

A pessoa escolhe as peças em "Leve para o seu README", no resultado da carta, e adiciona um arquivo ao repositório `usuario/usuario`. A partir daí o próprio GitHub dela faz a leitura toda segunda-feira.

```yaml
- uses: sraphaz/sky-forge/.github/actions/readme@main
  with:
    show: strip,text      # strip, card, seal, text
    language: pt          # pt ou en
```

| Peça | O que é |
|---|---|
| `strip` | Faixa larga com a constelação e as sete competências, em versões clara e escura |
| `text` | As três competências mais fortes, com links para os arquivos que as sustentam |
| `card` | A carta |
| `seal` | Selo pequeno com o estágio |

## Garantias
- Só muda o que está entre `<!-- skyforge:start -->` e `<!-- skyforge:end -->` e a pasta `skyforge/`. A seção pode ser movida; será atualizada no novo lugar.
- Sem mudança no resultado, não há commit.
- Se a leitura ficar incompleta, nada é alterado.
- Usa só a permissão de escrita no próprio repositório. Nenhum token chega ao Skyforge.
- Pontos a melhorar não vão para o README.
- Nomes de projetos e arquivos são tratados como texto, nunca como marcação.

## Para sair
Apague `.github/workflows/skyforge.yml`, a pasta `skyforge/` e a seção.

## Limites
- Até 12 projetos próprios, os mais recentes, por amostra de até 110 arquivos cada.
- A referência `@main` acompanha este repositório. Quando houver versões publicadas, trocar por uma etiqueta fixa.
