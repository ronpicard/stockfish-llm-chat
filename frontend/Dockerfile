FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci && mkdir -p node_modules/.vite node_modules/.vite-temp && chown node:node node_modules/.vite node_modules/.vite-temp
COPY . .
USER node
EXPOSE 3000
CMD ["npm", "start", "--", "--host", "0.0.0.0"]
