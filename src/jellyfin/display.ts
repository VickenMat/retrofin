import {CatalogClient, ConnectionError, type Facets} from './client.ts';
import {catalogRack,defaultControls, type CatalogControls} from './view.ts';
import type {CatalogCard,CatalogHome,CatalogPage,CatalogSession} from './types.ts';
import type {FeatureShelf} from '../components/featureShelf.ts';
import type {View} from '../data/media.ts';

export interface BrowseScope {library?:string;collection?:string; search?:string;rail?:string;favorite?:boolean;home:boolean}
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
  private paging?:AbortController;
  private observer?:IntersectionObserver;
  private readonly mounted=new Map<Element,AbortController>();
  private readonly visible=new Map<string,CatalogCard>();
  constructor(private update:()=>void,private expire:()=>void){}
  get(id:string){return this.visible.get(id);}
  activate(session:CatalogSession){
    this.clear();
    this.session=session;
    this.engaged=true;
  }
  clear(){
    this.nav?.abort();
    this.paging?.abort();
    this.paging=undefined;
    this.resetGenres();
    this.client.clear();
    this.visible.clear();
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
    if(error instanceof ConnectionError&&error.status===401){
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
    const {library,collection,search,rail,favorite}=this.scope;
    const params=new URLSearchParams({start:String(this.start),...this.controls});
    for(const [name,value] of Object.entries({library,collection,search,rail,...extra})){if(value)params.set(name,value);}
    if(favorite)params.set('state','favorite');
    if(rail==='continue')params.set('state','resume');
    return params;
  }
  load(scope:BrowseScope,reset=true):void{
    if(!this.session)return;
    this.nav?.abort();
    this.paging?.abort();
    this.paging=undefined;
    this.resetGenres();
    if(reset){
      this.controls=defaultControls();this.start=0;this.filters=false;
      this.page=undefined;this.facets=undefined;
    }
    this.scope=scope;
    const request=new AbortController();
    this.nav=request;
    this.pending=true;
    this.error='';
    this.update();
    if(scope.home){
      void this.client.home(request.signal).then(home=>{
        if(request.signal.aborted)return;
        this.home=home;
        this.visible.clear();
        this.track(Object.values(home).flat());
        this.pending=false;
        this.update();
      }).catch(error=>{if(!request.signal.aborted){this.pending=false;this.failure(error);}});
      return;
    }
    const params=this.params();
    void this.client.items(params,request.signal).then(page=>{
      if(request.signal.aborted)return;
      this.page=page;
      this.visible.clear();
      this.track(page.items);
      this.pending=false;
      this.update();
    }).catch(error=>{if(!request.signal.aborted){this.pending=false;this.failure(error);}});
    if(reset&&!scope.rail&&!scope.search&&scope.library!=='live')void this.client.facets(params,request.signal).then(facets=>{
      if(request.signal.aborted)return;
      this.facets=facets;
      this.update();
    }).catch(error=>{if(!request.signal.aborted&&error instanceof ConnectionError&&error.status===401)this.failure(error);});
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
      const joined=forward?[...this.page.items,...page.items]:[...page.items,...this.page.items];
      const trim=forward?Math.max(0,joined.length-144):0;
      this.start=forward?this.start+trim:start;
      const items=joined.slice(trim,trim+144);
      const end=this.start+items.length;
      this.page={items,total:page.total,next:end<page.total?end:null};
      this.track(items);
      this.update();
      restore();
    }catch(error){
      if(!request.signal.aborted)this.failure(error);
    }finally{
      if(this.paging===request)this.paging=undefined;
    }
  }
  change(control:keyof CatalogControls,value:string):void{
    this.controls[control]=value;
    this.start=0;
    this.load(this.scope,false);
  }
  track(cards:CatalogCard[]):void{
    for(const card of cards){
      this.visible.set(card.id,card);
      if(this.visible.size>500)this.visible.delete(this.visible.keys().next().value!);
    }
  }
  resetGenres():void{
    this.observer?.disconnect();
    this.observer=undefined;
    for(const request of this.mounted.values())request.abort();
    this.mounted.clear();
  }
  observeGenres(root:HTMLElement,view:View,features:FeatureShelf,layout:()=>void):void{
    this.resetGenres();
    const slots=root.querySelectorAll<HTMLElement>('[data-catalog-genre]');
    if(!slots.length)return;
    this.observer=new IntersectionObserver(entries=>{
      for(const {isIntersecting,target} of entries){
        const slot=target as HTMLElement;
        const surface=slot.querySelector<HTMLElement>('[data-genre-items]')!;
        const existing=this.mounted.get(slot);
        if(!isIntersecting){
          if(existing&&!slot.contains(document.activeElement)){
            existing.abort();this.mounted.delete(slot);
            features.forget('genre:'+slot.dataset.catalogGenre);
            surface.style.minHeight=`${surface.offsetHeight}px`;
            surface.replaceChildren();
          }
          continue;
        }
        if(existing||surface.childElementCount)continue;
        const request=new AbortController();
        this.mounted.set(slot,request);
        const genreId=slot.dataset.catalogGenre!;
        void this.client.items(this.params({genreId,rail:'1',start:'0'}),request.signal).then(page=>{
          if(!slot.isConnected||request.signal.aborted)return;
          this.track(page.items);
          surface.innerHTML=catalogRack(page.items,'genre:'+genreId,view,null,features);
          layout();
        }).catch(error=>{
          if(request.signal.aborted)return;
          if(error instanceof ConnectionError&&error.status===401)this.failure(error);
          else surface.textContent='This shelf is unavailable.';
        });
      }
    },{rootMargin:'500px 0px'});
    for(const slot of slots)this.observer.observe(slot);
  }
}
