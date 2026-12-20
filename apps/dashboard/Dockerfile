# The dashboard as static files behind nginx. Build from the repo root:
#   docker build -f apps/dashboard/Dockerfile -t orvistra-dashboard --build-arg VITE_API_URL=https://api.example.com .
# Vite reads its VITE_* values at build time, so the image is made for one environment: CI passes
# them (.github/workflows/ci.yml). A change to one of them needs a new build, which CI does not
# see as a source change: change the build args and a file of the app together.
# Rebuilt 2026-12-20 once ORVISTRA_DOMAIN was set as a repository variable (the first build had none).

FROM node:24-alpine AS base
RUN corepack enable
WORKDIR /repo

FROM base AS build
# Manifests first, so dependency layers are cached until they change.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/api-client ./packages/api-client
COPY packages/brand ./packages/brand
COPY packages/config ./packages/config
COPY packages/content ./packages/content
COPY packages/i18n ./packages/i18n
COPY packages/templates ./packages/templates
COPY packages/testing ./packages/testing
COPY packages/ui ./packages/ui
COPY apps/dashboard/package.json ./apps/dashboard/
RUN pnpm install --frozen-lockfile --filter "@orvistra/dashboard..."
COPY apps/dashboard ./apps/dashboard
ARG VITE_API_URL
ARG VITE_WEBSITE_URL
ENV VITE_API_URL=$VITE_API_URL VITE_WEBSITE_URL=$VITE_WEBSITE_URL
RUN test -n "$VITE_API_URL" || { echo "Pass --build-arg VITE_API_URL"; exit 1; }
RUN pnpm --filter @orvistra/dashboard build

FROM nginxinc/nginx-unprivileged:1.29-alpine AS runtime
COPY deploy/static/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/dashboard/dist /usr/share/nginx/html
EXPOSE 8080
