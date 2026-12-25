import {expect,test} from '@playwright/test';
import {startJellyfinFixture} from '../../integration/jellyfin-fixture.ts';

test('genre overview caps each primary genre and opens its complete alphabetical pages',async({page})=>{
  test.skip(!process.env.RETROFIN_INTEGRATION_TEST,'Requires the integration gateway.');
  const fixture=await startJellyfinFixture({moviesOnly:true,count:774});
  try{
    await page.goto('/');
    await page.evaluate(async url=>{
      const response=await fetch('/catalog-api/connect',{method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({url,username:'fixture-viewer',password:'fixture-password'})});
      if(!response.ok)throw new Error('Fixture sign-in failed.');
    },fixture.url);
    await page.reload();
    await page.getByRole('button',{name:'Open Fixture Movies library'}).click();
    const jump=page.getByRole('combobox',{name:'Jump to genre'});
    await expect(jump).toBeVisible();
    const choices=await jump.locator('option:not([value=""])').evaluateAll(options=>options.map(option=>option.getAttribute('value')!));
    expect(choices.length).toBeGreaterThan(3);
    for(const genre of choices){
      await jump.selectOption(genre);
      const section=page.locator(`[data-genre-anchor="${genre}"]`);
      await expect(section).toBeInViewport();
      expect(await page.locator('[data-catalog-genre]').evaluateAll((rows,key)=>rows.filter(row=>row.getAttribute('data-catalog-genre')?.startsWith('genre:'+key+':')).length,genre)).toBeLessThanOrEqual(5);
    }
    await jump.selectOption('action');
    await page.locator('[data-genre-anchor=action]').getByRole('button',{name:/View all/}).click();
    await expect(page.getByRole('heading',{name:/^Action .*titles/})).toBeVisible();
    const pages=page.getByRole('navigation',{name:'Library pages',exact:true});
    await expect(pages.getByRole('status')).toHaveText(/1–100 of 19\d/);
    await pages.getByRole('button',{name:'Page 2'}).click();
    await expect(pages.getByRole('status')).toHaveText(/101–19\d of 19\d/);
    await page.getByRole('button',{name:'Back to genres'}).click();
    await expect(jump).toBeVisible();
  }finally{await fixture.close();}
});

test('navbar search leaves the underlying geometry and scroll position in place',async({page})=>{
  await page.setViewportSize({width:1280,height:860});
  await page.goto('/');
  await expect(page.locator('#main .library-case').first()).toBeVisible();
  await page.evaluate(()=>{window.scrollTo({top:240,behavior:'instant'});});
  const before=await page.evaluate(()=>({y:window.scrollY,top:document.querySelector('#main')!.getBoundingClientRect().top}));
  const searchButton=await page.getByRole('button',{name:'Search',exact:true}).boundingBox();
  await page.mouse.click(searchButton!.x+searchButton!.width/2,searchButton!.y+searchButton!.height/2);
  const search=page.getByRole('searchbox');
  const bar=await page.locator('.site-header').boundingBox();
  const input=await search.boundingBox();
  expect(input!.y).toBeGreaterThanOrEqual(bar!.y);
  expect(input!.y+input!.height).toBeLessThanOrEqual(bar!.y+bar!.height);
  expect(await page.evaluate(()=>document.querySelector('#main')!.getBoundingClientRect().top)).toBe(before.top);
  await search.fill('glass');
  await expect(page.locator('[data-search-suggestion="glass-ocean"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button',{name:'Search',exact:true})).toBeFocused();
  const restored=await page.evaluate(()=>new Promise<{y:number;top:number}>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
    resolve({y:window.scrollY,top:document.querySelector('#main')!.getBoundingClientRect().top});
  }))));
  expect(restored).toEqual(before);
  await page.getByRole('button',{name:'Search',exact:true}).click();
  await expect(search).toHaveValue('');
  await search.fill('glass');
  await search.press('Enter');
  await expect(page.getByRole('heading',{name:'Search results',exact:false})).toBeVisible();
  await page.getByRole('button',{name:'Spine view'}).click();
  await expect(page.getByRole('button',{name:'View Glass Ocean'})).toBeVisible();
});

test('saved defaults and functional presentation preferences survive reload',async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  const nav=page.getByRole('navigation',{name:'Settings categories'});
  await expect(nav.getByRole('button')).toHaveCount(8);
  const tab=(name:string)=>nav.getByRole('button',{name:name+' preferences'});
  await tab('Browsing').click();
  await page.locator('[data-default-view]').selectOption('spine');
  await page.getByLabel('Default organization').selectOption('az');
  await page.getByLabel('Default titles per page').selectOption('200');
  await page.getByLabel('Maximum shelves per genre').selectOption('2');
  const spacing=page.getByRole('slider',{name:'Shelf spacing'});
  await spacing.press('Home');
  for(let step=80;step<115;step++)await spacing.press('ArrowRight');
  await tab('Appearance').click();
  await page.getByLabel('Case material preference').selectOption('bluray');
  await page.getByLabel('Backdrop quality').selectOption('off');
  await tab('Performance & storage').click();
  await page.getByLabel('Shelf image quality').selectOption('small');
  await page.getByLabel('Prefetch nearby shelves and details').uncheck();
  await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Home',exact:true}).click();
  await page.getByRole('button',{name:'Showcase view'}).click();
  await page.reload();
  await expect(page.getByRole('button',{name:'Spine view'})).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#app')).toHaveCSS('--density','1.15');
  await page.goto('/#glass-ocean');
  await expect(page.locator('.viewer-case')).toHaveCSS('--shell-plastic','#155077');
  await expect(page.locator('.detail-background')).toBeHidden();
  const more=page.getByLabel('Actions for Glass Ocean');
  await more.click();
  await expect(page.getByRole('button',{name:'Media information'})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.media-menu[open]')).toHaveCount(0);
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await tab('Browsing').click();
  await expect(page.getByLabel('Default organization')).toHaveValue('az');
  await expect(page.getByLabel('Default titles per page')).toHaveValue('200');
  await expect(page.getByLabel('Maximum shelves per genre')).toHaveValue('2');
  await tab('Performance & storage').click();
  await expect(page.getByLabel('Shelf image quality')).toHaveValue('small');
  await expect(page.getByLabel('Prefetch nearby shelves and details')).not.toBeChecked();
});

test('imported browsing defaults control a connected library and settings export excludes private state',async({page})=>{
  test.skip(!process.env.RETROFIN_INTEGRATION_TEST,'Requires the integration gateway.');
  const fixture=await startJellyfinFixture({moviesOnly:true,count:240});
  try{
    await page.goto('/');
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    await page.getByRole('button',{name:'Advanced preferences'}).click();
    await page.locator('[data-preferences-file]').setInputFiles({
      name:'retrofin-settings.json',mimeType:'application/json',
      buffer:Buffer.from(JSON.stringify({
        version:1,preferences:{defaultView:'spine',defaultGroup:'az',defaultPageSize:200,maxGenreRows:2,automaticPosters:true,
          serverAddress:'https://example.invalid',token:'untrusted-fixture-input'},home:['libraries','movies']
      }))
    });
    await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('retrofin:settings')??'{}').defaultPageSize)).toBe(200);
    const pending=page.waitForEvent('download');
    await page.getByRole('button',{name:'Export settings'}).click();
    const download=await pending;
    const buffer:Buffer[]=[];
    for await(const chunk of await download.createReadStream())buffer.push(Buffer.from(chunk));
    const settings=JSON.parse(Buffer.concat(buffer).toString());
    expect(settings.preferences).toMatchObject({defaultGroup:'az',defaultView:'spine',defaultPageSize:200,maxGenreRows:2});
    for(const key of ['automaticPosters','serverAddress','token','libraryPrefs'])expect(settings.preferences).not.toHaveProperty(key);
    await page.evaluate(async url=>{
      const response=await fetch('/catalog-api/connect',{method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({url,username:'fixture-viewer',password:'fixture-password'})});
      if(!response.ok)throw new Error('Fixture sign-in failed.');
    },fixture.url);
    await page.reload();
    await page.getByRole('button',{name:'Open Fixture Movies library'}).click();
    await expect(page.getByRole('button',{name:'Alphabetical A-Z'})).toHaveAttribute('aria-pressed','true');
    await expect(page.getByRole('navigation',{name:'Library pages',exact:true}).getByRole('combobox',{name:'Titles per page'})).toHaveValue('200');
    await page.getByRole('button',{name:'Genre',exact:true}).click();
    await expect(page.getByRole('combobox',{name:'Jump to genre'})).toBeVisible();
    const counts=await page.locator('[data-catalog-genre]').evaluateAll(rows=>{
      const result:Record<string,number>={};
      for(const row of rows){
        const genre=row.getAttribute('data-catalog-genre')!.replace(/:\d+$/,'');
        result[genre]=(result[genre]??0)+1;
      }
      return Object.values(result);
    });
    expect(Math.max(...counts)).toBeLessThanOrEqual(2);
    expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('retrofin:settings')!).automaticPosters)).toBe(false);
  }finally{await fixture.close();}
});
