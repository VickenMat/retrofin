import type {CatalogCredential} from './catalog-sessions.ts';
import type {CatalogCache} from './catalog-cache.ts';
import {collectLibrary,libraryChunk,LibraryIndex,type LibraryRow,type LibraryChunk} from './library-index.ts';
import {SharedReads} from '../src/navigation/sharedReads.ts';
import {staffPicks,decadeShelves} from './discovery.ts';
import {createHash,randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {catalogDisplayTitle,cleanDisplayName} from '../src/data/displayTitle.ts';
import {CatalogError,CatalogWire,itemId,limitedBytes,number,object,records,strings,text,trustedBase,type Json} from './jellyfin-wire.ts';
import type {CatalogCard,CatalogEdition,CatalogDetails,CatalogDiscovery,CatalogHome,CatalogPage,CatalogSession,CatalogSupplement,EpisodePage,GuideProgram} from '../src/jellyfin/types.ts';
import type {Episode,Title} from '../src/data/media.ts';

const listFields='Genres,DateCreated,DateLastMediaAdded,Studios,OriginalTitle,SortName,PrimaryImageAspectRatio,Tags';
const detailTypes=['Movie','Series','Episode','Season','BoxSet','TvChannel'];
const order:Record<string,string>={name:'SortName',added:'DateCreated',premiere:'PremiereDate',rating:'CommunityRating',critic:'CriticRating',played:'DatePlayed',episodeAdded:'DateLastContentAdded',runtime:'Runtime',parental:'OfficialRating'};
const widths={small:192,cover:320,large:640,scene:1280,portrait:240};
type ImageSize=keyof typeof widths;
type ImageType='Primary'|'Thumb'|'Backdrop'|'Logo';
type Entry={raw:string;type:string;scope?:string};
type Image={raw:string;type:ImageType;owner:string;tag:string;size:ImageSize;index:number};
type PageSnapshot={page:CatalogPage;entries:[string,Entry][];images:[string,Image][]};
type PosterCheck={entry:Entry;signal:AbortSignal;complete:(error?:unknown)=>void};
type Library=CatalogSession['libraries'][number];
type Capability='plays'|'live';
const key=(value:string)=>/^[a-f0-9-]{36}$/.test(value);
const unknownItem=()=>new CatalogError(404,'This item is outside the current catalog.');
const ticks=(value:unknown)=>Math.floor((number(value)??0)/10000);
const runtime=(value:unknown)=>{
  const minutes=Math.round(ticks(value)/60000);
  return minutes>=60?`${Math.floor(minutes/60)}h ${String(minutes%60).padStart(2,'0')}m`:minutes?`${minutes} min`:'';
};
const date=(value:unknown)=>text(value,30).match(/^\d{4}-\d{2}-\d{2}/)?.[0];
const scopeType:Record<string,string>={movies:'Movie',series:'Series',collections:'BoxSet',mixed:'Movie,Series'};
const libraryKinds:Record<string,Library['kind']>={movies:'movies',tvshows:'series',boxsets:'collections',mixed:'movies',folders:'movies',unknown:'movies','':'movies'};
const currentDay=()=>new Date().toISOString().slice(0,10)+'T23:59:59Z';

export class JellyfinCatalog {
  readonly session:CatalogSession;
  private readonly entries=new Map<string,Entry>();
  private readonly entryKeys=new Map<string,string>();
  get artworkServerId(){return this.serverId;}
  get credential():CatalogCredential{return {...this.wire.credential(),serverId:this.serverId,userId:this.userId};}
  private readonly editions=new Map<string,{media:string;source:string}>();
  private readonly libraryRaw=new Map<string,string>();
  private readonly images=new Map<string,Image>();
  private readonly imageKeys=new Map<string,string>();
  private readonly checks=new SharedReads<Json>();
  private readonly variants=new SharedReads<RawImage>();
  private posterChecks:PosterCheck[]=[];
  private posterTimer?:ReturnType<typeof setTimeout>;
  private readonly pages=new SharedReads<CatalogPage>();
  private readonly indexReads=new SharedReads<LibraryIndex>();
  private readonly seedReads=new SharedReads<LibraryChunk>();
  private readonly indexSeeds=new Map<string,{seed:LibraryChunk;until:number}>();
  private readonly indexes=new Map<string,LibraryIndex>();
  private readonly diskIndexes=new Map<string,LibraryIndex>();
  private readonly windowReads=new SharedReads<boolean>();
  private readonly verifiedWindows=new WeakMap<LibraryIndex,Map<string,number>>();
  private readonly recentPages=new Map<string,{page:CatalogPage;until:number}>();
  private readonly persistenceScope:string;
  private readonly persistent?:CatalogCache;
  private readonly imageCache=new Map<string,RawImage>();
  private imageCacheBytes=0;
  private readonly wire:CatalogWire;
  private readonly userId:string;
  private readonly serverId:string;
  private readonly capabilities:ReadonlySet<Capability>;
  constructor(wire:CatalogWire,userId:string,serverId:string,version:string,account:string,
    capabilities:ReadonlySet<Capability>,views:Json[],persistent?:CatalogCache){
    this.wire=wire;this.userId=userId;this.serverId=serverId;this.capabilities=capabilities;this.persistent=persistent;
    this.persistenceScope=createHash('sha256').update([wire.base.href,serverId,userId].join('\n')).digest('hex');
    const libraries:Library[]=[];
    for(const view of views){
      const raw=itemId(view.Id),name=text(view.Name),kind=libraryKinds[text(view.CollectionType).toLowerCase()];
      if(!raw||!name||!kind)continue;
      const id=this.remember(raw,scopeType[kind]??'Movie,Series');
      this.libraryRaw.set(id,raw);
      libraries.push({id,name,kind,preferenceKey:createHash('sha256').update([serverId,userId,raw].join(':')).digest('hex').slice(0,32),customArtwork:this.image(view,'Primary',id,'cover'),mixed:['mixed','folders','unknown',''].includes(text(view.CollectionType).toLowerCase())});
    }
    if(capabilities.has('live'))libraries.push({id:'live',name:'Live TV',kind:'live'});
    this.session={version,account,serverAddress:wire.base.href,libraries,playback:capabilities.has('plays')};
  }
  private remember(raw:string,type:string,scope?:string):string{
    const lookup=type+':'+raw;
    let id=this.entryKeys.get(lookup);
    if(!id){id=randomUUID();this.entryKeys.set(lookup,id);}
    this.entries.delete(id);
    this.entries.set(id,{raw,type,scope});
    while(this.entries.size>5000){
      const oldest=this.entries.entries().next().value!;
      if(this.libraryRaw.has(oldest[0])){this.entries.delete(oldest[0]);this.entries.set(...oldest);continue;}
      this.entries.delete(oldest[0]);this.entryKeys.delete(oldest[1].type+':'+oldest[1].raw);
    }
    return id;
  }
  private image(source:Json,type:ImageType,owner:string,size:ImageSize,index=0):string|undefined{
    const raw=itemId(source.Id);
    const tags=object(source.ImageTags);
    const tag=text(type==='Backdrop'?strings(source.BackdropImageTags,2)[index]:tags[type],80);
    if(!raw||!tag)return;
    return this.imageUrl(raw,type,tag,owner,size,index);
  }
  private imageUrl(raw:string,type:ImageType,tag:string,owner:string,size:ImageSize,index=0):string{
    const lookup=[raw,type,tag,owner,size,index].join(':');
    let id=this.imageKeys.get(lookup);
    if(!id){id=randomUUID();this.imageKeys.set(lookup,id);}
    this.images.delete(id);
    this.images.set(id,{raw,type,tag,owner,size,index});
    while(this.images.size>4096){
      const [old,image]=this.images.entries().next().value!;
      this.images.delete(old);this.imageKeys.delete([image.raw,image.type,image.tag,image.owner,image.size,image.index].join(':'));
    }
    return '/catalog-api/art/'+id;
  }
  private request(path:string,query:Record<string,string>,signal:AbortSignal){
    return this.wire.json(path,{...query,userId:this.userId},signal);
  }
  private fields(detail=false):Record<string,string>{
    return {fields:detail?'Overview,Genres,Studios,People,DateCreated,DateLastMediaAdded,Chapters,MediaStreams,MediaSources,Height,Width,Tags,Taglines,ExternalUrls,RemoteTrailers,OriginalTitle,SortName,PrimaryImageAspectRatio':listFields,
      enableUserData:'true',enableImageTypes:'Primary,Thumb,Backdrop,Logo',imageTypeLimit:detail?'2':'1'};
  }
  private guideProgram(raw:Json):GuideProgram|undefined{
    const title=text(raw.Name),start=Date.parse(text(raw.StartDate,40)),end=Date.parse(text(raw.EndDate,40));
    return title&&Number.isFinite(start)&&Number.isFinite(end)&&end>start?{title,start,end}:undefined;
  }
  private card(raw:Json,detail=false,scope?:string):CatalogCard|undefined{
    const rawId=itemId(raw.Id), title=catalogDisplayTitle(text(raw.Name),text(raw.OriginalTitle),text(raw.SortName)), type=text(raw.Type);
    if(!rawId||!title||!detailTypes.includes(type))return;
    const mediaId=this.remember(rawId,type,scope);
    const direct=this.image(raw,'Primary',mediaId,detail?'large':'cover');
    const poster=direct??(type==='Movie'||type==='Series'?this.image(raw,'Thumb',mediaId,detail?'large':'cover')??this.image(raw,'Backdrop',mediaId,detail?'large':'cover'):undefined);
    const user=object(raw.UserData);
    const base={id:mediaId,title,poster,watched:user.Played===true,favorite:user.IsFavorite===true};
    if(type==='BoxSet')return {...base,kind:'collection'};
    if(type==='TvChannel'){
      const program=object(raw.CurrentProgram), window=this.guideProgram(program);
      const now=Date.now();
      const progress=window&&window.start<=now&&now<window.end?Math.round(100*(now-window.start)/(window.end-window.start)):undefined;
      const programArtwork=itemId(program.ChannelId)===rawId?this.image(program,'Primary',mediaId,'cover'):undefined;
      return {...base,kind:'channel',logo:this.image(raw,'Logo',mediaId,'cover'),poster:poster??programArtwork,
        summary:text(program.Name),channelNumber:text(raw.ChannelNumber,32),progress};
    }
    const series=type==='Series'||type==='Episode'||type==='Season';
    const seriesRaw=itemId(raw.SeriesId);
    const item=series&&seriesRaw?this.remember(seriesRaw,'Series',scope):mediaId;
    const tags=strings(raw.Tags);
    const packaging=tags.map(tag=>tag.toLowerCase()).find(tag=>['retrofin case: uhd','retrofin case: blu-ray','retrofin case: dvd'].includes(tag));
    const format=packaging==='retrofin case: uhd'?'UHD':packaging==='retrofin case: blu-ray'?'Blu-ray':'DVD';
    const genres=strings(raw.Genres);
    const position=ticks(user.PlaybackPositionTicks);
    const duration=ticks(raw.RunTimeTicks);
    const progress=Math.round(Math.min(100,number(user.PlayedPercentage)??(position&&duration?100*position/duration:0)));
    const streams=records(raw.MediaStreams);
    const people=records(raw.People).slice(0,64);
    const names=(kind:string)=>people.filter(person=>person.Type===kind).map(person=>text(person.Name)).filter(Boolean);
    const actualPoster=type==='Episode'&&seriesRaw&&text(raw.SeriesPrimaryImageTag)?this.imageUrl(seriesRaw,'Primary',text(raw.SeriesPrimaryImageTag),mediaId,'cover'):poster;
    const runtimeLabel=series&&type==='Series'&&number(raw.ChildCount)?`${raw.ChildCount} seasons`:runtime(raw.RunTimeTicks);
    const remaining=duration>position&&position?Math.ceil((duration-position)/60000):0;
    const domainLibraries=this.session.libraries.filter(library=>library.kind===(series?'series':'movies')||library.mixed);
    const library=scope?domainLibraries.find(candidate=>this.libraryRaw.get(candidate.id)===scope):domainLibraries.length===1?domainLibraries[0]:undefined;
    const media:Title={id:item,libraryPreferenceKey:library?.preferenceKey,preferenceKey:createHash('sha256').update([this.serverId,this.userId,series&&seriesRaw?seriesRaw:rawId].join(':')).digest('hex').slice(0,32),sortName:cleanDisplayName(text(raw.SortName))||undefined,posterRatio:direct?number(raw.PrimaryImageAspectRatio):poster?1.78:undefined,name:type==='Episode'?cleanDisplayName(text(raw.SeriesName))||title:title,kind:series?'series':'movie',year:number(raw.ProductionYear)??0,
      runtime:runtimeLabel,runtimeMs:duration||undefined,rating:text(raw.OfficialRating),genre:genres[0]??'',genres,format,kicker:'',palette:'',mark:'',art:'',shelf:'',
      synopsis:text(raw.Overview,8000),tagline:detail?strings(raw.Taglines,1)[0]:undefined,premiereDate:date(raw.PremiereDate),dateAdded:date(raw.DateCreated),dateEpisodeAdded:date(raw.DateLastMediaAdded),
      datePlayed:date(user.LastPlayedDate),studio:text(records(raw.Studios)[0]?.Name),studios:records(raw.Studios).map(value=>text(value.Name)).filter(Boolean),
      resolution:number(raw.Height)??number(streams.find(value=>value.Type==='Video')?.Height),communityRating:number(raw.CommunityRating),criticRating:number(raw.CriticRating),
      status:text(raw.Status),videoType:text(raw.VideoType),tags,poster:actualPoster,connected:true,
      backdrop:detail?this.image(raw,'Backdrop',mediaId,'scene'):undefined,alternateBackdrop:detail?this.image(raw,'Backdrop',mediaId,'scene',1):undefined,logo:detail?this.image(raw,'Logo',mediaId,'large'):undefined,
      trailer:text(records(raw.RemoteTrailers)[0]?.Url,1200),providerLinks:records(raw.ExternalUrls).map(link=>({name:text(link.Name),url:text(link.Url,1200)})),
      audioLanguages:streams.filter(value=>value.Type==='Audio').map(value=>text(value.Language)).filter(Boolean),
      subtitleLanguages:streams.filter(value=>value.Type==='Subtitle').map(value=>text(value.Language)).filter(Boolean),
      director:names('Director').join(', '),writers:names('Writer'),
      people:people.flatMap(person=>{
        const id=itemId(person.Id),name=text(person.Name),tag=text(person.PrimaryImageTag,80);
        return name?[{name,character:text(person.Role)||text(person.Type),portrait:id&&tag?this.imageUrl(id,'Primary',tag,mediaId,'portrait'):undefined}]:[];
      }),
      chapters:records(raw.Chapters).map((chapter,index)=>({title:cleanDisplayName(text(chapter.Name)),number:index+1})).filter(chapter=>Boolean(chapter.title))};
    return {...base,id:item,title:media.name,poster:actualPoster,kind:media.kind,media,remaining:remaining?`${remaining}m left`:undefined,
      resume:position&&user.Played!==true?{title,positionMs:position,progress,episodeId:type==='Episode'?mediaId:undefined}:undefined};
  }
  private items(raw:Json,offset:number,scope?:string):CatalogPage{
    const items=records(raw.Items);
    const cards=items.slice(0,48).flatMap(value=>{const card=this.card(value,false,scope);return card?[card]:[];});
    const total=number(raw.TotalRecordCount)??offset+items.length;
    return {items:cards,total,next:items.length&&offset+items.length<total?offset+items.length:null};
  }
  private async shelf(path:string,query:Record<string,string>,offset:number,signal:AbortSignal,scope?:string):Promise<CatalogPage>{
    const started=performance.now();
    const data=await this.request(path,{...this.fields(),enableTotalRecordCount:'true',...query,startIndex:String(offset)},signal);
    const retrieved=performance.now();
    const page=this.items(data,offset,scope);
    page.timing={retrievalMs:Math.round(retrieved-started),normalizationMs:Math.round(performance.now()-retrieved)};
    return page;
  }
  private scoped(query:URLSearchParams):{parentId?:string;type:string;live:boolean}{
    const library=query.get('library')??'';
    const entry=this.session.libraries.find(value=>value.id===library);
    if(entry)return {parentId:this.libraryRaw.get(library),type:scopeType[entry.mixed?'mixed':entry.kind]??'Movie,Series',live:entry.kind==='live'};
    if(library)throw unknownItem();
    const collection=query.get('collection');
    if(collection){
      const value=this.entries.get(collection);
      if(value?.type!=='BoxSet')throw unknownItem();
      return {parentId:value.raw,type:'Movie,Series',live:false};
    }
    return {type:'Movie,Series',live:false};
  }
  async suggestions(query:string,signal:AbortSignal):Promise<CatalogPage>{
    const searchTerm=text(query,150);
    if(!searchTerm)return {items:[],next:null,total:0};
    return this.shelf('Items',{searchTerm,includeItemTypes:'Movie,Series',recursive:'true',collapseBoxSetItems:'false',
      sortBy:'SortName',limit:'6',fields:'Genres,OriginalTitle,SortName,PrimaryImageAspectRatio,Tags',enableImageTypes:'Primary,Thumb,Backdrop',enableTotalRecordCount:'false'},0,signal);
  }
  async browsePage(query:URLSearchParams,signal:AbortSignal,refresh:boolean):Promise<CatalogPage>{
    const library=query.get('library');
    const parent=library?this.libraryRaw.get(library):undefined;
    if(!parent||Number(query.get('start')??0)>1536||query.get('rail')||query.get('search')||query.get('related'))return this.page(query,signal);
    const canonical=new URLSearchParams(query);
    canonical.set('library',parent);
    canonical.sort();
    const id=createHash('sha256').update(canonical.toString()).digest('hex');
    const current=this.recentPages.get(id);
    if(!refresh&&current&&current.until>Date.now()&&current.page.items.every(item=>this.entries.has(item.id))){
      return {...current.page,source:'memory'};
    }
    return this.pages.read(id+(refresh?':refresh':':initial'),signal,async active=>{
      if(!refresh&&!current){
        const disk=this.persistent?.get(this.persistenceScope,'page',id);
        if(disk){
          let snapshot:PageSnapshot|undefined;
          try{snapshot=JSON.parse(Buffer.from(disk.body).toString()) as PageSnapshot;}catch{}
          const cached=snapshot?await this.restorePage(snapshot,parent,active):undefined;
          if(cached){
            this.rememberPage(id,cached);
            return {...cached,source:'disk'};
          }
          this.persistent?.delete(this.persistenceScope,'page',id);
        }
      }
      const fresh=await this.page(query,active);
      active.throwIfAborted();
      this.rememberPage(id,fresh);
      if(this.persistent&&fresh.items.length&&fresh.items.every(item=>item.kind==='movie'||item.kind==='series')){
        const snapshot=this.snapshotPage(fresh);
        this.persistent.put(this.persistenceScope,'page',id,{body:Buffer.from(JSON.stringify(snapshot)),mime:'application/json',etag:''});
      }
      return {...fresh,source:'upstream'};
    });
  }
  private rememberPage(id:string,page:CatalogPage):void{
    this.recentPages.delete(id);
    this.recentPages.set(id,{page,until:Date.now()+15_000});
    while(this.recentPages.size>24)this.recentPages.delete(this.recentPages.keys().next().value!);
  }
  private snapshotPage(page:CatalogPage):PageSnapshot {
    const entries=new Map<string,Entry>(),images=new Map<string,Image>();
    const saveEntry=(key:string)=>{const value=this.entries.get(key);if(value)entries.set(key,value);};
    JSON.stringify(page.items,(_key,value:unknown)=>{
      if(typeof value!=='string')return value;
      if(key(value))saveEntry(value);
      const imageId=/^\/catalog-api\/art\/([a-f0-9-]{36})$/.exec(value)?.[1];
      const image=imageId&&this.images.get(imageId);
      if(image&&imageId){images.set(imageId,image);saveEntry(image.owner);}
      return value;
    });
    return {page:{items:page.items,next:page.next,total:page.total},entries:[...entries],images:[...images]};
  }
  private async restorePage(snapshot:PageSnapshot,parent:string,signal:AbortSignal):Promise<CatalogPage|undefined>{
    const ids=new Map(snapshot.entries);
    const wanted=snapshot.page.items.map(item=>ids.get(item.id)).filter((value):value is Entry=>Boolean(value));
    if(!wanted.length||wanted.length!==snapshot.page.items.length||wanted.length>48)return;
    const current=await this.authorizedSet(wanted.map(entry=>entry.raw),signal,parent);
    if(wanted.some(entry=>current.get(entry.raw)?.Type!==entry.type))return;
    for(const [,image] of snapshot.images){
      if(image.raw!==ids.get(image.owner)?.raw)continue;
      const row=current.get(image.raw);
      if(!row)continue;
      const tag=text(image.type==='Backdrop'?strings(row.BackdropImageTags,2)[image.index]:object(row.ImageTags)[image.type],80);
      if(tag!==image.tag)return;
    }
    signal.throwIfAborted();
    const replacements=new Map(snapshot.entries.map(([old,entry])=>[old,this.remember(entry.raw,entry.type,entry.scope)]));
    for(const [old,image] of snapshot.images){
      const owner=replacements.get(image.owner);
      if(owner)replacements.set('/catalog-api/art/'+old,this.imageUrl(image.raw,image.type,image.tag,owner,image.size,image.index));
    }
    return JSON.parse(JSON.stringify(snapshot.page,(_key,value)=>typeof value==='string'?replacements.get(value)??value:value)) as CatalogPage;
  }

  private async authorizedSet(ids:readonly string[],signal:AbortSignal,parent?:string):Promise<Map<string,Json>>{
    const payload=await this.request('Items',{
      ids:ids.join(','),limit:String(ids.length),recursive:'true',collapseBoxSetItems:'false',
      includeItemTypes:'Movie,Series',enableUserData:'false',enableTotalRecordCount:'false',
      ...(parent?{parentId:parent,enableImages:'true',enableImageTypes:'Primary,Thumb,Backdrop,Logo',imageTypeLimit:'2'}:{enableImages:'false'})
    },signal);
    const requested=new Set(ids);
    return new Map(records(payload.Items).flatMap(row=>{
      const id=itemId(row.Id);
      return id&&requested.has(id)?[[id,row] as const]:[];
    }));
  }

  async page(query:URLSearchParams,signal:AbortSignal):Promise<CatalogPage>{
    const options=await this.pageOptions(query,signal);
    return options.path?this.shelf(options.path,options.query,options.start,signal,options.parentId):{items:[],next:null,total:0};
  }

  async checkLibrary(library:string,signal:AbortSignal):Promise<void>{
    const parent=this.libraryRaw.get(library);
    if(!parent)throw unknownItem();
    const views=await this.request('UserViews',{},signal);
    if(!records(views.Items).some(view=>itemId(view.Id)===parent)){
      throw new CatalogError(401,'Jellyfin no longer grants this library to the connected account.');
    }
  }

  async libraryIndex(query:URLSearchParams,signal:AbortSignal):Promise<CatalogPage>{
    const library=this.session.libraries.find(value=>value.id===query.get('library'));
    if(!library||library.kind!=='movies'||library.mixed)throw unknownItem();
    const size=Number(query.get('size')??100), start=Number(query.get('start')??0);
    if(![100,200,500].includes(size)||!Number.isSafeInteger(start)||start<0||start>2_000_000||start%size!==0){
      throw new CatalogError(400,'Choose a valid library page.');
    }
    if(['search','rail','collection','related','favorite'].some(key=>query.has(key)))throw new CatalogError(400,'Choose a movie library.');
    const request=await this.pageOptions(query,signal);
    const parent=this.libraryRaw.get(library.id)!;
    const {limit:_limit,...filters}=request.query;
    const canonical=new URLSearchParams({...filters,parentId:parent});
    canonical.sort();
    const key=createHash('sha256').update(canonical.toString()).digest('hex');
    const started=performance.now();
    const grouped=query.get('group')==='genre', partial=query.get('partial')==='1'&&start===0&&!query.get('primary');
    const refresh=query.get('refresh')==='1';
    const primary=text(query.get('primary'),140).toLocaleLowerCase();
    const preview=grouped&&!primary?Number(query.get('overview')??0):0;
    if(!Number.isInteger(preview)||preview<0||preview>160)throw new CatalogError(400,'Choose a valid genre preview size.');
    const windowFor=(index:LibraryIndex)=>{
      if(preview)return {...index.preview(preview),total:index.total};
      return {...index.page(start,size,grouped,primary),genres:undefined};
    };
    const verificationKey=[grouped,primary,preview].join(':');
    const defaultIndex=canonical.toString()===new URLSearchParams({
      collapseBoxSetItems:'false',includeItemTypes:'Movie',parentId:parent,recursive:'true',sortBy:'SortName',sortOrder:'Ascending'
    }).toString();
    const read=async(offset:number,limit:number,active:AbortSignal)=>{
      try{
        return libraryChunk(await this.request('Items',{
          ...filters,limit:String(limit),startIndex:String(offset),enableTotalRecordCount:'true',enableUserData:'true',
          fields:'Genres,SortName,OriginalTitle,PrimaryImageAspectRatio,Tags',enableImageTypes:'Primary,Thumb,Backdrop',imageTypeLimit:'1'
        },active));
      }catch(error){
        active.throwIfAborted();
        if(error instanceof CatalogError)throw error;
        throw new CatalogError(502,'Jellyfin interrupted the catalog response.');
      }
    };
    const seed=(active:AbortSignal,force=false)=>this.seedReads.read(force?key+':fresh':key,active,async shared=>{
      const previous=this.indexSeeds.get(key);
      if(!force&&previous&&previous.until>Date.now())return previous.seed;
      const first=await read(0,18,shared);
      shared.throwIfAborted();
      this.indexSeeds.delete(key);
      this.indexSeeds.set(key,{seed:first,until:Date.now()+15_000});
      while(this.indexSeeds.size>4)this.indexSeeds.delete(this.indexSeeds.keys().next().value!);
      return first;
    });
    const complete=(active:AbortSignal)=>this.indexReads.read(key,active,async shared=>{
      const initial=await seed(shared,refresh);
      try{
        const index=await collectLibrary(initial,read,shared);
        shared.throwIfAborted();
        this.indexes.delete(key);
        this.indexes.set(key,index);
        while(this.indexes.size>3||[...this.indexes.values()].reduce((total,value)=>total+value.total,0)>Math.max(index.total,100_000)){
          this.indexes.delete(this.indexes.keys().next().value!);
        }
        if(defaultIndex){this.diskIndexes.delete(key);this.storeIndex(key,index);}
        return index;
      }catch(error){this.indexSeeds.delete(key);throw error;}
    });

    let source:CatalogPage['source']='upstream';
    let index=this.indexes.get(key);
    // Completed in-session pages share Eta's short authorization window.
    if(index&&Date.now()-index.refreshedAt<15_000&&!refresh)source='memory';
    else if(!index&&defaultIndex&&this.persistent&&!refresh){
      const restored=this.diskIndexes.get(key)??this.loadIndex(key);
      if(restored){
        this.diskIndexes.set(key,restored);
        while(this.diskIndexes.size>2)this.diskIndexes.delete(this.diskIndexes.keys().next().value!);
        const window=windowFor(restored);
        const rows=partial?window.rows.slice(0,18):window.rows;
        if(await this.verifyIndexWindow(key,restored,rows,parent,window.start,verificationKey,signal)){
          if(rows.length<window.rows.length)return this.indexPage(rows,window.total,window.start,size,false,parent,'disk',started,window.continued);
          index=restored;source='disk';
        }else{
          this.diskIndexes.delete(key);
          this.persistent.delete(this.persistenceScope,'index',key);
        }
      }
    }
    if(source==='upstream'&&index&&!refresh){
      const window=windowFor(index);
      const rows=partial?window.rows.slice(0,18):window.rows;
      if(await this.verifyIndexWindow(key,index,rows,parent,window.start,verificationKey,signal)){
        if(rows.length<window.rows.length)return this.indexPage(rows,window.total,window.start,size,false,parent,'memory',started,window.continued);
        source='memory';
      }else{
        this.indexes.delete(key);
        this.indexSeeds.delete(key);
      }
    }
    if(source==='upstream'&&partial){
      const first=await seed(signal);
      if(first.consumed===first.total)index=new LibraryIndex(first.items,first.total,Date.now());
      else return this.indexPage(first.items,first.total,0,size,false,parent,source,started);
    }else if(source==='upstream')index=await complete(signal);
    if(!index)index=await complete(signal);
    const window=windowFor(index);
    const page=this.indexPage(window.rows,window.total,window.start,size,true,parent,source,started,window.continued);
    page.genres=window.genres;
    if(page.index&&Date.now()-index.refreshedAt>=300_000)page.index.stale=true;
    return page;
  }

  private indexPage(rows:LibraryRow[],total:number,start:number,size:number,complete:boolean,parent:string,
    source:CatalogPage['source'],started:number,continued?:string):CatalogPage{
    const read=performance.now();
    const items=rows.flatMap(row=>{const card=this.card(row,false,parent);return card?[card]:[];});
    return {items,total,next:complete&&start+size<total?start+size:null,index:{start,complete,continued},source,
      timing:{retrievalMs:Math.round(read-started),normalizationMs:Math.round(performance.now()-read)}};
  }

  private verifyIndexWindow(key:string,index:LibraryIndex,rows:LibraryRow[],parent:string,start:number,projection:string,signal:AbortSignal){
    let windows=this.verifiedWindows.get(index);
    if(!windows){windows=new Map();this.verifiedWindows.set(index,windows);}
    const verified=windows;
    const windowKey=[start,rows.length,projection].join(':');
    if((verified.get(windowKey)??0)>Date.now())return Promise.resolve(true);
    return this.windowReads.read([key,index.refreshedAt,windowKey].join(':'),signal,async active=>{
      const allowed=await this.validateIndexRows(rows,parent,active);
      if(allowed&&!active.aborted){
        verified.delete(windowKey);
        verified.set(windowKey,Date.now()+15_000);
        while(verified.size>24)verified.delete(verified.keys().next().value!);
      }
      return allowed;
    });
  }

  private async validateIndexRows(rows:LibraryRow[],parent:string,signal:AbortSignal):Promise<boolean>{
    const size=112;
    for(let offset=0;offset<rows.length;offset+=size*3){
      const batches=[0,1,2].map(i=>rows.slice(offset+i*size,offset+(i+1)*size)).filter(batch=>batch.length);
      const valid=await Promise.all(batches.map(async batch=>{
        const allowed=await this.authorizedSet(batch.map(row=>row.Id),signal,parent);
        return batch.every(row=>{
          const actual=allowed.get(row.Id);
          return actual?.Type===row.Type&&text(actual.Name)===row.Name&&
            ['Primary','Thumb'].every(type=>text(object(actual.ImageTags)[type],80)===text(object(row.ImageTags)[type],80))&&
            (strings(actual.BackdropImageTags,1)[0]??'')===(strings(row.BackdropImageTags,1)[0]??'');
        });
      }));
      if(valid.includes(false))return false;
    }
    return true;
  }

  private storeIndex(key:string,index:LibraryIndex):void{
    if(!this.persistent||index.total>10_000)return;
    const chunks=Math.ceil(index.total/160);
    const revisions:string[]=[];
    for(let i=0;i<chunks;i++){
      const body=Buffer.from(JSON.stringify(index.ordered.slice(i*160,(i+1)*160)));
      const etag=createHash('sha256').update(body).digest('base64url');
      revisions.push(etag);
      const chunkKey=key+':'+i;
      if(this.persistent.get(this.persistenceScope,'index',chunkKey)?.etag!==etag){
        this.persistent.put(this.persistenceScope,'index',chunkKey,{body,mime:'application/json',etag});
      }
    }
    const body=Buffer.from(JSON.stringify({total:index.total,chunks,revisions,at:index.refreshedAt}));
    this.persistent.put(this.persistenceScope,'index',key,{body,mime:'application/json',etag:''});
  }

  private loadIndex(key:string):LibraryIndex|undefined{
    if(!this.persistent)return;
    const meta=this.persistent.get(this.persistenceScope,'index',key);
    if(!meta)return;
    try{
      const {total,chunks,revisions,at}=JSON.parse(Buffer.from(meta.body).toString());
      if(!Number.isInteger(total)||total<0||total>10_000||chunks!==Math.ceil(total/160)||!Number.isFinite(at))return;
      if(!Array.isArray(revisions)||revisions.length!==chunks)return;
      const rows:LibraryRow[]=[];
      for(let i=0;i<chunks;i++){
        const part=this.persistent.get(this.persistenceScope,'index',key+':'+i);
        if(!part||part.etag!==revisions[i])return;
        rows.push(...JSON.parse(Buffer.from(part.body).toString()) as LibraryRow[]);
      }
      return new LibraryIndex(rows,total,at);
    }catch{return undefined;}
  }

  private async pageOptions(query:URLSearchParams,signal:AbortSignal):Promise<{path:string;query:Record<string,string>;start:number;parentId?:string}>{
    const start=Number(query.get('start')??0);
    if(!Number.isInteger(start)||start<0||start>2_000_000)throw new CatalogError(400,'Invalid catalog page.');
    const scope=this.scoped(query);
    const collection=query.get('collection');
    if(collection)await this.authorize(collection,signal);
    const search=text(query.get('search'),150);
    const size=query.get('rail')==='1'||query.get('group')==='genre'&&start===0?'24':'48';
    const rail=query.get('rail');
    const mediaType=rail==='movies'||rail==='added-movies'?'Movie':rail==='series'||rail==='added-series'?'Series':scope.type;
    if(scope.live)return {path:'LiveTv/Channels',query:{limit:size,addCurrentProgram:'true',sortBy:'SortName',sortOrder:query.get('direction')==='desc'?'Descending':'Ascending'},start};
    const sort=order[query.get('sort')??'name']??'SortName';
    const final:Record<string,string>={includeItemTypes:mediaType,recursive:'true',collapseBoxSetItems:'false',limit:size,sortBy:sort==='SortName'?sort:sort+',SortName',sortOrder:query.get('direction')==='desc'?'Descending':'Ascending'};
    if(scope.parentId){final.parentId=scope.parentId;}
    if(rail==='movies'||rail==='series')final.maxPremiereDate=currentDay();
    if(search){final.searchTerm=search;}
    for(const [local,remote,valid] of [
      ['genre','genres',/^[^,]+$/],['year','years',/^\d{4}$/],['rating','officialRatings',/^[^,]+$/],['tag','tags',/^[^,]+$/],['studio','studios',/^[^,]+$/],
      ['audio','audioLanguages',/^[^,]+$/],['subtitle','subtitleLanguages',/^[^,]+$/]
    ] as const){
      const value=text(query.get(local),140);
      if(value&&valid.test(value)&&(this.session.version.startsWith('12.')||!['audio','subtitle'].includes(local)))final[remote]=value;
    }
    for(const [local,remote,levels] of [
      ['community','minCommunityRating',[5,6,7,8,9]],
      ['critic','minCriticRating',[40,50,60,70,80,90]],
      ['resolution','minHeight',[720,1080,2160]]
    ] as const){
      const value=Number(query.get(local));
      if((levels as readonly number[]).includes(value))final[remote]=String(value);
    }
    const genreId=query.get('genreId');
    if(genreId){
      const genre=itemId(genreId);
      if(!genre)throw unknownItem();
      final.genreIds=genre;
    }
    if(query.get('state')==='watched')final.isPlayed='true';
    if(query.get('state')==='unwatched')final.isPlayed='false';
    if(query.get('state')==='favorite')final.isFavorite='true';
    if(rail==='continue')return {path:'UserItems/Resume',query:{limit:size,...(scope.parentId?{parentId:scope.parentId}:{}),includeItemTypes:'Movie,Episode'},start,parentId:scope.parentId};
    if(query.get('state')==='resume')final.filters='IsResumable';
    const related=query.get('related');
    if(related){
      const {entry}=await this.authorize(related,signal);
      const rows=await this.similar(entry,signal);
      const ids=records(rows.Items).map(row=>itemId(row.Id)).filter((id):id is string=>Boolean(id)&&id!==entry.raw);
      if(!ids.length)return {path:'',query:{},start};
      final.ids=ids.join(',');
    }
    return {path:'Items',query:final,start,parentId:scope.parentId};
  }
  async facets(query:URLSearchParams,signal:AbortSignal){
    const scope=this.scoped(query);
    const collection=query.get('collection');
    if(collection)await this.authorize(collection,signal);
    if(scope.live)return {};
    const options={includeItemTypes:scope.type,...(scope.parentId?{parentId:scope.parentId}:{})};
    const [legacy,modern]=await Promise.all([
      this.request('Items/Filters',options,signal),
      this.request('Items/Filters2',{...options,recursive:'true'},signal).catch(error=>{
        if(error instanceof CatalogError&&[404,502,503,504].includes(error.status))return {};
        throw error;
      })
    ]);
    const data=object(modern);
    const genres=records(data.Genres).flatMap(entry=>{
      const raw=itemId(entry.Id),name=text(entry.Name);
      if(!raw||!name)return [];
      return [{id:raw,name}];
    });
    return {genres,years:Array.isArray(legacy.Years)?legacy.Years.filter(value=>Number.isInteger(value)).slice(0,300):[],
      ratings:strings(legacy.OfficialRatings,100),tags:strings(legacy.Tags,100),audio:strings(data.AudioLanguages,40),subtitle:strings(data.SubtitleLanguages,40)};
  }
  async home(signal:AbortSignal,sections?:ReadonlySet<string>):Promise<CatalogHome>{
    const video=(includeItemTypes:string,sortBy:string)=>this.shelf('Items',{includeItemTypes,sortBy,sortOrder:'Descending',limit:'16',
      recursive:'true',collapseBoxSetItems:'false',...(sortBy==='PremiereDate'?{maxPremiereDate:currentDay()}:{} )},0,signal).then(page=>page.items);
    const supportsMovies=this.session.libraries.some(library=>library.kind==='movies'||library.mixed);
    const supportsShows=this.session.libraries.some(library=>library.kind==='series'||library.mixed);
    const includes=(section:string)=>!sections||sections.has(section);
    const [resume,movies,series,addedMovies,addedSeries,live]=await Promise.all([
      includes('continue')?this.shelf('UserItems/Resume',{includeItemTypes:'Movie,Episode',limit:'16'},0,signal):{items:[]},
      supportsMovies&&includes('movies')?video('Movie','PremiereDate'):[],
      supportsShows&&includes('series')?video('Series','PremiereDate'):[],
      supportsMovies&&includes('added-movies')?video('Movie','DateCreated'):[],
      supportsShows&&includes('added-series')?video('Series','DateCreated'):[],
      this.capabilities.has('live')&&includes('live')?this.shelf('LiveTv/Channels',{limit:'16',addCurrentProgram:'true'},0,signal).then(page=>page.items):[]
    ]);
    return {resume:resume.items,movies,series,addedMovies,addedSeries,live};
  }
  async discovery(sections:ReadonlySet<string>,signal:AbortSignal):Promise<CatalogDiscovery>{
    const library=this.session.libraries.find(value=>value.kind==='movies'&&!value.mixed);
    const parent=library&&this.libraryRaw.get(library.id);
    const wantIndex=sections.has('staff')||sections.has('decades');
    const shelves=(includeItemTypes:string,limit:string,extra:Record<string,string>={})=>
      this.shelf('Items',{includeItemTypes,limit,recursive:'true',collapseBoxSetItems:'false',sortBy:'SortName',...extra},0,signal);
    const [index,directors,franchises,favorites]=await Promise.all([
      wantIndex&&library&&parent?this.discoveryIndex(library.id,parent,signal):undefined,
      sections.has('directors')&&parent?shelves('Movie','48',{parentId:parent,fields:listFields+',People'}):undefined,
      sections.has('franchises')?shelves('BoxSet','24'):undefined,
      sections.has('favorites')?shelves('Movie,Series','24',{isFavorite:'true'}):undefined
    ]);
    const result:CatalogDiscovery={};
    if(directors)result.directors=directors.items.filter(card=>card.media?.director).map(card=>({...card,shelfLabel:card.media!.director!.split(', ')[0]}));
    if(franchises)result.franchises=franchises.items;
    if(favorites)result.favorites=favorites.items;
    if(index&&parent){
      const picks=sections.has('staff')?staffPicks(index.ordered,new Date().toISOString().slice(0,10)):[];
      const decades=sections.has('decades')?decadeShelves(index.ordered):[];
      const candidates=[...new Map([...picks,...decades.map(({row})=>row)].map(row=>[row.Id,row])).values()];
      const allowed=new Map<string,Json>();
      for(let offset=0;offset<candidates.length;offset+=100){
        const batch=await this.authorizedSet(candidates.slice(offset,offset+100).map(row=>row.Id),signal,parent);
        for(const [id,item] of batch)allowed.set(id,item);
      }
      const card=(row:LibraryRow,label?:string)=>{
        if(allowed.get(row.Id)?.Type!==row.Type)return [];
        const found=this.card(row,false,parent);
        return found?[{...found,shelfLabel:label}]:[];
      };
      if(sections.has('staff'))result.staff=picks.flatMap(row=>card(row));
      if(sections.has('decades'))result.decades=decades.flatMap(({row,label})=>card(row,label));
    }
    return result;
  }
  private async discoveryIndex(library:string,parent:string,signal:AbortSignal){
    const key=createHash('sha256').update(new URLSearchParams({
      collapseBoxSetItems:'false',includeItemTypes:'Movie',parentId:parent,recursive:'true',sortBy:'SortName',sortOrder:'Ascending'
    }).toString()).digest('hex');
    const active=this.indexes.get(key);
    if(active&&Date.now()-active.refreshedAt<15_000)return active;
    await this.libraryIndex(new URLSearchParams({library,start:'0',size:'100'}),signal);
    return this.indexes.get(key)??this.diskIndexes.get(key);
  }
  private async authorize(id:string,signal:AbortSignal):Promise<{entry:Entry;raw:Json}>{
    const entry=key(id)?this.entries.get(id):undefined;
    if(!entry||entry.type==='Genre')throw unknownItem();
    if(entry.type==='TvChannel'&&!this.capabilities.has('live'))throw unknownItem();
    const route=entry.type==='TvChannel'?'LiveTv/Channels/':'Items/';
    const raw=await this.checks.read(id,signal,active=>this.request(route+entry.raw,{},active));
    if(itemId(raw.Id)!==entry.raw)throw unknownItem();
    return {entry,raw};
  }
  async guide(id:string,signal:AbortSignal):Promise<GuideProgram[]>{
    const {entry}=await this.authorize(id,signal);
    if(entry.type!=='TvChannel')throw unknownItem();
    const now=Date.now(), until=now+6*60*60*1000;
    const page=await this.request('LiveTv/Programs',{channelIds:entry.raw,minEndDate:new Date(now).toISOString(),
      maxStartDate:new Date(until).toISOString(),sortBy:'StartDate',sortOrder:'Ascending',limit:'32',enableImages:'false'},signal);
    return records(page.Items).slice(0,32).flatMap(raw=>{
      const program=itemId(raw.ChannelId)===entry.raw?this.guideProgram(raw):undefined;
      return program&&program.end>now&&program.start<=until?[program]:[];
    });
  }
  private async detailed(entry:Entry,signal:AbortSignal,fields=this.fields(true)):Promise<Json>{
    const page=await this.request('Items',{...fields,ids:entry.raw,limit:'1',recursive:'true'},signal);
    const raw=records(page.Items).find(item=>itemId(item.Id)===entry.raw&&item.Type===entry.type);
    if(!raw)throw unknownItem();
    return raw;
  }
  private mediaEditions(raw:Json,item:string):CatalogEdition[]{
    return records(raw.MediaSources).slice(0,24).flatMap((source,index)=>{
      const rawId=itemId(source.Id);
      const streams=records(source.MediaStreams);
      const video=streams.find(stream=>stream.Type==='Video');
      const languages=(kind:string)=>[...new Set(streams.filter(stream=>stream.Type===kind).map(stream=>text(stream.Language,40)).filter(Boolean))];
      if(!rawId||source.Type==='Placeholder')return [];
      const existing=[...this.editions].find(([,entry])=>entry.media===item&&entry.source===rawId)?.[0];
      const id=existing??randomUUID();
      this.editions.delete(id);
      this.editions.set(id,{media:item,source:rawId});
      while(this.editions.size>480)this.editions.delete(this.editions.keys().next().value!);
      const name=text(source.Name,130);
      return [{id,title:!name.includes('/')&&cleanDisplayName(name)||'Version '+(index+1),resolution:number(video?.Height),audio:languages('Audio'),subtitles:languages('Subtitle')}];
    });
  }
  async shelfAccess(items:ReadonlyMap<string,string|undefined>,signal:AbortSignal){
    const entries=[...items.entries()].flatMap(([id,edition])=>{
      const entry=this.entries.get(id);
      const source=edition?this.editions.get(edition):undefined;
      return entry&&(entry.type==='Movie'||entry.type==='Series')&&(!edition||source?.media===id)?
        [[id,entry,source?.source] as const]:[];
    });
    if(!entries.length)return new Map();
    const allowed=await this.authorizedSet(entries.map(([,entry])=>entry.raw),signal);
    return new Map(entries.flatMap(([id,entry,edition])=>allowed.get(entry.raw)?.Type===entry.type?
      [[id,{serverId:this.serverId,userId:this.userId,mediaId:entry.raw,edition}] as const]:[]));
  }

  async artworkAccess(id:string,signal:AbortSignal,editionId?:string){
    const {entry}=await this.authorize(id,signal);
    if(entry.type!=='Movie'&&entry.type!=='Series')throw unknownItem();
    let edition:string|undefined;
    if(editionId){
      const selection=this.editions.get(editionId);
      if(!selection||selection.media!==id)throw unknownItem();
      const current=await this.detailed(entry,signal,{fields:'MediaSources',enableImages:'false'});
      if(!records(current.MediaSources).some(source=>itemId(source.Id)===selection.source&&source.Type!=='Placeholder'))throw unknownItem();
      edition=selection.source;
    }
    return {serverId:this.serverId,userId:this.userId,mediaId:entry.raw,edition};
  }
  private similar(entry:Entry,signal:AbortSignal){
    if(entry.type!=='Movie'&&entry.type!=='Series')throw unknownItem();
    return this.request('Items/'+entry.raw+'/Similar',{limit:'24',fields:listFields},signal);
  }
  async supplement(id:string,signal:AbortSignal):Promise<CatalogSupplement>{
    const {entry}=await this.authorize(id,signal);
    if(entry.type!=='Movie'&&entry.type!=='Series')throw unknownItem();
    const fallback=(error:unknown)=>{
      if(error instanceof CatalogError&&error.status===404)return {};
      throw error;
    };
    const [similar,features]=await Promise.all([
      this.similar(entry,signal).catch(fallback),
      this.wire.value('Items/'+entry.raw+'/SpecialFeatures',{userId:this.userId},signal).catch(fallback)
    ]);
    return {related:this.items(similar,0,entry.scope).items.slice(0,8),
      extras:records(features).slice(0,24).map(extra=>cleanDisplayName(text(extra.Name,200))).filter(Boolean)};
  }
  async detail(id:string,signal:AbortSignal):Promise<CatalogDetails>{
    const entry=key(id)?this.entries.get(id):undefined;
    if(!entry)throw unknownItem();
    // Both requests are viewer-scoped. The rich row is never returned unless item authorization also succeeds.
    const auth=this.authorize(id,signal);
    const [access,detailed]=await Promise.all([auth,entry.type==='TvChannel'?auth.then(value=>value.raw):this.detailed(entry,signal)]);
    const card=this.card(detailed,true,access.entry.scope);
    if(!card)throw unknownItem();
    if(entry.type!=='Series')return {item:card,editions:this.mediaEditions(detailed,id)};
    const seasonRows=await this.request(`Shows/${entry.raw}/Seasons`,{...this.fields(),isMissing:'false'},signal);
    const seasons=records(seasonRows.Items).slice(0,150).flatMap(season=>{
      const sid=itemId(season.Id),index=number(season.IndexNumber);
      if(!sid||index===undefined)return [];
      const id=this.remember(sid,'Season',entry.raw);
      return [{id,number:index,artwork:this.image(season,'Primary',id,'cover'),episodes:[]}];
    });
    return {item:card,seasons};
  }
  async episodes(seriesId:string,seasonId:string,start:number,signal:AbortSignal):Promise<EpisodePage>{
    const {entry}=await this.authorize(seriesId,signal);
    const season=this.entries.get(seasonId);
    if(entry.type!=='Series'||season?.type!=='Season'||season.scope!==entry.raw)throw unknownItem();
    const raw=await this.request(`Shows/${entry.raw}/Episodes`,{...this.fields(),fields:'Overview',seasonId:season.raw,startIndex:String(start),limit:'30',isMissing:'false'},signal);
    const values=records(raw.Items);
    const items=values.slice(0,30).flatMap((ep,index):Episode[]=>{
      const rawId=itemId(ep.Id);
      if(!rawId)return [];
      const id=this.remember(rawId,'Episode',entry.raw);
      const user=object(ep.UserData);
      const positionMs=ticks(user.PlaybackPositionTicks),duration=ticks(ep.RunTimeTicks);
      return [{id,number:number(ep.IndexNumber),still:this.image(ep,'Primary',id,'cover'),title:catalogDisplayTitle(text(ep.Name),text(ep.OriginalTitle),text(ep.SortName))||('Episode '+(number(ep.IndexNumber)??(start+index+1))),description:text(ep.Overview,1600),
        duration:runtime(ep.RunTimeTicks),watched:user.Played===true,progress:number(user.PlayedPercentage)??(duration?100*positionMs/duration:0),positionMs}];
    });
    const count=number(raw.TotalRecordCount)??start+values.length;
    return {items,next:values.length&&start+values.length<count?start+values.length:null};
  }
  private verifyPoster(entry:Entry,signal:AbortSignal):Promise<void>{
    signal.throwIfAborted();
    return new Promise((resolve,reject)=>{
      const cancel=()=>complete(signal.reason??new Error('Artwork request cancelled.'));
      let settled=false;
      const complete=(error?:unknown)=>{
        if(settled)return;
        settled=true;
        signal.removeEventListener('abort',cancel);
        if(error)reject(error);
        else resolve();
      };
      this.posterChecks.push({entry,signal,complete});
      signal.addEventListener('abort',cancel,{once:true});
      this.posterTimer??=setTimeout(()=>void this.flushPosterChecks(),10);
    });
  }
  private async flushPosterChecks():Promise<void>{
    const batch=this.posterChecks.filter(check=>!check.signal.aborted);
    this.posterChecks=[];this.posterTimer=undefined;
    if(!batch.length)return;
    const controller=new AbortController();
    const cancel=()=>{if(batch.every(check=>check.signal.aborted))controller.abort();};
    for(const check of batch)check.signal.addEventListener('abort',cancel,{once:true});
    try{
      const ids=[...new Set(batch.map(check=>check.entry.raw))];
      const allowed=await this.authorizedSet(ids,controller.signal);
      for(const check of batch)check.complete(allowed.get(check.entry.raw)?.Type===check.entry.type?undefined:unknownItem());
    }catch(error){
      for(const check of batch)check.complete(error);
    }finally{
      for(const check of batch)check.signal.removeEventListener('abort',cancel);
    }
  }
  private async verifyImage(image:Image,signal:AbortSignal):Promise<void>{
    const {entry}=await this.authorize(image.owner,signal);
    if(entry.type==='TvChannel'&&image.raw!==entry.raw){
      const program=await this.request('LiveTv/Programs/'+image.raw,{},signal);
      if(itemId(program.Id)!==image.raw||itemId(program.ChannelId)!==entry.raw)throw unknownItem();
    }
  }
  private async readImage(image:Image,width:number,signal:AbortSignal,webp:boolean):Promise<RawImage>{
    const suffix=image.index?'/'+image.index:'';
    const request=(format:string)=>this.wire.response(`Items/${image.raw}/Images/${image.type}${suffix}`,
      {tag:image.tag,maxWidth:String(width),maxHeight:String(Math.ceil(width*(image.type==='Primary'?1.55:1))),
        quality:width<=320?'78':'84',format},signal,undefined,width<=320?3800:8000);
    const response=await request(image.type==='Logo'?'Png':webp?'Webp':'Jpg').catch(error=>{
      if(!webp||!(error instanceof CatalogError)||![404,502].includes(error.status))throw error;
      return request('Jpg');
    });
    const mime=response.headers.get('content-type')?.split(';')[0]??'';
    if(!/^image\/(jpeg|png|webp|avif)$/.test(mime)){await response.body?.cancel();throw unknownItem();}
    const data=await limitedBytes(response,3*1024*1024);
    if(image.type==='Logo'&&!await visibleAlpha(data))throw unknownItem();
    const etag='"'+createHash('sha256').update(data).digest('base64url')+'"';
    return {mime,data,etag,expires:Date.now()+60_000};
  }
  posterStats(){return this.persistent?.posterStats(this.persistenceScope);}
  getPosterJob(){return this.persistent?.getPosterJob(this.persistenceScope);}
  savePosterJob(state:object){this.persistent?.putPosterJob(this.persistenceScope,state);}
  posterLibraryKey(libraryId:string){return this.session.libraries.find(library=>library.kind==='movies'&&!library.mixed&&library.id===libraryId)?.preferenceKey;}
  posterLibraryId(libraryKey:string){return this.session.libraries.find(library=>library.kind==='movies'&&!library.mixed&&library.preferenceKey===libraryKey)?.id;}
  setPosterBudget(limit:number){this.persistent?.setPosterBudget(this.persistenceScope,limit);}
  async posterPlan(library:string,signal:AbortSignal){
    const urls=new Map<string,{handle:string;revision:string}>();
    for(let start=0;;start+=500){
      const page=await this.libraryIndex(new URLSearchParams({library,start:String(start),size:'500'}),signal);
      if(page.total>4000)throw new CatalogError(400,'Poster preparation is limited to 4,000 movies.');
      for(const card of page.items){
        const raw=this.entries.get(card.id)?.raw;
        if(!raw)continue;
        const handle=card.poster?.split('/').at(-1)??'';
        const image=this.images.get(handle);
        urls.set(raw,{handle,revision:image?[image.type,image.index,image.tag].join(':'):''});
      }
      if(page.next===null||page.next<=start)break;
    }
    const digest=createHash('sha256');
    for(const [raw,{revision}] of urls)digest.update(JSON.stringify([raw,revision]));
    return {signature:digest.digest('hex'),items:[...urls.values()].map(({handle})=>handle)};
  }

  async artwork(id:string,signal:AbortSignal,requestedWidth?:number,preferWebp=false):Promise<RawImage>{
    const image=this.images.get(id);
    if(!image)throw unknownItem();
    const width=Math.min(requestedWidth??widths[image.size],widths[image.size]);
    const entry=this.entries.get(image.owner);
    const thumbnail=width<=320&&image.type!=='Logo'&&entry?.raw===image.raw&&['Movie','Series'].includes(entry.type);
    const webp=thumbnail&&preferWebp;
    const verify=(active:AbortSignal)=>thumbnail?this.verifyPoster(entry!,active):this.verifyImage(image,active);
    const variant=[image.raw,image.tag,image.type,image.index,width,webp?'webp':'default'].join(':');
    const cached=this.imageCache.get(variant);
    if(cached&&cached.expires>Date.now()){
      await verify(signal);
      if(this.imageCache.get(variant)===cached){
        this.imageCache.delete(variant);
        this.imageCache.set(variant,cached);
      }
      return {...cached,source:'memory'};
    }
    if(cached){this.imageCache.delete(variant);this.imageCacheBytes-=cached.data.length;}
    const keyAt=(edge:number)=>thumbnail&&image.tag?createHash('sha256')
      .update([image.raw,image.tag,image.type,image.index,edge,webp?'webp':'jpg'].join(':')).digest('hex'):undefined;
    const diskKey=keyAt(width);
    const read=(active:AbortSignal)=>this.variants.read(variant,active,async shared=>{
      const prepared=width<320?keyAt(320):undefined;
      const disk=diskKey?(this.persistent?.get(this.persistenceScope,'poster',diskKey)??
        (prepared?this.persistent?.get(this.persistenceScope,'poster',prepared):undefined)):undefined;
      if(disk)return {mime:disk.mime,etag:disk.etag,data:disk.body,expires:Date.now()+60_000,source:'disk'};
      return this.readImage(image,width,shared,webp);
    });
    let result:RawImage;
    if(thumbnail){
      // The bytes use the same viewer's upstream authorization. Publish or cache only after the independent item check succeeds.
      const pending=new AbortController();
      const active=AbortSignal.any([signal,pending.signal]);
      try{
        const bytes=read(active).then(value=>({value}),error=>({error}));
        await verify(active);
        const packet=await bytes;
        if('error' in packet)throw packet.error;
        result=packet.value;
      }finally{pending.abort();}
    }else{
      await verify(signal);
      result=await read(signal);
    }
    if(!signal.aborted){
      if(diskKey&&result.source!=='disk')this.persistent?.put(this.persistenceScope,'poster',diskKey,{body:result.data,mime:result.mime,etag:result.etag});
      const previous=this.imageCache.get(variant);
      if(previous)this.imageCacheBytes-=previous.data.length;
      this.imageCache.set(variant,result);
      this.imageCacheBytes+=result.data.length;
      while(this.imageCache.size>36||this.imageCacheBytes>6*1024*1024){
        const [oldest,previous]=this.imageCache.entries().next().value!;
        this.imageCache.delete(oldest);
        this.imageCacheBytes-=previous.data.length;
      }
    }
    return result;
  }
  async handoff(id:string,signal:AbortSignal):Promise<string>{
    const {entry}=await this.authorize(id,signal);
    const url=new URL('web/index.html',this.wire.base);
    if(this.session.version.startsWith('12.'))url.hash='#/details?'+new URLSearchParams({id:entry.raw,serverId:this.serverId}).toString();
    return url.href;
  }
  async logout(signal:AbortSignal):Promise<void>{await this.wire.json('Sessions/Logout',{},signal,{});}
}
interface RawImage {mime:string;data:Uint8Array;etag:string;expires:number;source?:'memory'|'disk'}
async function visibleAlpha(data:Uint8Array):Promise<boolean>{
  try{
    const logo=sharp(Buffer.from(data),{limitInputPixels:3_000_000});
    if(!(await logo.metadata()).hasAlpha)return false;
    // A small thumbnail can average away the strokes of a legitimate wordmark.
    const {data:pixels,info}=await logo.resize(160,96,{fit:'inside'}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    let transparent=0,painted=0;
    for(let i=info.channels-1;i<pixels.length;i+=info.channels){
      if(pixels[i]!<100)transparent++;
      if(pixels[i]!>185)painted++;
    }
    const area=info.width*info.height;
    return transparent>area*.025&&painted>area*.008;
  }catch{return false;}
}

export async function connectCatalog(wire:CatalogWire,username:string,password:string,signal:AbortSignal,persistent?:CatalogCache):Promise<JellyfinCatalog>{
  const {serverId,version}=await wire.probe(signal);
  const auth=await wire.json('Users/AuthenticateByName',{},signal,{Username:username,Pw:password});
  const token=text(auth.AccessToken,512);
  const user=itemId(object(auth.User).Id);
  if(!token||!user)throw new CatalogError(401,'Jellyfin did not establish a user session.');
  wire.setToken(token);
  try{return await verifyCatalog(wire,user,serverId,version,signal,persistent);}
  catch(error){
    await wire.json('Sessions/Logout',{},AbortSignal.timeout(2500),{}).catch(()=>{});
    throw error;
  }
}

export async function restoreCatalog(saved:CatalogCredential,signal:AbortSignal,send?:typeof fetch,persistent?:CatalogCache):Promise<JellyfinCatalog>{
  const wire=new CatalogWire(trustedBase(saved.base),send,saved.deviceId);
  wire.setToken(saved.token);
  const {serverId,version}=await wire.probe(signal);
  if(serverId!==saved.serverId)throw new CatalogError(401,'The saved Jellyfin server changed. Sign in again.');
  return verifyCatalog(wire,saved.userId,serverId,version,signal,persistent);
}

async function verifyCatalog(wire:CatalogWire,user:string,serverId:string,version:string,signal:AbortSignal,persistent?:CatalogCache){
  const [profile,views]=await Promise.all([
    wire.json('Users/Me',{},signal),
    wire.json('UserViews',{userId:user,includeExternalContent:'false',includeHidden:'false'},signal)
  ]);
  const policy=object(profile.Policy);
  if(itemId(profile.Id)!==user||policy.IsAdministrator!==false||policy.IsDisabled===true)throw new CatalogError(403,'Use an enabled, dedicated non-administrator Jellyfin account.');
  const capabilities=new Set<Capability>();
  if(policy.EnableMediaPlayback===true)capabilities.add('plays');
  if(policy.EnableLiveTvAccess===true){
    try{
      const result=await wire.json('LiveTv/Channels',{userId:user,limit:'1'},signal);
      if(records(result.Items).length)capabilities.add('live');
    }catch(error){if(!(error instanceof CatalogError)||error.status===401)throw error;}
  }
  return new JellyfinCatalog(wire,user,serverId,version,text(profile.Name),capabilities,records(views.Items).slice(0,200),persistent);
}
