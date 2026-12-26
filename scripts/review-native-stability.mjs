import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium, firefox, webkit} from '@playwright/test';

const origin = 'http://127.0.0.1:5186';
const output = process.env.RETROFIN_PHYSICAL_EVIDENCE ?? 'test-artifacts/live-sigma/private';
const engine = process.env.RETROFIN_BROWSER ?? 'chrome';
const browserType = {chrome: chromium, firefox, webkit}[engine];
const cycles = Number(process.env.RETROFIN_NATIVE_CYCLES ?? 20);
const width = Number(process.env.RETROFIN_NATIVE_WIDTH ?? 1600);
const viewport = {width, height: 900};
const fixture = process.env.RETROFIN_XI_FIXTURE_SERVER;
assert.ok(browserType && fixture && Number.isInteger(cycles) && cycles > 0);
const identity = await fetch(`${origin}/System/Info/Public`, {redirect: 'error'}).then(response => response.json());
assert.equal(identity.ServerName ?? identity.serverName, fixture);
const branding = await fetch(`${origin}/Branding/Css.css`, {redirect: 'error'}).then(response => response.text());
assert.match(branding, /RetroFin CSS v0\.7\.0/);
assert.doesNotMatch(branding, /--rf-inspection-turn:\s*1/);
await mkdir(output, {recursive: true, mode: 0o700});

const browser = await browserType.launch(engine === 'chrome' ? {channel: 'chrome', args: [
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
]} : {});
const context = await browser.newContext({viewport});
await context.route(url => url.origin !== origin, route => route.abort());
const page = await context.newPage();
page.setDefaultTimeout(10000);
const details = page.locator('#itemDetailPage:visible');
const stage = details.locator('.detailImageContainer.hide-mobile');
const movie = 'Orchard Signal';

async function openMovie() {
  await page.getByText('Movies', {exact: true}).filter({visible: true}).first().click();
  await page.locator('#moviesPage:visible .card[data-type="Movie"]').getByText(movie, {exact: true}).click();
  await page.getByText('Listen after midnight.', {exact: true}).waitFor();
}

function caseState(root) {
  const stage = root.querySelector('.detailImageContainer.hide-mobile');
  const hero = stage?.querySelector('.portraitCard');
  if (!hero) return null;
  const style = getComputedStyle(hero);
  const box = stage.getBoundingClientRect();
  const route = root.getBoundingClientRect();
  const lid = hero.querySelector('.cardScalable');
  const transform = new DOMMatrixReadOnly(getComputedStyle(lid).transform);
  const disc = getComputedStyle(hero.querySelector('.cardBox'), '::before');
  return {
    at: performance.now(),
    phase: Number(style.getPropertyValue('--rf-case-progress')),
    hinge: -Math.atan2(transform.m31,transform.m11) * 180 / Math.PI,
    lift: (parseFloat(disc.translate) || 0) / 1.3,
    bounds: [box.x - route.x, box.y - route.y, box.width, box.height],
    hover: stage.matches(':hover'),
    pointerEvents: style.pointerEvents,
    lidRight: lid.getBoundingClientRect().right,
    metadataLeft: root.querySelector('.detailRibbon').getBoundingClientRect().left,
    rotate: disc.rotate,
  };
}

const read = () => details.evaluate(caseState);
async function phase(comparison, threshold) {
  const handle = await page.waitForFunction(([comparison, threshold]) => {
    const hero = document.querySelector('#itemDetailPage:not(.hide) .detailImageContainer.hide-mobile .portraitCard');
    if (!hero) return false;
    const value = Number(getComputedStyle(hero).getPropertyValue('--rf-case-progress'));
    return comparison === 'above' ? value >= threshold : value <= threshold;
  }, [comparison, threshold], {timeout: 3500});
  await handle.dispose();
  return read();
}

try {
  await page.goto(`${origin}/web/index.html`);
  const username = page.locator('#txtManualName');
  try { await username.waitFor({timeout: 2400}); }
  catch { await page.getByRole('button', {name: /manual login/i}).click(); }
  await username.fill('fixture-viewer');
  await page.locator('#txtManualPassword').fill('fixture-password');
  await page.getByRole('button', {name: 'Sign In', exact: true}).click();
  await page.locator('.homeSectionsContainer .card:visible').first().waitFor();
  await openMovie();
  await page.mouse.move(12, 22);
  await page.waitForTimeout(920);
  const rest = await phase('below', .005);
  assert.equal(rest.pointerEvents, 'none');
  const bounds = await stage.boundingBox();
  const inside = [bounds.x + bounds.width * .56, bounds.y + bounds.height * .48];
  const outside = [bounds.x + bounds.width * .74, bounds.y + bounds.height + 2];
  const samples = [];

  for (let i = 0; i < cycles; i++) {
    await page.mouse.move(...inside);
    const opening = await phase('above', .32);
    assert.ok(opening.hinge > 20 && opening.lift === 0, 'The lid must move with the disc seated.');
    const opened = await phase('above', .995);
    assert.ok(opened.hover && opened.hinge > 145 && opened.lift > .98);
    assert.ok([opening,opened].every(point=>point.lidRight<=point.metadataLeft), 'The moving lid must stay clear of Details content.');
    assert.ok(opened.bounds.every((value,index)=>Math.abs(value-rest.bounds[index])<1), JSON.stringify({rest:rest.bounds,opened:opened.bounds}));
    await page.waitForTimeout(i === 0 ? 350 : 75);
    const held = await read();
    assert.ok(held.hover && held.phase >= opened.phase - .002, 'A stationary pointer must hold the case open.');

    await page.mouse.move(...outside);
    const returning = await phase('below', .87);
    assert.ok(!returning.hover && returning.hinge > 145 && returning.lift < .8, 'The disc must reseat before the lid closes.');
    if (i % 5 === 4) {
      const interrupted = await phase('below', .42);
      assert.ok(interrupted.hinge > 30 && interrupted.lift === 0);
      await page.mouse.move(...inside);
      const reversed = await phase('above', .55);
      assert.ok(reversed.hinge > interrupted.hinge && reversed.lift === 0);
      await phase('above', .995);
      await page.mouse.move(...outside);
    }
    const closed = await phase('below', .005);
    assert.ok(!closed.hover && closed.hinge < 1 && closed.lift === 0, JSON.stringify({closed, outside}));
    samples.push({opening, opened, held, returning, closed});
  }

  await page.mouse.move(...inside);
  const early = await phase('above', .37);
  assert.equal(early.lift, 0);
  await stage.evaluate(node => {
    const pose = () => Number(getComputedStyle(node.querySelector('.portraitCard')).getPropertyValue('--rf-case-progress'));
    window.retrofinReverseProbe = new Promise(resolve => {
      node.addEventListener('pointerleave', () => {
        const start = performance.now();
        const before = pose();
        function frame(now) {
          if (pose() < before - .012 || now - start > 700) resolve(now - start);
          else requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      }, {once: true});
    });
  });
  await page.mouse.move(...outside);
  const earlyReversed = await phase('below', .28);
  const earlyReverseMs = await page.evaluate(() => window.retrofinReverseProbe);
  assert.ok(!earlyReversed.hover && earlyReversed.hinge < early.hinge);
  assert.ok(earlyReverseMs < 220, `The early exit began reversing after ${earlyReverseMs} ms.`);
  await phase('below', .005);
  for (let i = 0; i < 5; i++) {
    await page.mouse.move(...inside);
    await page.waitForTimeout(65);
    await page.mouse.move(...outside);
    await page.waitForTimeout(60);
  }
  await phase('below', .005);

  const play = details.locator('.mainDetailButtons .btnPlay:visible');
  await page.keyboard.press('Tab');
  await play.focus();
  const keyboard = await phase('above', .995);
  const more = details.locator('.mainDetailButtons .btnMoreCommands:visible');
  await more.focus();
  assert.ok((await read()).phase >= .99, 'Moving between native action buttons keeps one open state.');
  for (let i = 0; i < 12 && await details.locator('.mainDetailButtons :focus-visible').count(); i++) {
    await page.keyboard.press('Tab');
  }
  await phase('below', .005);

  await page.mouse.move(...inside);
  await phase('above', .34);
  await page.getByText('Movies', {exact: true}).filter({visible: true}).first().click();
  await details.waitFor({state: 'hidden'});
  await openMovie();
  await page.mouse.move(12, 22);
  const afterNavigation = await phase('below', .005);
  assert.ok(!afterNavigation.hover && afterNavigation.hinge < 1);
  const report = {engine, viewport, cycles, interruptedClosing: Math.floor(cycles / 5), early, earlyReversed, earlyReverseMs, keyboard, afterNavigation, samples};
  await writeFile(join(output, `stability-${engine}-${width}.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({engine, width, cycles, interruptedClosing: report.interruptedClosing, earlyReverseMs}));
} finally {
  await browser.close();
}
