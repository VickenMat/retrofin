import {stepDemoWall} from './library-controls';
import { expect, test, type Page } from '@playwright/test';
import type { LibraryDestination } from '../../src/data/home.ts';

async function visit(page:Page,path='/') {
  await page.goto(path);
  if(path==='/'&&process.env.RETROFIN_INTEGRATION_TEST)await expect(page.locator('[data-open="local-reference"]')).toHaveCount(1);
}
async function finishTurn(page:Page) {
  await page.locator('.viewer-rotator').evaluate(el=>el.getAnimations()[0].finish());
}

test('the default Home opens full libraries and keeps release and resume shelves separate',async({page})=>{
  await visit(page);
  await expect(page.getByRole('heading',{name:'Your Collection',level:1})).toBeVisible();
  const shelves=page.locator('#main .browse-row');
  expect(await shelves.evaluateAll(rows=>rows.map(row=>row.getAttribute('data-shelf')))).toEqual(['libraries','continue','movies','series','live']);
  await expect(page.locator('.library-destinations .media-card')).toHaveCount(4);
  await expect(page.locator('.library-shortcuts')).toHaveCount(0);
  expect(await page.locator('.view-all').evaluateAll(nodes=>nodes.every(node=>node.textContent?.trim()==='View all'))).toBe(true);
  await page.getByRole('button',{name:'Open Movies library',exact:true}).click();
  await expect(page.getByRole('button',{name:'Alphabetical A-Z'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Cover view'})).toBeVisible();
  await page.getByRole('button',{name:'Alphabetical A-Z'}).click();
  const cases=page.locator('.wall-track [data-open]');
  await expect(cases.first()).toHaveAttribute('data-open','borrowed-time');
});

test('custom library labels and restricted access apply to navigation, the wall and direct details',async({page})=>{
  await visit(page);
  await page.evaluate(()=>{
    const dev=window as Window&{__retrofinBenchmark:{setLibraries:(entries:LibraryDestination[])=>void}};
    dev.__retrofinBenchmark.setLibraries([
      {id:'late',kind:'movies',name:'Late Shift',itemIds:new Set(['night-drive','last-broadcast'])},
      {id:'other',kind:'movies',name:'The Vault',itemIds:new Set(['moon-garden'])},
      {id:'blocked',kind:'series',name:'Private Shows',allowed:false},
      {id:'live',kind:'live',name:'Live TV',allowed:false}
    ]);
  });
  await expect(page.locator('.library-destinations .media-card')).toHaveCount(2);
  await expect(page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Live TV'})).toHaveCount(0);
  await expect(page.locator('[data-shelf=live]')).toHaveCount(0);
  await page.getByRole('button',{name:'Open Late Shift library'}).click();
  await expect(page.getByRole('heading',{name:'Late Shift',level:1})).toBeVisible();
  await page.getByRole('button',{name:'Alphabetical A-Z'}).click();
  expect(await page.locator('.wall-track [data-open]').evaluateAll(cards=>cards.map(card=>card.getAttribute('data-open')))).toEqual(['night-drive','last-broadcast']);
  await page.evaluate(()=>history.pushState({},'','#atlas-house'));
  await page.evaluate(()=>window.dispatchEvent(new PopStateEvent('popstate')));
  await expect(page.locator('.viewer-stage')).toHaveCount(0);
});

test('Home sections can be removed, restored, added, moved and reset',async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.locator('[data-settings-category="Browsing"]').click();
  await page.getByRole('button',{name:'Remove Continue Watching'}).click();
  await page.getByRole('button',{name:'Add Continue Watching'}).click();
  await page.getByRole('button',{name:'Add Recently Added (Shows)'}).click();
  await page.getByRole('button',{name:'Move Recently Added (Shows) up'}).click();
  await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Home'}).click();
  expect(await page.locator('.browse-row').evaluateAll(rows=>rows.map(row=>row.getAttribute('data-shelf')))).toEqual(['libraries','movies','series','live','added-series','continue']);
  await page.reload();
  await expect(page.getByRole('heading',{name:'Recently Added (Shows)'})).toBeVisible();
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.locator('[data-settings-category="Browsing"]').click();
  await page.getByRole('button',{name:'Reset to defaults'}).click();
  await expect(page.locator('.home-order-list li').first()).toContainText('Your Collection');
  await expect(page.locator('.home-order-list li').nth(1)).toContainText('Continue Watching');
});

for(const {width,height} of [{width:1440,height:900},{width:1920,height:1080},{width:3840,height:2160}]){
  test(`wall shows three full rows and keeps more titles below ${width} × ${height}`,async({page})=>{
    await page.setViewportSize({width,height});
    await page.goto('/');
    await page.evaluate(()=>{
      (window as Window&{__retrofinBenchmark:{setSyntheticCount:(count:number)=>void}}).__retrofinBenchmark.setSyntheticCount(144);
    });
    const rows=page.locator('.wall-shelf');
    await expect(rows.nth(3)).toBeAttached();
    const rowBottom=(index:number)=>rows.nth(index).evaluate(el=>el.getBoundingClientRect().bottom);
    await expect.poll(()=>rowBottom(3)).toBeGreaterThan(height);
    expect(await rowBottom(2)).toBeLessThanOrEqual(height);
    const first=rows.first().locator('.media-card').first();
    await first.focus();
    await page.keyboard.press('ArrowRight');
    await expect(rows.first().locator('.media-card').nth(1)).toBeFocused();
    const gap=await rows.first().locator('.case-shell').first().evaluate(shell=>shell.getBoundingClientRect().top-shell.closest('.wall-track')!.getBoundingClientRect().top);
    expect(gap).toBeGreaterThan(0);
    await stepDemoWall(page);
    await expect(page.locator('.wall-track .browse-target').nth(48)).toBeFocused();
  });
}

test('one front-to-front turn opens a chapter insert, then manual Close keeps it closed',async({page})=>{
  await visit(page,'/#night-drive');
  const stage=page.locator('.viewer-stage'), rotator=page.locator('.viewer-rotator');
  await expect(stage).toHaveAttribute('data-reveal','turn');
  await expect(stage).not.toHaveClass(/case-open/);
  const keyframes=await rotator.evaluate(el=>(el.getAnimations()[0].effect as KeyframeEffect).getKeyframes().map(frame=>frame.transform));
  expect(keyframes).toEqual(['rotateY(0deg)','rotateY(360deg)']);
  await finishTurn(page);
  await expect(stage).toHaveClass(/case-open/);
  await expect(stage).toHaveAttribute('data-reveal','done');
  await expect(page.locator('.case-insert')).toContainText('The Late Shift');
  await page.getByRole('button',{name:'Close case',exact:true}).click();
  await expect(stage).not.toHaveClass(/case-open/);
  await expect(stage).toHaveAttribute('data-rotating','false');
  expect(await rotator.evaluate(el=>el.getAnimations().length)).toBe(0);
});

test('manual Open and reduced motion use the same insert without rearming the reveal',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await visit(page,'/#atlas-house');
  await expect(page.locator('.viewer-stage')).toHaveAttribute('data-rotating','false');
  await page.getByRole('button',{name:'Open case',exact:true}).click();
  await expect(page.locator('.case-insert')).toContainText('The Key in the Wall');
  await page.locator('[data-season]').selectOption('2');
  await expect(page.locator('.case-insert')).toContainText('The Seventh Door');
  await visit(page,'/#moon-garden');
  await page.getByRole('button',{name:'Open case',exact:true}).click();
  await expect(page.locator('.case-insert')).toContainText('The Moon Garden');
  await expect(page.locator('.case-insert .art-leaf')).toBeAttached();
});

test('the private artwork fixture uses its own cover when chapter metadata is absent',async({page})=>{
  test.skip(!process.env.RETROFIN_INTEGRATION_TEST,'Local Cover Engine fixture required.');
  await page.goto('/#local-reference');
  await expect(page.locator('.viewer-cover .authentic-front')).toHaveAttribute('src',/front_1280$/);
  await page.getByRole('button',{name:'Open case',exact:true}).click();
  await expect(page.locator('.case-insert')).toContainText('Spectre');
  await expect(page.locator('.case-insert .art-leaf img')).toHaveAttribute('src',/front_1280$/);
  await expect(page.locator('.case-insert')).not.toContainText('The Late Shift');
});

test('room photography loads only for the chosen theme and brand icons use the supplied files',async({page})=>{
  const rooms:string[]=[];
  await page.addInitScript(()=>localStorage.setItem('retrofin:settings',JSON.stringify({theme:'collector'})));
  page.on('request',request=>{if(/\/art\/studio\/(store|modern|theater).webp$/.test(request.url()))rooms.push(new URL(request.url()).pathname);});
  await page.goto('/');
  await expect(page.locator('.brand picture img')).toHaveAttribute('src',/retrofin-ink\.svg$/);
  await expect(page.locator('link[rel=icon]')).toHaveAttribute('href',/mark\.svg$/);
  await expect.poll(()=>rooms.includes('/art/studio/modern.webp')).toBe(true);
  expect([...new Set(rooms)]).toEqual(['/art/studio/modern.webp']);
});

test('the wall keeps its sorted order and a bounded window through forward and previous batches',async({page})=>{
  await page.goto('/');
  await page.evaluate(()=>{
    (window as Window&{__retrofinBenchmark:{setSyntheticCount:(count:number)=>void}}).__retrofinBenchmark.setSyntheticCount(320);
  });
  for(let i=0;i<4;i++)await stepDemoWall(page);
  const items=page.locator('.wall-track [data-open]');
  await expect(items).toHaveCount(144);
  await expect(items.first()).toHaveAttribute('data-open','synthetic-96');
  await expect(page.locator('.wall-track :focus')).toHaveAttribute('data-open','synthetic-192');
  await stepDemoWall(page,false);
  await expect(items.first()).toHaveAttribute('data-open','synthetic-48');
  await expect(page.locator('.wall-track :focus')).toHaveAttribute('data-open','synthetic-48');
});

test('resizing a wall redistributes the existing cases and retains focused media',async({page})=>{
  await page.setViewportSize({width:1920,height:1080});
  await visit(page);
  await page.evaluate(()=>{
    (window as Window&{__retrofinBenchmark:{setSyntheticCount:(count:number)=>void}}).__retrofinBenchmark.setSyntheticCount(144);
  });
  const firstRow=page.locator('.wall-track').first();
  const before=await firstRow.locator('.media-card').count();
  const target=page.locator('[data-open="synthetic-3"]');
  await target.evaluate(card=>card.setAttribute('data-original-node','true'));
  await target.focus();
  await page.setViewportSize({width:390,height:844});
  await expect(firstRow.locator('.media-card')).not.toHaveCount(before);
  await expect(target).toHaveAttribute('data-original-node','true');
  await expect(target).toBeFocused();
});

test('Collections and Live TV open alphabetical physical walls with a separate channel guide',async({page})=>{
  await visit(page);
  await page.getByRole('button',{name:'Open Collections library',exact:true}).click();
  await expect(page.locator('.wall-track [data-collection]').first()).toHaveAttribute('data-collection','after-dark');
  await page.getByRole('button',{name:'Ascending sort order',exact:true}).click();
  await expect(page.locator('.wall-track [data-collection]').first()).toHaveAttribute('data-collection','quiet-wonders');
  await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Live TV',exact:true}).click();
  await expect(page.locator('.wall-track [data-channel]').first()).toHaveAttribute('data-channel','after-dark-tv');
  await page.getByRole('button',{name:'Program guide',exact:true}).click();
  await expect(page.locator('.live-guide')).toHaveAttribute('open','');
  await expect(page.locator('.live-guide')).toContainText('Mystery Night');
});
