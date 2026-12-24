import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

// A separate SQLite file keeps the writer lock away from the live artwork database.
// The OS releases the lock on process death, including an ungraceful container restart.
export async function acquireVolumeLease(directory: string) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const lease = new DatabaseSync(join(directory, '.cover-engine-owner.sqlite'));
  try { lease.exec('PRAGMA busy_timeout=0; BEGIN EXCLUSIVE;'); }
  catch (error) {
    lease.close();
    const failure = error as { errcode?: number };
    if (failure.errcode === 5 || failure.errcode === 6) throw new Error('Another Cover Engine process owns this data directory.');
    throw error;
  }
  return () => lease.close();
}
