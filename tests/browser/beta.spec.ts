import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const shots = join(process.cwd(),'test-artifacts','beta',process.env.RETROFIN_BROWSER || 'chrome');
mkdirSync(shots,{recursive:true});

test('each theme and the configured brand survive reload', async ({page}) => {
  await page.setViewportSize({width:1440,height:1000});
  await page.goto('/');
  await expect(page.locator('#app')).toHaveAttribute('data-theme','store');
  for (const theme of ['store','collector','theater']) {
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    await page.locator('[data-beta-theme]').selectOption(theme);
    await page.locator('[data-beta-brand]').selectOption('server');
    await page.reload();
    await expect(page.locator('#app')).toHaveAttribute('data-theme',theme);
    await expect(page.locator('.brand')).toContainText('Jellyfin');
    await page.screenshot({path:join(shots,`theme-${theme}.png`)});
  }
});

test('shelves settle on complete items and keep the selected case after resize', async ({page})=>{
  await page.setViewportSize({width:450,height:920});
  await page.goto('/');
  const shelf = page.locator('[data-shelf=movies] .shelf-track');
  if(process.env.RETROFIN_INTEGRATION_TEST)await expect(page.locator('[data-open="local-reference"]')).toHaveCount(1);
  const layout = () => shelf.evaluate(el=>{
    const viewport=el.getBoundingClientRect();
    const cards=[...el.querySelectorAll('.media-card')].filter(card=>Number(getComputedStyle(card).opacity)>0).map(card=>card.getBoundingClientRect());
    return {full:cards.filter(card=>card.left>=viewport.left-1&&card.right<=viewport.right+1).length,
      clipped:cards.filter(card=>card.right>viewport.left+1&&card.left<viewport.right-1&&(card.left<viewport.left-1||card.right>viewport.right+1)).length};
  });
  await expect.poll(layout).toMatchObject({clipped:0});
  await shelf.evaluate(el=>el.scrollTo({left:el.scrollWidth,behavior:'instant'}));
  await expect.poll(()=>shelf.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
  await expect.poll(layout).toMatchObject({clipped:0});
  const card=shelf.locator('.media-card').nth(1);
  await card.focus();
  await page.setViewportSize({width:390,height:844});
  await expect(card).toBeFocused();
  await page.keyboard.press('Enter');
  await page.getByRole('button',{name:'Back to library'}).click();
  await expect(card).toBeFocused();
  await page.getByRole('button',{name:'Movies',exact:true}).click();
  const wall=page.locator('[data-local-genre]').first();
  await expect(wall.locator('.media-card').first()).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBeTruthy();
  await page.screenshot({path:join(shots,'filtered-wall.png')});
});

test('closed spin pauses offscreen and for interaction, lid opens and closes without trapping focus', async ({page})=>{
  await page.setViewportSize({width:1100,height:760});
  await page.goto('/#night-drive');
  const stage=page.locator('.beta-tabletop');
  const rotator=page.locator('.viewer-rotator');
  await expect(stage).toHaveAttribute('data-rotating','true');
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(stage).toHaveAttribute('data-rotating','false');
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:false});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(stage).toHaveAttribute('data-rotating','true');
  await page.evaluate(()=>window.scrollTo({top:document.body.scrollHeight,behavior:'instant'}));
  await expect(stage).toHaveAttribute('data-rotating','false');
  await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  await expect(stage).toHaveAttribute('data-rotating','true');
  await page.locator('.case-interaction').focus();
  await expect(stage).toHaveAttribute('data-rotating','false');
  await expect(page.locator('.case-interaction')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(stage).toHaveClass(/case-open/);
  await expect(stage).toHaveAttribute('data-rotating','false');
  await page.keyboard.press('Enter');
  await expect(stage).not.toHaveClass(/case-open/);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-open-case]')).toBeFocused();
  await page.locator('[data-open-case]').focus();
  await expect(stage).toHaveAttribute('data-rotating','false');
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(stage).toHaveAttribute('data-rotating','false');
  await expect(stage).toHaveClass(/case-static/);
  await page.getByRole('button',{name:'Open case'}).click();
  await expect(stage).toHaveClass(/case-open/);
  await page.getByRole('button',{name:'Close case'}).click();
  await expect(stage).not.toHaveClass(/case-open/);
});

test('mouse drag rotates without opening, and a touch tap toggles the lid', async ({browser,baseURL})=>{
  const context=await browser.newContext({baseURL,viewport:{width:390,height:844},hasTouch:true});
  try {
    const page=await context.newPage();
    await page.goto('/#night-drive');
    await page.locator('.case-interaction').focus();
    const rotator=page.locator('.viewer-rotator');
    const before=await rotator.evaluate(el=>el.style.getPropertyValue('--angle'));
    const bounds=(await rotator.boundingBox())!;
    await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
    await page.mouse.down();
    await page.mouse.move(bounds.x+bounds.width/2+53,bounds.y+bounds.height/2,{steps:7});
    await page.mouse.up();
    await expect(rotator).not.toHaveClass(/is-open/);
    await expect(rotator).not.toHaveCSS('--angle',before);
    const target=(await rotator.boundingBox())!;
    await page.touchscreen.tap(target.x+target.width/2,target.y+target.height/2);
    await expect(rotator).toHaveClass(/is-open/);
    await page.locator('.case-lid').evaluate(async lid=>{
      await Promise.allSettled(lid.getAnimations().map(animation=>animation.finished));
    });
    await expect(rotator.locator('.viewer-cover')).toHaveCSS('visibility','hidden');
    await page.getByRole('button',{name:'Close case'}).tap();
    await expect(rotator).not.toHaveClass(/is-open/);
  } finally { await context.close(); }
});

test('a directional controller can enter and exit inspection with its select and back buttons', async({page})=>{
  await page.goto('/#night-drive');
  await page.evaluate(()=>{
    const buttons=Array.from({length:17},()=>({pressed:false}));
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[{buttons}]});
    Object.assign(window,{setMockPadButton(index:number,pressed:boolean){buttons[index].pressed=pressed;}});
    window.dispatchEvent(new Event('gamepadconnected'));
  });
  const control=page.locator('.case-interaction');
  const rotator=page.locator('.viewer-rotator');
  const press=async(index:number,pressed:boolean)=>page.evaluate(([i,state])=>{
    (window as Window & {setMockPadButton:(index:number,pressed:boolean)=>void}).setMockPadButton(Number(i),Boolean(state));
  },[index,pressed]);
  await control.focus();
  await expect(control).toBeFocused();
  const before=await rotator.evaluate(el=>el.style.getPropertyValue('--angle'));
  await press(15,true);
  await expect(rotator).not.toHaveCSS('--angle',before);
  await press(15,false);
  await press(0,true);
  await expect(rotator).toHaveClass(/is-open/);
  await press(0,false);
  await press(1,true);
  await expect(page.locator('[data-open-case]')).toBeFocused();
});
