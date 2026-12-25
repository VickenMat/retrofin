import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {issueArtworkGrant} from '../cover-engine/artwork-grant.ts';
import {parseManifest,type ArtworkManifest,type ArtworkSize} from '../src/artwork/manifest.ts';
import {SharedReads} from '../src/navigation/sharedReads.ts';
import {CatalogError,itemId,limitedBytes,object,records,text,trustedBase} from './jellyfin-wire.ts';

const surfaces=['front','spine','back','disc','interior'] as const;
type Surface=typeof surfaces[number];
export type ArtworkAccess={serverId:string;userId:string;mediaId:string;edition?:string};
const unavailable=()=>new CatalogError(404,'Selected artwork is unavailable.');
const versionOf=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0,24);

export class CatalogArtwork {
  private readonly selections=new Map<string,{manifest:ArtworkManifest;expires:number}>();
  private readonly pending=new SharedReads<ArtworkManifest>();
  private readonly base:URL;
  private readonly serverId:string;
  private readonly secret:string;
  constructor(base:URL,serverId:string,secret:string){
    this.base=base;
    this.serverId=serverId;
    this.secret=secret;
  }

  matches(serverId:string):boolean{return serverId.replaceAll('-','')===this.serverId;}

  private async fetch(path:string,access:ArtworkAccess,signal:AbortSignal):Promise<Response>{
    if(!this.matches(access.serverId))throw new CatalogError(409,'This Jellyfin server is outside the configured artwork connection.');
    let response:Response;
    try{
      response=await fetch(new URL(path,this.base),{
        headers:{authorization:issueArtworkGrant(this.secret,access.mediaId,access.userId)},
        redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(2500)])
      });
    }catch(error){
      if(signal.aborted)throw error;
      throw new CatalogError(503,'The configured artwork service could not be reached.');
    }
    if(!response.ok){
      await response.body?.cancel();
      if(response.status===401)throw new CatalogError(502,'Cover Engine rejected the delegated artwork grant.');
      if(response.status===403||response.status===404)throw unavailable();
      throw new CatalogError(502,'Cover Engine could not serve the selected artwork.');
    }
    return response;
  }

  private selected(access:ArtworkAccess,size:ArtworkSize,signal:AbortSignal,refresh:boolean):Promise<ArtworkManifest>{
    const key=[access.serverId,access.userId,access.mediaId,access.edition??'',size].join(':');
    const cached=this.selections.get(key);
    if(!refresh&&cached&&cached.expires>Date.now())return Promise.resolve(cached.manifest);
    return this.pending.read(key,signal,async active=>{
      const path='v1/media/'+access.mediaId+'/manifest?size='+size+
        (size<=400?'&profile=shelf':'')+(access.edition?'&editionId='+encodeURIComponent(access.edition):'');
      const response=await this.fetch(path,access,active);
      let manifest:ArtworkManifest;
      try{
        manifest=parseManifest(JSON.parse(Buffer.from(await limitedBytes(response,512*1024)).toString()),access.mediaId,false,true);
      }catch{throw new CatalogError(502,'Cover Engine returned an invalid artwork manifest.');}
      if(!active.aborted){
        this.remember(key,manifest);
      }
      return manifest;
    });
  }

  private revision(manifest:ArtworkManifest,surface:Surface,size:ArtworkSize):string{
    const ref=manifest.textures[surface];
    return size<=400?versionOf([surface,ref]):versionOf([surface,ref,manifest.crop,manifest.surfaceProvenance?.[surface]]);
  }

  async shelfBatch(access:ReadonlyMap<string,ArtworkAccess>,size:192|400,signal:AbortSignal,editions:ReadonlyMap<string,string|undefined>):Promise<ArtworkManifest[]>{
    if(!access.size)return [];
    const byRaw=new Map([...access.entries()].map(([id,entry])=>[entry.mediaId,{id,entry}]));
    const sources=[...byRaw.values()];
    if(sources.length>24||sources.some(({entry})=>!this.matches(entry.serverId)||entry.userId!==sources[0]!.entry.userId)){
      throw new CatalogError(403,'Artwork does not match the active library.');
    }
    let response:Response;
    try{
      response=await fetch(new URL('v1/artwork/shelf-manifests',this.base),{
        method:'POST',headers:{'content-type':'application/json'},redirect:'error',
        signal:AbortSignal.any([signal,AbortSignal.timeout(2500)]),
        body:JSON.stringify({profile:'shelf',items:sources.map(({entry})=>({
          mediaId:entry.mediaId,editionId:entry.edition,grant:issueArtworkGrant(this.secret,entry.mediaId,entry.userId)
        }))})
      });
    }catch{
      signal.throwIfAborted();
      throw new CatalogError(503,'Cover Engine shelf artwork is temporarily unavailable.');
    }
    if(!response.ok){
      await response.body?.cancel();
      if([401,404,405].includes(response.status))throw new CatalogError(404,'Cover Engine does not offer an available shelf batch route.');
      throw new CatalogError(502,'Cover Engine could not serve shelf artwork.');
    }
    const batch=object(JSON.parse(Buffer.from(await limitedBytes(response,256*1024)).toString()));
    if(batch.version!==1||batch.profile!=='shelf'||!Array.isArray(batch.results)||batch.results.length>sources.length){
      throw new CatalogError(502,'Cover Engine returned an invalid shelf batch.');
    }
    const ready:ArtworkManifest[]=[];
    for(const result of records(batch.results)){
      const source=byRaw.get(text(result.mediaId));
      if(!source||text(result.editionId)!==(source.entry.edition??'')||!['ready','unavailable'].includes(text(result.state)))continue;
      const {id,entry}=source;
      const hasArt=result.state==='ready';
      const manifest=parseManifest({
        version:1,mediaId:entry.mediaId,availability:hasArt?'ready':'missing',
        textures:{front:hasArt?result.front:null,spine:hasArt?result.spine:null,back:null,disc:null,original:null},
        suggestedCase:'dvd',acquisitionStatus:hasArt?'local_imported':'not_started',authenticity:null,alternates:[],provenance:null,crop:null,selectedArtworkId:null
      },entry.mediaId,false,true);
      const key=[entry.serverId,entry.userId,entry.mediaId,entry.edition??'',size].join(':');
      this.remember(key,manifest);
      ready.push(this.project(manifest,id,size,editions.get(id)));
    }
    return ready;
  }

  private remember(key:string,manifest:ArtworkManifest):void{
    this.selections.delete(key);
    this.selections.set(key,{manifest,expires:Date.now()+5000});
    while(this.selections.size>128)this.selections.delete(this.selections.keys().next().value!);
  }

  async manifest(access:ArtworkAccess,id:string,size:ArtworkSize,signal:AbortSignal,editionId?:string):Promise<ArtworkManifest>{
    return this.project(await this.selected(access,size,signal,true),id,size,editionId);
  }

  private project(manifest:ArtworkManifest,id:string,size:ArtworkSize,editionId?:string):ArtworkManifest{
    const textures:ArtworkManifest['textures']={front:null,back:null,spine:null,disc:null,original:null};
    for(const surface of size<=400?(['front','spine'] as const):surfaces){
      const ref=manifest.textures[surface];
      if(ref&&this.file(ref.url,surface)){
        const revision=this.revision(manifest,surface,size);
        textures[surface]={...ref,url:`/catalog-api/cover/${id}/texture/${surface}?size=${size}${editionId?'&edition='+encodeURIComponent(editionId):''}&v=${revision}`};
      }
    }
    textures.insert=textures.interior;
    const revision=versionOf([
      manifest.revision,manifest.availability,manifest.suggestedCase,manifest.displayCase,manifest.acquisitionStatus,manifest.authenticity,
      ...surfaces.map(surface=>textures[surface]?.url.split('&v=')[1]??null)
    ]);
    return {version:1,revision,mediaId:id,suggestedCase:manifest.suggestedCase,displayCase:manifest.displayCase,
      availability:surfaces.some(surface=>textures[surface])?'ready':manifest.availability==='pending_review'?'pending_review':'missing',
      acquisitionStatus:manifest.acquisitionStatus,textures,alternates:[],selectedArtworkId:null,authenticity:manifest.authenticity,provenance:null,crop:null};
  }

  private file(value:string,surface:Surface):string|undefined{
    const match=/^\/v1\/artwork\/[a-f0-9-]{36}\/file\/(front|spine|back|disc|interior)(?:_(192|400|640|1280))?$/.exec(value);
    if(match?.[1]===surface)return value.slice(1);
  }

  async artwork(access:ArtworkAccess,surface:string,size:ArtworkSize,signal:AbortSignal,version?:string){
    if(!surfaces.includes(surface as Surface)||size<=400&&surface!=='front'&&surface!=='spine')throw unavailable();
    const selected=await this.selected(access,size,signal,!version);
    const kind=surface as Surface;
    if(version&&version!==this.revision(selected,kind,size))throw unavailable();
    const ref=selected.textures[kind];
    const path=ref&&this.file(ref.url,kind);
    if(!path)throw unavailable();
    const smaller=size!==1280?path.replace(/_1280$/,'_'+size):path;
    const response=await this.fetch(smaller,access,signal).catch(error=>{
      if(smaller===path||!(error instanceof CatalogError)||error.status!==404)throw error;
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
