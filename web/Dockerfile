FROM node:24-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
EXPOSE 3000
# Development server (hot reload), listening on all interfaces
CMD ["npm", "run", "dev", "--", "-H", "0.0.0.0"]
