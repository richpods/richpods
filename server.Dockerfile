FROM node:26.15.1-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS base
WORKDIR /app

FROM base AS workspace
COPY --from=ghcr.io/pnpm/pnpm:12.25.1-alpine@sha256:19e526cf8380cd8327c4a4a63f552329b0c3f7d90b5d23708f5989729b426d7e /opt/pnpm /opt/pnpm
ENV PATH="/opt/pnpm:${PATH}"

# Copy root workspace files for pnpm install
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .pnpmfile.cjs ./
COPY server/package.json ./server/
COPY shared/package.json ./shared/

FROM workspace AS prod-deps
RUN pnpm --filter @richpods/server... install --prod --frozen-lockfile

FROM workspace AS builder
RUN pnpm --filter @richpods/server... install --frozen-lockfile

# Copy shared workspace (server builds it via build:shared)
COPY shared ./shared

# Copy source files
COPY server/tsconfig.json ./server/
COPY server/codegen.yml ./server/
COPY server/schema.graphql ./server/
COPY server/src ./server/src

# Build the application
WORKDIR /app/server
RUN pnpm run build
ARG COMMIT_HASH
RUN test -n "$COMMIT_HASH" || (echo "ERROR: COMMIT_HASH build arg is required" && exit 1)
RUN printf '{"commitHash":"%s"}\n' "$COMMIT_HASH" > build/build-info.json

# Production stage
FROM base AS production

# Install dumb-init for proper signal handling
RUN apk add --no-cache dumb-init

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

COPY --from=prod-deps /app/ ./

# Copy built shared workspace
COPY --from=builder --chown=nodejs:nodejs /app/shared/dist ./shared/dist

# Copy built server application
COPY --from=builder --chown=nodejs:nodejs /app/server/build ./server/build
COPY --from=builder --chown=nodejs:nodejs /app/server/schema.graphql ./server/

# Switch to non-root user
USER nodejs

EXPOSE 4000

# Use dumb-init to handle signals properly
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "server/build/src/server.js"]
