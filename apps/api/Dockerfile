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
RUN pnpm --filter @analog/api... build
RUN pnpm deploy --prod --filter @analog/api /out

# ---- runtime -------------------------------------------------------------
FROM node:24-slim AS runtime
ENV NODE_ENV=production
# The app doesn't use npm, and the packages inside it have security problems.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
WORKDIR /app
COPY --from=build --chown=node:node /out ./
USER node
CMD ["node", "dist/index.js"]
