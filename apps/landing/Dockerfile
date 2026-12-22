# The landing as a Next server (output: "standalone"). Build from the repo root:
#   docker build -f apps/landing/Dockerfile -t orvistra-landing .
# The build needs no CMS: pages render per request from cached CMS content (lib/content.ts).

FROM node:24-alpine AS base
RUN corepack enable
WORKDIR /repo

FROM base AS build
# Manifests first, so dependency layers are cached until they change.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/config ./packages/config
COPY packages/brand ./packages/brand
COPY packages/content ./packages/content
COPY packages/i18n ./packages/i18n
COPY packages/templates ./packages/templates
COPY packages/ui ./packages/ui
COPY apps/landing/package.json ./apps/landing/
RUN pnpm install --frozen-lockfile --filter "@orvistra/landing..."
COPY apps/landing ./apps/landing
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @orvistra/landing build

FROM node:24-alpine AS runtime
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /app
COPY --from=build --chown=node:node /repo/apps/landing/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/landing/.next/static ./apps/landing/.next/static
# Next keeps the cached CMS content here; it starts empty and fills on the first visit.
RUN mkdir -p apps/landing/.next/cache && chown -R node:node apps/landing/.next
USER node
EXPOSE 3000
CMD ["node", "apps/landing/server.js"]
