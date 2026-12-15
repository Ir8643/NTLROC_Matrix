# One image for the whole app: the built React client served by the Express API.

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci
COPY client client
RUN npm run build -w client

FROM node:22-alpine
ENV NODE_ENV=production PORT=4000 CLIENT_DIST=/app/client/dist
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
RUN npm ci -w server --omit=dev && npm cache clean --force
COPY server server
COPY --from=build /app/client/dist client/dist
COPY docker-entrypoint.sh /usr/local/bin/
USER node
EXPOSE 4000
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "server/src/server.js"]
