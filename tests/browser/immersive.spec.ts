import { expect, test } from '@playwright/test';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const shots = join(process.cwd(),'test-artifacts','screenshots');
mkdirSync(shots,{recursive:true});
const shot = (page: import('@playwright/test').Page, name: string) => page.screenshot({path:join(shots,`${name}.png`),animations:'disabled'});

test('home sections follow the required order and use distinct card types', async ({page}) => {
  await page.setViewportSize({width:1920,height:1080});
  await page.goto('/');
  await expect(page.locator('.browse-row')).toHaveCount(5);
  await expect(page.locator('.browse-row').evaluateAll(rows=>rows.map(row=>row.getAttribute('data-shelf')))).resolves.toEqual(['continue','movies','series','collections','live']);
  await expect(page.locator('.continue-card')).toHaveCount(3);
  await expect(page.locator('.channel-card')).toHaveCount(4);
  await expect(page.locator('.live-section .case-shell')).toHaveCount(0);
  await shot(page,'homepage-1920');
  await page.locator('[data-view="cover"]').click();
  await shot(page,'cover-view');
  await page.locator('[data-view="spine"]').click();
  await shot(page,'spine-view');
  await page.locator('[data-view="showcase"]').click();
  await shot(page,'showcase-view');
});

test('directional focus moves by shelf and returns from details', async ({page}) => {
  await page.setViewportSize({width:1920,height:1080});
  await page.goto('/');
  const first=page.locator('.browse-target[tabindex="0"]');
  await first.focus();
  const start=await first.getAttribute('data-focus-key');
  await page.keyboard.press('ArrowRight');
  const right=await page.locator('.browse-target:focus').getAttribute('data-focus-key');
  expect(right).not.toBe(start);
  await page.keyboard.press('ArrowDown');
  const down=await page.locator('.browse-target:focus').getAttribute('data-focus-key');
  expect(down?.startsWith('movies:')).toBeTruthy();
  await shot(page,'remote-focus');
  await page.keyboard.press('Enter');
  await expect(page.locator('.detail')).toBeVisible();
  await page.getByRole('button',{name:'Back to library'}).click();
  await expect(page.locator(`[data-focus-key="${down}"]`)).toBeFocused();
  await expect(page.locator('.browse-target[tabindex="0"]')).toHaveCount(1);
});

test('details, geometry and remote viewer controls', async ({page}) => {
  await page.setViewportSize({width:1920,height:1080});
  await page.goto('/#night-drive');
  await expect(page.locator('.viewer-top')).toHaveCount(1);
  await expect(page.locator('.viewer-bottom')).toHaveCount(1);
  await expect(page.locator('.viewer-outer')).toHaveCount(1);
  await expect(page.locator('.disc-hub')).toHaveCount(1);
  await expect(page.locator('.viewer-rotator')).toHaveCSS('--case-height','317px');
  await shot(page,'movie-details');
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await expect(page.locator('.viewer-rotator')).toHaveClass(/face-back/);
  await expect(page.locator('.viewer-rotator')).toHaveCSS('--angle','180deg');
  await page.getByRole('button',{name:'Spine',exact:true}).click();
  await expect(page.locator('.viewer-rotator')).toHaveCSS('--angle','-90deg');
  await page.getByRole('button',{name:'Open',exact:true}).click();
  await expect(page.locator('.viewer-rotator')).toHaveClass(/is-open/);
  await page.locator('.viewer-rotator').focus();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button',{name:'Exit inspection'})).toBeFocused();
  await page.getByRole('button',{name:'Exit inspection'}).click();
  await expect(page.getByRole('button',{name:'Back to library'})).toBeFocused();
  await expect(page.locator('.related .case-shell')).toHaveCount(5);
  await shot(page,'more-like-this');
});

test('series, television mode and mobile layout', async ({page}) => {
  await page.setViewportSize({width:3840,height:2160});
  await page.goto('/');
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.locator('[data-settings-category="TV Mode"]').click();
  await page.locator('[data-presentation-mode]').selectOption('tenfoot');
  await page.getByRole('button',{name:'Home',exact:true}).click();
  await expect(page.locator('#app')).toHaveAttribute('data-mode','tenfoot');
  await shot(page,'television-mode-4k');
  await page.goto('/#atlas-house');
  await expect(page.getByText('Seasons & episodes')).toBeVisible();
  await expect(page.locator('.cast-person')).toHaveCount(4);
  await shot(page,'television-details');
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('button',{name:'Back to library'}).click();
  await shot(page,'mobile-home');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBeTruthy();
});

test('local Spectre wrap maps front, back, spine and open case without tracking art', async ({page}) => {
  test.skip(!existsSync('references/spectre-full-wrap.webp'), 'Local reference artwork is not distributed with the repository');
  await page.setViewportSize({width:1920,height:1080});
  await page.goto('/');
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.locator('[data-override-title]').selectOption('night-drive');
  await page.locator('[data-override-format]').selectOption('DVD');
  await page.locator('[data-settings-category="Artwork"]').click();
  await page.locator('[data-wrap-title]').selectOption('night-drive');
  await page.locator('[data-wrap-file]').setInputFiles('references/spectre-full-wrap.webp');
  await page.locator('[data-crop="backEnd"]').fill('47.36');
  await page.locator('[data-crop="backEnd"]').dispatchEvent('change');
  await page.locator('[data-crop="spineEnd"]').fill('52.64');
  await page.locator('[data-crop="spineEnd"]').dispatchEvent('change');
  await page.getByRole('button',{name:'Home',exact:true}).click();
  await page.locator('[data-focus-key="movies:night-drive"]').click();
  await expect(page.locator('.viewer-case')).toHaveClass(/has-wrap/);
  await shot(page,'spectre-three-quarter');
  await page.getByRole('button',{name:'Front',exact:true}).click();
  await shot(page,'spectre-front');
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await page.waitForTimeout(450);
  await expect(page.locator('.viewer-rotator')).toHaveClass(/face-back/);
  expect(await page.locator('.viewer-stage').evaluate(element => getComputedStyle(element,'::after').backgroundImage)).toContain('blob:');
  await shot(page,'spectre-back');
  await page.getByRole('button',{name:'Spine',exact:true}).click();
  await expect(page.locator('.viewer-rotator')).toHaveClass(/face-spine/);
  expect(await page.locator('.viewer-stage').evaluate(element => getComputedStyle(element,'::after').backgroundImage)).toContain('blob:');
  await shot(page,'spectre-spine');
  await page.getByRole('button',{name:'Open',exact:true}).click();
  await shot(page,'spectre-open');
});

test('Disc Launch remains skippable and reports simulated playback', async ({page}) => {
  await page.goto('/');
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.locator('[data-settings-category="RetroFin animations"]').click();
  await page.locator('[data-launch-mode]').selectOption('full');
  await page.goto('/#night-drive');
  await page.getByRole('button',{name:/Resume demo/}).click();
  await expect(page.locator('.launch-player')).toBeVisible();
  await shot(page,'disc-launch');
  await page.getByRole('button',{name:'Skip animation'}).click();
  await expect(page.getByText('Jellyfin playback is not connected yet.')).toBeVisible();
});
