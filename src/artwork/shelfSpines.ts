import { ArtworkClient, publicTextureUrl } from './client.ts';

interface SpineEntry { url:string|null; expires:number }

export class ShelfSpines {
  private readonly cache=new Map<string,SpineEntry>();
  private readonly cards=new Map<HTMLElement,string>();
  private readonly visible=new Set<HTMLElement>();
  private readonly requests=new Map<string,AbortController>();
  private observer?:IntersectionObserver;

  constructor(private readonly artwork:ArtworkClient) {}

  observe(root:HTMLElement,enabled:boolean):void{
    if(!enabled){
      this.stop();
      return;
    }
    this.observer??=new IntersectionObserver(entries=>{
      for(const {target,isIntersecting} of entries){
        const card=target as HTMLElement;
        if(isIntersecting)this.visible.add(card);
        else this.visible.delete(card);
      }
      this.pump();
    },{rootMargin:'100px 0px'});
    const mounted=new Set(root.querySelectorAll<HTMLElement>('.view-spine [data-open], .view-spine [data-resume]'));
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
  }

  private apply(card:HTMLElement,url:string|null):void{
    const spine=card.querySelector<HTMLElement>('.case-spine');
    if(!spine)return;
    const existing=spine.querySelector<HTMLImageElement>('.authentic-spine');
    if(url&&existing?.getAttribute('src')===url)return;
    existing?.remove();
    spine.classList.remove('spine-loaded');
    if(!url)return;
    const image=new Image();
    image.className='authentic-spine';
    image.alt='';
    image.draggable=false;
    image.decoding='async';
    image.src=url;
    spine.append(image);
  }

  refresh():void{
    if(!this.observer)return;
    for(const entry of this.cache.values())entry.expires=0;
    this.pump();
  }

  private pump():void{
    for(const card of this.visible){
      const id=this.cards.get(card);
      if(!id||!card.isConnected)continue;
      const entry=this.cache.get(id);
      if(entry&&entry.expires>Date.now()){
        this.apply(card,entry.url);
        continue;
      }
      if(this.requests.size>=3||this.requests.has(id))continue;
      const request=new AbortController();
      this.requests.set(id,request);
      void this.artwork.getConnectedManifest(id,192,request.signal)
        .then(manifest=>{
          const spine=manifest.textures.spine;
          const url=publicTextureUrl(spine);
          return url&&spine?url+'&v='+encodeURIComponent(spine.artworkId):null;
        })
        .catch(()=>null)
        .then(url=>{
          if(request.signal.aborted)return;
          this.cache.delete(id);
          this.cache.set(id,{url,expires:Date.now()+(url?25000:10000)});
          while(this.cache.size>160)this.cache.delete(this.cache.keys().next().value!);
          for(const [candidate,media] of this.cards)if(media===id)this.apply(candidate,url);
        }).finally(()=>{
          if(this.requests.get(id)===request)this.requests.delete(id);
          if(this.observer)this.pump();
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

  clear():void{
    this.stop();
    this.cache.clear();
  }
}
