import { startCoverServer } from './server.ts';

const service = await startCoverServer({ dataDirectory: process.env.COVER_ENGINE_DATA ?? '.cover-engine-data', port: Number(process.env.COVER_ENGINE_PORT ?? 3210) });
console.log(`Admin URL: ${service.url}/admin`);
console.log(`Admin token: ${service.token}`);
console.log('Listening on localhost only. Stop with Ctrl+C.');
