# Stage 1: Install production dependencies
FROM node:22-alpine AS dependencies

# Set working directory
WORKDIR /app

# Copy package files first for better layer caching
COPY package*.json ./

# Install only production dependencies
RUN npm ci --omit=dev && \
    npm cache clean --force


# Stage 2: Production image
FROM node:22-alpine AS production

# Set environment variables
ENV NODE_ENV=production
ENV PORT=3000

# Set working directory
WORKDIR /app

# Create a non-root user and group
RUN addgroup -S aishu && \
    adduser -S aishu -G aishu

# Copy production dependencies from the dependencies stage
COPY --from=dependencies --chown=aishu:aishu \
    /app/node_modules ./node_modules

# Copy application source code with correct ownership
COPY --chown=aishu:aishu . .

# Switch to non-root user
USER aishu

# Expose application port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=5s \
    --start-period=10s --retries=3 \
    CMD wget -qO- http://127.0.0.1:3000/health || exit 1

# Start the Node.js application
CMD ["npm", "start"]
