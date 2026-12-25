import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const dir=join(process.cwd(),'test-artifacts','interaction-refinement',process.env.RETROFIN_BROWSER || 'chrome');
mkdirSync(dir,{recursive:true});
const shot=(page:Page,name:string)=>page.screenshot({path:join(dir,`${name}.png`)});

test('shelf envelopes are uniform and selected cases use their physical format dimensions',async({page})=>{
  await page.setViewportSize({width:1440,height:1100});
  await page.goto('/');
  for(const zoom of [1,.9,1.25]){
    await page.evaluate(level=>{document.documentElement.style.zoom=String(level);},zoom);
    for(const view of ['cover','spine']){
      await page.locator(`[data-view="${view}"]`).click();
      const shelf=page.locator('[data-shelf=movies]');
      const dimensions=await shelf.locator('.case-shell').evaluateAll(items=>items.map(item=>{
        const style=getComputedStyle(item);
        return [parseFloat(style.width),parseFloat(style.height)];
      }));
      expect(new Set(dimensions.map(value=>value.join('×'))).size).toBe(1);
      await expect(shelf.locator('.case-shell.dvd').first()).toBeVisible();
      await expect(shelf.locator('.case-shell.bluray').first()).toBeVisible();
    }
  }
  await page.goto('/#night-drive');
  await expect(page.locator('.viewer-case.bluray')).toHaveCount(1);
  await expect(page.locator('.viewer-rotator')).toHaveCSS('--case-height','317px');
  await page.goto('/#moon-garden');
  await expect(page.locator('.viewer-case.dvd')).toHaveCount(1);
  await expect(page.locator('.viewer-rotator')).toHaveCSS('--case-height','355px');
  const art=await page.locator('.viewer-cover .cover-image').evaluate(el=>getComputedStyle(el).backgroundSize);
  expect(art).toMatch(/^500%(?: auto)?$/);
});

test('Continue Watching resumes the chosen episode directly and restores focus',async({page})=>{
  await page.goto('/');
  const resume=page.locator('[data-resume="atlas-house"]');
  await resume.focus();
  await expect(resume).toContainText('S1 E2 · A Room for Rain');
  await expect(resume).toContainText('41m left');
  await page.keyboard.press('Enter');
  const dialog=page.getByRole('dialog',{name:'Disc Launch demo'});
  await expect(dialog).toContainText('A Room for Rain');
  await expect(page.locator('#main')).not.toHaveClass(/detail/);
  await expect(page).not.toHaveURL(/#/);
  await page.getByRole('button',{name:'Skip animation'}).click();
  await expect(resume).toBeFocused();
  await expect(page.getByText('Simulated resume · A Room for Rain · 10:42')).toBeVisible();
  await page.emulateMedia({reducedMotion:'reduce'});
  await resume.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('Simulated resume · A Room for Rain · 10:42').last()).toBeVisible();
});

test('shelves drag horizontally while View all opens the library',async({page})=>{
  await page.setViewportSize({width:800,height:900});
  await page.goto('/');
  const shelf=page.locator('[data-shelf=movies]');
  const track=shelf.locator('.shelf-track');
  const next=shelf.getByRole('button',{name:'Next case'});
  await expect(next).toHaveCount(0);
  if(process.env.RETROFIN_INTEGRATION_TEST)await expect(page.locator('[data-open="local-reference"]')).toHaveCount(1);
  await track.scrollIntoViewIfNeeded();
  const bounds=(await track.boundingBox())!;
  await page.mouse.move(bounds.x+bounds.width*.68,bounds.y+bounds.height*.5);
  await page.mouse.down();
  await page.mouse.move(bounds.x+bounds.width*.24,bounds.y+bounds.height*.5,{steps:10});
  await page.mouse.up();
  await expect.poll(()=>track.evaluate(el=>el.scrollLeft)).toBeGreaterThan(5);
  await shelf.getByRole('button',{name:/View all New Releases \(Movies\)/}).click();
  await expect(page.getByRole('heading',{name:/Movies/}).first()).toBeVisible();
  await page.getByRole('button',{name:'Home',exact:true}).click();
  await page.setViewportSize({width:2600,height:1080});
  await expect(shelf.locator('.shelf-paging')).toHaveCount(0);
});

test('details render the selected backdrop and scroll complete cast cards at mobile width',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/#atlas-house');
  await expect(page.locator('.detail-background img')).toHaveAttribute('src','/art/backdrops/atlas-house.webp');
  await expect(page.locator('.detail-background')).toHaveCSS('position','absolute');
  await expect(page.getByText(/Drag to turn|Tap to open/i)).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Back to library'})).toHaveCSS('border-top-width','0px');
  const row=page.locator('[data-cast-track]');
  await row.focus();
  await page.keyboard.press('ArrowRight');
  const cards=row.locator('[data-cast-person]');
  await expect(row).toHaveAttribute('data-capacity','2');
  await expect(cards.first()).toBeFocused();
  const slots=await cards.evaluateAll(items=>items.slice(0,3).map(el=>el.getBoundingClientRect()));
  expect(slots[0].width).toBeGreaterThan(100);
  expect(slots[0].right).toBeLessThan(slots[1].left);
  expect(slots[1].right).toBeLessThan(slots[2].left);
  for(let i=0;i<4;i++)await page.keyboard.press('ArrowRight');
  await expect(cards.nth(4)).toBeFocused();
  await expect.poll(()=>row.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
  await expect(cards.first().locator('img')).toHaveAttribute('loading','lazy');
  await expect(cards.first().locator('small')).toBeVisible();
  await shot(page,'mobile-cast');
});

test('one viewport-contained spine preview follows hover and directional focus',async({page})=>{
  await page.setViewportSize({width:760,height:820});
  await page.goto('/');
  if(process.env.RETROFIN_INTEGRATION_TEST)await expect(page.locator('[data-open="local-reference"]')).toHaveCount(1);
  await page.locator('[data-view="spine"]').click();
  const movies=page.locator('[data-shelf=movies]');
  const first=movies.locator('.media-card').first();
  const second=movies.locator('.media-card').nth(1);
  const position=()=>second.evaluate(el=>[el.offsetLeft,el.offsetTop,el.offsetWidth,el.offsetHeight]);
  const before=await position();
  await first.hover();
  const popup=page.getByRole('tooltip');
  await expect(popup).toContainText((await first.getAttribute('aria-label'))!.replace(/^View (.*), \d+$/,'$1'));
  await expect(popup.locator('.cover-image')).toBeVisible();
  expect(await position()).toEqual(before);
  await first.focus();
  await page.keyboard.press('ArrowRight');
  await expect(second).toBeFocused();
  await expect(popup).toContainText((await second.getAttribute('aria-label'))!.replace(/^View (.*), \d+$/,'$1'));
  await expect(popup).toHaveCount(1);
  const bounds=(await popup.boundingBox())!;
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x+bounds.width).toBeLessThanOrEqual(760);
  await page.keyboard.press('Escape');
  await expect(popup).toHaveCount(0);
});

test('touch can preview a spine and activate the same title on the second tap',async({browser,baseURL})=>{
  const context=await browser.newContext({baseURL,hasTouch:true,viewport:{width:390,height:844}});
  try{
    const page=await context.newPage();
    await page.goto('/');
    await page.getByRole('combobox',{name:'Browsing view'}).selectOption('spine');
    if(process.env.RETROFIN_INTEGRATION_TEST)await expect(page.locator('[data-open="local-reference"]')).toHaveCount(1);
    const card=page.locator('[data-focus-key="movies:night-drive"]');
    await card.tap();
    await expect(page.getByRole('tooltip')).toContainText('Night Drive');
    await card.tap();
    await expect(page.getByRole('heading',{name:'Night Drive',exact:true})).toBeVisible();
  }finally {await context.close();}
});

test('header search opens on demand and profile actions remain navigable',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/#night-drive');
  const button=page.getByRole('button',{name:'Search',exact:true});
  const input=page.getByRole('searchbox');
  await expect(button).toHaveCount(1);
  await expect(input).toBeHidden();
  await button.click();
  await expect(input).toBeFocused();
  await input.fill('Atlas House');
  await page.keyboard.press('ArrowLeft');
  await expect(input).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
  await expect(page.getByRole('heading',{name:'Night Drive',exact:true})).toBeVisible();
  await button.click();
  await expect(input).toHaveValue('');
  await input.fill('Atlas House');
  await input.press('Enter');
  await expect(page.getByRole('heading',{name:/Search results/})).toBeVisible();
  await expect(page.locator('[data-open=atlas-house]')).toBeVisible();
  const more=page.getByRole('button',{name:'Profile and more options'});
  await more.click();
  await expect(page.getByRole('menuitem',{name:'Profile',exact:true})).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem',{name:'Settings',exact:true})).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem',{name:'Favorites',exact:true})).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem',{name:'Continue Watching',exact:true})).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem',{name:'Surprise Me',exact:true})).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem',{name:/Dashboard/})).toBeFocused();
  await expect(page.getByRole('menuitem',{name:/Metadata Manager/})).toBeVisible();
  await expect(page.getByRole('menuitem',{name:/Quick Connect/})).toBeVisible();
  await expect(page.getByRole('menuitem',{name:/Sign Out/})).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Dashboard requires a connected Jellyfin account.')).toBeVisible();
  await expect(more).toBeFocused();
});

test('Disc Launch aligns an opaque disc behind the player face and keeps Skip immediate',async({page})=>{
  await page.goto('/#night-drive');
  await page.locator('[data-launch]').click();
  const dialog=page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const layout=await dialog.evaluate(async el=>{
    for(const motion of el.getAnimations({subtree:true})){motion.pause();motion.currentTime=2070;}
    await new Promise(requestAnimationFrame);
    const stage=el.querySelector('.disc-launch-scene')!.getBoundingClientRect();
    const disc=el.querySelector('.launch-moving-disc')!;
    const slot=el.querySelector('.deck-slot')!.getBoundingClientRect();
    const lid=el.querySelector('.launch-lid')!.getBoundingClientRect();
    const bounds=disc.getBoundingClientRect();
    return {aligned:bounds.left>slot.left && bounds.right<slot.right,
      overlaps:bounds.top<slot.top && bounds.bottom>slot.top,
      occluded:Number(getComputedStyle(disc.parentElement!).zIndex)<Number(getComputedStyle(el.querySelector('.launch-deck')!).zIndex),
      opaque:getComputedStyle(disc).opacity==='1',lidInStage:lid.left>=stage.left-2};
  });
  expect(layout).toEqual({aligned:true,overlaps:true,occluded:true,opaque:true,lidInStage:true});
  await shot(page,'disc-insertion');
  await page.getByRole('button',{name:'Skip animation'}).click();
  await expect(dialog).toHaveCount(0);
});
