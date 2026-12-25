import {expect,test,type Page} from '@playwright/test';
import {startJellyfinFixture} from '../../integration/jellyfin-fixture.ts';

async function connect(page:Page,url:string){
  await page.goto('/');
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  const category=page.getByRole('combobox',{name:'Settings category'});
  if(await category.isVisible())await category.selectOption({label:'Account & server'});
  else await page.locator('[data-settings-category="Account & server"]').click();
  await page.getByLabel('Jellyfin server address').fill(url);
  await page.getByLabel('Username',{exact:true}).fill('fixture-viewer');
  await page.getByLabel('Password',{exact:true}).fill('fixture-password');
  await page.getByRole('button',{name:'Connect',exact:true}).click();
  await page.getByRole('button',{name:'Open Fixture Movies library'}).click();
  await expect(page.locator('[data-catalog-genre] .media-card').first()).toBeVisible();
}
async function search(page:Page,value:string){
  await page.getByRole('button',{name:'Search',exact:true}).click();
  const input=page.getByRole('searchbox');
  await expect(input).toHaveValue('');
  await input.fill(value);
  return input;
}

test('search overlays the current page; modes and scroll survive returning from a result',async({page})=>{
  test.skip(!process.env.RETROFIN_INTEGRATION_TEST,'Requires the local catalog gateway.');
  const fixture=await startJellyfinFixture({count:780,reviewTitles:true,moviesOnly:true,imageDelay:70});
  try{
    await connect(page,fixture.url);
    const main=page.locator('#content > main');
    const identity=await main.evaluate(el=>{el.setAttribute('data-test-current','library');return el.getBoundingClientRect().top;});
    const input=await search(page,'Interstellar');
    const result=page.locator('[data-search-suggestion]').filter({hasText:'Interstellar'});
    await expect(result).toBeVisible();
    await expect(main).toHaveAttribute('data-test-current','library');
    expect(await main.evaluate(el=>el.getBoundingClientRect().top)).toBe(identity);
    await expect(result.locator('img')).toHaveAttribute('src',/\/catalog-api\/art\/.+\?w=96$/);
    await input.press('Escape');
    await expect(page.getByRole('button',{name:'Search',exact:true})).toBeFocused();
    const newInput=await search(page,'Dune');
    await expect(page.locator('[data-search-suggestion]').filter({hasText:'Dune: Part Two'})).toBeVisible();
    await newInput.press('Enter');
    await expect(page.getByRole('heading',{name:/Search results/})).toBeVisible();
    await expect(page).toHaveURL(/\?q=Dune/);
    const exact=fixture.calls.filter(call=>call.query.get('searchTerm')==='Dune').length;
    for(const mode of ['Spine','Showcase','Cover']){
      await page.getByRole('button',{name:mode+' view',exact:true}).click();
      await expect(page.getByRole('button',{name:mode+' view',exact:true})).toBeFocused();
      await expect(page.getByRole('button',{name:/View Dune: Part Two/})).toBeVisible();
      await expect(page.locator(mode==='Showcase'?'.feature-shelf':'.wall-track.view-'+mode.toLowerCase()).first()).toBeVisible();
    }
    expect(fixture.calls.filter(call=>call.query.get('searchTerm')==='Dune').length).toBe(exact);
    await page.getByRole('button',{name:/View Dune: Part Two/}).click();
    await expect(page.getByRole('heading',{name:'Dune: Part Two'})).toBeVisible();
    await page.getByRole('button',{name:'Back to library'}).click();
    await expect(page.getByRole('button',{name:/View Dune: Part Two/})).toBeFocused();
    expect(fixture.calls.filter(call=>call.query.get('searchTerm')==='Dune').length).toBe(exact);
  }finally{await fixture.close();}
});

test('a delayed older search cannot replace the latest suggestions; details render before enrichment',async({page})=>{
  test.skip(!process.env.RETROFIN_INTEGRATION_TEST,'Requires the local catalog gateway.');
  const fixture=await startJellyfinFixture({reviewTitles:true,moviesOnly:true,imageDelay:120});
  try{
    await connect(page,fixture.url);
    let releaseOld!:()=>void,releaseDetails!:()=>void;
    const oldest=new Promise<void>(resolve=>{releaseOld=resolve;});
    const detail=new Promise<void>(resolve=>{releaseDetails=resolve;});
    await page.route('**/catalog-api/suggest?*', async route=>{
      if(route.request().url().includes('interstellar'))await oldest;
      await route.continue().catch(()=>{});
    });
    await page.route('**/catalog-api/item/*',async route=>{await detail;await route.continue().catch(()=>{});});
    try{
      const pending=page.waitForRequest(request=>request.url().includes('/suggest?')&&request.url().includes('interstellar'));
      const input=await search(page,'Interstellar');
      await pending;
      await input.fill('The Godfather');
      await expect(page.locator('[data-search-suggestion]')).toContainText('The Godfather');
      releaseOld();
      await expect(page.locator('[data-search-suggestion]')).not.toContainText('Interstellar');
      await input.press('ArrowDown');
      await expect(page.locator('[data-search-suggestion]')).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('heading',{name:'The Godfather'})).toBeVisible();
      await expect(page.getByText('An authorized detail fixture')).toHaveCount(0);
      releaseDetails();
      await expect(page.getByText('An authorized detail fixture').first()).toBeVisible();
      await expect(page.locator('h1 .detail-logo')).toHaveCount(0);
    }finally{releaseOld();releaseDetails();}
  }finally{await fixture.close();}
});

test('authorized logo alpha, alternate backdrops and an opaque-logo fallback keep titles visible',async({page})=>{
  test.skip(!process.env.RETROFIN_INTEGRATION_TEST,'Requires the local catalog gateway.');
  const fixture=await startJellyfinFixture({reviewTitles:true,moviesOnly:true,imageDelay:40});
  try{
    await connect(page,fixture.url);
    for(const name of ['Spectre','Interstellar','The Dark Knight Rises','Dune: Part Two']){
      await search(page,name==='Dune: Part Two'?'dune':name);
      await page.locator('[data-search-suggestion]').filter({hasText:name}).click();
      await expect(page.getByRole('heading',{name,exact:true})).toBeVisible();
      await expect(page.locator('.detail-background img')).toBeAttached();
      if(name==='Spectre'){
        await expect(page.locator('h1')).toHaveClass(/logo-ready/);
      }else if(name==='Interstellar'){
        await expect.poll(()=>fixture.calls.some(call=>call.path.endsWith('/Images/Backdrop/1'))).toBe(true);
        await expect(page.locator('h1')).toHaveClass(/logo-ready/);
      }else{
        await expect(page.locator('h1 .detail-title-text')).toBeVisible();
        await expect(page.locator('h1 .detail-logo')).toHaveCount(0);
      }
      if(name==='Dune: Part Two'){
        await expect(page.locator('.viewer-case')).toHaveClass(/\buhd\b/);
        await expect(page.locator('.case-insert')).toContainText('Dune: Part Two');
        await expect(page.locator('.case-insert')).toContainText('Arrival');
        await expect(page.locator('main.detail')).not.toContainText(/galaxyrg|WEBRip|x265/i);
        await expect(page.locator('.basic-disc-label')).toHaveText('Dune: Part Two');
      }
      await page.getByRole('button',{name:'Back to library'}).click();
    }
  }finally{await fixture.close();}
});


test('search recovers after a request failure and phone touch closes the overlay without changing routes',async({browser})=>{
  test.skip(!process.env.RETROFIN_INTEGRATION_TEST,'Requires the local catalog gateway.');
  const fixture=await startJellyfinFixture({reviewTitles:true,moviesOnly:true});
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,baseURL:process.env.RETROFIN_TEST_URL});
  try{
    const page=await context.newPage();
    await connect(page,fixture.url);
    const location=page.url();
    await page.route('**/catalog-api/suggest?*',route=>route.abort(),{times:1});
    const input=await search(page,'Spectre');
    await expect(page.getByRole('status').filter({hasText:'Search is temporarily unavailable.'})).toBeVisible();
    await input.fill('Interstellar');
    await expect(page.locator('[data-search-suggestion]').filter({hasText:'Interstellar'})).toBeVisible();
    const edge=await page.locator('#header-search').evaluate(el=>el.getBoundingClientRect().bottom);
    expect(edge).toBeLessThanOrEqual(844);
    await page.touchscreen.tap(2,Math.min(842,edge+50));
    await expect(input).toBeHidden();
    expect(page.url()).toBe(location);
  }finally{await Promise.all([context.close(),fixture.close()]);}
});

for(const [width,height] of [[1920,1080],[3840,2160]]){
  test('remote-direction search and physical case fit in the '+width+' TV viewport',async({page})=>{
    await page.setViewportSize({width,height});
    await page.addInitScript(()=>localStorage.setItem('retrofin:settings',JSON.stringify({mode:'tenfoot',autoRotate:false})));
    await page.goto('/');
    const input=await search(page,'Glass');
    await expect(page.locator('[data-search-suggestion]')).toBeVisible();
    await input.press('ArrowDown');
    await expect(page.locator('[data-search-suggestion]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading',{name:'Glass Ocean',exact:true})).toBeVisible();
    await expect(page.locator('.viewer-interior').first()).toBeHidden();
    await page.getByRole('button',{name:'Open case',exact:true}).click();
    await expect(page.locator('.viewer-interior').first()).toBeVisible();
    const casePanel=await page.locator('.viewer-panel').boundingBox();
    const info=await page.locator('.detail-info').boundingBox();
    expect(casePanel!.x+casePanel!.width).toBeLessThanOrEqual(info!.x+1);
    await page.getByRole('button',{name:'Close case',exact:true}).click();
    await expect(page.locator('.viewer-interior').first()).toBeHidden();
  });
}
