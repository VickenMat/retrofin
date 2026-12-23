import { DatabaseSync } from 'node:sqlite';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { ArtworkRecord, Crop } from './types.ts';

export class ArtworkStore {
  readonly db: DatabaseSync;
  readonly root: string;
  constructor(root: string) {
    this.root = resolve(root);
    this.db = new DatabaseSync(join(this.root, 'cover.sqlite'));
    this.db.exec(`PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS artwork (id TEXT PRIMARY KEY, media_id TEXT NOT NULL, hash TEXT NOT NULL, kind TEXT NOT NULL, pinned INTEGER NOT NULL, record TEXT NOT NULL, UNIQUE(media_id, hash, kind));
      CREATE INDEX IF NOT EXISTS artwork_media ON artwork(media_id);
      CREATE TABLE IF NOT EXISTS selections (media_id TEXT NOT NULL, kind TEXT NOT NULL, artwork_id TEXT NOT NULL, PRIMARY KEY(media_id,kind));
      CREATE TABLE IF NOT EXISTS reviews (media_id TEXT NOT NULL, candidate_id TEXT NOT NULL, score REAL NOT NULL, reason TEXT NOT NULL, PRIMARY KEY(media_id,candidate_id));
      CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, media_id TEXT NOT NULL, status TEXT NOT NULL, attempts INTEGER NOT NULL, next_at INTEGER NOT NULL, error TEXT, UNIQUE(media_id,status));`);
    if (!this.db.prepare('PRAGMA table_info(selections)').all().some(row => row.name === 'kind')) {
      this.db.exec(`BEGIN;
        ALTER TABLE selections RENAME TO selections_legacy;
        CREATE TABLE selections (media_id TEXT NOT NULL, kind TEXT NOT NULL, artwork_id TEXT NOT NULL, PRIMARY KEY(media_id,kind));
        INSERT INTO selections(media_id,kind,artwork_id) SELECT s.media_id,a.kind,s.artwork_id FROM selections_legacy s JOIN artwork a ON a.id=s.artwork_id;
        DROP TABLE selections_legacy;
        COMMIT;`);
    }
    this.db.exec(`CREATE INDEX IF NOT EXISTS selections_artwork ON selections(artwork_id);
      CREATE TABLE IF NOT EXISTS artwork_revision (id INTEGER PRIMARY KEY CHECK (id=1), version INTEGER NOT NULL);
      INSERT OR IGNORE INTO artwork_revision VALUES(1,0);
      CREATE TABLE IF NOT EXISTS artwork_rejected (artwork_id TEXT PRIMARY KEY, rejected_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS artwork_history (
        id INTEGER PRIMARY KEY, media_id TEXT NOT NULL, kind TEXT NOT NULL,
        artwork_id TEXT NOT NULL, replaced_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS artwork_history_media ON artwork_history(media_id,kind,id DESC);`);
    for (const table of ['artwork', 'selections', 'artwork_rejected']) {
      for (const event of ['INSERT', 'UPDATE', 'DELETE']) {
        this.db.exec(`CREATE TRIGGER IF NOT EXISTS revision_${table}_${event} AFTER ${event} ON ${table}
          BEGIN UPDATE artwork_revision SET version=version+1 WHERE id=1; END;`);
      }
    }
    if (String(this.db.prepare("SELECT sql FROM sqlite_master WHERE name='jobs'").get()?.sql).includes('UNIQUE(media_id,status)')) {
      this.db.exec(`BEGIN;
        ALTER TABLE jobs RENAME TO jobs_legacy;
        CREATE TABLE jobs (id TEXT PRIMARY KEY, media_id TEXT NOT NULL, status TEXT NOT NULL, attempts INTEGER NOT NULL, next_at INTEGER NOT NULL, error TEXT);
        INSERT INTO jobs SELECT * FROM jobs_legacy;
        DROP TABLE jobs_legacy;
        COMMIT;`);
    }
    this.db.exec("CREATE UNIQUE INDEX IF NOT EXISTS jobs_active ON jobs(media_id) WHERE status IN ('queued','running','retry')");
  }
  static async open(root: string) { await mkdir(root, { recursive: true, mode: 0o700 }); return new ArtworkStore(root); }
  close() { this.db.close(); }
  artworkRevision() { return Number(this.db.prepare('SELECT version FROM artwork_revision WHERE id=1').get()?.version); }
  list(mediaId: string): ArtworkRecord[] {
    return this.db.prepare('SELECT record FROM artwork WHERE media_id=?').all(mediaId).map(row => JSON.parse(String(row.record)) as ArtworkRecord);
  }
  selected(mediaId: string, kind: string): ArtworkRecord | undefined {
    const row = this.db.prepare('SELECT a.record FROM selections s JOIN artwork a ON a.id=s.artwork_id WHERE s.media_id=? AND s.kind=?').get(mediaId, kind);
    return row ? JSON.parse(String(row.record)) as ArtworkRecord : undefined;
  }
  surface(mediaId: string, kind: string, basicPoster = false): ArtworkRecord | undefined {
    const direct = this.selected(mediaId, kind);
    const wrap = ['front', 'back', 'spine'].includes(kind) ? this.selected(mediaId, 'full_wrap') : undefined;
    const rank = (record?: ArtworkRecord) => {
      if (!record) return 5;
      if (record.pinned) return 0;
      if (record.authenticity === 'verified_retail') return 1;
      return record.authenticity === 'generated' ? 4 : 2;
    };
    const chosen = rank(direct) <= rank(wrap) ? direct : wrap;
    if (kind === 'front' && basicPoster && rank(chosen) === 4) return undefined;
    return chosen;
  }
  select(mediaId: string, artworkId: string, pin = false) {
    const row = this.db.prepare('SELECT record FROM artwork WHERE id=? AND media_id=?').get(artworkId, mediaId);
    if (!row) throw new Error('Artwork does not belong to media item');
    const { kind } = JSON.parse(String(row.record)) as ArtworkRecord;
    const current = this.surface(mediaId, kind);
    if (current && current.id !== artworkId && (current.pinned || current.authenticity === 'verified_retail')) {
      throw new Error('Selected artwork is protected');
    }
    const previous = this.selected(mediaId, kind);
    // A savepoint also works inside the watched-import approval transaction.
    this.db.exec('SAVEPOINT choose_artwork');
    try {
      if (previous && previous.id !== artworkId) {
        this.db.prepare('INSERT INTO artwork_history(media_id,kind,artwork_id,replaced_at) VALUES(?,?,?,?)').run(mediaId, kind, previous.id, Date.now());
      }
      this.db.prepare('DELETE FROM artwork_rejected WHERE artwork_id=?').run(artworkId);
      this.db.prepare('INSERT INTO selections(media_id,kind,artwork_id) VALUES(?,?,?) ON CONFLICT(media_id,kind) DO UPDATE SET artwork_id=excluded.artwork_id').run(mediaId, kind, artworkId);
      if (pin) this.pin(artworkId, true);
      this.db.exec('RELEASE choose_artwork');
    } catch (error) {
      this.db.exec('ROLLBACK TO choose_artwork; RELEASE choose_artwork');
      throw error;
    }
  }
  reject(mediaId: string, artworkId: string) {
    if (this.db.prepare('SELECT 1 FROM selections WHERE artwork_id=?').get(artworkId)) throw new Error('Selected artwork cannot be rejected');
    this.db.prepare('INSERT OR IGNORE INTO artwork_rejected VALUES(?,?)').run(artworkId, Date.now());
    this.db.prepare("UPDATE import_jobs SET status='cancelled', updated_at=? WHERE artwork_id=? AND media_id=? AND status='needs_review'").run(Date.now(), artworkId, mediaId);
  }
  history(mediaId: string) {
    return this.db.prepare('SELECT kind,artwork_id AS artworkId,replaced_at AS replacedAt FROM artwork_history WHERE media_id=? ORDER BY id DESC LIMIT 25').all(mediaId);
  }
  findDuplicate(mediaId: string, hash: string, kind: string) {
    const row = this.db.prepare('SELECT record FROM artwork WHERE media_id=? AND hash=? AND kind=?').get(mediaId, hash, kind);
    return row ? JSON.parse(String(row.record)) as ArtworkRecord : undefined;
  }
  save(record: ArtworkRecord) {
    this.db.prepare('INSERT INTO artwork(id,media_id,hash,kind,pinned,record) VALUES(?,?,?,?,?,?)').run(record.id, record.mediaItemId, record.hash, record.kind, Number(record.pinned), JSON.stringify(record));
  }
  updateCrop(id: string, crop: Crop) {
    const row = this.db.prepare('SELECT record FROM artwork WHERE id=?').get(id);
    if (!row) throw new Error('Artwork not found');
    const record = JSON.parse(String(row.record)) as ArtworkRecord;
    record.crop = crop;
    record.cropConfidence = 1;
    this.db.prepare('UPDATE artwork SET record=? WHERE id=?').run(JSON.stringify(record), id);
    return record;
  }
  pin(id: string, pinned: boolean) {
    const row = this.db.prepare('SELECT record FROM artwork WHERE id=?').get(id);
    if (!row) throw new Error('Artwork not found');
    const record = JSON.parse(String(row.record)) as ArtworkRecord;
    record.pinned = pinned;
    this.db.prepare('UPDATE artwork SET pinned=?,record=? WHERE id=?').run(Number(pinned), JSON.stringify(record), id);
  }
  review(mediaId: string, candidateId: string, score: number, reason: string) {
    this.db.prepare('INSERT OR REPLACE INTO reviews VALUES(?,?,?,?)').run(mediaId, candidateId, score, reason);
  }
  reviews(mediaId: string) { return this.db.prepare('SELECT * FROM reviews WHERE media_id=?').all(mediaId); }
  async putFile(hash: string, name: string, data: Buffer) {
    if (!/^[a-f0-9]{64}$/.test(hash) || !/^[a-z0-9_-]+\.(png|webp|jpg|jpeg|avif|tiff)$/.test(name)) throw new Error('Invalid storage key');
    const dir = join(this.root, 'objects', hash.slice(0, 2), hash);
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const destination = join(dir, name);
    const temp = join(dir, `.${randomUUID()}.tmp`);
    await writeFile(temp, data, { flag: 'wx', mode: 0o600 });
    await rename(temp, destination);
    return destination;
  }
  async readFile(path: string) {
    const full = resolve(path);
    if (!full.startsWith(join(this.root, 'objects') + '/')) throw new Error('Invalid storage path');
    return readFile(full);
  }
}
