export class GenreShelves {
  private observer?:IntersectionObserver;
  private factories=new Map<string,()=>string>();
  private layout?:()=>void;
  private onDetach?:(id:string)=>void;

  pause():void {this.observer?.disconnect();}
  clear():void {
    this.pause();
    this.factories.clear();
  }
  add(id:string,render:()=>string):void {this.factories.set(id,render);}
  observe(root:Element,layout:()=>void,onDetach:(id:string)=>void):void{
    this.observer?.disconnect();
    this.layout=layout;this.onDetach=onDetach;
    const shelves=root.querySelectorAll<HTMLElement>('[data-local-genre]');
    if(!shelves.length)return;
    this.observer=new IntersectionObserver(entries=>{
      let changed=false;
      for(const {target,isIntersecting} of entries){
        const shelf=target as HTMLElement;
        const surface=shelf.querySelector<HTMLElement>('[data-genre-items]');
        if(!surface||!shelf.isConnected)continue;
        if(isIntersecting){
          if(!surface.childElementCount)changed=this.mount(shelf)||changed;
        }else if(surface.childElementCount&&!shelf.contains(document.activeElement)){
          surface.style.minHeight=`${surface.offsetHeight}px`;
          surface.replaceChildren();
          this.onDetach?.(shelf.dataset.localGenre??'');
        }
      }
      if(changed)this.layout?.();
    },{rootMargin:'440px 0px'});
    shelves.forEach(shelf=>this.observer!.observe(shelf));
  }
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
