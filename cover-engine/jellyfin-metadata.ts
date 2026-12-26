import { createHash } from 'node:crypto';
import { displayLabel, normalizeDisplayMetadata, type DisplayMetadataV1 } from './display-metadata.ts';
import type { CatalogEntryV1 } from './catalog.ts';
import type { AudioTrack, NormalizedMediaMetadata } from './generation-metadata.ts';
import { itemId, object, strings, type JellyfinItem } from './jellyfin.ts';
import type { MediaKind } from './types.ts';

export interface JellyfinDetails {
  display?: DisplayMetadataV1;
  chapters?: { title: string; startMs: number }[];
  versions?: { id?: string; name?: string; width?: number; height?: number; hdr?: string }[];
  imageTags?: Partial<Record<'Primary' | 'Logo' | 'Thumb' | 'Disc', string>>;
  backdropTags?: string[];
  productionCountries?: string[];
  audioLanguages?: string[];
}

export interface CatalogEpisode {
  itemId: string;
  seasonId: string;
  number?: number;
  title: string;
  synopsis?: string;
}

export type JellyfinRow = { entry: CatalogEntryV1 } | { episode: CatalogEpisode } | { unavailable: true; field: 'Id' | 'LocationType' | 'IsPlaceHolder' | 'SeasonId' | 'IndexNumber' | 'Type'; reason: string };

const kinds: Record<string, MediaKind> = { Movie: 'movie', Series: 'series', Season: 'season', BoxSet: 'collection' };
const clean = (value: unknown, max: number) => typeof value === 'string' && value.trim() ? value.slice(0, max) : undefined;
const integer = (value: unknown, max: number) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= max ? value : undefined;
const objects = (value: unknown, max: number) => Array.isArray(value) ? value.slice(0, max).map(object) : [];
const present = <T>(values: T[]) => values.length ? values : undefined;
const uniq = <T>(items: T[]) => [...new Set(items)];
export function revisionOf(item: JellyfinItem) {
  const etag = clean(item.Etag, 200);
  if (!etag) return '';
  return createHash('sha256').update(JSON.stringify(['ce13', etag, item.Name, item.Type, item.ImageTags, item.SeriesName,
    item.BackdropImageTags, item.ParentPrimaryImageTag, item.SeriesPrimaryImageTag, item.IsPlaceHolder,
    item.LocationType, item.SeriesId, item.SeasonId, item.IndexNumber])).digest('hex');
}

export function normalizeJellyfinItem(item: JellyfinItem): JellyfinRow {
  const id = itemId(item.Id);
  if (!id) return { unavailable: true, field: 'Id', reason: 'invalid_id' };
  if (item.IsPlaceHolder === true) return { unavailable: true, field: 'IsPlaceHolder', reason: 'placeholder' };
  if (item.LocationType === 'Virtual') return { unavailable: true, field: 'LocationType', reason: 'virtual_item' };
  const localized = (item.Type === 'Season' ? clean(item.SeriesName, 300) : undefined) ?? item.Name;
  const display = normalizeDisplayMetadata(localized, item.OriginalTitle, item.ProductionYear, item.PremiereDate, object(item.ProviderIds));
  const { title } = display;
  if (item.Type === 'Episode') {
    const seasonId = itemId(item.SeasonId);
    if (!seasonId) return { unavailable: true, field: 'SeasonId', reason: 'missing_episode_parent' };
    return { episode: { itemId: id, seasonId, number: integer(item.IndexNumber, 10000),
      title: title.slice(0, 200), synopsis: clean(item.Overview, 1000) } };
  }
  const kind = typeof item.Type === 'string' && Object.hasOwn(kinds, item.Type) ? kinds[item.Type] : undefined;
  const seasonNumber = integer(item.IndexNumber, 10000);
  if (!kind) return { unavailable: true, field: 'Type', reason: 'unsupported_item_type' };
  if (kind === 'season' && seasonNumber === undefined) return { unavailable: true, field: 'IndexNumber', reason: 'missing_season_number' };

  const sourceRows = objects(item.MediaSources, 24);
  const streams = objects(item.MediaStreams, 100);
  const allStreams = [...streams, ...sourceRows.flatMap(source => objects(source.MediaStreams, 100))];
  const video = allStreams.filter(stream => stream.Type === 'Video');
  const resolution = [...video, item].map(stream => ({ width: integer(stream.Width, 12000), height: integer(stream.Height, 12000) }))
    .filter((size): size is { width: number; height: number } => Boolean(size.width && size.height)).sort((a, b) => b.height - a.height || b.width - a.width)[0];
  const audioTracks = new Map<string, AudioTrack>();
  for (const stream of allStreams.filter(x => x.Type === 'Audio')) {
    const codec = clean(stream.Codec, 100);
    if (!codec) continue;
    const channels = integer(stream.Channels, 64)?.toString();
    const language = clean(stream.Language, 100);
    audioTracks.set(JSON.stringify([codec, channels, language]), { codec, channels, language });
  }
  const versions = sourceRows.map(source => {
    const v = objects(source.MediaStreams, 100).find(stream => stream.Type === 'Video');
    return { id: itemId(source.Id), name: displayLabel(source.Name)?.slice(0, 200), width: integer(v?.Width, 12000),
      height: integer(v?.Height, 12000), hdr: clean(v?.VideoRangeType, 100) };
  }).filter(version => !!(version.id || version.name || version.height));
  const providerId = (provider: string) => display.providerIds?.find(id => id.provider === provider)?.value;
  const genres = strings(item.Genres);
  const people = objects(item.People, 100);
  const credits = (cast: boolean) => people.filter(person => (person.Type === 'Actor' || person.Type === 'GuestStar') === cast)
    .flatMap(person => { const name = clean(person.Name, 200); return name ? [{ name, role: clean(person.Role, 200) ?? clean(person.Type, 200) }] : []; });
  const runtime = integer(item.RunTimeTicks, 10000 * 600_000_000);
  const tags = object(item.ImageTags);
  const imageTags: NonNullable<JellyfinDetails['imageTags']> = {};
  for (const key of ['Primary', 'Logo', 'Thumb', 'Disc'] as const) {
    const value = clean(tags[key], 200);
    if (value) imageTags[key] = value;
  }
  const chapters = objects(item.Chapters, 200).flatMap(chapter => {
    const start = integer(chapter.StartPositionTicks, Number.MAX_SAFE_INTEGER);
    const title = clean(chapter.Name, 200);
    return start === undefined || !title ? [] : [{ title, startMs: Math.floor(start / 10000) }];
  });
  const backdropTags = Array.isArray(item.BackdropImageTags)
    ? item.BackdropImageTags.slice(0, 6).flatMap(tag => typeof tag === 'string' && tag.length > 0 && tag.length <= 200 ? [tag] : []) : [];
  const productionCountries = strings(item.ProductionLocations, 15);
  const audioLanguages = uniq([...audioTracks.values()].flatMap(track => track.language ? [track.language] : [])).slice(0, 30);
  const meta: NormalizedMediaMetadata = {
    identity: { itemId: id, kind, title, originalTitle: kind === 'season' ? displayLabel(item.Name) : display.originalTitle, year: display.releaseYear,
      seasonNumber: kind === 'season' ? seasonNumber : undefined, productionCountries: present(productionCountries), videoHeight: resolution?.height,
      versionCount: Math.max(versions.length, integer(item.MediaSourceCount, 10_000) ?? 0) || undefined,
      ids: { imdb: providerId('imdb'), tmdb: providerId('tmdb'), tvdb: providerId('tvdb'), wikidata: providerId('wikidata') } },
    synopsis: clean(item.Overview, 4000), tagline: strings(item.Taglines, 1)[0], runtimeMinutes: runtime === undefined ? undefined : Math.round(runtime / 600_000_000),
    genres: present(genres), cast: present(credits(true)), crew: present(credits(false)), director: clean(people.find(x => x.Type === 'Director')?.Name, 200),
    studios: present(objects(item.Studios, 30).flatMap(studio => clean(studio.Name, 200) ?? [])), contentRating: clean(item.OfficialRating, 100),
    resolution, audioTracks: present([...audioTracks.values()].slice(0, 50)),
    videoCodecs: present(uniq(video.flatMap(stream => clean(stream.Codec, 100) ?? [])).slice(0, 30)),
    hdr: present(uniq(video.flatMap(stream => clean(stream.VideoRangeType, 100) ?? []).filter(type => !/^SDR$/i.test(type))).slice(0, 30)),
    subtitleLanguages: present(uniq(allStreams.filter(stream => stream.Type === 'Subtitle').flatMap(stream => clean(stream.Language, 100) ?? [])).slice(0, 30))
  };
  return { entry: { metadata: meta, primaryGenre: genres[0], seriesId: kind === 'season' ? itemId(item.SeriesId) : undefined,
    artwork: { poster: !!imageTags.Primary, seasonPoster: kind === 'season' && !!imageTags.Primary },
    jellyfin: { display, imageTags, backdropTags: present(backdropTags), versions: present(versions), chapters: present(chapters),
      productionCountries: present(productionCountries), audioLanguages: present(audioLanguages) } } };
}
