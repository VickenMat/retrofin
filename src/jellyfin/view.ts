import {escapeHtml as e} from '../components/html.ts';
import {destinationCard, rack, renderWall, type LibraryPanel} from '../components/browse.ts';
import {categoryCase,mediaCard,ratingMark,type RatingMark} from '../components/render.ts';
import {shelfHeader} from '../components/shelfHeader.ts';
import type {FeatureShelf} from '../components/featureShelf.ts';
import {homeSectionLabels,type HomeSection,type LibraryDestination} from '../data/home.ts';
import type {View} from '../data/media.ts';
import type {Facets} from './client.ts';
import type {CatalogCard,CatalogHome,CatalogPage,CatalogSession} from './types.ts';

export interface CatalogControls {sort:string;direction:string;group:string;primary:string;genreId:string;year:string;rating:string;tag:string;audio:string;subtitle:string;state:string;community:string;critic:string;resolution:string;}
export const defaultControls=():CatalogControls=>({sort:'name',direction:'asc',group:'',primary:'',genreId:'',year:'',rating:'',tag:'',audio:'',subtitle:'',state:'',community:'',critic:'',resolution:''});
export function connectionView(session:CatalogSession|null,expired:boolean,serverAddress=''):string {
  if(session)return `<section class="settings-card catalog-connection"><h3>Jellyfin connection</h3>
    <p>Connected as <strong>${e(session.account)}</strong> · Jellyfin ${e(session.version)} · read-only browsing</p>
    <p class="cover-connection-status">Cover Engine · ${session.coverArtwork?'delegated bridge configured':session.coverArtworkState==='server-mismatch'?'Jellyfin server does not match':'delegated bridge is not configured'}</p><button data-catalog-disconnect>Sign out and open demo</button></section>`;
  return `<section class="settings-card catalog-connection"><h3>Jellyfin connection</h3>
    <p>${expired?'Your session expired. Sign in again with the dedicated viewer.':'Connect a dedicated non-administrator account for read-only browsing.'}</p>
    <form data-catalog-connect method="post" action="/catalog-api/connect" autocomplete="off">
      <label>Jellyfin server address<input type="url" data-catalog-url value="${e(serverAddress)}" required spellcheck="false"></label>
      <label>Username<input data-catalog-username autocomplete="off" maxlength="200"></label>
      <label>Password<input type="password" data-catalog-password autocomplete="off" maxlength="500"></label>
      <div class="catalog-actions"><button type="button" data-catalog-probe>Test connection</button><button type="submit">Connect</button>${expired?'<button type="button" data-catalog-disconnect>Open demo</button>':''}</div>
      <p role="status" data-catalog-status></p>
    </form></section>`;
}
export function catalogCard(item:CatalogCard,row:string,view:View,tabIndex:number,rating?:RatingMark):string{
  const key=row+':'+item.id;
  if(item.media){
    const resume=item.resume&&row==='continue'?{
      progress:item.resume.progress,episode:item.resume.episodeId?item.resume.title:undefined,remaining:item.remaining?.replace(/ left$/,''),
      request:{itemId:item.id,episodeId:item.resume.episodeId,title:item.resume.title,positionMs:item.resume.positionMs}
    }:undefined;
    const card=mediaCard(item.media,'',undefined,tabIndex,key,resume,view,rating);
    return resume?card.replace('data-resume=',`data-native-item="${e(item.resume?.episodeId??item.id)}" data-resume=`):card;
  }
  const kind=item.kind==='channel'?'channel':'collection';
  return categoryCase({id:item.id,key,title:item.title,action:kind==='channel'?'data-native-item':'data-catalog-collection',
    kind,view,tabIndex,art:item.poster,logo:item.logo,program:item.summary,number:item.channelNumber,progress:item.progress});
}
function feature(items:CatalogCard[],id:string,focus:string|null,features:FeatureShelf,rating?:RatingMark){
  return features.build(id,{length:items.length,key:index=>id+':'+items[index]!.id,title:index=>items[index]!.title,
    facts:index=>{const item=items[index]!;return [String(item.media?.year||''),item.media?.runtime??'',item.media?.genre??'',item.remaining??''];},
    card:(index,active)=>catalogCard(items[index]!,id,'showcase',active?0:-1,rating)},focus);
}
export function catalogRack(items:CatalogCard[],id:string,view:View,focus:string|null,features:FeatureShelf,rating?:RatingMark):string{
  return view==='showcase'?feature(items,id,focus,features,rating):rack(items.map((item,index)=>catalogCard(item,id,view,(focus?focus===id+':'+item.id:index===0)?0:-1,rating)).join(''),view);
}
const frame=(html:string,wall=false)=>`<main id="main" class="home immersive-home ${wall?'wall-mode':''}"><div class="room-cap" aria-hidden="true"></div><div class="room-wall">${html}</div><div class="room-floor" aria-hidden="true"></div></main>`;
export function catalogHome(session:CatalogSession,data:CatalogHome|undefined,order:HomeSection[],view:View,focus:string|null,features:FeatureShelf,useCustomArtwork=false):string{
  const map:Partial<Record<HomeSection,CatalogCard[]>>={continue:data?.resume,movies:data?.movies,series:data?.series,
    'added-movies':data?.addedMovies,'added-series':data?.addedSeries,live:data?.live,staff:data?.staff,directors:data?.directors,decades:data?.decades,franchises:data?.franchises,favorites:data?.favorites};
  const rows=order.map((id,index)=>{
    if(id==='libraries')return `<section data-row="${index}" class="browse-row shelf-section library-destinations" data-shelf="libraries">${shelfHeader('Your Collection','',1)}
      ${rack(session.libraries.map((library,i)=>destinationCard(library,{['libraries:'+library.id]:focus===('libraries:'+library.id)||!focus&&i===0?0:-1},useCustomArtwork)).join(''),'cover')}</section>`;
    const items=map[id];
    if(!items?.length)return '';
    if(id==='directors'||id==='decades'){
      const groups=new Map<string,CatalogCard[]>();
      for(const item of items){
        if(!item.shelfLabel)continue;
        const shelf=groups.get(item.shelfLabel)??[];
        if(shelf.length<12)shelf.push(item);
        groups.set(item.shelfLabel,shelf);
      }
      return [...groups].slice(0,id==='directors'?5:18).map(([label,shelf],part)=>{
        const key=id+'-'+part;
        return `<section data-row="${index}" data-shelf="${key}" class="browse-row shelf-section">${shelfHeader(homeSectionLabels[id]+' · '+label)}
          ${catalogRack(shelf,key,view,focus,features)}</section>`;
      }).join('');
    }
    const curated=['staff','franchises'].includes(id);
    const action=curated?'':id==='favorites'?'<button data-section="favorites">View all</button>':id==='live'?`<button data-section="live">View all</button>`:
      `<button data-catalog-home="${e(id)}">View all</button>`;
    return `<section data-row="${index}" data-shelf="${e(id)}" class="browse-row shelf-section ${id==='continue'?'resume-shelf':''}">${shelfHeader(homeSectionLabels[id],action)}
      ${catalogRack(items,id,view,focus,features)}</section>`;
  }).join('');
  return frame(rows+(data?'':'<p role="status" class="catalog-notice">Loading Jellyfin catalog…</p>')).replace('<main ','<main data-catalog-home ');
}
function options(label:string,name:keyof CatalogControls,value:string,items:readonly [string,string][]){
  return `<label>${e(label)} <select data-catalog-control="${name}">${items.map(([id,label])=>`<option value="${e(id)}" ${value===id?'selected':''}>${e(label)}</option>`).join('')}</select></label>`;
}
import {navigationMetrics} from '../navigation/navigationMetrics.ts';

const byName=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'}).compare;
type GenreBlock={id:string;label:string;items:CatalogCard[];genre?:string;total?:number};
const blockCache=new WeakMap<readonly CatalogCard[],Map<string,GenreBlock[]>>();
export function catalogGroupBlocks(items:readonly CatalogCard[],view:View,controls:CatalogControls,index?:CatalogPage['index'],rowSize=12,overview?:CatalogPage['genres'],maxRows=5){
  const genre=controls.group==='genre';
  if(!genre&&(!index||view==='showcase'))return [];
  const cache=blockCache.get(items)??new Map<string,GenreBlock[]>();
  blockCache.set(items,cache);
  const keyForLayout=[view,controls.sort,controls.direction,controls.group,index?.continued,rowSize,Boolean(index),Boolean(overview),maxRows].join(':');
  const previous=cache.get(keyForLayout);
  if(previous)return previous;
  const start=performance.now();
  const groups=new Map<string,{label:string;items:CatalogCard[]}>();
  for(const item of items){
    const label=genre?(item.media?.genres?.find(genre=>genre.trim())?.trim()||item.media?.genre.trim()||'Uncategorized'):'';
    const key=label.toLocaleLowerCase();
    if(!groups.has(key))groups.set(key,{label,items:[]});
    groups.get(key)!.items.push(item);
  }
  const size=index&&view!=='showcase'?rowSize:view==='cover'?12:24;
  const entries=[...groups.entries()];
  if(!index)entries.sort(([,a],[,b])=>byName(a.label,b.label));
  const totals=new Map(overview?.map(genre=>[genre.id,genre.total]));
  const blocks=entries.flatMap(([key,group])=>{
    if(!index&&controls.sort==='name')group.items.sort((a,b)=>byName(a.title,b.title)||byName(a.id,b.id));
    const label=index?.continued?.toLocaleLowerCase()===key?group.label+' · continued':group.label;
    const rowCount=Math.ceil(group.items.length/size);
    return Array.from({length:overview?Math.min(rowCount,maxRows):rowCount},(_,part)=>({
      id:(genre?'genre:'+key:'catalog-wall')+':'+part,label:part===0?label:'',items:group.items.slice(part*size,(part+1)*size),
      genre:part===0&&genre?key:undefined,total:totals.get(key)
    }));
  });
  cache.set(keyForLayout,blocks);
  navigationMetrics.duration('grouping',performance.now()-start);
  return blocks;
}
function pagination(page:CatalogPage|undefined,size:number,position:'top'|'bottom'):string{
  const total=page?.total??0;
  const start=page?.index?.start??0;
  const count=Math.max(1,Math.ceil(total/size)), current=1+Math.floor(start/size);
  const complete=page?.index?.complete===true;
  const pages=count<=9?Array.from({length:count},(_,i)=>i+1):
    [...new Set([1,...Array.from({length:5},(_,i)=>current+i-2).filter(n=>n>=1&&n<=count),count])];
  const go=(label:string,target:number,extra='',disabled=false)=>`<button data-catalog-page="${(target-1)*size}" ${extra} ${disabled?'disabled':''}>${label}</button>`;
  const range=complete?(total?`${(start+1).toLocaleString()}–${(start+(page?.genres?Math.min(size,total):page?.items.length??0)).toLocaleString()} of ${total.toLocaleString()}`:'0 titles'):
    total?`Indexing ${total.toLocaleString()} titles…`:'Preparing library…';
  return `<nav class="catalog-pagination" aria-label="${position==='top'?'Library pages':'Library pages at end'}" data-pagination="${position}">
    <span>${page?.genres?'<small class="catalog-page-context">All library pages</small> ':''}<span class="catalog-range" role="status">${range}</span></span>
    <div class="catalog-page-buttons">${go('Previous',Math.max(1,current-1),'data-page-step="previous"',!complete||current===1)}
    ${pages.map((number,i)=>(i&&number!==pages[i-1]!+1?'<span aria-hidden="true">…</span>':'')+
      go(String(number),number,`aria-label="Page ${number}" ${number===current?'aria-current="page"':''}`,!complete)).join('')}
    ${go('Next',Math.min(count,current+1),'data-page-step="next"',!complete||current===count)}</div>
    ${position==='top'?`<label>Titles per page <select data-catalog-page-size aria-label="Titles per page">${[100,200,500].map(n=>
      `<option value="${n}" ${size===n?'selected':''}>${n}</option>`).join('')}</select></label>`:''}
    ${position==='top'&&count>9?`<label>Go to page <input type="number" min="1" max="${count}" value="${current}" data-index-jump aria-label="Go to page"></label>`:''}
  </nav>`;
}
export function catalogLibrary(args:{name:string; library?:LibraryDestination; page?:CatalogPage; facets?:Facets; controls:CatalogControls; view:View; focus:string|null;
    features:FeatureShelf; capacity:number; capacityLimit:number; start:number; pending:boolean; panel:LibraryPanel|null; rail:string;search?:boolean;draft?:CatalogControls;pageSize?:number;rowFit?:number;error?:string;maxGenreRows?:number}):string{
  const {name,library,page,facets,controls,view,focus,features,capacity,capacityLimit,start,pending,panel,rail,search}=args;
  const draft=args.draft??controls;
  const isLive=library?.kind==='live';
  const rowKey=rail==='continue'?'continue':'catalog-wall';
  const sorts: [string,string][]=[['name','Name'],['added','Date added'],['premiere','Release date'],['rating','Community rating'],['critic','Critic rating'],['played','Date played'],['runtime','Runtime'],['parental','Parental rating']];
  if(library?.kind==='series'||library?.mixed)sorts.push(['episodeAdded','Date episode added']);
  const filter=(name:keyof CatalogControls,label:string,values:(string|number)[]=[]) =>
    values.length?options(label,name,draft[name],[['','Any'],...values.map(value=>[String(value),String(value)] as [string,string])]):'';
  const applied=Object.entries(controls).filter(([key,value])=>value&&key!=='group'&&key!=='primary'&&!(key==='sort'&&value==='name')&&!(key==='direction'&&value==='asc'));
  const labels:Partial<Record<keyof CatalogControls,string>>={year:'Year',rating:'Parental rating',tag:'Tag',audio:'Audio',subtitle:'Subtitles',state:'Status',community:'Community rating ≥',critic:'Critic rating ≥',resolution:'Resolution ≥',sort:'Order',direction:'Direction',genreId:'Genre'};
  const statuses: [string,string][]=[['','Any'],['watched','Watched'],['unwatched','Unwatched'],['favorite','Favorites'],['resume','In progress']];
  const appliedValue=(key:string,value:string)=>key==='genreId'?facets?.genres?.find(genre=>genre.id===value)?.name??'Selected':
    key==='sort'?sorts.find(([id])=>id===value)?.[1]??value:key==='state'?statuses.find(([id])=>id===value)?.[1]??value:key==='direction'?'Descending':value;
  const filtersMarkup=panel==='filters'&&!isLive?`<div class="catalog-filter-options">
    ${options('Order','sort',draft.sort,sorts)}
    ${options('Direction','direction',draft.direction,[['asc','Ascending'],['desc','Descending']])}
    ${options('Status','state',draft.state,statuses)}
    ${options('Genre','genreId',draft.genreId,[['','Any'],...(facets?.genres??[]).map(genre=>[genre.id,genre.name] as [string,string])])}
    ${filter('year','Release year',facets?.years)}${filter('community','Minimum community rating',[5,6,7,8,9])}
    ${filter('critic','Minimum critic rating',[40,50,60,70,80,90])}
    ${library?.kind==='movies'&&!library.mixed?filter('resolution','Minimum resolution (lines)',[720,1080,2160]):''}
    ${filter('rating','Parental rating',facets?.ratings)}${filter('tag','Tags',facets?.tags)}
    ${filter('audio','Audio language',facets?.audio)}${filter('subtitle','Subtitle language',facets?.subtitle)}
    </div><div class="filter-actions"><button data-reset-filter-draft>Reset</button><button data-cancel-filters>Cancel</button><button data-apply-filters>Apply filters</button></div>`:'';
  const indexed=args.pageSize!==undefined;
  const rowSize=args.rowFit??(view==='cover'?12:24);
  const maxGenreRows=args.maxGenreRows??5;
  const blocks=catalogGroupBlocks(page?.items??[],view,controls,page?.index,rowSize,page?.genres,maxGenreRows);
  const grouped=blocks.length>0;
  const error=args.error;
  const awaiting=!page&&!error;
  const populated=Boolean(page?.items.length);
  const state=error?'error':awaiting?'loading':populated?'ready':pending?'loading':'empty';
  const rating=ratingMark(controls.sort);
  const markRow='data-catalog-alphabetical';
  const content=grouped?blocks.map(({id,label,items,genre,total},index)=>`<section class="browse-row shelf-section catalog-genre-slot" ${genre?`data-genre-anchor="${e(genre)}"`:''} data-row="${index}" data-catalog-row="${e(id)}" ${controls.group==='genre'?`data-catalog-genre="${e(id)}"`:markRow}>
    ${label?shelfHeader(total===undefined?label:label+' · '+total.toLocaleString(),genre&&total&&total>rowSize*maxGenreRows?`<button class="view-all" data-primary-genre="${e(genre)}" data-genre-label="${e(label)}">View all ${total.toLocaleString()}</button>`:''):''}<div data-genre-items class="catalog-genre-placeholder">${index<2||focus?.startsWith(id+':')?catalogRack(items,id,view,focus,features,rating):''}</div></section>`).join(''):
    page?.items.length?(view==='showcase'?feature(page.items,rowKey,focus,features,rating):
      renderWall(page.items,0,page.items.length,capacity,view,item=>catalogCard(item,rowKey,view,focus===(rowKey+':'+item.id)||!focus&&item===page.items[0]?0:-1,rating))):'';
  const sortMenu=panel==='sort'?`${options('Sort','sort',controls.sort,sorts)}
    <button data-catalog-order aria-label="${controls.direction==='asc'?'Ascending':'Descending'} order">${controls.direction==='asc'?'Ascending':'Descending'}</button>`:'';
  const groupMenu=panel==='more'?`${library&&['movies','series'].includes(library.kind)?'<button data-edit-category>Edit category</button>':''}
    <label>Cases per shelf <select data-shelf-capacity>${[0,2,3,4,5,6,7,8].map(value=>`<option value="${value}" ${value===capacityLimit?'selected':''}>${value||'Auto'}</option>`).join('')}</select></label>`:'';
  const panelBody=sortMenu||filtersMarkup||groupMenu;
  const panelTitle=panel==='sort'?'Sort':panel==='filters'?'Filters':'Library options';
  const dialog=panelBody?`<dialog class="library-panel catalog-library-panel" aria-labelledby="library-panel-title"><header><h2 id="library-panel-title">${panelTitle}</h2><button data-close-library aria-label="Close ${panelTitle}">×</button></header><div class="library-panel-content">${panelBody}</div></dialog>`:'';
  return frame(`<div class="collection-head ${search?'catalog-search-results':''}"><h1 tabindex="-1">${e(name)}${page?` <span class="count">${page.total.toLocaleString()} ${page.total===1?"title":"titles"}</span>`:""}</h1>
    ${!isLive?`<div class="library-controls" role="group" aria-label="Library controls">${indexed?`<div class="catalog-order" role="group" aria-label="Library organization">
      <button data-catalog-organization="genre" aria-pressed="${controls.group==='genre'}">Genre</button>
      <button data-catalog-organization="az" data-toggle-az aria-pressed="${controls.group!=='genre'}" aria-label="Alphabetical A-Z">A-Z</button></div>`:
      `<button data-toggle-az aria-pressed="${controls.group!=='genre'}" aria-label="Alphabetical A-Z">A-Z</button>`}
      ${controls.primary||indexed&&controls.group==='genre'&&page?.index?.complete&&!page.genres?'<button data-genre-overview>Back to genres</button>':''}
      ${page?.genres?.length?`<label class="genre-jump"><span class="sr-only">Jump to genre</span><select data-genre-jump><option value="">Jump to genre</option>${page.genres.map(genre=>`<option value="${e(genre.id)}">${e(genre.label)} (${genre.total})</option>`).join('')}</select></label>`:''}
      <button data-library-panel="filters" aria-haspopup="dialog">Filters${applied.length?' <b>'+applied.length+'</b>':''}</button>
      <button data-library-panel="more" aria-haspopup="dialog" aria-label="More library actions">⋯</button></div>`:''}</div>
    ${applied.length?`<p class="filter-summary">${applied.map(([key,value])=>e((labels[key as keyof CatalogControls]??key)+' '+appliedValue(key,value))).join(' · ')}</p>`:''}${dialog}
    ${isLive&&page?.items.length?'<details class="live-guide" data-connected-guide><summary>Program guide</summary>'+
      '<label>Channel <select data-guide-channel>'+page.items.map(item=>'<option value="'+e(item.id)+'">'+
      (item.channelNumber?e(item.channelNumber)+' · ':'')+e(item.title)+'</option>').join('')+
      '</select></label><button data-catalog-guide>Show schedule</button><div aria-live="polite" data-guide-schedule></div></details>':''}
    ${error?`<div class="catalog-notice" role="alert">${e(error)} <button data-catalog-retry>Retry</button></div>`:''}
    ${indexed?page&&!error?pagination(page,args.pageSize!,'top'):'':start?'<div data-catalog-sentinel data-page-edge="previous" aria-hidden="true"></div>':''}
    ${content||(!error?`<p class="catalog-notice" role="status">${state==='loading'?'Loading Jellyfin catalog…':'No accessible titles found.'}</p>`:'')}
    ${indexed?content&&!error?pagination(page,args.pageSize!,'bottom'):'':page&&page.next!==null?'<div data-catalog-sentinel data-page-edge="next" aria-hidden="true"></div>':''}` ,!grouped&&view!=='showcase')
    .replace('<main ',`<main data-library-state="${state}" ${indexed?`data-theta-library="${controls.group==='genre'?'genre':'az'}" data-genre-max="${maxGenreRows}" data-row-size="${rowSize}" data-row-view="${view}" `:''}`);
}
