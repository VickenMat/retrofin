import { collections } from './browse.ts';
import { titles, type Title } from './media.ts';

const performers = ['Mara Vale','Elias Rowan','Nina Mercer','Julian Cross','Iris Bennett','Theo Park','Lena Hart','Arun Shah','Cora Winters','Amelia Stone'];
const characters = ['Mara','Elias','Nina','Julian','Iris','Theo','Lena','Arun','Cora','Amelia'];
const directors = ['Elena Brooks','Nolan Reeves','Sofia Marin','Daniel Kessler','Mina Cho'];

interface CastMember {name:string; character?:string; portrait?:string}

function castMember(name: string): CastMember {
  const index = performers.indexOf(name);
  return index < 0 ? {name} : {name, character:characters[index], portrait:`/art/fictional-cast-${index+1}.webp`};
}

const spectreCast: CastMember[] = [
  {name:'Daniel Craig',character:'James Bond'},
  {name:'Léa Seydoux',character:'Madeleine Swann'},
  {name:'Christoph Waltz',character:'Franz Oberhauser'},
  {name:'Ralph Fiennes',character:'M'}
];

export function demoDetails(item: Title) {
  if(item.id==='local-reference') return {
    cast:spectreCast,
    director:'Sam Mendes', studio:'Eon Productions',
    audio:'Not linked to media', subtitles:'Not linked to media',
    extras:[], collection:undefined,
  };
  const index = Math.max(0,titles.findIndex(value=>value.id===item.id));
  return {
    cast: [0,1,2,3,4,5,6,7].map(offset=>castMember(performers[(index+offset)%performers.length])),
    director: directors[index%directors.length],
    studio: ['Horizon Pictures','Northlight Films','Arcway Studio'][index%3],
    audio: item.resolution && item.resolution>=2160 ? 'English · 7.1 surround' : 'English · 5.1 surround',
    subtitles: 'English, Spanish, French',
    extras: ['Behind the scenes','Director commentary','Production gallery'],
    collection: collections.find(value=>value.itemIds.includes(item.id)),
  };
}
