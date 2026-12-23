import { channels, collections, collectionTitles, continueWatching, homeSectionOrder, type HomeSection } from '../data/browse.ts';
import { titles, type Format, type Title, type View } from '../data/media.ts';
import { artPosition, escapeHtml, mediaCard } from './render.ts';
import { shelfHeader } from './shelfHeader.ts';
import { resumeEntry } from '../data/playback.ts';
import { rovingTabIndices } from '../navigation/directional.ts';
import { filterCatalog, filterOptions, groupCatalog, hasActiveFilters, sortCatalog, metadata, genreMembership, filterKeys, filterLabels, nativeFilters, type FilterKey, type GroupBy, type LibraryPrefs, type QueryContext, type SortBy } from '../data/catalog.ts';

export type BrowseSection = 'home' | 'movies' | 'series' | 'collections' | 'live' | 'favorites' | 'continue';
export interface BrowseOptions {
  section: BrowseSection;
  view: View;
  query: string;
  favorites: ReadonlySet<string>;
  overrides: Record<string, Format>;
  focusedKey: string | null;
  collectionId: string | null;
  watched: ReadonlySet<string>; homeOrder: HomeSection[]; libraryPrefs: Record<"movies"|"series",LibraryPrefs>; filterOpen:boolean; wallLimit:number; artwork?:ReadonlyMap<string,string>; allGenres?:boolean; genreOverrides?:Record<string,string>; capacity:number; groupPage:number;
}

function heading(label: string, section: BrowseSection, viewAll = true, physical = false): string {
  return shelfHeader(label, viewAll ? `<button class="view-all" data-section="${section}" aria-label="View all ${escapeHtml(label)}">View all <span aria-hidden="true">→</span></button>` : '', physical);
}
function physicalRow(id: string, label: string, section: BrowseSection, items: Title[], view: View, row: number, tabs: Record<string,number>, overrides: Record<string,Format>, size = ''): string {
  return `<section class="browse-row shelf-section" data-row="${row}" data-shelf="${id}" aria-label="${escapeHtml(label)}">${heading(label,section,true,true)}<div class="shelf-niche"><div class="shelf-track view-${view}">${items.map(item => mediaCard(item,size,overrides[item.id],tabs[`${id}:${item.id}`] ?? -1,`${id}:${item.id}`,undefined,view)).join('')}</div><div class="shelf-surface"></div><div class="shelf-edge"></div></div></section>`;
}
function continueRow(items:Title[], view:View, row:number, tabs:Record<string,number>, overrides:Record<string,Format>, viewAll:boolean):string {
  if (!items.length) return '';
  const cards = items.map(item=>mediaCard(item,'',overrides[item.id],tabs[`continue:${item.id}`] ?? -1,`continue:${item.id}`,resumeEntry(item),view)).join('');
  return `<section class="browse-row shelf-section resume-shelf" data-row="${row}" data-shelf="continue" aria-label="Continue Watching">
    ${heading('Continue Watching','continue',viewAll,true)}
    <div class="shelf-niche"><div class="shelf-track view-${view}">${cards}</div><div class="shelf-surface"></div><div class="shelf-edge"></div></div>
  </section>`;
}
function collectionRow(row: number, tabs: Record<string,number>): string {
  return `<section class="browse-row collection-section" data-row="${row}" data-shelf="collections" aria-label="Collections">${heading('Collections','collections',true,true)}<div class="collection-track">${collections.map(collection => {
    const feature = titles.find(item => item.id === collection.featureId)!;
    return `<button class="collection-box browse-target" data-collection="${collection.id}" data-focus-key="collections:${collection.id}" tabindex="${tabs[`collections:${collection.id}`] ?? -1}" aria-label="Open ${escapeHtml(collection.name)} collection, ${collection.itemIds.length} titles"><span class="collection-box-art" style="${artPosition(feature)}"></span><span class="collection-box-spine"></span><span class="collection-box-copy"><small>COLLECTOR'S EDITION · ${collection.itemIds.length} TITLES</small><strong>${escapeHtml(collection.name)}</strong><span>${escapeHtml(collection.description)}</span></span></button>`;
  }).join('')}</div></section>`;
}
function liveRow(row: number, tabs: Record<string,number>): string {
  return `<section class="browse-row live-section" data-row="${row}" data-shelf="live" aria-label="Live TV">${heading('Live TV','live',true,true)}<div class="channel-track">${channels.map(channel => `<button class="channel-card browse-target theme-${channel.theme}" data-channel="${channel.id}" data-focus-key="live:${channel.id}" tabindex="${tabs[`live:${channel.id}`] ?? -1}" aria-label="${escapeHtml(channel.name)}. Now: ${escapeHtml(channel.program)}. ${escapeHtml(channel.time)}"><span class="channel-top"><b>${channel.number}</b><span>● LIVE</span></span><strong>${escapeHtml(channel.name)}</strong><span class="channel-program">Now · ${escapeHtml(channel.program)}</span><span class="channel-time">${escapeHtml(channel.time)}</span><span class="progress-rail"><span style="width:${channel.progress}%"></span></span><small>${escapeHtml(channel.next)}</small></button>`).join('')}</div><p class="mock-note">Mock channels and schedules · No live stream connected</p></section>`;
}

function viewSwitch(view:View):string { return `<div class="view-switch" role="group" aria-label="Browsing view">${(['cover','spine','showcase'] as View[]).map(mode=>`<button data-view="${mode}" aria-label="${mode[0].toUpperCase()+mode.slice(1)} view" class="${view===mode?'active':''}" aria-pressed="${view===mode}" title="${mode} view">${mode==='cover'?'▦':mode==='spine'?'▥':'◫'}<span>${mode[0].toUpperCase()+mode.slice(1)}</span></button>`).join('')}</div>`; }
const sortLabels:Record<SortBy,string>={name:'Name',random:'Random',communityRating:'Community rating',criticRating:'Critic rating',dateAdded:'Date added',dateShowAdded:'Date show added',dateEpisodeAdded:'Date episode added',datePlayed:'Date played',parentalRating:'Parental rating',releaseDate:'Release date',runtime:'Runtime'};
const groupLabels:Record<GroupBy,string>={genre:'Genre',decade:'Decade',year:'Year',studio:'Studio',director:'Director',franchise:'Collection',none:'None'};
function libraryToolbar(items:Title[],prefs:LibraryPrefs,context:QueryContext,filterOpen:boolean,library:'movies'|'series'):string {
 const active=Object.entries(prefs.filters).flatMap(([key,values])=>(values||[]).map(value=>({key:key as FilterKey,value})));
 const choices=filterOpen?filterOptions(items,context):{};
 return `<div class="library-toolbar" aria-label="Library controls"><div class="toolbar-actions"><button data-play-all>▶ Play all <small>demo</small></button><button data-shuffle>Shuffle <small>demo</small></button><button data-filter-toggle aria-expanded="${filterOpen}" class="${hasActiveFilters(prefs)?'active':''}">Filters${active.length+(prefs.genre?1:0)+(prefs.groupValue?1:0)+(prefs.alpha?1:0)?` <b>${active.length+(prefs.genre?1:0)+(prefs.groupValue?1:0)+(prefs.alpha?1:0)}</b>`:''}</button><label>Sort <select data-library-sort>${Object.entries(sortLabels).filter(([key])=>library==='movies'?!['dateShowAdded','dateEpisodeAdded'].includes(key):key!=='runtime').map(([key,label])=>`<option value="${key}" ${prefs.sortBy===key?'selected':''}>${label}</option>`).join('')}</select></label><button data-sort-order ${prefs.sortBy==='random'?'disabled':''} aria-label="${prefs.descending?'Descending':'Ascending'} sort order" title="Reverse sort order">${prefs.descending?'↓':'↑'}</button><label>Group <select data-library-group>${Object.entries(groupLabels).map(([key,label])=>`<option value="${key}" ${prefs.groupBy===key?'selected':''}>${label}</option>`).join('')}</select></label><label>Cases per shelf <select data-shelf-capacity>${[2,3,4,5,6,7,8].map(n=>`<option value="${n}" ${prefs.casesPerShelf===n?'selected':''}>${n}</option>`).join('')}</select></label>${viewSwitch(prefs.view)}</div>${prefs.genre||prefs.groupValue||prefs.alpha||active.length?`<div class="active-filters">${prefs.genre?`<button data-clear-genre>Genre: ${escapeHtml(prefs.genre)} ×</button>`:''}${prefs.groupValue?`<button data-clear-group>${groupLabels[prefs.groupBy]}: ${escapeHtml(prefs.groupValue)} ×</button>`:''}${prefs.alpha?`<button data-clear-alpha>Letter: ${prefs.alpha} ×</button>`:''}${active.map(({key,value})=>`<button data-remove-filter="${key}" data-filter-value="${escapeHtml(value)}">${filterLabels[key]}: ${escapeHtml(value)} ×</button>`).join('')}<button data-reset-filters>Clear all</button></div>`:''}</div>
 ${filterOpen?`<section class="filter-panel" aria-label="Library filters"><div class="filter-panel-head"><h2>Filters</h2><button data-filter-toggle>Close</button></div><p>Multiple values within a filter match any; different filters combine.</p><div class="filter-grid">${filterKeys.map(key=>{const options=choices[key]||[];return `<fieldset><legend>${filterLabels[key]} <small>${nativeFilters.has(key)?'Jellyfin metadata':'RetroFin'}</small></legend>${options.map(value=>`<label><input type="checkbox" data-library-filter="${key}" value="${escapeHtml(value)}" ${(prefs.filters[key]||[]).includes(value)?'checked':''}/>${escapeHtml(value)}</label>`).join('')}</fieldset>`;}).join('')}</div></section>`:''}`;
}
function wallRows(items:Title[],prefs:LibraryPrefs,tabs:Record<string,number>,overrides:Record<string,Format>,limit:number, capacity:number):string {
 const visible=items.slice(0,limit);const rows:string[]=[];for(let i=0;i<visible.length;i+=capacity){const chunk=visible.slice(i,i+capacity),row=i/capacity;
 rows.push(`<section class="browse-row wall-shelf shelf-section" data-row="${row}" aria-label="Cases ${i+1} to ${i+chunk.length}"><div class="shelf-niche"><div class="wall-track view-${prefs.view}" style="--shelf-capacity:${capacity}">${chunk.map(item=>mediaCard(item,'',overrides[item.id],tabs[`wall:${item.id}`]??-1,`wall:${item.id}`,undefined,prefs.view)).join('')}</div><div class="shelf-surface"></div><div class="shelf-edge"></div></div></section>`);}
 return `<div class="collection-wall">${rows.join('')}</div>${visible.length<items.length?`<button class="load-more" data-load-more>Show more cases · ${visible.length} of ${items.length}</button>`:''}`;
}
export function browseView(options: BrowseOptions): string {
 const {section,query,favorites,watched,overrides,focusedKey,collectionId,homeOrder,libraryPrefs,filterOpen,wallLimit} = options;
 const search=query.trim().toLowerCase();const matches=(item:Title)=>!search||[item.name,item.genre,item.kicker].some(value=>value.toLowerCase().includes(search));
 const collection=collections.find(item=>item.id===collectionId);
 const isLibrary=(section==='movies'||section==='series')&&!search;
 const prefs=libraryPrefs[section==='series'?'series':'movies'];const context:QueryContext={favorites,watched,artwork:options.artwork,overrides,allGenres:options.allGenres,genreOverrides:options.genreOverrides};
 const sections:HomeSection[]=section==='home'&&!search?homeOrder:section==='movies'?['movies']:section==='series'?['series']:section==='collections'&&!collection?['collections']:section==='live'?['live']:section==='continue'?['continue']:['movies','series'];
 const visibleTitles=collection?collectionTitles(collection).filter(matches):titles.filter(matches);
 const movieItems=visibleTitles.filter(item=>item.kind==='movie'&&(section!=='favorites'||favorites.has(item.id)));
 const seriesItems=visibleTitles.filter(item=>item.kind==='series'&&(section!=='favorites'||favorites.has(item.id)));
 const source=section==='series'?seriesItems:movieItems;
 const groupedSource=isLibrary&&prefs.groupValue?source.filter(item=>{const value=prefs.groupBy==='none'?'All titles':prefs.groupBy==='genre'?genreMembership(item,context):metadata(item,context)[prefs.groupBy];return (Array.isArray(value)?value:[value]).includes(prefs.groupValue);}):source;
 const alphabetical=isLibrary&&prefs.alpha?groupedSource.filter(item=>item.name.replace(/^The /i,'').toUpperCase().startsWith(prefs.alpha)):groupedSource;
 const filtered=isLibrary?filterCatalog(alphabetical,prefs.filters,context,prefs.genre):[];
 const wall=isLibrary&&(prefs.groupBy==='none'||hasActiveFilters(prefs));
 const groups=isLibrary&&!wall?groupCatalog(filtered,prefs.groupBy,prefs.sortBy,prefs.descending,context):[];const sortedWall=wall?sortCatalog(filtered,prefs.sortBy,prefs.descending,context):[];
 const groupsPerPage=8;
 const lastPage=Math.max(0,Math.ceil(groups.length/groupsPerPage)-1);
 const groupPage=Math.min(options.groupPage,lastPage);
 const shownGroups=groups.slice(groupPage*groupsPerPage,(groupPage+1)*groupsPerPage);
 const letters=new Set(filtered.map(item=>item.name.replace(/^The /i,'').charAt(0).toUpperCase()));
 const resumeItems=sections.includes('continue')?continueWatching().filter(matches).slice(0,60):[];
 const keys:string[]=[];
 if(wall)keys.push(...sortedWall.slice(0,wallLimit).map(item=>`wall:${item.id}`));
 else if(isLibrary)for(const group of shownGroups)keys.push(...group.items.slice(0,40).map(item=>`${section}:${group.key}:${item.id}`));
 else for(const id of sections){if(id==='continue')keys.push(...resumeItems.map(item=>`continue:${item.id}`));if(id==='movies')keys.push(...movieItems.map(item=>`movies:${item.id}`));if(id==='series')keys.push(...seriesItems.map(item=>`series:${item.id}`));if(id==='collections')keys.push(...collections.map(item=>`collections:${item.id}`));if(id==='live')keys.push(...channels.map(item=>`live:${item.id}`));}
 const tabs=rovingTabIndices(keys,focusedKey);
 const title=search?'Search results':collection?.name||({home:'Your collection',movies:'Movies',series:'TV shows',collections:'Collections',live:'Live TV',favorites:'Favorites',continue:'Continue Watching'} as Record<BrowseSection,string>)[section];
 let rows='';
 if(wall)rows=sortedWall.length?wallRows(sortedWall,prefs,tabs,overrides,wallLimit,options.capacity):'';
 else if(isLibrary)rows=shownGroups.map((group,row)=>`<section class="browse-row shelf-section" data-row="${row}" data-shelf="${escapeHtml(group.key)}" aria-label="${escapeHtml(group.key)}">${shelfHeader(group.key,`<button class="view-all" data-group-value="${escapeHtml(group.key)}" aria-label="View all ${escapeHtml(group.key)} cases">View all <span aria-hidden="true">→</span></button>`,true)}<div class="shelf-niche"><div class="shelf-track view-${prefs.view}">${group.items.slice(0,40).map(item=>mediaCard(item,section==='series'?'box-set-card':'',overrides[item.id],tabs[`${section}:${group.key}:${item.id}`]??-1,`${section}:${group.key}:${item.id}`,undefined,prefs.view)).join('')}</div><div class="shelf-surface"></div><div class="shelf-edge"></div></div></section>`).join('');
 else rows=sections.map((id,row)=>{if(id==='continue')return continueRow(resumeItems,options.view,row,tabs,overrides,section!=='continue');if(id==='movies')return movieItems.length?physicalRow('movies','Movies','movies',movieItems.slice(0,60),options.view,row,tabs,overrides):'';if(id==='series')return seriesItems.length?physicalRow('series','TV Shows','series',seriesItems.slice(0,60),options.view,row,tabs,overrides,'box-set-card'):'';if(id==='collections')return collectionRow(row,tabs);return liveRow(row,tabs);}).join('');
 const count=isLibrary?filtered.length:visibleTitles.length;
 return `<main id="main" class="home immersive-home ${wall?'wall-mode':''}"><div class="room-cap" aria-hidden="true"><span>RetroFin <i>Video Store</i></span></div><div class="collection-head"><div><span class="eyebrow muted">RETROFIN LIBRARY</span><h1>${escapeHtml(title)} <span class="count">${count} title${count===1?'':'s'}</span></h1></div><div class="collection-tools">${section==='home'&&!search?`<div class="library-shortcuts" aria-label="Library shortcuts"><button data-section="favorites">Favorites</button><button data-section="continue">Continue Watching</button><button data-surprise>Surprise Me</button></div>`:''}${!isLibrary?viewSwitch(options.view):''}</div></div>${isLibrary?libraryToolbar(source,prefs,context,filterOpen,section as 'movies'|'series'):''}${isLibrary&&groups.length&&prefs.groupBy==='genre'&&!wall?`<nav class="alpha-nav" aria-label="Alphabetical quick navigation">${[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(letter=>`<button data-alpha="${letter}" ${letters.has(letter)?'':'disabled'}>${letter}</button>`).join('')}</nav>`:''}${lastPage>0?`<nav class="alpha-nav group-pages" aria-label="Shelf pages"><button data-group-page="${groupPage-1}" ${groupPage===0?'disabled':''}>Previous shelves</button><span>${groupPage+1} of ${lastPage+1}</span><button data-group-page="${groupPage+1}" ${groupPage===lastPage?'disabled':''}>Next shelves</button></nav>`:''}${rows||'<div class="empty-state"><h2>No media found</h2><p>Try another search or filter.</p></div>'}<div class="room-floor" aria-hidden="true"></div></main>`;
}
