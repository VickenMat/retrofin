import { open } from 'node:fs/promises';
import { createCoverCatalog } from './catalog.ts';
import { jellyfinFromEnvironment } from './jellyfin-config.ts';
import type { ProcessingProfile } from './processing.ts';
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
const service = await startCoverServer({
  jellyfin,
  dataDirectory: process.env.COVER_ENGINE_DATA ?? (localDevelopment ? '.cover-engine-data/dev' : '.cover-engine-data'),
  port: Number(process.env.COVER_ENGINE_PORT ?? 3210),
  catalog,
  localDevelopment,
  generationWorkers: process.env.COVER_ENGINE_GENERATION_WORKERS === undefined ? undefined : Number(process.env.COVER_ENGINE_GENERATION_WORKERS),
  processingProfile: process.env.COVER_ENGINE_PROFILE as ProcessingProfile | undefined,
  container: process.env.COVER_ENGINE_CONTAINER === '1'
});
console.log(`Admin URL: ${service.url}/admin`);
if (localDevelopment) console.log('Local development access enabled for this loopback listener.');
else console.log(`Admin token: ${service.token}`);
let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  await service.close();
}
process.once('SIGTERM', () => void stop().catch(error => { console.error(error); process.exitCode = 1; }));
process.once('SIGINT', () => void stop().catch(error => { console.error(error); process.exitCode = 1; }));
