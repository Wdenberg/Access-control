# Fechamento da Z02 — autenticação, permissões e limite de login

A auditoria confirmou sessão de sete dias, rotação de refresh token, logout e permissões no servidor. Os 18 testes selecionados passaram. Para fechar a Z02, a entrega deve corrigir a identificação da estação e a normalização do e-mail, completar a cobertura HTTP de T06 e T07 e validar o login pela entrada HTTPS escolhida para a LAN.

## 1. Dar a cada estação seu próprio contador de login

- Incluir Nginx no Compose como entrada HTTPS da LAN. Publicar a porta 443, manter a porta 3000 interna e restringir as portas de desenvolvimento do PostgreSQL e Redis ao loopback. Configurar APP_URL com a origem HTTPS usada pelas estações. Montar certificado e chave da instalação como arquivos somente leitura.
- Fazer o Nginx sobrescrever X-Real-IP com o endereço da conexão recebida. Ativar TRUST_PROXY_IP na aplicação atrás desse proxy. Nesse modo, o login deve exigir um único endereço IPv4 ou IPv6 válido e normalizá-lo antes de formar a chave do Redis. Se o endereço faltar ou for inválido, responder 503 e registrar a falha de configuração.
- Manter o desenvolvimento direto em loopback com confiança no proxy desativada. Preservar os limites do ADR 003: 10 tentativas por IP em 5 minutos e 5 por conta em 15 minutos. O contador da conta deve acompanhar o usuário quando ele muda de estação.

## 2. Tornar o login consistente com o cadastro

- Reutilizar a mesma normalização no cadastro, na edição e no login: remover espaços nas extremidades e converter o e-mail para minúsculas. Usar o valor normalizado tanto na consulta da conta quanto na chave do limitador. Preservar a senha exatamente como digitada.
- Verificar os dados existentes antes da implantação. Se houver e-mails legados fora do formato, normalizá-los em migração transacional. Se duas contas convergirem para o mesmo e-mail, interromper a migração e informar os IDs para resolução explícita. Uma base já normalizada dispensa migração de dados.
- Atualizar o OpenAPI do login com o comportamento de 429, o cabeçalho Retry-After em segundos e as condições de 503. Documentar no guia local a configuração do proxy, a origem HTTPS e a instalação da cadeia de confiança nas estações.

## 3. Testes e critério de conclusão

| Verificação                    | Evidência exigida                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identidade da estação          | Enviar requisições por dois clientes com IPs de origem distintos através do Nginx. Distribuir as tentativas entre contas fictícias para isolar o limite por IP. A 11ª tentativa da estação A deve receber 429 com Retry-After positivo e a estação B deve continuar apta a entrar. Confirmar que um X-Real-IP enviado pelo cliente é sobrescrito. |
| Identidade da conta            | Autenticar a mesma conta com variações de caixa e espaços. Distribuir cinco tentativas entre as duas estações e verificar que a sexta recebe 429 para essa conta. Usar Redis real para validar contador e expiração.                                                                                                                              |
| CORS, CSRF e indisponibilidade | Testar preflight da origem autorizada com 204, origem exata, credenciais e Vary: Origin. Verificar 403 para origem externa ou mutação sem CSRF e 503 quando Redis estiver indisponível.                                                                                                                                                           |
| Sessão e permissões            | Reexecutar T05–T07 e as integrações administrativas com PostgreSQL e Redis isolados. Exercitar no navegador, via HTTPS, login, acesso a Configurações conforme a permissão e logout. Confirmar que a sessão encerrada recebe 401 na API.                                                                                                          |

Aceite final: executar lint, typecheck, suíte completa e build. Registrar no plano de testes os resultados e a topologia usada para validar os dois IPs. Se a rede da instalação apresentar as duas estações ao proxy com o mesmo endereço, manter a validação de campo pendente até comprovar a distinção nessa rede.

Z02 implementada e validada em bancada. O Nginx passou a ser a entrada HTTPS da LAN. O login identifica a estação pelo IP da conexão e usa o mesmo e-mail normalizado no cadastro, na edição e na autenticação. A senha é preservada como digitada.

| Verificação            | Resultado                                                                                                                                                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Limite por estação     | A 11ª tentativa da estação A recebeu 429, com Retry-After: 297. A estação B conseguiu entrar com a mesma credencial. O Nginx sobrescreveu o X-Real-IP enviado pelos clientes.                                      |
| Limite por conta       | Após cinco logins distribuídos entre A e B, a sexta tentativa recebeu 429, com Retry-After: 897, mesmo variando caixa e espaços no e-mail.                                                                         |
| Navegador e permissões | No Chrome via HTTPS, o administrador acessou Configurações e a API de usuários retornou 200. O porteiro recebeu 403. Após logout, ambas as sessões receberam 401.                                                  |
| Indisponibilidade      | Com o Redis da bancada parado, o login via HTTPS respondeu 503.                                                                                                                                                    |
| Verificações           | pnpm test passou nos 81 testes de 12 arquivos, incluindo T05–T07, integrações administrativas e simuladores. pnpm typecheck e o build de produção passaram. pnpm lint passou com dois avisos de variáveis sem uso. |

Atualizei o contrato OpenAPI (src/app/api/v1/openapi/openapi.yaml), a configuração do Compose (docker-compose.yml) e o guia de operação HTTPS (docs/OPERACAO_LOCAL.md). A migração 0007 (src/prisma/migrations/0007_normalizar_email_contas/migration.sql) foi testada com dados legados e colisões. A consulta à base configurada encontrou uma conta já normalizada. A migração foi executada apenas na bancada.

Pendência de campo: confirmar a cadeia de confiança e os IPs de duas estações físicas pela origem HTTPS definitiva da instalação. A homologação física de iDFace Max, SecBox, UHF e LPR também permanece pendente. A topologia, os comandos e as evidências estão no plano de testes (docs/PLANO_TESTES.md).
