import { escapeHtml } from './html.ts';

export interface FeatureCatalog {
  length:number;
  key:(index:number)=>string;
  title:(index:number)=>string;
  facts:(index:number)=>readonly string[];
  card:(index:number,active:boolean)=>string;
}

export class FeatureShelf {
  private rows=new Map<string,{catalog:FeatureCatalog;index:number}>();
  private selections=new Map<string,string>();

  constructor(private motionAllowed:()=>boolean) {}

  clear():void {this.rows.clear();}

  build(id:string,catalog:FeatureCatalog,focusKey:string|null):string {
    if(!catalog.length)return '';
    const target=focusKey?.startsWith(id+':')?focusKey:this.selections.get(id);
    let index=0;
    if(target)for(let i=0;i<catalog.length;i++){if(catalog.key(i)===target){index=i;break;}}
    const row={catalog,index};
    this.rows.set(id,row);
    return `<div class="feature-shelf" data-feature-key="${escapeHtml(id)}">${this.contents(row)}</div>`;
  }

  step(container:Element,direction:number):boolean {
    const shelf=container.closest<HTMLElement>('.feature-shelf');
    const id=shelf?.dataset.featureKey;
    const row=id?this.rows.get(id):undefined;
    if(!shelf||!row||!id)return false;
    const index=Math.max(0,Math.min(row.catalog.length-1,row.index+direction));
    if(index!==row.index){
      row.index=index;
      this.selections.delete(id);
      this.selections.set(id,row.catalog.key(index));
      const oldest=this.selections.keys().next();
      if(this.selections.size>128&&!oldest.done)this.selections.delete(oldest.value);
      shelf.innerHTML=this.contents(row);
      const track=shelf.querySelector('.feature-track');
      if(this.motionAllowed()){
        track?.animate([{transform:`translateX(${direction<0?-9:9}px)`,opacity:.87},{transform:'translateX(0)',opacity:1}],{duration:150,easing:'ease-out'});
      }
      shelf.querySelector<HTMLElement>('[data-feature-position="0"] .browse-target')?.focus({preventScroll:true});
    }
    return true;
  }

  private contents({catalog,index}:{catalog:FeatureCatalog;index:number}):string {
    let slots='';
    for(let offset=-2;offset<=2;offset++){
      const entry=index+offset;
      if(entry<0||entry>=catalog.length)continue;
      slots+=`<div class="feature-slot" data-feature-position="${offset}" style="--feature-column:${offset+3}">${catalog.card(entry,offset===0)}</div>`;
    }
    const facts=catalog.facts(index).filter(Boolean).map(value=>`<span>${escapeHtml(value)}</span>`).join('');
    return `<div class="shelf-niche"><div class="shelf-track feature-track view-showcase">${slots}</div><div class="shelf-surface"></div><div class="shelf-edge"></div></div>
      <div class="feature-note"><button data-feature-step="-1" aria-label="Previous title" ${index===0?'disabled':''}>‹</button><div aria-live="polite"><strong>${escapeHtml(catalog.title(index))}</strong><div class="feature-facts">${facts}</div></div><button data-feature-step="1" aria-label="Next title" ${index===catalog.length-1?'disabled':''}>›</button></div>`;
  }
}
