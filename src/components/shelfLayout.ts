export function shelfInsets(track: HTMLElement): number {
  const style = getComputedStyle(track);
  return (parseFloat(style.paddingInlineStart) || 0) + (parseFloat(style.paddingInlineEnd) || 0);
}

/** Fit complete items into a shelf. Fractional CSS pixels can differ by layout engine. */
export function shelfCapacity(width: number, itemWidth: number, gap: number, maximum = Infinity): number {
  if (itemWidth <= 0) return 1;
  return Math.max(1, Math.min(maximum, Math.floor((width + gap + 0.01) / (itemWidth + gap))));
}

const spineTimers=new WeakMap<HTMLElement,number>();
function markSpineEdges(track:HTMLElement):void {
  const bounds=track.getBoundingClientRect();
  for(const card of track.children){
    const box=card.getBoundingClientRect();
    card.toggleAttribute('data-spine-occluded',box.left<bounds.left-.5||box.right>bounds.right+.5);
  }
  track.removeAttribute('data-spine-scrolling');
}
function observeSpine(track:HTMLElement):void {
  if(!track.hasAttribute('data-spine-settling')){
    track.setAttribute('data-spine-settling','');
    track.addEventListener('scroll',()=>{
      track.setAttribute('data-spine-scrolling','');
      window.clearTimeout(spineTimers.get(track));
      spineTimers.set(track,window.setTimeout(()=>markSpineEdges(track),120));
    },{passive:true});
  }
  markSpineEdges(track);
}

export function sizeHorizontalShelves(content: HTMLElement): void {
  const measurements = [...content.querySelectorAll<HTMLElement>('.shelf-track:not(.feature-track),.collection-track,.channel-track,[data-cast-track]')].flatMap(track => {
    const card = track.firstElementChild;
    const niche = track.parentElement;
    if (!(card instanceof HTMLElement) || !niche) return [];
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    const width = parseFloat(getComputedStyle(card).width) || card.offsetWidth;
    const insets = shelfInsets(track);
    const available = niche.clientWidth;
    return [{track,gap,width,available,insets}];
  });
  for (const {track,gap,width,available,insets} of measurements) {
    const count = shelfCapacity(available-insets, width, gap);
    // Round up to the browser's layout unit so the last item never clips.
    const completeWidth = Math.ceil((count * width + (count - 1) * gap) * 64) / 64;
    track.style.width = `${Math.min(available, completeWidth+insets)}px`;
    track.dataset.capacity = String(count);
    if(track.classList.contains('view-spine'))observeSpine(track);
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
