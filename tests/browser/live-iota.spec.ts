import {expect,test} from '@playwright/test';
import {startJellyfinFixture} from '../../integration/jellyfin-fixture.ts';

test('recoverable Movies failure shows only an error and Retry restores the indexed Cover view',async({page})=>{
  test.skip(!process.env.RETROFIN_INTEGRATION_TEST,'Requires the integration gateway.');
  const fixture=await startJellyfinFixture({moviesOnly:true,count:101});
  let broken=true;
  try{
    await page.route('**/catalog-api/library-index?*',route=>broken?route.fulfill({
      status:502,contentType:'application/json',body:JSON.stringify({error:'Jellyfin temporarily stopped responding.'})
    }):route.continue());
    await page.goto('/');
    await page.evaluate(async url=>{
      const res=await fetch('/catalog-api/connect',{method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({url,username:'fixture-viewer',password:'fixture-password'})});
      if(!res.ok)throw new Error('Fixture sign-in failed.');
    },fixture.url);
    await page.reload();
    await page.getByRole('button',{name:'Open Fixture Movies library'}).click();
    await expect(page.locator('main[data-library-state]')).toHaveAttribute('data-library-state','error');
    await expect(page.getByRole('alert')).toHaveText(/temporarily stopped responding/);
    await expect(page.getByText(/No accessible titles found|Preparing library|Loading Jellyfin catalog/)).toHaveCount(0);
    broken=false;
    await page.getByRole('button',{name:'Retry',exact:true}).click();
    await expect(page.getByRole('navigation',{name:'Library pages',exact:true}).getByRole('status')).toHaveText('1–100 of 101');
    await expect(page.getByRole('button',{name:'Cover view',exact:true})).toHaveAttribute('aria-pressed','true');
    await expect(page.getByRole('button',{name:'Genre',exact:true})).toHaveAttribute('aria-pressed','true');
    await page.getByRole('navigation',{name:'Library pages',exact:true}).getByRole('button',{name:'Next'}).click();
    await expect(page.getByRole('navigation',{name:'Library pages',exact:true}).getByRole('status')).toHaveText('101–101 of 101');
  }finally{await fixture.close();}
});

test('the selected DVD has connected exterior planes and a separate moving latch half',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('retrofin:settings',JSON.stringify({autoRotate:false,overrides:{'night-drive':'DVD'}})));
  await page.goto('/#night-drive');
  const stage=page.locator('.viewer-stage');
  const pose=stage.locator('.case-interaction');
  await expect(stage.locator('.viewer-case.dvd')).toBeVisible();
  const planes=await stage.locator('.viewer-case').evaluate(root=>Object.fromEntries(
    ['viewer-cover','viewer-back','viewer-spine','viewer-outer','viewer-top','viewer-bottom'].map(name=>{
      const element=root.querySelector('.'+name)!;
      return [name,[getComputedStyle(element).transform,getComputedStyle(element).visibility]];
    })
  ));
  expect(Object.values(planes).every(([transform,visibility])=>transform!=='none'&&visibility==='visible')).toBeTruthy();
  await expect(page.locator('.case-tilt')).toHaveCount(0);
  await pose.press('ArrowUp');
  await expect(stage.locator('.viewer-rotator')).toHaveAttribute('style',/--case-pitch: -20deg/);
  await expect(stage.locator('.viewer-top')).toHaveCSS('background-image',/gradient/);
  await pose.press('ArrowDown');
  await pose.press('ArrowDown');
  await expect(stage.locator('.viewer-rotator')).toHaveAttribute('style',/--case-pitch: 20deg/);
  await pose.press('Home');
  await pose.focus();
  for(let angle=0;angle<360;angle+=15)await pose.press('ArrowRight');
  await expect(stage).toHaveAttribute('data-rear-half','false');
  await page.getByRole('button',{name:'Open case',exact:true}).press('Enter');
  await expect(stage).toHaveClass(/case-open/);
  await expect(stage.locator('.case-lid .lid-latch')).toBeAttached();
  await expect(stage.locator('.viewer-outer .tray-latch')).toBeAttached();
  await expect(stage.locator('.lid-liner .case-insert')).toBeAttached();
  await expect(stage.locator('.lid-liner .booklet-colophon')).toContainText('DVD');
});
