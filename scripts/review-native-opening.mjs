import {loginNativeFixture} from './native-review-login.mjs';
import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium, firefox, webkit} from '@playwright/test';
import sharp from 'sharp';

const origin = 'http://127.0.0.1:5186';
const output = process.env.RETROFIN_PHYSICAL_EVIDENCE ?? 'test-artifacts/live-psi/private';
const engine = process.env.RETROFIN_BROWSER ?? 'chrome';
const browserType = {chrome: chromium, firefox, webkit}[engine];
const turning = process.env.RETROFIN_PHYSICAL_PROFILE === 'turn';
const cassette = process.env.RETROFIN_PHYSICAL_PROFILE === 'vhs';
const menuTurning = process.env.RETROFIN_PHYSICAL_PROFILE === 'menu-turn';
const reduced = process.env.RETROFIN_PHYSICAL_REDUCED_MOTION === '1';
const record = process.env.RETROFIN_PHYSICAL_RECORD === '1';
const touch = process.env.RETROFIN_PHYSICAL_LAYOUT === 'touch';
const viewport = touch || process.env.RETROFIN_PHYSICAL_LAYOUT === 'narrow'
  ? {width: 430, height: 900}
  : {width: 1600, height: 900};
const name = [process.env.RETROFIN_PHYSICAL_THEME ?? 'store', turning ? 'turn' : menuTurning ? 'menu-turn' : 'opening', engine, touch ? 'touch' : viewport.width, reduced ? 'reduced' : 'motion'].join('-');

const fixture = process.env.RETROFIN_XI_FIXTURE_SERVER;
assert.ok(fixture && browserType, 'Supply the isolated fixture identity and a supported browser.');
const identity = await fetch(`${origin}/System/Info/Public`, {redirect: 'error'}).then(response => response.json());
assert.equal(identity.ServerName ?? identity.serverName, fixture);
assert.match(identity.Version ?? identity.version, /^12\.1\./);
const sheet = await fetch(`${origin}/Branding/Css.css`, {redirect: 'error'}).then(response => response.text());
assert.ok(sheet.includes('RetroFin CSS v1.0.0-rc.2'));
assert.equal(/--rf-inspection-turn:\s*1/.test(sheet), turning);
assert.equal(/--rf-case-turn-delay:\s*(?:1390ms|1\.39s)/.test(sheet), menuTurning);
await mkdir(output, {recursive: true, mode: 0o700});

const browser = await browserType.launch(engine === 'chrome' ? {channel: 'chrome', args: [
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
]} : {});
const contextOptions = {
  viewport,
  hasTouch: touch,
  isMobile: touch && engine !== 'firefox',
  reducedMotion: reduced ? 'reduce' : 'no-preference',
};
async function reviewPage(options = {}) {
  const context = await browser.newContext({...contextOptions, ...options});
  await context.route(url => url.origin !== origin, route => route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  return page;
}

let page = await reviewPage();
let details;
let hero;
let cover;
const report = {engine, turning, reduced, viewport};
const save = label => page.screenshot({path: join(output, `${name}-${label}.png`)});

async function stats() {
  return hero.evaluate(card => {
    const box = card.querySelector('.cardBox');
    const lid = box.querySelector('.cardScalable');
    const inside = getComputedStyle(lid.querySelector('.cardPadder'), '::before');
    const disc = getComputedStyle(box, '::before');
    const tray = getComputedStyle(box, '::after');
    const matrix = new DOMMatrixReadOnly(getComputedStyle(lid).transform);
    const camera = new DOMMatrixReadOnly(getComputedStyle(card).transform);
    const bounds = card.parentElement.getBoundingClientRect();
    return {
      hinge: Math.atan2(matrix.m31, matrix.m11) * 180 / Math.PI,
      yaw: Math.atan2(camera.m31, camera.m11) * 180 / Math.PI,
      translate: disc.translate,
      rotation: disc.rotate,
      spin: disc.animationPlayState,
      animation: disc.animationName,
      discOptical: disc.backgroundImage.includes('radial-gradient') && disc.backgroundImage.includes('url('),
      discVisibility: disc.visibility,
      trayMaterial: tray.backgroundImage.includes('radial-gradient'),
      inside: inside.backfaceVisibility,
      liner: Number(inside.opacity),
      foilTime: disc.animationDuration,
      mediaRight: bounds.right,
      metadataLeft: card.closest('#itemDetailPage').querySelector('.detailRibbon').getBoundingClientRect().left,
    };
  });
}

try {
  await loginNativeFixture(page, origin);
  await page.locator('.homeSectionsContainer .card:visible').first().waitFor();
  await page.getByText('Movies', {exact: true}).filter({visible: true}).first().click();
  const item = page.locator('#moviesPage:visible .itemsContainer .card[data-type="Movie"]').getByText('Orchard Signal', {exact: true});
  await page.waitForTimeout(460);
  await save('movies');
  const shelf = page.locator('#moviesPage:visible .card[data-type="Movie"]').filter({hasText: 'Orchard Signal'}).first().locator('.cardScalable');
  if (!touch) {
    await shelf.hover();
    await page.waitForTimeout(240);
    await save('shelf-hover');
  }
  await item.click();
  await page.getByText('Listen after midnight.', {exact: true}).waitFor();
  if (record) {
    const detailsUrl = page.url();
    const loginContext = page.context();
    // Begin recording after sign-in. Keep the synthetic session in memory.
    page = await reviewPage({
      storageState: await loginContext.storageState(),
      recordVideo: {dir: join(output, 'raw'), size: {width: 1600, height: 900}},
    });
    await page.goto(detailsUrl, {waitUntil: 'domcontentloaded'});
    await page.getByText('Listen after midnight.', {exact: true}).waitFor();
  }
  await page.mouse.move(15, 13);
  details = page.locator('#itemDetailPage:visible');
  hero = details.locator('.detailImageContainer.hide-mobile .portraitCard:visible');
  await hero.waitFor();
  await page.waitForFunction(() => {
    const image = document.querySelector('#itemDetailPage .detailImageContainer.hide-mobile .cardImageContainer');
    return image && getComputedStyle(image).backgroundImage !== 'none';
  });
  await page.waitForTimeout(1380);
  report.closed = await stats();
  assert.ok(Math.abs(report.closed.hinge) < 1, JSON.stringify(report.closed));
  assert.equal(report.closed.discOptical,true);
  assert.ok(report.closed.trayMaterial && report.closed.inside === 'hidden');
  assert.ok(report.closed.mediaRight <= report.closed.metadataLeft + 1);
  cover = await hero.boundingBox();
  const closed = await save('closed');
  report.closed.frontPixels = await fraction(closed, [.2,.14,.52,.18],
    (red, green, blue) => red > 90 && red > green * 1.17 && red > blue * 1.15);
  assert.ok(report.closed.frontPixels > .12, 'The native front artwork must be visible over the closed tray.');
  if (cassette) {
    await page.mouse.move(cover.x + cover.width / 2, cover.y + cover.height / 2);
    await page.waitForTimeout(1250);
    report.cassette = await stats();
    assert.equal(report.cassette.discVisibility,'hidden');
    assert.equal(report.cassette.hinge,report.closed.hinge);
    await save('slipcover');
  } else if (touch) {
    await page.touchscreen.tap(cover.x + cover.width / 2, cover.y + cover.height / 2);
    await page.waitForTimeout(1250);
    report.touch = await stats();
    assert.equal(report.touch.hinge, report.closed.hinge);
    await save('touch');
  } else {
    await inspect();
    if (menuTurning) await inspectionWithMenuFocus();
    else if (!turning && !reduced) await sections();
  }
  await writeFile(join(output, `${name}.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({name, ...report}));
} finally {
  const video = page.video();
  await page.context().close();
  if (video) await video.saveAs(join(output, `${name}.webm`));
  await browser.close();
}

// The fixed fictional fixture lets us verify actual compositing in addition
// to matrices. Some engines report the intended transforms on hidden surfaces.
async function fraction(screenshot, [x, y, width, height], matches) {
  const {data, info} = await sharp(screenshot).extract({
    left: Math.round(cover.x + cover.width * x),
    top: Math.round(cover.y + cover.height * y),
    width: Math.round(cover.width * width),
    height: Math.round(cover.height * height),
  }).removeAlpha().raw().toBuffer({resolveWithObject: true});
  let matching = 0;
  for (let offset = 0; offset < data.length; offset += info.channels) {
    if (matches(data[offset], data[offset + 1], data[offset + 2])) matching++;
  }
  return matching / (info.width * info.height);
}

async function inspect() {
  if (record) await page.waitForTimeout(800);

  // Hold the pointer over the original cover location, even as the lid moves.
  await page.mouse.move(cover.x + cover.width * .55, cover.y + cover.height * .29);
  if (turning) {
    await page.waitForTimeout(275);
    report.lift = await stats();
    await save('turn-start');
    await page.waitForTimeout(925);
  } else {
    if (!reduced) {
      await page.waitForFunction(() => {
        const lid = document.querySelector('#itemDetailPage .detailImageContainer.hide-mobile .cardScalable');
        const matrix = new DOMMatrixReadOnly(getComputedStyle(lid).transform);
        const hinge = -Math.atan2(matrix.m31,matrix.m11) * 180 / Math.PI;
        return hinge > 95 && hinge < 138;
      });
    }
    report.lift = await stats();
    report.seated = report.lift;
    if (!reduced) assert.equal(report.seated.translate, report.closed.translate);
    const seated = await save('hinge');
    await writeFile(join(output, `${name}-seated.png`), seated);
    if (!reduced) {
      await page.waitForFunction(() => {
        const box = document.querySelector('#itemDetailPage .detailImageContainer.hide-mobile .cardBox');
        return parseFloat(getComputedStyle(box,'::before').translate) > .18;
      });
      report.releasing = await stats();
      await save('lifting');
      await page.waitForTimeout(740);
    }
  }
  report.open = await stats();
  const rendered = await save(turning ? 'turn-side' : 'open');

  if (turning) {
    if (reduced) assert.equal(report.open.yaw, report.closed.yaw);
    else assert.ok(Math.abs(report.open.yaw - report.closed.yaw) > 25);
    assert.equal(report.open.hinge, report.closed.hinge);
    await page.waitForTimeout(1100);
    report.reverse = await stats();
    const rear = await save('turn-back');
    if (!reduced) {
      report.reverse.frontPixels = await fraction(rear, [.25,.2,.4,.35],
        (red, green, blue) => red > 90 && red > green * 1.17 && red > blue * 1.15);
      assert.ok(report.reverse.frontPixels < .09, 'The rear sleeve must occlude the mirrored front artwork.');
    }
    await page.waitForTimeout(2500);
    await save('turn-complete');
    if (!reduced) assert.ok(Math.abs(report.reverse.yaw - report.closed.yaw) > 120);
  } else {
    assert.ok(report.open.hinge < -140, 'The lid must expose its inside and the tray.');
    cover = await hero.boundingBox();
    report.open.paperPixels = await fraction(rendered, [-.65,.28,.32,.44],
      (red, green, blue) => red > 144 && red >= green && green - blue > 11);
    report.open.foilPixels = await fraction(rendered, [.43,.28,.37,.35],
      (red, green, blue) => Math.min(red, green, blue) > 118);
    assert.ok(report.open.paperPixels > .26, 'The inner paper must face the viewer.');
    assert.ok(report.open.foilPixels > .45, 'The disc must be drawn in front of the tray.');
    assert.notEqual(report.open.translate, report.closed.translate);
    if (!reduced) assert.ok(report.lift.hinge < -15 && report.lift.hinge > -140);
    await page.waitForTimeout(1250);
    report.spun = await stats();
    await save('rotated');
    if (reduced) {
      assert.equal(report.open.animation, 'none');
      assert.equal(report.lift.hinge, report.open.hinge);
      assert.equal(report.open.rotation, report.spun.rotation);
    } else {
      assert.equal(report.open.spin, 'running');
      assert.equal(report.closed.spin, 'paused');
      assert.notEqual(report.open.rotation, report.spun.rotation);
    }
    if (record) await page.waitForTimeout(2550);
  }

  await page.mouse.move(15, 13);
  if (!turning && !reduced) {
    await page.waitForFunction(() => {
      const hero = document.querySelector('#itemDetailPage .detailImageContainer.hide-mobile .portraitCard');
      const style = getComputedStyle(hero);
      return Number(style.getPropertyValue('--rf-case-progress')) <= .659;
    });
  } else {
    await page.waitForTimeout(470);
  }
  report.reseated = await stats();
  // WebKit's full-page raster can last as long as the hinge transition.
  // Capture the intermediate close first there. Chrome supplies both stills.
  if (engine !== 'webkit' || turning || reduced) await save('reseated');
  if (!turning && !reduced) {
    assert.equal(report.reseated.translate, report.closed.translate);
    assert.ok(report.reseated.hinge < -128);
  }
  if (!reduced && !turning) {
    const closing = await page.waitForFunction(() => {
      const lid = document.querySelector('#itemDetailPage .detailImageContainer.hide-mobile .cardScalable');
      const matrix = new DOMMatrixReadOnly(getComputedStyle(lid).transform);
      const angle = -Math.atan2(matrix.m31,matrix.m11) * 180 / Math.PI;
      return angle < 120 && angle > 1 ? angle : false;
    });
    report.returning = {hinge: -(await closing.jsonValue())};
    await closing.dispose();
  } else {
    report.returning = await stats();
  }
  await save('closing');
  await page.waitForTimeout(720);
  report.returned = await stats();
  assert.ok(Math.abs(report.returned.hinge) < 1);
  assert.equal(report.returned.translate, report.closed.translate);
  await save('returned');

  if (!turning) {
    const play = details.locator('.mainDetailButtons .btnPlay:visible');
    await page.keyboard.press('Tab');
    await play.focus();
    assert.ok(await play.evaluate(button => button.matches(':focus-visible')));
    await page.waitForTimeout(1660);
    report.keyboard = await stats();
    assert.ok(report.keyboard.hinge < -140);
    assert.ok(await play.isEnabled());
    await save('keyboard');
    for (let i = 0; i < 12; i++) {
      if (!(await details.locator('.mainDetailButtons :focus-visible').count())) break;
      await page.keyboard.press('Tab');
    }
    await page.waitForTimeout(1500);
    report.keyboardReturned = await stats();
    assert.ok(Math.abs(report.keyboardReturned.hinge) < 1);
    await save('keyboard-returned');
  }
}


async function sections() {
  const cast = details.locator('#castContent');
  const first = cast.locator('.personCard').first();
  await first.waitFor();
  await cast.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => [...document.querySelectorAll('#castContent [data-type="Actor"] .cardImageContainer')].slice(0,4)
    .filter(image => getComputedStyle(image).backgroundImage.includes('/Images/Primary')).length >= 4);
  report.cast = await cast.locator('.personCard').evaluateAll(people => people.map(person => ({
    role: person.dataset.type,
    description: person.textContent.trim().replace(/\s+/g,' '),
    portrait: getComputedStyle(person.querySelector('.cardImageContainer')).backgroundImage.includes('/Images/Primary'),
  })));
  assert.ok(report.cast.some(person => person.role === 'Director'));
  assert.ok(report.cast.some(person => person.role === 'Writer'));
  await save('cast');
  const related = details.locator('#similarCollapsible:not(.hide)');
  await related.scrollIntoViewIfNeeded();
  await related.locator('.card[data-type="Movie"]').first().waitFor();
  await page.waitForTimeout(420);
  await save('related');
  const rail = related.locator('.emby-scroller');
  const scrolled = () => rail.evaluate(node=>node.getScrollPosition?.() ?? node.scrollLeft);
  const initial = await scrolled();
  const next = related.locator('.emby-scrollbuttons-button[data-direction=right]');
  if (await next.isVisible()) {
    await next.click();
    await page.waitForFunction(start=>{
      const scroller=document.querySelector('#similarCollapsible .emby-scroller');
      return Math.abs((scroller.getScrollPosition?.() ?? scroller.scrollLeft)-start)>10;
    },initial);
    report.relatedScroll = await scrolled();
  }
  const movieDetails = page.url();
  await first.getByText('Rowan Vale', {exact:true}).click();
  await page.waitForURL(url=>url.href!==movieDetails);
  report.personNavigation = true;
}

async function inspectionWithMenuFocus() {
  const more = details.locator('.mainDetailButtons .btnMoreCommands:visible');
  await page.keyboard.press('Tab');
  await more.focus();
  assert.ok(await more.evaluate(node=>node.matches(':focus-visible')));
  await page.waitForTimeout(2680);
  report.menuTurn = await stats();
  assert.ok(Math.abs(report.menuTurn.yaw - report.closed.yaw) > 25);
  assert.ok(Math.abs(report.menuTurn.hinge) < 1);
  await save('menu-turn');
  await more.press('Enter');
  await page.locator('.actionSheet:visible,.dialog:visible,[role="menu"]:visible').first().waitFor();
  report.nativeMenu = true;
}
