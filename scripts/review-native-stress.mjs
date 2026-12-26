import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from '@playwright/test';
import {loginNativeFixture} from './native-review-login.mjs';

const origin='http://127.0.0.1:5194';
const output=process.env.RETROFIN_PSI_EVIDENCE??'test-artifacts/live-psi/private/stress';
const sizes=[0,1,100,2500,10000];
const test={api:[],browser:[]};
const header='MediaBrowser Client="RetroFin stress check", Device="Loopback synthetic", DeviceId="psi-stress-harness", Version="1.0"';
async function call(path,{token,body,method=body?'POST':'GET'}={}) {
  const response=await fetch(origin+'/'+path,{method,redirect:'error',signal:AbortSignal.timeout(20000),
    headers:{accept:'application/json; profile="PascalCase"',authorization:token ? header+', Token="'+token+'"' : header,
      ...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  if(!response.ok)throw new Error('The isolated stress API returned HTTP '+response.status+'.');
  const payload=await response.text();
  return payload&&response.headers.get('content-type')?.includes('json')?JSON.parse(payload):payload;
}
const identity=await call('System/Info/Public');
assert.equal(identity.ServerName??identity.serverName,'RetroFin Psi Native Stress Fixture');
await mkdir(output,{recursive:true,mode:0o700});
const session=await call('Users/AuthenticateByName',{body:{Username:'fixture-viewer',Pw:'fixture-password'}});
const token=session.AccessToken??session.accessToken;
assert.equal((session.User??session.user).Policy.IsAdministrator,false);
const libraries=await call('UserViews',{token});
for(const total of sizes){
  const library=(libraries.Items??libraries.items).find(item=>item.Name==='Stress '+total);
  assert.ok(library);
  const offsets=[...new Set([0, Math.max(0,Math.floor(total/200)*100), Math.max(0, Math.ceil(total/100-1)*100)])];
  for(const offset of offsets){
    const elapsed=[];
    for(let repetition=0;repetition<3;repetition++){
      const start=performance.now();
      const query=new URLSearchParams({ParentId:library.Id,IncludeItemTypes:'Movie',Recursive:'true',
        SortBy:'SortName',SortOrder:'Ascending',EnableTotalRecordCount:'true',StartIndex:String(offset),Limit:'100'});
      const listing=await call('Items?'+query,{token});
      assert.equal(listing.TotalRecordCount,total);
      assert.equal(listing.Items.length,Math.min(100,Math.max(0,total-offset)));
      elapsed.push(performance.now()-start);
    }
    test.api.push({total,offset,elapsed});
  }
}
await call('Sessions/Logout',{token,method:'POST'});
const browser=await chromium.launch({channel:'chrome',args:[
 '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
]});
try {
  const context=await browser.newContext({viewport:{width:1600,height:900}});
  const page=await context.newPage();
  page.setDefaultTimeout(11000);
  await loginNativeFixture(page,origin);
  const nav=page.locator('header.MuiAppBar-root');
  const movies=page.locator('#moviesPage:visible');
  const card=movies.locator('.card[data-type="Movie"]');
  const next=nav.getByTitle('Next',{exact:true});
  for(const total of sizes){
    await nav.getByRole('link',{name:'Stress '+total,exact:true}).first().click();
    await movies.waitFor();
    if(total===0){
      await page.waitForTimeout(550);
      assert.equal(await card.count(),0);
      test.browser.push({total,usableNav:await nav.isVisible(),noCards:true});
      continue;
    }
    await card.first().waitFor();
    console.log('Validating the native '+total+'-title grid');
    if(total===1){
      assert.equal(await card.count(),1);
      await page.screenshot({path:join(output,'stress-1-page-1.png')});
      test.browser.push({total,pages:1,usableNav:await nav.isVisible()});
      continue;
    }
    const pages=Math.ceil(total/100);
    const samples=[];
    const initial=performance.now();
    for(let index=0;index<pages;index++){
      const expectedStart=index*100+1;
      const expectedEnd=Math.min(total,(index+1)*100);
      await page.waitForFunction(([low,high,total])=>{
        const label=document.querySelector('header .MuiChip-label')?.textContent.replace(/,/g,'').trim();
        return new RegExp('^'+low+'\\s*[-–]\\s*'+high+' of '+total+'$').test(label)||
          (total===high&&low===1&&label===String(total));
      },[expectedStart,expectedEnd,total]).catch(async error=>{
        const observed=await nav.locator('.MuiChip-label').allTextContents();
        throw new Error('Native page label stalled at '+JSON.stringify(observed)+' while waiting for '+expectedStart+'–'+expectedEnd+' of '+total+'.',{cause:error});
      });
      if(index===0||index===Math.floor(pages/2)||index===pages-1){
        console.log('Verified page '+(index+1)+' of '+pages+' for '+total+' titles');
        samples.push({index:index+1,shown:await card.count(),mayAdvance:await next.count() > 0 && await next.isEnabled({timeout:1000}),
          first:(await card.first().innerText()).split('\n')[0]});
        await page.screenshot({path:join(output,'stress-'+total+'-page-'+(index+1)+'.png'),timeout:9000});
      }
      if(index===pages-1)break;
      await next.click();
    }
    assert.ok(samples.at(-1).mayAdvance===false||pages===1);
    test.browser.push({total,pages,elapsed:performance.now()-initial,samples});
    await writeFile(join(output,'stress-results.json'),JSON.stringify(test,null,2),{mode:0o600});
  }
  console.log(JSON.stringify(test));
}finally {
  await writeFile(join(output,'stress-results.json'),JSON.stringify(test,null,2),{mode:0o600});
  await browser.close();
}
