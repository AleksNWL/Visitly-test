ARG NODE_IMAGE=node:20-alpine
FROM ${NODE_IMAGE} AS base
RUN apk add --no-cache openssl ca-certificates

FROM base AS build
WORKDIR /app
# Keep dependency caches independent of source changes.
COPY package.json package-lock.json ./
COPY backend/package.json backend/package-lock.json ./backend/
RUN --mount=type=cache,target=/root/.npm PRISMA_SKIP_POSTINSTALL_GENERATE=true npm ci --no-audit --no-fund && \
    PRISMA_SKIP_POSTINSTALL_GENERATE=true npm ci --prefix backend --no-audit --no-fund
COPY prisma ./prisma
RUN npm run prisma:generate
COPY backend ./backend
RUN npm --prefix backend run build && npm prune --prefix backend --omit=dev --no-audit --no-fund
COPY scripts ./scripts

FROM base AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/backend/package.json ./backend/
COPY --from=build /app/backend/node_modules ./backend/node_modules
COPY --from=build /app/backend/dist ./backend/dist
COPY --from=build /app/scripts ./scripts
USER node
EXPOSE 3001
CMD ["node", "backend/dist/main.js"]
