# =============================================================================
# TRAKR - MULTI-STAGE DOCKERFILE
# Targets:
#   builder : compiles the React/Vite frontend into /app/dist
#   db-init : lean Node runner executing scripts/init-db.mjs (needs DATABASE_URL)
#   web     : default final stage serving /app/dist via nginx:alpine
# =============================================================================

# --- Stage 1: Frontend builder -----------------------------------------------
FROM node:20-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY tsconfig.json vite.config.ts index.html ./
COPY public ./public
COPY src ./src
COPY api ./api
# sql/init.sql is bundled into the app (shown when the cloud has no tables yet)
COPY sql ./sql

# Vite bakes public VITE_* vars into the static bundle at build time
ARG VITE_SUPABASE_URL=""
ARG VITE_SUPABASE_ANON_KEY=""
ARG VITE_BOOTSTRAP_ENDPOINT=""
ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL
ENV VITE_SUPABASE_ANON_KEY=$VITE_SUPABASE_ANON_KEY
ENV VITE_BOOTSTRAP_ENDPOINT=$VITE_BOOTSTRAP_ENDPOINT

RUN npm run build

# --- Stage 2: One-shot database bootstrapper ---------------------------------
FROM node:20-alpine AS db-init
WORKDIR /app

RUN npm init -y > /dev/null 2>&1 && npm install --no-audit --no-fund pg@^8.13.1

COPY scripts/init-db.mjs ./scripts/init-db.mjs
COPY sql ./sql

CMD ["node", "scripts/init-db.mjs"]

# --- Stage 3: Production static web server (default) -------------------------
FROM nginx:alpine AS web

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/healthz > /dev/null || exit 1

CMD ["nginx", "-g", "daemon off;"]
