export class GenreShelves {
  private observer?:IntersectionObserver;
  private factories=new Map<string,()=>string>();
  private layout?:()=>void;
  private onDetach?:(id:string)=>void;
  private waiting=new Set<HTMLElement>();
  private frame=0;

  pause():void {
    this.observer?.disconnect();
    this.waiting.clear();
    cancelAnimationFrame(this.frame);
    this.frame=0;
  }
  clear():void {
    this.pause();
    this.factories.clear();
  }
  add(id:string,render:()=>string):void {this.factories.set(id,render);}
  observe(root:Element,layout:()=>void,onDetach:(id:string)=>void):void{
    this.pause();
    this.layout=layout;this.onDetach=onDetach;
    const shelves=root.querySelectorAll<HTMLElement>('[data-local-genre]');
    if(!shelves.length)return;
    this.observer=new IntersectionObserver(entries=>{
      const removed:{shelf:HTMLElement;surface:HTMLElement;height:number}[]=[];
      for(const {target,isIntersecting} of entries){
        const shelf=target as HTMLElement;
        const surface=shelf.querySelector<HTMLElement>('[data-genre-items]');
        if(!surface||!shelf.isConnected)continue;
        if(isIntersecting){
          if(!surface.childElementCount)this.waiting.add(shelf);
        }else{
          this.waiting.delete(shelf);
          if(surface.childElementCount&&!shelf.contains(document.activeElement))removed.push({shelf,surface,height:surface.offsetHeight});
        }
      }
      for(const {shelf,surface,height} of removed){
        surface.style.minHeight=`${height}px`;
        surface.replaceChildren();
        this.onDetach?.(shelf.dataset.localGenre??'');
      }
      if(this.waiting.size&&!this.frame)this.frame=requestAnimationFrame(this.mountNext);
    },{rootMargin:'440px 0px'});
    shelves.forEach(shelf=>this.observer!.observe(shelf));
  }
  private readonly mountNext=()=>{
    this.frame=0;
    const shelf=this.waiting.values().next().value;
    if(!shelf)return;
    this.waiting.delete(shelf);
    if(shelf.isConnected&&this.mount(shelf))this.layout?.();
    if(this.waiting.size)this.frame=requestAnimationFrame(this.mountNext);
  };
  ensure(shelf:HTMLElement):void{
    if(this.mount(shelf))this.layout?.();
  }
  private mount(shelf:HTMLElement):boolean{
    const surface=shelf.querySelector<HTMLElement>('[data-genre-items]');
    const factory=this.factories.get(shelf.dataset.localGenre??'');
    if(!surface||surface.childElementCount||!factory)return false;
    surface.innerHTML=factory();
    return true;
  }
}
