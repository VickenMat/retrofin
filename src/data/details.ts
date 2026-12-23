import { collections } from './browse.ts';
import { titles, type Title } from './media.ts';

const performers = ['Mara Vale','Elias Rowan','Nina Mercer','Julian Cross','Iris Bennett','Theo Park','Lena Hart','Arun Shah','Cora Winters','Amelia Stone'];
const directors = ['Elena Brooks','Nolan Reeves','Sofia Marin','Daniel Kessler','Mina Cho'];

export function castPortrait(name: string): string {
  return `/art/fictional-cast-${performers.indexOf(name)+1}.webp`;
}

export function demoDetails(item: Title) {
  if(item.id==='local-reference') return {
    cast:['Daniel Craig','Léa Seydoux','Christoph Waltz','Ralph Fiennes'],
    director:'Sam Mendes', studio:'Eon Productions',
    audio:'Not linked to media', subtitles:'Not linked to media',
    extras:[], collection:undefined,
  };
  const index = Math.max(0,titles.findIndex(value=>value.id===item.id));
  return {
    cast: [0,1,2,3].map(offset=>performers[(index+offset)%performers.length]),
    director: directors[index%directors.length],
    studio: ['Horizon Pictures','Northlight Films','Arcway Studio'][index%3],
    audio: item.resolution && item.resolution>=2160 ? 'English · 7.1 surround' : 'English · 5.1 surround',
    subtitles: 'English, Spanish, French',
    extras: ['Behind the scenes','Director commentary','Production gallery'],
    collection: collections.find(value=>value.itemIds.includes(item.id)),
  };
}
