# Arquitetura

Um monólito modular em Node.js com Next.js App Router e TypeScript. A interface e a API rodam no mesmo processo e na mesma origem. PostgreSQL é a fonte de verdade. Redis atende cache de leituras selecionadas e rate limit.

| Camada | Local inicial | Responsabilidade |
|---|---|---|
| View | src/app e src/components | Páginas, formulários e componentes reutilizáveis |
| Controller | src/app/api/v1 | Sessão, validação Zod, chamada ao serviço, resposta |
| Model e serviços | src/modules | Regras de domínio, casos de uso e persistência |
| Infraestrutura | src/server | PostgreSQL, Redis, identidade, logs e adaptadores |

Módulos iniciais em `src/modules`: identidade, pessoas, atendimento, dispositivos, acessos, veículos e auditoria. Cada módulo expõe seus casos de uso. Um Route Handler não acessa diretamente outro módulo por SQL. Evite criar camadas vazias. Schemas de formulário compartilhados com o cliente ficam separados de módulos exclusivos do servidor.

Propostas iniciais de implementação: pnpm com lockfile, Prisma para migrations e persistência, jose para JWT e Vitest. Use migrações SQL revisadas quando houver restrições ou locks específicos. Faça chamadas a dispositivos com timeout. Separe rotas de interação humana e callbacks do hardware. Adote SSE para atualização do painel quando o fluxo de eventos for introduzido, com retomada por cursor e consulta paginada após reconexão.

Referência para os controllers: [Next.js Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers).
