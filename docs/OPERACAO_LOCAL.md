# Operação local

- No Compose, as estações chegam ao Nginx pela porta 443. A porta 3000 da aplicação fica na rede privada do Compose. PostgreSQL e Redis publicam suas portas de desenvolvimento apenas em 127.0.0.1. Use volumes para PostgreSQL e mídia privada.
- No servidor de desenvolvimento, use localhost. Para portaria e equipamentos, reserve IP na LAN e configure DNS interno quando disponível. Use HTTPS confiável pelos navegadores da portaria. Se o hardware demandar HTTP, isole a rota de integração na rede operacional após homologação.
- Use imagem multi-stage, usuário sem privilégios e logs estruturados. Documente valores de exemplo em `.env.example` e injete segredos localmente. Configure URL da aplicação, fuso, banco, Redis, chaves JWT, proteção de credenciais e diretório de mídia.
- Execute migrações uma vez antes de iniciar a versão. Provisione o administrador inicial por comando local seguro e audite o bootstrap. Teste inicialização após reboot.
- Faça backup do banco e mídia, preserve separadamente as chaves necessárias para restaurar e teste recuperação em ambiente isolado. Defina retenção e política aplicável aos dados antes de usar imagens, CPF ou biometria reais.
- Monitore última comunicação, falhas de autorização, lag de eventos e espaço disponível. Teste queda de internet, LAN, PostgreSQL, Redis e do servidor em bancada. Documente procedimento manual da portaria.

## Entrada HTTPS das estações

1. Reserve um endereço para o servidor e configure o DNS da LAN. Em `.env`, ajuste `LAN_APP_URL` para a origem exata usada pelo navegador, por exemplo `https://portaria.condominio.lan`. O Compose passa esse valor como `APP_URL` à aplicação.
2. Emita o certificado para esse nome no SAN. Coloque o certificado do servidor seguido dos intermediários em `TLS_CERT_FILE` e a chave correspondente em `TLS_KEY_FILE`. Os caminhos padrão são `data/tls/fullchain.pem` e `data/tls/privkey.pem`. Restrinja a leitura da chave no servidor. O Nginx monta ambos os arquivos somente para leitura.
3. Distribua o certificado público da autoridade raiz por canal administrativo às estações. No Windows, importe-o em **Autoridades de Certificação Raiz Confiáveis** do computador. Se o navegador usar um repositório próprio, importe a raiz nele também. Abra a origem configurada e confirme que o navegador aceita o certificado e o nome do servidor.
4. Execute `docker compose --profile migration run --build --rm migrate` antes de subir a versão. A migração 0007 verifica os e-mails sob bloqueio e ajusta somente os legados. Se houver colisão, o PostgreSQL reverte a transação e informa os IDs. Resolva as identidades com o administrador, marque a tentativa como revertida com `prisma migrate resolve --rolled-back 0007_normalizar_email_contas --schema src/prisma/schema.prisma` no ambiente do migrador e execute o deploy novamente.
5. Execute `docker compose up -d --build nginx`. O proxy substitui `X-Real-IP` pelo endereço da conexão recebida. O app confia nesse cabeçalho dentro da rede privada do Compose. Reserve essa rede para serviços administrados. Em duas estações, confira os endereços de origem em `docker compose logs nginx`. Se coincidirem, investigue o NAT da instalação antes de homologar o limite por estação.

Para desenvolvimento direto, use `pnpm dev`, `APP_URL=http://localhost:3000` e `TRUST_PROXY_IP=false`. Nessa topologia há um contador local compartilhado. O contador por conta usa o e-mail normalizado nas duas topologias.
