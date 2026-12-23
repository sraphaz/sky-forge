# Implantação

Nada foi implantado. Este documento descreve os requisitos; o passo a passo do dono está em [ABRIR_VENDA.md](ABRIR_VENDA.md) e os arquivos do servidor, em `infra/plataforma/`.

## Rodar localmente

```sh
cd packages/engine && npm ci
cd ../../apps/platform && npm ci
npm run build
npm run demo        # http://127.0.0.1:4330, dados fictícios
```

Configuração: copie `apps/platform/.env.example` para `.env` e inicie com `node --env-file=.env dist/server/entry.mjs`.

## Requisitos de produção

- Node ≥ 22.18, **uma** instância, disco persistente e TLS no proxy.
- `SKY_MODE=live`, `SKY_BASE_URL` com o endereço público exato e `SKY_DATA_KEY` guardada em cofre. Perder a chave torna ilegíveis os relatórios privados.
- GitHub App: Contents e Metadata em leitura; URL de retorno `/auth/callback`; webhook `/api/webhooks/github`.
- Google (opcional): `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`, com retorno `/auth/google/retorno`.
- `SKY_TRUST_PROXY=1` só com proxy próprio que reescreve `X-Real-IP`, como o Caddy de `infra/plataforma`. Sem isso, todos os visitantes dividem o mesmo limite de uso.
- `GITHUB_TOKEN` sem escopos. Sem ele, a API pública permite 60 consultas por hora, suficiente para dois ou três perfis novos.
- `ANTHROPIC_API_KEY` para os critérios semânticos.

O `Dockerfile` em `apps/platform` usa a raiz do repositório como contexto. Ele **não foi construído** neste trabalho, por falta de Docker no ambiente. A mesma disposição de arquivos foi montada à mão, e o servidor subiu em modo live com cópia do banco conferida.

## Etapas

1. **Interna.** Modo live só para administradores; validar login, instalação do App e uma análise profunda real.
2. **Index público.** Sem venda. O código já bloqueia compras de quem não é administrador.
3. **Convidados pagantes.** Após ADR-0013, revisão jurídica e adaptador do provedor.
4. **Aberto.**

## Operação

- Saúde: `GET /api/health`. A primeira requisição também inicia o trabalhador; mantenha uma verificação ativa.
- Cópia diária com `scripts/backup.mjs`, que usa `VACUUM INTO` e confere o resultado, e teste mensal de restauração.
- Voltar versão: as migrações só acrescentam; restaure o binário anterior e, se preciso, o backup.
- Acompanhar: falhas por dia, `spent_usd`, tempo na fila, 403 do GitHub e contestações abertas.
