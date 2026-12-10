# Prompt — Z01 Fundação

Você está na raiz do ZartDomus, projeto novo de controle de acesso local.

Leia CLAUDE.md, docs/SPEC_DRIVER_DEVELOPER.md, o item Z01 do plano, ARQUITETURA.md, DESIGN.md, OPERACAO_LOCAL.md e os ADRs 001 e 005. Implemente somente Z01.

1. Inicialize Next.js App Router com TypeScript strict, pnpm e lockfile. Configure Zod, Vitest, lint e typecheck. Fixe versões compatíveis.
2. Crie a estrutura MVC por módulos e o layout com os quatro menus e os temas Dia/Noite. Exiba estados de desenvolvimento explícitos nas páginas ainda sem fluxo.
3. Prepare PostgreSQL com Prisma e migração inicial executável, Redis, Dockerfile multi-stage e Docker Compose. Documente as variáveis em .env.example. Configure health de processo e prontidão de dependências.
4. Entregue OpenAPI e Swagger para as rotas implementadas, com exposição limitada ao desenvolvimento até o controle administrativo de Z02.
5. Use zartdomus-dev para a implementação e zartdomus-testes para validar a fundação. Execute lint, typecheck, unitários e build. Se Docker estiver disponível, suba o Compose e verifique health e prontidão. Registre qualquer verificação bloqueada e sua causa.

Finalize com arquivos alterados, comandos e resultados. Pare no aceite de Z01.
