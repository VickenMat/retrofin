import {expect,test} from '@playwright/test';
import {startJellyfinFixture} from '../../integration/jellyfin-fixture.ts';

test('selected packaging can override the configured MPEG-independent default and persist',async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('button',{name:'Physical media preferences'}).click();
  await page.locator('[data-packaging-default]').selectOption('steelbook');
  await page.goto('/#glass-ocean');
  const shell=page.locator('.viewer-case');
  await expect(shell).toHaveAttribute('data-packaging','steelbook');
  await page.locator('.detail-more > summary').click();
  await page.getByLabel('Physical package').selectOption('clear');
  await expect(shell).toHaveAttribute('data-packaging','clear');
  await page.reload();
  await expect(shell).toHaveAttribute('data-packaging','clear');
  await page.locator('.case-interaction').press('ArrowUp');
  await expect(page.locator('.viewer-rotator')).toHaveAttribute('style',/--case-pitch: -20deg/);
  await expect(page.locator('.viewer-top')).toBeAttached();
});

test('authorized discovery sections are opt-in, persistent, and independent of navigation',async({page})=>{
  test.skip(!process.env.RETROFIN_INTEGRATION_TEST,'Requires the integration gateway.');
  const fixture=await startJellyfinFixture({moviesOnly:true,count:96,reviewTitles:true});
  try{
    await page.goto('/');
    await page.evaluate(async url=>{
      const result=await fetch('/catalog-api/connect',{method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({url,username:'fixture-viewer',password:'fixture-password'})});
      if(!result.ok)throw new Error('Fixture sign-in failed.');
    },fixture.url);
    await page.reload();
    await expect(page.getByRole('button',{name:'Open Fixture Movies library'})).toBeVisible();
    await expect(page.locator('[data-shelf=staff]')).toHaveCount(0);
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    await page.getByRole('button',{name:'Browsing preferences'}).click();
    await page.getByRole('button',{name:'Add Staff Picks',exact:true}).click();
    await page.getByRole('button',{name:'Add By Decade',exact:true}).click();
    await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Home',exact:true}).click();
    const picks=page.locator('[data-shelf=staff] .media-card');
    await expect(picks.first()).toBeAttached();
    expect(await picks.count()).toBeLessThanOrEqual(10);
    expect(await picks.evaluateAll(cards=>new Set(cards.map(item=>item.getAttribute('data-open'))).size)).toBe(await picks.count());
    await expect(page.locator('[data-shelf^="decades-"]').first()).toBeAttached();
    await page.reload();
    await expect(page.locator('[data-shelf=staff] .media-card').first()).toBeAttached();
  }finally{await fixture.close();}
});
