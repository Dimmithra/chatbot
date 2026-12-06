FROM node:20-alpine
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app

COPY services/auth-service/package.json ./package.json
COPY prisma ./prisma/
ARG DB_PROVIDER=mongodb
RUN cp prisma/schema.${DB_PROVIDER}.prisma prisma/schema.prisma
RUN npm install --no-audit --no-fund
RUN npx prisma generate

COPY services/auth-service/src ./src
COPY services/auth-service/tsconfig.json ./tsconfig.json

EXPOSE 4001
ENV PORT=4001
ENV HOST=0.0.0.0

CMD ["npx", "tsx", "src/server.ts"]

