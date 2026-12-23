import { channels, collections, collectionTitles, continueWatching, homeSectionOrder, type HomeSection } from '../data/browse.ts';
import { titles, type Format, type Title, type View } from '../data/media.ts';
import { artPosition, escapeHtml, mediaCard } from './render.ts';
import { rovingTabIndices } from '../navigation/directional.ts';

export type BrowseSection = 'home' | 'movies' | 'series' | 'collections' | 'live' | 'favorites' | 'continue';
export interface BrowseOptions {
  section: BrowseSection;
  view: View;
  query: string;
  favorites: ReadonlySet<string>;
  overrides: Record<string, Format>;
  focusedKey: string | null;
  collectionId: string | null;
}

function heading(label: string, section: BrowseSection, viewAll = true): string {
  return `<div class="shelf-heading"><h2>${escapeHtml(label)}</h2>${viewAll ? `<button class="view-all" data-section="${section}" aria-label="View all ${escapeHtml(label)}">View all <span aria-hidden="true">→</span></button>` : ''}</div>`;
}
function physicalRow(id: string, label: string, section: BrowseSection, items: Title[], view: View, row: number, tabs: Record<string,number>, overrides: Record<string,Format>, size = ''): string {
  return `<section class="browse-row shelf-section" data-row="${row}" data-shelf="${id}" aria-label="${escapeHtml(label)}">${heading(label,section)}<div class="shelf-niche"><div class="shelf-track view-${view}">${items.map(item => mediaCard(item,size,overrides[item.id],tabs[`${id}:${item.id}`] ?? -1,`${id}:${item.id}`)).join('')}</div><div class="shelf-surface"></div><div class="shelf-edge"></div></div></section>`;
}
function continueRow(row: number, tabs: Record<string,number>): string {
  return `<section class="browse-row cinema-section" data-row="${row}" data-shelf="continue" aria-label="Continue Watching">${heading('Continue Watching','continue')}<div class="cinema-track">${continueWatching().map(item => `<button class="continue-card browse-target" data-focus-key="continue:${escapeHtml(item.id)}" data-open="${escapeHtml(item.id)}" tabindex="${tabs[`continue:${item.id}`] ?? -1}" aria-label="Resume ${escapeHtml(item.name)}, ${item.progress}% watched"><span class="continue-image" style="${artPosition(item)}"></span><span class="continue-shade"></span><span class="continue-play" aria-hidden="true">▶</span><span class="continue-text"><strong>${escapeHtml(item.name)}</strong><small>Resume · ${Math.round(100-(item.progress || 0))}% remaining</small></span><span class="progress-rail"><span style="width:${item.progress}%"></span></span></button>`).join('')}</div></section>`;
}
function collectionRow(row: number, tabs: Record<string,number>): string {
  return `<section class="browse-row collection-section" data-row="${row}" data-shelf="collections" aria-label="Collections">${heading('Collections','collections')}<div class="collection-track">${collections.map(collection => {
    const feature = titles.find(item => item.id === collection.featureId)!;
    return `<button class="collection-box browse-target" data-collection="${collection.id}" data-focus-key="collections:${collection.id}" tabindex="${tabs[`collections:${collection.id}`] ?? -1}" aria-label="Open ${escapeHtml(collection.name)} collection, ${collection.itemIds.length} titles"><span class="collection-box-art" style="${artPosition(feature)}"></span><span class="collection-box-spine"></span><span class="collection-box-copy"><small>COLLECTOR'S EDITION · ${collection.itemIds.length} TITLES</small><strong>${escapeHtml(collection.name)}</strong><span>${escapeHtml(collection.description)}</span></span></button>`;
  }).join('')}</div></section>`;
}
function liveRow(row: number, tabs: Record<string,number>): string {
  return `<section class="browse-row live-section" data-row="${row}" data-shelf="live" aria-label="Live TV">${heading('Live TV','live')}<div class="channel-track">${channels.map(channel => `<button class="channel-card browse-target theme-${channel.theme}" data-channel="${channel.id}" data-focus-key="live:${channel.id}" tabindex="${tabs[`live:${channel.id}`] ?? -1}" aria-label="${escapeHtml(channel.name)}. Now: ${escapeHtml(channel.program)}. ${escapeHtml(channel.time)}"><span class="channel-top"><b>${channel.number}</b><span>● LIVE</span></span><strong>${escapeHtml(channel.name)}</strong><span class="channel-program">Now · ${escapeHtml(channel.program)}</span><span class="channel-time">${escapeHtml(channel.time)}</span><span class="progress-rail"><span style="width:${channel.progress}%"></span></span><small>${escapeHtml(channel.next)}</small></button>`).join('')}</div><p class="mock-note">Mock channels and schedules · No live stream connected</p></section>`;
}

export function browseView(options: BrowseOptions): string {
  const {section,view,query,favorites,overrides,focusedKey,collectionId} = options;
  const search = query.trim().toLowerCase();
  const matches = (item: Title) => !search || [item.name,item.genre,item.kicker].some(value=>value.toLowerCase().includes(search));
  const collection = collections.find(item=>item.id===collectionId);
  const sections: HomeSection[] = section === 'home' && !search ? [...homeSectionOrder] : section === 'movies' ? ['movies'] : section === 'series' ? ['series'] : section === 'collections' && !collection ? ['collections'] : section === 'live' ? ['live'] : section === 'continue' ? ['continue'] : ['movies','series'];
  const visibleTitles = collection ? collectionTitles(collection).filter(matches) : titles.filter(matches);
  const movieItems = visibleTitles.filter(item=>item.kind==='movie' && (section!=='favorites'||favorites.has(item.id)));
  const seriesItems = visibleTitles.filter(item=>item.kind==='series' && (section!=='favorites'||favorites.has(item.id)));
  const keys: string[] = [];
  for(const id of sections) {
    if(id==='continue') keys.push(...continueWatching().filter(matches).map(item=>`continue:${item.id}`));
    if(id==='movies') keys.push(...movieItems.map(item=>`movies:${item.id}`));
    if(id==='series') keys.push(...seriesItems.map(item=>`series:${item.id}`));
    if(id==='collections') keys.push(...collections.map(item=>`collections:${item.id}`));
    if(id==='live') keys.push(...channels.map(item=>`live:${item.id}`));
  }
  const tabs = rovingTabIndices(keys,focusedKey);
  const title = collection?.name || ({home:'Your collection',movies:'Movies',series:'TV shows',collections:'Collections',live:'Live TV',favorites:'Favorites',continue:'Continue Watching'} as Record<BrowseSection,string>)[section];
  const rows = sections.map((id,row) => {
    if(id==='continue') return continueRow(row,tabs);
    if(id==='movies') return movieItems.length ? physicalRow('movies','Movies','movies',movieItems,view,row,tabs,overrides) : '';
    if(id==='series') return seriesItems.length ? physicalRow('series','TV Shows','series',seriesItems,view,row,tabs,overrides,'box-set-card') : '';
    if(id==='collections') return collectionRow(row,tabs);
    return liveRow(row,tabs);
  }).join('');
  return `<main id="main" class="home immersive-home"><div class="collection-head"><div><span class="eyebrow muted">RETROFIN LIBRARY</span><h1>${escapeHtml(title)} <span class="count">${visibleTitles.length} titles</span></h1></div><div class="view-switch" role="group" aria-label="Browsing view">${(['cover','spine','showcase'] as View[]).map(mode=>`<button data-view="${mode}" class="${view===mode?'active':''}" aria-pressed="${view===mode}" title="${mode} view">${mode==='cover'?'▦':mode==='spine'?'▥':'◫'}<span>${mode[0].toUpperCase()+mode.slice(1)}</span></button>`).join('')}</div></div>${rows || '<div class="empty-state"><h2>No media found</h2><p>Try another search or filter.</p></div>'}</main>`;
}
