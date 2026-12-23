FROM node:24-bookworm-slim
WORKDIR /opt/retrofin
ENV NODE_ENV=production \
    COVER_ENGINE_CONTAINER=1 \
    COVER_ENGINE_DATA=/var/lib/retrofin \
    MALLOC_ARENA_MAX=2
COPY package.json package-lock.json ./
RUN apt-get update \
    && apt-get install -y --no-install-recommends fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/* \
    && npm ci --omit=dev \
    && mkdir -p /var/lib/retrofin /imports \
    && chown node:node /var/lib/retrofin
COPY cover-engine/ ./cover-engine/
USER node
EXPOSE 3210
CMD ["node", "--experimental-strip-types", "cover-engine/serve.ts"]
