FROM node:22-alpine AS builder
WORKDIR /app

COPY admin/package*.json ./admin/
COPY client/package*.json ./client/
RUN npm --prefix admin ci && npm --prefix client ci

COPY admin ./admin
COPY client ./client

ARG VITE_GOOGLE_MAPS_API_KEY=""
ENV VITE_GOOGLE_MAPS_API_KEY=$VITE_GOOGLE_MAPS_API_KEY

RUN npm --prefix admin run build && npm --prefix client run build

FROM node:22-alpine
WORKDIR /app

COPY server/server.mjs ./server/server.mjs
COPY --from=builder /app/admin/dist ./admin/dist
COPY --from=builder /app/client/dist ./client/dist

RUN mkdir -p /app/server/data && chown -R node:node /app
USER node

ENV NODE_ENV=production
ENV PORT=5050

EXPOSE 5050

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://localhost:5050/api/v1/health || exit 1

CMD ["node", "server/server.mjs"]
