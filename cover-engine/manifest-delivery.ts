import { createHash } from 'node:crypto';

export function manifestResponse(value: unknown) {
  const body = JSON.stringify(value);
  const etag = `"${createHash('sha256').update(body).digest('base64url')}"`;
  return { body, etag };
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

  get(key: string, version: string, build: () => unknown): ManifestResponse {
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
    const bytes = Buffer.byteLength(response.body);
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
