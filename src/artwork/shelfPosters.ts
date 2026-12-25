import {navigationMetrics} from '../navigation/navigationMetrics.ts';

export class ShelfPosters {
  private observed=new Set<HTMLImageElement>();
  private readonly observer=new IntersectionObserver(entries=>{
    const nearby=entries.filter(entry=>entry.isIntersecting);
    // The nearby window includes only one small step outside the viewport.
    nearby.sort((a,b)=>Math.max(0,a.boundingClientRect.top-innerHeight)-Math.max(0,b.boundingClientRect.top-innerHeight));
    for(const {target,boundingClientRect} of nearby){
      const image=target as HTMLImageElement;
      const visible=boundingClientRect.top<innerHeight&&boundingClientRect.bottom>0;
      this.load(image,visible);
    }
  },{rootMargin:'96px 0px'});
  observe(root:HTMLElement):void{
    for(const image of this.observed)if(!root.contains(image)){
      this.observed.delete(image);this.observer.unobserve(image);
    }
    root.querySelectorAll<HTMLImageElement>('img[data-poster-src]').forEach(image=>{
      if(this.observed.has(image))return;
      this.observed.add(image);this.observer.observe(image);
    });
  }
  focus(card:HTMLElement):void{
    const image=card.querySelector<HTMLImageElement>('img[data-poster-src]');
    if(image)this.load(image,true);
  }
  private load(image:HTMLImageElement,visible:boolean):void{
    if(!image.isConnected||!image.dataset.posterSrc)return;
    if(visible)navigationMetrics.mark('imageRequest');
    image.fetchPriority=visible?'auto':'low';
    if(image.dataset.posterSrcset)image.srcset=image.dataset.posterSrcset;
    image.src=image.dataset.posterSrc;
    delete image.dataset.posterSrc;
    delete image.dataset.posterSrcset;
    this.observer.unobserve(image);this.observed.delete(image);
    if(!visible||!navigationMetrics.enabledNow)return;
    const generation=navigationMetrics.generation();
    void image.decode().then(()=>{
      if(!image.isConnected||navigationMetrics.generation()!==generation)return;
      navigationMetrics.mark('firstImage');
      const visibleImages=[...document.querySelectorAll<HTMLImageElement>('#content .media-card img.authentic-front,#content .media-card img.spine-fragment')].filter(img=>{
        const rect=img.getBoundingClientRect();
        const track=img.closest('.shelf-track')?.getBoundingClientRect();
        return rect.width>0&&rect.bottom>0&&rect.top<innerHeight&&(!track||rect.right>track.left&&rect.left<track.right);
      });
      if(visibleImages.length&&visibleImages.every(img=>img.complete&&img.naturalWidth))navigationMetrics.mark('visibleImages');
    }).catch(()=>{});
  }
}
