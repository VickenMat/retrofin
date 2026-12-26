import {loginNativeFixture} from './native-review-login.mjs';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium,firefox,webkit} from '@playwright/test';
import sharp from 'sharp';

const origin = process.env.RETROFIN_NATIVE_ORIGIN ?? 'http://127.0.0.1:5186';
assert.ok(['http://127.0.0.1:5186','http://127.0.0.1:5188'].includes(origin));
const mode = process.env.RETROFIN_XI_PLAYBACK ?? 'chi';
const output = process.env.RETROFIN_XI_EVIDENCE ?? `test-artifacts/live-${mode==='chi'?'chi':mode==='phi'?'phi':mode==='upsilon'?'upsilon':mode==='tau'?'tau':mode==='sigma'?'sigma':mode==='rho'?'rho':mode==='pi'?'pi':mode==='omicron'?'omicron':'xi'}/private`;
const engine = process.env.RETROFIN_BROWSER ?? 'chrome';
const marker = {chi:'v1.0.0-rc.1',phi:'v0.10.0',upsilon:'v0.9.0',tau:'v0.8.0',sigma:'v0.7.0',rho:'v0.6.0',pi:'v0.5.0',stock:'',nu:'v0.2.0',xi:'v0.3.0',omicron:'v0.4.1','omicron-original':'v0.4.0'}[mode];
const browserType = {chrome:chromium,firefox,webkit}[engine];
assert.ok(marker !== undefined && browserType);
const expectedFixture = process.env.RETROFIN_XI_FIXTURE_SERVER;
assert.ok(expectedFixture, 'Supply the isolated fixture server name from its container configuration.');
const identity = await fetch(`${origin}/System/Info/Public`,{redirect:'error'}).then(response=>response.json());
assert.equal(identity.ServerName ?? identity.serverName, expectedFixture);
assert.match(identity.Version ?? identity.version,/^12\.1\./);
let branding = await fetch(`${origin}/Branding/Css.css`,{redirect:'error'}).then(response=>response.text());
const imported=/^@import url\("([^"]+)"\);\s*$/.exec(branding)?.[1];
if(imported){
  const url = new URL(imported);
  assert.ok(url.origin==='http://127.0.0.1:5192'||url.origin==='https://cdn.jsdelivr.net');
  branding = await fetch(url,{redirect:'error'}).then(response=>response.text());
}

if (marker) assert.ok(branding.includes(`RetroFin CSS ${marker}`));
else assert.equal(branding.trim(),'');
await mkdir(output,{recursive:true,mode:0o700});

const browser = await browserType.launch(engine === 'chrome' ? {channel:'chrome',args: imported?.startsWith('https:') ? [] : [
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
]} : {});
const context = await browser.newContext({viewport:{width:1600,height:900},recordVideo:{dir:join(output,'raw'),size:{width:1280,height:720}}});
await context.route(url=>url.origin!==origin&&url.origin!==(imported?new URL(imported).origin:origin),route=>route.abort());
const page = await context.newPage();
page.setDefaultTimeout(10000);
const controls = page.locator('#videoOsdPage');
const video = page.locator('.videoPlayerContainer video');
const dialog = page.locator('.actionSheet:visible,.dialog:visible,[role="dialog"]:visible').first();
const title = 'Orchard Signal';
const report = {engine,mode};
const evidence = `${mode}-${engine}-native`;
const save = tag => page.screenshot({path:join(output,`${evidence}-${tag}.png`)});

async function login() {
  await loginNativeFixture(page, origin);
}
async function openTitle(item) {
  await page.evaluate(()=>{ location.hash='/search'; });
  await page.locator('input[type=search]:visible,.searchfields-txtSearch:visible').first().fill(item);
  await page.getByText(item,{exact:true}).filter({visible:true}).first().click();
  await page.locator('#itemDetailPage:visible').waitFor();
}
async function recordFrame(tag) {
  const source = await video.evaluate(node=>{
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 180;
    const context = canvas.getContext('2d');
    context.drawImage(node,0,0,320,180);
    const points = [0.08,0.24,0.41,0.59,0.74,0.91].map(x=>{
      const y = .43;
      return {x,y,color:[...context.getImageData(Math.floor(x*320),Math.floor(y*180),1,1).data].slice(0,3)};
    });
    const osd = document.getElementById('videoOsdPage');
    return {time:node.currentTime,decoded:[node.videoWidth,node.videoHeight],frames:node.getVideoPlaybackQuality().totalVideoFrames,dropped:node.getVideoPlaybackQuality().droppedVideoFrames,
      background:getComputedStyle(osd).backgroundImage,playerBackground:getComputedStyle(node.parentElement).backgroundImage,points};
  });
  assert.ok(source.frames > 0 && source.decoded[0] > 0, 'Jellyfin must decode real video frames.');
  const buffer = await save(tag);
  const {data,info} = await sharp(buffer).removeAlpha().raw().toBuffer({resolveWithObject:true});
  const matching = source.points.filter(({x,y,color})=>{
    const start = (Math.floor(y*info.height)*info.width+Math.floor(x*info.width))*info.channels;
    return color.reduce((sum,channel,n)=>sum+Math.abs(channel-data[start+n]),0) <= 125;
  }).length;
  return {time:source.time,decoded:source.decoded,frames:source.frames,dropped:source.dropped,matchedPixels:matching,samples:source.points.length,
    osdBackground:source.background==='none'?'transparent':'image',playerBackground:source.playerBackground==='none'?'native':'image'};
}
async function start() {
  const before = Date.now();
  await page.locator('#itemDetailPage:visible .mainDetailButtons .btnPlay:visible').click();
  await video.waitFor({state:'attached'});
  await page.waitForFunction(()=>{
    const node = document.querySelector('.videoPlayerContainer video');
    return node?.videoWidth > 0 && node.readyState >= 2 && node.currentTime > .35 && !node.paused;
  },null,{timeout:20000});
  return Date.now()-before;
}
async function showControls() {
  await page.mouse.move(800,790);
  await page.mouse.move(801,790);
  await controls.locator('.btnPause').waitFor();
}
async function closeDialog() {
  await page.mouse.click(28,148);
  await dialog.waitFor({state:'hidden'});
}
async function backToDetails() {
  await showControls();
  const headerBack = page.getByRole('button',{name:'Back',exact:true}).filter({visible:true}).first();
  await headerBack.or(page.locator('.skinHeader .headerBackButton:visible')).first().click();
  await page.locator('#itemDetailPage:visible').waitFor();
  await video.waitFor({state:'hidden'});
}

try {
  await login();
  await openTitle(title);
  const firstDecoded = await start();
  const active = await recordFrame('movie-playing');
  report.movie = {firstDecoded,active};
  // Live Nu is the intentionally failing comparison. Finish the stock and Xi
  // tests only when the browser screenshot actually contains the decoded pixels.
  if(mode === 'nu') {
    assert.ok(active.matchedPixels < 4 && active.osdBackground === 'image');
  } else {
    assert.ok(active.matchedPixels >= 4 && active.osdBackground === 'transparent' && active.playerBackground === 'native');
    await showControls();
    await controls.locator('.btnPause').click();
    await page.waitForFunction(()=>document.querySelector('.videoPlayerContainer video')?.paused);
    const paused = await recordFrame('movie-paused');
    await showControls();
    const mute = controls.locator('.buttonMute');
    await mute.click();
    await page.waitForFunction(()=>{
      const player=document.querySelector('.videoPlayerContainer video');
      return player && (player.muted || player.volume===0);
    });
    await mute.click();
    const volume = controls.locator('.osdVolumeSlider:visible');
    let volumeChanged = false;
    if (mode === 'chi') {
      const beforeVolume = await video.evaluate(node => node.volume);
      const bounds = await volume.boundingBox();
      assert.ok(bounds, 'Jellyfin must expose the volume slider in this desktop fixture.');
      await volume.click({position: {x: bounds.width * (beforeVolume > .5 ? .25 : .75), y: bounds.height / 2}});
      await page.waitForFunction(previous => {
        const player = document.querySelector('.videoPlayerContainer video');
        return Math.abs(player.volume - previous) > .08;
      }, beforeVolume);
      volumeChanged = true;
      await save('volume');
    }
    const subtitles = controls.locator('.btnSubtitles:visible');
    const subtitleMenu = Boolean(await subtitles.count());
    if(subtitleMenu) {
      await subtitles.click();
      await dialog.waitFor();
      assert.match(await dialog.innerText(),/English/i);
      await page.waitForTimeout(200);
      await save('subtitles');
      await dialog.getByRole('button',{name:/English/i}).first().click();
      await dialog.waitFor({state:'hidden'});
    }
    const audio = controls.locator('.btnAudio:visible');
    const audioMenu = Boolean(await audio.count());
    if(audioMenu) {
      await showControls();
      await audio.click();
      await dialog.waitFor();
      assert.match(await dialog.innerText(),/English|Spanish/i);
      await save('audio');
      await closeDialog();
    }
    await showControls();
    await controls.locator('.btnVideoOsdSettings').click();
    await dialog.waitFor();
    assert.match(await dialog.innerText(),/quality|playback|speed/i);
    await save('settings');
    await closeDialog();
    await showControls();
    await controls.locator('.btnPause').click();
    await page.waitForFunction(()=>{ const node=document.querySelector('.videoPlayerContainer video');return node && !node.paused; });
    if(subtitleMenu){
      await page.waitForFunction(()=>{
        const player=document.querySelector('.videoPlayerContainer video');
        return [...player.textTracks].some(track=>[...track.activeCues??[]].some(cue=>cue.text.includes('radio is silent'))) ||
          document.querySelector('.videoSubtitlesInner')?.textContent.includes('radio is silent');
      });
      await save('subtitle-cue');
    }
    await showControls();
    await controls.locator('.btnFastForward').click();
    await page.waitForFunction(time=>document.querySelector('.videoPlayerContainer video')?.currentTime > time+8,paused.time);
    const seek = await recordFrame('movie-seek');
    assert.ok(seek.matchedPixels >= 4);
    await showControls();
    await controls.locator('.btnFullscreen').click();
    await page.waitForFunction(()=>document.fullscreenElement||document.webkitFullscreenElement);
    const fullscreen = await recordFrame('movie-fullscreen');
    assert.ok(fullscreen.matchedPixels >= 4);
    await showControls();
    await controls.locator('.btnFullscreen').click();
    await page.waitForFunction(()=>!document.fullscreenElement&&!document.webkitFullscreenElement);
    Object.assign(report.movie,{paused:paused.time,seek,fullscreen,mute:true,subtitles:subtitleMenu,
      audioSelection:audioMenu,settings:true,volumeChanged});
    await backToDetails();
    report.movie.returned=true;
    await openTitle('Harbor Studio');
    if (mode === 'chi') {
      // Play the first season's real episode queue. The fixture contains two
      // clips in this season so Jellyfin can surface its next-track action.
      const series = page.locator('#itemDetailPage:visible');
      await series.locator('h1.itemName').filter({hasText:'Harbor Studio'}).waitFor();
      const firstSeason = series.locator('.card[data-type="Season"]').filter({hasText:/Season (?:01|1)\b/}).first();
      await firstSeason.locator('.cardText-first a').click();
      await page.locator('#itemDetailPage:visible').getByText(/Harbor Lights After Dark|Harbor Studio S01E02/).first().waitFor();
      await save('episode-details');
    } else {
      const seriesUrl=page.url();
      await page.locator('#itemDetailPage .nextUpItems .card[data-type="Episode"]').first().getByText(/A Room by the Water/).first().click();
      await page.waitForURL(url=>url.href!==seriesUrl&&url.hash.startsWith('#/details'));
      await page.locator('#itemDetailPage:visible .nameContainer').getByText(/A Room by the Water/).filter({visible:true}).first().waitFor();
      await save('episode-details');
    }
    const episodeFirstDecoded = await start();
    const episode = await recordFrame('episode-playing');
    assert.ok(episode.matchedPixels >= 4 && episode.osdBackground === 'transparent');
    report.episode = {firstDecoded:episodeFirstDecoded,active:episode};
    if (mode === 'chi') {
      await showControls();
      const next = controls.locator('.btnNextTrack:visible');
      await next.waitFor();
      const previousSource = await video.evaluate(node => node.currentSrc);
      const queued = page.waitForResponse(response => /\/PlaybackInfo$/i.test(new URL(response.url()).pathname) && response.ok());
      await next.click();
      await queued;
      await page.waitForFunction(previous => {
        const player = document.querySelector('.videoPlayerContainer video');
        return player?.currentSrc && player.currentSrc !== previous && player.currentTime > .35;
      }, previousSource);
      const nextEpisode = await recordFrame('next-episode');
      assert.ok(nextEpisode.matchedPixels >= 4 && nextEpisode.osdBackground === 'transparent');
      report.episode.next = nextEpisode;
    }
    await backToDetails();
    report.episode.returned = true;
  }
} catch(error) {
  report.error = String(error).split('\n')[0];
  console.error(error.message);
  process.exitCode = 1;
  await page.screenshot({path:join(output,`${evidence}-failure.png`),timeout:3000}).catch(()=>{});
} finally {
  await writeFile(join(output,`${evidence}-playback.json`),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report));
  const recording = page.video();
  await context.close();
  if(recording) await recording.saveAs(join(output,`${evidence}-playback.webm`));
  await browser.close();
}
