# Multi-stage build for TrustyLads E-commerce Platform

# Stage 1: Build frontend
FROM node:18-alpine AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci --only=production
COPY frontend/ ./
RUN npm run build

# Stage 2: Build backend
FROM node:18-alpine AS backend-builder
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --only=production
COPY backend/ ./
RUN npm run build

# Stage 3: Production image
FROM node:18-alpine AS production
WORKDIR /app

# Install dumb-init for proper signal handling
RUN apk add --no-cache dumb-init

# Create non-root user
RUN addgroup -g 1001 -S nodejs
RUN adduser -S trustylads -u 1001

# Copy backend build
COPY --from=backend-builder --chown=trustylads:nodejs /app/backend/dist ./dist
COPY --from=backend-builder --chown=trustylads:nodejs /app/backend/package*.json ./
COPY --from=backend-builder --chown=trustylads:nodejs /app/backend/node_modules ./node_modules

# Copy frontend build to serve static files
COPY --from=frontend-builder --chown=trustylads:nodejs /app/frontend/dist ./public

# Create logs directory
RUN mkdir -p logs && chown trustylads:nodejs logs

# Switch to non-root user
USER trustylads

# Expose port
EXPOSE 5000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://localhost:5000/api/health', (res) => { process.exit(res.statusCode === 200 ? 0 : 1) })"

# Start application
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/server.js"]