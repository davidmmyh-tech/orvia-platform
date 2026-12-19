# Every store's pages, as a Next server (output: "standalone"). Build from the repo root:
#   docker build -f apps/sites/Dockerfile -t orvistra-sites .
# The build needs no API: a store's page is rendered at its first visit (docs/features/sites/request-path.md).

FROM node:24-alpine AS base
RUN corepack enable
WORKDIR /repo

FROM base AS build
# Manifests first, so dependency layers are cached until they change.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/brand ./packages/brand
COPY packages/config ./packages/config
COPY packages/i18n ./packages/i18n
COPY packages/templates ./packages/templates
COPY packages/testing ./packages/testing
COPY apps/sites/package.json ./apps/sites/
RUN pnpm install --frozen-lockfile --filter "@orvistra/sites..."
COPY apps/sites ./apps/sites
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @orvistra/sites build

FROM node:24-alpine AS runtime
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /app
COPY --from=build --chown=node:node /repo/apps/sites/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/sites/.next/static ./apps/sites/.next/static
# Next keeps the cached pages here; it starts empty and fills as stores are visited.
RUN mkdir -p apps/sites/.next/cache && chown -R node:node apps/sites/.next
USER node
EXPOSE 3000
CMD ["node", "apps/sites/server.js"]
