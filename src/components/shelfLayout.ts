export function shelfInsets(track: HTMLElement): number {
  const style = getComputedStyle(track);
  return (parseFloat(style.paddingInlineStart) || 0) + (parseFloat(style.paddingInlineEnd) || 0);
}

/** Fit complete items into a shelf. Fractional CSS pixels can differ by layout engine. */
export function shelfCapacity(width: number, itemWidth: number, gap: number, maximum = Infinity): number {
  if (itemWidth <= 0) return 1;
  return Math.max(1, Math.min(maximum, Math.floor((width + gap + 0.01) / (itemWidth + gap))));
}

export function sizeHorizontalShelves(content: HTMLElement): void {
  const measurements = [...content.querySelectorAll<HTMLElement>('.shelf-track,.collection-track,.channel-track,[data-cast-track]')].flatMap(track => {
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
    const controls = track.closest('.browse-row')?.querySelector<HTMLElement>('.shelf-paging');
    if (controls) controls.hidden = track.childElementCount <= count;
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
