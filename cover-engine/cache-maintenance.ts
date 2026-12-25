import { lstat, opendir, realpath, unlink } from 'node:fs/promises';
import { basename, join } from 'node:path';
import type { ArtworkStore } from './store.ts';

async function* children(directory: string) {
  if (await realpath(directory) !== directory) throw new Error('Unsafe object directory');
  yield* await opendir(directory);
}

export async function pruneDerivatives(store: ArtworkStore, remove: boolean, retentionHours = 0) {
  const root = await realpath(store.root);
  const objectPath = join(root, 'objects');
  const retained = new Set<string>();
  for (const row of store.db.prepare(`SELECT d.value ->> '$.path' AS path FROM artwork a,
    json_each(a.record,'$.derivatives') d`).iterate()) {
    if (typeof row.path === 'string') retained.add(join(root, row.path.slice(store.root.length + 1)));
  }
  let files = 0;
  let bytes = 0;
  let temporaryFiles = 0;
  let temporaryBytes = 0;
  const now = Date.now();
  const derivative = /^(front|spine|back|disc|interior|wrap|corrected)(?:_\d+)?\.(?:png|webp)$/;
  const temporary = /^\.[\da-f-]{36}\.tmp$/;
  try {
    for await (const prefix of children(objectPath)) {
      if (!prefix.isDirectory() || !/^[a-f0-9]{2}$/.test(prefix.name)) continue;
      const first = join(objectPath, prefix.name);
      for await (const hash of children(first)) {
        if (!hash.isDirectory() || !/^[a-f0-9]{64}$/.test(hash.name) || !hash.name.startsWith(prefix.name)) continue;
        const directory = join(first, hash.name);
        for await (const item of children(directory)) {
          const isTemp = temporary.test(item.name);
          if (!item.isFile() || (!isTemp && !derivative.test(item.name))) continue;
          const path = join(directory, basename(item.name));
          if (retained.has(path)) continue;
          const info = await lstat(path);
          if (!info.isFile() || await realpath(path) !== path) continue;
          const retainMs = (isTemp ? Math.max(24, retentionHours) : retentionHours) * 3_600_000;
          if (retainMs && now - info.mtimeMs < retainMs) continue;
          if (remove) {
            await unlink(path);
            if (!isTemp) store.releaseDerivative(join(store.root, path.slice(root.length + 1)));
          }
          if (isTemp) { temporaryFiles++; temporaryBytes += info.size; }
          else { files++; bytes += info.size; }
        }
      }
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  return { files, bytes, temporaryFiles, temporaryBytes, retentionHours, removed: remove };
}
