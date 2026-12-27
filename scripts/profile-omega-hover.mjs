import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {appendFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {chromium} from '@playwright/test';
import {loginNativeFixture} from './native-review-login.mjs';

const origin = 'http://127.0.0.1:5186';
const output = process.env.RETROFIN_OMEGA_EVIDENCE ?? 'test-artifacts/live-omega/private/hover';
const fixtures = await fetch(origin + '/System/Info/Public', {redirect: 'error', signal: AbortSignal.timeout(8000)}).then(response => response.json());
assert.equal(fixtures.ServerName, process.env.RETROFIN_XI_FIXTURE_SERVER);
const count = Number(process.env.RETROFIN_OMEGA_SAMPLES ?? 30);
assert.ok(Number.isInteger(count) && count > 0);
const load = (version, file) => readFile('dist/retrofin-css/v1.0.0-' + version + '/' + file + '.min.css', 'utf8');
const rc2 = await load('rc.2', 'video-store');
const rc3 = await load('rc.3', 'video-store');
const face = '#moviesPage .cardScalable';
const direct = face + '{transform:translateY(calc(-1 * var(--rf-rise)))!important} #moviesPage .card:not(:hover,:focus-within) .cardScalable{transform:none!important}';
const variants = {
  stock: '',
  rc2,
  'rc2-direct': rc2 + direct,
  'rc3-balanced': rc3,
  'rc3-performance': rc3 + await load('rc.3', 'performance'),
  'rc3-cinematic': rc3 + await load('rc.3', 'cinematic'),
};
const ablations = {
  rc2,
  'rc2-direct': variants['rc2-direct'],
  'rc2-variable-only': rc2 + ':root{--rf-shelf-lift:translateY(calc(-1 * var(--rf-rise)))}',
  'rc2-no-perspective': rc2 + ':root{--rf-shelf-lift:translateY(calc(-1 * var(--rf-rise))) translateZ(var(--rf-depth)) rotateX(var(--rf-pitch)) rotateY(var(--rf-tilt)) rotateZ(var(--rf-roll))}',
  'rc2-direct-original-path': rc2 + face + '{transform:var(--rf-shelf-lift)!important} #moviesPage .card:not(:hover,:focus-within) .cardScalable{transform:none!important}',
  'rc2-no-transition': rc2 + face + '{transition:none!important}',
  'rc2-no-hover-shadow': rc2 + face + '{box-shadow:var(--rf-contact)!important}',
  'rc2-no-pseudos': rc2 + face + '::before,' + face + '::after,#moviesPage .cardContent::after,#moviesPage .cardPadder::before{content:none!important}',
  'rc2-flat': rc2 + face + ',#moviesPage .cardPadder{transform-style:flat!important}',
  'rc2-no-raise-stack': rc2 + '#moviesPage .card:is(:hover,:focus-within){z-index:auto!important}',
  'rc2-simple-grid': rc2.replaceAll('.itemsContainer.vertical-wrap:not(.scrollSlider):has(>.card.portraitCard):not(:has(>.card:not(.portraitCard:is([data-type=Movie],[data-type=Series],[data-type=Season],[data-type=BoxSet]))))', '.itemsContainer.vertical-wrap:not(.scrollSlider):has(>.card.portraitCard:first-child)'),
  'rc2-pointer-off-cases': rc2,
  'rc3-balanced': rc3,
  'rc3-horizontal-pointer': rc3,
  'rc3-hand': rc3 + await load('rc.3', 'hand-grab'),
};
const ablationOnly = process.env.RETROFIN_OMEGA_ABLATION === '1';
const selected = ablationOnly ? ablations : variants;
const names = Object.keys(selected);
const fingerprint = css => createHash('sha256').update(css).digest('hex');
await mkdir(output, {recursive: true, mode: 0o700});
const browser = await chromium.launch({channel: 'chrome', args: [
  '--disable-background-networking',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
]});
const diagnostics = await browser.newBrowserCDPSession();
const contextOptions = {viewport: {width: 1600, height: 900}, serviceWorkers: 'block'};
try {
  const setup = await browser.newContext(contextOptions);
  await loginNativeFixture(await setup.newPage(), origin);
  const state = await setup.storageState();
  await setup.close();
  const rows = join(output, 'samples.ndjson');
  await writeFile(rows, '', {mode: 0o600});
  await writeFile(join(output, 'run.json'), JSON.stringify({
    count, browser: browser.version(), viewport: contextOptions.viewport,
    variants: Object.fromEntries(names.map(name => [name, fingerprint(selected[name])])),
    ablationGridPatchApplied: ablations['rc2-simple-grid'] !== rc2,
  }, null, 2), {mode: 0o600});

  async function sample(name, block) {
    const css = selected[name];
    const context = await browser.newContext({...contextOptions, storageState: state});
    await context.addInitScript(() => performance.setResourceTimingBufferSize(2000));
    const page = await context.newPage();
    await page.bringToFront();
    page.setDefaultTimeout(13000);
    const nav = page.locator('header.MuiAppBar-root');
    const movies = page.locator('#moviesPage:visible');
    const film = movies.getByText('Orchard Signal', {exact: true}).filter({visible: true}).first();
    const image = page.locator('#itemDetailPage:visible .detailImageContainer.hide-mobile .portraitCard');
    const stage = css ? image.locator('..') : image;
    const client = await context.newCDPSession(page);
    await client.send('Network.enable');
    await client.send('Performance.enable');
    await client.send('Fetch.enable', {patterns: [
      {urlPattern: 'http://127.0.0.1:5186/*Branding/Configuration*', requestStage: 'Response'},
      {urlPattern: 'http://127.0.0.1:5186/*Branding/Css.css*', requestStage: 'Request'},
    ]});
    let overrides = 0;
    client.on('Fetch.requestPaused', async event => {
      const {requestId, responseStatusCode} = event;
      try {
        let body = css;
        if (responseStatusCode) {
          const raw = await client.send('Fetch.getResponseBody', {requestId});
          const value = JSON.parse(raw.base64Encoded ? Buffer.from(raw.body, 'base64').toString() : raw.body);
          value[Object.hasOwn(value, 'CustomCss') ? 'CustomCss' : 'customCss'] = css;
          body = JSON.stringify(value);
        }
        await client.send('Fetch.fulfillRequest', {requestId, responseCode: 200, responseHeaders: [
          {name: 'Content-Type', value: responseStatusCode ? 'application/json' : 'text/css'},
          {name: 'Cache-Control', value: 'no-store'},
        ], body: Buffer.from(body).toString('base64')});
        overrides++;
      } catch {
        await client.send('Fetch.failRequest', {requestId, errorReason: 'Failed'}).catch(() => {});
      }
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message.split('\n')[0]));
    const hostTimes = async () => Object.fromEntries((await diagnostics.send('SystemInfo.getProcessInfo')).processInfo.reduce((totals, entry) => {
      totals.set(entry.type, (totals.get(entry.type) ?? 0) + entry.cpuTime);
      return totals;
    }, new Map()));
    const browserTimes = async () => Object.fromEntries((await client.send('Performance.getMetrics')).metrics
      .filter(metric => /^(?:JSHeapUsedSize|Nodes|TaskDuration|ScriptDuration|LayoutCount|LayoutDuration|RecalcStyleCount|RecalcStyleDuration)$/.test(metric.name))
      .map(metric => [metric.name, metric.value]));
    const delta = (before, after) => Object.fromEntries(Object.entries(after).map(([key, value]) => [key, key === 'JSHeapUsedSize' || key === 'Nodes' ? value : value - (before[key] ?? 0)]));

    async function frameWindow(label, action, duration = 930) {
      const before = await browserTimes();
      const cpu = await hostTimes();
      await page.evaluate(([name, duration]) => {
        performance.mark(name + '-begin');
        const tasks = [];
        const observer = new PerformanceObserver(list => tasks.push(...list.getEntries().map(entry => entry.duration)));
        observer.observe({type: 'longtask', buffered: false});
        window.retrofinWindow = new Promise(resolve => {
          const frames = [];
          let start, previous;
          function tick(now) {
            start ??= now;
            if (previous !== undefined) frames.push(now - previous);
            previous = now;
            if (now - start < duration) return requestAnimationFrame(tick);
            performance.mark(name + '-end');
            observer.disconnect();
            const art = performance.getEntriesByType('resource')
              .filter(entry => entry.startTime >= start && /\/Images\//i.test(new URL(entry.name).pathname))
              .map(({transferSize, responseStart, requestStart, responseEnd}) => ({
                bytes: transferSize, serverAndNetworkMs: responseStart > 0 ? responseStart - requestStart : null,
                bodyMs: responseEnd - responseStart,
              }));
            resolve({frames, tasks, art});
          }
          requestAnimationFrame(tick);
        });
      }, [label, duration]);
      await action();
      const observed = await page.evaluate(() => window.retrofinWindow);
      return {...observed, browser: delta(before, await browserTimes()), cpu: delta(cpu, await hostTimes())};
    }
    const pointer = name.endsWith('off-cases') ? [9, 575] : [752, 585];
    const pointerState = () => page.evaluate(([x, y]) => {
      const hit = document.elementFromPoint(x, y);
      const card = hit?.closest('#moviesPage .card');
      const grid = document.querySelector('#moviesPage:not(.hide,[hidden]) .itemsContainer.vertical-wrap');
      return {onCard: !!card, gridTop: grid?.getBoundingClientRect().top ?? null};
    }, pointer);
    async function wheel() {
      for (let i = 0; i < 7; i++) {
        if (name === 'rc3-horizontal-pointer') await page.mouse.move(230 + i * 160, 580);
        await page.mouse.wheel(0, 155);
        await page.waitForTimeout(70);
      }
    }
    async function resetScroll() {
      await page.mouse.move(22, 25);
      await page.mouse.wheel(0, -1800);
      await page.waitForTimeout(230);
      await page.mouse.move(...pointer);
    }
    async function openMovies() {
      const stamp = await page.evaluate(() => performance.now());
      const time = performance.now();
      await nav.getByRole('link', {name: 'Movies', exact: true}).click();
      await film.waitFor();
      const nativeListingMs = performance.now() - time;
      const poster = await movies.evaluate((root, stamp) => new Promise(resolve => {
        const start = performance.now();
        const view = [...root.querySelectorAll('.card[data-type="Movie"] .cardScalable')].filter(item => {
          const bounds = item.getBoundingClientRect();
          return bounds.height > 20 && bounds.width > 10 && bounds.y >= 0 && bounds.bottom <= innerHeight + 16;
        });
        const pending = new Set(view);
        let ready = 0, placeholders = 0, first = null;
        function check() {
          for (const face of pending) {
            const image = face.querySelector('.cardImageContainer img');
            const layered = [...face.querySelectorAll('.cardImageContainer')].some(node =>
              !node.classList.contains('lazy-hidden') && /\/Images\//i.test(getComputedStyle(node).backgroundImage));
            const fallback = !image && face.querySelector('.cardImageContainer.defaultCardBackground:not(.lazy)');
            if ((image?.complete && image.naturalWidth > 0) || layered) {
              ready++;
              first ??= performance.now() - stamp;
              pending.delete(face);
            } else if (fallback) {
              placeholders++;
              pending.delete(face);
            }
          }
          if (!pending.size || performance.now() - start > 2400) {
            const network = performance.getEntriesByType('resource').filter(entry => entry.startTime >= stamp);
            resolve({visible: view.length, ready, placeholders, first, wait: performance.now() - start,
              fromClick: pending.size ? null : performance.now() - stamp,
              artBytes: network.filter(entry => /\/Images\//i.test(entry.name)).reduce((sum, entry) => sum + entry.transferSize, 0)});
          } else requestAnimationFrame(check);
        }
        check();
      }), stamp);
      return {nativeListingMs, poster};
    }
    const tracing = block === 0 && process.env.RETROFIN_OMEGA_TRACE !== '0';
    const events = [];
    const layers = [];
    const collected = event => events.push(...event.value);
    const observedLayers = event => layers.push(event.layers?.filter(layer => layer.drawsContent).length ?? 0);
    let finished;
    try {
      await client.send('Network.setCacheDisabled', {cacheDisabled: true});
      const start = performance.now();
      await page.goto(origin + '/web/index.html#/home', {waitUntil: 'domcontentloaded'});
      await page.locator('.homeSectionsContainer .card:visible').first().waitFor();
      const homeMs = performance.now() - start;
      await page.waitForFunction(expected => getComputedStyle(document.documentElement).getPropertyValue('--rf-theme').trim() === expected, css ? 'video-store' : '');
      const coldMovies = await openMovies();
      assert.ok(overrides > 0);
      if (tracing) {
        client.on('Tracing.dataCollected', collected);
        client.on('LayerTree.layerTreeDidChange', observedLayers);
        finished = new Promise(resolve => client.once('Tracing.tracingComplete', resolve));
        await client.send('LayerTree.enable');
        await client.send('Tracing.start', {
          categories: 'toplevel,devtools.timeline,disabled-by-default-devtools.timeline,blink.user_timing,cc,gpu',
          transferMode: 'ReportEvents',
        });
      }
      await page.mouse.move(...pointer);
      const coldStart = await pointerState();
      const cold = await frameWindow('new-range', wheel);
      cold.scroll = {start: coldStart, end: await pointerState()};
      await client.send('Network.setCacheDisabled', {cacheDisabled: false});
      await resetScroll();
      await wheel();
      await resetScroll();
      const warmStart = await pointerState();
      const warm = await frameWindow('same-range', wheel);
      warm.scroll = {start: warmStart, end: await pointerState()};
      if (ablationOnly) {
        if (tracing) {
          await client.send('Tracing.end');
          await finished;
          await client.send('LayerTree.disable');
          await writeFile(join(output, name + '-trace.json.gz'), gzipSync(JSON.stringify({traceEvents: events}), {level: 1}), {mode: 0o600});
        }
        return {block, name, traced: tracing, cold, warm, errors,
          peakLayers: layers.length ? Math.max(...layers) : null};
      }
      await resetScroll();
      const startDetails = performance.now();
      await film.click();
      await image.waitFor();
      const detailsMs = performance.now() - startDetails;
      const animation = await frameWindow('details-hover', () => stage.hover({position: {x: 110, y: 170}}), 4250);
      await page.mouse.move(22, 25);
      const startBack = performance.now();
      await page.goBack();
      await film.waitFor();
      const backMs = performance.now() - startBack;
      await page.goto(origin + '/web/index.html#/home', {waitUntil: 'domcontentloaded'});
      await page.locator('.homeSectionsContainer .card:visible').first().waitFor();
      const warmMovies = await openMovies();
      if (tracing) {
        await client.send('Tracing.end');
        await finished;
        await client.send('LayerTree.disable');
        await writeFile(join(output, name + '-trace.json.gz'), gzipSync(JSON.stringify({traceEvents: events}), {level: 1}), {mode: 0o600});
      }
      return {block, name, traced: tracing, homeMs, coldMovies, warmMovies, detailsMs, backMs, cold, warm, animation,
        errors, peakLayers: layers.length ? Math.max(...layers) : null};
    } finally {
      await context.close();
    }
  }

  for (let block = 0; block < count; block++) {
    // Alternate rotation direction so every variant experiences different
    // positions in each block while cold and warm use the same scroll path.
    const shift = Math.floor(block / 2) % names.length;
    const order = [...names.slice(shift), ...names.slice(0, shift)];
    if (block % 2) order.reverse();
    for (const name of order) {
      let row;
      try {
        row = await sample(name, block);
      } catch (error) {
        await appendFile(join(output, 'retries.ndjson'), JSON.stringify({
          block, name, error: error.message.split('\n')[0],
        }) + '\n', {mode: 0o600});
        row = await sample(name, block);
      }
      await appendFile(rows, JSON.stringify(row) + '\n', {mode: 0o600});
      console.log(JSON.stringify({block, name, cold: row.cold.frames.length, warm: row.warm.frames.length, errors: row.errors.length}));
    }
  }
} finally {
  await browser.close();
}
