FROM node:20-alpine
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app

COPY services/chat-service/package.json ./package.json
COPY prisma ./prisma/
ARG DB_PROVIDER=mongodb
RUN cp prisma/schema.${DB_PROVIDER}.prisma prisma/schema.prisma
RUN npm install --no-audit --no-fund
RUN npx prisma generate

COPY services/chat-service/src ./src
COPY services/chat-service/tsconfig.json ./tsconfig.json

EXPOSE 4002
ENV PORT=4002
ENV HOST=0.0.0.0

CMD ["npx", "tsx", "src/server.ts"]

