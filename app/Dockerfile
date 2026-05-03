FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY dist ./dist
COPY public ./public
COPY prisma ./prisma
COPY prisma.config.ts ./

EXPOSE 8080

CMD ["node", "dist/src/server.js"]