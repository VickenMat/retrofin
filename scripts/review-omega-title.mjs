import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium, firefox, webkit} from '@playwright/test';
import {loginNativeFixture} from './native-review-login.mjs';

const origin = 'http://127.0.0.1:5193';
const output = process.env.RETROFIN_OMEGA_TITLE_EVIDENCE ?? 'test-artifacts/live-omega/private/title';
const engine = process.env.RETROFIN_BROWSER ?? 'chrome';
const kind = {chrome: chromium, firefox, webkit}[engine];
assert.ok(kind);
const info = await fetch(origin + '/System/Info/Public', {redirect: 'error'}).then(response => response.json());
assert.equal(info.ServerName, process.env.RETROFIN_XI_FIXTURE_SERVER);
const css = await fetch(origin + '/Branding/Css.css', {redirect: 'error'}).then(response => response.text());
assert.ok(css.startsWith('/*! RetroFin CSS v1.0.0-rc.3.'));
await mkdir(output, {recursive: true, mode: 0o700});

const browser = await kind.launch(engine === 'chrome' ? {channel: 'chrome'} : {});
const report = [];
try {
  const bootstrap = await browser.newContext();
  await bootstrap.route(url => url.origin !== origin, route => route.abort());
  const signIn = await bootstrap.newPage();
  await loginNativeFixture(signIn, origin);
  const state = await bootstrap.storageState();
  await bootstrap.close();

  for (const mode of ['cold', 'warm', 'slow', 'failed', 'missing']) {
    const context = await browser.newContext({viewport: {width: 1600, height: 900}, storageState: state});
    await context.route(url => url.origin !== origin, route => route.abort());
    let releaseLogo;
    const delayLogo = new Promise(resolve => { releaseLogo = resolve; });
    let captured = 0;
    let itemPath = '';
    if (mode === 'slow' || mode === 'failed') {
      await context.route(url => url.origin === origin && itemPath !== '' && url.pathname.toLowerCase() === itemPath.toLowerCase(), async route => {
        captured++;
        if (mode === 'failed') return route.fulfill({status: 404, body: ''});
        await delayLogo;
        return route.continue();
      });
    }
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    let title = 'Orchard Signal';
    const details = page.locator('#itemDetailPage:visible');
    const home = origin + '/web/index.html#/home';
    await page.addInitScript(() => {
      window.retrofinLogoStates = [];
      const read = node => {
        const heading = node.querySelector('.detailRibbon h1.itemName');
        if (!heading) return null;
        const logo = node.querySelector(':scope > .detailLogo');
        const ls = logo && getComputedStyle(logo);
        const titles = [heading, node.querySelector('.nameContainer .originalTitle')].filter(Boolean);
        const h = titles.some(title => {
          const style = getComputedStyle(title), bounds = title.getBoundingClientRect();
          return bounds.width > 1 && bounds.height > 1 && style.visibility === 'visible' && style.clipPath === 'none';
        });
        const l = ls && ls.display !== 'none' && ls.visibility === 'visible' && ls.backgroundImage !== 'none' && Number(ls.opacity) > .02;
        const play = node.querySelector('.mainDetailButtons .btnPlay:not(.hide)')?.getBoundingClientRect();
        return {heading: Boolean(h), logo: Boolean(l), playTop: play?.top ?? null,
          ready: logo?.classList.contains('lazy-image-fadein-fast') && !logo.classList.contains('lazy-hidden')};
      };
      window.retrofinReadLogo = () => {
        const details = document.querySelector('#itemDetailPage:not(.hide,[hidden])');
        return details && read(details);
      };
      function sample() {
        const value = window.retrofinReadLogo();
        if (value && window.retrofinLogoStates.length < 1000) window.retrofinLogoStates.push(value);
        requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    });

    async function open() {
      await page.goto(home, {waitUntil: 'domcontentloaded'});
      await page.locator('header.MuiAppBar-root').getByRole('link', {name: 'Movies', exact: true}).evaluate(link => link.click());
      const listing = page.locator('#moviesPage:visible');
      const film = mode === 'missing'
        ? listing.locator('.card[data-type="Movie"] .cardText-first a').filter({visible:true, hasNotText:'Orchard Signal'}).first()
        : listing.getByRole('link', {name: title, exact: true}).last();
      const href = await film.getAttribute('href');
      title = (await film.innerText()).trim();
      const id = new URLSearchParams(href.split('?')[1]).get('id');
      assert.match(id, /^[a-f0-9]{32}$/i);
      itemPath = '/Items/' + id + '/Images/Logo';
      await film.evaluate(link => link.click());
      await details.getByRole('heading', {name: title, exact: true}).first().waitFor();
    }
    try {
      await open();
      if (mode === 'warm') {
        await page.waitForFunction(() => window.retrofinReadLogo()?.logo);
        await open();
      }
      let pendingPlayTop = null;
      if (mode === 'slow') {
        await page.waitForFunction(() => {
          const status = window.retrofinReadLogo();
          return status?.heading && !status.logo && status.playTop != null;
        });
        pendingPlayTop = await page.evaluate(() => window.retrofinReadLogo()?.playTop ?? null);
        await page.screenshot({path: join(output, engine + '-pending.png')});
        releaseLogo();
      }
      if (mode === 'failed' || mode === 'missing') {
        await page.waitForFunction(() => window.retrofinReadLogo()?.heading && !window.retrofinReadLogo()?.logo);
        if (mode === 'failed') {
          await page.waitForResponse(response => new URL(response.url()).pathname.toLowerCase() === itemPath.toLowerCase() && response.status() === 404, {timeout: 4000})
            .catch(error => { if (!captured) throw error; });
        }
      } else {
        await page.waitForFunction(() => window.retrofinReadLogo()?.logo && !window.retrofinReadLogo()?.heading);
      }
      const accessible = await details.getByRole('heading', {name: title, exact: true, level: 1}).count();
      assert.equal(accessible, 1);
      const snapshot = await page.evaluate(() => ({
        final: window.retrofinReadLogo(),
        frames: window.retrofinLogoStates.filter(state => state.playTop != null && state.playTop > 0),
      }));
      const positions = snapshot.frames.map(value => value.playTop);
      const row = {mode, accessible, observedFrames: positions.length, imageRequests: captured,
        duplicateFrames: snapshot.frames.filter(frame => frame.heading && frame.logo).length,
        titleSlotShift: pendingPlayTop == null ? null : Math.abs(snapshot.final.playTop - pendingPlayTop),
        final: snapshot.final};
      report.push(row);
      await page.screenshot({path: join(output, engine + '-' + mode + '.png')});
      assert.equal(row.duplicateFrames, 0);
      if (mode === 'slow' || mode === 'failed') assert.ok(row.imageRequests > 0);
      console.log(JSON.stringify({engine, ...row}));
    } finally {
      releaseLogo();
      await context.close();
    }
  }
} finally {
  await writeFile(join(output, engine + '.json'), JSON.stringify(report, null, 2), {mode: 0o600});
  await browser.close();
}
