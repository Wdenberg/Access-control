# Fechamento da Z04 — validar Configurações no navegador e entregar a versão reproduzível

**Concluída em 12/12/2026.** A revisão `ad591d3` reproduziu os 17 testes específicos e os quatro cenários autenticados em Chromium a partir de uma cópia limpa. O [plano de testes](../PLANO_TESTES.md#z04--configurações-em-chromium) registra os comandos, as evidências e as pendências de bancada.

## 1. Automatizar o fluxo real de Configurações

Adicionar um teste Playwright com Chromium e um comando pnpm test:e2e:z04. Iniciar o Next.js em loopback com APP_URL correspondente, aplicar as migrations em um schema PostgreSQL temporário e usar Redis de teste. Preparar duas contas fictícias, administrador e porteiro sem permissão de gestão. Fazer login pelo formulário, usando as rotas, cookies e proteção CSRF reais.

| Cenário                 | Critério de aceite no navegador                                                                                                                                                                                                                                               |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vínculo de equipamentos | O administrador cadastra um ponto e vincula um facial, uma antena e uma câmera LPR ao mesmo ponto. Após recarregar a página, os três aparecem nas categorias corretas e vinculados ao ponto criado.                                                                           |
| Comunicação simulada    | O administrador executa ONLINE e TIMEOUT em um equipamento. A tela mostra o resultado de cada tentativa, o equipamento correto e a última atividade persistida após recarga.                                                                                                  |
| Evento repetido         | O administrador registra um evento duas vezes com o mesmo identificador no mesmo equipamento. A primeira ação confirma o registro e a segunda informa que o evento já existe. A suíte de integração continua responsável por verificar a unicidade no banco sob concorrência. |
| Permissões              | Após sair e entrar como porteiro, a tela informa a restrição e oculta os controles administrativos. Uma chamada direta à rota de gestão, usando a mesma sessão, retorna 403.                                                                                                  |

Usar seletores por rótulo e papel acessível em sessões de navegador isoladas. Encerrar a aplicação e remover apenas os dados criados pela execução, inclusive em caso de falha.

## 2. Consolidar a entrega no Git

- Revisar o diff e incluir na entrega os arquivos necessários à Z04, especialmente a migração 0006_configuracao_simulada, as rotas, os serviços, os componentes, o OpenAPI e os testes. Preservar alterações independentes do diretório de trabalho.
- Adotar os contratos atuais da API e a migração 0006 como base. Corrigir eventuais divergências reveladas pelo teste de navegador e acrescentar cobertura de regressão para cada correção.
- Dividir a execução conforme as instruções do projeto. zartdomus-dev cuida de código de produção, contrato e documentação funcional. zartdomus-testes cuida de Playwright, fixtures, configuração de testes e evidências de aceite.

## 3. Comprovar o fechamento em cópia limpa

A partir da revisão Git candidata, instalar dependências com pnpm install --frozen-lockfile, gerar o cliente Prisma e aplicar as migrations em banco de teste. Executar lint, typecheck, suíte Vitest completa, build e pnpm test:e2e:z04. Definir TEST_DATABASE_URL e TEST_REDIS_URL explicitamente e conferir no relatório que os seis testes de integração da Z04 foram executados, pois essa suíte pode ser pulada quando a URL do banco está ausente.

A Z04 fecha quando a cópia limpa reproduzir os 17 testes existentes e os novos cenários de navegador, com a revisão Git, os comandos e os resultados registrados no plano de testes. A homologação física segue em T11 e T12, nas etapas de integração com os equipamentos.
