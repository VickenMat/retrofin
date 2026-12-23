import { titles, type Title } from './media.ts';

export const homeSectionOrder = ['continue', 'movies', 'series', 'collections', 'live'] as const;
export type HomeSection = typeof homeSectionOrder[number];

export interface Collection {
  id: string;
  name: string;
  description: string;
  itemIds: string[];
  featureId: string;
}

export interface Channel {
  id: string;
  number: string;
  name: string;
  program: string;
  next: string;
  time: string;
  progress: number;
  theme: string;
}

export const collections: Collection[] = [
  { id: 'after-dark', name: 'After Dark', description: 'Mysteries for the last showing.', itemIds: ['night-drive','last-broadcast','atlas-house','small-hours'], featureId: 'night-drive' },
  { id: 'far-horizons', name: 'Far Horizons', description: 'A little further from home.', itemIds: ['silverline','red-earth','northbound','sunward'], featureId: 'sunward' },
  { id: 'quiet-wonders', name: 'Quiet Wonders', description: 'The stories that stay with you.', itemIds: ['moon-garden','glass-ocean','paper-stars','evergreen'], featureId: 'moon-garden' },
];

export const channels: Channel[] = [
  { id:'cinema-one', number:'01', name:'Cinema One', program:'The Midnight Matinee', next:'Next: Night Drive', time:'8:00 – 10:00 PM', progress:62, theme:'amber' },
  { id:'signal-classics', number:'04', name:'Signal Classics', program:'Golden Hour Stories', next:'Next: The Last Broadcast', time:'7:30 – 9:30 PM', progress:38, theme:'blue' },
  { id:'wild-earth', number:'08', name:'Wild Earth', program:'Across the Divide', next:'Next: Red Earth', time:'8:15 – 9:15 PM', progress:74, theme:'green' },
  { id:'after-dark-tv', number:'12', name:'After Dark TV', program:'Mystery Night', next:'Next: Atlas House', time:'8:00 – 11:00 PM', progress:45, theme:'purple' },
];

export function collectionTitles(collection: Collection): Title[] {
  return collection.itemIds.map(id => titles.find(item => item.id === id)).filter((item): item is Title => Boolean(item));
}

export function continueWatching(): Title[] {
  return titles.filter(item => typeof item.progress === 'number' && item.progress > 0 && item.progress < 100);
}
