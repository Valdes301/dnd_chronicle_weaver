# ==========================================
# Fase 1: Dipendenze runtime native per TARGETPLATFORM (es. linux/arm64 Raspberry Pi)
# ==========================================
FROM --platform=$TARGETPLATFORM node:22-bookworm-slim AS deps
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# Installa solo le dipendenze di produzione per l'architettura target (better-sqlite3, sharp/@img ARM64)
COPY package.json package-lock.json ./
RUN npm install --omit=dev --no-audit --no-fund --legacy-peer-deps

# ==========================================
# Fase 2: Build Next.js nativa su BUILDPLATFORM (veloce su GitHub x86_64, zero QEMU SIGTERM)
# ==========================================
FROM --platform=$BUILDPLATFORM node:22-bookworm-slim AS builder
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm install --no-audit --no-fund --legacy-peer-deps
COPY . .

ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
ENV BUILD_STANDALONE=true
ENV NODE_OPTIONS="--max-old-space-size=3072"

RUN npm run build

# ==========================================
# Fase 3: Runner di produzione per TARGETPLATFORM (Raspberry Pi / ARM64 o x86)
# ==========================================
FROM --platform=$TARGETPLATFORM node:22-bookworm-slim AS runner
WORKDIR /app

# dumb-init per gestione sicura dei segnali PID 1 e curl per healthcheck
RUN apt-get update && apt-get install -y --no-install-recommends dumb-init curl && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# Crea un utente di sistema non-root
RUN groupadd --system --gid 1001 nodejs && \
    useradd --system --uid 1001 -g nodejs nextjs

# Crea e assegna i permessi alle directory persistenti prima del cambio utente
RUN mkdir -p /app/data /app/data/assets && \
    chown -R nextjs:nodejs /app/data

# Copia gli asset statici e il pacchetto standalone generato da Next.js
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Sostituisci i binari nativi della build con quelli compilati per l'architettura target (ARM64)
RUN rm -rf ./node_modules/better-sqlite3 ./node_modules/sharp ./node_modules/@img
COPY --from=deps --chown=nextjs:nodejs /app/node_modules/better-sqlite3 ./node_modules/better-sqlite3
COPY --from=deps --chown=nextjs:nodejs /app/node_modules/sharp ./node_modules/sharp
COPY --from=deps --chown=nextjs:nodejs /app/node_modules/@img ./node_modules/@img

USER nextjs

EXPOSE 3000

# Avvio con dumb-init per arresto e riavvio immediato senza zombie process
ENTRYPOINT ["/usr/bin/dumb-init", "--"]
CMD ["node", "server.js"]


