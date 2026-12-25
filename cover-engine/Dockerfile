FROM node:24-bookworm-slim AS dependencies
WORKDIR /opt/retrofin
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

FROM debian:bookworm-slim AS runtime
WORKDIR /opt/retrofin
ENV NODE_ENV=production \
    COVER_ENGINE_CONTAINER=1 \
    COVER_ENGINE_DATA=/var/lib/retrofin \
    XDG_CACHE_HOME=/tmp \
    MALLOC_ARENA_MAX=2
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates fontconfig fonts-dejavu-core libatomic1 libstdc++6 \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 1000 node \
    && useradd --uid 1000 --gid node --no-create-home --shell /usr/sbin/nologin node \
    && install -d -o node -g node -m 0700 /var/lib/retrofin \
    && mkdir /imports
COPY --from=dependencies /usr/local/bin/node /usr/local/bin/node
COPY --from=dependencies /opt/retrofin/node_modules ./node_modules
COPY cover-engine/ ./cover-engine/
USER node
EXPOSE 3210
HEALTHCHECK --interval=30s --timeout=4s --start-period=15s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+(process.env.COVER_ENGINE_PORT||'3210')+'/health',{signal:AbortSignal.timeout(3000)}).then(r=>{if(!r.ok) process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node", "--experimental-strip-types", "cover-engine/serve.ts"]
