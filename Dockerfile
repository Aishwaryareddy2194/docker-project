
# Stage 1: Install production dependencies
FROM node:22 AS dependencies

WORKDIR /myproj

COPY package*.json ./

RUN npm ci --omit=dev --no-audit --no-fund

# Stage 2: Production runtime
FROM node:22 AS runtime

WORKDIR /myproj

ENV NODE_ENV=production
ENV PORT=3000
ENV DATA_DIR=/myproj/data

COPY --from=dependencies /myproj/node_modules ./node_modules

COPY package*.json ./
COPY src ./src
COPY public ./public
USER root
# Create non-root user
RUN groupadd -g 1002 aishuu && \
    useradd -u 1002 -g aishuu -m aishuu && \
    mkdir -p /myproj/data && \
    chown -R aishuu:aishuu /myproj

# Switch to non-root user
USER aishu

EXPOSE 3000

CMD ["npm", "start"]
