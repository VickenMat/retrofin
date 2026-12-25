import {expect,test} from '@playwright/test';
import {startJellyfinFixture} from '../../integration/jellyfin-fixture.ts';

test('Movies-only session reloads, searches beyond page one and opens genuine fixture details',async({page})=>{
  test.skip(!process.env.RETROFIN_INTEGRATION_TEST,'Requires the integration gateway.');
  const fixture=await startJellyfinFixture({count:130,moviesOnly:true});
  try{
    await page.goto('/');
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    await page.locator('[data-settings-category="Profile"]').click();
    await page.getByLabel('Jellyfin server address').fill(fixture.url);
    await page.getByLabel('Username',{exact:true}).fill('fixture-viewer');
    await page.getByLabel('Password',{exact:true}).fill('fixture-password');
    await page.getByRole('button',{name:'Connect',exact:true}).click();
    const library=page.getByRole('button',{name:'Open Fixture Movies library'});
    await expect(library.locator('img')).toHaveAttribute('src','/art/studio/movies.webp');
    await expect(page.locator('[data-library="live"]')).toHaveCount(0);
    await expect(page.getByRole('button',{name:'Open Fixture Series library'})).toHaveCount(0);
    await page.reload();
    await expect(library).toBeVisible();
    await library.click();
    await expect(page.locator('.collection-head .count')).toHaveText('130 titles');
    const next=page.getByRole('button',{name:'More cases',exact:true});
    await next.click();
    await expect(page.locator('.catalog-pagination span')).toHaveText('49–96 of 130');
    await next.click();
    await expect(page.locator('.catalog-pagination span')).toHaveText('97–130 of 130');
    await expect(next).toHaveCount(0);
    expect(fixture.calls.filter(call=>call.path==='/Items'&&call.query.has('parentId')).map(call=>call.query.get('startIndex'))).toEqual(['0','48','96']);
    await page.getByRole('button',{name:/^Sort:/}).click();
    await page.getByRole('combobox',{name:'Sort',exact:true}).selectOption('premiere');
    await expect.poll(()=>fixture.calls.some(call=>call.query.get('sortBy')?.startsWith('PremiereDate,')??false)).toBeTruthy();
    await page.getByRole('combobox',{name:'Sort',exact:true}).selectOption('added');
    await expect.poll(()=>fixture.calls.some(call=>call.query.get('sortBy')?.startsWith('DateCreated,')??false)).toBeTruthy();
    await page.getByRole('button',{name:'Close Sort'}).click();
    await page.getByRole('button',{name:'Filters',exact:true}).click();
    await page.getByRole('combobox',{name:'Genre',exact:true}).selectOption({label:'Drama'});
    expect(await page.locator('.wall-track .media-card').count()).toBeLessThanOrEqual(48);
    await page.getByRole('button',{name:'Close Filters'}).click();
    await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Fixture Movies'}).click();
    await page.getByRole('button',{name:'More library actions'}).click();
    await page.getByRole('combobox',{name:'Shelves'}).selectOption('genre');
    await page.getByRole('button',{name:'Close Library options'}).click();
    await expect(page.locator('[data-catalog-genre]')).toHaveCount(2);
    await page.getByRole('button',{name:'Search',exact:true}).click();
    await page.getByRole('searchbox').fill('Fixture Film 00128');
    await page.getByRole('searchbox').press('Enter');
    await expect(page.getByRole('button',{name:/View Fixture Film 00128/})).toBeVisible();
    if(!await page.getByRole('searchbox').isVisible())await page.getByRole('button',{name:'Search',exact:true}).click();
    await page.getByRole('searchbox').fill('Orchard Signal');
    await page.getByRole('searchbox').press('Enter');
    await page.getByRole('button',{name:/View Orchard Signal/}).click();
    await expect(page.getByText('Listen after midnight.')).toBeVisible();
    const select=page.getByRole('combobox',{name:'Case edition'});
    await select.selectOption({label:'Festival cut · 1080p'});
    await expect(select).toHaveValue(/[a-f0-9-]{36}/);
    await page.getByText('More actions and media information').click();
    await expect(page.locator('.detail-more')).toContainText('fra');
    await expect(page.getByText('Studio interview')).toBeVisible();
    await expect(page.getByRole('button',{name:/View Paper Astronomy/})).toBeVisible();
    await page.getByRole('button',{name:'Resume in Jellyfin'}).click();
    await expect(page.getByRole('dialog',{name:'Disc Launch'})).toBeVisible();
    await page.getByRole('button',{name:'Cancel',exact:true}).click();
    // Opening native details verifies the link shape without starting playback.
    const [popup]=await Promise.all([page.waitForEvent('popup'),page.getByRole('button',{name:'Open in Jellyfin',exact:true}).click()]);
    await popup.waitForURL(/\/fixture\/web\/index\.html#\/details\?id=/);
    await popup.close();
    expect(fixture.calls.filter(call=>call.method==='POST').map(call=>call.path)).toEqual(['/Users/AuthenticateByName']);
    await page.context().clearCookies({name:'retrofin_catalog'});
    await page.reload();
    await expect(page.getByText('Your session expired. Sign in again with the dedicated viewer.')).toBeVisible();
    await expect(page.getByRole('button',{name:'Open Movies library'})).toHaveCount(0);
    await page.getByRole('button',{name:'Open demo',exact:true}).click();
    await expect(page.getByRole('button',{name:'Open Movies library'})).toBeVisible();
  }finally{await fixture.close();}
});

test('diagnostics load only when enabled and export a sanitized snapshot',async({page})=>{
  const modules:string[]=[];
  page.on('request',request=>{if(/\/src\/diagnostics\.ts/.test(request.url()))modules.push(request.url());});
  await page.goto('/');
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.locator('[data-settings-category="Advanced"]').click();
  const toggle=page.getByLabel('Collect timing and cache metrics');
  await expect(toggle).not.toBeChecked();
  expect(modules).toHaveLength(0);
  await toggle.check();
  await expect(page.locator('[data-diagnostics-output]')).toContainText('"connection": "demo"');
  const payload=JSON.parse(await page.locator('[data-diagnostics-output]').innerText());
  expect(payload).toMatchObject({theme:'store',profile:'Balanced',connection:'demo'});
  expect(Object.keys(payload.artwork)).toEqual([
    'requests','manifests','textures','failures','bytes','mountedDecodedRGBAEstimate'
  ]);
  expect(payload.artworkCache).toEqual({entries:0,hits:0,revalidations:0,fetches:0});
  const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Download JSON'}).click()]);
  expect(download.suggestedFilename()).toBe('retrofin-diagnostics.json');
  await toggle.uncheck();
  await expect(page.locator('[data-diagnostics-output]')).toHaveCount(0);
});
