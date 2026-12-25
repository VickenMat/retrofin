import {CatalogClient, ConnectionError, type Facets} from './client.ts';
import {catalogRack,catalogGroupBlocks,defaultControls, type CatalogControls} from './view.ts';
import type {CatalogCard,CatalogHome,CatalogPage,CatalogSession} from './types.ts';
import type {FeatureShelf} from '../components/featureShelf.ts';
import {ratingMark} from '../components/render.ts';
import type {Format,View} from '../data/media.ts';
import type {HomeSection} from '../data/home.ts';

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
  private nav?:AbortController;
  private prefetch?:AbortController;
  private prefetchTimer=0;
  private window?:{library:string;page:CatalogPage;start:number;until:number};
  private paging?:AbortController;
  private facetRequest?:AbortSignal;
  private observer?:IntersectionObserver;
  private edges?:IntersectionObserver;
  private renderGenre?: (slot:HTMLElement)=>boolean;
  private readonly visible=new Map<string,CatalogCard>();
  constructor(private update:()=>void,private expire:()=>void){}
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
    window.clearTimeout(this.prefetchTimer);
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
  }
  failure(error:unknown):void{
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
    this.nav?.abort();
    this.paging?.abort();
    this.paging=undefined;
    this.resetGenres();
    window.clearTimeout(this.prefetchTimer);
    if(reset&&this.scope.library&&this.scope.organize&&this.page&&
      Object.entries(this.controls).every(([key,value])=>key==='group'?value==='genre':value===defaultControls()[key as keyof CatalogControls])){
      this.window={library:this.scope.library,page:this.page,start:this.start,until:Date.now()+15_000};
    }
    if(reset){
      this.controls={...defaultControls(),sort:scope.organize?'name':defaultSort,group:scope.organize?'genre':''};this.start=0;this.filters=false;
      this.page=undefined;this.facets=undefined;
    }
    this.scope=scope;
    const request=new AbortController();
    this.nav=request;
    this.pending=true;
    this.error='';
    if(scope.home){
      this.update();
      void this.client.home(request.signal,scope.homeSections??[]).then(home=>{
        if(request.signal.aborted)return;
        this.home=home;
        this.visible.clear();
        this.track(Object.values(home).flat());
        this.pending=false;
        this.update();
        const library=this.session?.libraries.find(entry=>entry.kind==='movies');
        if(library&&!this.prefetch)this.prefetchTimer=window.setTimeout(()=>{
          if(request.signal.aborted)return;
          const prefetch=new AbortController();
          this.prefetch=prefetch;
          const params=new URLSearchParams({start:'0',...defaultControls(),group:'genre',library:library.id});
          void this.client.items(params,prefetch.signal).catch(()=>{}).finally(()=>{
            if(this.prefetch===prefetch)this.prefetch=undefined;
          });
        },220);
      }).catch(error=>{if(!request.signal.aborted){this.pending=false;this.failure(error);}});
      return;
    }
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
    if(this.pending||this.paging||!this.page)return;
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
    const slots=root.querySelectorAll<HTMLElement>('[data-catalog-genre]');
    const blocks=new Map(catalogGroupBlocks(this.page?.items??[],view,this.controls).map(block=>[block.id,block]));
    this.renderGenre=slot=>{
      const surface=slot.querySelector<HTMLElement>('[data-genre-items]')!;
      const block=blocks.get(slot.dataset.catalogGenre!);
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
          features.forget(slot.dataset.catalogGenre!);
          surface.style.minHeight=surface.offsetHeight+'px';
          surface.replaceChildren();
        }
      }
      if(changed)layout();
    },{rootMargin:'280px 0px'});
    slots.forEach(slot=>this.observer!.observe(slot));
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
