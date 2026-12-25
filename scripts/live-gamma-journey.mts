import {createServer} from 'node:http';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {startJellyfinFixture} from '../integration/jellyfin-fixture.ts';

const phase=process.argv[2]??'before';
if(!/^[a-z0-9-]+$/.test(phase))throw new Error('Use a simple label.');
const baseURL='http://127.0.0.1:'+(process.env.RETROFIN_BENCH_PORT??5175);
const fixture=await startJellyfinFixture({count:780,moviesOnly:true});
const delayed=createServer(async(req,res)=>{
  try{
    const chunks=[];
    for await(const chunk of req)chunks.push(chunk);
    const path=req.url??'/';
    await new Promise(resolve=>setTimeout(resolve,path.includes('/Images/')?85:55));
    const send=await fetch(new URL(path,fixture.url),{method:req.method,headers:{
      authorization:req.headers.authorization??'',...(req.headers['content-type']?{'content-type':req.headers['content-type']}:{})
    },body:req.method==='POST'?Buffer.concat(chunks):undefined});
    res.writeHead(send.status,{'content-type':send.headers.get('content-type')??'application/json'});
    res.end(Buffer.from(await send.arrayBuffer()));
  }catch{res.writeHead(502).end();}
});
await new Promise(resolve=>delayed.listen(0,'127.0.0.1',resolve));
const url='http://127.0.0.1:'+delayed.address().port+'/fixture';
const browser=await chromium.launch({channel:'chrome'});
const results=[];
const folder='test-artifacts/live-gamma/'+phase;
const capture=process.env.RETROFIN_CAPTURE==='1';
const manifestDelay=Number(process.env.RETROFIN_CE_DELAY_MS??0);
function onPaint(page,selector,label){
  return page.evaluate(({selector,label})=>new Promise((resolve,reject)=>{
    const start=performance.now();
    function observe(){
      const item=[...document.querySelectorAll(selector)].find(node=>node.textContent.includes(label)||
        [...node.querySelectorAll('img')].some(image=>image.alt===label));
      if(item?.isConnected&&item.getClientRects().length&&getComputedStyle(item).visibility!=='hidden'){resolve(performance.now());return;}
      if(performance.now()-start>6000){reject(new Error('Expected visible fixture content did not arrive'));return;}
      requestAnimationFrame(observe);
    }
    observe();
  }),{selector,label});
}

await mkdir(folder,{recursive:true});
try{
  for(let trial=0;trial<6;trial++){
    const context=await browser.newContext({baseURL,viewport:{width:1440,height:900}});
    const page=await context.newPage();
    if(manifestDelay>0){
      await page.route('**/catalog-api/connect',async route=>{
        const response=await route.fetch();
        await route.fulfill({response,json:{...await response.json(),coverArtwork:true}});
      });
      await page.route('**/catalog-api/cover/*/manifest?*',async route=>{
        await new Promise(resolve=>setTimeout(resolve,manifestDelay));
        await route.fulfill({status:503,json:{error:'Synthetic unavailable artwork service'}});
      });
    }
    await page.addInitScript(()=>{
      const marks={};
      window.retrofinJourney=marks;
      const push=history.pushState.bind(history);
      history.pushState=(data,title,url)=>{
        if(typeof url==='string'&&/#[a-f0-9-]{36}$/.test(url))marks.DetailRoute=performance.now();
        return push(data,title,url);
      };
      const fetcher=window.fetch;
      window.fetch=async(input,options)=>{
        const path=typeof input==='string'?input:'';
        const key=path.startsWith('/catalog-api/suggest')||path.startsWith('/catalog-api/items?')&&path.includes('search=')?'Search':
          path.startsWith('/catalog-api/item/')?'Detail':path.startsWith('/catalog-api/cover/')&&path.includes('/manifest')?'Manifest':'';
        if(key)marks[key+'Dispatch']=performance.now();
        const response=await fetcher(input,options);
        if(key)marks[key+'Response']=performance.now();
        return response;
      };
    });
    await page.goto('/');
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    await page.locator('[data-settings-category="Profile"]').click();
    await page.getByLabel('Jellyfin server address').fill(url);
    await page.getByLabel('Username',{exact:true}).fill('fixture-viewer');
    await page.getByLabel('Password',{exact:true}).fill('fixture-password');
    await page.getByRole('button',{name:'Connect',exact:true}).click();
    await page.getByRole('button',{name:'Open Fixture Movies library'}).click();
    await page.locator('.wall-track .media-card, [data-catalog-genre] .media-card').first().waitFor();
    for(const cache of ['cold','warm']){
      const upstreamStart=fixture.calls.length;
      await page.evaluate(()=>{
        for(const key in window.retrofinJourney)delete window.retrofinJourney[key];
        performance.clearResourceTimings();
      });
      const start=await page.evaluate(()=>performance.now());
      await page.getByRole('button',{name:'Search',exact:true}).click();
      const input=page.getByRole('searchbox');
      await input.waitFor();
      const overlay=await page.evaluate(()=>performance.now());
      const firstKey=await page.evaluate(()=>performance.now());
      await input.fill('Orchard');
      // The warm run must wait for a suggestion or results route, not a Home card.
      const found=page.locator('#search-suggestions [data-search-suggestion],.catalog-search-results .media-card,#content .wall-track .media-card')
        .filter({hasText:'Orchard Signal'}).first();
      const firstResult=await onPaint(page,'#search-suggestions [data-search-suggestion],#content .wall-track .media-card','Orchard Signal');
      const poster=found.locator('img').first();
      await poster.evaluate(async img=>{try{await img.decode();}catch{}});
      const firstPoster=await page.evaluate(()=>performance.now());
      await page.evaluate(async()=>{
        const root=document.querySelector('#search-suggestions [data-search-suggestion]')?'#search-suggestions':'#content .wall-track';
        const images=[...document.querySelectorAll(root+' img')].filter(img=>{
          const rect=img.getBoundingClientRect();return rect.bottom>0&&rect.top<innerHeight;
        });
        await Promise.allSettled(images.map(img=>img.decode()));
      });
      const allPosters=await page.evaluate(()=>performance.now());
      if(capture&&trial===0&&cache==='cold')await page.screenshot({path:folder+'/search.png'});
      const selection=await page.evaluate(()=>performance.now());
      await found.click();
      const shell=await onPaint(page,'main.detail h1', 'Orchard Signal');
      const ready=selector=>page.evaluate(selector=>new Promise(resolve=>{
        const deadline=performance.now()+2500;
        let current;
        let finished=false;
        function inspect(){
          if(finished)return;
          const img=document.querySelector(selector);
          if(img&&img!==current){
            current=img;
            img.loading='eager';
            void img.decode().then(()=>{
              if(img.isConnected&&document.querySelector(selector)===img){finished=true;resolve(performance.now());}
            }).catch(()=>{current=undefined;});
          }
          if(performance.now()>=deadline)resolve(null);
          else requestAnimationFrame(inspect);
        }
        inspect();
      }),selector);
      const [backdrop,caseFront,cast]=await Promise.all([ready('.detail-background img'),ready('.viewer-cover .authentic-front'),ready('.cast-person img')]);
      if(capture&&trial===0&&cache==='cold')await page.screenshot({path:folder+'/details.png'});
      if(manifestDelay>0)await page.waitForFunction(()=>Boolean(window.retrofinJourney.ManifestResponse));
      const {marks,resources}=await page.evaluate(()=>({
        marks:window.retrofinJourney,resources:performance.getEntriesByType('resource')
          .filter(x=>x.name.includes('/catalog-api/')).map(x=>({image:/\/catalog-api\/(?:art|cover\/[^/]+\/texture)\//.test(x.name),bytes:x.transferSize,body:x.encodedBodySize}))
      }));
      const diff=(a,b)=>a==null||b==null?null:Math.round((a-b)*10)/10;
      results.push({trial,cache,overlayMs:diff(overlay,start),firstKeystrokeMs:diff(firstKey,start),
        debounceMs:diff(marks.SearchDispatch,firstKey),searchNetworkMs:diff(marks.SearchResponse,marks.SearchDispatch),
        firstResultMs:diff(firstResult,firstKey),firstPosterMs:diff(firstPoster,firstKey),allVisiblePostersMs:diff(allPosters,firstKey),
        routeMs:diff(marks.DetailRoute,selection),shellMs:diff(shell,selection),detailNetworkMs:diff(marks.DetailResponse,marks.DetailDispatch),backdropMs:diff(backdrop,selection),
        caseMs:diff(caseFront,selection),castMs:diff(cast,selection),manifestMs:diff(marks.ManifestResponse,selection),
        requests:resources.length,imageRequests:resources.filter(x=>x.image).length,transferBytes:resources.reduce((a,x)=>a+x.bytes,0),
        imageBytes:resources.filter(x=>x.image).reduce((a,x)=>a+x.body,0),upstreamRequests:fixture.calls.length-upstreamStart});
      await page.getByRole('button',{name:'Back to library'}).click();
      // Open from a nonmatching page without deleting the cached suggestions.
      await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Fixture Movies'}).click();
      await page.locator('.wall-track .media-card, [data-catalog-genre] .media-card').first().waitFor();
    }
    await context.close();
  }
}finally{
  await browser.close();
  delayed.closeAllConnections();
  await new Promise(resolve=>delayed.close(resolve));
  await fixture.close();
  await writeFile(folder+'/journey.json',JSON.stringify(results,null,2));
}
