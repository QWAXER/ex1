FROM node:20-alpine AS dependencies

WORKDIR /app

COPY package.json package-lock.json ./

RUN npm ci --omit=dev


FROM node:20-alpine AS runtime

WORKDIR /app

ENV NODE_ENV=production

COPY --from=dependencies /app/node_modules ./node_modules
COPY package.json package-lock.json ./
COPY app.js ./
COPY src ./src
COPY scripts ./scripts
COPY migrations ./migrations

RUN mkdir -p uploads/avatars && chown -R node:node /app

USER node

EXPOSE 3000 3001

CMD ["node", "app.js"]
