import { readdir, readFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import type { Candidate, MediaIdentity } from './types.ts';
import { compareMatches, scoreCandidate } from './matching.ts';
import type { ArtworkStore } from './store.ts';

export interface ArtworkProvider {
  readonly id: string;
  available(): Promise<boolean>;
  search(media: MediaIdentity): Promise<Candidate[]>;
  acquire(candidate: Candidate): Promise<Buffer>;
}
export class LocalProvider implements ArtworkProvider {
  readonly id = 'local';
  readonly directory: string;
  constructor(directory: string) { this.directory = resolve(directory); }
  async available() { try { await readdir(this.directory); return true; } catch { return false; } }
  async search(media: MediaIdentity): Promise<Candidate[]> {
    const entries = await readdir(this.directory, { withFileTypes: true });
    const prefix = media.itemId.replace(/[^a-zA-Z0-9_-]/g, '_') + '--';
    return entries.filter(x => x.isFile() && x.name.startsWith(prefix) && /\.(png|jpe?g|webp|avif|tiff)$/i.test(x.name)).map(x => ({
      id: x.name, provider: this.id, mediaItemId: media.itemId, media: { kind: media.kind, title: media.title, year: media.year, seasonNumber: media.seasonNumber },
      kinds: [x.name.includes('--wrap.') ? 'full_wrap' as const : 'front' as const], authenticity: 'user_supplied' as const
    }));
  }
  async acquire(candidate: Candidate) {
    if (candidate.provider !== this.id || !/^[a-zA-Z0-9_-]+--[a-zA-Z0-9_-]+\.(png|jpe?g|webp|avif|tiff)$/i.test(candidate.id) || extname(candidate.id) === '') throw new Error('Invalid local candidate');
    const path = join(this.directory, candidate.id);
    const { lstat, realpath } = await import('node:fs/promises');
    const canonicalRoot = await realpath(this.directory);
    if (!(await lstat(path)).isFile() || !(await realpath(path)).startsWith(canonicalRoot + '/')) throw new Error('Invalid local file');
    return readFile(path);
  }
}
export class MockProvider implements ArtworkProvider {
  readonly id: string;
  readonly candidates: Candidate[];
  readonly image?: Buffer;
  readonly fail: boolean;
  constructor(id: string, candidates: Candidate[], image?: Buffer, fail = false) { this.id = id; this.candidates = candidates; this.image = image; this.fail = fail; }
  async available() { return !this.fail; }
  async search() { if (this.fail) throw new Error('Mock provider failed'); return this.candidates; }
  async acquire() { if (this.fail || !this.image) throw new Error('Mock acquisition failed'); return this.image; }
}
export async function searchProviders(providers: ArtworkProvider[], media: MediaIdentity, store?: ArtworkStore) {
  const results = await Promise.allSettled(providers.map(async provider => (await provider.available()) ? provider.search(media) : []));
  const candidates = results.flatMap(result => result.status === 'fulfilled' ? result.value : []);
  const ranked = candidates.map(candidate => ({ candidate, match: scoreCandidate(media, candidate) })).sort((a, b) => compareMatches(a.match, b.match));
  for (const result of ranked) if (result.match.action === 'review') store?.review(media.itemId, result.candidate.id, result.match.score, result.match.reason);
  return { ranked, failures: results.filter(x => x.status === 'rejected').length };
}
