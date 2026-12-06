FROM node:20-alpine
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app

COPY services/admin-service/package.json ./package.json
COPY prisma ./prisma/
ARG DB_PROVIDER=mongodb
RUN cp prisma/schema.${DB_PROVIDER}.prisma prisma/schema.prisma
RUN npm install --no-audit --no-fund
RUN npx prisma generate

COPY services/admin-service/src ./src
COPY services/admin-service/tsconfig.json ./tsconfig.json

EXPOSE 4003
ENV PORT=4003
ENV HOST=0.0.0.0

CMD ["npx", "tsx", "src/server.ts"]

