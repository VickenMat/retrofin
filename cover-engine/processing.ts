import { setImmediate as nextTurn } from 'node:timers/promises';
import type { ArtworkStore } from './store.ts';

export const processingProfiles = { eco: 1, balanced: 2, performance: 4, ultra: 4 } as const;
export type ProcessingProfile = keyof typeof processingProfiles;

export class ProcessingBudget {
  readonly profile: ProcessingProfile;
  readonly workers: number;
  private available: number;
  private deliveries = 0;
  private readonly foregroundWaiters = new Set<() => void>();
  private readonly waiting: Array<{ slots: number; resolve: () => void }> = [];

  constructor(profile: ProcessingProfile = 'eco', workers: number = processingProfiles[profile]) {
    if (!Object.hasOwn(processingProfiles, profile) || !Number.isInteger(workers) || workers < 1 || workers > processingProfiles[profile]) {
      throw new Error('Invalid processing profile or worker count');
    }
    this.profile = profile;
    this.available = this.workers = workers;
  }

  private dispatch() {
    while (this.waiting[0] && this.waiting[0].slots <= this.available) {
      const next = this.waiting.shift()!;
      this.available -= next.slots;
      next.resolve();
    }
  }

  beginDelivery() {
    this.deliveries++;
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      this.deliveries--;
      if (!this.deliveries) for (const finish of this.foregroundWaiters) finish();
    };
  }

  async yieldToDelivery() {
    if (this.profile !== 'eco') return;
    await nextTurn();
    if (!this.deliveries) return;
    // Let the current foreground reads drain. Limit the wait even under
    // continuous browsing so a background job can still complete.
    await new Promise<void>(resolve => {
      const finish = () => {
        clearTimeout(timer);
        this.foregroundWaiters.delete(finish);
        resolve();
      };
      const timer = setTimeout(finish, 12);
      this.foregroundWaiters.add(finish);
    });
  }

  async run<T>(task: () => Promise<T>, exclusive = false): Promise<T> {
    const slots = exclusive ? this.workers : 1;
    await new Promise<void>(resolve => {
      this.waiting.push({ slots, resolve });
      this.dispatch();
    });
    try { return await task(); }
    finally {
      this.available += slots;
      this.dispatch();
    }
  }
}

export function installActivity(store: ArtworkStore) {
  store.db.exec(`CREATE TABLE IF NOT EXISTS processing_settings (id INTEGER PRIMARY KEY CHECK (id=1), paused INTEGER NOT NULL);
    INSERT OR IGNORE INTO processing_settings(id, paused) VALUES(1,0);
    CREATE TABLE IF NOT EXISTS job_activity (
      id TEXT PRIMARY KEY, priority INTEGER NOT NULL DEFAULT 0, started INTEGER, finished INTEGER, updated INTEGER NOT NULL,
      progress INTEGER NOT NULL DEFAULT 0, total INTEGER, cancel_requested INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS activity_revision (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL);
    INSERT OR IGNORE INTO activity_revision VALUES(1,0);
    CREATE TRIGGER IF NOT EXISTS bump_activity_insert AFTER INSERT ON job_activity
      BEGIN UPDATE activity_revision SET revision=revision+1 WHERE id=1; END;
    CREATE TRIGGER IF NOT EXISTS bump_activity_update AFTER UPDATE OF updated ON job_activity
      BEGIN UPDATE activity_revision SET revision=revision+1 WHERE id=1; END;
    CREATE TRIGGER IF NOT EXISTS bump_activity_delete AFTER DELETE ON job_activity
      BEGIN UPDATE activity_revision SET revision=revision+1 WHERE id=1; END;
    CREATE INDEX IF NOT EXISTS job_activity_recent ON job_activity(updated DESC);
    CREATE INDEX IF NOT EXISTS jobs_due ON jobs(status,next_at);
    CREATE INDEX IF NOT EXISTS import_jobs_recent ON import_jobs(updated_at DESC);
    CREATE INDEX IF NOT EXISTS artwork_by_title_kind ON artwork(media_id,kind);
    CREATE INDEX IF NOT EXISTS jobs_media_history ON jobs(media_id,next_at DESC);`);
  for (const [name, declaration] of [['progress', 'INTEGER NOT NULL DEFAULT 0'], ['total', 'INTEGER'],
    ['cancel_requested', 'INTEGER NOT NULL DEFAULT 0']]) {
    if (!store.db.prepare('PRAGMA table_info(job_activity)').all().some(row => row.name === name)) {
      store.db.exec(`ALTER TABLE job_activity ADD COLUMN ${name} ${declaration}`);
    }
  }
  if (!store.db.prepare('PRAGMA table_info(processing_settings)').all().some(row => row.name === 'allow_bulk')) {
    store.db.exec('ALTER TABLE processing_settings ADD COLUMN allow_bulk INTEGER NOT NULL DEFAULT 0');
  }
  for (const [table, running, terminal, now] of [
    ['jobs', "'running'", "'complete','not_found','failed','cancelled'", "CAST(unixepoch('subsec') * 1000 AS INTEGER)"],
    ['import_jobs', "'validating','matching','processing'", "'completed','duplicate','superseded','failed','cancelled','needs_review'", 'NEW.updated_at']
  ] as const) {
    for (const event of ['INSERT', 'UPDATE OF status']) {
      const name = `activity_${table}_${event.split(' ')[0]!.toLowerCase()}`;
      store.db.exec(`CREATE TRIGGER IF NOT EXISTS ${name} AFTER ${event} ON ${table}
        BEGIN
          INSERT INTO job_activity(id,started,finished,updated) VALUES(
            NEW.id, CASE WHEN NEW.status IN (${running}) THEN ${now} END, CASE WHEN NEW.status IN (${terminal}) THEN ${now} END, ${now})
          ON CONFLICT(id) DO UPDATE SET updated=excluded.updated, finished=excluded.finished,
            started=COALESCE(job_activity.started,excluded.started);
        END;`);
    }
  }
}

export function paused(store: ArtworkStore) {
  return Boolean(store.db.prepare('SELECT paused FROM processing_settings WHERE id=1').get()?.paused);
}

export function setPaused(store: ArtworkStore, value: boolean) {
  store.db.prepare('UPDATE processing_settings SET paused=? WHERE id=1').run(Number(value));
}

export function bulkGeneration(store: ArtworkStore, enabled?: boolean): boolean {
  if (enabled !== undefined) store.db.prepare('UPDATE processing_settings SET allow_bulk=? WHERE id=1').run(Number(enabled));
  return Boolean(store.db.prepare('SELECT allow_bulk FROM processing_settings WHERE id=1').get()?.allow_bulk);
}

export function cancellationRequested(store: ArtworkStore, id: string) {
  return Boolean(store.db.prepare('SELECT cancel_requested FROM job_activity WHERE id=?').get(id)?.cancel_requested);
}

export function requestCancellation(store: ArtworkStore, id: string) {
  store.db.prepare(`INSERT INTO job_activity(id,updated,cancel_requested) VALUES(?,?,1)
    ON CONFLICT(id) DO UPDATE SET cancel_requested=1`).run(id, Date.now());
}

export function clearCancellation(store: ArtworkStore, id: string) {
  store.db.prepare('UPDATE job_activity SET cancel_requested=0, progress=0 WHERE id=?').run(id);
}

export function retainJobHistory(store: ArtworkStore) {
  store.db.exec(`SAVEPOINT job_retention;
    DELETE FROM jobs WHERE id IN (SELECT id FROM jobs WHERE status IN ('complete','failed','cancelled','not_found')
      ORDER BY rowid DESC LIMIT -1 OFFSET 10000);
    DELETE FROM import_jobs WHERE id IN (SELECT id FROM import_jobs WHERE status IN ('completed','duplicate','superseded','failed','cancelled')
      ORDER BY updated_at DESC LIMIT -1 OFFSET 10000);
    DELETE FROM generation_requests WHERE NOT EXISTS (SELECT 1 FROM jobs j WHERE j.id=job_id);
    DELETE FROM job_activity WHERE NOT EXISTS (SELECT 1 FROM jobs j WHERE j.id=job_activity.id)
      AND NOT EXISTS (SELECT 1 FROM import_jobs i WHERE i.id=job_activity.id);
    RELEASE job_retention;`);
}
