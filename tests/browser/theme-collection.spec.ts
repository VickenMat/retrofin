import { setGroup } from './library-controls';
import { expect, test } from '@playwright/test';

for (const [legacy,theme,label] of [
  ['store','store','Video Store'],
  ['light','collector','Modern Collector'],
  ['dark','theater','Private Theater']
] as const) {
  test(`${legacy} preferences open as ${label} and keep separate overrides`,async({page})=>{
    await page.addInitScript(legacy=>{
      if(!localStorage.getItem('retrofin:settings')) {
        localStorage.setItem('retrofin:settings',JSON.stringify({
          theme:legacy,material:'metal',accent:'#8b4800',animation:37,preset:'performance',launchMode:'off'
        }));
      }
    },legacy);
    await page.goto('/');
    const app=page.locator('#app');
    await expect(app).toHaveAttribute('data-theme',theme);
    await expect(app).toHaveAttribute('data-material','metal');
    await expect(app).toHaveAttribute('data-preset','performance');
    await expect(app).toHaveCSS('--accent','#8b4800');
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    const picker=page.locator('[data-beta-theme]');
    await expect(picker.locator('option:checked')).toHaveText(label);
    await picker.selectOption(theme==='store'?'collector':'store');
    await page.reload();
    await expect(app).toHaveAttribute('data-theme',theme==='store'?'collector':'store');
    await expect(app).toHaveAttribute('data-material','metal');
    await expect(app).toHaveAttribute('data-preset','performance');
    expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('retrofin:settings') ?? '{}'))).toMatchObject({
      material:'metal',accent:'#8b4800',animation:37,preset:'performance',launchMode:'off'
    });
  });
}

for(const theme of ['store','collector','theater']){
  test(`${theme} keeps the shared library, browsing layouts and direct resume usable`,async({page})=>{
    await page.addInitScript(theme=>localStorage.setItem('retrofin:settings',JSON.stringify({theme})),theme);
    await page.setViewportSize({width:1100,height:870});
    await page.goto('/');
    await expect(page.locator('#app')).toHaveAttribute('data-theme',theme);
    const track=page.locator('[data-shelf="movies"] .shelf-track');
    const pair=track.locator('.media-card').filter({has:page.locator('.case-shell.bluray,.case-shell.dvd')});
    const dimensions=await pair.locator('.case-shell').evaluateAll(cases=>cases.map(el=>{
      const style=getComputedStyle(el);
      return `${style.width} ${style.height}`;
    }));
    expect(dimensions.length).toBeGreaterThan(1);
    expect(new Set(dimensions).size).toBe(1);
    await page.locator('[data-view="spine"]').click();
    await track.locator('.media-card').first().focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tooltip')).toContainText((await track.locator('.media-card:focus').getAttribute('aria-label'))!.replace(/^View (.*), \d+$/,'$1'));
    await page.keyboard.press('Escape');
    await page.locator('[data-view="showcase"]').click();
    await expect(track).toHaveClass(/view-showcase/);
    await expect.poll(()=>track.evaluate(el=>{
      const shelf=el.getBoundingClientRect();
      return [...el.querySelectorAll('.case-shell')].every(caseFace=>{
        const card=caseFace.getBoundingClientRect();
        return !(card.left<shelf.right-.5 && card.right>shelf.right+.5);
      });
    })).toBeTruthy();
    await page.locator('[data-resume="atlas-house"]').click();
    await expect(page.getByRole('dialog')).toContainText('A Room for Rain');
    await page.getByRole('button',{name:'Skip animation'}).click();
    await expect(page.getByText('Simulated resume · A Room for Rain · 10:42')).toBeVisible();
    await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Movies'}).click();
    await expect(page.getByRole('button',{name:'Showcase view',exact:true})).toHaveAttribute('aria-pressed','true');
    await page.getByRole('button',{name:'Cover view',exact:true}).click();
    await setGroup(page,'genre');
    await page.locator('[data-group-value="Adventure"]').click();
    await expect(page.locator('.wall-track').first()).toBeVisible();
    await page.setViewportSize({width:390,height:844});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
    await page.goto('/#atlas-house');
    await expect(page.locator('.detail-background img')).toHaveAttribute('src','/art/backdrops/atlas-house.webp');
    await expect(page.getByRole('button',{name:'Open case'})).toBeVisible();
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    const label=page.locator('.settings-card label').first();
    await expect(label).toBeVisible();
    const [ink,paper] = await label.evaluate(el=>[
      getComputedStyle(el).color,
      getComputedStyle(el.closest('.settings-card')!).backgroundColor
    ]);
    const luminance=(color:string)=>{
      const channels=(color.match(/[0-9.]+/g) ?? []).map(Number).slice(0,3).map(n=>n/255)
        .map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);
      return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;
    };
    const values=[luminance(ink),luminance(paper)].sort((a,b)=>b-a);
    expect((values[0]+.05)/(values[1]+.05)).toBeGreaterThanOrEqual(4.5);
  });
}
