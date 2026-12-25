import {expect,test,type Page} from '@playwright/test';
import {startJellyfinFixture} from '../../integration/jellyfin-fixture.ts';

async function connect(page:Page,url:string){
  await page.goto('/');
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.locator('[data-settings-category="Account & server"]').click();
  await page.getByLabel('Jellyfin server address').fill(url);
  await page.getByLabel('Username',{exact:true}).fill('fixture-viewer');
  await page.getByLabel('Password',{exact:true}).fill('fixture-password');
  await page.getByRole('button',{name:'Connect',exact:true}).click();
  await expect(page.getByRole('button',{name:'Open Fixture Movies library'})).toBeVisible();
}

test('connected genre shelves, A-Z, apply and cancel use the same permission-scoped catalog',async({page})=>{
  test.skip(!process.env.RETROFIN_INTEGRATION_TEST,'Requires the integration gateway.');
  const fixture=await startJellyfinFixture({count:160,moviesOnly:true,reviewTitles:true});
  try{
    await connect(page,fixture.url);
    const library=page.getByRole('button',{name:'Open Fixture Movies library'});
    await library.click();
    await expect(page.locator('.collection-head .count')).toContainText('titles');
    const genreShelves=page.locator('[data-catalog-genre]');
    await expect(genreShelves.first()).toBeVisible();
    await expect(page.getByRole('navigation',{name:'Library pages',exact:true}).getByRole('button',{name:'Page 2'})).toBeEnabled();
    const groups=await genreShelves.locator('h2').allTextContents();
    expect(groups).toEqual([...new Set(groups)].sort((a,b)=>a.localeCompare(b)));
    const pagination=page.getByRole('navigation',{name:'Library pages',exact:true});
    await expect(pagination.getByRole('button',{name:'Page 2'})).toBeEnabled();
    await pagination.getByRole('button',{name:'Next'}).click();
    await expect(pagination.locator('.catalog-range')).toContainText('101–');
    await pagination.getByRole('button',{name:'Previous'}).click();
    await expect(pagination.locator('.catalog-range')).toContainText('1–100');

    const az=page.getByRole('button',{name:'Alphabetical A-Z'});
    await az.click();
    await expect(az).toHaveAttribute('aria-pressed','true');
    await expect(genreShelves).toHaveCount(0);
    await expect(page.locator('[data-catalog-alphabetical] .media-card').first()).toBeAttached();

    await page.getByRole('button',{name:'Filters',exact:true}).click();
    await page.getByRole('combobox',{name:'Order',exact:true}).selectOption('rating');
    expect(fixture.calls.some(call=>call.query.get('sortBy')?.startsWith('CommunityRating'))).toBeFalsy();
    await page.getByRole('button',{name:'Apply filters'}).click();
    await expect(page.locator('.case-rating').first()).toBeAttached();
    await page.getByRole('button',{name:'Filters 1',exact:true}).click();
    await page.getByRole('combobox',{name:'Order',exact:true}).selectOption('critic');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button',{name:'Filters 1',exact:true})).toBeFocused();
    expect(fixture.calls.some(call=>call.query.get('sortBy')?.startsWith('CriticRating'))).toBeFalsy();

    await page.getByRole('button',{name:'Genre',exact:true}).click();
    await expect(genreShelves.first()).toBeVisible();
    await expect(az).toHaveAttribute('aria-pressed','false');
  }finally{await fixture.close();}
});

test('category edits update Home and navigation and restore the original name',async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'Open Movies library'}).click();
  await page.getByRole('button',{name:'More library actions'}).click();
  await page.getByRole('button',{name:'Edit category'}).click();
  const editor=page.getByRole('dialog',{name:'Edit category'});
  await expect(editor.locator('.category-preview')).toBeVisible();
  await editor.getByLabel('Display name').fill('Screening Room');
  await editor.getByLabel('Upload cover').setInputFiles({name:'bad.webp',mimeType:'image/webp',buffer:Buffer.from('invalid')});
  await expect(editor.getByRole('status')).toContainText('does not match');
  await editor.getByLabel('Upload cover').setInputFiles('public/art/studio/movies.webp');
  await expect(editor.locator('.category-preview img')).toHaveAttribute('src',/^data:image\/jpeg;base64,/);
  await editor.getByRole('button',{name:'Save category'}).click();
  await expect(page.getByRole('heading',{name:/Screening Room/})).toBeVisible();
  await page.getByRole('button',{name:'RetroFin home'}).click();
  await expect(page.getByRole('button',{name:'Open Screening Room library'}).locator('img')).toHaveAttribute('src',/^data:image\/jpeg;base64,/);
  await page.reload();
  await page.getByRole('button',{name:'Open Screening Room library'}).click();
  await page.getByRole('button',{name:'More library actions'}).click();
  await page.getByRole('button',{name:'Edit category'}).click();
  await editor.getByRole('button',{name:'Restore default name'}).click();
  await editor.getByRole('button',{name:'Save category'}).click();
  await expect(page.getByRole('heading',{name:/^Movies/})).toBeVisible();
});
