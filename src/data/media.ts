export type Kind = 'movie' | 'series';
export type Format = 'DVD' | 'Blu-ray' | 'UHD';
export type View = 'cover' | 'spine' | 'showcase';

export interface Episode { id?: string; number?:number; still?:string; positionMs?: number; title: string; duration: string; description: string; watched?: boolean; progress?: number }
export interface Season { id?: string; number: number; episodes: Episode[]; artwork?: string }
export interface Title {
  connected?: boolean;
  preferenceKey?:string;
  libraryPreferenceKey?:string;
  runtimeMs?:number;
  sortName?: string;
  posterRatio?: number;
  tagline?:string;
  id: string; name: string; kicker: string; year: number; kind: Kind;
  format: Format; genre: string; runtime: string; rating: string; synopsis: string;
  palette: string; mark: string; art: string; shelf: string;
  chapters?: Array<string|{title:string;number?:number;time?:string}>; premiereDate?: string; seasons?: Season[]; progress?: number; positionMs?: number; resolution?: number; logo?: string; backdrop?:string; alternateBackdrop?:string; poster?:string; viewerPoster?:string; spinePoster?:string;
  people?: {name:string;character?:string;portrait?:string}[]; writers?:string[]; studios?:string[]; providerLinks?:{name:string;url:string}[]; trailer?:string;
  genres?: string[]; studio?: string; director?: string; franchise?: string; tags?: string[]; status?: string; features?: string[]; videoType?: string; hdr?: string; audioLanguages?: string[]; subtitleLanguages?: string[]; communityRating?: number; criticRating?: number; dateAdded?: string; dateShowAdded?: string; dateEpisodeAdded?: string; datePlayed?: string;
}

export const titles: Title[] = [
  { id:'night-drive', name:'Night Drive', chapters:['The Late Shift','An Unexpected Turn','The Road Remembers','First Light'], kicker:'THE ROAD REMEMBERS', year:1987, kind:'movie', format:'Blu-ray', genre:'Thriller', runtime:'1h 48m', rating:'PG-13', synopsis:'A radio host takes the late shift through a city that seems to know every turn before she makes it. One wrong exit becomes a journey through secrets left behind.', palette:'violet', mark:'ND', art:'road', shelf:'Featured tonight', progress:43, positionMs:2786400 },
  { id:'moon-garden', name:'The Moon Garden', kicker:'SOMEWHERE, WE BLOOM', year:1994, kind:'movie', format:'DVD', genre:'Fantasy', runtime:'1h 56m', rating:'PG', synopsis:'Two siblings discover a garden that appears only after sunset, and a map of constellations hidden beneath its paths.', palette:'green', mark:'MG', art:'moon', shelf:'Featured tonight' },
  { id:'glass-ocean', name:'Glass Ocean', kicker:'BENEATH THE STILLNESS', year:2002, kind:'movie', format:'DVD', genre:'Drama', runtime:'2h 03m', rating:'PG-13', synopsis:'A marine photographer returns to her coastal hometown and finds a lost message sealed in a glass buoy.', palette:'teal', mark:'GO', art:'waves', shelf:'Featured tonight', progress:68, positionMs:5018400 },
  { id:'last-broadcast', name:'The Last Broadcast', kicker:'STAY TUNED', year:1979, kind:'movie', format:'DVD', genre:'Mystery', runtime:'1h 37m', rating:'PG', synopsis:'During the final night of a small-town radio station, callers begin describing events that have not happened yet.', palette:'rust', mark:'LB', art:'sun', shelf:'Featured tonight' },
  { id:'silverline', name:'Silverline', kicker:'NO FINAL STOP', year:2023, kind:'movie', format:'Blu-ray', genre:'Science fiction', runtime:'2h 11m', rating:'PG-13', synopsis:'A night train crosses a continent where the stations have vanished. Its passengers must decide where home really is.', palette:'blue', mark:'SL', art:'lines', shelf:'Featured tonight' },
  { id:'paper-stars', name:'Paper Stars', kicker:'A STORY WORTH KEEPING', year:1991, kind:'movie', format:'DVD', genre:'Adventure', runtime:'1h 42m', rating:'PG', synopsis:'A young cartographer follows a trail of folded paper stars to find a place missing from every map.', palette:'gold', mark:'PS', art:'stars', shelf:'Featured tonight' },
  { id:'atlas-house', name:'Atlas House', kicker:'EVERY ROOM HAS A STORY', year:2021, kind:'series', format:'Blu-ray', genre:'Mystery', runtime:'2 seasons', rating:'TV-14', synopsis:'An archivist inherits a house full of impossible rooms. Each doorway opens onto a different unfinished story.', palette:'burgundy', mark:'AH', art:'house', shelf:'The series collection', progress:21, seasons:[
    {number:1, artwork:'/art/backdrops/atlas-house.webp', episodes:[{title:'The Key in the Wall',duration:'48 min',description:'Mara arrives at Atlas House and finds a key with no matching lock.',watched:true},{id:'atlas-house-s1e2',positionMs:642600,title:'A Room for Rain',duration:'51 min',description:'A storm begins indoors while a guest vanishes from the guestbook.',progress:21},{title:'The Mapmaker',duration:'47 min',description:'An old floor plan leads to a room nobody remembers.'}]},
    {number:2, episodes:[{title:'Rooms We Leave Behind',duration:'52 min',description:'The house reshapes itself after Mara opens the west wing.'},{title:'The Seventh Door',duration:'49 min',description:'A new door appears in the library at midnight.'}]}] },
  { id:'signal-83', name:'Signal 83', kicker:'THE FUTURE IS LISTENING', year:2020, kind:'series', format:'Blu-ray', genre:'Science fiction', runtime:'3 seasons', rating:'TV-14', synopsis:'A remote listening post receives transmissions from thirteen minutes into the future.', palette:'orange', mark:'83', art:'signal', shelf:'The series collection', seasons:[{number:1,episodes:[{title:'Dead Air',duration:'44 min',description:'The team hears a warning in their own voices.'},{title:'Frequency',duration:'46 min',description:'A pattern emerges from the static.'}]}] },
  { id:'evergreen', name:'Evergreen', kicker:'CHANGE COMES SLOWLY', year:2018, kind:'series', format:'DVD', genre:'Drama', runtime:'2 seasons', rating:'TV-PG', synopsis:'A family-run cinema tries to survive one last summer in a changing mountain town.', palette:'olive', mark:'EG', art:'trees', shelf:'The series collection', seasons:[{number:1,episodes:[{title:'Opening Night',duration:'42 min',description:'The projector fails during the town premiere.'},{title:'Matinee',duration:'43 min',description:'An old film reel reunites two friends.'}]}] },
  { id:'after-hours', name:'After Hours', kicker:'THE CITY NEVER CLOSES', year:2022, kind:'series', format:'Blu-ray', genre:'Comedy', runtime:'1 season', rating:'TV-14', synopsis:'The staff of a 24-hour diner become unlikely confidants to a sleepless city.', palette:'pink', mark:'AH', art:'neon', shelf:'The series collection', seasons:[{number:1,episodes:[{title:'Coffee, Black',duration:'28 min',description:'A regular asks for the impossible.'},{title:'The Night Shift',duration:'29 min',description:'An unexpected inspection keeps everyone awake.'}]}] },
  { id:'borrowed-time', name:'Borrowed Time', kicker:'EVERY SECOND COUNTS', year:1998, kind:'movie', format:'DVD', genre:'Romance', runtime:'1h 49m', rating:'PG-13', synopsis:'A watchmaker and a musician meet each year at the same train station, always one hour too late.', palette:'rose', mark:'BT', art:'clock', shelf:'From the vault' },
  { id:'red-earth', name:'Red Earth', kicker:'FIND YOUR WAY HOME', year:2006, kind:'movie', format:'DVD', genre:'Adventure', runtime:'2h 07m', rating:'PG-13', synopsis:'A reluctant guide crosses a vast desert to deliver a letter that has traveled for decades.', palette:'terracotta', mark:'RE', art:'dunes', shelf:'From the vault' },
  { id:'northbound', name:'Northbound', kicker:'A LONG WAY TO GO', year:2010, kind:'movie', format:'Blu-ray', genre:'Drama', runtime:'1h 55m', rating:'PG-13', synopsis:'A winter road trip brings three old friends back to the place where their paths first split.', palette:'ice', mark:'NB', art:'mountains', shelf:'From the vault' },
  { id:'small-hours', name:'The Small Hours', kicker:'THE NIGHT IS YOURS', year:1983, kind:'movie', format:'DVD', genre:'Comedy', runtime:'1h 31m', rating:'PG', synopsis:'A sleepy neighborhood discovers a hidden jazz club beneath its corner grocery.', palette:'purple', mark:'SH', art:'city', shelf:'From the vault' },
  { id:'sunward', name:'Sunward', kicker:'BEYOND THE HORIZON', year:2024, kind:'movie', format:'Blu-ray', genre:'Science fiction', runtime:'2h 18m', rating:'PG-13', synopsis:'A solar research crew follows a strange signal toward the edge of the known system.', palette:'amber', mark:'SW', art:'sun', shelf:'From the vault' },
];

export const shelves = ['Featured tonight', 'The series collection', 'From the vault'];

const demo4k = new Set(['night-drive', 'silverline', 'sunward', 'northbound']);
for (const [index,item] of titles.entries()) {
  if (item.kind === 'movie') item.resolution = demo4k.has(item.id) ? 2160 : 1080;
  item.genres = index % 4 === 0 ? ['Adventure'] : index % 5 === 0 ? ['Drama'] : [];
  item.studio=['Horizon Pictures','Northlight Films','Arcway Studio'][index%3];
  item.tags = [item.shelf, index % 2 === 0 ? 'Critics pick' : 'Family night'];
  item.features = index % 3 === 0 ? ['Commentary','Behind the scenes'] : index % 3 === 1 ? ['Behind the scenes'] : [];
  item.videoType = index % 4 === 0 ? '4K feature' : 'Feature';
  item.hdr = item.resolution === 2160 ? 'HDR10' : 'SDR';
  item.audioLanguages = index % 3 === 0 ? ['English','French'] : ['English'];
  item.subtitleLanguages = index % 4 === 0 ? ['English','Spanish'] : ['English'];
  item.status = item.kind === 'series' ? (index % 2 === 0 ? 'Ended' : 'Continuing') : undefined;
  item.communityRating = 6.5 + (index % 7) * .4;
  item.criticRating = 60 + (index % 8) * 5;
  item.datePlayed = item.progress ? `2025-${String(index % 12 + 1).padStart(2,'0')}-25` : undefined;
  item.dateAdded = `2025-${String(index % 12 + 1).padStart(2,'0')}-15`;
  item.dateShowAdded = item.kind === 'series' ? `2025-${String(index % 12 + 1).padStart(2,'0')}-20` : item.dateAdded;
  item.dateEpisodeAdded = item.kind === 'series' ? `2025-${String(index % 12 + 1).padStart(2,'0')}-22` : undefined;
}


export function visualFormat(item: Title, manualOverride?: Format): Format {
  return manualOverride??item.format;
}

export function selectTitles(query: string, library: 'all' | Kind, collection = titles): Title[] {
  const needle = query.trim().toLocaleLowerCase();
  return collection.filter(item => (library === 'all' || item.kind === library) &&
    (!needle || [item.name, item.genre, item.kicker].some(value => value.toLocaleLowerCase().includes(needle))));
}

export function relatedTitles(selected:Title,collection=titles,allowed:(item:Title)=>boolean=()=>true):Title[] {
  const matching:Title[]=[];
  const other:Title[]=[];
  const limit=5;
  for(const item of collection){
    if(item.id===selected.id)continue;
    if(item.genre===selected.genre){
      if(allowed(item))matching.push(item);
      if(matching.length===limit)return matching;
    }else if(other.length<limit && allowed(item))other.push(item);
  }
  return matching.concat(other.slice(0,limit-matching.length));
}
