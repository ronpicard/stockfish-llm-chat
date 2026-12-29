FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY server.js retrieve.js stockfish_docs.json ./
USER node
EXPOSE 8000
CMD ["npm", "start"]
