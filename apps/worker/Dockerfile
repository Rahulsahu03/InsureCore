FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/worker/package.json ./apps/worker/
COPY prisma ./prisma/
RUN npm ci --workspace=packages/shared --workspace=apps/worker
COPY packages/shared ./packages/shared
COPY apps/worker ./apps/worker
RUN npx prisma generate --schema=prisma/schema.prisma
RUN npm run build --workspace=packages/shared && npm run build --workspace=apps/worker

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/apps/worker/dist ./apps/worker/dist
CMD ["node", "apps/worker/dist/index.js"]
