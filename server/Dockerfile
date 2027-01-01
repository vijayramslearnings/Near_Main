FROM node:22-alpine

WORKDIR /app

# Copy backend server (zero external npm dependencies)
COPY server/server.mjs ./server.mjs
COPY server/.env.example ./.env.example

RUN mkdir -p /app/data && chown -R node:node /app
USER node

ENV PORT=5050
ENV NODE_ENV=production

EXPOSE 5050

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://localhost:5050/api/v1/health || exit 1

CMD ["node", "server.mjs"]
