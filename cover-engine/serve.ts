import { open } from 'node:fs/promises';
import { createCoverCatalog } from './catalog.ts';
import { jellyfinFromEnvironment, protectedSecret } from './jellyfin-config.ts';
import type { ProcessingProfile } from './processing.ts';
import { acquireVolumeLease } from './volume-lease.ts';
import { startCoverServer } from './server.ts';

const localDevelopment = process.argv.includes('--local-admin');
const catalogPath = process.env.COVER_ENGINE_CATALOG;
let catalog;
if (catalogPath) {
  const input = await open(catalogPath, 'r');
  try {
    const info = await input.stat();
    if (!info.isFile() || info.size > 32 * 1024 * 1024) throw new Error('Catalog snapshot exceeds the file limit');
    catalog = createCoverCatalog(JSON.parse(await input.readFile('utf8')));
  } finally {
    await input.close();
  }
}
const jellyfin = await jellyfinFromEnvironment(process.env);
if (jellyfin && catalog) throw new Error('Choose a Jellyfin source or a catalog snapshot.');
const production = process.env.NODE_ENV === 'production' || process.env.COVER_ENGINE_CONTAINER === '1';
const tokenFile = process.env.COVER_ENGINE_ADMIN_TOKEN_FILE;
if (production && !tokenFile) throw new Error('Set COVER_ENGINE_ADMIN_TOKEN_FILE to a protected administrator secret file');
const token = tokenFile ? await protectedSecret(tokenFile) : undefined;
if (token !== undefined && Buffer.byteLength(token) < 32) throw new Error('The administrator token must contain at least 32 bytes');
const grantPath = process.env.COVER_ENGINE_ARTWORK_GRANT_SECRET_FILE;
const artworkGrantSecret = grantPath ? await protectedSecret(grantPath) : undefined;
if (artworkGrantSecret && artworkGrantSecret === token) throw new Error('Use a separate secret for Project A artwork grants');
const dataDirectory = process.env.COVER_ENGINE_DATA ?? (localDevelopment ? '.cover-engine-data/dev' : '.cover-engine-data');
const releaseVolume = await acquireVolumeLease(dataDirectory);
const buildRevision = process.env.COVER_ENGINE_BUILD_REVISION;
const service = await startCoverServer({
  buildRevision: buildRevision && /^[a-f0-9]{40}$/.test(buildRevision) ? buildRevision : undefined,
  jellyfin, token, artworkGrantSecret,
  jellyfinSetup: {
    allowedOrigins: (process.env.COVER_ENGINE_JELLYFIN_ALLOWED_ORIGINS ?? '').split(',').map(value => value.trim()).filter(Boolean),
    deviceId: process.env.COVER_ENGINE_JELLYFIN_DEVICE_ID,
    allowLoopbackFixture: localDevelopment && process.env.COVER_ENGINE_JELLYFIN_LOOPBACK_FIXTURE === '1'
  },
  cacheRetentionHours: Number(process.env.COVER_ENGINE_CACHE_RETENTION_HOURS ?? 0),
  derivativeLimitMiB: Number(process.env.COVER_ENGINE_DERIVATIVE_LIMIT_MIB ?? 4096),
  publicOrigin: process.env.COVER_ENGINE_PUBLIC_ORIGIN,
  dataDirectory,
  port: Number(process.env.COVER_ENGINE_PORT ?? 3210),
  catalog,
  localDevelopment,
  generationWorkers: !process.env.COVER_ENGINE_GENERATION_WORKERS ? undefined : Number(process.env.COVER_ENGINE_GENERATION_WORKERS),
  processingProfile: process.env.COVER_ENGINE_PROFILE as ProcessingProfile | undefined,
  imageImportOrigins: (process.env.COVER_ENGINE_IMPORT_ALLOWED_ORIGINS ?? '').split(',').map(origin => origin.trim()).filter(Boolean),
  container: process.env.COVER_ENGINE_CONTAINER === '1'
}).catch(error => {
  releaseVolume();
  throw error;
});
console.log(`Admin URL: ${service.url}/admin`);
if (localDevelopment) console.log('Local development access enabled for this loopback listener.');
else if (tokenFile) console.log('Administrator token authentication enabled.');
else console.log(`Admin token: ${service.token}`);
let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  try { await service.close(); }
  finally { releaseVolume(); }
}
process.once('SIGTERM', () => void stop().catch(error => { console.error(error); process.exitCode = 1; }));
process.once('SIGINT', () => void stop().catch(error => { console.error(error); process.exitCode = 1; }));
