import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const pictures=join(process.cwd(),'test-artifacts','visual-polish',process.env.RETROFIN_BROWSER || 'chrome');
mkdirSync(pictures,{recursive:true});
const screenshot=(page:Page,name:string)=>page.screenshot({path:join(pictures,`${name}.png`),animations:'allow'});

test('hover and remote focus lift a case without changing neighboring layout',async ({page})=>{
  await page.setViewportSize({width:1010,height:920});
  await page.goto('/');
  const track=page.locator('[data-shelf=movies] .shelf-track');
  const first=track.locator('.media-card').first();
  const shell=first.locator('.case-shell');
  const neighbor=track.locator('.media-card').nth(1);
  const original=await shell.evaluate(el=>getComputedStyle(el).transform);
  const position=()=>neighbor.evaluate(el=>[el.offsetLeft,el.offsetTop,el.offsetWidth,el.offsetHeight]);
  await expect(neighbor).toBeVisible();
  const box=await position();
  await first.hover();
  await expect(shell).not.toHaveCSS('transform',original);
  await expect(first.locator('.card-meta')).toHaveCSS('opacity','1');
  expect(await position()).toEqual(box);
  await page.mouse.move(2,2);
  await first.focus();
  await page.keyboard.press('ArrowRight');
  const focused=track.locator('.media-card:focus-visible');
  await expect(focused).toHaveCount(1);
  await expect(focused.locator('.card-meta')).toHaveCSS('opacity','1');
  await expect(focused.locator('.case-shell')).not.toHaveCSS('outline-color','rgba(0, 0, 0, 0)');
  const containment=await focused.locator('.case-shell').evaluate(el=>{
    const view=el.closest('.shelf-track')!.getBoundingClientRect();
    const box=el.getBoundingClientRect();
    return box.left>=view.left-.5 && box.right<=view.right+.5 && box.top>=view.top-.5;
  });
  expect(containment).toBeTruthy();
  await screenshot(page,'case-focus');
});

test('Showcase selects an aligned featured case, navigates without overflow, and restores focus',async({page})=>{
  await page.goto('/');
  if(process.env.RETROFIN_INTEGRATION_TEST)await expect(page.locator('[data-open="local-reference"]')).toHaveCount(1);
  for(const width of [390,960,1920]){
    await page.setViewportSize({width,height:900});
    await page.evaluate(zoom=>{document.documentElement.style.zoom=String(zoom);},width===960?1.25:1);
    const selector=page.getByRole('combobox',{name:'Browsing view'});
    if(await selector.isVisible())await selector.selectOption('showcase');
    else await page.getByRole('button',{name:'Showcase view',exact:true}).click();
    const shelf=page.locator('[data-shelf=movies] .feature-shelf');
    const selected=shelf.locator('[data-feature-position="0"] .media-card');
    await expect(shelf.getByRole('button',{name:'Next title'})).toHaveCount(0);
    await selected.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(selected).toBeFocused();
    const key=await selected.getAttribute('data-focus-key');
    await page.keyboard.press('ArrowRight');
    await expect(selected).not.toHaveAttribute('data-focus-key',key!);
    const layout=await shelf.locator('.case-shell:visible').evaluateAll(cases=>cases.map(el=>{
      const rect=el.getBoundingClientRect(),track=el.closest('.feature-track')!.getBoundingClientRect();
      return {width:(el as HTMLElement).offsetWidth,active:el.closest('[data-feature-position="0"]')!==null,
        complete:rect.left>=track.left-1&&rect.right<=track.right+1};
    }));
    expect(layout.length).toBeLessThanOrEqual(5);
    expect(layout.every(value=>value.complete)).toBeTruthy();
    const featured=layout.find(value=>value.active)!;
    expect(layout.filter(value=>!value.active).every(value=>value.width<featured.width)).toBeTruthy();
    if(width===1920) {
      const chosen=await selected.getAttribute('data-focus-key');
      await selected.press('Enter');
      await page.getByRole('button',{name:'Back to library'}).click();
      await expect(selected).toHaveAttribute('data-focus-key',chosen!);
      await expect(selected).toBeFocused();
      await screenshot(page,'showcase');
    }
  }
});

test('episode rows update without remounting the case and launch the selected episode',async({page})=>{
  await page.setViewportSize({width:1440,height:1000});
  await page.goto('/#atlas-house');
  const viewer=page.locator('.viewer-rotator');
  await viewer.evaluate(el=>el.setAttribute('data-render-instance','initial'));
  await expect(page.locator('.episode-still')).toHaveCount(3);
  await expect(page.locator('.episode progress[value="21"]')).toHaveCount(1);
  await expect(page.getByRole('button',{name:/Resume A Room for Rain/})).toBeVisible();
  await screenshot(page,'television-details');
  await page.locator('[data-season-card="2"]').click();
  await expect(page.locator('.episode')).toHaveCount(2);
  await expect(page.locator('.episode-list').getByText('Rooms We Leave Behind',{exact:true})).toBeVisible();
  await expect(viewer).toHaveAttribute('data-render-instance','initial');
  await page.getByRole('button',{name:/Play The Seventh Door demo/}).click();
  const dialog=page.getByRole('dialog',{name:'Disc Launch demo'});
  await expect(dialog).toContainText('The Seventh Door');
  await expect(dialog).toHaveCSS('--launch-duration','2760ms');
  await expect(dialog.locator('.launch-moving-disc')).toHaveCSS('animation-duration','2.76s');
  await dialog.evaluate(dialog=>{
    for(const animation of dialog.getAnimations({subtree:true})){
      animation.pause();
      animation.currentTime=1160;
    }
  });
  await page.screenshot({path:join(pictures,'disc-launch.png')});
  await page.getByRole('button',{name:'Skip animation'}).click();
  await expect(dialog).toHaveCount(0);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.getByRole('button',{name:/Play The Seventh Door demo/}).click();
  await expect(dialog).toHaveCount(0);
});

test('settings have one heading and accessible category selection at desktop and mobile widths',async({page})=>{
  await page.setViewportSize({width:1440,height:950});
  await page.goto('/');
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await expect(page.locator('#main h1')).toHaveCount(1);
  await expect(page.getByRole('navigation',{name:'Settings categories'})).toBeVisible();
  await screenshot(page,'settings');
  await page.setViewportSize({width:390,height:844});
  const select=page.getByRole('combobox',{name:'Settings category'});
  await expect(select).toBeVisible();
  await select.selectOption('RetroFin animations');
  await expect(page.locator('[data-launch-mode]')).toBeVisible();
  await page.locator('[data-launch-mode]').selectOption('full');
  await page.goto('/#night-drive');
  await expect(page.locator('.case-interaction')).toBeVisible();
  await expect(page.getByRole('button',{name:'Inspect case',exact:true})).toHaveCount(0);
  await expect(page.locator('.viewer-panel [data-open-case]')).toHaveCount(1);
  await expect(page.getByRole('group',{name:'Inspect case edges'})).toBeVisible();
  await page.locator('[data-launch]').click();
  const dialog=page.getByRole('dialog',{name:'Disc Launch demo'});
  await expect(dialog).toHaveCSS('--launch-duration','5290ms');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('Quick Disc Launch completes on its own and restores playback focus',async({page})=>{
  await page.goto('/#night-drive');
  const play=page.locator('[data-launch]');
  await play.focus();
  const started=Date.now();
  await page.keyboard.press('Enter');
  const dialog=page.getByRole('dialog',{name:'Disc Launch demo'});
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveCount(0,{timeout:4000});
  expect(Date.now()-started).toBeGreaterThanOrEqual(2200);
  await expect(play).toBeFocused();
  await expect(page.getByText('Simulated resume · Night Drive · 46:26')).toBeVisible();
});

test('mixed v1 surfaces decorate a case with no engine front cover',async({page})=>{
  const recordId='00000000-0000-4000-8000-000000000010';
  const manifest={
    version:1,mediaId:'night-drive',availability:'ready',suggestedCase:'bluray',acquisitionStatus:'local_imported',
    authenticity:'user_supplied',selectedArtworkId:recordId,provenance:null,crop:null,alternates:[],
    generation:null,surfaceProvenance:{disc:{artworkId:recordId,authenticity:'generated',provider:'generated'}},
    textures:{front:null,back:null,spine:null,disc:null,interior:null,original:null}
  };
  await page.route('**/cover-api/v1/artwork/shelves?*',route=>route.fulfill({json:[manifest]}));
  await page.route('**/cover-api/v1/media/night-drive/manifest?*',route=>{
    const texture=(kind:string,authenticity:string)=>({
      url:`/v1/artwork/${recordId}/file/${kind}_1280`,width:120,height:180,bytes:500,format:'jpeg',
      artworkId:recordId,authenticity,provider:authenticity==='generated'?'generated':'local'
    });
    return route.fulfill({json:{...manifest,textures:{...manifest.textures,back:texture('back','user_supplied'),spine:texture('spine','user_supplied'),disc:texture('disc','generated')}}});
  });
  await page.route(`**/cover-api/v1/artwork/${recordId}/file/*`,route=>route.fulfill({path:'public/art/fictional-cinema-sheet.jpg',contentType:'image/jpeg'}));
  await page.goto('/#night-drive');
  const box=page.locator('.viewer-case');
  await expect(box).toHaveClass(/has-auth-back/);
  await expect(box).toHaveClass(/has-auth-spine/);
  await expect(box.locator('.authentic-front')).toHaveCount(0);
  await expect(box.locator('.cover-image')).toBeVisible();
  await expect(box.locator('.authentic-disc')).toHaveCount(1);
  const provenance=page.locator('.artwork-source');
  await page.locator('.detail-more > summary').click();
  await provenance.locator('summary').click();
  await expect(provenance).toContainText('disc · generated');
  await screenshot(page,'movie-details');
});
