import {escapeHtml as e} from './html.ts';

export interface SearchHit {id:string;title:string;year?:number;kind:string;poster?:string;art?:string}
export const searchDelay=170;

export class SearchOverlay {
  private timer=0;
  private request?:AbortController;
  private previousFocus?:HTMLElement;
  private previousScroll?:{left:number;top:number};
  private restoreFrame=0;
  private revision=0;
  private viewport?:VisualViewport;
  constructor(private root:HTMLElement,private lookup:(value:string,signal:AbortSignal)=>Promise<SearchHit[]>,
    private cached:(value:string)=>SearchHit[]|undefined,private remote:()=>boolean){}
  private get form(){return this.root.querySelector<HTMLFormElement>('#header-search');}
  get input(){return this.form?.querySelector<HTMLInputElement>('input');}
  get query(){return this.input?.value.trim()??'';}
  private get results(){return this.form?.querySelector<HTMLElement>('#search-suggestions');}

  open():void{
    this.clear();
    const {form,input}=this;
    if(!form||!input)return;
    cancelAnimationFrame(this.restoreFrame);
    delete form.dataset.restoringScroll;
    const active=document.activeElement;
    this.previousFocus=active instanceof HTMLElement&&this.root.contains(active)?active:undefined;
    this.previousScroll={left:window.scrollX,top:window.scrollY};
    this.viewport=window.visualViewport??undefined;
    this.viewport?.addEventListener('resize',this.resize);
    form.hidden=false;
    this.resize();
    input.value='';
    input.focus({preventScroll:true});
  }
  close(restore:boolean):void{
    this.clear();
    const form=this.form;
    const position=restore?this.previousScroll:undefined;
    if(form){
      if(position)form.dataset.restoringScroll='';
      form.hidden=true;
    }
    this.viewport?.removeEventListener('resize',this.resize);
    this.viewport=undefined;
    const returnTo=this.previousFocus?.isConnected?this.previousFocus:this.root.querySelector<HTMLElement>('[data-search]');
    if(restore)returnTo?.focus({preventScroll:true});
    if(position&&form){
      const restoreScroll=()=>{
        if(window.scrollX!==position.left||window.scrollY!==position.top)window.scrollTo({...position,behavior:'instant'});
      };
      restoreScroll();
      this.restoreFrame=requestAnimationFrame(()=>{
        restoreScroll();
        delete form.dataset.restoringScroll;
      });
    }
    this.previousScroll=undefined;
    this.previousFocus=undefined;
  }
  private resize=()=>{
    const form=this.form;
    if(form)form.style.setProperty('--search-available',Math.max(116,(this.viewport?.height??innerHeight)-(this.root.querySelector('.site-header')?.getBoundingClientRect().bottom??0)-12)+'px');
  };
  private clear():void{
    ++this.revision;
    clearTimeout(this.timer);
    this.request?.abort();
    this.request=undefined;
    this.results?.replaceChildren();
  }
  change():void{
    this.clear();
    const query=this.query.slice(0,150);
    const results=this.results;
    if(!query||!results)return;
    const ready=this.cached(query);
    if(ready){this.paint(ready,false);return;}
    const revision=this.revision;
    this.timer=window.setTimeout(async()=>{
      const request=new AbortController();
      this.request=request;
      this.paint([],true);
      try{
        const hits=await this.lookup(query,request.signal);
        if(revision===this.revision&&!request.signal.aborted)this.paint(hits,false);
      }catch{
        if(revision===this.revision&&!request.signal.aborted)this.paint([],false,'Search is temporarily unavailable.');
      }
    },this.remote()?searchDelay:0);
  }
  private paint(hits:SearchHit[],pending:boolean,error=''):void{
    const results=this.results;
    if(!results)return;
    const kindLabel:Record<string,string>={movie:'Movie',series:'Series'};
    results.innerHTML=hits.map(hit=>{
      const image=hit.poster&&/^\/(?!\/)[a-z0-9/_%.?&=+-]+$/i.test(hit.poster)?hit.poster:undefined;
      const label=kindLabel[hit.kind]??'Title';
      return '<button class="search-suggestion" type="button" data-search-suggestion="'+e(hit.id)+'">'+
        '<span class="search-thumb'+(!image&&hit.art?' search-thumb-demo':'')+'"'+(!image&&hit.art?' style="'+e(hit.art)+'"':'')+' aria-hidden="true">'+(image?'<img alt="" width="36" height="52" fetchpriority="high" draggable="false" decoding="async" src="'+e(image)+'">':'')+'</span>'+
        '<span><strong>'+e(hit.title)+'</strong><small>'+[hit.year||'',label].filter(Boolean).join(' · ')+'</small></span></button>';
    }).join('')+(!hits.length?'<p role="status">'+(pending?'Searching…':error||'No matching titles.')+'</p>':'')+
      '<button class="search-all" type="submit">View all results</button>';
  }
  move(event:KeyboardEvent):boolean{
    if((event.key!=='ArrowDown'&&event.key!=='ArrowUp')||!this.form?.contains(event.target as Node))return false;
    const choices=[this.input,...this.form.querySelectorAll<HTMLButtonElement>('#search-suggestions button')].filter(Boolean) as HTMLElement[];
    const index=choices.indexOf(event.target as HTMLElement);
    const target=choices[index+(event.key==='ArrowDown'?1:-1)];
    event.preventDefault();
    if(target){target.focus({preventScroll:true});if(target!==this.input)target.scrollIntoView({block:'nearest'});}
    return true;
  }
}
