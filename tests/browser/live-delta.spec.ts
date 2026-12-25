import {expect,test,type Page} from '@playwright/test';
import {startJellyfinFixture} from '../../integration/jellyfin-fixture.ts';

const longTitle='The Assassination of Jesse James by the Coward Robert Ford';

async function connect(page:Page,url:string){
  await page.goto('/');
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  const categories=page.getByRole('combobox',{name:'Settings category'});
  if(await categories.isVisible())await categories.selectOption({label:'Account & server'});
  else await page.locator('[data-settings-category="Account & server"]').click();
  await page.getByLabel('Jellyfin server address').fill(url);
  await page.getByLabel('Username',{exact:true}).fill('fixture-viewer');
  await page.getByLabel('Password',{exact:true}).fill('fixture-password');
  await page.getByRole('button',{name:'Connect',exact:true}).click();
  await expect(page.getByRole('button',{name:'Open Fixture Movies library'})).toBeVisible();
}

async function sort(page:Page,value:string,descending=false){
  await page.getByRole('button',{name:/^Filters/}).click();
  await page.getByRole('combobox',{name:'Order',exact:true}).selectOption(value);
  await page.getByRole('combobox',{name:'Direction',exact:true}).selectOption(descending?'desc':'asc');
  await page.getByRole('button',{name:'Apply filters',exact:true}).click();
}

test('category, recent View all and related View all use Jellyfin SortName',async({page})=>{
  test.skip(!process.env.RETROFIN_INTEGRATION_TEST,'Requires the local catalog gateway.');
  const fixture=await startJellyfinFixture({count:768,moviesOnly:true,reviewTitles:true});
  try{
    await page.addInitScript(()=>localStorage.setItem('retrofin:home:'+JSON.stringify(['local','demo']),
      JSON.stringify({version:2,sections:['libraries','movies','added-movies']})));
    await connect(page,fixture.url);
    for(const shelf of ['movies','added-movies']){
      const request=page.waitForRequest(req=>req.url().includes('/catalog-api/items?')&&req.url().includes('rail='+shelf));
      await page.locator(`[data-shelf="${shelf}"]`).getByRole('button',{name:'View all',exact:true}).click();
      expect(new URL((await request).url()).searchParams.get('sort')).toBe('name');
      await expect(page.locator('[data-catalog-genre]').first()).toBeAttached();
      await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Home',exact:true}).click();
    }
    await page.getByRole('button',{name:'Open Fixture Movies library'}).click();
    await expect(page.locator('.collection-head .count')).toHaveText('774 titles');
    expect(fixture.calls.filter(call=>call.path==='/Items'&&call.query.has('parentId')).at(-1)?.query.get('sortBy')).toBe('SortName');
    await page.getByRole('button',{name:'Search',exact:true}).click();
    await page.getByRole('searchbox').fill('Orchard Signal');
    await page.locator('[data-search-suggestion]').click();
    const related=page.getByRole('region',{name:'Related titles',exact:true});
    await expect(related.getByRole('button',{name:/View Paper Astronomy/})).toBeVisible();
    await related.getByRole('button',{name:'View all'}).click();
    await expect(page.getByRole('heading',{name:/Related titles/})).toBeVisible();
    await expect(page.locator('.wall-track .media-card').first()).toHaveAccessibleName(/The Godfather/);
  }finally{await fixture.close();}
});

test('ratings, sorting and viewport survive changing view and returning from details',async({page})=>{
  test.skip(!process.env.RETROFIN_INTEGRATION_TEST,'Requires the local catalog gateway.');
  const fixture=await startJellyfinFixture({count:768,moviesOnly:true,reviewTitles:true});
  try{
    await connect(page,fixture.url);
    await page.getByRole('button',{name:'Open Fixture Movies library'}).click();
    await page.locator('[data-toggle-az]').click();
    await sort(page,'rating',true);
    const nav=page.locator('.site-header [data-nav-views]');
    await expect(page.locator('[data-catalog-alphabetical] .case-rating').first()).toHaveAttribute('aria-label',/Community rating \d\.\d out of 10/);
    await expect(page.locator('[data-catalog-alphabetical] .case-rating.rating-missing').first()).toBeAttached();
    await expect(page.getByRole('navigation',{name:'Library pages',exact:true}).getByRole('button',{name:'Page 8'})).toBeEnabled();
    const requestCount=fixture.calls.filter(call=>call.path==='/Items'&&call.query.get('parentId')&&call.query.get('startIndex')==='0').length;
    for(const mode of ['Spine','Showcase','Cover']){
      await nav.getByRole('button',{name:mode+' view',exact:true}).click();
      await expect(nav.getByRole('button',{name:mode+' view',exact:true})).toBeFocused();
      await expect(page.locator('.case-rating').first()).toBeVisible();
    }
    expect(fixture.calls.filter(call=>call.path==='/Items'&&call.query.get('parentId')&&call.query.get('startIndex')==='0')).toHaveLength(requestCount);
    await sort(page,'critic',true);
    const card=page.locator('[data-catalog-alphabetical] .media-card').first();
    await expect(card).toHaveAccessibleName(/Orchard Signal|Spectre|Dune|Interstellar|Godfather|Dark Knight/);
    await expect(card.locator('.case-rating')).toHaveAttribute('aria-label',/Critic rating \d+%/);
    await card.click();
    await expect(nav).toBeHidden();
    await page.getByRole('button',{name:'Back to library'}).click();
    await expect(card).toBeFocused();
    await expect(card.locator('.case-rating')).toHaveAttribute('aria-label',/Critic rating \d+%/);
    await sort(page,'name');
    await expect(page.locator('.case-rating')).toHaveCount(0);
  }finally{await fixture.close();}
});

test('landscape-only artwork has undistorted portrait packaging and the spine preview has the full title',async({page})=>{
  test.skip(!process.env.RETROFIN_INTEGRATION_TEST,'Requires the local catalog gateway.');
  const fixture=await startJellyfinFixture({count:768,moviesOnly:true,reviewTitles:true});
  try{
    await connect(page,fixture.url);
    await page.getByRole('button',{name:'Open Fixture Movies library'}).click();
    await page.locator('[data-toggle-az]').click();
    await expect(page.getByRole('navigation',{name:'Library pages',exact:true}).getByRole('status')).toHaveText('1–100 of 774');
    const item=page.getByRole('button',{name:new RegExp('View '+longTitle)});
    await item.scrollIntoViewIfNeeded();
    const sleeve=item.locator('.landscape-package');
    await expect(sleeve.locator('.cover-copy strong')).toHaveText(longTitle);
    const photo=sleeve.locator('img');
    await expect.poll(()=>photo.evaluate((img:HTMLImageElement)=>img.naturalWidth/img.naturalHeight)).toBeGreaterThan(1.5);
    await expect(photo).toHaveCSS('object-fit','contain');
    await expect.poll(()=>fixture.calls.some(call=>call.path.endsWith('/Images/Thumb'))).toBe(true);
    await page.getByRole('button',{name:'Spine view',exact:true}).click();
    await expect(item.locator('.spine-title')).toContainText('the Coward Robert Ford');
    await item.hover();
    await expect(page.locator('.spine-preview')).toContainText(longTitle);
  }finally{await fixture.close();}
});

test('phone navigation uses one selector and keeps the current search query',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  const switcher=page.getByRole('combobox',{name:'Browsing view'});
  await expect(switcher).toBeVisible();
  await expect(page.getByRole('button',{name:'Spine view',exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Search',exact:true}).click();
  await page.getByRole('searchbox').fill('Glass');
  await page.getByRole('searchbox').press('Enter');
  await switcher.selectOption('spine');
  await expect(page).toHaveURL(/q=Glass/);
  await expect(page.locator('.wall-track.view-spine')).toBeVisible();
});


test('TV remote direction can select every navbar presentation',async({page})=>{
  await page.setViewportSize({width:1920,height:1080});
  await page.addInitScript(()=>localStorage.setItem('retrofin:settings',JSON.stringify({mode:'tenfoot'})));
  await page.goto('/');
  const cover=page.getByRole('button',{name:'Cover view',exact:true});
  const spine=page.getByRole('button',{name:'Spine view',exact:true});
  const showcase=page.getByRole('button',{name:'Showcase view',exact:true});
  await cover.focus();
  await page.keyboard.press('ArrowRight');
  await expect(spine).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(spine).toHaveAttribute('aria-pressed','true');
  await page.keyboard.press('ArrowRight');
  await expect(showcase).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(showcase).toHaveAttribute('aria-pressed','true');
});
