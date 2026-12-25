import {ArtworkClient, type ArtworkManifest, type ArtworkSize} from './client.ts';
import {approvedSurface} from './caseArt.ts';

export class ShelfArtwork {
  private readonly cards=new Map<HTMLElement,string>();
  private readonly visible=new Set<HTMLElement>();
  private batch?:{controller:AbortController;ids:Set<string>};
  private unavailableUntil=0;
  private readonly seen=new Map<string,number>();
  private readonly replacements=new WeakMap<HTMLElement,string>();
  private observer?:IntersectionObserver;
  private size:ArtworkSize=192;
  private lastFocus=0;
  private refreshPending=false;

  constructor(private readonly artwork:ArtworkClient) {}

  observe(root:HTMLElement,enabled:boolean,size:ArtworkSize):void{
    if(!enabled){this.stop();return;}
    if(this.size!==size){this.stop();this.size=size;}
    this.observer??=new IntersectionObserver(entries=>{
      for(const {target,isIntersecting} of entries){
        const card=target as HTMLElement;
        if(isIntersecting)this.visible.add(card);
        else this.visible.delete(card);
      }
      this.pump();
    },{rootMargin:'80px 0px'});
    const mounted=new Set(root.querySelectorAll<HTMLElement>('.media-card[data-open],.media-card[data-resume]'));
    for(const card of this.cards.keys()){
      if(mounted.has(card))continue;
      this.observer.unobserve(card);
      this.cards.delete(card);
      this.visible.delete(card);
    }
    for(const card of mounted){
      const id=card.dataset.open??card.dataset.resume;
      if(!id||this.cards.has(card))continue;
      this.cards.set(card,id);
      this.observer.observe(card);
    }
    if(this.batch&&![...this.visible].some(card=>this.batch!.ids.has(this.cards.get(card)??'')))this.batch.controller.abort();
  }

  private apply(card:HTMLElement,manifest?:ArtworkManifest):void{
    const spine=card.closest('.view-spine')!==null;
    const container=card.querySelector<HTMLElement>(spine?'.case-spine':'.cover-art');
    if(!container)return;
    const current=container.querySelector<HTMLImageElement>('[data-shelf-approved]');
    const url=approvedSurface(manifest,spine?'spine':'front');
    const loadedClass=spine?'spine-loaded':'shelf-front-loaded';
    if(!url){this.replacements.delete(container);current?.remove();container.classList.remove(loadedClass);return;}
    if(current?.getAttribute('src')===url||this.replacements.get(container)===url)return;
    this.replacements.set(container,url);
    const image=new Image();
    image.className=spine?'authentic-spine':'shelf-approved-front';
    image.setAttribute('data-shelf-approved','');
    image.alt='';image.draggable=false;image.decoding='async';
    image.src=url;
    void image.decode().then(()=>{
      if(!card.isConnected||this.replacements.get(container)!==url)return;
      current?.remove();
      container.append(image);
      container.classList.add(loadedClass);
    }).catch(()=>{}).finally(()=>{
      if(this.replacements.get(container)===url)this.replacements.delete(container);
    });
  }

  refresh(id?:string):void{
    if(id){
      this.seen.delete(id);
      this.batch?.controller.abort();
    }else{
      if(Date.now()-this.lastFocus<250)return;
      this.lastFocus=Date.now();
      this.seen.clear();
    }
    this.refreshPending=true;
    this.batch?.controller.abort();
    this.pump();
  }

  focus():void{if(this.observer)this.pump();}

  private pump():void{
    const refresh=this.refreshPending;
    const focused=document.activeElement;
    const nearby=[...this.visible].filter(card=>card.isConnected);
    const priority=nearby.find(card=>card===focused);
    const candidates=priority?[priority,...nearby.filter(card=>card!==priority)]:nearby;
    const awaitingPosters=candidates.some(card=>{
      const image=card.querySelector<HTMLImageElement>('.authentic-front');
      return image&&(image.hasAttribute('data-poster-src')||!image.complete);
    });
    const budget=new Set<string>();
    for(const card of candidates){
      const id=this.cards.get(card);
      if(!id||card.hasAttribute('data-shelf-occluded'))continue;
      const edition=this.artwork.edition(id);
      const recent=this.seen.get(id);
      const cached=this.artwork.peekConnected(id,this.size,edition);
      if(cached&&(!refresh||recent)){this.apply(card,cached);continue;}
      if(awaitingPosters||recent&&Date.now()-recent<12000||budget.size>=24)continue;
      budget.add(id);
    }
    if(this.batch||!budget.size)return;
    this.refreshPending=false;
    const controller=new AbortController();
    const ids=budget;
    const size=this.size===192?192:400;
    this.batch={controller,ids};
    const priorityId=priority?this.cards.get(priority):undefined;
    const legacy=async()=>{
      // Keep legacy bridges usable without turning a batch into a request for every visible title.
      const selection=[...new Set([priorityId,...ids].filter((id):id is string=>Boolean(id)))].slice(0,3);
      const results=await Promise.all(selection.map(async id=>{
        try{
          const manifest=await this.artwork.getConnectedManifest(id,size,controller.signal,this.artwork.edition(id),refresh);
          return [id,manifest] as const;
        }catch{return undefined;}
      }));
      return new Map(results.filter((value):value is NonNullable<typeof value>=>Boolean(value)));
    };
    const fetch=async()=>{
      if(Date.now()<this.unavailableUntil)return legacy();
      try{return await this.artwork.getConnectedShelf([...ids],size,controller.signal);}
      catch(error){
        if(controller.signal.aborted||((error as {status?:number})?.status??0)!==404)throw error;
        this.unavailableUntil=Date.now()+30000;
        return legacy();
      }
    };
    void fetch().then(results=>{
      if(controller.signal.aborted)return;
      for(const [card,id] of this.cards){
        if(ids.has(id)&&this.visible.has(card)&&results.has(id))this.apply(card,results.get(id));
      }
    }).catch(()=>{}).finally(()=>{
      if(this.batch?.controller===controller)this.batch=undefined;
      if(!controller.signal.aborted){
        for(const id of ids){this.seen.delete(id);this.seen.set(id,Date.now());}
        while(this.seen.size>144)this.seen.delete(this.seen.keys().next().value!);
      }
      if(this.observer)this.pump();
    });
  }

  stop():void{
    if(!this.observer)return;
    this.observer.disconnect();
    this.observer=undefined;
    this.batch?.controller.abort();
    this.batch=undefined;
    this.cards.clear();
    this.visible.clear();
  }

  clear():void{this.stop();this.seen.clear();this.lastFocus=0;this.unavailableUntil=0;this.refreshPending=false;}
}
