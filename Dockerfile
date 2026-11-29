FROM node:24-alpine

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY characters.json ./characters.json
COPY src ./src
COPY assets ./assets

CMD ["node", "src/index.js"]