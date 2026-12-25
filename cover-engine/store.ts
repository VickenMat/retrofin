import { DatabaseSync, type StatementSync } from 'node:sqlite';
import { constants } from 'node:fs';
import { mkdir, open, realpath, rename, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { resolveSurface, selectionSlot } from './artwork-policy.ts';
import type { ArtworkKind, ArtworkRecord, Crop } from './types.ts';

export class ArtworkStore {
  readonly db: DatabaseSync;
  readonly root: string;
  private readonly derivativeLimit?: number;
  private readonly readDeliveryRevision: StatementSync;
  private readonly readDeliveryRevisions: StatementSync;
  private readonly readHasArtwork: StatementSync;
  private readonly readDefaultPresentation: StatementSync;
  private readonly readEditionPresentation: StatementSync;
  private readonly readTexturePath: StatementSync;
  private readonly readApprovedTexturePath: StatementSync;
  private readonly checkApproval: StatementSync;
  private readonly writing = new Map<string, Promise<string>>();
  constructor(root: string, derivativeLimit?: number) {
    this.derivativeLimit = derivativeLimit;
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
      CREATE TABLE IF NOT EXISTS edition_selections (
        media_id TEXT NOT NULL, edition_id TEXT NOT NULL, kind TEXT NOT NULL, artwork_id TEXT NOT NULL,
        PRIMARY KEY(media_id,edition_id,kind)
      );
      CREATE INDEX IF NOT EXISTS edition_selections_artwork ON edition_selections(artwork_id);
      CREATE INDEX IF NOT EXISTS artwork_history_candidate ON artwork_history(artwork_id);
      CREATE INDEX IF NOT EXISTS artwork_history_media ON artwork_history(media_id,kind,id DESC);`);
    if (!this.db.prepare('PRAGMA table_info(artwork_history)').all().some(row => row.name === 'edition_id')) {
      this.db.exec("ALTER TABLE artwork_history ADD COLUMN edition_id TEXT NOT NULL DEFAULT ''");
    }
    for (const table of ['artwork', 'selections', 'edition_selections', 'artwork_rejected']) {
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
    this.db.exec(`CREATE TABLE IF NOT EXISTS delivery_revision (media_id TEXT PRIMARY KEY, version INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS artwork_content ON artwork(hash,kind);
      CREATE INDEX IF NOT EXISTS jobs_media ON jobs(media_id);`);
    for (const table of ['artwork', 'selections', 'edition_selections', 'jobs']) {
      for (const event of ['INSERT', 'UPDATE', 'DELETE']) {
        const row = event === 'DELETE' ? 'OLD' : 'NEW';
        this.db.exec(`CREATE TRIGGER IF NOT EXISTS delivery_${table}_${event} AFTER ${event} ON ${table}
          BEGIN INSERT INTO delivery_revision VALUES(${row}.media_id,1)
            ON CONFLICT(media_id) DO UPDATE SET version=version+1; END;`);
      }
    }
    this.readDeliveryRevision = this.db.prepare('SELECT version FROM delivery_revision WHERE media_id=?');
    this.readDeliveryRevisions = this.db.prepare('SELECT media_id, version FROM delivery_revision WHERE media_id IN (SELECT value FROM json_each(?))');
    this.readHasArtwork = this.db.prepare('SELECT 1 FROM artwork WHERE media_id=? LIMIT 1');
    this.readDefaultPresentation = this.db.prepare('SELECT a.record FROM selections s JOIN artwork a ON a.id=s.artwork_id WHERE s.media_id=?');
    this.readEditionPresentation = this.db.prepare(`SELECT a.record FROM edition_selections s JOIN artwork a ON a.id=s.artwork_id
      WHERE s.media_id=? AND s.edition_id=?`);
    this.readTexturePath = this.db.prepare('SELECT media_id, record ->> ? AS path, record ->> ? AS bytes FROM artwork WHERE id=?');
    this.readApprovedTexturePath = this.db.prepare(`SELECT media_id, record ->> ? AS path, record ->> ? AS bytes FROM artwork WHERE id=? AND media_id=?
      AND (EXISTS(SELECT 1 FROM selections WHERE artwork_id=artwork.id)
        OR EXISTS(SELECT 1 FROM edition_selections WHERE artwork_id=artwork.id))`);
    this.checkApproval = this.db.prepare(`SELECT 1 FROM selections WHERE artwork_id=?
      UNION ALL SELECT 1 FROM edition_selections WHERE artwork_id=? LIMIT 1`);
    this.db.exec(`CREATE TABLE IF NOT EXISTS cache_files (path TEXT PRIMARY KEY, bytes INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS cache_accounting (id INTEGER PRIMARY KEY CHECK(id=1), bytes INTEGER NOT NULL, seeded INTEGER NOT NULL);
      INSERT OR IGNORE INTO cache_accounting VALUES(1,0,0);
      CREATE TRIGGER IF NOT EXISTS count_cache_insert AFTER INSERT ON cache_files
        BEGIN UPDATE cache_accounting SET bytes=bytes+NEW.bytes WHERE id=1; END;
      CREATE TRIGGER IF NOT EXISTS count_cache_delete AFTER DELETE ON cache_files
        BEGIN UPDATE cache_accounting SET bytes=bytes-OLD.bytes WHERE id=1; END;
      CREATE TRIGGER IF NOT EXISTS count_cache_update AFTER UPDATE ON cache_files
        BEGIN UPDATE cache_accounting SET bytes=bytes+NEW.bytes-OLD.bytes WHERE id=1; END;
      INSERT OR IGNORE INTO cache_files
        SELECT d.value ->> '$.path', d.value ->> '$.bytes' FROM artwork a, json_each(a.record,'$.derivatives') d
        WHERE d.key <> 'original' AND (SELECT seeded FROM cache_accounting WHERE id=1)=0;
      UPDATE cache_accounting SET seeded=1 WHERE id=1 AND seeded=0;`);
  }
  static async open(root: string, derivativeLimit?: number) {
    await mkdir(root, { recursive: true, mode: 0o700 });
    return new ArtworkStore(root, derivativeLimit);
  }
  cacheBytes() { return Number(this.db.prepare('SELECT bytes FROM cache_accounting WHERE id=1').get()?.bytes ?? 0); }
  releaseDerivative(path: string) { this.db.prepare('DELETE FROM cache_files WHERE path=?').run(path); }
  close() { this.db.close(); }
  deliveryRevision(mediaId: string) { return Number(this.readDeliveryRevision.get(mediaId)?.version ?? 0); }
  texturePath(id: string, variant: string, mediaId?: string) {
    const property = '$.derivatives.' + variant;
    const key = property + '.path';
    const length = property + '.bytes';
    return mediaId ? this.readApprovedTexturePath.get(key, length, id, mediaId) : this.readTexturePath.get(key, length, id);
  }
  deliveryRevisions(mediaIds: string[]) {
    return new Map(this.readDeliveryRevisions.all(JSON.stringify(mediaIds)).map(row => [String(row.media_id), Number(row.version)]));
  }
  hasArtwork(mediaId: string) { return Boolean(this.readHasArtwork.get(mediaId)); }
  artworkRevision() { return Number(this.db.prepare('SELECT version FROM artwork_revision WHERE id=1').get()?.version); }
  list(mediaId: string): ArtworkRecord[] {
    return this.db.prepare('SELECT record FROM artwork WHERE media_id=?').all(mediaId).map(row => JSON.parse(String(row.record)) as ArtworkRecord);
  }
  isApproved(artworkId: string) {
    return Boolean(this.checkApproval.get(artworkId, artworkId));
  }
  selected(mediaId: string, kind: string, editionId?: string): ArtworkRecord | undefined {
    const row = editionId
      ? this.db.prepare(`SELECT a.record FROM edition_selections s JOIN artwork a ON a.id=s.artwork_id
        WHERE s.media_id=? AND s.edition_id=? AND s.kind=?`).get(mediaId, editionId, kind)
      : this.db.prepare('SELECT a.record FROM selections s JOIN artwork a ON a.id=s.artwork_id WHERE s.media_id=? AND s.kind=?').get(mediaId, kind);
    return row ? JSON.parse(String(row.record)) as ArtworkRecord : undefined;
  }
  selectedRecords(mediaId: string, editionId?: string) {
    return this.presentationRecords(mediaId, editionId).records;
  }
  presentationRecords(mediaId: string, editionId?: string) {
    const base = this.readDefaultPresentation.all(mediaId);
    const edition = editionId ? this.readEditionPresentation.all(mediaId, editionId) : [];
    const specific = edition.map(row => JSON.parse(String(row.record)) as ArtworkRecord);
    return { records: [...specific, ...base.map(row => JSON.parse(String(row.record)) as ArtworkRecord)],
      edition: new Set(specific.map(record => record.id)) };
  }
  surface(mediaId: string, kind: ArtworkKind, _basicPoster = false, editionId?: string) {
    const { records, edition } = this.presentationRecords(mediaId, editionId);
    return resolveSurface(records, kind, edition);
  }
  select(mediaId: string, artworkId: string, pin = false, editionId?: string, replaceProtected = false) {
    const row = this.db.prepare('SELECT record FROM artwork WHERE id=? AND media_id=?').get(artworkId, mediaId);
    if (!row) throw new Error('Artwork does not belong to media item');
    const record = JSON.parse(String(row.record)) as ArtworkRecord;
    const kind = selectionSlot(record);
    const previous = this.selected(mediaId, kind, editionId);
    const current = editionId || kind !== record.kind ? previous : this.surface(mediaId, record.kind);
    if (current && current.id !== artworkId && (current.pinned || current.authenticity === 'verified_retail') &&
      !(replaceProtected && selectionSlot(current) === kind)) {
      throw new Error('Selected artwork is protected');
    }
    // A savepoint also works inside the watched-import approval transaction.
    this.db.exec('SAVEPOINT choose_artwork');
    try {
      if (previous && previous.id !== artworkId) {
        this.db.prepare('INSERT INTO artwork_history(media_id,kind,artwork_id,replaced_at,edition_id) VALUES(?,?,?,?,?)').run(mediaId, kind, previous.id, Date.now(), editionId ?? '');
      }
      this.db.prepare('DELETE FROM artwork_rejected WHERE artwork_id=?').run(artworkId);
      if (editionId) this.db.prepare(`INSERT INTO edition_selections VALUES(?,?,?,?)
        ON CONFLICT(media_id,edition_id,kind) DO UPDATE SET artwork_id=excluded.artwork_id`).run(mediaId, editionId, kind, artworkId);
      else this.db.prepare('INSERT INTO selections(media_id,kind,artwork_id) VALUES(?,?,?) ON CONFLICT(media_id,kind) DO UPDATE SET artwork_id=excluded.artwork_id').run(mediaId, kind, artworkId);
      if (pin) this.pin(artworkId, true);
      this.db.exec('RELEASE choose_artwork');
    } catch (error) {
      this.db.exec('ROLLBACK TO choose_artwork; RELEASE choose_artwork');
      throw error;
    }
  }
  reject(mediaId: string, artworkId: string) {
    if (this.isApproved(artworkId)) throw new Error('Selected artwork cannot be rejected');
    this.db.prepare('INSERT OR IGNORE INTO artwork_rejected VALUES(?,?)').run(artworkId, Date.now());
    this.db.prepare("UPDATE import_jobs SET status='cancelled', updated_at=? WHERE artwork_id=? AND media_id=? AND status='needs_review'").run(Date.now(), artworkId, mediaId);
  }
  history(mediaId: string, editionId?: string) {
    return this.db.prepare(`SELECT kind,artwork_id AS artworkId,replaced_at AS replacedAt FROM artwork_history
      WHERE media_id=? AND edition_id=? ORDER BY id DESC LIMIT 25`).all(mediaId, editionId ?? '');
  }
  findDuplicate(mediaId: string, hash: string, kind: string) {
    const row = this.db.prepare('SELECT record FROM artwork WHERE media_id=? AND hash=? AND kind=?').get(mediaId, hash, kind);
    return row ? JSON.parse(String(row.record)) as ArtworkRecord : undefined;
  }
  sameContent(hash: string, kind: ArtworkKind): ArtworkRecord[] {
    return this.db.prepare('SELECT record FROM artwork WHERE hash=? AND kind=? LIMIT 8').all(hash, kind)
      .map(row => JSON.parse(String(row.record)) as ArtworkRecord);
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
  objectPath(hash: string, name: string) {
    if (!/^[a-f0-9]{64}$/.test(hash) || !/^[a-z0-9_-]+\.(png|webp|jpg|jpeg|avif|tiff)$/.test(name)) throw new Error('Invalid storage key');
    return join(this.root, 'objects', hash.slice(0, 2), hash, name);
  }
  async putFile(hash: string, name: string, data: Buffer) {
    const key = this.objectPath(hash, name);
    const existing = this.writing.get(key);
    if (existing) return existing;
    const task = this.writeObject(key, hash, name, data).finally(() => this.writing.delete(key));
    this.writing.set(key, task);
    return task;
  }
  private async writeObject(key: string, hash: string, name: string, data: Buffer) {
    const counted = !name.startsWith('original.');
    const before = counted ? this.db.prepare('SELECT bytes FROM cache_files WHERE path=?').get(key)?.bytes : undefined;
    if (counted) {
      const additional = data.length - Number(before ?? 0);
      if (this.derivativeLimit !== undefined && additional > 0 && this.cacheBytes() + additional > this.derivativeLimit) {
        throw new Error('Derivative storage limit reached. Reclaim unused derivatives or increase the configured limit.');
      }
      this.db.prepare('INSERT INTO cache_files VALUES(?,?) ON CONFLICT(path) DO UPDATE SET bytes=excluded.bytes').run(key, data.length);
    }
    try { await this.writeBytes(hash, name, data); }
    catch (error) {
      if (counted) {
        if (before === undefined) this.releaseDerivative(key);
        else this.db.prepare('UPDATE cache_files SET bytes=? WHERE path=?').run(before, key);
      }
      throw error;
    }
    return key;
  }
  private async writeBytes(hash: string, name: string, data: Buffer) {
    const root = await realpath(this.root);
    let dir = root;
    for (const part of ['objects', hash.slice(0, 2), hash]) {
      dir = join(dir, part);
      await mkdir(dir, { recursive: true, mode: 0o700 });
      if (await realpath(dir) !== dir) throw new Error('Invalid storage directory');
    }
    const destination = join(dir, name);
    const temp = join(dir, `.${randomUUID()}.tmp`);
    try {
      await writeFile(temp, data, { flag: 'wx', mode: 0o600 });
      await rename(temp, destination);
    } catch (error) {
      await unlink(temp).catch(() => {});
      throw error;
    }
  }
  async openFile(path: string) {
    const full = resolve(path);
    const objects = join(this.root, 'objects');
    if (!full.startsWith(objects + '/')) throw new Error('Invalid storage path');
    const [canonical, canonicalRoot] = await Promise.all([realpath(full).catch(() => undefined), realpath(this.root)]);
    if (canonical !== join(canonicalRoot, full.slice(this.root.length + 1))) {
      throw new Error('Invalid storage path');
    }
    const handle = await open(full, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
      .catch(() => { throw new Error('Cannot open storage object'); });
    try {
      const info = await handle.stat();
      if (!info.isFile()) throw new Error('Invalid storage object');
      return { handle, size: info.size };
    } catch (error) { await handle.close(); throw error; }
  }
  async readFile(path: string) {
    const { handle } = await this.openFile(path);
    try { return await handle.readFile(); }
    finally { await handle.close(); }
  }
}
