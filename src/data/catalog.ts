import { demoDetails } from './details.ts';
import { collections } from './browse.ts';
import { titles, visualFormat, type Format, type Title, type View } from './media.ts';

export type GroupBy = 'genre'|'decade'|'year'|'studio'|'director'|'franchise'|'none';
export type SortBy = 'name'|'random'|'communityRating'|'criticRating'|'dateAdded'|'dateShowAdded'|'dateEpisodeAdded'|'datePlayed'|'parentalRating'|'releaseDate'|'runtime';
export const sortNames:Record<SortBy,string>={name:'Name',random:'Random',communityRating:'Community rating',criticRating:'Critic rating',dateAdded:'Date added',dateShowAdded:'Date show added',dateEpisodeAdded:'Date episode added',datePlayed:'Date played',parentalRating:'Parental rating',releaseDate:'Release date',runtime:'Runtime'};
export type FilterKey = 'watched'|'unwatched'|'inProgress'|'favorites'|'status'|'feature'|'videoType'|'genre'|'rating'|'tag'|'year'|'decade'|'studio'|'communityRating'|'resolution'|'hdr'|'audio'|'subtitle'|'caseType'|'artwork'|'authenticity';
export type Filters = Partial<Record<FilterKey,string[]>>;
export interface LibraryPrefs { groupBy:GroupBy; sortBy:SortBy; descending:boolean; view:View; casesPerShelf:number; filters:Filters; genre:string; groupValue:string; alpha:string; }
export const defaultLibraryPrefs = ():LibraryPrefs => ({groupBy:'none',sortBy:'name',descending:false,view:'cover',casesPerShelf:0,filters:{},genre:'',groupValue:'',alpha:''});
export const filterLabels:Record<FilterKey,string>={watched:'Watched',unwatched:'Unwatched',inProgress:'In progress',favorites:'Favorites',status:'Series status',feature:'Features',videoType:'Video type',genre:'Genres',rating:'Parental rating',tag:'Tags',year:'Release year',decade:'Decade',studio:'Studio',communityRating:'Community rating',resolution:'Resolution',hdr:'Dynamic range',audio:'Audio language',subtitle:'Subtitle language',caseType:'Case type',artwork:'Artwork availability',authenticity:'Artwork authenticity'};
export const filterKeys=Object.keys(filterLabels) as FilterKey[];
export const nativeFilters=new Set<FilterKey>(['watched','unwatched','inProgress','favorites','status','feature','videoType','genre','rating','tag','year','resolution','hdr','audio','subtitle']);
export interface QueryContext { favorites:ReadonlySet<string>; watched:ReadonlySet<string>; artwork?:ReadonlyMap<string,string>; overrides?:Readonly<Record<string,Format>>; genreOverrides?:Readonly<Record<string,string>>; allGenres?:boolean; }
export interface CatalogGroup { key:string; items:Title[]; }
const collator = new Intl.Collator(undefined, {numeric:true, sensitivity:'base'});
const alpha = collator.compare;

export function titleGenres(item: Title): string[] {
  return [...new Set([item.genre, ...(item.genres ?? [])].map(genre => genre.trim()).filter(Boolean))];
}

export function genreMembership(item: Title, context: QueryContext): string[] {
  const override = context.genreOverrides?.[item.id];
  const primary = item.genre.trim();
  if (!context.allGenres && !override && primary) return [primary];

  const genres = titleGenres(item);
  if (context.allGenres) return genres.length ? genres : ['Unknown'];
  return [genres.find(genre => genre === override) ?? genres[0] ?? 'Unknown'];
}
const seeded=(id:string)=>{let h=2166136261;for(let i=0;i<id.length;i++)h=Math.imul(h^id.charCodeAt(i),16777619);return h>>>0;};
const parseRuntime=(value:string)=>{const h=/([0-9]+)h/.exec(value),m=/([0-9]+)m/.exec(value);return (h?Number(h[1])*60:0)+(m?Number(m[1]):0);};
export function metadata(item:Title,context:QueryContext) {
  const index=seeded(item.id), details=titles.length>100?{studio:['Horizon Pictures','Northlight Films','Arcway Studio'][index%3],director:['Elena Brooks','Nolan Reeves','Sofia Marin','Daniel Kessler','Mina Cho'][index%5]}:demoDetails(item), collection=collections.find(c=>c.itemIds.includes(item.id));
  const genres=titleGenres(item);
  return {
    genre:genres, studio:item.studio||details.studio, director:item.director||details.director, franchise:item.franchise||collection?.name||'',
    year:String(item.year), parentalRating:item.rating, decade:`${Math.floor(item.year/10)*10}s`, rating:item.rating, tag:item.tags||[item.shelf],
    status:item.kind==='series'?(item.status||'Continuing'):'',feature:item.features||[],videoType:item.videoType||'Video',
    resolution:String(item.resolution||1080)+'p',hdr:item.hdr||'SDR',audio:item.audioLanguages||['English'],subtitle:item.subtitleLanguages||['English'],
    caseType:visualFormat(item,context.overrides?.[item.id]),artwork:context.artwork?.has(item.id)?'Available':'Basic fallback',authenticity:context.artwork?.get(item.id)||'Basic fallback',
    watched:context.watched.has(item.id)?'Yes':'No',unwatched:context.watched.has(item.id)?'No':'Yes',
    inProgress:item.progress&&item.progress>0&&item.progress<100?'Yes':'No',favorites:context.favorites.has(item.id)?'Yes':'No',
    communityRating:item.communityRating??(6+(index%34)/10),criticRating:item.criticRating??(50+index%45),
    dateAdded:item.dateAdded||`${Math.min(2025,item.year+1)}-01-01`,dateShowAdded:item.dateShowAdded||item.dateAdded||`${item.year}-02-01`,
    dateEpisodeAdded:item.dateEpisodeAdded||item.dateAdded||`${item.year}-03-01`,datePlayed:item.datePlayed||'',runtime:parseRuntime(item.runtime),random:index
  };
}
export function filterCatalog(items:readonly Title[],filters:Filters,context:QueryContext,genre=''):Title[] {
  const active=Object.entries(filters).filter(([,values])=>values?.length) as [FilterKey,string[]][];
  if(!active.length&&!genre)return [...items];
  return items.filter(item=>{const meta=metadata(item,context);if(genre&&!meta.genre.includes(genre))return false;
    return active.every(([key,values])=>{const raw=meta[key];const actual=Array.isArray(raw)?raw.map(String):[String(raw)];return values.some(value=>actual.includes(value));});
  });
}
export function sortCatalog(items:readonly Title[],sortBy:SortBy,descending=false,context:QueryContext={favorites:new Set(),watched:new Set()}):Title[] {
  if(sortBy==='name')return [...items].sort((a,b)=>(descending?-1:1)*alpha(a.name,b.name) || alpha(a.id,b.id));
  const key = sortBy === 'releaseDate' ? 'year' : sortBy;
  // Name is the default path. Avoid constructing metadata for every item in a large library.
  const entries = items.map((item, index) => ({
    item, index,
    value: key === 'random' ? seeded(item.id) : metadata(item, context)[key]
  }));
  entries.sort((a, b) => {
    const comparison = typeof a.value === 'number' && typeof b.value === 'number'
      ? a.value - b.value
      : alpha(String(a.value), String(b.value));
    return (descending ? -comparison : comparison) || alpha(a.item.id,b.item.id) || a.index - b.index;
  });
  return entries.map(entry => entry.item);
}
export function groupCatalog(items:readonly Title[],groupBy:GroupBy,sortBy:SortBy,descending:boolean,context:QueryContext):CatalogGroup[] {
  if(groupBy==='none')return [{key:'All titles',items:sortCatalog(items,sortBy,descending,context)}];
  const groups=new Map<string,Title[]>();
  for(const item of items){const value=groupBy==='genre'?genreMembership(item,context):metadata(item,context)[groupBy];for(const key of Array.isArray(value)?value:[value||'Unknown']){
    if(!groups.has(key))groups.set(key,[]);groups.get(key)!.push(item);
  }}
  return [...groups].sort(([a],[b])=>alpha(a,b)).map(([key,values])=>({key,items:sortCatalog(values,sortBy,descending,context)}));
}
export function filterOptions(items:readonly Title[],context:QueryContext):Partial<Record<FilterKey,string[]>> {
  const sets=Object.fromEntries(filterKeys.map(key=>[key,new Set<string>(['watched','unwatched','inProgress','favorites'].includes(key)?['Yes','No']:[])])) as Record<FilterKey,Set<string>>;
  for(const item of items){const meta=metadata(item,context);for(const key of filterKeys){const raw=meta[key];for(const value of Array.isArray(raw)?raw:[raw])if(String(value))sets[key].add(String(value));}}
  return Object.fromEntries(filterKeys.map(key=>[key,[...sets[key]].sort(alpha)])) as Partial<Record<FilterKey,string[]>>;
}
export const hasActiveFilters=(prefs:LibraryPrefs)=>Boolean(prefs.genre||prefs.groupValue||prefs.alpha||Object.values(prefs.filters).some(v=>v?.length));
export function normalizePrefs(value:unknown):LibraryPrefs {
 const fallback=defaultLibraryPrefs();if(!value||typeof value!=='object')return fallback;const raw=value as Record<string,unknown>;
 const groupBy=['genre','decade','year','studio','director','franchise','none'].includes(String(raw.groupBy))?raw.groupBy as GroupBy:fallback.groupBy;
 const sortBy=['name','random','communityRating','criticRating','dateAdded','dateShowAdded','dateEpisodeAdded','datePlayed','parentalRating','releaseDate','runtime'].includes(String(raw.sortBy))?raw.sortBy as SortBy:fallback.sortBy;
 const filters:Filters={};if(raw.filters&&typeof raw.filters==='object')for(const key of filterKeys){const values=(raw.filters as Record<string,unknown>)[key];if(Array.isArray(values))filters[key]=values.filter((v):v is string=>typeof v==='string').slice(0,30);}
 return {groupBy,sortBy,descending:raw.descending===true,view:['cover','spine','showcase'].includes(String(raw.view))?raw.view as View:'cover',casesPerShelf:typeof raw.casesPerShelf==='number'?raw.casesPerShelf===0?0:Math.max(2,Math.min(8,Math.round(raw.casesPerShelf))):fallback.casesPerShelf,filters,genre:typeof raw.genre==='string'?raw.genre:'',groupValue:typeof raw.groupValue==='string'?raw.groupValue:'',alpha:typeof raw.alpha==='string'&&/^[A-Z]$/.test(raw.alpha)?raw.alpha:''};
}
