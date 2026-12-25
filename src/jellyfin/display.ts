import {navigationMetrics} from '../navigation/navigationMetrics.ts';
import {CatalogClient, ConnectionError, type Facets} from './client.ts';
import {catalogRack,catalogGroupBlocks,defaultControls, type CatalogControls} from './view.ts';
import type {CatalogCard,CatalogHome,CatalogPage,CatalogSession} from './types.ts';
import type {FeatureShelf} from '../components/featureShelf.ts';
import {ratingMark} from '../components/render.ts';
import type {Format,View} from '../data/media.ts';
import type {HomeSection} from '../data/home.ts';

export type CatalogPageSize=100|200|500;
export const catalogPageSizes=[100,200,500] as const;
export function catalogPageSize(value:unknown):CatalogPageSize{
  return catalogPageSizes.find(size=>size===Number(value))??100;
}
export interface BrowseScope {library?:string;collection?:string; related?:string;search?:string;rail?:string;favorite?:boolean;home:boolean;organize?:boolean;homeSections?:HomeSection[]}
export class ConnectedDisplay {
  readonly client=new CatalogClient();
  session:CatalogSession|null=null;
  engaged=false;
  expired=false;
  page?:CatalogPage;
  home?:CatalogHome;
  facets?:Facets;
  controls:CatalogControls=defaultControls();
  pending=false;
  error='';
  filters=false;
  scope:BrowseScope={home:true};
  start=0;
  genreOverview=true;
  genrePreviewSize=30;
  defaultGroup='genre';
  defaultSize:CatalogPageSize=100;
  backgroundPrefetch=true;
  private nav?:AbortController;
  private prefetch?:AbortController;
  private neighbors?:AbortController;
  private neighborTimer=0;
  private readonly diskSyncs=new Set<string>();
  private readonly gallery=new Map<string,{start:number;controls:CatalogControls;overview:boolean}>();
  private window?:{library:string;page:CatalogPage;start:number;until:number};
  private paging?:AbortController;
  private facetRequest?:AbortSignal;
  private observer?:IntersectionObserver;
  private edges?:IntersectionObserver;
  private renderGenre?: (slot:HTMLElement)=>boolean;
  private readonly visible=new Map<string,CatalogCard>();
  constructor(private update:()=>void,private expire:()=>void){}
  get indexed(){
    return Boolean(this.scope.organize&&this.session?.libraryIndex&&this.session.libraries.some(library=>
      library.id===this.scope.library&&library.kind==='movies'&&!library.mixed));
  }
  get pageSize():CatalogPageSize{
    const key=this.preferenceKey(this.scope.library);
    const saved=key?localStorage.getItem('retrofin:page-size:'+key):null;
    return saved?catalogPageSize(saved):this.defaultSize;
  }
  setPageSize(size:CatalogPageSize):void{
    const key=this.preferenceKey(this.scope.library);
    if(key)localStorage.setItem('retrofin:page-size:'+key,String(size));
    if(this.indexed){this.start=0;this.load(this.scope,false);}
  }
  jump(start:number):void{
    if(!this.indexed||!this.page?.index?.complete)return;
    const size=this.pageSize;
    this.genreOverview=false;
    this.start=Math.max(0,Math.min(Math.floor(start/size)*size,(Math.ceil(this.page.total/size)-1)*size));
    this.load(this.scope,false);
  }
  private preferenceKey(id:string|undefined){
    const library=this.session?.libraries.find(library=>library.id===id);
    return library?.preferenceKey??(library?library.id:undefined);
  }
  private readonly formats=new Map<string,Format>();
  get(id:string){return this.visible.get(id);}
  format(id:string){return this.formats.get(id);}
  rememberFormat(id:string,format:Format):void{
    this.formats.set(id,format);
    if(this.formats.size>500)this.formats.delete(this.formats.keys().next().value!);
    const current=this.visible.get(id)?.media;
    if(current)current.format=format;
  }
  activate(session:CatalogSession){
    this.clear();
    this.session=session;
    this.engaged=true;
  }
  clear(){
    this.nav?.abort();
    this.prefetch?.abort();
    this.prefetch=undefined;
    this.neighbors?.abort();
    this.gallery.clear();
    this.diskSyncs.clear();
    window.clearTimeout(this.neighborTimer);
    this.window=undefined;
    this.paging?.abort();
    this.paging=undefined;
    this.resetGenres();
    this.client.clear();
    this.visible.clear();
    this.formats.clear();
    this.session=null;
    this.engaged=false;
    this.expired=false;
    this.page=this.home=this.facets=undefined;
    this.error='';
    this.filters=false;
    this.pending=false;
    this.controls=defaultControls();
    this.start=0;
    this.genreOverview=true;
  }
  failure(error:unknown):void{
    this.pending=false;
    if(error instanceof ConnectionError&&[401,403].includes(error.status)){
      this.clear();
      this.engaged=true;
      this.expired=true;
      this.expire();
      return;
    }
    this.error=error instanceof ConnectionError?error.message:'Could not read the Jellyfin catalog.';
    this.update();
  }
  params(extra?:Record<string,string>):URLSearchParams {
    const {library,collection,related,search,rail,favorite}=this.scope;
    const params=new URLSearchParams({start:String(this.start),...this.controls});
    for(const [name,value] of Object.entries({library,collection,related,search,rail,...extra})){if(value)params.set(name,value);}
    if(favorite)params.set('state','favorite');
    if(rail==='continue')params.set('state','resume');
    return params;
  }
  load(scope:BrowseScope,reset=true,defaultSort='name'):void{
    if(!this.session)return;
    const previouslyIndexed=this.indexed;
    const previous=this.scope.library;
    this.nav?.abort();
    this.neighbors?.abort();
    window.clearTimeout(this.neighborTimer);
    this.paging?.abort();
    this.paging=undefined;
    this.resetGenres();
    if(reset&&previouslyIndexed&&previous)this.gallery.set(previous,{start:this.start,controls:{...this.controls},overview:this.genreOverview});
    if(reset&&!previouslyIndexed&&this.scope.library&&this.scope.organize&&this.page&&
      Object.entries(this.controls).every(([key,value])=>key==='group'?value==='genre':value===defaultControls()[key as keyof CatalogControls])){
      this.window={library:this.scope.library,page:this.page,start:this.start,until:Date.now()+15_000};
    }
    if(reset){
      this.controls={...defaultControls(),sort:scope.organize?'name':defaultSort,group:scope.organize?this.defaultGroup:''};this.start=0;this.filters=false;this.genreOverview=true;
      this.page=undefined;this.facets=undefined;
    }
    this.scope=scope;
    if(reset&&this.indexed){
      const remembered=this.gallery.get(scope.library!);
      if(remembered){this.controls=remembered.controls;this.start=remembered.start;this.genreOverview=remembered.overview;}
    }
    const request=new AbortController();
    this.nav=request;
    this.pending=true;
    this.error='';
    if(scope.home){
      this.update();
      this.prefetchMovies();
      void this.client.home(request.signal,scope.homeSections??[]).then(home=>{
        if(request.signal.aborted)return;
        this.home=home;
        this.visible.clear();
        this.track(Object.values(home).flat());
        this.pending=false;
        this.update();
        const discovery=(scope.homeSections??[]).filter(section=>['staff','directors','decades','franchises','favorites'].includes(section));
        if(discovery.length)void this.client.discovery(request.signal,discovery).then(found=>{
          if(request.signal.aborted)return;
          this.home={...home,...found};
          this.track(Object.values(found).flat());
          this.update();
        }).catch(error=>{
          if(!request.signal.aborted&&error instanceof ConnectionError&&[401,403].includes(error.status))this.failure(error);
        });
      }).catch(error=>{if(!request.signal.aborted){this.pending=false;this.failure(error);}});
      return;
    }
    if(this.indexed){
      this.loadIndex(request,reset);
      if(this.filters)this.loadFacets();
      return;
    }
    this.prefetch?.abort();
    const params=this.params();
    const cached=this.client.cachedItems(params);
    const retained=reset&&scope.organize&&this.window?.library===scope.library&&this.window&&this.window.until>Date.now()?this.window:undefined;
    const present=(page:CatalogPage)=>{
      this.page=page;
      this.track(page.items);
      this.pending=false;
      this.update();
    };
    if(cached&&retained){
      this.start=retained.start;
      present(retained.page);
    }else if(cached)present(cached);
    else {
      this.page=undefined;
      this.update();
    }
    const same=(a:CatalogPage,b:CatalogPage)=>a===b||a.total===b.total&&a.next===b.next&&JSON.stringify(a.items)===JSON.stringify(b.items);
    const refresh=(previous:CatalogPage)=>this.client.items(params,request.signal,true).then(page=>{
      if(request.signal.aborted||same(previous,page))return;
      this.paging?.abort();
      this.start=Number(params.get('start')??0);
      this.visible.clear();
      present(page);
    });
    const initial=cached?refresh(cached):this.client.items(params,request.signal).then(page=>{
      if(request.signal.aborted)return;
      this.visible.clear();
      present(page);
      if(page.source==='disk'||page.source==='memory')return refresh(page);
    });
    void initial.catch(error=>{if(!request.signal.aborted){this.pending=false;this.failure(error);}});
    if(this.filters)this.loadFacets();
  }

  private prefetchMovies():void{
    if(!this.session?.libraryIndex||!this.backgroundPrefetch)return;
    const library=this.session.libraries.find(entry=>entry.kind==='movies'&&!entry.mixed);
    if(!library||this.prefetch)return;
    const stored=localStorage.getItem('retrofin:page-size:'+(library.preferenceKey??library.id));
    const size=stored?catalogPageSize(stored):this.defaultSize;
    const params=new URLSearchParams({start:'0',...defaultControls(),group:this.defaultGroup,library:library.id,size:String(size)});
    if(this.defaultGroup==='genre')params.set('overview',String(this.genrePreviewSize));
    const cached=this.client.cachedItems(params,true);
    if(cached&&cached.source!=='disk'&&!cached.index?.stale&&this.client.indexFreshFor(params)>4000)return;
    const controller=new AbortController();
    this.prefetch=controller;
    const seed=new URLSearchParams(params);
    seed.set('partial','1');
    const prepare=async()=>{
      if(cached){
        if(this.client.indexFreshFor(params)<4000)await this.client.libraryIndex(seed,controller.signal);
        if(!cached.index?.stale)return;
      }
      const initial=cached??await this.client.libraryIndex(seed,controller.signal);
      const page=cached??(initial.index?.complete&&initial.source==='upstream'?initial:await this.client.libraryIndex(params,controller.signal));
      if(!page.index?.stale||this.diskSyncs.has(library.id))return;
      // The first shelf and its images get a head start before background synchronization.
      await new Promise(resolve=>window.setTimeout(resolve,650));
      if(controller.signal.aborted)return;
      const refresh=new URLSearchParams(params);
      refresh.set('refresh','1');
      const next=await this.client.libraryIndex(refresh,controller.signal);
      if(!controller.signal.aborted){
        this.diskSyncs.add(library.id);
        this.client.rememberIndex(params,next);
      }
    };
    void prepare().catch(()=>{}).finally(()=>{
      if(this.prefetch===controller)this.prefetch=undefined;
    });
  }

  private loadIndex(request:AbortController,entering:boolean):void{
    const params=this.params({size:String(this.pageSize)});
    if(this.genreOverview&&this.controls.group==='genre')params.set('overview',String(this.genrePreviewSize));
    const initial=this.start===0&&!this.controls.primary;
    const cached=this.client.cachedItems(params,true);
    const seedParams=new URLSearchParams(params);
    seedParams.set('partial','1');
    const quick=initial?this.client.cachedItems(seedParams,true):undefined;
    if(entering)void this.client.checkLibrary(this.scope.library!,request.signal).catch(error=>{
      if(!request.signal.aborted&&error instanceof ConnectionError&&[401,403].includes(error.status))this.failure(error);
    });
    const present=(page:CatalogPage)=>{
      const previous=this.page;
      this.start=page.index?.start??this.start;
      this.page=page;this.error='';this.pending=false;
      if(page.index?.complete)navigationMetrics.mark('indexReady');
      this.track(page.items);
      if(previous===page)return;
      if(previous?.index?.complete&&page.index?.complete&&previous.index.start===page.index.start&&
        previous.total===page.total&&JSON.stringify(previous.genres)===JSON.stringify(page.genres)&&
        previous.items.length===page.items.length&&previous.items.every((item,index)=>{
          const next=page.items[index]!;
          return item.id===next.id&&item.poster===next.poster&&item.watched===next.watched&&item.favorite===next.favorite&&
            item.title===next.title&&item.media?.genre===next.media?.genre&&item.media?.runtime===next.media?.runtime&&
            item.media?.year===next.media?.year&&item.media?.rating===next.media?.rating&&
            item.media?.communityRating===next.media?.communityRating&&item.media?.criticRating===next.media?.criticRating;
        }))return;
      this.update();
    };
    // Render again on a route change even when its cached page object is unchanged.
    this.page=undefined;
    if(cached||quick)present((cached??quick)!);
    else this.update();
    const process=async()=>{
      if(initial&&!cached&&!quick){
        const preview=await this.client.libraryIndex(seedParams,request.signal);
        if(request.signal.aborted)return;
        present(preview);
      }
      const complete=cached??await this.client.libraryIndex(params,request.signal);
      if(request.signal.aborted)return;
      present(complete);
      this.prefetchNeighbor(params,complete);
      this.prefetchOrganization(params,request.signal);
      const library=this.scope.library!;
      if(complete.index?.complete&&complete.index.stale&&!this.diskSyncs.has(library)){
        const refresh=new URLSearchParams(params);
        refresh.set('refresh','1');
        // First let the browser request the covers for its current shelf.
        await new Promise(resolve=>window.setTimeout(resolve,650));
        if(request.signal.aborted)return;
        const next=await this.client.libraryIndex(refresh,request.signal);
        if(!request.signal.aborted){
          this.diskSyncs.add(library);
          this.client.rememberIndex(params,next);
          present(next);
          this.prefetchNeighbor(params,next);
        }
      }
    };
    void process().catch(error=>{
      if(request.signal.aborted)return;
      if(error instanceof ConnectionError&&error.status===404&&error.message==='Catalog action unavailable.'&&this.session){
        this.session.libraryIndex=false;
        this.start=0;
        this.load(this.scope,false);
        return;
      }
      this.failure(error);
    });
  }

  private prefetchOrganization(params:URLSearchParams,signal:AbortSignal):void{
    if(!this.backgroundPrefetch||this.start!==0||this.controls.primary)return;
    const alternate=new URLSearchParams(params);
    const genre=this.controls.group!=='genre';
    alternate.set('group',genre?'genre':'');
    if(genre)alternate.set('overview',String(this.genrePreviewSize));
    else alternate.delete('overview');
    if(this.client.cachedItems(alternate,true))return;
    window.setTimeout(()=>{
      if(!signal.aborted)void this.client.libraryIndex(alternate,signal).catch(()=>{});
    },850);
  }

  private prefetchNeighbor(params:URLSearchParams,page:CatalogPage):void{
    if(!this.backgroundPrefetch||page.next===null||!page.index?.complete||page.index.stale)return;
    this.neighbors?.abort();
    window.clearTimeout(this.neighborTimer);
    const controller=new AbortController();
    this.neighbors=controller;
    const next=new URLSearchParams(params);
    next.set('start',String(page.next));
    next.delete('overview');
    this.neighborTimer=window.setTimeout(()=>{
      void this.client.libraryIndex(next,controller.signal).then(upcoming=>{
        if(controller.signal.aborted||document.visibilityState!=='visible'||
          !document.querySelector('[data-theta-library]')||document.querySelector('.viewer-case'))return;
        if([...document.querySelectorAll<HTMLImageElement>('#main img.authentic-front')].some(image=>{
          const bounds=image.getBoundingClientRect();
          return bounds.top<innerHeight&&bounds.bottom>80&&(!image.complete||image.hasAttribute('data-poster-src'));
        }))return;
        const posters=[...new Set(upcoming.items.slice(0,4).map(item=>item.poster).filter(Boolean))];
        for(const poster of posters){
          const image=new Image();
          image.fetchPriority='low';
          const cancel=()=>{image.removeAttribute('src');};
          const cleanup=()=>controller.signal.removeEventListener('abort',cancel);
          image.onload=image.onerror=cleanup;
          controller.signal.addEventListener('abort',cancel,{once:true});
          image.src=poster+'?w=192';
        }
      }).catch(()=>{});
    },500);
  }

  loadFacets():void{
    const signal=this.nav?.signal;
    if(!signal||signal.aborted||this.facets||this.facetRequest===signal||this.scope.library==='live')return;
    this.facetRequest=signal;
    void this.client.facets(this.params({start:'0'}),signal).then(facets=>{
      if(signal.aborted)return;
      this.facets=facets;
      this.update();
    }).catch(error=>{if(!signal.aborted)this.failure(error);}).finally(()=>{
      if(this.facetRequest===signal)this.facetRequest=undefined;
    });
  }
  async extend(forward:boolean,restore:()=>void):Promise<void>{
    if(this.indexed||this.pending||this.paging||!this.page)return;
    const start=forward?this.page.next:Math.max(0,this.start-48);
    if(start===null||!forward&&this.start===0)return;
    const request=new AbortController();
    this.paging=request;
    try{
      const page=await this.client.items(this.params({start:String(start)}),request.signal);
      if(request.signal.aborted||!this.page||!page.items.length)return;
      const merged=forward?[...this.page.items,...page.items]:[...page.items,...this.page.items];
      const joined=[...new Map(merged.map(item=>[item.id,item])).values()];
      const limit=this.controls.group==='genre'?1536:144;
      const trim=forward?Math.max(0,joined.length-limit):0;
      this.start=forward?this.start+trim:start;
      const items=joined.slice(trim,trim+limit);
      const end=this.start+items.length;
      this.page={items,total:page.total,next:forward?page.next:end<page.total?end:null};
      this.track(items);
      this.update();
      restore();
    }catch(error){
      if(!request.signal.aborted)this.failure(error);
    }finally{
      if(this.paging===request)this.paging=undefined;
    }
  }
  enterPrimaryGenre(id:string):void{
    this.genreOverview=false;
    this.apply({...this.controls,primary:id,group:'',sort:'name',direction:'asc'});
  }
  showGenres():void{
    this.genreOverview=true;
    this.apply({...this.controls,primary:'',group:'genre',sort:'name',direction:'asc'});
  }
  enterGenre(id:string,sort:string):void{
    this.controls={...defaultControls(),genreId:id,sort};
    this.start=0;
    this.load(this.scope,false);
  }
  change(control:keyof CatalogControls,value:string):void{
    this.apply({...this.controls,[control]:value});
  }
  apply(controls:CatalogControls):void{
    this.controls=controls;
    this.start=0;
    this.load(this.scope,false);
  }
  track(cards:CatalogCard[]):void{
    for(const card of cards){
      const format=this.format(card.id);
      if(format&&card.media)card.media.format=format;
      this.visible.set(card.id,card);
      if(this.visible.size>2000)this.visible.delete(this.visible.keys().next().value!);
    }
  }
  resetGenres():void{
    this.observer?.disconnect();
    this.edges?.disconnect();
    this.observer=this.edges=undefined;
    this.renderGenre=undefined;
  }
  ensureGenre(slot:HTMLElement):void{this.renderGenre?.(slot);}
  observeGenres(root:HTMLElement,view:View,features:FeatureShelf,layout:()=>void,hold:()=>()=>void):void{
    this.resetGenres();
    const slots=root.querySelectorAll<HTMLElement>('[data-catalog-row]');
    const focused=root.querySelector<HTMLElement>('[data-catalog-row]:focus-within');
    const surfaceData=this.page?.index;
    const size=Number(root.querySelector<HTMLElement>('[data-theta-library]')?.dataset.rowSize)||12;
    const maxRows=Number(root.querySelector<HTMLElement>('[data-theta-library]')?.dataset.genreMax)||5;
    const blocks=new Map(catalogGroupBlocks(this.page?.items??[],view,this.controls,surfaceData,size,this.page?.genres,maxRows).map(block=>[block.id,block]));
    this.renderGenre=slot=>{
      const surface=slot.querySelector<HTMLElement>('[data-genre-items]')!;
      const block=blocks.get(slot.dataset.catalogRow!);
      if(!slot.isConnected||!block||surface.childElementCount)return false;
      surface.innerHTML=catalogRack(block.items,block.id,view,null,features,ratingMark(this.controls.sort));
      return true;
    };
    this.observer=new IntersectionObserver(entries=>{
      let changed=false;
      for(const {target,isIntersecting} of entries){
        const slot=target as HTMLElement;
        const surface=slot.querySelector<HTMLElement>('[data-genre-items]')!;
        if(isIntersecting)changed=this.renderGenre?.(slot)||changed;
        else if(surface.childElementCount&&!slot.contains(document.activeElement)){
          features.forget(slot.dataset.catalogRow!);
          surface.style.minHeight=surface.offsetHeight+'px';
          surface.replaceChildren();
        }
      }
      if(changed)layout();
    },{rootMargin:this.backgroundPrefetch?'520px 0px':'80px 0px'});
    slots.forEach(slot=>this.observer!.observe(slot));
    if(focused)this.ensureGenre(focused);
    if(this.indexed)return;
    let initial=true;
    if(view==='showcase'&&!slots.length)return;
    this.edges=new IntersectionObserver(entries=>{
      for(const {target,isIntersecting} of entries){
        const forward=(target as HTMLElement).dataset.pageEdge==='next';
        if(isIntersecting&&(forward||!initial&&scrollY>0))void this.extend(forward,hold());
      }
      initial=false;
    },{rootMargin:'160px 0px'});
    root.querySelectorAll('[data-catalog-sentinel]').forEach(edge=>this.edges!.observe(edge));
  }
}
