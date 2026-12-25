import {expect,test,type Page} from '@playwright/test';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer as createViteServer} from 'vite';
import sharp from 'sharp';
import {createCoverCatalog} from '../../cover-engine/catalog.ts';
import {startCoverServer} from '../../cover-engine/server.ts';
import {importArtwork} from '../../cover-engine/processor.ts';
import {CatalogArtwork} from '../../integration/catalog-artwork.ts';
import {createCatalogGateway} from '../../integration/jellyfin-gateway.ts';
import {startJellyfinFixture} from '../../integration/jellyfin-fixture.ts';
import type {ArtworkManifest} from '../../src/artwork/manifest.ts';

const id=(n:number)=>n.toString(16).padStart(32,'0');
const movie=id(205), festival=id(851);
const fixtureGrant='synthetic-epsilon-grant-for-tests-only';

async function openDune(page:Page){
  await page.getByRole('button',{name:'Search',exact:true}).click();
  await page.getByRole('searchbox').fill('Dune');
  await page.locator('[data-search-suggestion]').filter({hasText:'Dune: Part Two'}).click();
  await expect(page.getByRole('heading',{name:'Dune: Part Two',exact:true})).toBeVisible();
}

test('Dune approves independent surfaces, revises an open case and matches its shelf, edition and launch',async({page})=>{
  const fixture=await startJellyfinFixture({reviewTitles:true,moviesOnly:true,imageDelay:55});
  const temp=await mkdtemp(join(tmpdir(),'retrofin-epsilon-fixture-'));
  const external=process.env.RETROFIN_CE_CONTRACT_ARCHIVE??process.env.RETROFIN_CE14_TEST_ARCHIVE;
  const engineServer:typeof startCoverServer=external?(await import(pathToFileURL(join(external,'cover-engine/server.ts')).href)).startCoverServer:startCoverServer;
  const importer:typeof importArtwork=external?(await import(pathToFileURL(join(external,'cover-engine/processor.ts')).href)).importArtwork:importArtwork;
  const catalog=createCoverCatalog({version:1,items:[{metadata:{identity:{itemId:movie,kind:'movie',title:'Dune: Part Two'}}}]});
  const entries=new Map(catalog.entries);
  entries.set(movie,{...entries.get(movie)!,jellyfin:{imageTags:{},backdropTags:[],versions:[{id:id(850),name:'Standard cut'},{id:festival,name:'Festival cut'}],chapters:[]}});
  const engine=await engineServer({dataDirectory:temp,artworkGrantSecret:fixtureGrant,catalog:{...catalog,entries}});
  const gateway=createCatalogGateway({artwork:new CatalogArtwork(new URL(engine.url+'/'),id(1),fixtureGrant)});
  const vite=await createViteServer({cacheDir:join(temp,'vite'),server:{host:'127.0.0.1',ws:false},plugins:[{
    name:'epsilon-case-fixture',configureServer(server){server.middlewares.use('/catalog-api',(req,res)=>void gateway(req,res));}
  }]});
  const approve=async(kind:'front'|'back'|'spine'|'disc'|'interior',color:string,edition?:string)=>{
    const width=kind==='spine'?28:kind==='disc'?244:196;
    const height=kind==='disc'?244:272;
    const data=await sharp({create:{width,height,channels:3,background:color}}).png().toBuffer();
    const record=await importer(engine.store,{mediaItemId:movie,kind,data});
    engine.store.select(movie,record.id,false,edition);
  };
  try{
    const listener=vite.httpServer!;
    await new Promise<void>(resolve=>listener.listen(0,'127.0.0.1',resolve));
    const address=listener.address();
    if(!address||typeof address==='string')throw new Error('Missing fixture port.');
    const root='http://127.0.0.1:'+address.port;
    await Promise.all([approve('back','#755b3e'),approve('spine','#376382')]);
    await page.addInitScript(()=>localStorage.setItem('retrofin:settings',JSON.stringify({autoRotate:false,launchMode:'full'})));
    await page.goto(root);
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    await page.locator('[data-settings-category="Account & server"]').click();
    await page.getByLabel('Jellyfin server address').fill(fixture.url);
    await page.getByLabel('Username',{exact:true}).fill('fixture-viewer');
    await page.getByLabel('Password',{exact:true}).fill('fixture-password');
    await page.getByRole('button',{name:'Connect',exact:true}).click();
    await page.getByRole('button',{name:'Open Fixture Movies library'}).click();
    await openDune(page);
    const back=page.locator('.viewer-back .authentic-back');
    await expect(back).toHaveAttribute('src',/\/texture\/back\?size=1280&v=[a-f0-9]{24}$/);
    await expect(page.locator('.viewer-cover .authentic-front')).toHaveAttribute('src',/\/catalog-api\/art\//);
    const before=await back.getAttribute('src');
    const handle=new URL(page.url()).hash.slice(1);
    const manifestUrl=root+'/catalog-api/cover/'+handle+'/manifest?size=1280';
    const first=await page.request.get(manifestUrl);
    const revision=(await first.json() as ArtworkManifest).revision;
    expect(revision).toMatch(/^[a-f0-9]{24}$/);
    const tag=first.headers().etag;
    expect((await page.request.get(manifestUrl,{headers:{'if-none-match':tag}})).status()).toBe(304);

    await page.getByRole('button',{name:'Open case',exact:true}).click();
    const stage=page.locator('.viewer-stage');
    await expect(stage).toHaveClass(/case-open/);
    await approve('interior','#b98f61');
    await approve('disc','#63518d');
    await approve('back','#364860');
    await page.locator('.detail-more > summary').click();
    await page.locator('.artwork-review > summary').click();
    await page.getByRole('button',{name:'Refresh case artwork'}).click();
    await expect(back).not.toHaveAttribute('src',before!);
    await expect(page.locator('[data-surface-state="insert"]')).toContainText('Approved');
    await expect(page.locator('[data-surface-state="disc"]')).toContainText('Approved');
    await expect(stage).toHaveClass(/case-open/);
    await page.getByRole('button',{name:'Close case',exact:true}).click();
    const inspection=stage.locator('.case-interaction');
    await inspection.focus();
    for(let step=0;step<12;step++)await inspection.press('ArrowRight');
    await expect(back).toHaveCSS('visibility','visible');
    const rear=await stage.locator('.viewer-back').screenshot();
    const {data,info}=await sharp(rear).raw().toBuffer({resolveWithObject:true});
    const offset=(Math.floor(info.height/2)*info.width+Math.floor(info.width/2))*info.channels;
    expect(data[offset+2]!).toBeGreaterThan(65);
    expect(data[offset+2]!).toBeGreaterThan(data[offset]!+12);
    expect(await page.request.get(root+before!).then(res=>res.status())).toBe(404);
    const updated=await page.request.get(manifestUrl,{headers:{'if-none-match':tag}});
    expect((await updated.json() as ArtworkManifest).revision).not.toBe(revision);

    await approve('front','#925644',festival);
    await approve('disc','#936133',festival);
    const editions=page.getByLabel('Case edition');
    await editions.selectOption({label:'Festival cut · 1080p'});
    const front=page.locator('.viewer-cover [data-approved-front]');
    const disc=page.locator('.viewer-case .authentic-disc');
    await expect(front).toHaveAttribute('src',/edition=.+&v=/);
    await expect(disc).toHaveAttribute('src',/edition=.+&v=/);
    const editionDisc=await disc.getAttribute('src');
    await page.getByRole('button',{name:'Play in Jellyfin'}).click();
    await expect(page.locator('.launch-moving-disc img')).toHaveAttribute('src',editionDisc!);
    await page.getByRole('button',{name:'Cancel',exact:true}).click();
    await page.getByRole('button',{name:'Back to library'}).click();
    const dune=page.getByRole('button',{name:/View Dune: Part Two/});
    await dune.scrollIntoViewIfNeeded();
    await expect(dune.locator('.shelf-approved-front')).toHaveAttribute('src',/edition=.+&v=/);
    await openDune(page);
    await expect(editions).not.toHaveValue('');
    await expect(disc).toHaveAttribute('src',editionDisc!);
    await page.reload();
    await expect(disc).toHaveAttribute('src',editionDisc!);
    const afterReload=(await disc.getAttribute('src'))!;
    fixture.revoke();
    expect((await page.request.get(root+afterReload)).status()).toBe(401);
    expect((await page.request.get(manifestUrl,{headers:{'if-none-match':tag}})).status()).toBe(401);
  }finally{
    await vite.close();
    await engine.close();
    await fixture.close();
    await rm(temp,{recursive:true,force:true});
  }
});
