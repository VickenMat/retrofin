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
type CatalogValue = string | number | readonly string[];
type CatalogKey = FilterKey | Exclude<SortBy,'name'> | 'director' | 'franchise';

function catalogValue(item:Title,key:CatalogKey,context:QueryContext):CatalogValue {
  switch(key){
    case 'genre': return titleGenres(item);
    case 'studio': return item.studios?.length?item.studios:item.studio??'';
    case 'director': return item.director??(titles.length<100&&titles.includes(item)?demoDetails(item).director:'');
    case 'franchise': return item.franchise??collections.find(collection=>collection.itemIds.includes(item.id))?.name??'';
    case 'year': return item.year?String(item.year):'';
    case 'releaseDate': return item.premiereDate??(item.year?String(item.year):'');
    case 'parentalRating':
    case 'rating': return item.rating;
    case 'decade': return item.year?`${Math.floor(item.year/10)*10}s`:'';
    case 'tag': return item.tags??[];
    case 'status': return item.kind==='series'?item.status??'':'';
    case 'feature': return item.features??[];
    case 'videoType': return item.videoType??'';
    case 'resolution': return item.resolution?`${item.resolution}p`:'';
    case 'hdr': return item.hdr??'';
    case 'audio': return item.audioLanguages??[];
    case 'subtitle': return item.subtitleLanguages??[];
    case 'caseType': return visualFormat(item,context.overrides?.[item.id]);
    case 'artwork': return context.artwork?.has(item.id)?'Available':'Basic fallback';
    case 'authenticity': return context.artwork?.get(item.id)??'Basic fallback';
    case 'watched': return context.watched.has(item.id)?'Yes':'No';
    case 'unwatched': return context.watched.has(item.id)?'No':'Yes';
    case 'inProgress': return item.progress&&item.progress>0&&item.progress<100?'Yes':'No';
    case 'favorites': return context.favorites.has(item.id)?'Yes':'No';
    case 'communityRating': return item.communityRating??'';
    case 'criticRating': return item.criticRating??'';
    case 'dateAdded': return item.dateAdded??'';
    case 'dateShowAdded': return item.dateShowAdded??'';
    case 'dateEpisodeAdded': return item.dateEpisodeAdded??'';
    case 'datePlayed': return item.datePlayed??'';
    case 'runtime': return parseRuntime(item.runtime)||'';
    case 'random': return seeded(item.id);
  }
}

function valuesOf(value:CatalogValue):readonly string[] {
  return typeof value==='object'?value:value===''?[]:[String(value)];
}

export function groupValues(item:Title,group:GroupBy,context:QueryContext):readonly string[] {
  if(group==='none')return ['All titles'];
  if(group==='genre')return genreMembership(item,context);
  const values=valuesOf(catalogValue(item,group,context));
  return values.length?values:['Unknown'];
}

export function filterCatalog(items:readonly Title[],filters:Filters,context:QueryContext,genre=''):Title[] {
  const active=Object.entries(filters).filter(([,values])=>values?.length) as [FilterKey,string[]][];
  if(!active.length&&!genre)return items.slice();
  return items.filter(item=>(!genre||titleGenres(item).includes(genre))&&
    active.every(([key,values])=>valuesOf(catalogValue(item,key,context)).some(value=>values.includes(value))));
}
export function sortCatalog(items:readonly Title[],sortBy:SortBy,descending=false,context:QueryContext={favorites:new Set(),watched:new Set()}):Title[] {
  if(sortBy==='name')return [...items].sort((a,b)=>(descending?-1:1)*alpha(a.sortName??a.name,b.sortName??b.name) || alpha(a.id,b.id));
  const key = sortBy;
  // Name is the default path. Avoid constructing metadata for every item in a large library.
  const entries = items.map((item, index) => ({
    item, index,
    value: catalogValue(item,key,context)
  }));
  entries.sort((a, b) => {
    if((a.value==='')!==(b.value===''))return a.value===''?1:-1;
    const comparison = typeof a.value === 'number' && typeof b.value === 'number'
      ? a.value - b.value
      : alpha(String(a.value), String(b.value));
    return (descending ? -comparison : comparison) || alpha(a.item.id,b.item.id) || a.index - b.index;
  });
  return entries.map(entry => entry.item);
}
export function bucketCatalog(items:readonly Title[],groupBy:GroupBy,context:QueryContext):CatalogGroup[] {
  const groups=new Map<string,Title[]>();
  const primaryOnly=groupBy==='genre'&&!context.allGenres&&!context.genreOverrides;
  for(const item of items){
    if(primaryOnly){
      const key=item.genre.trim()||item.genres?.find(value=>value.trim())?.trim()||'Unknown';
      const group=groups.get(key);
      if(group)group.push(item);
      else groups.set(key,[item]);
      continue;
    }
    for(const key of groupValues(item,groupBy,context)){
      const group=groups.get(key);
      if(group)group.push(item);
      else groups.set(key,[item]);
    }
  }
  return [...groups].sort(([a],[b])=>alpha(a,b)).map(([key,items])=>({key,items}));
}
export function groupCatalog(items:readonly Title[],groupBy:GroupBy,sortBy:SortBy,descending:boolean,context:QueryContext):CatalogGroup[] {
  return bucketCatalog(items,groupBy,context).map(group=>({key:group.key,items:sortCatalog(group.items,sortBy,descending,context)}));
}
const binaryFacets=new Set<FilterKey>(['watched','unwatched','inProgress','favorites']);
const valuedFacets=filterKeys.filter(key=>!binaryFacets.has(key)&&key!=='genre');
export function filterOptions(items:readonly Title[],context:QueryContext):Partial<Record<FilterKey,string[]>> {
  const sets=Object.fromEntries(filterKeys.map(key=>[key,new Set<string|number>()])) as Record<FilterKey,Set<string|number>>;
  for(const item of items){
    if(item.genre.trim())sets.genre.add(item.genre.trim());
    for(const genre of item.genres??[])if(genre.trim())sets.genre.add(genre.trim());
    for(const key of valuedFacets){
      const value=catalogValue(item,key,context);
      if(typeof value==='object'){for(const entry of value)if(entry)sets[key].add(entry);}
      else if(value!=='')sets[key].add(value);
    }
  }
  return Object.fromEntries(filterKeys.map(key=>[key,binaryFacets.has(key)?['No','Yes']:[...sets[key]].map(String).sort(alpha)])) as Partial<Record<FilterKey,string[]>>;
}
export const hasActiveFilters=(prefs:LibraryPrefs)=>Boolean(prefs.genre||prefs.groupValue||prefs.alpha||Object.values(prefs.filters).some(v=>v?.length));
export function normalizePrefs(value:unknown):LibraryPrefs {
 const fallback=defaultLibraryPrefs();if(!value||typeof value!=='object')return fallback;const raw=value as Record<string,unknown>;
 const groupBy=['genre','decade','year','studio','director','franchise','none'].includes(String(raw.groupBy))?raw.groupBy as GroupBy:fallback.groupBy;
 const sortBy=['name','random','communityRating','criticRating','dateAdded','dateShowAdded','dateEpisodeAdded','datePlayed','parentalRating','releaseDate','runtime'].includes(String(raw.sortBy))?raw.sortBy as SortBy:fallback.sortBy;
 const filters:Filters={};if(raw.filters&&typeof raw.filters==='object')for(const key of filterKeys){const values=(raw.filters as Record<string,unknown>)[key];if(Array.isArray(values))filters[key]=values.filter((v):v is string=>typeof v==='string').slice(0,30);}
 return {groupBy,sortBy,descending:raw.descending===true,view:['cover','spine','showcase'].includes(String(raw.view))?raw.view as View:'cover',casesPerShelf:typeof raw.casesPerShelf==='number'?raw.casesPerShelf===0?0:Math.max(2,Math.min(8,Math.round(raw.casesPerShelf))):fallback.casesPerShelf,filters,genre:typeof raw.genre==='string'?raw.genre:'',groupValue:typeof raw.groupValue==='string'?raw.groupValue:'',alpha:typeof raw.alpha==='string'&&/^[A-Z]$/.test(raw.alpha)?raw.alpha:''};
}
