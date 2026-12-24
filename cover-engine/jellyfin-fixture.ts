import { createServer } from 'node:http';
import { once } from 'node:events';
import type { JellyfinItem } from './jellyfin.ts';

export const fixtureId = (n: number) => n.toString(16).padStart(32, '0');
export const movieLibrary = fixtureId(11);
export const seriesLibrary = fixtureId(12);
export const collectionLibrary = fixtureId(14);
export const fixtureLiveLibrary = fixtureId(15);
export const hiddenLibrary = fixtureId(13);
export const movieId = fixtureId(101);
export const seriesId = fixtureId(102);
export const seasonId = fixtureId(103);
export const episodeId = fixtureId(104);
export const collectionId = fixtureId(105);
export const hiddenId = fixtureId(106);

export function fixtureItems() {
  return new Map<string, JellyfinItem[]>([
    [movieLibrary, [{
      Id: movieId, Type: 'Movie', Name: 'The Paper Observatory', OriginalTitle: 'Observatory of Paper',
      ProductionYear: 2031, Etag: 'film-v1', Genres: ['Adventure'], Overview: 'An illustrated journey.',
      ImageTags: { Primary: 'primary-v1', Logo: 'logo-v1' }, BackdropImageTags: ['backdrop-v1'],
      ProviderIds: { Imdb: 'tt0000000', Tmdb: '123', Tvdb: '456' }, RunTimeTicks: 5_760_000_0000,
      Chapters: [{ StartPositionTicks: 0, Name: 'Opening' }, { StartPositionTicks: 12_000_000, Name: 'Title' }],
      People: [{ Name: 'Ari Vale', Type: 'Actor', Role: 'Narrator' }, { Name: 'Ria Chen', Type: 'Director' }],
      MediaSources: [{ Id: fixtureId(801), Name: 'Restored UHD', Path: '/fictional-private/media.mkv',
        MediaStreams: [{ Type: 'Video', Width: 3840, Height: 2160, Codec: 'hevc', VideoRangeType: 'HDR10' },
          { Type: 'Audio', Codec: 'aac', Channels: 6, Language: 'eng' }, { Type: 'Subtitle', Language: 'fra' }] },
        { Id: fixtureId(802), Name: 'Standard HD', MediaStreams: [{ Type: 'Video', Width: 1920, Height: 1080, Codec: 'h264' }] }]
    }, { Id: collectionId, Type: 'BoxSet', Name: 'Paper Stories', Etag: 'box-v1', ImageTags: { Primary: 'box-poster' } }]],
    [seriesLibrary, [
      { Id: seriesId, Type: 'Series', Name: 'Signal Archive', Etag: 'show-v1' },
      { Id: seasonId, Type: 'Season', Name: 'Season 1', SeriesId: seriesId, SeriesName: 'Signal Archive', IndexNumber: 1, Etag: 'season-v1' },
      { Id: episodeId, Type: 'Episode', Name: 'A Station Opens', SeasonId: seasonId, IndexNumber: 1, Etag: 'episode-v1' }
    ]],
    [collectionLibrary, [{ Id: collectionId, Type: 'BoxSet', Name: 'Paper Stories', Etag: 'box-v1', ImageTags: { Primary: 'box-poster' } }]],
    [hiddenLibrary, [{ Id: hiddenId, Type: 'Movie', Name: 'Inaccessible Fixture', Etag: 'hidden-v1' }]]
  ]);
}

export async function startJellyfinFixture(items = fixtureItems(), options: { indexed?: boolean } = {}) {
  const state = {
    libraries: [movieLibrary, seriesLibrary], auth: true, admin: false, disabled: false, version: '12.1.0', principal: fixtureId(2),
    failStatus: 0, failCount: 0, delayMs: 0, viewsCount: 0, listRequests: 0, detailRequests: 0,
    truncatedInventory: 0, wrongInventoryOffset: false,
    poster: undefined as Buffer | undefined, images: new Map<string, Buffer>(), imageRequests: 0, unauthorizedQueries: 0, loginRequests: 0
  };
  const index = new Map<string, { source: JellyfinItem[]; length: number; rows: JellyfinItem[]; ids: Map<string, JellyfinItem> }>();
  function inventory(parent: string, types?: string[]) {
    const source = items.get(parent) ?? [];
    const key = `${parent}:${types?.join(',') ?? ''}`;
    const prior = options.indexed ? index.get(key) : undefined;
    if (prior?.source === source && prior.length === source.length) return prior;
    const rows = types ? source.filter(row => types.includes(String(row.Type))) : source;
    const result = { source, length: source.length, rows, ids: new Map(options.indexed ? rows.map(row => [String(row.Id), row]) : []) };
    if (options.indexed) index.set(key, result);
    return result;
  }
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const path = url.pathname.replace(/^\/jellyfin\//, '/');
    const send = (status: number, payload: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(payload));
    };
    if (path === '/System/Info/Public') return send(200, { Id: fixtureId(1), Version: state.version, ProductName: 'Jellyfin Server', ServerName: 'Fictional Media Lab' });
    if (path === '/Users/AuthenticateByName' && req.method === 'POST') {
      state.loginRequests++;
      const buffers: Buffer[] = [];
      for await (const chunk of req) buffers.push(chunk);
      const input = JSON.parse(Buffer.concat(buffers).toString());
      return state.auth && input.Username === 'ce-fixture' && input.Pw === 'fixture-only'
        ? send(200, { AccessToken: 'fixture-user-token' }) : send(401, { error: 'Do not return this payload' });
    }
    if (!state.auth || !req.headers.authorization?.includes('Token="fixture-user-token"')) return send(401, {});
    if (req.method !== 'GET') return send(405, {});
    if (path === '/Users/Me') return send(200, { Id: state.principal, Policy: { IsAdministrator: state.admin, IsDisabled: state.disabled } });
    const image = path.match(/^\/Items\/([a-f0-9]+)\/Images\/(Primary|Logo|Backdrop|Thumb|Disc)(?:\/(\d+))?$/);
    if (image) {
      state.imageRequests++;
      const data = state.images.get(`${image[2]}:${image[3] ?? 0}`) ?? (image[2] === 'Primary' ? state.poster : undefined);
      if (!data || !state.libraries.some(library => items.get(library)?.some(row => row.Id === image[1]))) return send(404, {});
      res.writeHead(200, { 'content-type': 'image/png' });
      return res.end(data);
    }
    if (url.searchParams.get('userId') !== state.principal) { state.unauthorizedQueries++; return send(403, {}); }
    if (path === '/UserViews') {
      state.viewsCount++;
      return send(200, { Items: state.libraries.map(id => ({ Id: id, Name: id === movieLibrary ? 'Movies' : id === collectionLibrary ? 'Collections' : id === fixtureLiveLibrary ? 'Live TV' : 'Television',
        CollectionType: id === movieLibrary ? 'movies' : id === collectionLibrary ? 'unknown' : id === fixtureLiveLibrary ? 'livetv' : 'tvshows' })) });
    }
    if (path !== '/Items') { state.imageRequests++; return send(404, {}); }
    const parent = url.searchParams.get('parentId') ?? '';
    if (!state.libraries.includes(parent)) { state.unauthorizedQueries++; return send(403, {}); }
    const requested = url.searchParams.get('ids')?.split(',');
    if (requested) state.detailRequests++;
    else state.listRequests++;
    if (state.delayMs) await new Promise(resolve => setTimeout(resolve, state.delayMs));
    if (state.failCount > 0) { state.failCount--; return send(state.failStatus, {}); }
    const { rows, ids } = inventory(parent, url.searchParams.get('includeItemTypes')?.split(','));
    const detail = url.searchParams.get('fields')?.includes('MediaSources');
    const subset = requested ? (options.indexed ? requested.flatMap(id => {
      const match = ids.get(id);
      return match ? [match] : [];
    }) : rows.filter(row => requested.includes(String(row.Id)))) : rows;
    const start = Number(url.searchParams.get('startIndex') ?? 0);
    const limit = Number(url.searchParams.get('limit') ?? 200);
    if (!requested && limit > 1 && start > 0 && state.truncatedInventory > 0) {
      state.truncatedInventory--;
      res.writeHead(200, { 'content-type': 'application/json', 'content-length': '1000' });
      res.write('{"Items":[');
      setTimeout(() => res.destroy(), 20).unref();
      return;
    }
    const result = subset.slice(start, start + limit).map(item => detail ? item : ({
      Id: item.Id, Name: item.Name, Type: item.Type, Etag: item.Etag, ImageTags: item.ImageTags,
      BackdropImageTags: item.BackdropImageTags, IndexNumber: item.IndexNumber, SeriesId: item.SeriesId, SeriesName: item.SeriesName,
      ParentPrimaryImageTag: item.ParentPrimaryImageTag, SeriesPrimaryImageTag: item.SeriesPrimaryImageTag,
      SeasonId: item.SeasonId, LocationType: item.LocationType, IsPlaceHolder: item.IsPlaceHolder
    }));
    return send(200, { Items: result, StartIndex: state.wrongInventoryOffset && start > 0 ? 0 : start, TotalRecordCount: subset.length });
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Fixture failed to bind');
  return { state, items, url: `http://127.0.0.1:${addr.port}/jellyfin`,
    close: () => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())) };
}
