import { createHash } from 'node:crypto';
import type { ArtworkManifest } from './manifest.ts';

export function manifestResponse(value: ArtworkManifest) {
  const body = JSON.stringify(value);
  const etag = `"${createHash('sha256').update(body).digest('base64url')}"`;
  // A ready shelf receipt shares the v1 validator. Cache its JSON so a warm
  // batch does not parse a v1 body or serialize the same texture fields again.
  const receipt = value.profile === 'shelf' || value.profile === 'hover'
    ? JSON.stringify({ mediaId: value.mediaId, editionId: value.editionId, etag, state: 'ready', revision: value.revision,
      front: value.textures.front, spine: value.textures.spine,
      readiness: { front: value.readiness?.front, spine: value.readiness?.spine } })
    : undefined;
  return { body, etag, receipt };
}

type ManifestResponse = ReturnType<typeof manifestResponse>;
const maxEntries = 1024;
const maxBytes = 4 * 1024 * 1024;

// Only the redacted viewer representation enters this server-side cache.
// The caller still validates the item grant, catalog membership and edition.
export class ViewerManifests {
  private readonly entries = new Map<string, { version: string; response: ManifestResponse; bytes: number }>();
  private bytes = 0;
  private hits = 0;
  private misses = 0;

  get(key: string, version: string, build: () => ArtworkManifest): ManifestResponse {
    const cached = this.entries.get(key);
    if (cached) {
      this.entries.delete(key);
      if (cached.version === version) {
        this.hits++;
        this.entries.set(key, cached);
        return cached.response;
      }
      this.bytes -= cached.bytes;
    }
    this.misses++;
    const response = manifestResponse(build());
    const bytes = Buffer.byteLength(response.body) + Buffer.byteLength(response.receipt ?? '');
    if (bytes > maxBytes) return response;
    this.entries.set(key, { version, response, bytes });
    this.bytes += bytes;
    for (const [oldest, entry] of this.entries) {
      if (this.entries.size <= maxEntries && this.bytes <= maxBytes) break;
      this.entries.delete(oldest);
      this.bytes -= entry.bytes;
    }
    return response;
  }

  stats() { return { hits: this.hits, misses: this.misses, entries: this.entries.size, bytes: this.bytes }; }
}
