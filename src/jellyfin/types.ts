import type {LibraryDestination} from '../data/home.ts';
import type {Title, Season, Episode} from '../data/media.ts';

export interface CatalogCard {
  id:string;
  title:string;
  kind:'movie'|'series'|'collection'|'channel';
  media?:Title;
  poster?:string;
  summary?:string;
  shelfLabel?:string;
  logo?:string;
  channelNumber?:string;
  progress?:number;
  remaining?:string;
  resume?:{title:string; positionMs:number; progress:number; episodeId?:string};
  watched?:boolean;
  favorite?:boolean;
}
export interface GuideProgram {title:string;start:number;end:number;}
export interface CatalogSession {
  version:string;
  account:string;
  serverAddress?:string;
  libraries:LibraryDestination[];
  playback:boolean;
  libraryIndex?:boolean;
  posterPreparation?:boolean;
  coverArtwork?:boolean;
  coverArtworkState?:'not-configured'|'configured'|'server-mismatch';
}
export interface CatalogPage {
  items:CatalogCard[];
  genres?:{id:string;label:string;total:number}[];
  next:number|null;
  total:number;
  timing?:{retrievalMs:number;normalizationMs:number};
  source?:'upstream'|'memory'|'disk';
  index?:{start:number;complete:boolean;continued?:string;stale?:boolean};
}
export interface CatalogEdition {id:string;title:string;resolution?:number;audio:string[];subtitles:string[];}
export interface CatalogDetails {
  editions?:CatalogEdition[];
  item:CatalogCard;
  seasons?:Season[];
}
export interface CatalogSupplement {related:CatalogCard[];extras:string[];}
export interface EpisodePage {
  items:Episode[];
  next:number|null;
}
export interface CatalogHome extends CatalogDiscovery {
  resume:CatalogCard[];
  movies:CatalogCard[];
  series:CatalogCard[];
  addedMovies:CatalogCard[];
  addedSeries:CatalogCard[];
  live:CatalogCard[];
}

export type CatalogDiscovery=Partial<Record<'staff'|'directors'|'decades'|'franchises'|'favorites',CatalogCard[]>>;

export interface PosterStatus {
  status:'idle'|'listing'|'running'|'paused'|'complete'|'cancelled'|'error';
  message:string;total:number;processed:number;ready:number;cached:number;downloaded:number;missing:number;failed:number;
  downloadedBytes:number;estimatedBytes:number;
  store?:{entries:number;blobs:number;variants:number;storedBytes:number;limitBytes:number;allowedMiB:number[]};
}
