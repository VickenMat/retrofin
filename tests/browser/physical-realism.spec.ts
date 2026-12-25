import { expect, test, type Page } from '@playwright/test';

async function grabCase(page:Page) {
  const mount=page.locator('.viewer-mount');
  const box=(await mount.boundingBox())!;
  return {x:box.x+box.width*.46,y:box.y+box.height*.40};
}

test('a released turn continues from its held angle and cannot open the lid',async({page})=>{
  await page.goto('/#night-drive');
  const stage=page.locator('.viewer-stage');
  const rotator=page.locator('.viewer-rotator');
  await expect(stage).toHaveAttribute('data-rotating','true');
  const {x,y}=await grabCase(page);
  await page.mouse.move(x,y);
  await page.mouse.down();
  await expect(stage).toHaveAttribute('data-rotating','false');
  await page.mouse.move(x+66,y,{steps:10});
  const held=await rotator.evaluate(el=>(el as HTMLElement).style.getPropertyValue('--angle'));
  await page.mouse.up();
  await expect(stage).toHaveAttribute('data-rotating','true');
  const start=await rotator.evaluate(el=>(el.getAnimations()[0].effect as KeyframeEffect).getKeyframes()[0].transform);
  expect(Number.parseFloat(start.slice("rotateY(".length))).toBeCloseTo(Number.parseFloat(held), 3);
  await expect(rotator).not.toHaveClass(/is-open/);
  const tap=await grabCase(page);
  await page.mouse.click(tap.x,tap.y);
  await expect(stage).toHaveClass(/case-open/);
  await expect(stage).toHaveAttribute('data-rotating','false');
  await page.locator('.viewer-mount').click();
  await expect(stage).not.toHaveClass(/case-open/);
  await expect(stage).toHaveAttribute('data-rotating','false');
});

test('pointer cancellation and lost capture restore the closed case after a gesture',async({page})=>{
  await page.goto('/#night-drive');
  const stage=page.locator('.viewer-stage');
  const mount=page.locator('.viewer-mount');
  await mount.evaluate(el=>el.addEventListener('pointerdown',e=>{
    (el as HTMLElement).dataset.pointer=String((e as PointerEvent).pointerId);
  }));
  for(const signal of ['cancel','lost']){
    await expect(stage).toHaveAttribute('data-rotating','true');
    const {x,y}=await grabCase(page);
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+32,y,{steps:6});
    await expect(stage).toHaveAttribute('data-rotating','false');
    await mount.evaluate((el,signal)=>{
      const pointerId=Number((el as HTMLElement).dataset.pointer);
      if(signal==='cancel')el.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerId}));
      else el.releasePointerCapture(pointerId);
    },signal);
    if(signal==='lost')await page.mouse.move(x+36,y);
    await expect(stage).toHaveAttribute('data-rotating','true');
    await page.mouse.up();
    await expect(stage).not.toHaveClass(/case-open/);
  }
});

test('Spectre uses the authentic spine, artwork background and launch cover without native dragging',async({page})=>{
  test.skip(!process.env.RETROFIN_INTEGRATION_TEST,'Local Cover Engine fixture required.');
  const spineRequests:string[]=[];
  page.on('request',request=>{if(/\/file\/spine_/.test(request.url()))spineRequests.push(request.url());});
  await page.goto('/');
  const item=page.locator('[data-open="local-reference"]');
  await expect(item).toBeVisible();
  expect(spineRequests).toHaveLength(0);
  await page.locator('[data-view="spine"]').click();
  await expect(item.locator('.authentic-spine')).toHaveAttribute('src',/spine_400$/);
  await item.scrollIntoViewIfNeeded();
  await expect(item.locator('.case-spine')).toHaveClass(/spine-loaded/);
  expect(spineRequests.some(url=>url.endsWith('/spine_400'))).toBe(true);
  const other=page.locator('[data-open="night-drive"]').first();
  await expect(other.locator('.authentic-spine')).toHaveCount(0);
  await expect(other.locator('.case-spine b')).toContainText('Night Drive');
  await item.click();
  const front=page.locator('.viewer-cover .authentic-front');
  await expect(front).toHaveAttribute('src',/front_1280$/);
  await expect(front).toHaveJSProperty('draggable',false);
  expect(await front.evaluate(el=>el.dispatchEvent(new DragEvent('dragstart',{bubbles:true,cancelable:true})))).toBe(false);
  await expect(page.locator('.detail-background img')).toHaveAttribute('src',/front_400$/);
  await expect(page.locator('.viewer-spine .viewer-spine-art')).toHaveAttribute('src',/spine_1280/);
  await page.locator('[data-launch]').click();
  await expect(page.locator('.launch-cover .authentic-front')).toHaveAttribute('src',/front_1280$/);
  await expect(page.locator('.launch-spine img')).toHaveAttribute('src',/spine_1280$/);
  await expect(page.locator('.launch-back img')).toHaveAttribute('src',/back_1280$/);
  await expect(page.locator('.launch-moving-disc img')).toHaveCount(0);
  await page.getByRole('button',{name:'Skip animation'}).click();
});

test('room finishes stay in browsing flow and Performance avoids the decorative assets',async({page})=>{
  const decor:string[]=[];
  page.on('request',request=>{if(/art\/studio\/theater\.webp|contract-carpet|walnut-veneer|charcoal-acoustic/.test(request.url()))decor.push(request.url());});
  await page.addInitScript(()=>localStorage.setItem('retrofin:settings',JSON.stringify({preset:'performance',theme:'theater'})));
  await page.goto('/');
  const cap=page.locator('.room-cap'),floor=page.locator('.room-floor');
  await expect(cap).toBeHidden();
  await expect(floor).toBeHidden();
  expect(decor).toHaveLength(0);
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.locator('[data-settings-category="Performance & storage"]').click();
  await page.locator('[data-performance-preset]').selectOption('balanced');
  await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Home',exact:true}).click();
  await expect(cap).toBeVisible();
  await expect(floor).toBeVisible();
  await expect.poll(()=>decor.some(url=>url.endsWith('theater.webp'))).toBe(true);
  const order=await page.locator('#main').evaluate(main=>[main.firstElementChild?.className,main.lastElementChild?.className]);
  expect(order).toEqual(['room-cap','room-floor']);
});

test('larger cases preserve shelf layout with a shadow and a single keyboard focus edge',async({page})=>{
  await page.setViewportSize({width:1440,height:950});
  await page.goto('/');
  if(process.env.RETROFIN_INTEGRATION_TEST)await expect(page.locator('[data-open="local-reference"]')).toHaveCount(1);
  const track=page.locator('[data-shelf=movies] .shelf-track');
  const first=track.locator('.media-card').first();
  const face=first.locator('.case-shell');
  const next=track.locator('.media-card').nth(1);
  await first.scrollIntoViewIfNeeded();
  await expect(next).toBeVisible();
  const position=()=>next.evaluate(el=>{
    const {offsetLeft,offsetTop,offsetWidth,offsetHeight}=el as HTMLElement;
    return {offsetLeft,offsetTop,offsetWidth,offsetHeight};
  });
  const bounds=await position();
  const resting=await face.evaluate(el=>getComputedStyle(el).boxShadow);
  expect(parseFloat(await first.evaluate(el=>getComputedStyle(el).width))).toBeGreaterThan(140);
  await first.hover();
  await expect(face).not.toHaveCSS('box-shadow',resting);
  await expect(face).toHaveCSS('outline-color','rgba(0, 0, 0, 0)');
  expect(await position()).toEqual(bounds);
  await first.focus();
  await page.keyboard.press('ArrowRight');
  await expect(next).toBeFocused();
  await expect(next.locator('.case-shell')).toHaveCSS('outline-width','2px');
});
