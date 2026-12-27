import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {appendFile, mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from '@playwright/test';
import {loginNativeFixture} from './native-review-login.mjs';

const origin = process.env.RETROFIN_NATIVE_ORIGIN ?? 'http://127.0.0.1:5186';
assert.match(origin, /^http:\/\/127\.0\.0\.1:(?:5186|5193)$/);
const output = process.env.RETROFIN_PSI_EVIDENCE ?? 'test-artifacts/live-psi/private/soak';
const requestedSeconds = Number(process.env.RETROFIN_PSI_SOAK_SECONDS ?? 7200);
const expectedServer = process.env.RETROFIN_XI_FIXTURE_SERVER;
assert.ok(expectedServer && Number.isInteger(requestedSeconds) && requestedSeconds > 0);
const info = await fetch(origin + '/System/Info/Public', {redirect: 'error'}).then(response => response.json());
assert.equal(info.ServerName ?? info.serverName, expectedServer);
const stylesheet = await fetch(origin + '/Branding/Css.css', {redirect: 'error'}).then(response => response.text());
const version = process.env.RETROFIN_NATIVE_VERSION ?? '1.0.0-rc.2';
assert.ok(stylesheet.startsWith('/*! RetroFin CSS v' + version + '.'));
const stylesheetSha256 = createHash('sha256').update(stylesheet).digest('hex');
await mkdir(output, {recursive: true, mode: 0o700});

const browser = await chromium.launch({channel: 'chrome', args: [
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
]});
const context = await browser.newContext({viewport: {width: 1600, height: 900}});
const page = await context.newPage();
page.setDefaultTimeout(9000);
const session = await context.newCDPSession(page);
const system = await browser.newBrowserCDPSession();
const listing = page.locator('#moviesPage:visible');
const poster = listing.locator('.card[data-type="Movie"]').filter({hasText: 'Orchard Signal'}).first();
const details = page.locator('#itemDetailPage:visible');
const stage = details.locator('.detailImageContainer.hide-mobile').first();
const nav = page.locator('header.MuiAppBar-root');
const elapsed = () => performance.now() - started;
const observations = [];
let observedActiveLayers = 0;
let started;
let layers = 0;
const counters = {movies: 0, details: 0, back: 0, turns: 0, wheels: 0, nextPage: 0,
  searches: 0, selection: 0, menu: 0, resize: 0, reload: 0, carousel: 0};
let errors = 0;

session.on('LayerTree.layerTreeDidChange', event => {
  layers = event.layers?.filter(layer => layer.drawsContent).length ?? layers;
  observedActiveLayers = Math.max(layers, observedActiveLayers);
});
await session.send('Performance.enable');

function statistics(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const rank = q => sorted[Math.max(0, Math.ceil(sorted.length * q) - 1)] ?? null;
  return {n: sorted.length, p50: rank(.50), p95: rank(.95), p99: rank(.99), max: sorted.at(-1) ?? null};
}
async function listen() {
  await page.evaluate(() => {
    if (window.retrofinSoak) return;
    const evidence = {intervals: [], longTasks: [], timer: 0};
    let previous = performance.now();
    function collect(now) {
      evidence.intervals.push(now - previous);
      if (evidence.intervals.length > 10000) evidence.intervals.splice(0, 2500);
      previous = now;
      evidence.timer = requestAnimationFrame(collect);
    }
    evidence.timer = requestAnimationFrame(collect);
    const available = PerformanceObserver.supportedEntryTypes.filter(type => type === 'longtask');
    if (available.length) {
      evidence.observer = new PerformanceObserver(list => evidence.longTasks.push(...list.getEntries().map(entry => entry.duration)));
      evidence.observer.observe({entryTypes: available});
    }
    window.retrofinSoak = evidence;
  });
}
async function sample(label, collectGarbage = false) {
  if (collectGarbage) await session.send('HeapProfiler.collectGarbage');
  await session.send('LayerTree.enable');
  await new Promise(resolve => setTimeout(resolve, 110));
  if (!layers) await page.screenshot({scale:'css', timeout:3000}).catch(() => {});
  await session.send('LayerTree.disable');
  const figures = await session.send('Performance.getMetrics');
  const selected = Object.fromEntries(figures.metrics.filter(item =>
    ['JSHeapUsedSize','JSHeapTotalSize','Nodes','Documents','TaskDuration','ScriptDuration','LayoutDuration','RecalcStyleDuration'].includes(item.name)
  ).map(item => [item.name, item.value]));
  const processes = await system.send('SystemInfo.getProcessInfo');
  const cpu = {};
  for (const process of processes.processInfo) cpu[process.type] = (cpu[process.type] ?? 0) + process.cpuTime;
  const frames = await page.evaluate(() => {
    const evidence = window.retrofinSoak;
    const active = [...document.querySelectorAll('.page.hide,.page[hidden]')].flatMap(node => node.getAnimations({subtree: true}));
    return {intervals:evidence?.intervals.splice(0) ?? [], longTasks:evidence?.longTasks.splice(0) ?? [],
      inactiveRunning:active.filter(animation => animation.playState === 'running' && /^rf-/.test(animation.animationName ?? '')).length};
  });
  const row = {label, elapsedSeconds: elapsed() / 1000, forcedGC: collectGarbage, layers, selected, cpu,
    frames:statistics(frames.intervals), longTasks:frames.longTasks, inactiveRunning:frames.inactiveRunning, counts:{...counters}};
  observations.push(row);
  await appendFile(join(output, 'samples.ndjson'), JSON.stringify(row) + '\n', {mode: 0o600});
  console.log(JSON.stringify(row));
}
async function home() {
  await page.goto(origin + '/web/index.html#/home');
  await page.locator('.homeSectionsContainer:visible').waitFor();
  await listen();
}
async function movies() {
  await nav.getByRole('link', {name:'Movies',exact:true}).first().click();
  await listing.locator('.card[data-type="Movie"]').first().waitFor();
  counters.movies++;
}
async function detailsTour(iteration) {
  await poster.getByText('Orchard Signal', {exact:true}).first().click();
  await page.mouse.move(18, 16);
  await details.getByRole('heading', {name:'Orchard Signal',exact:true}).first().waitFor();
  await stage.waitFor();
  counters.details++;
  await stage.hover({position:{x:110, y:190}});
  await page.waitForFunction(() => {
    const shell = document.querySelector('#itemDetailPage:not(.hide) .detailImageContainer.hide-mobile .portraitCard');
    return shell && Number(getComputedStyle(shell).getPropertyValue('--rf-tour-progress')) >= .995;
  });
  await page.waitForTimeout(420);
  await page.mouse.move(12, 15);
  await page.waitForFunction(() => {
    const shell = document.querySelector('#itemDetailPage:not(.hide) .detailImageContainer.hide-mobile .portraitCard');
    return shell && Number(getComputedStyle(shell).getPropertyValue('--rf-tour-progress')) < .015;
  });
  counters.turns++;
  if (iteration % 3 === 0) {
    await details.locator('.btnMoreCommands:visible').first().click();
    await page.locator('.actionSheet:visible,.dialog:visible,[role=menu]:visible').last().waitFor();
    await page.keyboard.press('Escape');
    counters.menu++;
  }
  await page.goBack();
  if (await poster.waitFor({timeout:2500}).then(() => true, () => false)) counters.back++;
  else {
    if (await details.isVisible()) await movies();
    await poster.waitFor();
  }
}
async function selection() {
  await poster.locator('.cardScalable').hover();
  await poster.locator('[data-action="menu"]').filter({visible:true}).first().click();
  await page.getByText('Select', {exact:true}).filter({visible:true}).first().click();
  const panel=page.locator('.selectionCommandsPanel:visible');
  await panel.waitFor();
  assert.equal((await panel.locator('.itemSelectionCount').innerText()).trim(),'1');
  await panel.locator('.btnCloseSelectionPanel').click();
  await panel.waitFor({state:'hidden'});
  counters.selection++;
}
async function browse(iteration) {
  if (iteration % 3 === 0) {
    await nav.getByTitle('Next', {exact:true}).click();
    await nav.locator('.MuiChip-label').first().filter({hasText:/101\s*[-–]\s*200/}).waitFor();
    await nav.getByTitle('Previous', {exact:true}).click();
    await poster.waitFor();
    counters.nextPage++;
  } else if (iteration % 3 === 1) {
    await nav.getByRole('link', {name:'Search',exact:true}).click();
    await page.locator('#searchPage:visible .searchfields-txtSearch').fill('Orchard');
    await page.locator('#searchPage:visible').getByText('Orchard Signal',{exact:true}).first().waitFor();
    await page.goBack();
    await poster.waitFor();
    counters.searches++;
  } else {
    await selection();
  }
  await page.mouse.move(740, 580);
  await page.mouse.wheel(0, 850);
  await page.waitForTimeout(380);
  await page.mouse.wheel(0, -850);
  await page.waitForTimeout(260);
  counters.wheels += 2;
  if (iteration % 5 === 0) {
    await nav.locator('[aria-controls="library-view-menu"]').click();
    await page.getByRole('menuitem',{name:'Genres',exact:true}).click();
    const genre=listing.locator('.emby-scroller-container:has(.scrollSlider .card[data-type="Movie"])').first();
    await genre.waitFor();
    const next=genre.locator('.btnNext');
    if (await next.isVisible() && await next.isEnabled()) {
      await next.click();
      counters.carousel++;
    }
    await nav.locator('[aria-controls="library-view-menu"]').click();
    await page.getByRole('menuitem',{name:'Movies',exact:true}).click();
    await poster.waitFor();
  }
}

try {
  await loginNativeFixture(page, origin);
  started = performance.now();
  await listen();
  await sample('initial', true);
  for(let iteration=1; elapsed() < requestedSeconds*1000; iteration++){
    try {
      if (iteration === 1 || iteration % 8 === 0) {
        await home();
        counters.reload++;
      } else {
        const homeLink=nav.locator('a[href="#/home"]').first();
        if (await homeLink.isVisible()) await homeLink.click();
        else await home();
        await page.locator('.homeSectionsContainer:visible').waitFor();
      }
      if (iteration % 4 === 0) {
        await page.setViewportSize(iteration % 8 === 0 ? {width: 1366,height:768} : {width:1600,height:900});
        counters.resize++;
      }
      await movies();
      await detailsTour(iteration);
      await browse(iteration);
      if (iteration === 1 || elapsed()/1000 - observations.at(-1).elapsedSeconds >= 75) {
        await sample('round-' + iteration, iteration % 11 === 0);
      }
      await page.waitForTimeout(2100);
    } catch(error) {
      errors++;
      const failure={round:iteration,elapsedSeconds:elapsed()/1000,route:new URL(page.url()).hash.split('?')[0],error:String(error).split('\n').slice(0,5).join(' ').replace(/[a-f0-9]{24,}/gi,'[id]')};
      await appendFile(join(output,'recoveries.ndjson'),JSON.stringify(failure)+'\n',{mode:0o600});
      console.log(JSON.stringify(failure));
      await home().catch(() => {});
      await page.waitForTimeout(1350);
    }
  }
  await home();
  await sample('final',true);
  const elapsedSeconds=elapsed()/1000;
  const finalStylesheet = await fetch(origin + '/Branding/Css.css', {redirect:'error'}).then(response => response.text());
  assert.equal(finalStylesheet, stylesheet, 'The installed CSS changed during the soak.');
  const summary={requestedSeconds,elapsedSeconds,stylesheetSha256,chrome:browser.version(),errors,counters,
    first:observations[0],last:observations.at(-1),
    peak:{heap:Math.max(...observations.map(row=>row.selected.JSHeapUsedSize)),
      layers:Math.max(observedActiveLayers,...observations.map(row=>row.layers)),
      maximumFrame:Math.max(...observations.map(row=>row.frames.max??0))},
    hiddenRunning:Math.max(...observations.map(row=>row.inactiveRunning))};
  await writeFile(join(output,'summary.json'),JSON.stringify(summary,null,2),{mode:0o600});
  assert.ok(elapsedSeconds>=requestedSeconds);
  assert.ok(counters.turns>0,'A valid soak must complete an inspection cycle.');
  if (requestedSeconds>=7200) assert.ok(Object.values(counters).every(value=>value>0),'All soak operations must succeed.');
}finally {
  await browser.close();
}
