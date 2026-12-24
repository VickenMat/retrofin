import type { MediaIdentity } from './types.ts';

export interface PersonCredit { name: string; role?: string }
export interface EpisodeMetadata { itemId?: string; number: number; title: string; synopsis?: string }
export interface AudioTrack { codec: string; channels?: string; language?: string }
export interface NormalizedMediaMetadata {
  identity: MediaIdentity;
  synopsis?: string;
  tagline?: string;
  seasonSynopsis?: string;
  runtimeMinutes?: number;
  genres?: string[];
  cast?: PersonCredit[];
  crew?: PersonCredit[];
  director?: string;
  studios?: string[];
  contentRating?: string;
  episodeCount?: number;
  episodes?: EpisodeMetadata[];
  chapters?: { title: string; startMs: number }[];
  discCount?: number;
  resolution?: { width: number; height: number };
  videoCodecs?: string[];
  hdr?: string[];
  audioTracks?: AudioTrack[];
  subtitleLanguages?: string[];
  posterHasTitle?: boolean;
  artwork?: { poster?: string; logo?: string; backdrops?: string[]; seasonArtwork?: string; disc?: string; surfaces?: Partial<Record<'front' | 'back' | 'spine' | 'disc', string>> };
}
export interface MetadataCatalogAdapter {
  getMetadata(itemId: string): Promise<NormalizedMediaMetadata | undefined>;
  getArtwork(itemId: string, role: 'poster' | 'logo' | 'backdrop' | 'season' | 'disc'): Promise<Buffer | undefined>;
  getBackdrops?(itemId: string): Promise<Buffer[]>;
}
export function validateMetadata(value: NormalizedMediaMetadata): NormalizedMediaMetadata {
  const text = (s: unknown, max = 4000) => s === undefined || typeof s === 'string' && s.length <= max;
  if (!value?.identity?.itemId || !['movie','series','season','collection'].includes(value.identity.kind) || !text(value.identity.title, 300) || !value.identity.title || !text(value.identity.originalTitle, 300) || !text(value.synopsis) || !text(value.seasonSynopsis) || value.posterHasTitle !== undefined && typeof value.posterHasTitle !== 'boolean') throw new Error('Invalid generation metadata');
  for (const s of [value.director, value.contentRating, value.tagline]) if (!text(s, 300)) throw new Error('Invalid generation metadata');
  for (const list of [value.genres, value.studios, value.videoCodecs, value.hdr, value.subtitleLanguages]) if (list && (!Array.isArray(list) || list.length > 30 || list.some(x => !text(x, 200)))) throw new Error('Invalid generation metadata list');
  for (const list of [value.cast, value.crew]) if (list && (!Array.isArray(list) || list.length > 100 || list.some(x => !text(x.name, 200) || !text(x.role, 200)))) throw new Error('Invalid credits');
  if (value.episodes && (!Array.isArray(value.episodes) || value.episodes.length > 500 || value.episodes.some(x => !Number.isInteger(x.number) || !text(x.title, 200) || !text(x.synopsis, 1000)))) throw new Error('Invalid episodes');
  if (value.chapters && (!Array.isArray(value.chapters) || value.chapters.length > 200 ||
    value.chapters.some(x => !x || !Number.isSafeInteger(x.startMs) || x.startMs < 0 || !x.title || !text(x.title, 300)))) throw new Error('Invalid chapters');
  if (value.audioTracks && (!Array.isArray(value.audioTracks) || value.audioTracks.length > 50 || value.audioTracks.some(x => !text(x.codec, 100) || !text(x.channels, 100) || !text(x.language, 100)))) throw new Error('Invalid audio tracks');
  for (const n of [value.runtimeMinutes, value.episodeCount, value.discCount]) if (n !== undefined && (!Number.isInteger(n) || n < 0 || n > 10000)) throw new Error('Invalid metadata count');
  if (value.resolution && (!Number.isInteger(value.resolution.width) || !Number.isInteger(value.resolution.height) || value.resolution.width < 1 || value.resolution.height < 1 || value.resolution.width > 12000 || value.resolution.height > 12000)) throw new Error('Invalid resolution');
  return value;
}
export const fictionalMetadata: Record<string, NormalizedMediaMetadata> = {
  'fictional-copper-planet': { identity: { itemId: 'fictional-copper-planet', kind: 'movie', title: 'The Copper Planet', year: 2024 }, synopsis: 'A survey crew follows a quiet signal to a world of copper dunes and discovers a map written into its night sky.', runtimeMinutes: 118, genres: ['Science fiction', 'Adventure'], cast: [{ name: 'Mara Vale' }, { name: 'Ivo Chen' }], director: 'Ari Solis', studios: ['Northlight Pictures'], resolution: { width: 1920, height: 1080 }, videoCodecs: ['H.264'], audioTracks: [{ codec: 'AAC', channels: '5.1', language: 'English' }], subtitleLanguages: ['English', 'French'], posterHasTitle: false },
  'fictional-blue-orbit': { identity: { itemId: 'fictional-blue-orbit', kind: 'movie', title: 'Blue Orbit', year: 2025 }, synopsis: 'An observatory engineer pieces together a message hidden in the changing colors of an artificial moon.', runtimeMinutes: 104, genres: ['Drama', 'Science fiction'], director: 'N. Vela', resolution: { width: 3840, height: 2160 }, videoCodecs: ['HEVC'], hdr: ['HDR10'], audioTracks: [{ codec: 'E-AC-3', channels: '5.1' }] },
  'fictional-signal-stories': { identity: { itemId: 'fictional-signal-stories', kind: 'series', title: 'Signal Stories', year: 2020 }, synopsis: 'Across a network of remote stations, small discoveries change the lives of the people who find them.', genres: ['Drama'], studios: ['Fictional Studio'] },
  'fictional-signal-stories-s1': { identity: { itemId: 'fictional-signal-stories-s1', kind: 'season', title: 'Signal Stories', year: 2020, seasonNumber: 1 }, seasonSynopsis: 'The first year follows three stations as they trace a mysterious transmission.', episodeCount: 8, episodes: [{ number: 1, title: 'First Light' }, { number: 2, title: 'The Relay' }, { number: 3, title: 'Quiet Hours' }], discCount: 2, genres: ['Drama'], subtitleLanguages: ['English'] },
  'fictional-space-collection': { identity: { itemId: 'fictional-space-collection', kind: 'collection', title: 'Space Collection' }, synopsis: 'Three imagined journeys beyond familiar skies, gathered in one personal library collection.' },
  'local-reference': { identity: { itemId: 'local-reference', kind: 'movie', title: 'Local Reference' }, synopsis: 'Local artwork reference for private testing.' }
};
