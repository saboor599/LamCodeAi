
FROM node:22-bookworm-slim

# Install GCC for C compilation
RUN apt-get update && \
    apt-get install -y --no-install-recommends gcc && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./

RUN npm ci --omit=dev

COPY --chown=node:node . .

RUN mkdir -p /app/temp && \
    chown -R node:node /app

ENV NODE_ENV=production

USER node

EXPOSE 10000

CMD ["npm", "start"]
