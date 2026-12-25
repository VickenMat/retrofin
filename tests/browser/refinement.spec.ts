import { libraryPanel, setGroup, stepDemoWall } from './library-controls';
import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const artifactDir=join(process.cwd(),'test-artifacts','refinement',process.env.RETROFIN_BROWSER || '');mkdirSync(artifactDir,{recursive:true});

test('library grouping, wall, filters, sorting, focus restoration and preferences',async({page})=>{
 await page.setViewportSize({width:1920,height:1080});await page.goto('/');
 if(process.env.RETROFIN_INTEGRATION_TEST)await expect(page.locator('[data-open="local-reference"]')).toHaveCount(1);
 await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Movies'}).click();
 await setGroup(page,'genre');
 await expect(page.locator('.shelf-section[data-shelf="Adventure"]')).toBeVisible();
 const sort=await libraryPanel(page,'filters');
 await expect(sort.locator('[data-library-sort]')).toHaveValue('name');
 await sort.locator('[data-filter-letter]').selectOption('N');await sort.locator('[data-apply-filters]').click();
 await expect(page.locator('.wall-mode')).toBeVisible();await expect(page.locator('.active-filters')).toContainText('Letter: N');await page.locator('[data-clear-alpha]').click();
 await page.screenshot({path:join(artifactDir,'movies-grouped.png'),animations:'disabled'});
 await page.locator('[data-group-value="Drama"]').first().click();
 await expect(page.locator('.wall-mode')).toBeVisible();
 await expect(page.locator('.wall-track')).toHaveCount(1);
 await expect(page.locator('.wall-track .media-card')).toHaveCount(2);
 await page.screenshot({path:join(artifactDir,'drama-wall.png'),animations:'disabled'});
 const card=page.locator('.wall-track .media-card').first();await card.focus();const key=await card.getAttribute('data-focus-key');await card.click();
 await page.getByRole('button',{name:'Back to library'}).click();await expect(page.locator(`[data-focus-key="${key}"]`)).toBeFocused();
 await page.locator('[data-clear-group]').click();await setGroup(page,'none');
 await libraryPanel(page,'filters');await sort.locator('[data-library-sort]').selectOption('releaseDate');await sort.locator('[data-demo-filter-direction]').selectOption('desc');
 await sort.locator('[data-apply-filters]').click();
 await expect(page.locator('.wall-track .media-card').first()).toHaveAttribute('data-open','sunward');
 const filters=await libraryPanel(page,'filters');await filters.locator('[data-library-filter="favorites"][value="Yes"]').check();
 await filters.locator('[data-apply-filters]').click();
 await expect(page.locator('.active-filters')).toContainText('Favorites: Yes');await expect(page.locator('.empty-state')).toBeVisible();
 await page.locator('[data-reset-filters]').click();await expect(page.locator('.active-filters')).toHaveCount(0);
 await page.reload();await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Movies'}).click();
 const view=await libraryPanel(page,'more');await expect(view.locator('[data-library-group]')).toHaveValue('none');await view.locator('[data-close-library]').click();
 await libraryPanel(page,'filters');await expect(sort.locator('[data-library-sort]')).toHaveValue('releaseDate');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
});

test('home order and performance preset persist',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Settings',exact:true}).click();
 await page.locator('[data-settings-category="Browsing"]').click();await page.locator('[data-home-move="live"][data-direction="up"]').click();
 await page.locator('[data-home-remove="libraries"]').click();
 await page.locator('[data-settings-category="Performance & storage"]').click();await page.locator('[data-performance-preset]').selectOption('performance');
 await page.reload();await expect(page.locator('#app')).toHaveAttribute('data-preset','performance');
 await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Home'}).click();
 await expect(page.locator('.browse-row').evaluateAll(rows=>rows.map(row=>row.getAttribute('data-shelf')))).resolves.toEqual(['continue','movies','live','series']);
});

const benchmarkThemes = process.env.RETROFIN_PERF_TEST==='1' ? ['store','collector','theater'] : ['store'];
const benchmarkLayouts=process.env.RETROFIN_PERF_TEST==='1'?[false,true]:[false];
for(const theme of benchmarkThemes)for(const grouped of benchmarkLayouts)for(const count of (process.env.RETROFIN_PERF_TEST==='1'?[100,1000,10000,30000]:[100,1000,10000]))test(`${theme} synthetic catalog ${count} items stays bounded (${grouped?'grouped':'wall'})`,async({page})=>{
 await page.addInitScript(theme=>localStorage.setItem('retrofin:settings',JSON.stringify({theme})),theme);
 await page.setViewportSize({width:1920,height:1080});
 await page.goto('/');
 await expect(page.locator('#app')).toHaveAttribute('data-theme',theme);
 const result=await page.evaluate(async ({count,grouped})=>{
  const renderMs=(window as Window & {__retrofinBenchmark:{setSyntheticCount:(count:number,grouped:boolean)=>number}}).__retrofinBenchmark.setSyntheticCount(count,grouped);
  let longTasks=0;const observer=new PerformanceObserver(list=>{longTasks+=list.getEntries().length;});try{observer.observe({type:'longtask',buffered:true});}catch{}
  const nodes=document.querySelectorAll('*').length,cards=document.querySelectorAll('.media-card').length;
  const first=document.querySelector('.browse-target') as HTMLElement;first?.focus();const focusStart=performance.now();first?.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));const focusMs=performance.now()-focusStart;
  const frames:number[]=[];let previous=performance.now();for(let i=0;i<60;i++)await new Promise<void>(resolve=>requestAnimationFrame(now=>{frames.push(now-previous);previous=now;window.scrollBy({top:10,behavior:'instant'});resolve();}));
  const heap=(performance as Performance & {memory?:{usedJSHeapSize:number}}).memory?.usedJSHeapSize||null;
  observer.disconnect();return {count,renderMs,nodes,cards,focusMs,frames,droppedFrames:frames.filter(value=>value>20).length,longTasks,heap};
 },{count,grouped});
 const sorted=[...result.frames].sort((a,b)=>a-b);const p95=sorted[Math.floor(sorted.length*.95)];
 const output=join(process.cwd(),'test-artifacts','live-alpha','metrics',process.env.RETROFIN_BROWSER || 'chrome',theme);
 mkdirSync(output,{recursive:true});
 writeFileSync(join(output,`synthetic-${count}-${grouped?'grouped':'wall'}.json`),JSON.stringify({...result,p95},null,2));
 expect(result.cards).toBeLessThan(250);expect(result.nodes).toBeLessThan(10000);
});

test('selected case interaction timing, reduced motion and request activity',async({page})=>{
 await page.setViewportSize({width:1920,height:1080});await page.goto('/');
 const metrics=await page.evaluate(async()=>{
  const sample=async(frames=36)=>{const values:number[]=[];let before=performance.now();for(let i=0;i<frames;i++)await new Promise<void>(resolve=>requestAnimationFrame(now=>{values.push(now-before);before=now;resolve();}));values.sort((a,b)=>a-b);return {p95:values[Math.floor(values.length*.95)],dropped:values.filter(value=>value>20).length};};
  const requests=()=>performance.getEntriesByType('resource').filter(entry=>entry.name.includes('/cover-api/')).length;
  const start=performance.now();(document.querySelector('.browse-target[data-open]') as HTMLElement).click();const selectionMs=performance.now()-start;
  const rotator=document.querySelector('.case-interaction') as HTMLElement;
  rotator.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));const rotation=await sample();
  (document.querySelector('[data-open-case]') as HTMLElement).click();const opening=await sample();
  const beforeIdle=requests();await new Promise(resolve=>setTimeout(resolve,250));const afterIdle=requests();
  const heapBefore=(performance as Performance & {memory?:{usedJSHeapSize:number}}).memory?.usedJSHeapSize||null;
  for(let i=0;i<3;i++){(document.querySelector('[data-back]') as HTMLElement).click();(document.querySelector('.browse-target[data-open]') as HTMLElement).click();}
  const heapAfter=(performance as Performance & {memory?:{usedJSHeapSize:number}}).memory?.usedJSHeapSize||null;
  return {selectionMs,rotation,opening,artworkRequests:afterIdle,idleRequestDelta:afterIdle-beforeIdle,heapBefore,heapAfter};
 });
 writeFileSync(join(artifactDir,'selected-case.json'),JSON.stringify(metrics,null,2));
 await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/#night-drive');
 await expect(page.locator('.viewer-stage')).toHaveClass(/case-static/);
 await page.screenshot({path:join(artifactDir,'case-reduced-motion.png'),animations:'allow'});
});

test('mobile filtered wall fits complete cases without page overflow',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Movies'}).click();
 await page.locator('[data-toggle-az]').click();
 expect(await page.locator('.wall-track').first().locator('.media-card').count()).toBeGreaterThanOrEqual(2);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 await page.screenshot({path:join(artifactDir,'mobile-wall.png'),animations:'disabled'});
});


test('large ungrouped wall loads the next batch and keeps directional focus',async({page})=>{
 await page.goto('/');await page.evaluate(()=>{(window as Window & {__retrofinBenchmark:{setSyntheticCount:(count:number)=>number}}).__retrofinBenchmark.setSyntheticCount(1000);});
 await expect(page.locator('.wall-track .media-card')).toHaveCount(48);
 await stepDemoWall(page);
 await expect(page.locator('.wall-track .media-card')).toHaveCount(96);
 await expect(page.locator('.wall-track .media-card').nth(48)).toBeFocused();
});
