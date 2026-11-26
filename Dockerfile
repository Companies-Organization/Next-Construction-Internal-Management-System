# syntax=docker/dockerfile:1.7
# Production image for Next Construction (Next.js standalone output).
#
#   docker build -t nextcon-app --build-arg DEPLOYMENT_ID=$(git rev-parse --short HEAD) .
#   docker build -t nextcon-migrate --target migrate .     # runs `npm run db:migrate`
#
# Configuration (DATABASE_URL, APP_URL, JWT_* …) comes from the environment at run time,
# so one image serves every environment. Nothing secret is baked in.

ARG NODE_VERSION=24-alpine

# ---- dependencies (cached until package*.json changes)
FROM node:${NODE_VERSION} AS deps
WORKDIR /app
RUN apk add --no-cache libc6-compat
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# ---- build
FROM node:${NODE_VERSION} AS builder
WORKDIR /app
ARG DEPLOYMENT_ID=""
ENV NEXT_TELEMETRY_DISABLED=1 \
    DEPLOYMENT_ID=${DEPLOYMENT_ID}
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# ---- migrations (one-off job: same code, full dependencies)
FROM builder AS migrate
ENV NODE_ENV=production
CMD ["npm", "run", "db:migrate"]

# ---- runtime: only the standalone server, static files and public assets
FROM node:${NODE_VERSION} AS runner
WORKDIR /app
ARG DEPLOYMENT_ID=""
ENV DEPLOYMENT_ID=${DEPLOYMENT_ID} \
    NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    TZ=Asia/Colombo
RUN apk add --no-cache tzdata \
  && addgroup -S -g 1001 nodejs && adduser -S -u 1001 -G nodejs nextjs \
  && mkdir -p /app/storage && chown nextjs:nodejs /app/storage
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
USER nextjs
EXPOSE 3000
VOLUME ["/app/storage"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Next.js handles SIGTERM itself and drains in-flight requests.
CMD ["node", "server.js"]
