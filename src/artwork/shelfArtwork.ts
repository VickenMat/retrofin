import {ArtworkClient, type ArtworkManifest, type ArtworkSize} from './client.ts';
import {approvedSurface} from './caseArt.ts';

export class ShelfArtwork {
  private readonly cards=new Map<HTMLElement,string>();
  private readonly visible=new Set<HTMLElement>();
  private readonly requests=new Map<string,AbortController>();
  private readonly seen=new Map<string,number>();
  private readonly replacements=new WeakMap<HTMLElement,string>();
  private observer?:IntersectionObserver;
  private size:ArtworkSize=192;
  private lastFocus=0;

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
    for(const [id,request] of this.requests){
      if(![...this.visible].some(card=>this.cards.get(card)===id))request.abort();
    }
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
      this.requests.get(id)?.abort();
    }else{
      if(Date.now()-this.lastFocus<3000)return;
      this.lastFocus=Date.now();
      this.seen.clear();
    }
    this.pump(true);
  }

  focus():void{if(this.observer)this.pump();}

  private pump(refresh=false):void{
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
      if(!id)continue;
      if(!budget.has(id)&&budget.size>=16)continue;
      budget.add(id);
      if(this.requests.size>=2)return;
      if(this.requests.has(id))continue;
      const edition=this.artwork.edition(id);
      const recent=this.seen.get(id);
      const present=this.artwork.peekConnected(id,this.size,edition);
      if(present&&(!refresh||recent)){
        this.apply(card,present);
        continue;
      }
      if(awaitingPosters||recent&&Date.now()-recent<12000)continue;
      const request=new AbortController();
      this.requests.set(id,request);
      const size=this.size;
      void this.artwork.getConnectedManifest(id,size,request.signal,edition,refresh)
        .then(manifest=>{
          if(!request.signal.aborted)for(const [candidate,media] of this.cards)if(media===id&&this.visible.has(candidate))this.apply(candidate,manifest);
        }).catch(error=>{
          if(!request.signal.aborted&&[401,403,404].includes((error as {status?:number})?.status??0)){
            for(const [candidate,media] of this.cards)if(media===id)this.apply(candidate);
          }
        }).finally(()=>{
          if(this.requests.get(id)===request)this.requests.delete(id);
          if(!request.signal.aborted){
            this.seen.delete(id);
            this.seen.set(id,Date.now());
            while(this.seen.size>144)this.seen.delete(this.seen.keys().next().value!);
          }
          if(this.observer)this.pump(refresh);
        });
    }
  }

  stop():void{
    if(!this.observer)return;
    this.observer.disconnect();
    this.observer=undefined;
    for(const request of this.requests.values())request.abort();
    this.requests.clear();
    this.cards.clear();
    this.visible.clear();
  }

  clear():void{this.stop();this.seen.clear();this.lastFocus=0;}
}
