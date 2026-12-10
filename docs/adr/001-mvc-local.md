# ADR 001 — Monólito MVC local

**Status** Proposta de implementação para a base definida.

Um único deploy Next.js reúne frontend e backend, com TypeScript strict, Zod, Route Handlers e PostgreSQL. As fronteiras por módulo permitem adicionar um worker se um firmware exigir conexão persistente ou sincronização fora da requisição. Use Docker Compose com app, PostgreSQL e Redis. Prisma, pnpm, Vitest e jose são escolhas iniciais. Registre versões compatíveis e fixe lockfile e tags de imagem. Consulte o documento de arquitetura ao criar novos módulos.
