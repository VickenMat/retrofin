import {escapeHtml as e} from '../components/html.ts';
import {destinationCard, rack, renderWall, type LibraryPanel} from '../components/browse.ts';
import {categoryCase,mediaCard,ratingMark,type RatingMark} from '../components/render.ts';
import {shelfHeader} from '../components/shelfHeader.ts';
import type {FeatureShelf} from '../components/featureShelf.ts';
import {homeSectionLabels,type HomeSection,type LibraryDestination} from '../data/home.ts';
import type {View} from '../data/media.ts';
import type {Facets} from './client.ts';
import type {CatalogCard,CatalogHome,CatalogPage,CatalogSession} from './types.ts';

export interface CatalogControls {sort:string;direction:string;group:string;genreId:string;year:string;rating:string;tag:string;audio:string;subtitle:string;state:string;}
export const defaultControls=():CatalogControls=>({sort:'name',direction:'asc',group:'',genreId:'',year:'',rating:'',tag:'',audio:'',subtitle:'',state:''});
export function connectionView(session:CatalogSession|null,expired:boolean):string {
  if(session)return `<section class="settings-card catalog-connection"><h3>Jellyfin connection</h3>
    <p>Connected as <strong>${e(session.account)}</strong> · Jellyfin ${e(session.version)} · read-only browsing</p>
    <p class="cover-connection-status">Cover Engine · ${session.coverArtwork?'delegated bridge configured':session.coverArtworkState==='server-mismatch'?'Jellyfin server does not match':'delegated bridge is not configured'}</p><button data-catalog-disconnect>Sign out and open demo</button></section>`;
  return `<section class="settings-card catalog-connection"><h3>Jellyfin connection</h3>
    <p>${expired?'Your session expired. Sign in again with the dedicated viewer.':'Connect a dedicated non-administrator account for read-only browsing.'}</p>
    <form data-catalog-connect method="post" action="/catalog-api/connect" autocomplete="off">
      <label>Jellyfin server address<input type="url" data-catalog-url required spellcheck="false"></label>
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
    'added-movies':data?.addedMovies,'added-series':data?.addedSeries,live:data?.live};
  const rows=order.map((id,index)=>{
    if(id==='libraries')return `<section data-row="${index}" class="browse-row shelf-section library-destinations" data-shelf="libraries">${shelfHeader('Your Collection','',1)}
      ${rack(session.libraries.map((library,i)=>destinationCard(library,{['libraries:'+library.id]:focus===('libraries:'+library.id)||!focus&&i===0?0:-1},useCustomArtwork)).join(''),'cover')}</section>`;
    const items=map[id];
    if(!items?.length)return '';
    const kind=id==='movies'||id==='added-movies'?'movies':id==='series'||id==='added-series'?'series':id==='live'?'live':'continue';
    const action=id==='live'?`<button data-section="live">View all</button>`:
      `<button data-catalog-home="${e(id)}">View all</button>`;
    return `<section data-row="${index}" data-shelf="${e(id)}" class="browse-row shelf-section ${id==='continue'?'resume-shelf':''}">${shelfHeader(homeSectionLabels[id],action)}
      ${catalogRack(items,id,view,focus,features)}</section>`;
  }).join('');
  return frame(rows+(data?'':'<p role="status" class="catalog-notice">Loading Jellyfin catalog…</p>'));
}
function options(label:string,name:keyof CatalogControls,value:string,items:readonly [string,string][]){
  return `<label>${e(label)} <select data-catalog-control="${name}">${items.map(([id,label])=>`<option value="${e(id)}" ${value===id?'selected':''}>${e(label)}</option>`).join('')}</select></label>`;
}
export function catalogLibrary(args:{name:string; library?:LibraryDestination; page?:CatalogPage; facets?:Facets; controls:CatalogControls; view:View; focus:string|null;
    features:FeatureShelf; capacity:number; capacityLimit:number; start:number; pending:boolean; panel:LibraryPanel|null; rail:string;search?:boolean}):string{
  const {name,library,page,facets,controls,view,focus,features,capacity,capacityLimit,start,pending,panel,rail,search}=args;
  const isLive=library?.kind==='live';
  const rowKey=rail==='continue'?'continue':'catalog-wall';
  const sorts: [string,string][]=[['name','Name'],['added','Date added'],['premiere','Release date'],['rating','Community rating'],['critic','Critic rating'],['played','Date played'],['runtime','Runtime'],['parental','Parental rating']];
  if(library?.kind==='series'||library?.mixed)sorts.push(['episodeAdded','Date episode added']);
  const filter=(name:keyof CatalogControls,label:string,values:(string|number)[]=[])=>
    values.length?options(label,name,controls[name],[['','All'],...values.map(value=>[String(value),String(value)] as [string,string])]):'';
  const filtersMarkup=panel==='filters'&&!isLive?`<div class="catalog-filter-options">
    ${options('Status','state',controls.state,[['','All'],['watched','Watched'],['unwatched','Unwatched'],['favorite','Favorites'],['resume','In progress']])}
    ${options('Genre','genreId',controls.genreId,[['','All'],...(facets?.genres??[]).map(genre=>[genre.id,genre.name] as [string,string])])}
    ${filter('year','Year',facets?.years)}${filter('rating','Parental rating',facets?.ratings)}${filter('tag','Tags',facets?.tags)}
    ${filter('audio','Audio language',facets?.audio)}${filter('subtitle','Subtitle language',facets?.subtitle)}</div>`:'';
  const grouped=!search&&controls.group==='genre'&&!controls.genreId&&!controls.state&&!controls.year&&!controls.rating&&!controls.tag&&!controls.audio&&!controls.subtitle&&facets?.genres?.length;
  const rating=ratingMark(controls.sort);
  const content=grouped?facets!.genres!.map((genre,index)=>`<section class="browse-row shelf-section catalog-genre-slot" data-row="${index}" data-catalog-genre="${e(genre.id)}">
    ${shelfHeader(genre.name,`<button data-catalog-genre-view="${e(genre.id)}">View all</button>`)}<div data-genre-items class="catalog-genre-placeholder"></div></section>`).join(''):
    page?.items.length?(view==='showcase'?feature(page.items,rowKey,focus,features,rating):
      renderWall(page.items,0,page.items.length,capacity,view,item=>catalogCard(item,rowKey,view,focus===(rowKey+':'+item.id)||!focus&&item===page.items[0]?0:-1,rating))):'';
  const order=sorts.find(([key])=>key===controls.sort)?.[1]??'Name';
  const sortMenu=panel==='sort'?`${options('Sort','sort',controls.sort,sorts)}
    <button data-catalog-order aria-label="${controls.direction==='asc'?'Ascending':'Descending'} order">${controls.direction==='asc'?'Ascending':'Descending'}</button>`:'';
  const groupMenu=panel==='more'?`${!rail&&!search?options('Shelves','group',controls.group,[['','All titles'],['genre','Genres']]):''}
    <label>Cases per shelf <select data-shelf-capacity>${[0,2,3,4,5,6,7,8].map(value=>`<option value="${value}" ${value===capacityLimit?'selected':''}>${value||'Auto'}</option>`).join('')}</select></label>`:'';
  const panelBody=sortMenu||filtersMarkup||groupMenu;
  const panelTitle=panel==='sort'?'Sort':panel==='filters'?'Filters':'Library options';
  const dialog=panelBody?`<dialog class="library-panel catalog-library-panel" aria-labelledby="library-panel-title"><header><h2 id="library-panel-title">${panelTitle}</h2><button data-close-library aria-label="Close ${panelTitle}">×</button></header><div class="library-panel-content">${panelBody}</div></dialog>`:'';
  return frame(`<div class="collection-head ${search?'catalog-search-results':''}"><h1 tabindex="-1">${e(name)}${page?` <span class="count">${page.total.toLocaleString()} ${page.total===1?"title":"titles"}</span>`:""}</h1>
    ${!isLive?`<div class="library-controls" role="group" aria-label="Library controls"><button data-library-panel="sort" aria-haspopup="dialog" aria-label="Sort: ${e(order)}">Sort <small>${e(order==='Name'?(controls.direction==='asc'?'A–Z':'Z–A'):order)}</small></button>
      <button data-library-panel="filters" aria-haspopup="dialog">Filters</button>
      <button data-library-panel="more" aria-haspopup="dialog" aria-label="More library actions">⋯</button></div>`:''}</div>${dialog}
    ${isLive&&page?.items.length?'<details class="live-guide" data-connected-guide><summary>Program guide</summary>'+
      '<label>Channel <select data-guide-channel>'+page.items.map(item=>'<option value="'+e(item.id)+'">'+
      (item.channelNumber?e(item.channelNumber)+' · ':'')+e(item.title)+'</option>').join('')+
      '</select></label><button data-catalog-guide>Show schedule</button><div aria-live="polite" data-guide-schedule></div></details>':''}
    ${content||`<p class="catalog-notice" role="status">${pending?'Loading Jellyfin catalog…':'No accessible titles found.'}</p>`}
    ${!grouped&&page&&(start||page.next!==null)?`<div class="catalog-actions catalog-pagination">${start?`<button data-catalog-page="${Math.max(0,start-48)}" data-page-edge="previous">Previous cases</button>`:''}
      <span>${start+1}–${start+page.items.length} of ${page.total}</span>${page.next!==null?`<button data-catalog-page="${page.next}" data-page-edge="next">More cases</button>`:''}</div>`:''}` ,!grouped&&view!=='showcase');
}
