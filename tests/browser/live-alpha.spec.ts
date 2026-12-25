import {expect,test} from '@playwright/test';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer as createViteServer} from 'vite';
import sharp from 'sharp';
import {createCoverCatalog} from '../../cover-engine/catalog.ts';
import {startCoverServer} from '../../cover-engine/server.ts';
import {importArtwork} from '../../cover-engine/processor.ts';
import {CatalogArtwork} from '../../integration/catalog-artwork.ts';
import {createCatalogGateway} from '../../integration/jellyfin-gateway.ts';
import {startJellyfinFixture} from '../../integration/jellyfin-fixture.ts';

test('fixture browser uses scoped CE-10 artwork, collection members and a read-only channel guide',async({page})=>{
  const fixture=await startJellyfinFixture();
  const directory=await mkdtemp(join(tmpdir(),'retrofin-fixture-alpha-'));
  const serverId='00000000000000000000000000000001',mediaId='0000000000000000000000000000000a';
  const key='synthetic-alpha-test-delegation-key-only';
  try{
    const editionId='00000000000000000000000000000047';
    const catalog=createCoverCatalog({version:1,items:[{metadata:{identity:{itemId:mediaId,kind:'movie',title:'Orchard Signal'}}}]});
    // The synchronized engine adds version metadata after validating the catalog snapshot.
    const entries=new Map(catalog.entries);
    entries.set(mediaId,{...entries.get(mediaId)!,jellyfin:{imageTags:{},backdropTags:[],versions:[{id:editionId,name:'Festival cut'}],chapters:[]}});
    const engine=await startCoverServer({dataDirectory:directory,artworkGrantSecret:key,catalog:{...catalog,entries}});
    try{
      const art=await sharp({create:{width:30,height:44,channels:3,background:'#546879'}}).png().toBuffer();
      for(const kind of ['front','interior'] as const){
        const record=await importArtwork(engine.store,{mediaItemId:mediaId,kind,data:art});
        engine.store.select(mediaId,record.id);
      }
      const editionArt=await importArtwork(engine.store,{mediaItemId:mediaId,kind:'front',data:await sharp({create:{width:34,height:49,channels:3,background:'#794759'}}).png().toBuffer()});
      engine.store.select(mediaId,editionArt.id,false,editionId);
      const gateway=createCatalogGateway({artwork:new CatalogArtwork(new URL(engine.url+'/'),serverId,key)});
      const vite=await createViteServer({cacheDir:join(directory,'vite-cache'),server:{host:'127.0.0.1',ws:false},plugins:[{
        name:'isolated-live-alpha-fixture',
        configureServer(server){server.middlewares.use('/catalog-api',(req,res)=>void gateway(req,res));}
      }]});
      try{
        const http=vite.httpServer!;
        await new Promise<void>(resolve=>http.listen(0,'127.0.0.1',resolve));
        const address=http.address();
        if(!address||typeof address==='string')throw new Error('Fixture browser server failed to start');
        const base='http://127.0.0.1:'+address.port;
        await page.goto(base);
        await page.getByRole('button',{name:'Settings',exact:true}).click();
        await page.locator('[data-settings-category="Account & server"]').click();
        await page.getByLabel('Jellyfin server address').fill(fixture.url);
        await page.getByLabel('Username',{exact:true}).fill('fixture-viewer');
        await page.getByLabel('Password',{exact:true}).fill('fixture-password');
        await page.getByRole('button',{name:'Connect',exact:true}).click();
        await page.getByRole('button',{name:'Open Fixture Collections library'}).click();
        await page.getByRole('button',{name:'Harbor and Mountain',exact:true}).click();
        await expect(page.getByRole('heading',{name:'Harbor and Mountain'})).toBeVisible();
        await page.getByRole('button',{name:'Filters',exact:true}).click();
        await expect(page.getByRole('combobox',{name:'Genre',exact:true})).toBeVisible();
        await page.getByRole('button',{name:'Close Filters'}).click();
        await page.getByRole('button',{name:'Spine view',exact:true}).click();
        const shelfSpine=page.getByRole('button',{name:/View Orchard Signal/}).locator('.authentic-spine');
        await expect(shelfSpine).toHaveCount(0);
        const approvedSpine=await importArtwork(engine.store,{mediaItemId:mediaId,kind:'spine',data:await sharp({create:{width:24,height:185,channels:3,background:'#75634d'}}).png().toBuffer()});
        engine.store.select(mediaId,approvedSpine.id);
        await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
        await expect(shelfSpine).toHaveAttribute('src',/\/texture\/spine\?size=192&v=/);
        await expect(shelfSpine).toHaveCSS('object-fit','contain');
        await page.getByRole('button',{name:'Cover view',exact:true}).click();
        let releaseArtwork!:()=>void;
        const delayed=new Promise<void>(resolve=>{releaseArtwork=resolve;});
        await page.route('**/catalog-api/cover/*/manifest?*',async route=>{
          if(route.request().url().includes('size=1280'))await delayed;
          await route.continue().catch(()=>{});
        });
        try{
          await page.getByRole('button',{name:/View Orchard Signal/}).click();
          await expect(page.getByRole('heading',{name:'Orchard Signal',exact:true})).toBeVisible();
          await expect(page.locator('.viewer-cover .authentic-front')).toHaveAttribute('src',/\/catalog-api\/(?:art|cover)\//);
          await expect(page.locator('.back-copy')).toContainText('Orchard Signal');
        }finally{releaseArtwork();}
        const texture=page.locator('.viewer-cover .authentic-front');
        await expect(texture).toHaveAttribute('src',/\/catalog-api\/cover\/[a-f0-9-]+\/texture\/front\?size=1280/);
        await expect.poll(()=>texture.evaluate((image:HTMLImageElement)=>image.naturalWidth)).toBeGreaterThan(0);
        await expect(page.locator('[data-insert-art]')).toHaveAttribute('src',/\/texture\/interior\?size=1280/);
        const front=(await texture.getAttribute('src'))!;
        const response=await page.request.get(base+front);
        expect(response.headers()['cache-control']).toContain('no-store');
        expect((await page.request.get(base+front.replace('/front','/original'))).status()).toBe(404);
        expect((await fetch(base+front)).status).toBe(401);
        expect((await page.request.get(base+front.replace(/cover\/[a-f0-9-]+/,'cover/'+crypto.randomUUID()))).status()).toBe(404);
        await page.getByLabel('Case edition').selectOption({label:'Festival cut · 1080p'});
        await expect(page.locator('.viewer-cover .authentic-front')).toHaveAttribute('src',/\/texture\/front\?size=1280&edition=[a-f0-9-]+&v=[a-f0-9]{24}$/);
        const scoped=(await page.locator('.viewer-cover .authentic-front').getAttribute('src'))!;
        expect((await page.request.get(base+scoped)).ok()).toBeTruthy();
        expect((await page.request.get(base+scoped.replace(/edition=[a-f0-9-]+/,'edition='+crypto.randomUUID()))).status()).toBe(404);
        fixture.blockFilm();
        expect((await page.request.get(base+scoped)).status()).toBe(404);
        expect((await page.request.get(base+front)).status()).toBe(404);
        await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Live TV',exact:true}).click();
        const live=page.locator('.channel-case');
        await expect(live).toContainText('Fictional bulletin');
        await expect(live.locator('.category-logo')).toHaveAttribute('src',/\/catalog-api\/(?:art|cover)\//);
        await expect(live.locator('.category-progress')).toBeAttached();
        await page.getByText('Program guide',{exact:true}).click();
        await page.getByRole('button',{name:'Show schedule'}).click();
        await expect(page.locator('[data-guide-schedule]')).toContainText('Evening magazine');
        await expect(page.locator('[data-guide-schedule]')).not.toContainText('Private fixture guide');
        const [popup]=await Promise.all([page.waitForEvent('popup'),live.click()]);
        await popup.waitForURL(/\/fixture\/web\/index\.html#\/details\?id=/);
        expect(popup.url()).not.toContain('fixture-token');
        await expect(page.getByRole('dialog',{name:'Disc Launch'})).toHaveCount(0);
        expect(fixture.calls.filter(call=>call.method==='POST').map(call=>call.path)).toEqual(['/Users/AuthenticateByName']);
      }finally{await vite.close();}
    }finally{await engine.close();}
  }finally{await Promise.all([fixture.close(),rm(directory,{recursive:true,force:true})]);}
});

test('short room and category case proportions match the media wall',async({page})=>{
  await page.setViewportSize({width:1440,height:1100});
  for(const theme of ['store','collector','theater']){
    await page.addInitScript(value=>localStorage.setItem('retrofin:settings',JSON.stringify({theme:value})),theme);
    await page.goto('/');
    const reference=await page.locator('[data-focus-key="movies:night-drive"] .case-shell').evaluate(node=>node.getBoundingClientRect().width);
    for(const section of ['collections','live']){
      await page.evaluate(()=>window.scrollTo(0,0));
      await page.getByRole('navigation',{name:'Primary'}).locator('[data-section="'+section+'"]').click();
      const face=page.locator('.media-card .case-shell').first();
      expect(await face.evaluate(node=>node.getBoundingClientRect().width)).toBeGreaterThan(reference*.8);
      expect(await face.evaluate(node=>node.getBoundingClientRect().height/node.getBoundingClientRect().width)).toBeCloseTo(190/135,1);
      await expect(page.locator('.room-floor')).toHaveCount(1);
      await expect(page.locator('.room-cap')).toHaveCount(1);
      await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
      await expect.poll(()=>page.locator('.room-floor').evaluate(node=>Math.abs(node.getBoundingClientRect().bottom-innerHeight))).toBeLessThan(2);
    }
  }
});

test('wheel browsing advances between case windows and keeps the mounted catalog bounded',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/');
  await page.evaluate(()=>{
    (window as Window&{__retrofinBenchmark:{setSyntheticCount(count:number):void}}).__retrofinBenchmark.setSyntheticCount(250);
  });
  const wall=page.locator('.wall-track .media-card');
  await expect(wall).toHaveCount(48);
  for(const expected of [96,144,144]){
    const more=page.locator('[data-load-more]');
    await more.evaluate(button=>window.scrollTo(0,window.scrollY+button.getBoundingClientRect().top-innerHeight+45));
    await page.mouse.move(600,710);
    const key=await wall.last().getAttribute('data-focus-key');
    await page.mouse.wheel(0,210);
    await expect(wall.last()).not.toHaveAttribute('data-focus-key',key!);
    await expect(wall).toHaveCount(expected);
  }
  await expect(page.locator('[data-wall-previous]')).toBeAttached();
});

test('a restricted collection member cannot supply the case sleeve or open as a member',async({page})=>{
  await page.goto('/');
  await page.evaluate(()=>{
    type Library={id:string;name:string;kind:'movies'|'collections';itemIds:Set<string>};
    (window as Window&{__retrofinBenchmark:{setLibraries(values:Library[]):void}}).__retrofinBenchmark.setLibraries([
      {id:'limited',name:'Limited Movies',kind:'movies',itemIds:new Set(['silverline'])},
      {id:'collections',name:'Collections',kind:'collections',itemIds:new Set(['after-dark'])}
    ]);
  });
  await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Collections'}).click();
  const collection=page.getByRole('button',{name:'After Dark',exact:true});
  await expect(collection.locator('.cover-art')).toHaveCount(0);
  await collection.click();
  await expect(page.getByText('No media found')).toBeVisible();
});
