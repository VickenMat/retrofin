import { randomUUID } from 'node:crypto';
import { cancellationRequested } from './processing.ts';
import type { ArtworkStore } from './store.ts';

export type JobStatus = 'queued' | 'running' | 'retry' | 'complete' | 'failed' | 'cancelled' | 'not_found';
export interface Job { id: string; media_id: string; status: JobStatus; attempts: number; next_at: number; error: string | null }
export class JobQueue {
  readonly store: ArtworkStore;
  readonly maxAttempts: number;
  readonly backoffMs: number;
  constructor(store: ArtworkStore, maxAttempts = 3, backoffMs = 1000) {
    this.store = store; this.maxAttempts = maxAttempts; this.backoffMs = backoffMs;
    if (maxAttempts < 1 || backoffMs < 1) throw new Error('Invalid queue configuration');
    // Recover work interrupted by process exit.
    store.db.prepare("UPDATE jobs SET status='retry' WHERE status='running'").run();
  }
  enqueue(mediaId: string, force = false) {
    if (!mediaId) throw new Error('Missing media ID');
    const old = this.store.db.prepare("SELECT * FROM jobs WHERE media_id=? AND status IN ('queued','running','retry')").get(mediaId) as Job | undefined;
    if (old) return old;
    const recent = this.store.db.prepare("SELECT * FROM jobs WHERE media_id=? AND status IN ('complete','not_found') ORDER BY next_at DESC LIMIT 1").get(mediaId) as Job | undefined;
    if (recent && !force && recent.next_at > Date.now()) return recent;
    const id = randomUUID();
    this.store.db.prepare("INSERT INTO jobs VALUES(?,?,'queued',0,?,NULL)").run(id, mediaId, Date.now());
    return this.get(id)!;
  }
  get(id: string) { return this.store.db.prepare('SELECT * FROM jobs WHERE id=?').get(id) as Job | undefined; }
  cancel(id: string) { this.store.db.prepare("UPDATE jobs SET status='cancelled' WHERE id=? AND status IN ('queued','retry')").run(id); }
  claim(now = Date.now(), scope?: 'generation') {
    const filter = scope === 'generation' ? ' AND id IN (SELECT job_id FROM generation_requests)' : '';
    const activities = scope === 'generation' && this.hasActivity();
    if (activities && this.store.db.prepare('SELECT paused FROM processing_settings WHERE id=1').get()?.paused) return undefined;
    const priority = activities ? 'COALESCE((SELECT priority FROM job_activity WHERE id=jobs.id),0) DESC, ' : '';
    const row = this.store.db.prepare("SELECT * FROM jobs WHERE status IN ('queued','retry') AND next_at<=?" + filter + " ORDER BY " + priority + "next_at LIMIT 1").get(now) as Job | undefined;
    if (!row) return undefined;
    this.store.db.prepare("UPDATE jobs SET status='running',attempts=attempts+1 WHERE id=?").run(row.id);
    return this.get(row.id);
  }
  finish(id: string, found: boolean, negativeTtlMs = 86_400_000) {
    this.store.db.prepare('UPDATE jobs SET status=?,next_at=?,error=NULL WHERE id=? AND status=\'running\'').run(found ? 'complete' : 'not_found', Date.now() + negativeTtlMs, id);
  }
  fail(id: string, error: unknown) {
    const job = this.get(id);
    if (!job || job.status !== 'running') return;
    const status = job.attempts >= this.maxAttempts ? 'failed' : 'retry';
    const next = Date.now() + Math.min(3_600_000, this.backoffMs * 2 ** (job.attempts - 1));
    this.store.db.prepare('UPDATE jobs SET status=?,next_at=?,error=? WHERE id=?').run(status, next, String(error).slice(0, 500), id);
  }
  private hasActivity() { return this.store.db.prepare("SELECT 1 FROM sqlite_master WHERE name='job_activity'").get(); }
  private finishCancellation(id: string) { this.store.db.prepare("UPDATE jobs SET status='cancelled',error=NULL WHERE id=? AND status='running'").run(id); }
  async run(worker: (job: Job) => Promise<boolean>, concurrency = 1, signal?: AbortSignal, scope?: 'generation') {
    if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 8) throw new Error('Invalid concurrency');
    const loop = async () => {
      while (!signal?.aborted) {
        const job = this.claim(Date.now(), scope);
        if (!job) break;
        try {
          const found = await worker(job);
          if (scope === 'generation' && this.hasActivity() && cancellationRequested(this.store, job.id)) this.finishCancellation(job.id);
          else this.finish(job.id, found);
        } catch (error) {
          if (scope === 'generation' && this.hasActivity() && cancellationRequested(this.store, job.id)) this.finishCancellation(job.id);
          else this.fail(job.id, error);
        }
      }
    };
    await Promise.all(Array.from({ length: concurrency }, loop));
  }
}
