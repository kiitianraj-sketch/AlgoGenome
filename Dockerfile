FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY . .
RUN npm ci
ENV API_ORIGIN=http://api:3001
RUN npm run build

FROM node:24-bookworm-slim AS web
WORKDIR /app
COPY --from=build /app/apps/web/.next/standalone/ ./
COPY --from=build /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build /app/apps/web/public ./apps/web/public
ENV HOSTNAME=0.0.0.0 PORT=3000
CMD ["node", "apps/web/server.js"]

FROM build AS api
ENV HOST=0.0.0.0 PORT=3001
CMD ["node", "scripts/container.mjs"]
