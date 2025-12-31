FROM node:20-alpine

# Install wget for healthcheck
RUN apk add --no-cache wget

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies (use npm install since package-lock.json doesn't exist)
RUN npm install --production

# Copy source code
COPY src/ ./src/

EXPOSE 3111

CMD ["node", "src/index.js"]
