import {expect,test} from '@playwright/test';
import {startJellyfinFixture} from '../../integration/jellyfin-fixture.ts';

test('Movies exposes all 774 cases with numbered pages, bounded rows and persistent size',async({page})=>{
  test.skip(!process.env.RETROFIN_INTEGRATION_TEST,'Requires the integration gateway.');
  const fixture=await startJellyfinFixture({count:774,moviesOnly:true});
  try{
    await page.goto('/');
    await page.evaluate(async url=>{
      const res=await fetch('/catalog-api/connect',{method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({url,username:'fixture-viewer',password:'fixture-password'})});
      if(!res.ok)throw new Error('Fixture login failed.');
    },fixture.url);
    await page.reload();
    const movies=page.getByRole('button',{name:'Open Fixture Movies library'});
    await movies.click();
    const pager=page.getByRole('navigation',{name:'Library pages',exact:true});
    const range=pager.getByRole('status');
    const size=pager.getByRole('combobox',{name:'Titles per page'});
    await expect(page.getByRole('button',{name:'Genre',exact:true})).toHaveAttribute('aria-pressed','true');
    await expect(range).toHaveText('1–100 of 774');
    await expect(pager.getByRole('button',{name:'Page 8'})).toBeEnabled();
    await page.getByRole('button',{name:'Alphabetical A-Z'}).click();
    const last=pager.getByRole('button',{name:'Page 8'});
    await last.focus();
    await page.keyboard.press('Enter');
    await expect(range).toHaveText('701–774 of 774');
    const rows=page.locator('[data-catalog-row]');
    const tail=rows.last();
    await tail.scrollIntoViewIfNeeded();
    await expect(tail.getByRole('button',{name:/View Paper Astronomy/})).toBeVisible();
    await expect(page.locator('[data-catalog-sentinel]')).toHaveCount(0);
    await expect(pager.getByRole('button',{name:'Next'})).toBeDisabled();
    await size.selectOption('200');
    await expect(range).toHaveText('1–200 of 774');
    await pager.getByRole('button',{name:'Page 4'}).click();
    await expect(range).toHaveText('601–774 of 774');
    await size.selectOption('500');
    await expect(range).toHaveText('1–500 of 774');
    expect(await page.locator('[data-catalog-row] .media-card').count()).toBeLessThan(100);
    await pager.getByRole('button',{name:'Page 2'}).click();
    await expect(range).toHaveText('501–774 of 774');
    await page.getByRole('button',{name:'Genre',exact:true}).click();
    await expect(range).toHaveText('1–500 of 774');
    await pager.getByRole('button',{name:'Page 2'}).click();
    await expect(page.locator('[data-catalog-genre] h2').first()).toContainText('continued');
    await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Home',exact:true}).click();
    await movies.click();
    await expect(range).toHaveText('501–774 of 774');
    await page.reload();
    await movies.click();
    await expect(size).toHaveValue('500');
    await expect(range).toHaveText('1–500 of 774');
  }finally{await fixture.close();}
});
