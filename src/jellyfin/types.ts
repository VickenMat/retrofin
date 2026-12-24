import type {LibraryDestination} from '../data/home.ts';
import type {Title, Season, Episode} from '../data/media.ts';

export interface CatalogCard {
  id:string;
  title:string;
  kind:'movie'|'series'|'collection'|'channel';
  media?:Title;
  poster?:string;
  summary?:string;
  remaining?:string;
  resume?:{title:string; positionMs:number; progress:number; episodeId?:string};
  watched?:boolean;
  favorite?:boolean;
}
export interface CatalogSession {
  version:string;
  account:string;
  libraries:LibraryDestination[];
  playback:boolean;
}
export interface CatalogPage {
  items:CatalogCard[];
  next:number|null;
  total:number;
}
export interface CatalogDetails {
  item:CatalogCard;
  seasons?:Season[];
}
export interface EpisodePage {
  items:Episode[];
  next:number|null;
}
export interface CatalogHome {
  resume:CatalogCard[];
  movies:CatalogCard[];
  series:CatalogCard[];
  addedMovies:CatalogCard[];
  addedSeries:CatalogCard[];
  live:CatalogCard[];
}
