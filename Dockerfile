FROM node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund

FROM deps AS build
COPY . .
RUN npm run build && npm test

FROM node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a
WORKDIR /app
ARG REVISION
LABEL org.opencontainers.image.revision=$REVISION
ENV NODE_ENV=production BIND=0.0.0.0 PORT=8080 REVISION=$REVISION
COPY --from=build /app/dist dist
COPY --from=deps /app/node_modules/ws node_modules/ws
COPY package.json ./
COPY shared shared
COPY server server
USER node
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s --start-period=5s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:8080/readyz').then(r=>process.exit(r.ok?0:1))"]
CMD ["node","server/start.js"]
