import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium, firefox, webkit} from '@playwright/test';

const origin = 'http://127.0.0.1:5186';
const fixture = process.env.RETROFIN_XI_FIXTURE_SERVER;
const engine = process.env.RETROFIN_BROWSER ?? 'chrome';
const browserType = {chrome: chromium, firefox, webkit}[engine];
const output = process.env.RETROFIN_PHYSICAL_EVIDENCE ?? 'test-artifacts/live-sigma/private';
const record = process.env.RETROFIN_SIGMA_RECORD === '1';
const rho = process.env.RETROFIN_SIGMA_BASELINE === '1';
const tag = `${rho ? 'rho' : 'sigma'}-interface-${engine}`;
const version = rho ? '0.6.0' : '0.7.0';
assert.ok(fixture && browserType, 'Supply the isolated Jellyfin fixture identity and a supported browser.');
const identity = await fetch(`${origin}/System/Info/Public`, {redirect: 'error'}).then(value => value.json());
assert.equal(identity.ServerName ?? identity.serverName, fixture);
assert.match(identity.Version ?? identity.version, /^12\.1\./);
const branding = await fetch(`${origin}/Branding/Css.css`, {redirect: 'error'}).then(value => value.text());
assert.ok(branding.includes(`RetroFin CSS v${version}`));
await mkdir(output, {recursive: true, mode: 0o700});

const browser = await browserType.launch(engine === 'chrome' ? {channel: 'chrome', args: [
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
]} : {});
const context = await browser.newContext({viewport: {width: 1600, height: 900},
  recordVideo: record ? {dir: join(output,'raw'), size: {width: 1440, height: 810}} : undefined});
await context.route(url => url.origin !== origin, route => route.abort());
const page = await context.newPage();
page.setDefaultTimeout(10000);
const header = page.locator('header.MuiAppBar-root').first();
const movies = page.locator('#moviesPage:visible');
const cards = movies.locator('.itemsContainer.vertical-wrap > .card[data-type="Movie"]');
const movie = 'Orchard Signal';
const alpha = movies.locator('.alphaPicker-fixed-right');
const view = header.locator('[aria-controls="library-view-menu"]');
const sort = header.getByTitle('Sort', {exact: true});
const search = header.getByRole('link', {name: 'Search', exact: true});
const field = page.locator('#searchPage:visible .searchfields-txtSearch');
const screenshots = engine === 'chrome';
const report = {engine, version};
const popover = () => page.locator('.MuiPopover-paper:visible').last();
async function save(label) {
  if (screenshots) await page.screenshot({path: join(output, `${tag}-${label}.png`), animations: 'disabled'});
}
function alphaLetter(letter) {
  return alpha.getByRole('button', {name: letter, exact: true});
}
async function shelves(pageSelector) {
  return page.locator(`${pageSelector} .emby-scroller-container:has(> .emby-scroller > .scrollSlider > .card)`).evaluateAll(nodes =>
    nodes.filter(node => node.getBoundingClientRect().width > 0).map(node => {
      const bounds = node.getBoundingClientRect();
      const first = node.querySelector('.scrollSlider > .card').getBoundingClientRect();
      return {start: bounds.left, end: bounds.right, viewport: innerWidth, firstInset: first.left - bounds.left,
        hasDeck: getComputedStyle(node, '::after').content !== 'none'};
    }));
}

try {
  await page.goto(`${origin}/web/index.html`);
  const username = page.locator('#txtManualName');
  try {
    await username.waitFor({timeout: 2400});
  } catch {
    await page.getByRole('button', {name: /manual login/i}).click();
  }
  await username.fill('fixture-viewer');
  await page.locator('#txtManualPassword').fill('fixture-password');
  await page.getByRole('button', {name: 'Sign In', exact: true}).click();
  await page.locator('.homeSectionsContainer .card:visible').first().waitFor();
  await page.waitForTimeout(420);
  report.homeShelves = await shelves('#indexPage');
  const shelf = report.homeShelves.find(item => item.hasDeck);
  assert.ok(shelf);
  if (!rho) assert.ok(shelf.start <= 2 && shelf.viewport - shelf.end <= 3 && shelf.firstInset > 8);
  await save('home');
  const labels = ['Search', 'SyncPlay', 'Cast to Device', 'User Menu'];
  report.visualOrder = await header.locator(labels.map(label => `[aria-label="${label}"]`).join(',')).evaluateAll(nodes =>
    nodes.sort((a,b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left).map(node => node.getAttribute('aria-label')));
  report.readingFlow = await page.evaluate(() => CSS.supports('reading-flow','flex-visual'));
  const expected = !rho && report.readingFlow ? labels : ['SyncPlay','Cast to Device','Search','User Menu'];
  assert.deepEqual(report.visualOrder, expected);
  const controls = header.locator(`[aria-label="${expected[0]}"]`);
  await controls.focus();
  report.tabOrder = [];
  for (const label of expected) {
    const actual = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
    report.tabOrder.push(actual);
    assert.equal(actual, label);
    if (label !== expected.at(-1)) await page.keyboard.press('Tab');
  }
  const menus = {'SyncPlay':'app-sync-play-menu','Cast to Device':'app-remote-play-menu','User Menu':'app-user-menu'};
  for (const [label,id] of Object.entries(menus)) {
    await header.getByRole('button', {name: label, exact: true}).click();
    await page.getByRole('menu').locator(`xpath=ancestor::*[@id="${id}"]`).filter({visible:true}).waitFor();
    await page.waitForTimeout(240);
    await save(id);
    await page.keyboard.press('Escape');
  }
  await header.getByRole('link', {name: 'Movies', exact: true}).click();
  await cards.first().waitFor();
  await page.waitForTimeout(420);
  await save('movies');
  await view.click();
  const genreOption = page.getByRole('menuitem', {name: 'Genres', exact: true});
  await genreOption.waitFor();
  report.libraryViews = (await genreOption.locator('..').getByRole('menuitem').allTextContents()).map(value => value.trim());
  await page.waitForTimeout(240);
  await save('views');
  await genreOption.click();
  const genreSections = movies.locator('.verticalSection:has(.sectionTitleContainer-cards)');
  await genreSections.first().waitFor();
  await genreSections.first().locator('.scrollSlider .card').first().waitFor();
  const secondGenre = genreSections.nth(1);
  await secondGenre.scrollIntoViewIfNeeded();
  await secondGenre.locator('.scrollSlider .card').first().waitFor();
  await genreSections.first().scrollIntoViewIfNeeded();
  report.genreSections = (await genreSections.locator('.sectionTitleContainer-cards .sectionTitle').allTextContents()).map(value => value.trim()).filter(Boolean);
  report.genreShelves = await shelves('#moviesPage');
  assert.ok(report.genreShelves.length > 1);
  if (!rho) assert.ok(report.genreShelves.every(item => item.start <= 2 && item.viewport - item.end <= 3));
  await save('genres');
  await view.click();
  await page.getByRole('menuitem', {name: 'Movies', exact: true}).click();
  await cards.first().waitFor();
  await sort.click();
  await popover().waitFor();
  await page.waitForTimeout(240);
  report.sortOptions = await popover().innerText();
  const nameSort = () => popover().getByRole('menuitem', {name: 'Name', exact: true});
  const ascending = () => nameSort().locator('[data-testid="ArrowUpwardIcon"]');
  for (let attempt = 0; attempt < 2 && !(await ascending().count()); attempt++) {
    await nameSort().click();
    if (!(await popover().count())) await sort.click();
    await popover().waitFor();
  }
  await ascending().waitFor();
  report.ascending = true;
  await page.waitForTimeout(240);
  await save('sort');
  await page.keyboard.press('Escape');
  const letter = alphaLetter('A');
  await letter.waitFor();
  const count = header.locator('.MuiChip-label').first();
  const before = await count.innerText();
  await letter.click();
  await page.waitForFunction(previous => document.querySelector('header .MuiChip-label')?.textContent.trim() !== previous, before);
  await cards.first().waitFor();
  report.alphabet = await alpha.evaluate(node => ({left: node.getBoundingClientRect().left, side: getComputedStyle(node).left,
    selected: node.querySelector('[aria-pressed="true"],.Mui-selected,.MuiButton-colorPrimary')?.textContent?.trim() ?? null}));
  report.alphabet.firstTitle = (await cards.first().locator('.cardText-first').innerText()).trim();
  report.alphabet.countBefore = before;
  report.alphabet.countAfter = await count.innerText();
  assert.notEqual(report.alphabet.countBefore, report.alphabet.countAfter);
  if (!rho) assert.ok(report.alphabet.left < 16);
  await save('alphabet');
  report.shortDirectory = [];
  for (const height of [710, 515]) {
    await page.setViewportSize({width: 1600, height});
    await page.waitForTimeout(250);
    const result = {height, present: (await alpha.count()) > 0, rendered: await alpha.isVisible()};
    if (result.rendered) {
      await alphaLetter('Z').focus();
      const box = await alphaLetter('Z').boundingBox();
      result.lastLetterFits = Boolean(box && box.y >= 0 && box.y + box.height <= height);
      if (!rho) assert.ok(result.lastLetterFits);
    }
    report.shortDirectory.push(result);
    await save(`directory-${height}`);
  }
  await page.setViewportSize({width: 1600, height: 900});
  await search.click();
  await field.waitFor();
  await page.waitForTimeout(240);
  assert.match(new URL(page.url()).hash, /^#\/search\?/);
  await field.fill(movie);
  await page.locator('#searchPage').getByText(movie, {exact: true}).first().waitFor();
  const [inputBounds, iconBounds] = await Promise.all([field.boundingBox(), search.boundingBox()]);
  report.search = {dedicatedRoute: true, scopedToLibrary: /parentId=/.test(new URL(page.url()).hash), inputBounds, iconBounds};
  report.search.fieldReceivesPointer = await field.evaluate(input => {
    const box = input.getBoundingClientRect();
    return document.elementFromPoint(box.left + box.width/2, box.top + box.height/2) === input;
  });
  assert.ok(report.search.scopedToLibrary && report.search.fieldReceivesPointer);
  if (!rho) assert.ok(inputBounds.y < 49 && inputBounds.x + inputBounds.width < iconBounds.x);
  await save('search');
  await page.goBack();
  await cards.first().waitFor();
  assert.equal(await field.count(), 0);
  report.search.backRestoredLibrary = true;
  await writeFile(join(output, `${tag}.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
} catch (error) {
  await save('failure').catch(() => undefined);
  throw error;
} finally {
  const video = page.video();
  await context.close();
  if (video) await video.saveAs(join(output, `${tag}.webm`));
  await browser.close();
}
