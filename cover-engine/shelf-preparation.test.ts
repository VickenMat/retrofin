import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setImmediate as nextTurn } from 'node:timers/promises';
import sharp from 'sharp';
import { ArtworkStore } from './store.ts';
import { fixtureCatalog } from './catalog.ts';
import { importArtwork } from './processor.ts';
import { ProcessingBudget } from './processing.ts';
import { ShelfPreparation } from './shelf-preparation.ts';

test('approved shelf preparation is resumable, cancellable and never changes selection or originals', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ce18-shelf-'));
  const store = await ArtworkStore.open(root);
  const budget = new ProcessingBudget();
  let prep = new ShelfPreparation(store, fixtureCatalog, budget);
  const movie = 'fictional-copper-planet';
  try {
    const source = await sharp({ create: { width: 550, height: 800, channels: 3, background: '#375158' } }).png().toBuffer();
    const front = await importArtwork(store, { mediaItemId: movie, kind: 'front', data: source });
    store.select(movie, front.id, true);
    store.db.prepare("UPDATE artwork SET record=json_remove(record,'$.derivatives.front_400') WHERE id=?").run(front.id);
    const missing = () => prep.inspect(movie).then(row => row.surfaces[0]?.status);
    assert.equal(await missing(), 'missing_derivative');

    let release!: () => void;
    const occupied = budget.run(() => new Promise<void>(resolve => { release = resolve; }));
    await nextTurn();
    assert.equal(prep.start([movie]), true);
    assert.equal(prep.control('pause'), true);
    assert.equal(prep.status().state, 'paused');
    assert.equal(prep.start([movie]), false);
    assert.equal(prep.control('cancel'), true);
    release();
    await occupied;
    await nextTurn();
    assert.equal(prep.status().state, 'cancelled');
    assert.equal(await missing(), 'missing_derivative');
    assert.equal(prep.start([movie]), true);
    assert.equal(prep.control('pause'), true);
    await prep.close();
    prep = new ShelfPreparation(store, fixtureCatalog, budget);
    assert.equal(prep.status().state, 'paused');
    assert.equal(prep.control('resume'), true);
    for (let n = 0; prep.status().state === 'running'; n++) {
      assert.ok(n < 500, 'shelf job did not complete');
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    assert.equal(prep.status().results[0]?.front, 'prepared');
    const selected = store.selected(movie, 'front')!;
    assert.equal(selected.id, front.id);
    assert.equal(selected.pinned, true);
    assert.deepEqual(await store.readFile(selected.derivatives.original.path), source);
    assert.equal(selected.derivatives.front_1280!.path, front.derivatives.front_1280!.path);
    assert.equal(selected.derivatives.front_400!.height, 400);
    assert.equal(await missing(), 'ready');
    assert.ok(prep.status().lastSuccessfulAt);
  } finally { await prep.close(); store.close(); await rm(root, { recursive: true, force: true }); }
});
