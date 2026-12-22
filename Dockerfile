# SAAED Smart Parking Ecosystem — Production Cloud Run Container
FROM node:22-slim

WORKDIR /app

# Install native build tools only if needed by sharp/optional deps
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*

# Copy package manifests and install dependencies
COPY package*.json ./
RUN npm ci --legacy-peer-deps

# Copy application source & static assets
COPY . .

# Build production frontend bundles (Admin/Ops/Inspector/Towing + Customer App)
RUN npm run build

# Cloud Run runtime environment
ENV NODE_ENV=production
ENV TZ=Asia/Dubai
ENV PORT=8080

EXPOSE 8080

CMD ["npx", "tsx", "server.ts"]
