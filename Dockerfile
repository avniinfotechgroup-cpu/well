# Multi-stage build for production optimization
FROM node:18-alpine AS builder

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production && npm cache clean --force

# Copy source code
COPY . .

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S mohua -u 1001

# Production stage
FROM node:18-alpine AS production

# Install runtime dependencies:
# - dumb-init for signal handling
# - python3 + OpenCV + NumPy for well_analyzer.py
RUN apk add --no-cache dumb-init python3 py3-opencv py3-numpy

# Set working directory
WORKDIR /app

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S mohua -u 1001

# Copy built application from builder stage
COPY --from=builder --chown=mohua:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=mohua:nodejs /app/package*.json ./
COPY --from=builder --chown=mohua:nodejs /app/server.js ./
COPY --from=builder --chown=mohua:nodejs /app/config ./config
COPY --from=builder --chown=mohua:nodejs /app/controllers ./controllers
COPY --from=builder --chown=mohua:nodejs /app/middleware ./middleware
COPY --from=builder --chown=mohua:nodejs /app/models ./models
COPY --from=builder --chown=mohua:nodejs /app/routes ./routes
COPY --from=builder --chown=mohua:nodejs /app/services ./services
COPY --from=builder --chown=mohua:nodejs /app/utils ./utils

# Create necessary directories
RUN mkdir -p logs uploads && \
    chown -R mohua:nodejs logs uploads

# Set environment variables
ENV NODE_ENV=production
ENV PORT=5000
ENV PYTHON_EXECUTABLE=python3
ENV WELL_ANALYZER_FAIL_ON_FALLBACK=true

# Expose port
EXPOSE 5000

# Switch to non-root user
USER mohua

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://localhost:5000/health', (res) => { process.exit(res.statusCode === 200 ? 0 : 1) })"

# Start application with dumb-init
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "server.js"]