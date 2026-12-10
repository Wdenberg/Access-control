# ZartDomus - Multi-stage Dockerfile
# Stage 1: Base com dependências
FROM node:22-alpine AS base

# Instalar dependências do sistema necessárias para Prisma
RUN apk add --no-cache openssl postgresql-client

# Configurar pnpm
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@12.26.0 --activate

WORKDIR /app

# Stage 2: Builder - instalar dependências, gerar Prisma Client e buildar
FROM base AS builder

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY src/prisma/schema.prisma ./src/prisma/

# Desabilitar postinstall temporariamente para evitar falha no schema
ENV PRISMA_HIDE_UPDATE_MESSAGE=1
RUN pnpm install --frozen-lockfile --ignore-scripts

RUN pnpm db:generate

COPY . .
RUN pnpm build

# Stage 3: Runner - imagem final de produção
FROM node:22-alpine AS runner

# Instalar runtime dependencies
RUN apk add --no-cache openssl postgresql-client tzdata

# Configurar timezone
ENV TZ=America/Sao_Paulo

# Criar usuário não-root
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

WORKDIR /app

# Copiar arquivos necessários do builder
COPY --from=builder --chown=nextjs:nodejs /app/.next ./.next
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/package.json ./
COPY --from=builder --chown=nextjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nextjs:nodejs /app/src/prisma ./src/prisma
COPY --from=builder --chown=nextjs:nodejs /app/src/app/api/v1/openapi/openapi.yaml ./src/app/api/v1/openapi/openapi.yaml

# Criar diretório de mídia
RUN mkdir -p /app/data/media && chown -R nextjs:nodejs /app/data

USER nextjs

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://localhost:3000/api/v1/health/live').then(r => { if (!r.ok) process.exit(1) }).catch(() => process.exit(1))"

CMD ["node_modules/.bin/next", "start"]