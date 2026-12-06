FROM node:20-alpine
WORKDIR /app

ENV NODE_ENV=production

RUN npm install --no-save tsx

COPY api_gateway ./api_gateway

EXPOSE 8080
ENV GATEWAY_PORT=8080
ENV GATEWAY_HOST=0.0.0.0

CMD ["npx", "tsx", "api_gateway/index.ts"]

