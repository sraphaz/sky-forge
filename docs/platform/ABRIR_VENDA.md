# Do teste à venda

O que falta para o Skyforge vender, na ordem. O que depende só de código está pronto na branch; abaixo está o que só o dono pode fazer. Chaves e senhas vão direto para o arquivo `.env` do servidor, nunca para conversa, issue ou commit.

## 1. Provar que a análise vale R$ 49

Antes de hospedar qualquer coisa. Precisa de uma chave da Anthropic ([console](https://platform.claude.com/), com limite de gasto definido por lá) e de Node 22.18 ou mais novo.

```sh
cd packages/engine && npm ci && cd ../..
# Mostra o gasto máximo e não envia nada
node packages/engine/bin/sky-validate-ai.ts ../projeto-a ../projeto-b ../projeto-c --runs 3 --max-usd 20
# Faz as leituras
read -rs ANTHROPIC_API_KEY && export ANTHROPIC_API_KEY
node packages/engine/bin/sky-validate-ai.ts ../projeto-a ../projeto-b ../projeto-c --runs 3 --max-usd 20 --go
```

Trechos do código desses projetos são enviados à Anthropic, com os segredos reconhecidos cobertos. Use só projetos seus. O `read` pede a chave sem mostrá-la nem deixá-la no histórico.

O resumo sai em `outputs/validacao-ia/`, fora do Git. Metas: 90% das notas estáveis entre leituras e 80% dos critérios com citação conferida.

Depois, mostre o relatório a 10 pessoas que mantêm projetos e pergunte, item por item: está certo? você faria? E no fim: pagaria R$ 49 por isto? **Siga adiante se pelo menos 3 disserem que pagariam agora.** Esse corte é uma escolha nossa, não uma regra de mercado.

## 2. Hospedar

Uma máquina pequena com disco persistente. O Cloud Run, usado no IAutos, não serve aqui: o banco é um arquivo em disco e só pode haver um processo (ADR-0010). Estes comandos **criam recursos pagos**; confira o preço antes.

```sh
gcloud compute addresses create skyforge --region=southamerica-east1
gcloud compute instances create skyforge --zone=southamerica-east1-b --machine-type=e2-small \
  --image-family=debian-12 --image-project=debian-cloud --boot-disk-size=20GB \
  --address=skyforge --tags=web
gcloud compute firewall-rules create skyforge-web --allow=tcp:80,tcp:443 --target-tags=web
```

Aponte o domínio para o endereço criado. Na máquina, instale o Docker, baixe o repositório e:

```sh
cd infra/plataforma
cp ../../apps/platform/.env.example .env && chmod 600 .env
echo "SKY_DOMAIN=seu-dominio.com.br" >> .env   # preencha também as chaves dos próximos passos
docker compose up -d --build
```

O Caddy cuida do certificado. Gere `SKY_DATA_KEY` com `openssl rand -base64 32` e guarde uma cópia fora da máquina: sem ela, os relatórios privados não abrem.

Cópia diária e volta:

```sh
# crontab -e
15 4 * * * cd /caminho/sky-forge/infra/plataforma && docker compose exec -T app node scripts/backup.mjs

# Voltar uma cópia, com o serviço parado
docker compose stop app
docker compose run --rm --no-deps app sh -c 'rm -f /data/skyforge.db-wal /data/skyforge.db-shm && cp /data/copias/ARQUIVO.db /data/skyforge.db'
docker compose start app
```

As cópias ficam no mesmo disco. Programe também o snapshot diário do disco no Google Cloud, que protege contra a perda da máquina.

## 3. Login

**GitHub.** Troque `SEU-DOMINIO` e abra o endereço; o formulário vem preenchido, só com leitura de código e metadados:

```text
https://github.com/settings/apps/new?name=Skyforge&url=https://SEU-DOMINIO&callback_urls[]=https://SEU-DOMINIO/auth/callback&setup_url=https://SEU-DOMINIO/auth/callback&setup_on_update=true&webhook_active=true&webhook_url=https://SEU-DOMINIO/api/webhooks/github&public=true&contents=read&metadata=read
```

Preencha um segredo do webhook (`openssl rand -hex 32`), crie o App e gere a chave privada e o segredo do cliente. No `.env`, a chave privada fica em uma linha, com `\n` no lugar das quebras.

**Google.** No Google Cloud, em APIs e serviços, crie uma credencial OAuth do tipo Aplicativo da Web, com retorno `https://SEU-DOMINIO/auth/google/retorno`. Só o nome da conta é lido.

Coloque seu usuário do GitHub em `SKY_ADMIN_LOGINS`. Até a cobrança real existir, só administradores conseguem comprar.

## 4. Cobrar

- **Empresa que recebe.** Defina o CNPJ, a atividade e a nota fiscal com um contador.
- **Provedor.** O ADR-0013 compara as opções. Depois da conta criada, falta escrever o adaptador e testar compra, renovação, cancelamento e reembolso no modo de teste (V-01).
- **Textos legais.** Termos, privacidade e direito de arrependimento revisados por advogado (P-04).

## 5. Ligar o convite no site público

Só depois de tudo acima, a carta em `sraphaz.github.io/sky-forge` passa a convidar para o raio-x e a análise completa.
