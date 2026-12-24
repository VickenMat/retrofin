FROM node:24-bookworm-slim AS dependencies
WORKDIR /opt/retrofin
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

FROM node:24-bookworm-slim AS runtime
WORKDIR /opt/retrofin
ENV NODE_ENV=production \
    COVER_ENGINE_CONTAINER=1 \
    COVER_ENGINE_DATA=/var/lib/retrofin \
    MALLOC_ARENA_MAX=2
RUN apt-get update \
    && apt-get install -y --no-install-recommends fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/* \
    && install -d -o node -g node -m 0700 /var/lib/retrofin \
    && mkdir /imports
COPY --from=dependencies /opt/retrofin/node_modules ./node_modules
COPY cover-engine/ ./cover-engine/
USER node
EXPOSE 3210
HEALTHCHECK --interval=30s --timeout=4s --start-period=15s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+(process.env.COVER_ENGINE_PORT||'3210')+'/health',{signal:AbortSignal.timeout(3000)}).then(r=>{if(!r.ok) process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node", "--experimental-strip-types", "cover-engine/serve.ts"]
