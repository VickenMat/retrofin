import type { Title } from './media.ts';

export type LibraryKind = 'movies' | 'series' | 'collections' | 'live';
export interface LibraryDestination {
  id: string;
  name: string;
  kind: LibraryKind;
  artwork?: string;
  customArtwork?: string;
  preferenceKey?:string;
  categoryArt?:string;
  categoryPosition?:[number,number];
  mixed?: boolean;
  itemIds?: ReadonlySet<string>;
  allowed?: boolean;
}

export const demoLibraries: readonly LibraryDestination[] = [
  {id:'movies', name:'Movies', kind:'movies', artwork:'/art/studio/movies.webp'},
  {id:'series', name:'Shows', kind:'series', artwork:'/art/studio/shows.webp'},
  {id:'collections', name:'Collections', kind:'collections', artwork:'/art/studio/collections.webp'},
  {id:'live', name:'Live TV', kind:'live', artwork:'/art/studio/live.webp'}
];

export function accessibleLibraries(libraries:readonly LibraryDestination[]):LibraryDestination[] {
  return libraries.filter(library=>library.allowed!==false);
}

export function canBrowseTitle(item:Title,libraries:readonly LibraryDestination[]):boolean {
  const kind=item.kind==='movie'?'movies':'series';
  return libraries.some(library=>library.allowed!==false && (library.kind===kind || library.mixed) && (!library.itemIds || library.itemIds.has(item.id)));
}

export const homeSectionLabels = {
  libraries:'Your Collection', continue:'Continue Watching', movies:'New Releases (Movies)',
  series:'New Releases (Shows)', live:'Live', collections:'Collections', favorites:'Favorites',
  'added-movies':'Recently Added (Movies)', 'added-series':'Recently Added (Shows)',
  staff:'Staff Picks', directors:"Director’s Corner", decades:'By Decade', franchises:'Franchise Shelves'
} as const;
export type HomeSection=keyof typeof homeSectionLabels;
export const homeSectionOrder:readonly HomeSection[]=['libraries','continue','movies','series','live'];
const legacyOrder:readonly HomeSection[]=['continue','movies','series','collections','live'];
const validSection=(value:unknown):value is HomeSection=>typeof value==='string' && Object.hasOwn(homeSectionLabels,value);
const sections=(values:unknown):HomeSection[]=>Array.isArray(values)?[...new Set(values.filter(validSection))]:[];

export function homePreferences(value:unknown, legacyOrderValue?:unknown, legacyHiddenValue?:unknown):HomeSection[] {
  if(value && typeof value==='object' && 'version' in value && value.version===2 && 'sections' in value && Array.isArray(value.sections)) {
    return sections(value.sections);
  }
  const order=sections(legacyOrderValue);
  const hidden=sections(legacyHiddenValue);
  if(!hidden.length && (!order.length || order.join()===legacyOrder.join())) return [...homeSectionOrder];
  const available=order.length?order:legacyOrder;
  return ['libraries',...available.filter(id=>id!=='libraries'&&!hidden.includes(id))];
}

export function newReleases(items:readonly Title[], today=new Date().toISOString().slice(0,10)):Title[] {
  return items.map(item=>({item,premiere:item.premiereDate || (item.year>0 ? String(item.year).padStart(4,'0') : '')}))
    .filter(({premiere})=>premiere<=today)
    .sort((a,b)=>b.premiere.localeCompare(a.premiere) || a.item.id.localeCompare(b.item.id))
    .map(({item})=>item);
}
