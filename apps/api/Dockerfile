# One image for the API and the worker (different commands). Build from the repo root:
#   docker build -f apps/api/Dockerfile -t orvistra-api .

FROM node:24-alpine AS base
RUN corepack enable
WORKDIR /repo

FROM base AS build
# Manifests first, so dependency layers are cached until they change.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/config ./packages/config
COPY packages/testing ./packages/testing
COPY packages/content ./packages/content
COPY packages/templates ./packages/templates
COPY apps/api/package.json apps/api/prisma.config.ts ./apps/api/
COPY apps/api/prisma ./apps/api/prisma
RUN pnpm install --frozen-lockfile --filter "@orvistra/api..."
COPY apps/api ./apps/api
# The API build also builds @orvistra/content and @orvistra/templates: the API runs their dist/ (the apps compile their source).
RUN pnpm --filter @orvistra/api build \
 && pnpm --filter @orvistra/api deploy --prod --legacy /out

FROM node:24-alpine AS runtime
ENV NODE_ENV=production
# The image library draws text (what is put on pictures and a video's end card) through fontconfig,
# which looks for its settings file: without the package every worker logs that it found none.
# No font is installed here on purpose: the brand's fonts ship with the API (@fontsource, as WOFF)
# and are handed to the renderer one by one (picture-fonts.ts), unpacked under the temporary folder.
RUN apk add --no-cache fontconfig
WORKDIR /app
COPY --from=build --chown=node:node /out ./
# Where the files volume is mounted: a new volume takes this folder's owner, so the app can write to it.
RUN mkdir -p /data/storage && chown node:node /data/storage
USER node
EXPOSE 4000
# API by default. The worker runs: node dist/worker.js. Migrations: npx prisma migrate deploy.
CMD ["node", "dist/main.js"]
