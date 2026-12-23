import { channels, collections, collectionTitles, type Channel, type Collection } from '../data/browse.ts';
import { canBrowseTitle, demoLibraries, homeSectionLabels, newReleases, type HomeSection, type LibraryDestination } from '../data/home.ts';
import { mediaImage } from '../artwork/caseArt.ts';
import { titles, type Format, type Title, type View } from '../data/media.ts';
import { artPosition, escapeHtml, mediaCard } from './render.ts';
import type { FeatureShelf } from './featureShelf.ts';
import { shelfHeader } from './shelfHeader.ts';
import { resumeEntry } from '../data/playback.ts';
import { rovingTabIndices } from '../navigation/directional.ts';
import { filterCatalog, filterOptions, groupCatalog, hasActiveFilters, sortCatalog, metadata, genreMembership, filterKeys, filterLabels, type FilterKey, type GroupBy, type LibraryPrefs, type QueryContext, type SortBy } from '../data/catalog.ts';

export type BrowseSection = 'home' | 'movies' | 'series' | 'collections' | 'live' | 'favorites' | 'continue';
export interface BrowseOptions {
  section: BrowseSection;
  features?:FeatureShelf;
  view: View;
  query: string;
  favorites: ReadonlySet<string>;
  overrides: Record<string, Format>;
  focusedKey: string | null;
  collectionId: string | null;
  watched: ReadonlySet<string>; homeOrder: HomeSection[]; libraries: LibraryDestination[]; library?:LibraryDestination; prefs:LibraryPrefs; panel:LibraryPanel|null; wallLimit:number; wallStart:number; artwork?:ReadonlyMap<string,string>; allGenres?:boolean; genreOverrides?:Record<string,string>; capacity:number; groupPage:number;
}

function heading(label: string, section: BrowseSection, viewAll = true): string {
  return shelfHeader(label, viewAll ? `<button class="view-all" data-section="${section}" aria-label="View all ${escapeHtml(label)}">View all</button>` : '');
}
const nameOrder=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
function rack(cards:string,view:View):string {
  return `<div class="shelf-niche"><div class="shelf-track view-${view}">${cards}</div><div class="shelf-surface"></div><div class="shelf-edge"></div></div>`;
}
function featureRow(features:FeatureShelf|undefined,id:string,items:readonly Title[],overrides:Record<string,Format>,focus:string|null,resume=false):string {
  return features?.build(id,{
    length:items.length,key:index=>`${id}:${items[index]!.id}`,title:index=>items[index]!.name,
    facts:index=>{const item=items[index]!,progress=resume?resumeEntry(item):undefined;return [String(item.year||''),item.genre,progress?.episode??item.runtime,progress?.remaining?`${progress.remaining} left`:''];},
    card:(index,active)=>{const item=items[index]!;return mediaCard(item,'',overrides[item.id],active?0:-1,`${id}:${item.id}`,resume?resumeEntry(item):undefined,'showcase');}
  },focus)??'';
}
function physicalRow(id: string, label: string, section: BrowseSection, items: Title[], view: View, row: number, tabs: Record<string,number>, overrides: Record<string,Format>, size = '',feature = ''): string {
  return `<section class="browse-row shelf-section" data-row="${row}" data-shelf="${id}" aria-label="${escapeHtml(label)}">${heading(label,section)}${feature||`<div class="shelf-niche"><div class="shelf-track view-${view}">${items.map(item => mediaCard(item,size,overrides[item.id],tabs[`${id}:${item.id}`] ?? -1,`${id}:${item.id}`,undefined,view)).join('')}</div><div class="shelf-surface"></div><div class="shelf-edge"></div></div>`}</section>`;
}
function continueRow(items:Title[], view:View, row:number, tabs:Record<string,number>, overrides:Record<string,Format>, viewAll:boolean,feature=''):string {
  if (!items.length) return '';
  const cards = items.map(item=>mediaCard(item,'',overrides[item.id],tabs[`continue:${item.id}`] ?? -1,`continue:${item.id}`,resumeEntry(item),view)).join('');
  return `<section class="browse-row shelf-section resume-shelf" data-row="${row}" data-shelf="continue" aria-label="Continue Watching">
    ${heading('Continue Watching','continue',viewAll)}
    ${feature||rack(cards,view)}
  </section>`;
}
function destinationCard(library:LibraryDestination,tabs:Record<string,number>):string {
  const key=`libraries:${library.id}`, label=escapeHtml(library.name), artwork=mediaImage(library.artwork);
  const namedArt=demoLibraries.some(entry=>entry.artwork===artwork && entry.name===library.name);
  return `<button class="media-card browse-target library-case" data-library="${escapeHtml(library.id)}" data-focus-key="${escapeHtml(key)}" tabindex="${tabs[key]??-1}" aria-label="Open ${label} library"><span class="case-shell dvd"><span class="library-sleeve library-${library.kind}">${artwork?`<img src="${escapeHtml(artwork)}" alt="" loading="lazy" draggable="false">`:''}${namedArt?'':`<strong>${label}</strong>`}</span></span><span class="card-meta"><strong>${label}</strong></span></button>`;
}
function collectionCard(collection:Collection,tabs:Record<string,number>,view:View='cover'):string {
  const feature=titles.find(item=>item.id===collection.featureId);
  const key=`collections:${collection.id}`;
  const name=escapeHtml(collection.name);
  return `<button class="media-card browse-target category-list-case" data-collection="${escapeHtml(collection.id)}" data-focus-key="${escapeHtml(key)}" tabindex="${tabs[key]??-1}" aria-label="Open ${name} collection"><span class="case-shell dvd"><span class="library-sleeve library-collections" ${feature?`style="${artPosition(feature)}"`:''}>${view==='spine'?'':`<strong>${name}</strong>`}</span><span class="case-spine"><b>${name}</b></span></span><span class="card-meta"><strong>${name}</strong></span></button>`;
}
function channelCard(channel:Channel,tabs:Record<string,number>,view:View='cover'):string {
  const key=`live:${channel.id}`, name=escapeHtml(channel.name);
  return `<button class="media-card browse-target category-list-case channel-case" data-channel="${escapeHtml(channel.id)}" data-focus-key="${escapeHtml(key)}" tabindex="${tabs[key]??-1}" aria-label="${name}. Now: ${escapeHtml(channel.program)}"><span class="case-shell dvd"><span class="library-sleeve library-live">${view==='spine'?'':`<small>${escapeHtml(channel.number)} · LIVE DEMO</small><strong>${name}</strong>`}</span><span class="case-spine"><b>${name}</b></span></span><span class="card-meta"><strong>${name}</strong><span>${escapeHtml(channel.program)}</span></span></button>`;
}
function guideRow(kind:'live'|'collections',label:string,cards:string,row:number):string {
  return `<section class="browse-row shelf-section" data-row="${row}" data-shelf="${kind}" aria-label="${label}">${heading(label,kind)}${rack(cards,'cover')}</section>`;
}
function destinationToolbar(prefs:LibraryPrefs,kind:'collections'|'live',entries:readonly (Collection|Channel)[]):string {
  return `<div class="library-toolbar"><div class="toolbar-actions"><button data-sort-order aria-label="${prefs.descending?'Descending':'Ascending'} sort order">${prefs.descending?'Z to A':'A to Z'}</button>${kind==='live'?'<button data-live-guide>Program guide</button>':''}${viewSwitch(prefs.view)}</div></div>${kind==='live'?`<details class="live-guide"><summary>Live TV guide (demo)</summary><ul>${entries.filter((entry):entry is Channel=>'program' in entry).map(channel=>`<li><strong>${escapeHtml(channel.name)}</strong> · ${escapeHtml(channel.time)} · ${escapeHtml(channel.program)} · ${escapeHtml(channel.next)}</li>`).join('')}</ul></details>`:''}`;
}
function viewSwitch(view:View):string { return `<div class="view-switch" role="group" aria-label="Browsing view">${(['cover','spine','showcase'] as View[]).map(mode=>`<button data-view="${mode}" aria-label="${mode[0].toUpperCase()+mode.slice(1)} view" class="${view===mode?'active':''}" aria-pressed="${view===mode}" title="${mode} view">${mode==='cover'?'▦':mode==='spine'?'▥':'◫'}<span>${mode[0].toUpperCase()+mode.slice(1)}</span></button>`).join('')}</div>`; }
const sortLabels:Record<SortBy,string>={name:'Name',random:'Random',communityRating:'Community rating',criticRating:'Critic rating',dateAdded:'Date added',dateShowAdded:'Date show added',dateEpisodeAdded:'Date episode added',datePlayed:'Date played',parentalRating:'Parental rating',releaseDate:'Release date',runtime:'Runtime'};
const groupLabels:Record<GroupBy,string>={genre:'Genre',decade:'Decade',year:'Year',studio:'Studio',director:'Director',franchise:'Collection',none:'None'};
export type LibraryPanel = 'sort'|'filters'|'view'|'more';

function libraryControls(items:Title[],prefs:LibraryPrefs,context:QueryContext,panel:LibraryPanel|null,library:'movies'|'series') {
  const active=Object.entries(prefs.filters).flatMap(([key,values])=>(values||[]).map(value=>({key:key as FilterKey,value})));
  const count=active.length+Number(Boolean(prefs.genre||prefs.groupValue))+Number(Boolean(prefs.alpha));
  const order=prefs.sortBy==='name'?(prefs.descending?'Z–A':'A–Z'):sortLabels[prefs.sortBy];
  const mode=prefs.view[0].toUpperCase()+prefs.view.slice(1);
  const toolbar=`<div class="library-controls" role="group" aria-label="Library controls">
    <button data-library-panel="sort" aria-haspopup="dialog" aria-label="Sort: ${order}">${order}</button>
    <button data-library-panel="filters" data-filter-toggle aria-haspopup="dialog" class="${count?'active':''}">Filters${count?` <b>${count}</b>`:''}</button>
    <button data-library-panel="view" aria-haspopup="dialog" aria-label="View: ${mode}">${mode}</button>
    <button data-library-panel="more" aria-haspopup="dialog" aria-label="More library actions">⋯</button>
  </div>`;
  const chips=count?`<div class="active-filters">${prefs.genre?`<button data-clear-genre>Genre: ${escapeHtml(prefs.genre)} ×</button>`:''}${prefs.groupValue?`<button data-clear-group>${groupLabels[prefs.groupBy]}: ${escapeHtml(prefs.groupValue)} ×</button>`:''}${prefs.alpha?`<button data-clear-alpha>Letter: ${prefs.alpha} ×</button>`:''}${active.map(({key,value})=>`<button data-remove-filter="${key}" data-filter-value="${escapeHtml(value)}">${filterLabels[key]}: ${escapeHtml(value)} ×</button>`).join('')}<button data-reset-filters>Clear all</button></div>`:'';
  if(!panel)return {toolbar,chips,dialog:''};
  let content='';
  if(panel==='sort'){
    const letters=new Set(items.map(item=>item.name.replace(/^The /i,'').charAt(0).toUpperCase()));
    content=`<label>Sort by <select data-library-sort>${Object.entries(sortLabels).filter(([key])=>library==='series'||!['dateShowAdded','dateEpisodeAdded'].includes(key)).map(([key,label])=>`<option value="${key}" ${prefs.sortBy===key?'selected':''}>${label}</option>`).join('')}</select></label>
      <button data-sort-order ${prefs.sortBy==='random'?'disabled':''} aria-label="${prefs.descending?'Descending':'Ascending'} sort order">${prefs.descending?'Descending':'Ascending'}</button>
      <div class="jump-letters" role="group" aria-label="Jump to letter">${[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(letter=>`<button data-alpha="${letter}" ${letters.has(letter)?'':'disabled'}>${letter}</button>`).join('')}</div>`;
  }else if(panel==='filters'){
    const choices=filterOptions(items,context);
    content=`<div class="filter-grid">${filterKeys.filter(key=>choices[key]?.length||prefs.filters[key]?.length).map(key=>{
      const values=[...new Set([...(choices[key]??[]),...(prefs.filters[key]??[])])];
      return `<fieldset><legend>${filterLabels[key]}</legend>${values.map(value=>`<label><input type="checkbox" data-library-filter="${key}" value="${escapeHtml(value)}" ${(prefs.filters[key]||[]).includes(value)?'checked':''}/> ${escapeHtml(value)}</label>`).join('')}</fieldset>`;
    }).join('')}</div>${count?'<button data-reset-filters>Clear all</button>':''}`;
  }else if(panel==='view'){
    content=`${viewSwitch(prefs.view)}<label>Group <select data-library-group>${Object.entries(groupLabels).map(([key,label])=>`<option value="${key}" ${prefs.groupBy===key?'selected':''}>${label}</option>`).join('')}</select></label><label>Cases per shelf <select data-shelf-capacity>${[0,2,3,4,5,6,7,8].map(n=>`<option value="${n}" ${prefs.casesPerShelf===n?'selected':''}>${n||'Auto'}</option>`).join('')}</select></label>`;
  }else content='<button data-play-all>Play all (demo)</button><button data-shuffle>Shuffle (demo)</button>';
  const label={sort:'Sort',filters:'Filters',view:'View',more:'More library actions'}[panel];
  return {toolbar,chips,dialog:`<dialog class="library-panel" data-current-panel="${panel}" aria-labelledby="library-panel-title"><header><h2 id="library-panel-title">${label}</h2><button data-close-library aria-label="Close ${label}">×</button></header><div class="library-panel-content">${content}</div></dialog>`};
}
function renderWall<T>(items:readonly T[],start:number,limit:number,capacity:number,view:View,renderCard:(item:T)=>string):string {
  const count=Math.min(items.length,limit);
  let rows='';
  for(let index=start;index<count;index+=capacity){
    const chunk=items.slice(index,Math.min(index+capacity,count));
    rows+=`<section class="browse-row wall-shelf shelf-section" data-row="${(index-start)/capacity}" aria-label="Cases ${index+1} to ${index+chunk.length}"><div class="shelf-niche"><div class="wall-track view-${view}" style="--shelf-capacity:${capacity}">${chunk.map(renderCard).join('')}</div><div class="shelf-surface"></div><div class="shelf-edge"></div></div></section>`;
  }
  return rows?`${start>0?'<button class="load-more" data-wall-previous>Show previous cases</button>':''}<div class="collection-wall">${rows}</div>${count<items.length?`<button class="load-more" data-load-more>Show more cases · ${count} of ${items.length}</button>`:''}`:'';
}
export function browseView(options: BrowseOptions): string {
  const {section,query,favorites,watched,overrides,focusedKey,collectionId,homeOrder,panel,wallStart,wallLimit,library,libraries,features}=options;
  const search=query.trim().toLowerCase();
  const matches=(item:Title)=>!search||[item.name,item.genre,item.kicker].some(value=>value.toLowerCase().includes(search));
  const collection=collections.find(item=>item.id===collectionId);
  const home=section==='home'&&!search;
  const isLibrary=Boolean(!search&&(section==='movies'||section==='series'||collection));
  const prefs=options.prefs;
  const context:QueryContext={favorites,watched,artwork:options.artwork,overrides,allGenres:options.allGenres,genreOverrides:options.genreOverrides};
  const permitted=(item:Title)=>canBrowseTitle(item,libraries);
  const source=(collection?collectionTitles(collection):titles).filter(item=>
    (section!=='movies'||item.kind==='movie') && (section!=='series'||item.kind==='series') &&
    (!library?.itemIds || collection || search || library.itemIds.has(item.id)) && permitted(item) && matches(item) &&
    (section!=='favorites'||favorites.has(item.id)));
  const groupedSource=isLibrary&&prefs.groupValue?source.filter(item=>{
    const value=prefs.groupBy==='none'?'All titles':prefs.groupBy==='genre'?genreMembership(item,context):metadata(item,context)[prefs.groupBy];
    return (Array.isArray(value)?value:[value]).includes(prefs.groupValue);
  }):source;
  const letter=(item:Title)=>item.name.replace(/^The /i,'').charAt(0).toUpperCase();
  const alphabetical=isLibrary&&prefs.alpha?groupedSource.filter(item=>letter(item)===prefs.alpha):groupedSource;
  const filtered=isLibrary?filterCatalog(alphabetical,prefs.filters,context,prefs.genre):[];
  const destination=search||collection?undefined:section==='collections'||section==='live'?section:undefined;
  const destinationItems=destination==='collections'?collections.filter(entry=>!library?.itemIds||library.itemIds.has(entry.id)):
    destination==='live'?channels.filter(entry=>!library?.itemIds||library.itemIds.has(entry.id)):[];
  const entries=destinationItems.slice().sort((a,b)=>(prefs.descending?-1:1)*nameOrder.compare(a.name,b.name)||nameOrder.compare(a.id,b.id));
  const wall=Boolean(destination||isLibrary&&(prefs.groupBy==='none'||hasActiveFilters(prefs)));
  const groups=isLibrary&&!wall?groupCatalog(filtered,prefs.groupBy,prefs.sortBy,prefs.descending,context):[];
  const sortedWall=isLibrary&&wall?sortCatalog(filtered,prefs.sortBy,prefs.descending,context):[];
  const groupsPerPage=8;
  const lastPage=Math.max(0,Math.ceil(groups.length/groupsPerPage)-1);
  const groupPage=Math.min(options.groupPage,lastPage);
  const shownGroups=groups.slice(groupPage*groupsPerPage,(groupPage+1)*groupsPerPage);
  const resumeItems=section==='continue'||home&&homeOrder.includes('continue')?source.filter(item=>resumeEntry(item)).slice(0,60):[];
  const collectionLibrary=libraries.find(entry=>entry.kind==='collections');
  const liveLibrary=libraries.find(entry=>entry.kind==='live');
  const movies=home||!isLibrary&&!destination?source.filter(item=>item.kind==='movie'):[];
  const series=home||!isLibrary&&!destination?source.filter(item=>item.kind==='series'):[];
  const recent=(items:Title[],added:boolean)=>(added?sortCatalog(items,'dateAdded',true,context):newReleases(items)).slice(0,24);
  const movieRelease=home&&homeOrder.includes('movies')?recent(movies,false):[];
  const seriesRelease=home&&homeOrder.includes('series')?recent(series,false):[];
  const addedMovies=home&&homeOrder.includes('added-movies')?recent(movies,true):[];
  const addedSeries=home&&homeOrder.includes('added-series')?recent(series,true):[];
  const favoriteItems=home&&homeOrder.includes('favorites')?source.filter(item=>favorites.has(item.id)).slice(0,24):[];
  const homeCollections=collectionLibrary?collections.filter(entry=>!collectionLibrary.itemIds||collectionLibrary.itemIds.has(entry.id)):[];
  const homeChannels=liveLibrary?channels.filter(entry=>!liveLibrary.itemIds||liveLibrary.itemIds.has(entry.id)):[];
  const keys:string[]=[];
  const add=(key:string,items:readonly {id:string}[])=>{for(const item of items)keys.push(`${key}:${item.id}`);};
  if(destination)add(destination,entries.slice(wallStart,wallLimit));
  else if(wall)add('wall',sortedWall.slice(wallStart,wallLimit));
  else if(isLibrary)for(const group of shownGroups)add(`${section}:${group.key}`,group.items.slice(0,40));
  else if(home){
    const keyItems={libraries,continue:resumeItems,movies:movieRelease,series:seriesRelease,live:homeChannels,collections:homeCollections,
      'added-movies':addedMovies,'added-series':addedSeries,favorites:favoriteItems};
    for(const key of homeOrder)add(key,keyItems[key]);
  }else if(section==='continue')add('continue',resumeItems);
  else {add('movies',movies.slice(0,60));add('series',series.slice(0,60));}
  const tabs=rovingTabIndices(keys,focusedKey);
  const title=search?'Search results':collection?.name||(section==='series'&&library?.id==='series'?'TV Shows':library?.name)||
    ({home:'Your Collection',movies:'Movies',series:'TV Shows',collections:'Collections',live:'Live TV',favorites:'Favorites',continue:'Continue Watching'} as Record<BrowseSection,string>)[section];
  let rows='';
  if(destination&&prefs.view==='showcase'&&entries.length&&features){
    const id=destination;
    const feature=features.build(id,{length:entries.length,key:index=>`${id}:${entries[index]!.id}`,
      title:index=>entries[index]!.name,facts:index=>{const item=entries[index]!;return ['program' in item?item.program:`${item.itemIds.length} titles`];},
      card:(index,active)=>{const item=entries[index]!,tab={[`${id}:${item.id}`]:active?0:-1};return 'program' in item?channelCard(item,tab):collectionCard(item,tab);}
    },focusedKey);
    rows=`<section class="browse-row shelf-section feature-row" data-row="0" aria-label="${escapeHtml(title)}">${feature}</section>`;
  }else if(destination){
    rows=renderWall<Collection|Channel>(entries,wallStart,wallLimit,options.capacity,prefs.view,entry=>'program' in entry
      ? channelCard(entry,tabs,prefs.view) : collectionCard(entry,tabs,prefs.view));
  }else if(wall&&prefs.view==='showcase'&&sortedWall.length&&features){
    rows=`<section class="browse-row shelf-section feature-row" data-row="0" aria-label="${escapeHtml(title)}">${featureRow(features,'wall',sortedWall,overrides,focusedKey)}</section>`;
  }else if(wall){
    rows=renderWall(sortedWall,wallStart,wallLimit,options.capacity,prefs.view,item=>mediaCard(item,'',overrides[item.id],tabs[`wall:${item.id}`]??-1,`wall:${item.id}`,undefined,prefs.view));
  }else if(isLibrary){
    rows=shownGroups.map((group,row)=>`<section class="browse-row shelf-section" data-row="${row}" data-shelf="${escapeHtml(group.key)}" aria-label="${escapeHtml(group.key)}">${shelfHeader(group.key,`<button class="view-all" data-group-value="${escapeHtml(group.key)}" aria-label="View all ${escapeHtml(group.key)} cases">View all</button>`)}${(prefs.view==='showcase'?featureRow(features,`${section}:${group.key}`,group.items,overrides,focusedKey):'')||rack(group.items.slice(0,40).map(item=>{const key=`${section}:${group.key}:${item.id}`;return mediaCard(item,section==='series'?'box-set-card':'',overrides[item.id],tabs[key]??-1,key,undefined,prefs.view);}).join(''),prefs.view)}</section>`).join('');
  }else if(home){
    rows=homeOrder.map((key,row)=>{
      if(key==='libraries')return libraries.length?`<section class="browse-row shelf-section library-destinations" data-row="${row}" data-shelf="libraries" aria-label="Your Collection">${shelfHeader('Your Collection',viewSwitch(options.view),1)}${rack(libraries.map(item=>destinationCard(item,tabs)).join(''),'cover')}</section>`:'';
      if(key==='continue')return continueRow(resumeItems,options.view,row,tabs,overrides,true,options.view==='showcase'?featureRow(features,'continue',resumeItems,overrides,focusedKey,true):'');
      if(key==='collections')return homeCollections.length?guideRow('collections','Collections',homeCollections.map(item=>collectionCard(item,tabs)).join(''),row):'';
      if(key==='live')return homeChannels.length?guideRow('live','Live',homeChannels.map(item=>channelCard(item,tabs)).join(''),row):'';
      const items={movies:movieRelease,series:seriesRelease,'added-movies':addedMovies,'added-series':addedSeries,favorites:favoriteItems}[key];
      const target=key==='added-movies'?'movies':key==='added-series'?'series':key;
      return items.length?physicalRow(key,homeSectionLabels[key],target,items,options.view,row,tabs,overrides,'',options.view==='showcase'?featureRow(features,key,items,overrides,focusedKey):''):'';
    }).join('');
  }else if(section==='continue')rows=continueRow(resumeItems,options.view,0,tabs,overrides,false,options.view==='showcase'?featureRow(features,'continue',resumeItems,overrides,focusedKey,true):'');
  else{
    if(movies.length)rows+=physicalRow('movies','Movies','movies',movies.slice(0,60),options.view,0,tabs,overrides,'',options.view==='showcase'?featureRow(features,'movies',movies,overrides,focusedKey):'');
    if(series.length)rows+=physicalRow('series','TV Shows','series',series.slice(0,60),options.view,1,tabs,overrides,'box-set-card',options.view==='showcase'?featureRow(features,'series',series,overrides,focusedKey):'');
  }
  const count=destination?entries.length:isLibrary?filtered.length:source.length;
  const libraryUi=isLibrary?libraryControls(source,prefs,context,panel,section==='series'?'series':'movies'):null;
  const controls=isLibrary||destination||!home
    ?`<div class="collection-head"><div><h1>${escapeHtml(title)} <span class="count">${count} ${count===1?'title':'titles'}</span></h1></div>${libraryUi?.toolbar??(!destination?viewSwitch(options.view):'')}</div>`:'';
  return `<main id="main" class="home immersive-home ${wall&&prefs.view!=='showcase'?'wall-mode':''}"><div class="room-cap" aria-hidden="true"></div><div class="room-wall">${controls}${libraryUi?.chips??(destination?destinationToolbar(prefs,destination,entries):'')}${groupPage>0?'<button class="load-more" data-group-page="0">First genres</button>':''}${rows||'<div class="empty-state"><h2>No media found</h2><p>Try another view or filter.</p></div>'}${groupPage<lastPage?`<button class="load-more" data-group-page="${groupPage+1}">More genres</button>`:''}</div><div class="room-floor" aria-hidden="true"></div>${libraryUi?.dialog??''}</main>`;
}
