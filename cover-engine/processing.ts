import type { ArtworkStore } from './store.ts';

export const processingProfiles = { eco: 1, balanced: 2, performance: 4 } as const;
export type ProcessingProfile = keyof typeof processingProfiles;

export class ProcessingBudget {
  readonly profile: ProcessingProfile;
  readonly workers: number;
  private available: number;
  private readonly waiting: Array<() => void> = [];

  constructor(profile: ProcessingProfile = 'eco', workers: number = processingProfiles[profile]) {
    if (!Object.hasOwn(processingProfiles, profile) || !Number.isInteger(workers) || workers < 1 || workers > processingProfiles[profile]) {
      throw new Error('Invalid processing profile or worker count');
    }
    this.profile = profile;
    this.available = this.workers = workers;
  }

  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.available) this.available--;
    else await new Promise<void>(resolve => this.waiting.push(resolve));
    try {
      return await task();
    } finally {
      const next = this.waiting.shift();
      if (next) next();
      else this.available++;
    }
  }
}

export function installActivity(store: ArtworkStore) {
  store.db.exec(`CREATE TABLE IF NOT EXISTS processing_settings (id INTEGER PRIMARY KEY CHECK (id=1), paused INTEGER NOT NULL);
    INSERT OR IGNORE INTO processing_settings VALUES(1,0);
    CREATE TABLE IF NOT EXISTS job_activity (
      id TEXT PRIMARY KEY, priority INTEGER NOT NULL DEFAULT 0, started INTEGER, finished INTEGER, updated INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS job_activity_recent ON job_activity(updated DESC);
    CREATE INDEX IF NOT EXISTS jobs_due ON jobs(status,next_at);
    CREATE INDEX IF NOT EXISTS import_jobs_recent ON import_jobs(updated_at DESC);
    CREATE INDEX IF NOT EXISTS artwork_by_title_kind ON artwork(media_id,kind);`);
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
