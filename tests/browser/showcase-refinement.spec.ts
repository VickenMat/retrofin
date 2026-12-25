import { expect, test, type Locator, type Page } from '@playwright/test';

async function openHome(page:Page) {
  await page.goto('/');
  if(process.env.RETROFIN_INTEGRATION_TEST)await expect(page.locator('[data-open="local-reference"]')).toHaveCount(1);
}

async function expectLiftClear(card:Locator,resting:string,remote=false) {
  const face=card.locator('.case-shell');
  await expect(face).not.toHaveCSS('transform',resting);
  if(remote)await expect(face).toHaveCSS('outline-width','2px');
  await expect.poll(()=>face.evaluate(el=>{
    const shell=el.getBoundingClientRect();
    const track=el.closest('.shelf-track')!.getBoundingClientRect();
    const header=document.querySelector('.site-header')!.getBoundingClientRect();
    return Math.min(
      shell.top-Math.max(track.top,header.bottom)-9,
      shell.left-track.left-14,
      track.right-shell.right-20,
      track.bottom-shell.bottom-20
    );
  })).toBeGreaterThan(0);
}

test('first, middle and last cases have hover clearance along a scrolled shelf',async({page})=>{
  await page.setViewportSize({width:360,height:860});
  await openHome(page);
  for(const [id,keys] of [
    ['libraries',['libraries:movies','libraries:series','libraries:live']],
    ['continue',['continue:night-drive','continue:glass-ocean','continue:atlas-house']]
  ] as const){
    const row=page.locator(`[data-shelf="${id}"]`);
    const track=row.locator('.shelf-track');
    await expect(row.getByRole('button',{name:'Next case'})).toHaveCount(0);
    for(const [index,key] of keys.entries()){
      if(index===2){
        await track.evaluate(el=>el.scrollTo({left:el.scrollWidth,behavior:'instant'}));
        await expect.poll(()=>track.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
      }
      const card=row.locator(`[data-focus-key="${key}"]`);
      await page.mouse.move(2,2);
      const resting=await card.locator('.case-shell').evaluate(el=>getComputedStyle(el).transform);
      await card.locator('.case-shell').hover();
      await expectLiftClear(card,resting);
    }
  }
});

test('the directional controller reveals top-shelf focus below the header and reaches both ends after scrolling',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(()=>localStorage.setItem('retrofin:settings',JSON.stringify({mode:'desktop'})));
  await openHome(page);
  await page.evaluate(()=>{
    const buttons=Array.from({length:17},()=>({pressed:false}));
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[{buttons}]});
    Object.assign(window,{retroshelfRemote(index:number){for(const [i,button] of buttons.entries())button.pressed=i===index;}});
    window.dispatchEvent(new Event('gamepadconnected'));
  });
  const press=async(index:number,card:Locator)=>{
    const face=card.locator('.case-shell');
    const resting=await face.evaluate(el=>getComputedStyle(el).transform);
    await page.evaluate(index=>(window as Window & {retroshelfRemote(i:number):void}).retroshelfRemote(index),index);
    await expect(card).toBeFocused();
    await expectLiftClear(card,resting,true);
    await page.evaluate(()=>(window as Window & {retroshelfRemote(i:number):void}).retroshelfRemote(-1));
    await page.waitForTimeout(135); // One controller poll to register release.
  };
  const card=(key:string)=>page.locator(`[data-focus-key="${key}"]`);
  const shows=card('libraries:series');
  const shelf=page.locator('[data-shelf="libraries"] .shelf-track');
  await card('continue:glass-ocean').focus();
  await shows.evaluate(el=>{
    const header=document.querySelector('.site-header')!.getBoundingClientRect();
    window.scrollBy({top:el.getBoundingClientRect().top-header.bottom+9,behavior:'instant'});
  });
  await press(12,shows);
  await press(14,card('libraries:movies'));
  await press(15,shows);
  await press(15,card('libraries:collections'));
  await expect.poll(()=>shelf.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
  await press(15,card('libraries:live'));
  await press(13,card('continue:glass-ocean'));
  await press(15,card('continue:atlas-house'));
  await press(14,card('continue:glass-ocean'));
  await press(14,card('continue:night-drive'));
});

for(const theme of ['store','collector','theater']) {
  test(`${theme} ends at the room floor and still identifies simulated playback`,async({page})=>{
    await page.addInitScript(theme=>localStorage.setItem('retrofin:settings',JSON.stringify({theme})),theme);
    await openHome(page);
    await expect(page.locator('.site-footer')).toHaveCount(0);
    await expect(page.locator('.main-column > :last-child')).toHaveAttribute('id','content');
    await page.evaluate(()=>window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
    await expect.poll(()=>page.locator('.room-floor').evaluate(el=>Math.abs(el.getBoundingClientRect().bottom-window.innerHeight))).toBeLessThan(2);
    await page.locator('[data-resume="glass-ocean"]').click();
    await expect(page.getByRole('dialog')).toContainText('Simulated playback');
  });
}


test('partially hidden top shelf lifts below the sticky header without moving the scroll position',async({page})=>{
  await page.setViewportSize({width:920,height:800});
  await openHome(page);
  const card=page.locator('[data-focus-key="libraries:series"]');
  const face=card.locator('.case-shell');
  const start=await card.evaluate(el=>{
    const header=document.querySelector('.site-header')!.getBoundingClientRect();
    window.scrollBy({top:el.getBoundingClientRect().top-header.bottom-5,behavior:'instant'});
    return window.scrollY;
  });
  const pointer=(await face.boundingBox())!;
  await page.mouse.move(pointer.x+pointer.width*.5,pointer.y+pointer.height*.5);
  await expect.poll(()=>card.evaluate(el=>parseFloat(el.style.getPropertyValue('--pointer-clearance')))).toBeGreaterThan(0);
  await expect.poll(()=>face.evaluate(el=>el.getBoundingClientRect().top-document.querySelector('.site-header')!.getBoundingClientRect().bottom)).toBeGreaterThan(2);
  expect(await page.evaluate(()=>window.scrollY)).toBe(start);
});

test('automatic opening can be turned off independently and the expanded booklet returns focus',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('retrofin:settings',JSON.stringify({autoOpen:false})));
  await page.goto('/#night-drive');
  const stage=page.locator('.viewer-stage');
  await expect(stage).toHaveAttribute('data-reveal','turn');
  await page.locator('.viewer-rotator').evaluate(el=>el.getAnimations()[0].finish());
  await expect(stage).not.toHaveClass(/case-open/);
  await page.getByRole('button',{name:'Open case'}).click();
  await expect(stage).toHaveClass(/case-open/);
  await page.locator('.detail-more > summary').click();
  const read=page.getByRole('button',{name:'Read printed insert'});
  await read.click();
  const booklet=page.getByRole('dialog',{name:'Night Drive printed insert'});
  await expect(booklet).toContainText('The Late Shift');
  await page.keyboard.press('Escape');
  await expect(booklet).toHaveCount(0);
  await expect(read).toBeFocused();
});


test('directional remote changes Sort and Back returns to its trigger',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('retrofin:settings',JSON.stringify({mode:'tenfoot'})));
  await openHome(page);
  await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Movies'}).click();
  const trigger=page.locator('[data-library-panel="filters"]');
  await trigger.click();
  const sort=page.locator('[data-library-sort]');
  await sort.focus();
  await page.evaluate(()=>{
    const buttons=Array.from({length:17},()=>({pressed:false}));
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[{buttons}]});
    Object.assign(window,{retroshelfRemote(index:number){for(const [i,button] of buttons.entries())button.pressed=i===index;}});
    window.dispatchEvent(new Event('gamepadconnected'));
  });
  const button=(index:number)=>page.evaluate(i=>(window as Window&{retroshelfRemote(index:number):void}).retroshelfRemote(i),index);
  await button(15);
  await expect(sort).toHaveValue('random');
  await expect(sort).toBeFocused();
  await button(-1);
  await page.waitForTimeout(135);
  await button(1);
  await expect(page.locator('.library-panel')).toHaveCount(0);
  await expect(trigger).toBeFocused();
});
