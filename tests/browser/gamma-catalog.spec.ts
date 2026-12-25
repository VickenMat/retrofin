import {expect,test,type Page} from '@playwright/test';
import {startJellyfinFixture} from '../../integration/jellyfin-fixture';

async function openConnection(page:Page){
  await page.goto('/');
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.locator('[data-settings-category="Account & server"]').click();
  await expect(page.getByRole('heading',{name:'Jellyfin connection'})).toBeVisible();
}
async function credentials(page:Page,address:string,password='fixture-password'){
  await page.getByLabel('Jellyfin server address').fill(address);
  await page.getByLabel('Username',{exact:true}).fill('fixture-viewer');
  await page.getByLabel('Password',{exact:true}).fill(password);
}

test('connects to the 12.1 fixture, paginates scoped titles, searches and signs out to the demo',async({page})=>{
  test.skip(!process.env.RETROFIN_INTEGRATION_TEST,'Gamma gateway uses the integration launcher.');
  const fixture=await startJellyfinFixture({count:100});
  try{
    await openConnection(page);
    await credentials(page,fixture.url,'wrong');
    await page.getByRole('button',{name:'Test connection'}).click();
    await expect(page.getByRole('status').filter({hasText:'12.1.0'})).toBeVisible();
    await page.getByRole('button',{name:'Connect',exact:true}).click();
    await expect(page.getByText(/did not accept/)).toBeVisible();
    await expect(page.getByLabel('Password',{exact:true})).toHaveValue('');
    await credentials(page,fixture.url);
    await page.getByRole('button',{name:'Connect',exact:true}).click();
    await expect(page.getByRole('button',{name:'Open Fixture Movies library'})).toHaveCount(1);
    await expect(page.getByText('Jellyfin · read-only')).toBeVisible();
    await expect(page.getByText('Night Drive',{exact:true})).toHaveCount(0);
    const resume=page.getByRole('button',{name:/Resume Harbor Studio.*A Room by the Water/});
    await expect(resume).toBeVisible();
    await resume.click();
    const transition=page.getByRole('dialog',{name:'Disc Launch',exact:true});
    await expect(transition).toContainText('A Room by the Water');
    await expect(transition).toContainText('Opening details in Jellyfin');
    await transition.getByRole('button',{name:'Cancel',exact:true}).click();
    await expect(resume).toBeFocused();
    await page.getByRole('button',{name:'Open Fixture Movies library'}).click();
    await expect(page.locator('[data-catalog-genre]').first()).toBeAttached();
    const pager=page.getByRole('navigation',{name:'Library pages',exact:true});
    await expect(pager.getByRole('status')).toHaveText('1–100 of 100');
    await expect(pager.getByRole('button',{name:'Next'})).toBeDisabled();
    await expect.poll(()=>fixture.calls.some(call=>call.query.get('startIndex')==='18')).toBeTruthy();
    await expect(page.getByRole('button',{name:'More cases'})).toHaveCount(0);
    await page.getByRole('button',{name:'Search',exact:true}).click();
    await page.getByRole('searchbox').fill('paper');
    await page.getByRole('searchbox').press('Enter');
    await expect(page.getByRole('button',{name:/View Paper Astronomy/})).toBeVisible();
    await page.getByRole('button',{name:/View Paper Astronomy/}).click();
    await expect(page.getByRole('heading',{name:'Paper Astronomy'})).toBeVisible();
    await expect(page.locator('.viewer-cover .basic-art')).toBeVisible();
    await expect(page.getByRole('button',{name:'Open in Jellyfin'})).toBeVisible();
    await page.getByRole('button',{name:'Back to library'}).click();
    await expect(page.getByRole('button',{name:/View Paper Astronomy/})).toBeFocused();
    await page.getByRole('button',{name:'Profile and more options'}).click();
    await expect(page.getByRole('menuitem',{name:/Dashboard/})).toHaveCount(0);
    await page.getByRole('menuitem',{name:'Sign Out',exact:true}).click();
    await expect(page.getByRole('button',{name:'Open Movies library'})).toBeVisible();
    expect(fixture.calls.filter(call=>call.method==='POST').every(call=>['/Users/AuthenticateByName','/Sessions/Logout'].includes(call.path))).toBeTruthy();
  }finally{await fixture.close();}
});

test('opens real episode data, hides unavailable Live TV and clears a revoked catalog',async({page})=>{
  test.skip(!process.env.RETROFIN_INTEGRATION_TEST,'Gamma gateway uses the integration launcher.');
  const fixture=await startJellyfinFixture({hideLive:true});
  try{
    await openConnection(page);
    await credentials(page,fixture.url);
    await page.getByRole('button',{name:'Connect',exact:true}).click();
    await expect(page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Live TV'})).toHaveCount(0);
    await page.getByRole('button',{name:'Open Fixture Series library'}).click();
    await page.getByRole('button',{name:/View Harbor Studio/}).click();
    await expect(page.getByRole('heading',{name:'Harbor Studio'})).toBeVisible();
    await expect(page.getByRole('heading',{name:'A Room by the Water'})).toBeVisible();
    await expect(page.getByText('25% viewed')).toBeVisible();
    const [popup]=await Promise.all([page.waitForEvent('popup'),page.getByRole('button',{name:'Open A Room by the Water in Jellyfin'}).click()]);
    await popup.waitForURL(/\/fixture\/web\/index\.html#\/details\?id=/);
    expect(popup.url()).not.toContain('fixture-token');
    await popup.close();
    fixture.revoke();
    await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Fixture Movies'}).click();
    await expect(page.getByText('Your session expired. Sign in again with the dedicated viewer.')).toBeVisible();
    await expect(page.getByText('Harbor Studio',{exact:true})).toHaveCount(0);
  }finally{await fixture.close();}
});


test('scrolling reaches the last genre and keeps mounted cases bounded',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/');
  await page.evaluate(()=>{
    (window as Window&{__retrofinBenchmark:{setSyntheticCount(n:number,grouped:boolean,genres:number):number}}).__retrofinBenchmark.setSyntheticCount(1400,true,28);
  });
  await expect(page.getByRole('button',{name:'More genres'})).toHaveCount(0);
  const shelf=page.locator('[data-shelf="Genre 27"]');
  await expect(shelf).toHaveCount(1);
  await expect(shelf.locator('.media-card')).toHaveCount(0);
  await shelf.scrollIntoViewIfNeeded();
  await expect(shelf.locator('.media-card')).toHaveCount(40);
  expect(await page.locator('.media-card').count()).toBeLessThan(380);
  await shelf.getByRole('button',{name:'View all Genre 27 cases'}).click();
  await expect(page.locator('.wall-track')).not.toHaveCount(0);
  await expect(page.locator('.active-filters')).toContainText('Genre 27');
});

test('Showcase scrolls with horizontal wheel input and keeps metadata on the shelf',async({page})=>{
  await page.goto('/');
  if(process.env.RETROFIN_INTEGRATION_TEST)await expect(page.locator('[data-open="local-reference"]')).toHaveCount(1);
  await page.getByRole('button',{name:'Showcase view'}).click();
  const showcase=page.locator('[data-shelf="movies"] .feature-shelf');
  await showcase.scrollIntoViewIfNeeded();
  const card=showcase.locator('[data-feature-position="0"] .media-card');
  const before=await card.getAttribute('data-focus-key');
  await card.hover();
  await page.mouse.wheel(120,0);
  await expect(card).not.toHaveAttribute('data-focus-key',before!);
  await expect(showcase.locator('.feature-caption')).toBeVisible();
  await expect(showcase.getByRole('button',{name:'Next title'})).toHaveCount(0);
});
