# Operação local

- Compose com app, PostgreSQL e Redis. Publique apenas a porta da aplicação ou do proxy. Use volumes para PostgreSQL e mídia privada. Use health checks de processo e prontidão de dependências.
- No servidor de desenvolvimento, use localhost. Para portaria e equipamentos, reserve IP na LAN e configure DNS interno quando disponível. Use HTTPS confiável pelos navegadores da portaria. Se o hardware demandar HTTP, isole a rota de integração na rede operacional após homologação.
- Use imagem multi-stage, usuário sem privilégios e logs estruturados. Documente valores de exemplo em `.env.example` e injete segredos localmente. Configure URL da aplicação, fuso, banco, Redis, chaves JWT, proteção de credenciais e diretório de mídia.
- Execute migrações uma vez antes de iniciar a versão. Provisione o administrador inicial por comando local seguro e audite o bootstrap. Teste inicialização após reboot.
- Faça backup do banco e mídia, preserve separadamente as chaves necessárias para restaurar e teste recuperação em ambiente isolado. Defina retenção e política aplicável aos dados antes de usar imagens, CPF ou biometria reais.
- Monitore última comunicação, falhas de autorização, lag de eventos e espaço disponível. Teste queda de internet, LAN, PostgreSQL, Redis e do servidor em bancada. Documente procedimento manual da portaria.
