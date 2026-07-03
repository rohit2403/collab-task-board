# ---- Build stage ----
FROM node:20-alpine AS build
WORKDIR /app

# Prisma needs openssl on Alpine to run its engines.
RUN apk add --no-cache openssl

COPY package*.json ./
RUN npm ci

COPY prisma ./prisma
RUN npx prisma generate

COPY . .

# ---- Runtime stage ----
FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

# openssl is required at runtime for `prisma migrate deploy`.
RUN apk add --no-cache openssl

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/src ./src
COPY --from=build /app/package*.json ./

EXPOSE 4000

# Run migrations, then start the server.
CMD ["sh", "-c", "npx prisma migrate deploy && node src/index.js"]
