export function shelfInsets(track: HTMLElement): number {
  const style = getComputedStyle(track);
  return (parseFloat(style.paddingInlineStart) || 0) + (parseFloat(style.paddingInlineEnd) || 0);
}

/** Fit complete items into a shelf. Fractional CSS pixels can differ by layout engine. */
export function shelfCapacity(width: number, itemWidth: number, gap: number, maximum = Infinity): number {
  if (!Number.isFinite(itemWidth) || itemWidth <= 0) return 1;
  return Math.max(1, Math.min(maximum, Math.floor((width + gap + 0.01) / (itemWidth + gap))));
}

type ShelfEdges = {start:number; end:number; stride:number; width:number; viewport:number; frame:number; hidden:Set<Element>};
const shelfEdges=new WeakMap<HTMLElement,ShelfEdges>();

function markShelfEdges(track:HTMLElement,edges:ShelfEdges,offset:number):void {
  const right=offset+edges.viewport-edges.end;
  const first=Math.max(0,Math.floor(offset/edges.stride));
  const last=Math.min(track.children.length-1,Math.floor((right-edges.start)/edges.stride));
  const hidden=new Set<Element>();
  for(const index of [first,last]){
    const card=track.children[index];
    if(!card)continue;
    const left=edges.start+index*edges.stride;
    if(left<offset+edges.start-.65||left+edges.width>right+.65)hidden.add(card);
  }
  // A partial neighbor inside the lift padding must also stay out of view.
  for(const index of [first-1,last+1]){
    const card=track.children[index];
    if(card)hidden.add(card);
  }
  for(const card of edges.hidden)if(!hidden.has(card))card.removeAttribute('data-shelf-occluded');
  for(const card of hidden)if(!edges.hidden.has(card))card.setAttribute('data-shelf-occluded','');
  edges.hidden=hidden;
}

function observeShelf(track:HTMLElement,start:number,end:number,stride:number,width:number,viewport:number,offset:number):void {
  let edges=shelfEdges.get(track);
  if(!edges){
    edges={start,end,stride,width,viewport,frame:0,hidden:new Set()};
    shelfEdges.set(track,edges);
    const state=edges;
    track.addEventListener('scroll',()=>{
      if(state.frame)return;
      state.frame=requestAnimationFrame(()=>{
        state.frame=0;
        if(track.isConnected)markShelfEdges(track,state,track.scrollLeft);
      });
    },{passive:true});
  }else Object.assign(edges,{start,end,stride,width,viewport});
  markShelfEdges(track,edges,offset);
}

export function sizeHorizontalShelves(content: HTMLElement): void {
  const measurements = [...content.querySelectorAll<HTMLElement>('.shelf-track:not(.feature-track),.collection-track,.channel-track,[data-cast-track]')].flatMap(track => {
    const card = track.firstElementChild;
    const niche = track.parentElement;
    if (!(card instanceof HTMLElement) || !niche) return [];
    const style=getComputedStyle(track);
    const gap = parseFloat(style.columnGap) || 0;
    const start=parseFloat(style.paddingInlineStart)||0;
    const end=parseFloat(style.paddingInlineEnd)||0;
    const width = parseFloat(getComputedStyle(card).width) || card.offsetWidth;
    const insets=start+end;
    const nicheStyle=getComputedStyle(niche);
    const available=niche.clientWidth-(parseFloat(nicheStyle.paddingInlineStart)||0)-(parseFloat(nicheStyle.paddingInlineEnd)||0);
    return [{track,gap,width,available,insets,start,end,offset:track.scrollLeft}];
  });
  for (const {track,gap,width,available,insets,start,end,offset} of measurements) {
    const count = shelfCapacity(available-insets, width, gap);
    // Round up to the browser's layout unit so the last item never clips.
    const completeWidth = Math.ceil((count * width + (count - 1) * gap) * 64) / 64;
    const viewport=Math.min(available,completeWidth+insets);
    const inlineWidth=viewport+'px';
    if(track.style.width!==inlineWidth)track.style.width=inlineWidth;
    if(track.dataset.capacity!==String(count))track.dataset.capacity=String(count);
    if(track.classList.contains('shelf-track'))observeShelf(track,start,end,width+gap,width,viewport,offset);
  }
}

export function stepShelf(track: HTMLElement, direction: number, smooth: boolean): void {
  const cards = track.children as HTMLCollectionOf<HTMLElement>;
  if (cards.length < 2) return;
  const step = cards[1].offsetLeft - cards[0].offsetLeft;
  if (step <= 0) return;
  const count = Number(track.dataset.capacity) || 1;
  const target = Math.min(cards.length - count, Math.max(0, Math.round(track.scrollLeft / step) + direction));
  track.scrollTo({left: target * step, behavior: smooth ? 'smooth' : 'instant'});
}


export function reflowWall(wall:HTMLElement,capacity:number,start:number):void {
  const first=wall.querySelector<HTMLElement>('.wall-shelf');
  if(!first)return;
  const cards=[...wall.querySelectorAll<HTMLElement>('.wall-track > .media-card')];
  const template=first.cloneNode(true) as HTMLElement;
  template.querySelector('.wall-track')!.replaceChildren();
  const rows=document.createDocumentFragment();
  for(let index=0;index<cards.length;index+=capacity){
    const row=template.cloneNode(true) as HTMLElement;
    const track=row.querySelector<HTMLElement>('.wall-track')!;
    const chunk=cards.slice(index,index+capacity);
    row.dataset.row=String(index/capacity);
    row.setAttribute('aria-label',`Cases ${start+index+1} to ${start+index+chunk.length}`);
    track.style.setProperty('--shelf-capacity',String(capacity));
    track.append(...chunk);
    rows.append(row);
  }
  wall.replaceChildren(rows);
}
