import {readFile} from 'node:fs/promises';
import {issueArtworkGrant} from '../cover-engine/artwork-grant.ts';
import {parseManifest,type ArtworkManifest,type ArtworkSize} from '../src/artwork/manifest.ts';
import {CatalogError,itemId,limitedBytes,trustedBase} from './jellyfin-wire.ts';

const surfaces=['front','spine','back','disc','interior'] as const;
type Surface=typeof surfaces[number];
type Access={serverId:string;userId:string;mediaId:string;edition?:string};
const unavailable=()=>new CatalogError(404,'Selected artwork is unavailable.');

export class CatalogArtwork {
  private readonly base:URL;
  private readonly serverId:string;
  private readonly secret:string;
  constructor(base:URL,serverId:string,secret:string){
    this.base=base;
    this.serverId=serverId;
    this.secret=secret;
  }

  private async fetch(path:string,access:Access,signal:AbortSignal):Promise<Response>{
    if(access.serverId.replaceAll('-','')!==this.serverId.replaceAll('-',''))throw unavailable();
    const response=await fetch(new URL(path,this.base),{
      headers:{authorization:issueArtworkGrant(this.secret,access.mediaId,access.userId)},
      redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(2500)])
    });
    if(!response.ok){await response.body?.cancel();throw unavailable();}
    return response;
  }

  private async selected(access:Access,size:ArtworkSize,signal:AbortSignal){
    const response=await this.fetch('v1/media/'+access.mediaId+'/manifest?size='+size+(access.edition?'&editionId='+encodeURIComponent(access.edition):''),access,signal);
    const manifest=parseManifest(JSON.parse(Buffer.from(await limitedBytes(response,128*1024)).toString()),access.mediaId);
    if(manifest.availability!=='ready')throw unavailable();
    return manifest;
  }

  async manifest(access:Access,id:string,size:ArtworkSize,signal:AbortSignal,editionId?:string):Promise<ArtworkManifest>{
    const manifest=await this.selected(access,size,signal);
    const textures:ArtworkManifest['textures']={front:null,back:null,spine:null,disc:null,original:null};
    for(const surface of surfaces){
      const ref=manifest.textures[surface];
      if(ref&&this.file(ref.url,surface))textures[surface]={...ref,url:`/catalog-api/cover/${id}/texture/${surface}?size=${size}${editionId?'&edition='+encodeURIComponent(editionId):''}`};
    }
    textures.insert=textures.interior;
    return {version:1,mediaId:id,suggestedCase:manifest.suggestedCase,displayCase:manifest.displayCase,
      availability:'ready',acquisitionStatus:manifest.acquisitionStatus,textures,alternates:[],
      selectedArtworkId:null,authenticity:manifest.authenticity,provenance:null,crop:null};
  }

  private file(value:string,surface:Surface):string|undefined{
    const match=/^\/v1\/artwork\/[a-f0-9-]{36}\/file\/(front|spine|back|disc|interior)(?:_(192|400|640|1280))?$/.exec(value);
    if(match?.[1]===surface)return value.slice(1);
  }

  async artwork(access:Access,surface:string,size:ArtworkSize,signal:AbortSignal){
    if(!surfaces.includes(surface as Surface))throw unavailable();
    const selected=await this.selected(access,size,signal);
    const ref=selected.textures[surface as Surface];
    const path=ref&&this.file(ref.url,surface as Surface);
    if(!path)throw unavailable();
    // Stock CE-10 manifests use the largest variant. Keep unsuffixed imports intact.
    const smaller=size!==1280?path.replace(/_1280$/,'_'+size):path;
    const response=await this.fetch(smaller,access,signal).catch(error=>{
      if(smaller===path||!(error instanceof CatalogError))throw error;
      return this.fetch(path,access,signal);
    });
    const mime=response.headers.get('content-type')?.split(';')[0]??'';
    if(!/^image\/(jpeg|png|webp|avif)$/.test(mime)){await response.body?.cancel();throw unavailable();}
    return {mime,data:await limitedBytes(response,4*1024*1024)};
  }
}

export async function configuredArtwork(env:NodeJS.ProcessEnv):Promise<CatalogArtwork|undefined>{
  const address=env.RETROFIN_COVER_ENGINE_URL;
  const server=env.RETROFIN_COVER_ENGINE_JELLYFIN_SERVER_ID;
  const secretPath=env.RETROFIN_COVER_ENGINE_GRANT_SECRET_FILE;
  if(!address&&!server&&!secretPath)return;
  const serverId=itemId(server);
  if(!address||!serverId||!secretPath)throw new Error('Set the Cover Engine URL, Jellyfin server ID and grant secret file together.');
  const secret=await readFile(secretPath,'utf8').then(value=>value.trim()).catch(()=>{throw new Error('Could not read the Cover Engine grant secret file.');});
  if(Buffer.byteLength(secret)<32)throw new Error('The Cover Engine grant secret must be at least 32 bytes.');
  return new CatalogArtwork(trustedBase(address),serverId,secret);
}
