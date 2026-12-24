import { requestLifetime } from '../navigation/requestLifetime.ts';
import { caseArt } from '../artwork/caseArt.ts';
import {publicTextureUrl,type ArtworkManifest} from '../artwork/client.ts';
import type {Title} from '../data/media.ts';
import { titles } from '../data/media.ts';
import { caseLabel,cover, displayFormat, escapeHtml } from './render.ts';

const spineSelector = '.view-spine .media-card';
export class SpinePreview {
  private anchor?: HTMLElement;
  private box?: HTMLElement;
  private timer = 0;
  private closeTimer = 0;
  private request?: AbortController;
  private imageUrl?: string;

  constructor(private app:HTMLElement, private watched:ReadonlySet<string>, private resolveTitle=(id:string)=>titles.find(item=>item.id===id),
    private getArt?:(item:Title,signal:AbortSignal)=>Promise<ArtworkManifest>|undefined) {
    app.addEventListener('pointerover',event=>{
      if (event.pointerType!=='mouse') return;
      const card=(event.target as Element).closest<HTMLElement>(spineSelector);
      if (card) this.show(card);
    });
    app.addEventListener('pointerout',event=>{
      if (event.pointerType!=='mouse') return;
      const card=(event.target as Element).closest(spineSelector);
      if(card===this.anchor && !card?.contains(event.relatedTarget as Node|null)) this.deferClose();
    });
    app.addEventListener('focusin',event=>{
      const card=(event.target as Element).closest<HTMLElement>(spineSelector);
      if(card?.matches(':focus-visible'))this.show(card);
      else if(this.anchor && this.anchor!==card)this.close();
    });
    app.addEventListener('focusout',event=>{if(event.target===this.anchor)this.deferClose();});
    app.addEventListener('pointerdown',event=>{
      if(this.anchor && !this.anchor.contains(event.target as Node) && !this.box?.contains(event.target as Node))this.close();
    });
    window.addEventListener('scroll',()=>{if(this.box)this.place();},{capture:true,passive:true});
    window.addEventListener('resize',()=>{if(this.box)this.place();});
    window.visualViewport?.addEventListener('resize',()=>{if(this.box)this.place();});
  }

  get focusKey():string|undefined {return this.anchor?.dataset.focusKey;}

  /** The first touch reveals a spine; a second touch activates the same case. */
  touch(card:HTMLElement):boolean {
    if(!card.matches(spineSelector)) return false;
    if(this.anchor===card) return false;
    this.show(card,0);
    return true;
  }

  show(card:HTMLElement,delay=140):void {
    if(!card.matches(spineSelector)) return;
    window.clearTimeout(this.closeTimer);
    if(this.anchor===card) return;
    this.close();
    this.anchor=card;
    this.timer=window.setTimeout(()=>this.paint(card),delay);
  }

  close():boolean {
    if(!this.anchor) return false;
    window.clearTimeout(this.timer);
    window.clearTimeout(this.closeTimer);
    this.anchor.removeAttribute('aria-describedby');
    this.anchor=undefined;
    this.box?.remove();
    this.box=undefined;
    this.request?.abort();
    this.request=undefined;
    if(this.imageUrl) URL.revokeObjectURL(this.imageUrl);
    this.imageUrl=undefined;
    return true;
  }

  private deferClose():void {
    window.clearTimeout(this.closeTimer);
    this.closeTimer=window.setTimeout(()=>{
      if(!this.anchor?.matches(':focus-visible')&&!this.box?.matches(':hover'))this.close();
    },130);
  }

  private paint(card:HTMLElement):void {
    if(!card.isConnected){this.close();return;}
    const item=this.resolveTitle(card.dataset.open ?? card.dataset.resume ?? '');
    if(!item){this.close();return;}
    const format=card.querySelector('.uhd')?'UHD':card.querySelector('.bluray')?'Blu-ray':displayFormat(item);
    const status=this.watched.has(item.id) ? 'Watched' : item.progress ? `${item.progress}% watched` : '';
    const box=document.createElement('div');
    box.className='spine-preview';
    box.id='spine-preview';
    box.role='tooltip';
    const {front,spine}=caseArt(item);
    box.innerHTML=`<div class="preview-case ${format==='UHD'?'uhd':format==='Blu-ray'?'bluray':'dvd'}" aria-hidden="true"><span class="case-top">${caseLabel(format)}</span>${cover(item,item.connected?front:null)}${spine?`<img class="preview-spine" src="${escapeHtml(spine)}" loading="lazy" draggable="false" alt="">`:''}</div>
      <div class="preview-facts"><strong>${escapeHtml(item.name)}</strong><span>${item.year} · ${escapeHtml(item.genre)}</span><span>${escapeHtml(item.runtime)} · ${escapeHtml(item.rating)}</span>${status?`<span>${status}</span>`:''}${card.hasAttribute('data-resume')?'<span>▶ Resume'+(item.connected?'':' demo')+'</span>':''}</div>`;
    this.box=box;
    box.addEventListener('pointerenter',()=>window.clearTimeout(this.closeTimer));
    box.addEventListener('pointerleave',()=>this.deferClose());
    this.app.append(box);
    card.setAttribute('aria-describedby',box.id);
    this.place();
    if(item.connected&&this.getArt){
      const request=new AbortController();
      this.request=request;
      void this.getArt(item,request.signal)?.then(manifest=>{
        if(request.signal.aborted||this.box!==box)return;
        const selected=publicTextureUrl(manifest.textures.front);
        if(selected)box.querySelector('.preview-case .cover-art')?.replaceWith(
          document.createRange().createContextualFragment(cover(item,selected)));
        const spine=publicTextureUrl(manifest.textures.spine);
        if(spine){
          const image=document.createElement('img');
          image.className='preview-spine';
          image.draggable=false;
          image.alt='';
          image.src=spine;
          box.querySelector('.preview-case')?.append(image);
        }
      }).catch(()=>{/* Keep the authorized Jellyfin poster on a CE miss. */});
    }else if(front&&this.box===box)void this.loadFront(box,front);
  }

  private async loadFront(box:HTMLElement, texture:string):Promise<void> {
    const request=new AbortController();
    this.request=request;
    const lifetime=requestLifetime(2000,[request.signal]);
    try {
      const response=await fetch(texture,{signal:lifetime.signal});
      if(!response.ok) return;
      const blob=await response.blob();
      if(this.box!==box || request.signal.aborted) return;
      this.imageUrl=URL.createObjectURL(blob);
      const img=document.createElement('img');
      img.className='authentic-front';
      img.alt='';
      img.draggable=false;
      img.decoding='async';
      img.addEventListener('load',()=>img.parentElement?.classList.add('art-loaded'),{once:true});
      box.querySelector('.cover-art')?.append(img);
      img.src=this.imageUrl;
    } catch { /* Keep the local cover when the selected texture is unavailable. */ }
    finally{lifetime.dispose();}
  }

  private place():void {
    const {anchor,box}=this;
    if(!anchor || !box) return;
    if(!anchor.isConnected){this.close();return;}
    const source=anchor.getBoundingClientRect();
    const track=anchor.closest('.shelf-track,.wall-track')?.getBoundingClientRect();
    const viewport=window.visualViewport;
    const width=viewport?.width??document.documentElement.clientWidth, height=(viewport?.height??window.innerHeight)+(viewport?.offsetTop??0);
    const ceiling=Math.max(viewport?.offsetTop??0,this.app.querySelector('.site-header')?.getBoundingClientRect().bottom??0);
    if(source.bottom<=ceiling || source.top>=height || (track && (source.right<=track.left||source.left>=track.right))){this.close();return;}
    const gap=8, right=source.right+gap;
    const left=right+box.offsetWidth<=width-gap ? right : source.left-gap-box.offsetWidth;
    box.style.left=`${Math.max(gap,Math.min(width-box.offsetWidth-gap,left))}px`;
    box.style.top=`${Math.max(ceiling+gap,Math.min(height-box.offsetHeight-gap,source.top))}px`;
  }
}
