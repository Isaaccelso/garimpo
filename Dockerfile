# Sistema (Next.js). Rastro e WhatsApp têm os próprios Dockerfiles em servicos/.
FROM node:22-bookworm-slim AS base
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl python3 make g++ && rm -rf /var/lib/apt/lists/*

FROM base AS build
COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
COPY scripts ./scripts
RUN npm ci
COPY . .
ARG DATABASE_URL=file:./dados/garimpo.db
ENV DATABASE_URL=$DATABASE_URL
RUN npm run build

FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ARG COMMIT_SHA
ENV NODE_ENV=production COMMIT_SHA=$COMMIT_SHA
COPY --from=build /app ./
EXPOSE 3000
# Aplica as tabelas (idempotente) e sobe.
CMD ["sh", "-c", "node scripts/db.mjs && npx next start -p 3000"]
