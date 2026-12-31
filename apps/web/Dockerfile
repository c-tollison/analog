FROM node:24-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH

RUN npm install -g pnpm@12.31.0
WORKDIR /repo

# ---- build ---------------------------------------------------------------
FROM base AS build
ENV HUSKY=0
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch
COPY . .
RUN pnpm install --frozen-lockfile --offline

# Baked into the bundle at build time. Declared after install so changing it
# does not invalidate the dependency layers.
ARG VITE_API_URL
RUN test -n "$VITE_API_URL" || { echo "VITE_API_URL build arg is required" >&2; exit 1; }
ENV VITE_API_URL=$VITE_API_URL
ARG VITE_TURNSTILE_SITE_KEY
RUN test -n "$VITE_TURNSTILE_SITE_KEY" || { echo "VITE_TURNSTILE_SITE_KEY build arg is required" >&2; exit 1; }
ENV VITE_TURNSTILE_SITE_KEY=$VITE_TURNSTILE_SITE_KEY
ARG VITE_POSTHOG_TOKEN
ENV VITE_POSTHOG_TOKEN=$VITE_POSTHOG_TOKEN
ARG RELEASE
ENV RELEASE=$RELEASE
# The source maps go to PostHog, never into the image.
RUN --mount=type=secret,id=posthog_source_map_key,env=POSTHOG_SOURCE_MAP_KEY \
    pnpm --filter @analog/web... build \
    && find apps/web/dist -name '*.map' -delete

# ---- runtime -------------------------------------------------------------
# The official image gets security fixes sooner than nginx-unprivileged. These
# lines let it run without root, with only /tmp writable.
FROM nginx:stable-alpine AS runtime
# Gets system fixes that aren't in the nginx image yet. Leaves nginx itself out,
# as Alpine's own build of it is set up differently.
RUN apk upgrade --no-cache $(apk info -q | grep -v '^nginx')
RUN sed -i -e '/^user /d' -e 's|^pid .*|pid /tmp/nginx.pid;|' /etc/nginx/nginx.conf \
    && grep -q '^pid /tmp/nginx.pid;$' /etc/nginx/nginx.conf
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
USER nginx
