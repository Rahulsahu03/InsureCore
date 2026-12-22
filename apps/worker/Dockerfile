FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json tsconfig.json ./
COPY prisma ./prisma/
RUN npm install
COPY src ./src
RUN npx prisma generate --schema=prisma/schema.prisma
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/package.json ./package.json
CMD ["node", "dist/index.js"]
