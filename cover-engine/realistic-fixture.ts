import type { JellyfinItem } from './jellyfin.ts';
import { collectionLibrary, fixtureId, hiddenLibrary, movieLibrary, seriesLibrary } from './jellyfin-fixture.ts';

export const firstMovie = fixtureId(50000);
export const firstSeries = fixtureId(2000);
export const firstSeason = fixtureId(10000);
export const firstEpisode = fixtureId(200000);
export const firstCollection = fixtureId(4000);
export const liveLibrary = fixtureId(15);
export const restrictedMovie = fixtureId(990000);
export const restorableEdition = fixtureId(9000);

function film(index: number, type = 'Movie') {
  return {
    Id: fixtureId(50000 + index), Type: type, Name: `Fictional ${type} ${index}`, Etag: 'fixture-v1',
    ProductionYear: 1985 + index % 40, Genres: [index % 2 ? 'Science fiction' : 'Drama'],
    ImageTags: index % 4 ? { Primary: 'fictional-poster-v1' } : {},
    Overview: 'Fictional catalog metadata for testing and benchmarks.',
    ...(type === 'Movie' ? {
      MediaStreams: [{ Type: 'Video', Codec: 'hevc', Width: 3840, Height: index % 3 ? 1080 : 2160 },
        { Type: 'Audio', Codec: 'aac', Channels: 6, Language: 'eng' }]
    } : {})
  };
}

export function realisticFixture(size: 'realistic' | number) {
  const movies: JellyfinItem[] = [];
  const tv: JellyfinItem[] = [];
  const collections: JellyfinItem[] = [];
  if (size === 'realistic') {
    for (let i = 0; i < 774; i++) movies.push(film(i));
    movies[0]!.ProviderIds = { Imdb: 'tt9000000' };
    movies[0]!.MediaSources = [{ Id: restorableEdition, Name: 'Library cut' }, { Id: fixtureId(9001), Name: 'Alternate cut' }];
    movies[1]!.ProviderIds = { Imdb: 'tt9000000' };
    for (let i = 0; i < 193; i++) {
      const id = fixtureId(2000 + i);
      tv.push({ Id: id, Type: 'Series', Name: `Fictional series ${i}`, Etag: 'fixture-v1' });
      for (let season = 0; season < 5; season++) tv.push({ Id: fixtureId(10000 + i * 5 + season), Type: 'Season',
        Name: `Season ${season + 1}`, SeriesName: `Fictional series ${i}`, SeriesId: id, IndexNumber: season + 1, Etag: 'fixture-v1' });
    }
    for (let i = 0; i < 9942; i++) tv.push({ Id: fixtureId(200000 + i), Type: 'Episode', Name: `Fictional episode ${i}`,
      SeasonId: fixtureId(10000 + i % 965), IndexNumber: Math.floor(i / 965) + 1, Etag: 'fixture-v1' });
    for (let i = 0; i < 106; i++) collections.push({ Id: fixtureId(4000 + i), Type: 'BoxSet', Name: `Fictional collection ${i}`, Etag: 'fixture-v1' });
  } else {
    for (let i = 0; i < size; i++) {
      const type = i % 10 === 0 ? 'BoxSet' : i % 5 === 1 ? 'Series' : i % 5 === 2 ? 'Season' : 'Movie';
      const row = film(i, type);
      if (type === 'Season') {
        tv.push({ ...row, IndexNumber: 1, SeriesId: fixtureId(49999 + i) });
        tv.push({ Id: fixtureId(200000 + i), SeasonId: row.Id, Type: 'Episode', Name: 'Fictional episode', IndexNumber: 1, Etag: 'e1' });
      } else (type === 'Series' ? tv : movies).push(row);
    }
  }
  const items = new Map<string, JellyfinItem[]>([[movieLibrary, movies], [seriesLibrary, tv], [collectionLibrary, collections], [
    hiddenLibrary, [{ Id: restrictedMovie, Type: 'Movie', Name: 'Fictional restricted title', Etag: 'fixture-v1' }]
  ], [liveLibrary, [{ Id: fixtureId(980000), Type: 'TvChannel', Name: 'Fictional live channel', Etag: 'fixture-v1' }]]]);
  const libraries = size === 'realistic' ? [movieLibrary, seriesLibrary, collectionLibrary] : [movieLibrary, seriesLibrary];
  return { items, libraries, movies, inventory: movies.length + tv.length + collections.length };
}
