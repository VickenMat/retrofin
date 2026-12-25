import {mkdir,realpath} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {configuredArtwork} from './catalog-artwork.ts';
import {CatalogCache} from './catalog-cache.ts';
import {startInstalledRetroFin} from './installed.ts';

const env=process.env;
const port=Number(env.RETROFIN_PORT??5177);
if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Set a valid RETROFIN_PORT.');
if(!env.RETROFIN_JELLYFIN_URL)throw new Error('Set the trusted RETROFIN_JELLYFIN_URL.');
const origin=env.RETROFIN_PUBLIC_ORIGIN??`http://127.0.0.1:${port}`;
const directory=await realpath(resolve(env.RETROFIN_WEB_DIST??'dist'));
const dataPath=resolve(env.RETROFIN_INSTALL_DATA??'.cover-engine-data/installed');
if(dataPath===directory||dataPath.startsWith(directory+sep))throw new Error('Place the private cache outside the public build directory.');
await mkdir(dataPath,{mode:0o700,recursive:true});
const local=await realpath(dataPath);
if(local===directory||local.startsWith(directory+sep))throw new Error('Place the private cache outside the public build directory.');
const grantFile=env.RETROFIN_COVER_ENGINE_GRANT_SECRET_FILE;
if(grantFile&&(await realpath(grantFile)).startsWith(directory+sep))throw new Error('Place the artwork signing key outside the public build directory.');
const artwork=await configuredArtwork(env);
const cache=new CatalogCache(local);
const server=await startInstalledRetroFin({origin,port,directory,jellyfin:env.RETROFIN_JELLYFIN_URL,cache,artwork,
  preparePosters:env.RETROFIN_POSTER_PREPARATION==='1'}).catch(error=>{cache.close();throw error;});
console.log(`RetroFin for Jellyfin listening on 127.0.0.1:${port} as ${new URL(origin).origin}.`);
function close(){server.close(()=>cache.close());}
process.once('SIGTERM',close);
process.once('SIGINT',close);
