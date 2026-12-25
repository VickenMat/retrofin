/// <reference types="vite/client" />
import './styles/main.css';
import './styles/modern.css';
import './styles/immersive.css';
import './styles/refinement.css';
import './styles/beta.css';
import './styles/polish.css';
import './styles/interaction.css';
import './styles/themes.css';
import './styles/physical.css';
import './styles/collectionWall.css';
import './styles/gamma.css';
import './styles/delta.css';
import './styles/epsilon.css';
import './styles/zeta.css';
import './styles/theta.css';
import './styles/iota.css';
import './styles/kappa.css';
import { titles, type Format, type Season, type Title, type View } from './data/media.ts';
import { browseView, type BrowseSection, type LibraryPanel } from './components/browse.ts';
import { nextFocus, type Direction } from './navigation/directional.ts';
import { caseInsert } from './components/booklet.ts';
import { artPosition, caseLabel, cover, detailView, displayFormat, episodeRows, escapeHtml, settingsView } from './components/render.ts';
import { discLaunch, launchDuration, launchPreference, paintLaunchArtwork } from './components/discLaunch.ts';
import { CaseMotion, type CasePose } from './components/caseMotion.ts';
import { reflowWall, shelfCapacity, shelfInsets, sizeHorizontalShelves } from './components/shelfLayout.ts';
import { brandName, themePreference } from './data/appearance.ts';
import { betaSettings } from './components/betaSettings.ts';
import { headerControls, navigationViews } from './components/header.ts';
import { GenreShelves } from './components/genreShelves.ts';
import { FeatureShelf } from './components/featureShelf.ts';
import { bindShelfGestures } from './components/shelfGestures.ts';
import {SearchOverlay,type SearchHit} from './components/searchOverlay.ts';
import {mediaThumbnail} from './artwork/caseArt.ts';
import {packagingMap,packagingOptions,packagingPreference} from './data/packaging.ts';
import { shelfHeader } from './components/shelfHeader.ts';
import {ShelfPosters} from './artwork/shelfPosters.ts';
import {navigationMetrics} from './navigation/navigationMetrics.ts';
import { ShelfArtwork } from './artwork/shelfArtwork.ts';
import {categoryEditor,customizeLibraries} from './components/categoryEditor.ts';
import { SpinePreview } from './components/spinePreview.ts';
import { resumeEntry, type PlaybackRequest } from './data/playback.ts';
import { caseDisplayRatio } from './components/caseGeometry.ts';
import { ArtworkClient, ArtworkRequestError, decodeTexture, publicTextureUrl, type ArtworkSize } from './artwork/client.ts';
import { approvedSurface, caseArt, mediaBackdrops, mediaImage } from './artwork/caseArt.ts';
import {ConnectionError,type PosterStatus} from './jellyfin/client.ts';
import {catalogPageSize,ConnectedDisplay} from './jellyfin/display.ts';
import { catalogHome, catalogLibrary, catalogRack, connectionView, defaultControls, type CatalogControls } from './jellyfin/view.ts';
import type { CatalogCard, CatalogDetails, CatalogSession } from './jellyfin/types.ts';
import { getArtwork, setArtwork, clearArtwork } from './artwork/state.ts';
import { defaultLibraryPrefs, normalizePrefs, sortNames, type SortBy, type FilterKey, type LibraryPrefs } from './data/catalog.ts';
import { settingsNavigation, refinementSettings, type Preset, type SettingsCategory } from './components/refinementSettings.ts';
import { accessibleLibraries, canBrowseTitle, demoLibraries, homeSectionLabels, homeSectionOrder, homePreferences, type HomeSection, type LibraryDestination } from './data/home.ts';
import type { ArtworkManifest } from './artwork/client.ts';

type Section = BrowseSection | 'settings';
const app = document.querySelector<HTMLDivElement>('#app')!;
const artworkClient = new ArtworkClient();
const protectedShelves=new ShelfArtwork(artworkClient);
const shelfPosters=new ShelfPosters();
let artworkStatus='';
let lastArtworkCheck=0;
let turnWaiting=false;
let turnTimer=0;
let detailHint:{id:string;timer:number;controller:AbortController}|undefined;
let posterPoll=0;
let posterControlRequest:AbortController|undefined;

function clearDetailHint():void{
  if(!detailHint)return;
  window.clearTimeout(detailHint.timer);
  detailHint.controller.abort();
  detailHint=undefined;
}

function scheduleDetailHint(card:HTMLElement):void{
  const id=card.dataset.open;
  const image=card.querySelector<HTMLImageElement>('.authentic-front,.spine-fragment');
  if(!settings.backgroundPrefetch||!id||!connected.get(id)?.media||state.selected||detailHint?.id===id||
    image&&(!image.complete||!image.naturalWidth))return;
  clearDetailHint();
  const controller=new AbortController();
  const timer=window.setTimeout(()=>{
    if(!card.isConnected||state.selected)return;
    void connected.client.detail(id,controller.signal).catch(()=>{});
    if(connected.session?.coverArtwork){
      const size=settings.preset==='performance'?640:1280;
      void artworkClient.getConnectedManifest(id,size,controller.signal,artworkClient.edition(id),false).catch(()=>{});
    }
  },300);
  detailHint={id,timer,controller};
}


function releaseCaseTurn():void {
  window.clearTimeout(turnTimer);
  turnWaiting=false;
  caseMotion?.refresh();
}

const configuredServerName = String(import.meta.env.VITE_JELLYFIN_SERVER_NAME ?? 'Jellyfin');
let caseMotion: CaseMotion | undefined;
const shelfArtwork = new Map<string,ArtworkManifest>();
let wallCapacity = 6;
let catalogFitFrame=0;
let syntheticCatalog=false;
let libraries=accessibleLibraries(customizeLibraries(demoLibraries));
let shelfPositions: number[] = [];
let savedBrowse: HTMLElement | undefined;
const initialPose = (): CasePose => ({angle:0,open:false,manual:false,remaining:360,revealed:false});
let detailArtworkRequest: AbortController | null = null;
let seasonArtworkRequest: AbortController | null = null;
let currentSeasonArtworkId: string | undefined;
const localReference: Title = { ...titles[0]!, id:'local-reference', name:'Spectre', kicker:'LOCAL REFERENCE', year:2015, runtime:'2h 28m', rating:'PG-13', genre:'Action', genres:[],tags:['Local reference'],features:[],videoType:'Feature',hdr:'SDR',audioLanguages:[],subtitleLanguages:[], synopsis:'A cryptic message sends James Bond on a trail that reveals a hidden organization.', resolution:undefined, progress:undefined, communityRating:undefined, criticRating:undefined, studio:undefined, dateAdded:undefined, dateShowAdded:undefined, dateEpisodeAdded:undefined, datePlayed:undefined, chapters:undefined, premiereDate:undefined };
const artworkTones=new Map<string,string>();
const toneCanvas=document.createElement('canvas');
toneCanvas.width=toneCanvas.height=12;
function paintArtworkTone(image:HTMLImageElement,container:HTMLElement):void{
  const key=image.currentSrc||image.src;
  if(!key||!image.naturalWidth)return;
  let tone=artworkTones.get(key);
  if(!tone){
    const context=toneCanvas.getContext('2d',{willReadFrequently:true});
    if(!context)return;
    try{
      context.clearRect(0,0,12,12);
      context.drawImage(image,0,0,12,12);
      const data=context.getImageData(0,0,12,12).data;
      const rgb=[0,0,0];
      let samples=0;
      for(let i=0;i<data.length;i+=4){
        const value=Math.max(data[i]!,data[i+1]!,data[i+2]!);
        if(data[i+3]!<192||value<32||value>240)continue;
        for(let channel=0;channel<3;channel++)rgb[channel]!+=data[i+channel]!;
        samples++;
      }
      if(!samples)return;
      tone='rgb('+rgb.map(value=>Math.round(20+value/samples*.47)).join(' ')+')';
      artworkTones.set(key,tone);
      if(artworkTones.size>64)artworkTones.delete(artworkTones.keys().next().value!);
    }catch{return;}
  }
  container.style.setProperty('--art-tone',tone);
}
function decoratePoster(image:HTMLImageElement):void{
  const sleeve=image.closest<HTMLElement>('.cover-art');
  if(!sleeve)return;
  sleeve.classList.add('art-loaded');
  if(!image.currentSrc.includes('/catalog-api/art/')){sleeve.classList.remove('landscape-package');return;}
  const landscape=image.naturalHeight>0&&image.naturalWidth/image.naturalHeight>1.08;
  sleeve.classList.toggle('landscape-package',landscape);
  if(landscape)paintArtworkTone(image,sleeve);
}
app.addEventListener('load',event=>{
  const image=event.target;
  if(!(image instanceof HTMLImageElement))return;
  if(image.matches('.authentic-front')){decoratePoster(image);if(image.closest('.media-card'))protectedShelves.focus();}
  if(image.matches('.shelf-approved-front'))image.closest('.cover-art')?.classList.add('shelf-front-loaded');
  if(image.hasAttribute('data-insert-art'))image.closest('.case-insert')?.classList.add('insert-loaded');
  if(image.closest('.viewer-case')){
    if(image.getAttribute('src')?.startsWith('/catalog-api/cover/'))navigationMetrics.mark('texture');
    refreshArtworkStatus();
  }
  const spine=image.matches('.spine-fragment')?image.closest<HTMLElement>('.case-spine'):null;
  if(spine)paintArtworkTone(image,spine);
  if(image.classList?.contains('authentic-spine'))image.closest('.case-spine')?.classList.add('spine-loaded');
  if(image.classList?.contains('detail-logo'))image.closest('h1')?.classList.add('logo-ready');
  if(image.classList?.contains('viewer-spine-art'))image.closest('.viewer-spine')?.classList.add('approved-spine');
  if(image.classList?.contains('authentic-back'))image.closest('.back-art')?.classList.add('approved-back');
  if(image.classList?.contains('authentic-disc'))image.closest('.disc')?.classList.add('approved-disc');
},true);
app.addEventListener('error',event=>{
  const image=event.target;
  if(!(image instanceof HTMLImageElement))return;
  if(image.matches('.detail-logo')){image.remove();return;}
  if(image.hasAttribute('data-insert-art')){image.parentElement?.remove();refreshArtworkStatus();return;}
  if(image.hasAttribute('data-shelf-approved')){image.remove();return;}
  if(image.closest('.media-card')&&image.matches('.authentic-front,.spine-fragment')&&
    (image.currentSrc||image.src).includes('/catalog-api/art/'))return;
  if(image.dataset.backdrops){
    const fallbacks:string[]=JSON.parse(image.dataset.backdrops);
    const next=fallbacks.shift();
    if(next){image.dataset.backdrops=JSON.stringify(fallbacks);image.src=next;return;}
    image.remove();
  }else if(image.matches('.authentic-front,.authentic-back,.authentic-disc,.authentic-spine,.viewer-spine-art,.preview-spine')){
    const fallback=mediaImage(image.dataset.artworkFallback);
    if(fallback){delete image.dataset.artworkFallback;delete image.dataset.approvedFront;image.removeAttribute('srcset');image.src=fallback;}
    else image.remove();
    refreshArtworkStatus();
  }
},true);
async function decodedManifest(manifest: ArtworkManifest, kinds: ReadonlyArray<'front'|'back'|'spine'|'disc'|'interior'|'insert'> = ['front','back','spine','disc','interior','insert'], signal?: AbortSignal): Promise<ArtworkManifest> {
  const textures={...manifest.textures};
  await Promise.all((['front','back','spine','disc','interior','insert'] as const).map(async kind=>{
    if(!kinds.includes(kind)){textures[kind]=null;return;}
    const url=publicTextureUrl(textures[kind]);
    if(url) try { await decodeTexture(url,3500,signal); } catch { textures[kind]=null; }
  }));
  return {...manifest,textures};
}
const shelfSize = (): ArtworkSize => settings.preset==='performance'?192:settings.preset==='showcase'?640:400;
const connectedShelfSize=():ArtworkSize=>settings.preset==='performance'?192:400;
async function loadShelfArtwork(): Promise<void> {
  try {
    const manifests=await artworkClient.getShelfManifests(shelfSize(),new Set(titles.filter(item=>canBrowseTitle(item,libraries)).map(item=>item.id)));
    if(syntheticCatalog)return;
    for (const manifest of manifests) {
      shelfArtwork.set(manifest.mediaId,manifest);
      if (state.selected !== manifest.mediaId || !getArtwork(manifest.mediaId)) setArtwork(manifest.mediaId,manifest);
      if (state.selected === manifest.mediaId) void loadDetailArtwork(manifest.mediaId);
    }
    if (manifests.length) {
      savedBrowse=undefined;
      if(!state.selected&&state.section!=='settings')refreshBrowseArtwork();
    }
  } catch { /* Basic poster presentation is available offline. */ }
}

async function loadLocalReference(): Promise<void> {
  try {
    if(!canBrowseTitle(localReference,libraries))return;
    const manifest=await artworkClient.getManifest('local-reference',shelfSize());
    if(manifest.availability!=='ready' || !publicTextureUrl(manifest.textures.front)) return;
    const decoded=await decodedManifest(manifest,['front']);
    if(syntheticCatalog||!decoded.textures.front||!canBrowseTitle(localReference,libraries))return;
    const shelf={...decoded,textures:{...decoded.textures,spine:manifest.textures.spine}};
    shelfArtwork.set(localReference.id,shelf);
    setArtwork(localReference.id,shelf);
    if(!titles.some(item=>item.id===localReference.id))titles.push(localReference);
    savedBrowse=undefined;
    if(location.hash==='#local-reference')state.selected=localReference.id;
    if(state.selected===localReference.id)renderContent();
    else if(!state.selected&&state.section!=='settings')refreshBrowseArtwork();
    if(state.selected===localReference.id)void loadDetailArtwork(localReference.id);
  } catch (error) { console.warn("Local artwork fallback:", error); }
}
async function loadDetailArtwork(id: string): Promise<void> {
  const scoped=connected.engaged;
  if(scoped?!connected.session?.coverArtwork:!shelfArtwork.has(id))return;
  detailArtworkRequest?.abort();
  const controller=new AbortController();detailArtworkRequest=controller;
  if(scoped){
    lastArtworkCheck=Date.now();
    artworkStatus='Checking selected artwork…';
    refreshArtworkStatus();
  }
  try {
    const size=settings.preset==='performance'?640:1280;
    const manifest=await (scoped?artworkClient.getConnectedManifest(id,size,controller.signal,connectedEdition):artworkClient.getManifest(id,size,controller.signal));
    if(!scoped&&manifest.availability!=='ready')return;
    const decoded=scoped?manifest:await decodedManifest(manifest,undefined,controller.signal);
    await caseMotion?.afterPointer();
    if(scoped)navigationMetrics.mark('manifest');
    const {front,back,spine,disc,interior,insert}=decoded.textures;
    if(controller.signal.aborted||scoped!==connected.engaged||state.selected!==id||!scoped&&!(front||back||spine||disc||interior||insert))return;
    const previous=getArtwork(id);
    const changed=!scoped||!decoded.revision||previous?.revision!==decoded.revision||
      (['front','spine','back','disc','interior','insert'] as const).some(surface=>previous?.textures[surface]?.url!==decoded.textures[surface]?.url);
    setArtwork(id,decoded);
    if(scoped&&connectedDetails?.item.media){
      const item=connectedDetails.item.media;
      if(!connectedEdition&&decoded.displayCase){
        const format=displayFormat(item);
        connected.rememberFormat(id,format);
        item.format=format;
        const shown=displayFormat(item,settings.overrides[id]);
        const shell=shown==='UHD'?'uhd':shown==='Blu-ray'?'bluray':'dvd';
        for(const card of savedBrowse?.querySelectorAll(`[data-open="${CSS.escape(id)}"],[data-resume="${CSS.escape(id)}"]`)??[]){
          card.querySelector('.case-shell')?.classList.remove('dvd','bluray','uhd');
          card.querySelector('.case-shell')?.classList.add(shell);
          const label=card.querySelector('.case-top');
          if(label)label.textContent=caseLabel(shown);
          const spine=card.querySelector('.spine-format');
          if(spine)spine.textContent=shown==='UHD'?'UHD':shown==='Blu-ray'?'BLU-RAY':'DVD';
        }
      }
      artworkStatus=decoded.availability==='ready'
        ? 'Selected artwork revision '+(decoded.revision?.slice(0,10)??'available')+'.'
        : 'No approved surfaces for this selection.';
      if(changed)patchConnectedCase(item);
      if(turnWaiting){
        const images=app.querySelectorAll<HTMLImageElement>('.viewer-case :is(.authentic-front,.authentic-back,.viewer-spine-art)');
        await Promise.allSettled([...images].map(image=>image.decode()));
        if(!controller.signal.aborted&&state.selected===id)releaseCaseTurn();
      }
      const routed=app.querySelectorAll<HTMLImageElement>('.viewer-case img[src^="/catalog-api/cover/"]');
      const generation=navigationMetrics.generation();
      if(navigationMetrics.enabledNow)void Promise.allSettled([...routed].map(image=>image.decode())).then(()=>{
        if(navigationMetrics.generation()===generation&&state.selected===id)navigationMetrics.mark('completeTextures');
      });
      refreshArtworkStatus();
      return;
    }
    const active = document.activeElement as HTMLElement;
    const control = active.hasAttribute('data-open-case')?'[data-open-case]':active.hasAttribute('data-back')?'[data-back]':active.hasAttribute('data-catalog-edition')?'[data-catalog-edition]':'';
    const inspecting = active.classList.contains('case-interaction');
    renderContent();
    if (inspecting) app.querySelector<HTMLElement>('.case-interaction')?.focus({preventScroll:true});
    else if(control)app.querySelector<HTMLElement>(control)?.focus({preventScroll:true});
  }catch(error){
    if(scoped&&!controller.signal.aborted&&state.selected===id){
      if(error instanceof ArtworkRequestError&&error.status===401){connected.failure(new ConnectionError(401,error.message));return;}
      if(error instanceof ArtworkRequestError&&[403,404].includes(error.status)){
        clearArtwork(id);
        if(connectedDetails?.item.media)patchConnectedCase(connectedDetails.item.media);
      }
      releaseCaseTurn();
      artworkStatus=error instanceof ArtworkRequestError?error.message:'Could not revalidate the selected artwork.';
      refreshArtworkStatus();
    }
  }finally{
    if(detailArtworkRequest===controller)detailArtworkRequest=null;
  }
}
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
const validView = (value: string | null): value is View => ['cover','spine','showcase'].includes(value || '');
const saved = (() => {
  try{
    const value=JSON.parse(localStorage.getItem('retrofin:settings')||'{}');
    return value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
  }catch{return {};}
})();
const clamp = (value: unknown, min: number, max: number, fallback: number) => typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
const connectedHint='retrofin:connected';
const rememberedServerKey='retrofin:jellyfin-address';
const homeKey='retrofin:home:'+JSON.stringify(['local','demo']);
const storedHome=(()=>{try{return JSON.parse(localStorage.getItem(homeKey)??'null') as unknown;}catch{return null;}})();
const storedLibraries={movies:saved.moviesPrefs,series:saved.seriesPrefs,...(saved.libraryPrefs && typeof saved.libraryPrefs==='object' ? saved.libraryPrefs : {})} as Record<string,unknown>;
const libraryPrefs=new Map<string,LibraryPrefs>();
function readSettings(saved:Record<string,unknown>){return {
  customCategoryArtwork:saved.customCategoryArtwork===true,
  defaultGroup:saved.defaultGroup==='az'?'az':'genre',
  defaultPageSize:catalogPageSize(saved.defaultPageSize),
  maxGenreRows:Math.round(clamp(saved.maxGenreRows,1,5,5)),
  backdropQuality:saved.backdropQuality==='high'||saved.backdropQuality==='off'?saved.backdropQuality:'balanced',
  imageQuality:saved.imageQuality==='small'||saved.imageQuality==='large'?saved.imageQuality:'balanced',
  backgroundPrefetch:saved.backgroundPrefetch!==false,
  automaticPosters:false,
  packagingDefault:packagingPreference(saved.packagingDefault),
  libraryPackaging:packagingMap(saved.libraryPackaging),
  titlePackaging:packagingMap(saved.titlePackaging),
  caseMaterial:['dvd','bluray','uhd'].includes(String(saved.caseMaterial))?String(saved.caseMaterial):'auto',
  material: ['theme','walnut','oak','black','metal'].includes(String(saved.material)) ? String(saved.material) : 'theme',
  light: clamp(saved.light, 0, 100, 60), accent: /^#[0-9a-fA-F]{6}$/.test(String(saved.accent)) ? String(saved.accent) : '',
  caseSize: clamp(saved.caseSize, 80, 120, 100), caseDensity: saved.caseDensity==='compact'||saved.caseDensity==='large'?saved.caseDensity:'comfortable', density: clamp(saved.density, 80, 120, 100), animation: clamp(saved.animation, 0, 100, 100),
  launchMode: launchPreference(saved.launchMode),
  mode: saved.mode === 'tenfoot' ? 'tenfoot' : 'desktop',
  backEnd: clamp(saved.backEnd,30,60,47.36), spineEnd: clamp(saved.spineEnd,32,70,52.64),
  staticView: saved.staticView===true,
  theme: themePreference(saved.theme),
  brand: saved.brand === 'server' ? 'server' : 'retrofin',
  autoRotate: saved.autoRotate !== false,
  autoOpen:saved.autoOpen!==false, hoverLift:saved.hoverLift!==false,
  instantFocus:saved.instantFocus===true, posterBackground:saved.posterBackground!==false,
  defaultView:validView(String(saved.defaultView))?saved.defaultView as View:'cover',
  defaultSort:Object.hasOwn(sortNames,String(saved.defaultSort))?saved.defaultSort as SortBy:'name',
  revolution: clamp(saved.revolution,6,30,12),
  allGenres: saved.allGenres === true,
  genreOverrides: saved.genreOverrides && typeof saved.genreOverrides === 'object' && !Array.isArray(saved.genreOverrides)
    ? Object.fromEntries(Object.entries(saved.genreOverrides).filter(([,value])=>typeof value==='string')) as Record<string,string>
    : {} as Record<string,string>,
  preset: ['performance','balanced','showcase'].includes(String(saved.preset)) ? String(saved.preset) as Preset : 'balanced' as Preset,
  overrides: (saved.overrides && typeof saved.overrides === 'object' && !Array.isArray(saved.overrides)) ? saved.overrides as Record<string, Format> : {} as Record<string, Format>,
};}
const settings=readSettings(saved);
const state = {
  view: settings.defaultView,
  section: 'home' as Section, query: '', selected: null as string | null, season: 1, pose: initialPose(),
  staticView: motionQuery.matches || settings.staticView, scrollY: 0, favorite: new Set<string>(), watched: new Set<string>(),
  wrapTitle: null as string | null, wrapUrl: null as string | null, overrideTitle: '',
  focusedKey: null as string | null, collectionId: null as string | null, menuOpen: false, searchOpen:false,
  libraryId:null as string|null, homeOrder:homePreferences(storedHome,saved.homeOrder,saved.hiddenHome),
  libraryPanel:null as LibraryPanel|null, wallStart:0, wallLimit:48, settingsCategory:'Appearance' as SettingsCategory
};
app.style.setProperty('--case-display-ratio',String(caseDisplayRatio));
const connected=new ConnectedDisplay(updateConnected,expireConnected);
let connectedDetails:CatalogDetails|undefined;
let connectedEdition:string|undefined;
let diagnostics:ReturnType<typeof import('./diagnostics.ts').startDiagnostics>|undefined;
let diagnosticGeneration=0;
let lastBrowseCases=0;

function diagnosticSnapshot(){
  if(!diagnostics)return;
  const current=connected.page;
  return diagnostics.snapshot({
    appVersion:'0.1.0',revision:import.meta.env.VITE_RETROFIN_REVISION??'unknown',
    theme:settings.theme,profile:settings.preset==='performance'?'Eco':settings.preset==='showcase'?'Ultra':'Balanced',
    catalogSize:connected.engaged?(current?.total??null):titles.length,
    loadedRecords:connected.engaged?(current?.items.length??0):lastBrowseCases,
    lastBrowseCases,connection:connected.session?'connected':connected.expired?'expired':connected.engaged?'unavailable':'demo',
    cache:connected.client.cacheInfo(),artworkCache:artworkClient.scopedStats(),navigation:navigationMetrics.snapshot(),
    artworkBridge:connected.session?.coverArtworkState??'unknown'
  });
}
function refreshDiagnostics(){
  const output=app.querySelector('[data-diagnostics-output]');
  const snapshot=diagnosticSnapshot();
  if(output&&snapshot)output.textContent=JSON.stringify(snapshot,null,2);
}
async function updateDiagnostics(enabled:boolean){
  const generation=++diagnosticGeneration;
  if(enabled&&!diagnostics){
    const {startDiagnostics}=await import('./diagnostics.ts');
    if(generation!==diagnosticGeneration)return;
    diagnostics=startDiagnostics(location.origin);
    navigationMetrics.enabled=true;
  }else if(!enabled){
    diagnostics?.stop();
    diagnostics=undefined;
    navigationMetrics.enabled=false;
    navigationMetrics.clear();
  }
  renderControlChange('[data-diagnostics]');
}
function exportDiagnostics(){
  const snapshot=diagnosticSnapshot();
  if(!snapshot)return;
  const link=document.createElement('a');
  const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot,null,2)],{type:'application/json'}));
  link.download='retrofin-diagnostics.json';
  link.href=url;
  link.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
let connectedRequest:AbortController|undefined;
let episodeRequest:AbortController|undefined;
let episodeNext:number|null=null;
let collectionName='';
let catalogDraft:CatalogControls|undefined;
let demoDraft:LibraryPrefs|undefined;
let connectedRail='';
let primaryGenreLabel='';
let categoryPosition:{library:string;top:number;focus:string|null}|undefined;
let restoreCategory:typeof categoryPosition;
let relatedFrom:string|undefined;
let connectionWorking=false;
function suggestCards(items:CatalogCard[]):SearchHit[]{
  connected.track(items);
  return items.map(item=>({id:item.id,title:item.title,year:item.media?.year,kind:item.kind,poster:approvedSurface(artworkClient.peekConnected(item.id,connectedShelfSize()),'front')??mediaThumbnail(item.poster,96)}));
}
const searchOverlay=new SearchOverlay(app,async (query,signal)=>{
  if(connected.engaged){
    if(!connected.session)return [];
    try{
      const results=await connected.client.suggestions(query,signal);
      return signal.aborted?[]:suggestCards(results.items);
    }catch(error){
      if(!signal.aborted&&error instanceof ConnectionError&&error.status===401)connected.failure(error);
      throw error;
    }
  }
  const needle=query.toLocaleLowerCase();
  const results:SearchHit[]=[];
  for(const item of titles){
    if(!item.name.toLocaleLowerCase().includes(needle)||!canBrowseTitle(item,libraries))continue;
    results.push({id:item.id,title:item.name,year:item.year,kind:item.kind,poster:mediaImage(item.poster)??publicTextureUrl(getArtwork(item.id)?.textures.front)??undefined,art:artPosition(item)});
    if(results.length===6)break;
  }
  return results;
},query=>{
  if(!connected.session)return;
  const results=connected.client.cachedSuggestions(query);
  if(results)return suggestCards(results.items);
},()=>connected.engaged);
const spinePreview = new SpinePreview(app,state.watched,id=>connected.engaged?connected.get(id)?.media:titles.find(item=>item.id===id),
  (item,signal)=>connected.session?.coverArtwork?artworkClient.getConnectedManifest(item.id,connectedShelfSize(),signal,artworkClient.edition(item.id),false):undefined);
const demoGenres=new GenreShelves();
const features=new FeatureShelf(()=>settings.preset!=='performance'&&!state.staticView&&settings.animation>0);
bindShelfGestures(app,(track,direction)=>features.step(track,direction));
let launchTimer = 0;
let activeLaunch: (() => void) | undefined;
let launchOverlay: HTMLDialogElement | undefined;
let launchArtworkRequest: AbortController | undefined;

function saveSettings(): void {
  localStorage.setItem('retrofin:settings',JSON.stringify({...settings,libraryPrefs:{...storedLibraries,...Object.fromEntries(libraryPrefs)}}));
}
function saveHome():void { localStorage.setItem(homeKey,JSON.stringify({version:2,sections:state.homeOrder})); }
if(storedHome===null&&(Array.isArray(saved.homeOrder)||Array.isArray(saved.hiddenHome)))saveHome();
function currentLibrary():LibraryDestination|undefined { return libraries.find(entry=>entry.id===state.libraryId); }
function currentPrefs():LibraryPrefs {
  const id=relatedFrom?'related':state.query?'search':state.collectionId?`collection:${state.collectionId}`:currentLibrary()?.id??state.section;
  let prefs=libraryPrefs.get(id);
  if(!prefs){
    const stored=storedLibraries[id];
    prefs=stored?normalizePrefs(stored):{...defaultLibraryPrefs(),view:settings.defaultView,groupBy:['movies','series'].includes(state.section)&&settings.defaultGroup==='genre'?'genre':'none',sortBy:settings.defaultSort};
    libraryPrefs.set(id,prefs);
  }
  prefs.view=state.view;
  return prefs;
}
const updateFocusAttributes = ['data-library-sort','data-library-group','data-shelf-capacity','data-sort-order','data-filter-toggle','data-view','data-library-filter','data-settings-category'];
function renderControlChange(fallback?: string): void {
  const active = document.activeElement as HTMLElement | null;
  const attribute = updateFocusAttributes.find(key=>active?.hasAttribute(key));
  const value = attribute ? active?.getAttribute(attribute) ?? '' : '';
  const inputValue = (active as HTMLInputElement | null)?.value;
  renderContent();
  const previous = attribute ? [...app.querySelectorAll<HTMLElement>(`[${attribute}]`)].find(element=>
    element.getAttribute(attribute)===value && (attribute!=='data-library-filter' || (element as HTMLInputElement).value===inputValue)
  ) : undefined;
  (previous ?? (fallback ? app.querySelector<HTMLElement>(fallback) : null))?.focus({preventScroll:true});
}
function mountLibraryPanel():void {
  const panel=app.querySelector<HTMLDialogElement>('.library-panel');
  if(!panel)return;
  panel.showModal();
  panel.addEventListener('cancel',event=>{event.preventDefault();closeLibraryPanel();},{once:true});
  if(matchMedia('(min-width:701px)').matches && settings.mode!=='tenfoot'){
    const trigger=app.querySelector<HTMLElement>(`[data-library-panel="${state.libraryPanel}"]`);
    if(trigger){
      const anchor=trigger.getBoundingClientRect();
      const top=anchor.bottom+8;
      if(top+panel.offsetHeight<window.innerHeight){
        panel.style.top=`${top}px`;
        panel.style.left=`${Math.max(8,Math.min(window.innerWidth-panel.offsetWidth-8,anchor.right-panel.offsetWidth))}px`;
        panel.style.margin='0';
      }
    }
  }
}
function closeLibraryPanel():boolean {
  const previous=state.libraryPanel;
  if(!previous)return false;
  state.libraryPanel=null;
  catalogDraft=demoDraft=undefined;
  renderContent();
  app.querySelector<HTMLElement>(`[data-library-panel="${previous}"]`)?.focus({preventScroll:true});
  return true;
}
function updateLibrary():void {
  saveSettings();
  state.wallStart=0;state.wallLimit=48;
  renderControlChange('[data-library-panel="filters"]');
}
function applySettings(): void {
  app.dataset.material = settings.material;
  app.dataset.theme = settings.theme;
  document.documentElement.dataset.theme = settings.theme;
  document.title = brandName(settings.brand, configuredServerName);
  const logo=app.querySelector<HTMLImageElement>('.brand picture img');
  if(logo)logo.src=brandLogo();
  app.dataset.preset = settings.preset;
  app.dataset.mode = settings.mode;
  app.dataset.hover=settings.hoverLift?'on':'off';
  if (settings.accent) app.style.setProperty('--accent', settings.accent);
  else app.style.removeProperty('--accent');
  app.style.setProperty('--light-strength', String(settings.light / 100));
  const density={compact:1,comfortable:1.24,large:1.40}[settings.caseDensity]??1.24;
  app.dataset.caseDensity=settings.caseDensity;
  app.style.setProperty('--case-scale',String(density*settings.caseSize/100));
  app.style.setProperty('--density', String(settings.density / 100));
  app.style.setProperty('--animation-intensity', String(settings.animation / 100));
  app.style.setProperty('--motion-duration', `${Math.round(settings.animation * 2)}ms`);
  app.style.setProperty('--open-duration', `${Math.round(settings.animation * 5)}ms`);
}
function navButton(section:Section,label:string,library?:LibraryDestination):string {
  const current=state.section===section && (!library || state.libraryId===library.id) && !state.selected;
  return `<button data-section="${section}" ${library?`data-library="${escapeHtml(library.id)}"`:''} ${current?'class="active" aria-current="page"':''}>${escapeHtml(label)}</button>`;
}
function brandLogo():string { return settings.theme==='collector'?'/art/studio/retrofin-ink.svg':'/art/studio/retrofin.svg'; }
function shell():string {
  const brand=escapeHtml(document.title);
  const wordmark=document.title==='RetroFin'?`<picture><source media="(max-width:590px)" srcset="/art/studio/mark.svg"><img src="${brandLogo()}" alt=""></picture>`:`<img class="server-mark" src="/art/studio/mark.svg" alt=""><span>${brand}</span>`;
  const navigation=libraries.map(library=>navButton(library.kind,library.id==='series'?'TV Shows':library.name,library)).join('');
  return `<a class="skip-link" href="#main">Skip to content</a><div class="app-layout"><div class="main-column"><header class="site-header"><button class="brand" data-home aria-label="${brand} home">${wordmark}</button><nav class="top-nav" aria-label="Primary">${navButton('home','Home')}${navigation}</nav>${navigationViews(state.view)}${headerControls(state.searchOpen,state.menuOpen,Boolean(connected.session))}</header><div id="content"></div></div></div><div class="sr-only" id="announcer" aria-live="polite"></div>`;
}
function connectedScope(){
  return {home:state.section==='home'&&!state.query&&!connectedRail&&!relatedFrom,related:relatedFrom,library:state.libraryId??undefined,
    collection:state.collectionId??undefined,search:state.query||undefined,rail:connectedRail||(state.section==='continue'?'continue':undefined),favorite:state.section==='favorites',organize:!state.query&&!state.collectionId&&!relatedFrom&&['movies','series'].includes(state.section),homeSections:state.homeOrder};
}
function catalogDefaultSort():string{
  return ({communityRating:'rating',criticRating:'critic',dateAdded:'added',dateShowAdded:'added',dateEpisodeAdded:'episodeAdded',
    datePlayed:'played',parentalRating:'parental',releaseDate:'premiere',runtime:'runtime'} as Partial<Record<SortBy,string>>)[settings.defaultSort]??'name';
}
function syncBrowseSettings():void{
  connected.defaultGroup=settings.defaultGroup==='genre'?'genre':'';
  connected.defaultSize=settings.defaultPageSize;
  connected.backgroundPrefetch=settings.backgroundPrefetch;
  connected.genrePreviewSize=Math.min(160,Math.max(1,connectedRowFit())*settings.maxGenreRows);
}
function loadConnected(reset=true):void{
  guideRequest?.abort();
  syncBrowseSettings();
  navigationMetrics.mark('route');
  connected.load(connectedScope(),reset,catalogDefaultSort());
}
function observeConnectedGenres():void{
  if(state.selected||state.section==='settings')return;
  if(connected.engaged)connected.observeGenres(app,currentPrefs().view,features,layoutShelves,holdWallPosition);
  else demoGenres.observe(app,layoutShelves,id=>features.forget(id));
}
function updateConnected():void{
  if(state.section==='settings'||state.selected)return;
  // Preserve the decoded lead row through index enrichment when it still represents the same authorized titles.
  const lead=app.querySelector<HTMLElement>('[data-theta-library] [data-catalog-row]');
  const mountedLead=lead&&[...lead.querySelectorAll<HTMLElement>('[data-open]')].map(card=>card.dataset.open).join(',');
  const existingHome=connectedScope().home&&app.querySelector('[data-catalog-home] .room-wall');
  if(existingHome&&connected.home&&!connected.error){
    const template=document.createElement('template');
    template.innerHTML=connectedMarkup();
    const incoming=template.content.querySelector('.room-wall')!;
    const destination=existingHome.querySelector('.library-destinations');
    // Keep the user's category button mounted while supplementary Home rows arrive.
    for(const row of [...existingHome.children])if(row!==destination)row.remove();
    const replacement=incoming.querySelector('.library-destinations');
    for(const row of [...incoming.children]){
      if(row===replacement&&destination)continue;
      if(destination&&replacement&&row.compareDocumentPosition(replacement)&Node.DOCUMENT_POSITION_FOLLOWING)destination.before(row);
      else existingHome.append(row);
    }
    layoutShelves();
    observeConnectedGenres();
    return;
  }
  const current=document.activeElement as HTMLElement;
  const control=current.dataset.catalogControl;
  const key=current.dataset.focusKey;
  const id=current.dataset.open??current.dataset.resume;
  const organization=current.dataset.catalogOrganization;
  const position=current.closest<HTMLElement>('[data-pagination]')?.dataset.pagination;
  const pageStep=current.dataset.pageStep;
  const pageControl=current.hasAttribute('data-catalog-page')||current.hasAttribute('data-catalog-page-size')||current.hasAttribute('data-index-jump');
  const button=current.hasAttribute('data-catalog-order')?'[data-catalog-order]':null;
  renderContent();
  if(lead&&mountedLead){
    const next=app.querySelector<HTMLElement>('[data-theta-library] [data-catalog-row]');
    const oldTrack=lead.querySelector('.shelf-track');
    const nextTrack=next?.querySelector('.shelf-track');
    if(next&&oldTrack&&nextTrack&&lead.dataset.catalogRow===next.dataset.catalogRow&&oldTrack.className===nextTrack.className&&
        mountedLead===[...nextTrack.querySelectorAll<HTMLElement>('[data-open]')].map(card=>card.dataset.open).join(',')){
      const fresh=[...nextTrack.querySelectorAll<HTMLImageElement>('img[data-poster-src]')];
      const shown=[...oldTrack.querySelectorAll<HTMLImageElement>('img.authentic-front,img.spine-fragment')];
      for(const [index,image] of fresh.entries()){
        const previous=shown[index];
        const source=image.dataset.posterSrc;
        if(previous?.complete&&previous.naturalWidth&&source&&previous.getAttribute('src')?.split('?')[0]===source){
          image.replaceWith(previous);
        }
      }
    }
  }
  if(current.matches('#main h1'))app.querySelector<HTMLElement>('#main h1')?.focus({preventScroll:true});
  else if(control&&Object.hasOwn(connected.controls,control))app.querySelector<HTMLElement>(`[data-catalog-control="${control}"]`)?.focus({preventScroll:true});
  else if(key){
    const candidate=findBrowseTarget(key)??(id?app.querySelector<HTMLElement>(`[data-open="${CSS.escape(id)}"],[data-resume="${CSS.escape(id)}"]`):null);
    if(candidate){state.focusedKey=candidate.dataset.focusKey??null;candidate.focus({preventScroll:true});}
  }
  else if(organization)app.querySelector<HTMLElement>(`[data-catalog-organization="${organization}"]`)?.focus({preventScroll:true});
  else if(pageControl){
    const pager=app.querySelector<HTMLElement>(`[data-pagination="${position??'top'}"]`);
    const target=current.hasAttribute('data-catalog-page-size')?'[data-catalog-page-size]':
      current.hasAttribute('data-index-jump')?'[data-index-jump]':
      pageStep?`[data-page-step="${pageStep}"]:enabled`:'[aria-current="page"]:enabled';
    (pager?.querySelector<HTMLElement>(target)??(connected.pending?app.querySelector<HTMLElement>('#main h1'):pager?.querySelector<HTMLElement>('[aria-current="page"]')))?.focus({preventScroll:true});
  }
  else if(button)app.querySelector<HTMLElement>(button)?.focus({preventScroll:true});
  if(restoreCategory&&connected.page&&restoreCategory.library===state.libraryId){
    const position=restoreCategory;
    restoreCategory=undefined;
    if(position.focus){
      const slot=position.focus.slice(0,position.focus.lastIndexOf(':'));
      const group=app.querySelector<HTMLElement>(`[data-catalog-row="${CSS.escape(slot)}"]`);
      if(group)connected.ensureGenre(group);
      findBrowseTarget(position.focus)?.focus({preventScroll:true});
    }
    window.scrollTo({top:position.top,behavior:'instant'});
  }
}
const preferenceKeys=['theme','brand','material','caseMaterial','packagingDefault','light','accent','caseSize','caseDensity','density','animation','launchMode',
  'mode','staticView','autoRotate','autoOpen','hoverLift','instantFocus','posterBackground','defaultView','defaultSort','defaultGroup',
  'defaultPageSize','maxGenreRows','preset','revolution','backdropQuality','imageQuality','backgroundPrefetch','customCategoryArtwork'] as const;
function exportPreferences():void{
  const preferences=Object.fromEntries(preferenceKeys.map(key=>[key,settings[key]]));
  const link=document.createElement('a');
  const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,preferences,home:state.homeOrder},null,2)],{type:'application/json'}));
  link.href=url;link.download='retrofin-settings.json';link.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function importPreferences(file?:File):Promise<void>{
  if(!file)return;
  try{
    if(file.size>32_768)throw new Error('Settings file is too large.');
    const input=JSON.parse(await file.text()) as {version?:number;preferences?:Record<string,unknown>;home?:unknown};
    if(input?.version!==1||!input.preferences||typeof input.preferences!=='object'||Array.isArray(input.preferences))throw new Error('Choose a RetroFin settings export.');
    const values=Object.fromEntries(preferenceKeys.filter(key=>Object.hasOwn(input.preferences!,key)).map(key=>[key,input.preferences![key]]));
    Object.assign(settings,readSettings({...settings,...values}));
    state.view=settings.defaultView;
    state.staticView=motionQuery.matches||settings.staticView;
    state.homeOrder=homePreferences({version:2,sections:input.home});
    saveSettings();saveHome();applySettings();renderContent();announce('Settings imported.');
  }catch(error){showToast(error instanceof Error?error.message:'Could not import settings.');}
}
function kappaSettings(category:SettingsCategory):string{
  const select=(label:string,key:string,value:string|number,choices:readonly (readonly [string|number,string])[])=>`<label>${label}<select data-kappa-setting="${key}">${choices.map(([id,text])=>`<option value="${id}" ${id===value?'selected':''}>${text}</option>`).join('')}</select></label>`;
  const toggle=(label:string,key:string,checked:boolean)=>`<label><input type="checkbox" data-kappa-setting="${key}" ${checked?'checked':''}> ${label}</label>`;
  if(category==='Browsing')return `<section class="settings-card"><h3>Organization</h3>
    ${select('Default organization','defaultGroup',settings.defaultGroup,[['genre','Genre'],['az','A–Z']])}
    ${select('Default titles per page','defaultPageSize',settings.defaultPageSize,[[100,'100'],[200,'200'],[500,'500']])}
    ${select('Maximum shelves per genre','maxGenreRows',settings.maxGenreRows,[[1,'1'],[2,'2'],[3,'3'],[4,'4'],[5,'5']])}
    <h3>Library names and photos</h3><div class="catalog-actions">${libraries.filter(library=>['movies','series'].includes(library.kind)).map(library=>
      `<button data-settings-library="${escapeHtml(library.id)}">Edit ${escapeHtml(library.name)}</button>`).join('')}</div></section>`;
  if(category==='Physical media')return `<section class="settings-card"><h3>Physical packaging</h3>
    <label>Default package <select data-packaging-default>${packagingOptions(settings.packagingDefault)}</select></label>
    ${libraries.filter(library=>library.kind!=='live').map(library=>{
      const key=library.preferenceKey??library.id;
      return `<label>${escapeHtml(library.name)} package <select data-library-packaging="${escapeHtml(key)}">${packagingOptions(settings.libraryPackaging[key]??'auto').replace('Match approved artwork or title','Use default package')}</select></label>`;
    }).join('')}</section>`;
  if(category==='Appearance')return `<section class="settings-card"><h3>Cases and backdrops</h3>
    ${select('Case material preference','caseMaterial',settings.caseMaterial,[['auto','Match packaging'],['dvd','Black DVD'],['bluray','Blue Blu-ray'],['uhd','Black UHD']])}
    ${select('Backdrop quality','backdropQuality',settings.backdropQuality,[['off','Off'],['balanced','Balanced'],['high','High']])}
    <label><input type="checkbox" data-poster-background ${settings.posterBackground?'checked':''}> Use a poster when a backdrop is unavailable</label></section>`;
  if(category==='Performance & storage')return `<section class="settings-card"><h3>Loading</h3>
    ${select('Shelf image quality','imageQuality',settings.imageQuality,[['small','Low'],['balanced','Balanced'],['large','High']])}
    ${toggle('Prefetch nearby shelves and details','backgroundPrefetch',settings.backgroundPrefetch)}</section>${posterPreparationCard()}`;
  return '';
}
function changeKappaSetting(control:HTMLSelectElement):void{
  const key=control.dataset.kappaSetting;
  switch(key){
    case 'defaultGroup': settings.defaultGroup=control.value==='az'?'az':'genre';break;
    case 'defaultPageSize':settings.defaultPageSize=catalogPageSize(control.value);break;
    case 'maxGenreRows':settings.maxGenreRows=Math.round(clamp(Number(control.value),1,5,5));break;
    case 'caseMaterial':settings.caseMaterial=control.value;break;
    case 'backdropQuality':settings.backdropQuality=control.value;break;
    case 'imageQuality':settings.imageQuality=control.value;break;
    case 'backgroundPrefetch':settings.backgroundPrefetch=(control as unknown as HTMLInputElement).checked;break;
    default:return;
  }
  syncBrowseSettings();saveSettings();applySettings();
}
function posterPreparationCard():string{
  if(!connected.session?.posterPreparation)return '';
  const movie=connected.session.libraries.find(library=>library.kind==='movies'&&!library.mixed);
  if(!movie)return '';
  return `<section class="settings-card" data-poster-preparation="${escapeHtml(movie.id)}">
    <h3>Shelf poster cache</h3>
    <p>Store one shelf image per accessible title. A 774-title library at 20 kB per image uses about 15 MB.</p>
    <p>Start preparation explicitly. After a gateway restart, choose Resume to continue the saved job.</p>
    <label>Poster disk limit <select data-poster-budget disabled aria-label="Poster disk limit"></select></label>
    <p role="status" data-poster-progress>Checking local cache…</p>
    <div class="catalog-actions"><button data-poster-command="prepare">Prepare library artwork</button>
    <button data-poster-command="pause" disabled>Pause</button><button data-poster-command="resume" disabled>Resume</button><button data-poster-command="cancel" disabled>Cancel</button></div>
  </section>`;
}

function paintPosterPreparation(card:HTMLElement,value:PosterStatus):void{
  const active=value.status==='listing'||value.status==='running';
  const status=card.querySelector<HTMLElement>('[data-poster-progress]')!;
  const mb=(bytes:number)=>(bytes/1_000_000).toFixed(1)+' MB';
  const counts=value.total?`${value.processed} of ${value.total} checked · ${value.ready} unique titles ready · ${value.cached} cache hits · ${value.downloaded??value.ready-value.cached} downloaded · ${value.missing} missing · ${value.failed} failed`:
    active?'Checking authorized titles…':value.status==='paused'?'Preparation paused.':value.status==='cancelled'?'Preparation cancelled.':'Poster preparation is idle.';
  status.textContent=[value.message||(!active&&value.status==='cancelled'?'Preparation cancelled. '+counts:counts),value.store?`${value.store.variants??value.store.entries} stored variants · ${value.store.blobs??value.store.entries} unique files · ${mb(value.store.storedBytes)}`:''].filter(Boolean).join(' · ');
  card.querySelector<HTMLButtonElement>('[data-poster-command="prepare"]')!.disabled=active;
  card.querySelector<HTMLButtonElement>('[data-poster-command="pause"]')!.disabled=!active;
  card.querySelector<HTMLButtonElement>('[data-poster-command="resume"]')!.disabled=!['paused','error'].includes(value.status);
  card.querySelector<HTMLButtonElement>('[data-poster-command="cancel"]')!.disabled=!active&&!['paused','error'].includes(value.status);
  const budget=card.querySelector<HTMLSelectElement>('[data-poster-budget]')!;
  if(value.store?.allowedMiB){
    const actual=value.store.limitBytes/1024/1024;
    budget.innerHTML=value.store.allowedMiB.map(limit=>`<option ${limit===actual?'selected':''} value="${limit}">${limit} MiB</option>`).join('');
    budget.disabled=false;
  }
  if(active)posterPoll=window.setTimeout(()=>void updatePosterPreparation(),1200);
}

async function updatePosterPreparation(action?:string,limit?:number):Promise<void>{
  window.clearTimeout(posterPoll);
  posterControlRequest?.abort();
  const card=app.querySelector<HTMLElement>('[data-poster-preparation]');
  if(!card)return;
  const request=new AbortController();
  posterControlRequest=request;
  try{
    const value=await connected.client.posterPreparation(request.signal,action?{action,library:card.dataset.posterPreparation!,limit}:undefined);
    if(card.isConnected&&!request.signal.aborted)paintPosterPreparation(card,value);
  }catch(error){
    if(card.isConnected&&!request.signal.aborted){
      card.querySelector('[data-poster-progress]')!.textContent=error instanceof ConnectionError?error.message:'Could not read poster preparation progress.';
    }
  }
}

function connectedMarkup():string{
  if(!connected.session)return '<main id="main"><div class="catalog-notice"><h1>Jellyfin session expired</h1><button data-section="settings" data-profile>Reconnect</button> <button data-catalog-disconnect>Open demo</button></div></main>';
  const library=currentLibrary();
  const title=connected.controls.primary&&primaryGenreLabel?primaryGenreLabel:relatedFrom?'Related titles':state.query?'Search results':collectionName||library?.name||
    ({continue:'Continue Watching',favorites:'Favorites',movies:'Movies',series:'TV Shows','added-movies':'Recently Added (Movies)','added-series':'Recently Added (Shows)'} as Record<string,string>)[connectedRail||state.section]||'Library';
  const html=connectedScope().home?catalogHome({...connected.session,libraries},connected.home,state.homeOrder,state.view,state.focusedKey,features,settings.customCategoryArtwork):
    catalogLibrary({name:title,library,page:connected.page,facets:connected.facets,controls:connected.controls,view:currentPrefs().view,focus:state.focusedKey,
      features,capacity:wallCapacity,capacityLimit:currentPrefs().casesPerShelf,start:connected.start,pending:connected.pending,panel:state.libraryPanel,draft:catalogDraft,rail:connectedScope().rail??'',search:Boolean(state.query),pageSize:connected.indexed?connected.pageSize:undefined,rowFit:connected.indexed?connectedRowFit():undefined,error:connected.error,maxGenreRows:settings.maxGenreRows});
  const status=connected.error&&connectedScope().home?`<div class="catalog-notice" role="alert">${escapeHtml(connected.error)} <button data-catalog-retry>Retry</button></div>`
    :'<p class="catalog-source">Jellyfin · read-only</p>';
  return html.replace('<div class="room-wall">','<div class="room-wall">'+status);
}
function expireConnected():void{
  clearDetailHint();
  categoryPosition=restoreCategory=undefined;
  protectedShelves.clear();
  artworkClient.clearConnected();
  artworkTones.clear();
  if(state.searchOpen)toggleSearch(false,false);
  state.query='';
  leaveCase();
  savedBrowse=undefined;
  libraries=[];
  state.section='settings';state.settingsCategory='Account & server';
  history.replaceState({},'',location.pathname);
  render();
}
function activateConnection(session:CatalogSession):void{
  categoryPosition=restoreCategory=undefined;
  localStorage.setItem(connectedHint,'1');
  if(session.serverAddress&&/^https?:\/\//.test(session.serverAddress)){
    const address=new URL(session.serverAddress);
    if(!address.username&&!address.password&&!address.search&&!address.hash)localStorage.setItem(rememberedServerKey,address.href);
  }
  artworkClient.clearConnected();
  protectedShelves.clear();
  connected.activate(session);
  libraries=accessibleLibraries(customizeLibraries(session.libraries));
  const query=new URLSearchParams(location.search).get('q');
  if(query){state.query=query.slice(0,150);state.section='home';state.libraryId=null;render();loadConnected();}
  else chooseSection('home');
}
async function connectFromForm(form:HTMLFormElement,probe=false):Promise<void>{
  if(connectionWorking||!form.reportValidity())return;
  const url=form.querySelector<HTMLInputElement>('[data-catalog-url]')!.value;
  const username=form.querySelector<HTMLInputElement>('[data-catalog-username]')!.value;
  const password=form.querySelector<HTMLInputElement>('[data-catalog-password]')!;
  const status=form.querySelector<HTMLElement>('[data-catalog-status]')!;
  connectionWorking=true;form.setAttribute('aria-busy','true');
  status.textContent=probe?'Testing Jellyfin connection…':'Signing in…';
  try{
    if(probe){const result=await connected.client.probe(url);status.textContent=`Jellyfin ${result.version} is reachable.`;}
    else{
      const secret=password.value;password.value='';
      const session=await connected.client.connect(url,username,secret);
      const address=new URL(url);
      if(!address.username&&!address.password&&!address.search&&!address.hash)localStorage.setItem(rememberedServerKey,address.href);
      activateConnection(session);
    }
  }catch(error){status.textContent=error instanceof Error?error.message:'Connection failed.';}
  finally{connectionWorking=false;form.removeAttribute('aria-busy');}
}
async function disconnectCatalog():Promise<void>{
  if(connectionWorking)return;
  connectionWorking=true;
  try{if(connected.session)await connected.client.disconnect();}
  catch(error){showToast(error instanceof Error?error.message:'Sign-out failed.');return;}
  finally{connectionWorking=false;}
  localStorage.removeItem(connectedHint);
  localStorage.removeItem(rememberedServerKey);
  connected.clear();
  artworkTones.clear();
  protectedShelves.clear();
  artworkClient.clearConnected();libraries=accessibleLibraries(customizeLibraries(demoLibraries));
  chooseSection('home');
  void loadLocalReference();
  void loadShelfArtwork();
}
function openNative(id:string):void{
  if(connected.session&&/^[a-f0-9-]{36}$/.test(id))window.open('/catalog-api/open/'+id,'_blank','noopener,noreferrer');
}
let supplementRequest:AbortController|undefined;
async function loadRelated(id:string):Promise<void>{
  const output=app.querySelector<HTMLElement>('[data-catalog-supplement-content]');
  if(!id||!output)return;
  supplementRequest?.abort();
  const request=new AbortController();
  supplementRequest=request;
  try{
    const result=await connected.client.supplement(id,request.signal);
    if(request.signal.aborted||state.selected!==id||!output.isConnected)return;
    connected.track(result.related);
    const art=result.related.length?catalogRack(result.related,'related','cover',null,features):'';
    const extras=result.extras.length?'<h2>Extras</h2><ul class="extras-list">'+result.extras.map(extra=>'<li>'+escapeHtml(extra)+'</li>').join('')+'</ul>':'';
    output.innerHTML=(art?`<section class="browse-row shelf-section related" data-row="0" aria-label="Related titles">${shelfHeader('Related titles','<button data-related-view-all>View all</button>')}${art}</section>`:'')+
      (extras?`<section class="screening-extras">${extras}</section>`:'');
    layoutShelves();
  }catch(error){
    if(!request.signal.aborted&&output.isConnected&&error instanceof ConnectionError&&error.status===401)connected.failure(error);
  }
}
let guideRequest:AbortController|undefined;
async function showGuide(button:HTMLElement):Promise<void>{
  const guide=button.closest('[data-connected-guide]');
  const channel=guide?.querySelector<HTMLSelectElement>('[data-guide-channel]')?.value;
  const result=guide?.querySelector<HTMLElement>('[data-guide-schedule]');
  if(!channel||!result)return;
  guideRequest?.abort();
  const request=new AbortController();
  guideRequest=request;
  result.textContent='Loading schedule…';
  try{
    const schedule=await connected.client.guide(channel,request.signal);
    if(request.signal.aborted||!result.isConnected)return;
    if(!schedule.length){result.textContent='No listings in the next six hours.';return;}
    const format=new Intl.DateTimeFormat(undefined,{weekday:'short',hour:'numeric',minute:'2-digit'});
    const list=document.createElement('ul');
    list.className='guide-programs';
    for(const program of schedule){
      const row=document.createElement('li');
      row.textContent=format.formatRange(program.start,program.end)+' · '+program.title;
      list.append(row);
    }
    result.replaceChildren(list);
  }catch(error){
    if(!request.signal.aborted&&result.isConnected)result.textContent=error instanceof Error?error.message:'The schedule is unavailable.';
  }
}
function connectedAction(button:HTMLElement):boolean{
  if(button.hasAttribute('data-catalog-probe')){const form=button.closest('form');if(form)void connectFromForm(form,true);return true;}
  if(button.hasAttribute('data-catalog-disconnect')){void disconnectCatalog();return true;}
  if(!connected.engaged)return false;
  if(button.hasAttribute('data-catalog-launch')&&connectedDetails?.item.media&&connected.session?.playback){
    const {item}=connectedDetails;
    const resume=item.resume;
    launchFor(item.media!,{title:resume?.title??item.title,itemId:item.id,episodeId:resume?.episodeId,
      positionMs:resume?.positionMs??0},Boolean(resume),undefined,resume?.episodeId??item.id);
    return true;
  }
  const offset=button.closest<HTMLElement>('[data-feature-position]')?.dataset.featurePosition;
  if(offset&&offset!=='0'&&features.step(button,Number(offset)))return true;
  if(button.dataset.nativeItem){
    const resumeId=button.dataset.resume;
    const resume=resumeId?(connected.home?.resume.find(item=>item.id===resumeId)??connected.get(resumeId)):undefined;
    if(resume?.media&&connected.session?.playback&&resume.resume){
      button.focus({preventScroll:true});
      launchFor(resume.media,{title:resume.resume.title,itemId:resume.id,episodeId:resume.resume.episodeId,
        positionMs:resume.resume.positionMs},true,undefined,button.dataset.nativeItem);
    }else openNative(button.dataset.nativeItem);
    return true;
  }
  if(button.dataset.posterCommand){void updatePosterPreparation(button.dataset.posterCommand);return true;}
  if(button.hasAttribute('data-catalog-guide')){void showGuide(button);return true;}
  if(button.dataset.catalogCollection){
    collectionName=button.getAttribute('aria-label')??'Collection';
    state.collectionId=button.dataset.catalogCollection;state.libraryId=null;state.section='collections';
    state.libraryPanel=null;state.query='';savedBrowse=undefined;loadConnected();window.scrollTo(0,0);return true;
  }
  if(button.dataset.catalogHome){
    state.libraryPanel=null;
    connectedRail=button.dataset.catalogHome;state.libraryId=null;state.collectionId=null;state.query='';
    state.section=connectedRail==='continue'?'continue':connectedRail.includes('movies')?'movies':'series';
    navigationMetrics.begin('library');loadConnected();window.scrollTo(0,0);return true;
  }
  if(button.dataset.catalogPage!==undefined&&connected.indexed){
    const changed=Number(button.dataset.catalogPage)!==connected.start;
    if(changed){
      state.focusedKey=null;
      navigationMetrics.begin('library');
      connected.jump(Number(button.dataset.catalogPage));
      if(button.closest('[data-pagination="bottom"]'))app.querySelector<HTMLElement>('[data-pagination="top"] [aria-current="page"]:enabled,#main h1')?.focus({preventScroll:true});
      window.scrollTo(0,0);
    }
    return true;
  }
  if(button.dataset.catalogGenreView){state.libraryPanel=null;connected.enterGenre(button.dataset.catalogGenreView,catalogDefaultSort());window.scrollTo(0,0);return true;}
  if(button.hasAttribute('data-catalog-order')){connected.change('direction',connected.controls.direction==='asc'?'desc':'asc');return true;}
  if(button.hasAttribute('data-catalog-retry')){loadConnected(false);return true;}
  if(button.hasAttribute('data-more-episodes')){
    void loadConnectedEpisodes(connectedDetails?.item.media?.seasons?.find(value=>value.number===state.season)?.id,episodeNext??0);return true;
  }
  return false;
}
async function openConnectedTitle(id:string,push=true):Promise<void>{
  navigationMetrics.begin('details');
  navigationMetrics.mark('route');
  const brief=connected.get(id);
  const shelfPoster=[...app.querySelectorAll<HTMLImageElement>(`.media-card[data-open="${CSS.escape(id)}"] :is(.shelf-approved-front,.authentic-front), [data-search-suggestion="${CSS.escape(id)}"] img`)]
    .find(image=>image.complete&&image.naturalWidth>0);
  const posterAddress=shelfPoster?new URL(shelfPoster.currentSrc,location.origin):undefined;
  const shownPoster=posterAddress?.origin===location.origin?
    mediaImage(posterAddress.pathname+posterAddress.search):undefined;
  if(detailHint?.id!==id)clearDetailHint();
  const wasViewing=Boolean(state.selected);
  if(!wasViewing){
    state.scrollY=window.scrollY;
    shelfPositions=[...app.querySelectorAll<HTMLElement>('.shelf-track')].map(track=>track.scrollLeft);
    savedBrowse=app.querySelector<HTMLElement>('#content .immersive-home')??undefined;
  }
  if(state.searchOpen)toggleSearch(false,false);
  leaveCase();
  const historyChoice=history.state?.artworkEdition;
  connectedEdition=artworkClient.edition(id)??(historyChoice?.id===id&&typeof historyChoice.edition==='string'?historyChoice.edition:undefined);
  if(connectedEdition)artworkClient.selectEdition(id,connectedEdition);
  artworkStatus='';
  connected.resetGenres();
  const request=new AbortController();
  connectedRequest=request;
  const show=(data:CatalogDetails)=>{
    savedBrowse?.remove();
    if(data.item.media){
      data.item.media.seasons=data.seasons;
      if(shownPoster)data.item.media.viewerPoster=shownPoster;
    }
    connectedDetails=data;
    state.pose=initialPose();
    state.selected=id;
    turnWaiting=Boolean(connected.session?.coverArtwork);
    window.clearTimeout(turnTimer);
    if(turnWaiting)turnTimer=window.setTimeout(releaseCaseTurn,2200);
    state.season=data.seasons?.[0]?.number??1;
    if(push)history.pushState({artworkEdition:{id,edition:connectedEdition}},'',location.pathname+location.search+'#'+id);
    const cached=artworkClient.peekConnected(id,settings.preset==='performance'?640:1280,connectedEdition)??
      artworkClient.peekConnected(id,connectedShelfSize(),connectedEdition);
    if(cached)setArtwork(id,cached);
    renderContent();
    refreshArtworkStatus();
    window.scrollTo(0,0);
    app.querySelector<HTMLElement>('[data-back]')?.focus({preventScroll:true});
    if(app.querySelector('.top-nav [aria-current]'))app.querySelector('.top-nav [aria-current]')?.removeAttribute('aria-current');
    void loadDetailArtwork(id);
  };
  if(brief?.media)show({item:brief});
  try{
    const data=await connected.client.detail(id,request.signal);
    if(request.signal.aborted||!data.item.media)return;
    if(connectedEdition&&!data.editions?.some(edition=>edition.id===connectedEdition)){
      artworkClient.selectEdition(id);
      connectedEdition=undefined;
      clearArtwork(id);
      if(brief?.media)void loadDetailArtwork(id);
    }
    if(!brief?.media){show(data);navigationMetrics.mark('hydrated');}
    else {
      const media=data.item.media;
      // Keep the already mounted poster while enrichment updates the surrounding content.
      const detailPoster=media.poster;
      media.poster=brief.media.poster??detailPoster;
      if(shownPoster)media.viewerPoster=shownPoster;
      media.format=connected.format(id)??media.format;
      media.seasons=data.seasons;
      connectedDetails=data;
      state.season=data.seasons?.[0]?.number??1;
      patchConnectedMetadata(media);
      navigationMetrics.mark('hydrated');
      refreshArtworkStatus();
      void paintConnectedBackdrop(media,request.signal);
      await caseMotion?.afterPointer();
      if(!request.signal.aborted&&state.selected===id){
        patchConnectedCase(media);
        void upgradeCasePoster(media,detailPoster,request.signal);
      }
    }
    if(!request.signal.aborted){
      void loadConnectedEpisodes(data.seasons?.[0]?.id);
      void loadRelated(id);
    }
  }catch(error){
    if(request.signal.aborted)return;
    if(error instanceof ConnectionError&&error.status===401){connected.failure(error);return;}
    if(!brief?.media){connected.failure(error);return;}
    if(error instanceof ConnectionError&&(error.status===403||error.status===404))goHome();
    showToast(error instanceof Error?error.message:'Additional Jellyfin details are unavailable.');
  }
}
async function loadConnectedEpisodes(seasonId?:string,start=0):Promise<void>{
  const media=connectedDetails?.item.media;
  if(!media||!seasonId)return;
  const season=media.seasons?.find(entry=>entry.id===seasonId);
  if(!season)return;
  episodeRequest?.abort();
  const request=new AbortController();
  episodeRequest=request;
  if(!start){episodeNext=null;renderEpisodePager();}
  try{
    const result=await connected.client.episodes(media.id,seasonId,start,request.signal);
    if(request.signal.aborted||state.selected!==media.id||state.season!==season.number)return;
    if(start)season.episodes.push(...result.items);
    else season.episodes=result.items;
    episodeNext=result.next;
    const list=app.querySelector<HTMLElement>('.episode-list');
    if(list){
      if(start){
        const template=document.createElement('template');
        template.innerHTML=episodeRows(media,season.number);
        list.append(...[...template.content.children].slice(start));
      }else list.innerHTML=episodeRows(media,season.number);
    }
    paintSeason(media,season);
    renderEpisodePager();
  }catch(error){if(!request.signal.aborted)connected.failure(error);}
}
function renderEpisodePager():void{
  app.querySelector('[data-more-episodes]')?.remove();
  if(episodeNext!==null)app.querySelector('.episode-list')?.insertAdjacentHTML('afterend','<button class="load-more" data-more-episodes>More episodes</button>');
}


function render(preserveFocus = false): void {
  spinePreview.close();
  const active = preserveFocus ? (document.activeElement as HTMLElement)?.dataset : undefined;
  applySettings(); app.innerHTML = shell(); renderContent();
  if (active?.view) app.querySelector<HTMLElement>(`[data-view="${active.view}"]`)?.focus();
}
function titlePackagingKey(item:Title){return item.preferenceKey??item.id;}
function currentPackaging(item:Title){
  const library=currentLibrary();
  return settings.titlePackaging[titlePackagingKey(item)]??settings.libraryPackaging[library?.preferenceKey??library?.id??item.libraryPreferenceKey??'']??settings.packagingDefault;
}
function detailMarkup(selected:Title):string{
  return detailView(selected, state.season, state.pose.angle, state.pose.open, state.staticView, settings.launchMode, settings.overrides[selected.id], state.wrapTitle === selected.id ? state.wrapUrl || undefined : undefined,{backEnd:settings.backEnd,spineEnd:settings.spineEnd},publicTextureUrl(shelfArtwork.get(selected.id)?.textures.front),item=>canBrowseTitle(item,libraries),settings.posterBackground,
      connectedDetails?{editions:connectedDetails.editions,edition:connectedEdition,resume:connectedDetails.item.resume,playback:connected.session?.playback}:undefined,settings.backdropQuality,settings.caseMaterial,currentPackaging(selected),settings.titlePackaging[titlePackagingKey(selected)]);
}

function detailTemplate(item:Title):DocumentFragment{
  const template=document.createElement('template');
  template.innerHTML=detailMarkup(item);
  return template.content;
}

function patchConnectedMetadata(item:Title):void{
  const markup=detailTemplate(item);
  const active=document.activeElement;
  const selector=active?.matches('[data-catalog-launch]')?'[data-catalog-launch]':
    active?.matches('[data-native-item]')?'[data-native-item]':null;
  for(const part of ['.detail-info','.detail-lower']){
    const current=app.querySelector(part);
    const next=markup.querySelector(part);
    if(!next||!current)continue;
    for(const name of ['.detail-more','.detail-synopsis']){
      if(current.querySelector(name+'[open]'))next.querySelector(name)?.setAttribute('open','');
    }
    current.replaceWith(next);
  }
  if(selector)app.querySelector<HTMLElement>(selector)?.focus({preventScroll:true});
}

function patchConnectedCase(item:Title):void{
  const next=detailTemplate(item).querySelector<HTMLElement>('.viewer-stage');
  const stage=app.querySelector<HTMLElement>('.viewer-stage');
  const shell=next?.querySelector<HTMLElement>('.viewer-case');
  if(!stage||!next||!shell)return;
  for(const prop of ['--case-width','--case-height','--case-depth','--wrap-url']){
    const value=next.style.getPropertyValue(prop);
    if(value)stage.style.setProperty(prop,value);
    else stage.style.removeProperty(prop);
  }
  const current=stage.querySelector<HTMLElement>('.viewer-case');
  if(!current)return;
  current.className=shell.className;
  if(shell.dataset.packaging)current.dataset.packaging=shell.dataset.packaging;
  // Keep unchanged image nodes mounted. Reparenting a no-store texture can fetch it again
  // and leave a decoded face blank during an unrelated metadata update.
  for(const selector of ['.viewer-cover .cover-art','.viewer-back .back-art','.viewer-spine','.disc','.lid-liner']){
    const existing=current.querySelector<HTMLElement>(selector);
    const replacement=shell.querySelector<HTMLElement>(selector);
    if(!existing||!replacement)continue;
    const sources=(container:HTMLElement)=>[...container.querySelectorAll('img')].map(img=>[img.className,img.getAttribute('src'),img.srcset]);
    if(JSON.stringify(sources(existing))!==JSON.stringify(sources(replacement))){
      existing.replaceWith(replacement);
      continue;
    }
    for(const text of ['.back-copy','.booklet-print']){
      const from=existing.querySelector(text),to=replacement.querySelector(text);
      if(from&&to&&from.innerHTML!==to.innerHTML)from.replaceWith(to);
    }
  }
  const caseTop=current.querySelector('.case-top');
  const label=shell.querySelector('.case-top')?.textContent;
  if(caseTop&&label!==undefined)caseTop.textContent=label;
}

function refreshArtworkStatus():void{
  const review=app.querySelector<HTMLElement>('[data-artwork-review]');
  if(!review||!state.selected)return;
  const message=review.querySelector('[data-artwork-note]');
  if(message)message.textContent=artworkStatus||(connected.session?.coverArtwork?'Waiting for selected artwork.':
    connected.session?.coverArtworkState==='server-mismatch'?'This Jellyfin server does not match the configured Cover Engine.':'Delegated Cover Engine is not configured.');
  const button=review.querySelector<HTMLButtonElement>('[data-artwork-refresh]');
  if(button)button.disabled=!connected.session?.coverArtwork;
  const manifest=getArtwork(state.selected);
  for(const row of review.querySelectorAll<HTMLElement>('[data-surface-state]')){
    const surface=row.dataset.surfaceState as 'front'|'spine'|'back'|'disc'|'insert';
    const position={front:'.viewer-cover [data-approved-front]',spine:'.viewer-spine-art',back:'.authentic-back',disc:'.authentic-disc',insert:'.viewer-case [data-insert-art]'}[surface];
    const image=app.querySelector<HTMLImageElement>(position);
    const ref=manifest?.textures[surface];
    const revision=/[?&]v=([a-f0-9]{10})/.exec(ref?.url??'')?.[1];
    const loaded=ref&&image?.getAttribute('src')===ref.url&&image.complete&&image.naturalWidth>0;
    row.textContent=ref?(loaded?'Approved':'Selected')+(revision?' · '+revision:''):'Fallback';
  }
  if(diagnostics)refreshDiagnostics();
}

window.addEventListener('focus',()=>{
  if(!connected.session?.coverArtwork)return;
  if(state.selected&&!detailArtworkRequest&&Date.now()-lastArtworkCheck>=3500)void loadDetailArtwork(state.selected);
  else if(!state.selected)protectedShelves.refresh();
});

async function upgradeCasePoster(item:Title,poster:string|undefined,signal:AbortSignal):Promise<void>{
  const front=app.querySelector<HTMLImageElement>('.viewer-cover .authentic-front');
  if(!front||front.getBoundingClientRect().width*devicePixelRatio<=320||front.currentSrc.includes('/cover/'))return;
  const source=mediaThumbnail(poster,640);
  if(!source||poster===item.poster||signal.aborted)return;
  const image=new Image();
  image.className='authentic-front';image.alt='';image.draggable=false;image.decoding='async';
  const cancel=()=>image.removeAttribute('src');
  signal.addEventListener('abort',cancel,{once:true});
  image.src=source;
  try{
    await image.decode();
    const current=app.querySelector('.viewer-cover .authentic-front');
    if(!signal.aborted&&state.selected===item.id&&current===front){
      item.viewerPoster=source;
      front.replaceWith(image);
      decoratePoster(image);
    }
  }catch{/* The shelf poster stays visible. */}
  finally{signal.removeEventListener('abort',cancel);}
}

async function paintConnectedBackdrop(item:Title,signal:AbortSignal):Promise<void>{
  const background=app.querySelector('.detail-background');
  if(settings.backdropQuality==='off')return;
  for(const source of mediaBackdrops(item,undefined,settings.posterBackground,settings.backdropQuality).filter(url=>url!==item.poster)){
    if(!background||!background.isConnected||signal.aborted)return;
    if(background.querySelector('img')?.getAttribute('src')===source)return;
    const image=new Image();
    image.alt='';image.draggable=false;image.decoding='async';
    const cancel=()=>image.removeAttribute('src');
    signal.addEventListener('abort',cancel,{once:true});
    image.src=source;
    try{
      await image.decode();
      if(!signal.aborted&&background.isConnected&&state.selected===item.id)background.replaceChildren(image);
      return;
    }catch{/* Keep the existing poster and try the next authorized backdrop. */}
    finally{signal.removeEventListener('abort',cancel);}
  }
}

function syncNavigationViews():void{
  const views=app.querySelector<HTMLElement>('[data-nav-views]');
  if(!views)return;
  views.hidden=Boolean(state.selected)||state.section==='settings'||Boolean(launchOverlay)||connected.expired;
  for(const button of views.querySelectorAll<HTMLButtonElement>('[data-view]'))button.setAttribute('aria-pressed',String(button.dataset.view===state.view));
  const select=views.querySelector<HTMLSelectElement>('select');
  if(select)select.value=state.view;
}

function changeView(view:View):void{
  if(view===state.view)return;
  const oldY=window.scrollY;
  const scrollers=[...app.querySelectorAll<HTMLElement>('#content .shelf-track')];
  const positions=scrollers.map(track=>track.scrollLeft);
  const cards=[...app.querySelectorAll<HTMLElement>('#content .browse-target[data-focus-key]')];
  const clearance=app.querySelector('.site-header')?.getBoundingClientRect().bottom??0;
  const anchor=cards.find(card=>card.dataset.focusKey===state.focusedKey&&card.getBoundingClientRect().bottom>clearance&&
    card.getBoundingClientRect().top<innerHeight)??cards.find(card=>{
      const rect=card.getBoundingClientRect();
      return rect.height>0&&rect.bottom>clearance&&rect.top<innerHeight&&rect.right>0&&rect.left<innerWidth;
    });
  const key=anchor?.dataset.focusKey;
  const relativeTop=anchor?.getBoundingClientRect().top??0;
  if(key)state.focusedKey=key;
  state.view=view;
  if(connected.indexed&&connected.genreOverview&&connected.controls.group==='genre'){
    const oldSize=connected.genrePreviewSize;
    syncBrowseSettings();
    if(oldSize!==connected.genrePreviewSize)connected.load(connected.scope,false);
  }
  renderContent();
  app.querySelectorAll<HTMLElement>('#content .shelf-track').forEach((track,index)=>track.scrollTo({left:positions[index]??0,behavior:'instant'}));
  const replacement=key?findBrowseTarget(key):null;
  if(oldY>0&&replacement)window.scrollBy({top:replacement.getBoundingClientRect().top-relativeTop,behavior:'instant'});
  else window.scrollTo({top:oldY,behavior:'instant'});
  const track=replacement?.closest<HTMLElement>('.shelf-track');
  if(track&&replacement){
    const rect=replacement.getBoundingClientRect(), bounds=track.getBoundingClientRect();
    if(rect.left<bounds.left||rect.right>bounds.right)track.scrollBy({left:rect.left-bounds.left,behavior:'instant'});
  }
  const target=app.querySelector<HTMLElement>(`[data-nav-views] [data-view="${view}"]`);
  if(target?.getClientRects().length)target.focus({preventScroll:true});
  announce(`${view} view`);
}

function renderContent(): void {
  syncNavigationViews();
  spinePreview.close();
  const content = app.querySelector<HTMLDivElement>('#content')!;
  caseMotion?.destroy();
  caseMotion = undefined;
  const selected = connected.engaged ? connectedDetails?.item.media : titles.find(item => item.id === state.selected);
  if (!selected && savedBrowse && state.section!=='settings') {
    content.replaceChildren(savedBrowse);
    savedBrowse=undefined;
    layoutShelves();
    observeConnectedGenres();
  if(app.querySelector('[data-poster-preparation]'))void updatePosterPreparation();
    return;
  }
  if(!selected)features.clear();
  content.innerHTML = selected ? detailMarkup(selected)
    : state.section === 'settings' ? `<main id="main" class="polish-settings"><header class="settings-title"><h1>Settings</h1></header>
      ${settingsNavigation(state.settingsCategory)}
      <div class="settings-main"><h2>${escapeHtml(state.settingsCategory)}</h2>
      ${state.settingsCategory==='Account & server'?connectionView(connected.session,connected.expired,localStorage.getItem(rememberedServerKey)??''):refinementSettings(state.settingsCategory,state.homeOrder,settings.preset)}
      ${state.settingsCategory==='Browsing'&&connected.session?`<label class="settings-card"><input type="checkbox" data-category-artwork ${settings.customCategoryArtwork?'checked':''}> Use Jellyfin library artwork on Home</label>`: ''}
      ${state.settingsCategory==='Advanced'?`<section class="settings-card diagnostic-card"><h3>Developer diagnostics</h3>
        <label><input type="checkbox" data-diagnostics ${diagnostics?'checked':''}> Collect timing and cache metrics</label>
        ${diagnostics?'<div class="catalog-actions"><button data-diagnostics-refresh>Refresh</button><button data-diagnostics-export>Download JSON</button></div><pre data-diagnostics-output></pre>':''}</section>`: ''}
      ${state.settingsCategory==='Browsing'?`<label class="settings-card">Case density<select data-case-density>${[["compact","Compact"],["comfortable","Comfortable"],["large","Large"]].map(([id,label])=>`<option value="${id}" ${settings.caseDensity===id?'selected':''}>${label}</option>`).join('')}</select></label>` :''}
      ${kappaSettings(state.settingsCategory)}
      ${betaSettings(state.settingsCategory,settings,configuredServerName,connected.engaged)}
      ${settingsView(settings.material,settings.light,settings.accent || getComputedStyle(app).getPropertyValue('--accent').trim(),settings.caseSize,settings.density,settings.animation,settings.launchMode,state.staticView,settings.overrides,state.wrapTitle,settings.mode,{backEnd:settings.backEnd,spineEnd:settings.spineEnd},state.settingsCategory)}</div>
      </main>`
    : connected.engaged?connectedMarkup():browseView({features,relatedFrom:titles.find(item=>item.id===relatedFrom),section:state.section,view:state.view,query:state.query,favorites:state.favorite,watched:state.watched,overrides:settings.overrides,focusedKey:state.focusedKey,collectionId:state.collectionId,homeOrder:state.homeOrder,libraries,library:currentLibrary(),prefs:currentPrefs(),draft:demoDraft,panel:state.libraryPanel,wallLimit:state.wallLimit,wallStart:state.wallStart,genreShelves:demoGenres,capacity:wallCapacity,allGenres:settings.allGenres,genreOverrides:settings.genreOverrides,artwork:new Map([...shelfArtwork].map(([id,manifest])=>[id,manifest.authenticity||'Unverified']))});
  if (selected) {
    const stage = content.querySelector<HTMLElement>('.beta-tabletop')!;
    const rotator = stage.querySelector<HTMLElement>('.viewer-rotator')!;
    caseMotion = new CaseMotion(stage,rotator,state.pose,()=>({
      enabled:settings.autoRotate&&settings.animation>0&&!turnWaiting&&!launchOverlay&&!booklet, staticView:state.staticView, seconds:settings.revolution, autoOpen:settings.autoOpen
    }));
    app.querySelectorAll('[data-favorite],[data-menu-action=favorite]').forEach(button=>button.setAttribute('aria-pressed',String(state.favorite.has(selected.id))));
    app.querySelectorAll('[data-watched],[data-menu-action=watched]').forEach(button=>button.setAttribute('aria-pressed',String(state.watched.has(selected.id))));
    if(connectedDetails)renderEpisodePager();
  }
  mountLibraryPanel();
  if(selected)navigationMetrics.mark('detailShell');
  else if(content.querySelector('.media-card'))navigationMetrics.mark('shelves');
  if(diagnostics)refreshDiagnostics();
  const overrideTitle = app.querySelector<HTMLSelectElement>('[data-override-title]');
  if (overrideTitle) overrideTitle.value = state.overrideTitle;
  const overrideFormat = app.querySelector<HTMLSelectElement>('[data-override-format]');
  if (overrideFormat) overrideFormat.value = settings.overrides[state.overrideTitle] || 'auto';
  layoutShelves();
  observeConnectedGenres();
}

function refreshBrowseArtwork():void {
  if(state.libraryPanel||connected.engaged)return;
  const focusKey=(document.activeElement as HTMLElement)?.dataset.focusKey;
  const previewKey=spinePreview.focusKey;
  const scrollers=[...app.querySelectorAll<HTMLElement>('#content .shelf-track')].map(track=>track.scrollLeft);
  const top=window.scrollY;
  renderContent();
  app.querySelectorAll<HTMLElement>('#content .shelf-track').forEach((track,index)=>track.scrollTo({left:scrollers[index]??0,behavior:'instant'}));
  window.scrollTo({top,behavior:'instant'});
  if(focusKey)findBrowseTarget(focusKey)?.focus({preventScroll:true});
  if(previewKey){
    const preview=findBrowseTarget(previewKey);
    if(preview)spinePreview.show(preview,0);
  }
}

function findBrowseTarget(key:string):HTMLElement|null {
  return app.querySelector<HTMLElement>(`[data-focus-key="${CSS.escape(key)}"]`);
}

function connectedRowFit():number {
  const prefs=currentPrefs();
  if(prefs.view==='showcase')return 24;
  const width=window.innerWidth;
  const scale=Number(app.style.getPropertyValue('--case-scale'))||1;
  const room=app.querySelector<HTMLElement>('.room-wall');
  const style=room?getComputedStyle(room):undefined;
  const usable=room&&style?room.clientWidth-(parseFloat(style.paddingLeft)||0)-(parseFloat(style.paddingRight)||0):
    width-2*Math.min(width*.042,62);
  const grouped=connected.controls.group==='genre';
  const face=prefs.view==='spine'?clamp(width*.076,91,121,121)*scale:
    grouped?Math.min(clamp(width*.116,105,160,160)*scale,
      Math.max(clamp(width*.085,100,128,128)*scale,(innerHeight-240)/4.23-36)):clamp(width*.081,95,132,132)*scale;
  const item=prefs.view==='spine'?39.2*scale:face;
  const shelf=room?.querySelector<HTMLElement>(`.catalog-genre-slot .shelf-track.view-${prefs.view}`);
  const currentMode=shelf?.closest('[data-theta-library]')?.getAttribute('data-theta-library');
  const card=shelf?.firstElementChild;
  const niche=shelf?.parentElement;
  if(shelf&&card&&niche&&currentMode===(grouped?'genre':'az')){
    const trackStyle=getComputedStyle(shelf), nicheStyle=getComputedStyle(niche);
    const inner=niche.clientWidth-(parseFloat(nicheStyle.paddingInlineStart)||0)-(parseFloat(nicheStyle.paddingInlineEnd)||0);
    return shelfCapacity(inner-shelfInsets(shelf),parseFloat(getComputedStyle(card).width),parseFloat(trackStyle.columnGap)||0,prefs.casesPerShelf||Infinity);
  }
  return shelfCapacity(usable-29-face*.08,item,prefs.view==='spine'?3:14,prefs.casesPerShelf||Infinity);
}
window.addEventListener('resize',()=>{
  cancelAnimationFrame(catalogFitFrame);
  catalogFitFrame=requestAnimationFrame(()=>{
    const catalog=app.querySelector<HTMLElement>('[data-theta-library]');
    if(catalog&&Number(catalog.dataset.rowSize)!==connectedRowFit()){
      const oldSize=connected.genrePreviewSize;
      syncBrowseSettings();
      if(connected.page?.genres&&connected.genrePreviewSize>oldSize)connected.load(connected.scope,false);
      else updateConnected();
    }
  });
},{passive:true});

function layoutShelves(): void {
  const started=navigationMetrics.enabledNow?performance.now():0;
  const content = app.querySelector<HTMLElement>('#content');
  if (!content) return;
  const header = app.querySelector<HTMLElement>('.site-header');
  const rootStyle = document.documentElement.style;
  const clearance = `${(header?.offsetHeight ?? 0) + 4}px`;
  if(rootStyle.getPropertyValue('--header-clearance')!==clearance)rootStyle.setProperty('--header-clearance',clearance);
  const wall = content.querySelector<HTMLElement>('.wall-track');
  const card = wall?.querySelector<HTMLElement>('.media-card');
  if (wall && card) {
    const wallTop=wall.getBoundingClientRect().top+window.scrollY;
    const roomy=window.innerWidth>=1000 && window.innerHeight>=680;
    const compactWall=wall.childElementCount<=6&&!wall.closest('.wall-shelf')?.nextElementSibling;
    const fitted=(window.innerHeight-wallTop-18)/3-55;
    const target=settings.caseDensity==='compact'?fitted-20:settings.caseDensity==='large'?fitted+24:fitted;
    const faceWidth=roomy?Math.max(compactWall?160:settings.caseDensity==='large'?126:100,Math.min(450,Math.floor(target/caseDisplayRatio))):undefined;
    const dimension=faceWidth?`${faceWidth}px`:'';
    if(app.style.getPropertyValue('--fitted-wall-face')!==dimension)app.style.setProperty('--fitted-wall-face',dimension);
    const gap = parseFloat(getComputedStyle(wall).columnGap) || 0;
    const width=parseFloat(getComputedStyle(card).width)||card.offsetWidth;
    if(!width||!wall.clientWidth)return;
    const capacity = shelfCapacity(wall.clientWidth-shelfInsets(wall),width,gap,currentPrefs().casesPerShelf||Infinity);
    if (capacity !== wallCapacity) {
      const collectionWall=wall.closest<HTMLElement>('.collection-wall')!;
      const active=document.activeElement as HTMLElement|null;
      const restoreFocus=active?.matches('.media-card')&&collectionWall.contains(active);
      const y=window.scrollY;
      wallCapacity=capacity;
      spinePreview.close();
      reflowWall(collectionWall,capacity,state.wallStart);
      if(restoreFocus)active?.focus({preventScroll:true});
      window.scrollTo({top:y,behavior:'instant'});
    }
  }
  sizeHorizontalShelves(content);
  if(connected.engaged)shelfPosters.observe(content,settings.imageQuality==='balanced'&&settings.preset==='performance'?'small':settings.imageQuality,settings.backgroundPrefetch);
  protectedShelves.observe(content,Boolean(connected.session?.coverArtwork)&&state.section!=='settings',state.view==='spine'?192:connectedShelfSize());
  if(started)navigationMetrics.duration('layout',performance.now()-started);
  if(diagnostics&&state.section!=='settings'&&!state.selected)lastBrowseCases=content.querySelectorAll('.media-card').length;
}

let layoutFrame = 0;
const appResize = new ResizeObserver(() => {
  cancelAnimationFrame(layoutFrame);
  layoutFrame = requestAnimationFrame(layoutShelves);
});
appResize.observe(app);

let pointerCase: HTMLElement | undefined;
let pointerClearanceFrame = 0;
function clearPointerLift(): void {
  pointerCase?.style.removeProperty('--pointer-clearance');
  pointerCase=undefined;
}
function updatePointerLift(): void {
  if (!pointerCase?.isConnected) { clearPointerLift(); return; }
  const face=pointerCase.querySelector<HTMLElement>('.case-shell');
  const header=app.querySelector<HTMLElement>('.site-header');
  if(!face||!header)return;
  const restingTop=pointerCase.getBoundingClientRect().top;
  const raisedTop=restingTop-13-face.offsetHeight*.043;
  const clearance=Math.max(0,Math.min(34,header.getBoundingClientRect().bottom+9-raisedTop));
  if(clearance)pointerCase.style.setProperty('--pointer-clearance',`${clearance}px`);
  else pointerCase.style.removeProperty('--pointer-clearance');
}
app.addEventListener('pointerover',event=>{
  if(event.pointerType!=='mouse')return;
  const card=(event.target as Element).closest<HTMLElement>('.room-wall .media-card');
  if(!card||card===pointerCase||card.closest('.view-spine'))return;
  clearPointerLift();
  pointerCase=card;
  updatePointerLift();
});
app.addEventListener('pointerout',event=>{
  if(pointerCase?.contains(event.target as Node)&&!pointerCase.contains(event.relatedTarget as Node|null))clearPointerLift();
});
window.addEventListener('scroll',()=>{
  if(!pointerCase||pointerClearanceFrame)return;
  pointerClearanceFrame=requestAnimationFrame(()=>{
    pointerClearanceFrame=0;
    updatePointerLift();
  });
},{passive:true});

function announce(message: string): void { const region = app.querySelector('#announcer'); if (region) region.textContent = message; }
function exitInspection(): void {
  app.querySelector<HTMLButtonElement>('[data-open-case]')?.focus({preventScroll:true});
}

function toggleCase(): void {
  caseMotion?.toggle();
  if (!state.pose.open && !app.querySelector('.case-interaction:focus-visible')) caseMotion?.resume();
}

function selectSeason(number: number): void {
  const item = connectedDetails?.item.media??titles.find(entry=>entry.id===state.selected);
  const list = app.querySelector<HTMLElement>('.episode-list');
  if (!item?.seasons?.some(season=>season.number===number) || !list || number===state.season) return;
  state.season=number;
  for (const card of app.querySelectorAll<HTMLElement>('[data-season-card]')) {
    const selected=Number(card.dataset.seasonCard)===number;
    card.classList.toggle('active',selected);
    card.setAttribute('aria-pressed',String(selected));
  }
  const select=app.querySelector<HTMLSelectElement>('[data-season]');
  if (select) select.value=String(number);
  list.innerHTML=episodeRows(item,number);
  list.setAttribute('aria-label',`Season ${number} episodes`);
  const season=item.seasons.find(entry=>entry.number===number)!;
  currentSeasonArtworkId && clearArtwork(currentSeasonArtworkId);
  currentSeasonArtworkId=undefined;
  seasonArtworkRequest?.abort();
  paintSeason(item,season);
  if(item.connected)void loadConnectedEpisodes(season.id);
  else requestSeasonArtwork(item,season);
  announce(`Season ${number} selected.`);
}

function requestSeasonArtwork(item:Title, season?:Season):void {
  if(season?.id){
    const id=season.id;
    const request=new AbortController();
    seasonArtworkRequest=request;
    void artworkClient.getManifest(id,settings.preset==='performance'?640:1280,request.signal).then(manifest=>{
      if(manifest.availability==='ready')return decodedManifest(manifest,undefined,request.signal);
    }).then(manifest=>{
      if(!manifest||request.signal.aborted||state.selected!==item.id||state.season!==season.number)return;
      currentSeasonArtworkId=id;
      setArtwork(id,manifest);
      paintSeason(item,season);
    }).catch(()=>{/* Artwork and booklet retain their fallbacks. */});
  }
}

function paintSeason(item:Title,season:Season):void {
  const liner=app.querySelector('.lid-liner');
  if(liner)liner.innerHTML=caseInsert(item,season.number,false,displayFormat(item,settings.overrides[item.id]));
  const stage=app.querySelector<HTMLElement>('.viewer-stage');
  const surfaces=caseArt(item,season);
  const front=stage?.querySelector('.viewer-cover .cover-art');
  if(front && !stage?.querySelector('.has-wrap'))front.outerHTML=cover(item,surfaces.front);
  if(stage){
    const physical=stage.querySelector('.viewer-case');
    physical?.classList.toggle('has-authentic',Boolean(surfaces.front));
    for(const kind of ['spine','back','interior'] as const){
      const url=surfaces[kind];
      if(url)stage.style.setProperty(`--auth-${kind}-url`,`url('${url}')`);
      else stage.style.removeProperty(`--auth-${kind}-url`);
      physical?.classList.toggle(`has-auth-${kind}`,Boolean(url));
    }
    const spine=stage.querySelector('.viewer-spine');
    if(spine)spine.textContent=surfaces.spine?'':item.name;
    const back=stage.querySelector('.back-art');
    back?.querySelector('.authentic-back')?.remove();
    if(surfaces.back)back?.insertAdjacentHTML('beforeend',`<img draggable="false" class="authentic-back" src="${escapeHtml(surfaces.back)}" alt=""/>`);
    const disc=stage.querySelector('.disc');
    if(disc)disc.innerHTML=surfaces.disc?`<img draggable="false" class="authentic-disc" src="${escapeHtml(surfaces.disc)}" alt=""/>`:'<small>Unprinted disc</small>';
  }
}

function restoreShelves(): void {
  app.querySelectorAll<HTMLElement>('.shelf-track').forEach((track,index)=>{
    track.scrollTo({left:shelfPositions[index] ?? 0,behavior:'instant'});
  });
}

function leaveCase(): void {
  releaseCaseTurn();
  connectedRequest?.abort();episodeRequest?.abort();connectedDetails=undefined;connectedEdition=undefined;episodeNext=null;
  closeBooklet();
  supplementRequest?.abort();
  cancelLaunch();
  detailArtworkRequest?.abort();
  seasonArtworkRequest?.abort();
  if(currentSeasonArtworkId)clearArtwork(currentSeasonArtworkId);
  currentSeasonArtworkId=undefined;
  if (state.selected) {
    const shelf = shelfArtwork.get(state.selected);
    if (shelf) setArtwork(state.selected,shelf);
    else clearArtwork(state.selected);
  }
  state.selected=null;
  caseMotion?.destroy();
  caseMotion=undefined;
  state.pose=initialPose();
}
function openTitle(id: string): void {
  if(connected.engaged){void openConnectedTitle(id);return;}
  const item=titles.find(entry=>entry.id===id&&canBrowseTitle(entry,libraries));
  if(!item)return;
  if (!state.selected) {
    state.scrollY = window.scrollY;
    shelfPositions = [...app.querySelectorAll<HTMLElement>('.shelf-track')].map(track=>track.scrollLeft);
    savedBrowse=app.querySelector<HTMLElement>('#content .immersive-home') ?? undefined;
    demoGenres.pause();
    savedBrowse?.remove();
  }
  leaveCase();
  const season=item.seasons?.[0];
  state.selected = id; state.season = season?.number??1; state.searchOpen=false;
  history.pushState({id}, '', `#${id}`); render(); window.scrollTo(0,0);
  app.querySelector<HTMLElement>('.back-link')?.focus({preventScroll:true});
  void loadDetailArtwork(id);
  requestSeasonArtwork(item,season);
}
function goHome(restore = true): void {
  leaveCase();
  history.pushState({}, '', location.pathname + location.search); render(); if (restore) restoreShelves(); window.scrollTo({top:restore ? state.scrollY : 0,behavior:'instant'});
  if (restore && state.focusedKey) app.querySelector<HTMLElement>(`[data-focus-key="${CSS.escape(state.focusedKey)}"]`)?.focus({preventScroll:true});
}
let booklet:HTMLDialogElement|undefined;
let bookletTrigger:HTMLElement|undefined;
function closeBooklet():boolean {
  if(!booklet)return false;
  booklet.close();
  booklet.remove();
  booklet=undefined;
  bookletTrigger?.focus({preventScroll:true});
  bookletTrigger=undefined;
  caseMotion?.refresh();
  return true;
}
function openBooklet(button:HTMLElement):void {
  const item=connectedDetails?.item.media??titles.find(entry=>entry.id===state.selected);
  if(!item||booklet)return;
  booklet=document.createElement('dialog');
  booklet.className='booklet-dialog';
  booklet.setAttribute('aria-label',`${item.name} printed insert`);
  booklet.innerHTML=`<header><h2>Printed insert</h2><button data-close-booklet autofocus>Close</button></header>${caseInsert(item,state.season,true,displayFormat(item,settings.overrides[item.id]))}`;
  bookletTrigger=button;
  booklet.addEventListener('cancel',event=>{event.preventDefault();closeBooklet();});
  app.append(booklet);
  booklet.showModal();
  caseMotion?.refresh();
}
function cancelLaunch(): void {
  const wasOpen=Boolean(launchOverlay);
  window.clearTimeout(launchTimer);
  launchArtworkRequest?.abort();
  launchArtworkRequest=undefined;
  launchOverlay?.close();
  launchOverlay?.remove();
  launchOverlay = undefined;
  activeLaunch = undefined;
  if(wasOpen){syncNavigationViews();caseMotion?.refresh();}
}

function launchFor(item:Title, request:PlaybackRequest, resume=false, season?:Season, nativeId?:string):void {
  cancelLaunch();
  spinePreview.close();
  // A player adapter can prepare this exact item and position while the sequence runs.
  announce(`Preparing ${request.title}. ${nativeId?'Opening in Jellyfin.':'Simulated playback.'}`);
  const result=()=>{
    if(nativeId){window.location.assign('/catalog-api/open/'+encodeURIComponent(nativeId));return;}
    if (!resume) {showToast('Demo preview — Jellyfin playback is not connected yet.');return;}
    const seconds=Math.floor(request.positionMs/1000);
    const position=`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
    showToast(`Simulated resume · ${request.title} · ${position}`);
  };
  const mode=motionQuery.matches || state.staticView || settings.animation===0 ? 'off' : settings.launchMode;
  if (mode==='off') {result();return;}
  const override=settings.overrides[item.id];
  const still=season?.episodes.find(episode=>request.episodeId?episode.id===request.episodeId:episode.title===request.title)?.still;
  const dialog=discLaunch(item,request.title,mode,season,override,still,Boolean(nativeId));
  const previousFocus=document.activeElement as HTMLElement;
  const focusKey=previousFocus.dataset.focusKey;
  const action=previousFocus.matches('[data-launch]')?'[data-launch]':
    previousFocus.dataset.episode!==undefined?`[data-episode="${CSS.escape(previousFocus.dataset.episode)}"]`:null;
  const finish=()=>{
    cancelLaunch();
    const restored=previousFocus.isConnected?previousFocus:focusKey?findBrowseTarget(focusKey):action?app.querySelector<HTMLElement>(action):null;
    restored?.focus({preventScroll:true});
    result();
  };
  const cancel=()=>{cancelLaunch();previousFocus.focus({preventScroll:true});};
  activeLaunch=nativeId?cancel:finish;
  launchOverlay=dialog;
  syncNavigationViews();
  caseMotion?.refresh();
  dialog.addEventListener('cancel',event=>{event.preventDefault();if(nativeId)cancel();else finish();},{once:true});
  dialog.querySelector('[data-native-cancel]')?.addEventListener('click',cancel,{once:true});
  dialog.querySelector('[data-skip]')?.addEventListener('click',finish,{once:true});
  const preparation=new AbortController();
  launchArtworkRequest=preparation;
  const load=async()=>{
    let manifest=getArtwork(item.id);
    if(!manifest?.textures.disc&&nativeId&&connected.session?.coverArtwork){
      manifest=await artworkClient.getConnectedManifest(item.id,640,preparation.signal,artworkClient.edition(item.id),false).catch(()=>undefined);
    }else if(season?.id&&!manifest){
      manifest=await artworkClient.getManifest(season.id,shelfSize(),preparation.signal).catch(()=>undefined);
    }
    if(preparation.signal.aborted)return;
    if(manifest)paintLaunchArtwork(dialog,item,season,override,manifest,still);
    return Promise.allSettled([...dialog.querySelectorAll('img')].map(image=>{image.loading='eager';return image.decode();}));
  };
  const start=()=>{
    if(launchOverlay!==dialog||preparation.signal.aborted)return;
    window.clearTimeout(launchTimer);
    preparation.abort();
    for(const image of dialog.querySelectorAll('img')){
      if(!image.complete||!image.naturalWidth)image.remove();
    }
    app.append(dialog);
    try { dialog.showModal(); }
    catch { finish(); return; }
    const shown=performance.now();
    dialog.querySelector('.launch-moving-disc')?.addEventListener('animationend',event=>{
      if((event as AnimationEvent).animationName==='zeta-disc'&&launchOverlay===dialog&&performance.now()-shown>=launchDuration[mode]-60)finish();
    });
    launchTimer=window.setTimeout(finish,launchDuration[mode]);
  };
  // The dialog stays detached until its image sources are decoded or the preparation budget expires.
  launchTimer=window.setTimeout(start,1150);
  void load().then(start,start);
}
function launch(episodeIndex?:number):void {
  const item=titles.find(entry=>entry.id===state.selected);
  if(!item)return;
  const season=item.seasons?.find(entry=>entry.number===state.season);
  const resume=episodeIndex===undefined?resumeEntry(item):undefined;
  if(resume){launchFor(item,resume.request,true,resume.season);return;}
  const episode=episodeIndex===undefined
    ? season?.episodes.find(entry=>!entry.watched)??season?.episodes[0]
    : season?.episodes[episodeIndex];
  if(episodeIndex!==undefined&&!episode)return;
  const request=episode ? {title:episode.title,itemId:item.id,episodeId:episode.id,positionMs:episode.positionMs??0}
    : {title:item.name,itemId:item.id,positionMs:0};
  launchFor(item,request,false,season);
}

function activateMedia(button:HTMLElement):void {
  if(button.dataset.focusKey&&!state.selected)state.focusedKey=button.dataset.focusKey;
  if(connected.engaged){if(connectedAction(button))return;if(button.dataset.open)openTitle(button.dataset.open);return;}
  const item=titles.find(entry=>entry.id===(button.dataset.resume ?? button.dataset.open));
  if (!item || !canBrowseTitle(item,libraries)) return;
  if (button.hasAttribute('data-resume')) {
    const resume=resumeEntry(item);
    if(resume)launchFor(item,resume.request,true,resume.season);
  } else openTitle(item.id);
}

function toggleSearch(open:boolean,restore=true):void {
  state.searchOpen=open;
  const button=app.querySelector<HTMLButtonElement>('[data-search]');
  button?.setAttribute('aria-expanded',String(open));
  if(open){revealNavigation();toggleProfile(false);searchOverlay.open();}
  else searchOverlay.close(restore);
}

function openRelatedLibrary():void{
  const id=state.selected;
  if(!id)return;
  savedBrowse=undefined;
  leaveCase();
  relatedFrom=id;
  connectedRail='';collectionName='';
  Object.assign(state,{section:'home',libraryId:null,collectionId:null,query:'',focusedKey:null,libraryPanel:null,wallStart:0,wallLimit:48});
  history.pushState({},'',location.pathname);
  render();
  if(connected.engaged)loadConnected();
  window.scrollTo(0,0);
  app.querySelector<HTMLElement>('#main h1')?.focus({preventScroll:true});
}

function viewSearch(query:string):void{
  const value=query.trim().slice(0,150);
  if(!value)return;
  toggleSearch(false,false);
  savedBrowse=undefined;
  leaveCase();
  connectedRail='';collectionName='';relatedFrom=undefined;
  Object.assign(state,{query:value,section:'home',libraryId:null,collectionId:null,focusedKey:null,menuOpen:false,
    libraryPanel:null,wallStart:0,wallLimit:48});
  const url=new URL(location.href);
  url.hash='';
  url.searchParams.set('q',value);
  history.pushState({},'',url);
  if(connected.engaged)loadConnected();
  else renderContent();
  window.scrollTo(0,0);
  app.querySelector<HTMLElement>('#main h1')?.focus({preventScroll:true});
}

function toggleProfile(open:boolean,restoreFocus=false):void {
  state.menuOpen=open;
  const menu=app.querySelector<HTMLElement>('#profile-menu');
  const button=app.querySelector<HTMLButtonElement>('[data-more]');
  if(menu)menu.hidden=!open;
  button?.setAttribute('aria-expanded',String(open));
  if(open)menu?.querySelector('button')?.focus();
  else if(restoreFocus)button?.focus({preventScroll:true});
}

function dismissHeader():boolean {
  if(state.searchOpen){toggleSearch(false);return true;}
  if(state.menuOpen){toggleProfile(false,true);return true;}
  return false;
}

function moveCast(active:HTMLElement,direction:Direction):boolean {
  const row=active.closest<HTMLElement>('[data-cast-track]');
  if (!row || (direction!=='left'&&direction!=='right')) return false;
  const cards=[...row.querySelectorAll<HTMLElement>('[data-cast-person]')];
  const current=cards.indexOf(active);
  const card=cards[current<0?0:current+(direction==='right'?1:-1)];
  if(card){card.focus({preventScroll:true});card.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});}
  return true;
}

function chooseSection(section:Section,libraryId?:string):void {
  if(section!=='settings')navigationMetrics.begin('library');
  if(state.searchOpen)toggleSearch(false,false);
  const library=libraries.find(entry=>libraryId?entry.id===libraryId:entry.kind===section);
  if(libraryId&&!library)return;
  if(connected.engaged&&state.libraryId&&!state.selected){
    categoryPosition={library:state.libraryId,top:window.scrollY,focus:state.focusedKey};
  }
  restoreCategory=library&&categoryPosition?.library===library.id?categoryPosition:undefined;
  if(!library&&['movies','series','collections','live'].includes(section)&&!connected.engaged)return;
  savedBrowse=undefined;
  leaveCase();
  connectedRail='';collectionName='';relatedFrom=undefined;
  state.section=library?.kind??section;
  state.libraryId=library?.id??null;
  state.query='';state.collectionId=null;state.focusedKey=restoreCategory?.focus??null;state.menuOpen=false;state.searchOpen=false;
  state.libraryPanel=null;state.wallStart=0;state.wallLimit=48;
  const url=new URL(location.href);
  url.searchParams.delete('q');url.hash='';
  history.pushState({},'',url);
  if(connected.engaged&&section!=='settings'){
    applySettings();
    app.innerHTML=shell();
    window.scrollTo(0,0);
    loadConnected();
  }else{
    render();
    window.scrollTo(0,0);
  }
}
function pageDemoWall(forward:boolean,restore?:()=>void):void{
  const focusIndex=forward?state.wallLimit:Math.max(0,state.wallStart-48);
  state.wallLimit+=forward?48:-48;
  state.wallStart=Math.max(0,state.wallLimit-144);
  renderContent();
  if(restore){restore();return;}
  const next=app.querySelectorAll<HTMLElement>('.wall-track .browse-target')[focusIndex-state.wallStart];
  if(next)focusTarget(next);
}

function holdWallPosition():()=>void{
  const anchor=[...app.querySelectorAll<HTMLElement>('.wall-track > :first-child,[data-catalog-row] .media-card:first-child')].find(card=>{
    const rect=card.getBoundingClientRect();
    return rect.bottom>85&&rect.top<innerHeight;
  });
  const key=anchor?.dataset.focusKey;
  const top=anchor?.getBoundingClientRect().top;
  return ()=>{
    const slot=key?.slice(0,key.lastIndexOf(':'));
    const section=slot&&app.querySelector<HTMLElement>(`[data-catalog-row="${CSS.escape(slot)}"]`);
    if(section)connected.ensureGenre(section);
    const card=key&&findBrowseTarget(key);
    if(card&&top!==undefined)window.scrollBy({top:card.getBoundingClientRect().top-top,behavior:'instant'});
  };
}

let wallScrollIntent=0;
let wallScrollY=scrollY;
let wallScrollFrame=0;
window.addEventListener('wheel',event=>{
  if(Math.abs(event.deltaY)>Math.abs(event.deltaX))wallScrollIntent=performance.now()+750;
},{passive:true});
window.addEventListener('touchmove',()=>{wallScrollIntent=performance.now()+1300;},{passive:true});
window.addEventListener('scroll',()=>{
  const previous=wallScrollY;
  wallScrollY=scrollY;
  if(performance.now()>wallScrollIntent||wallScrollFrame||previous===scrollY||state.selected)return;
  const forward=scrollY>previous;
  wallScrollFrame=requestAnimationFrame(()=>{
    wallScrollFrame=0;
    const edge=app.querySelector<HTMLElement>(forward?'[data-load-more],[data-page-edge="next"]':'[data-wall-previous],[data-page-edge="previous"]');
    if(!edge||!app.querySelector('.wall-track'))return;
    const threshold=edge.getBoundingClientRect().top;
    if(forward?threshold>innerHeight+120:threshold<0||threshold>innerHeight*.65)return;
    if(connected.engaged)return;
    wallScrollIntent=0;
    pageDemoWall(forward,holdWallPosition());
  });
},{passive:true});

app.addEventListener('click', event => {
  const target = event.target as HTMLElement;
  const button = target.closest<HTMLElement>('button');
  if (!button) { if (target.closest('.viewer-mount')) caseMotion?.activate(); return; }
  if(button.dataset.searchSuggestion){const id=button.dataset.searchSuggestion;toggleSearch(false,false);openTitle(id);return;}
  if(connectedAction(button))return;
  if (button.dataset.library) {
    chooseSection('home',button.dataset.library);
    app.querySelector<HTMLElement>(`[data-library="${CSS.escape(button.dataset.library)}"][aria-current="page"]`)?.focus({preventScroll:true});
    return;
  }
  if (button.hasAttribute('data-live-guide')) {
    const guide=app.querySelector<HTMLDetailsElement>('.live-guide');
    if(guide){guide.open=!guide.open;guide.querySelector('summary')?.focus();}
    return;
  }
  if (button.dataset.open || button.dataset.resume) { activateMedia(button); return; }
  if (button.dataset.collection) { savedBrowse=undefined; state.section='collections'; state.collectionId=button.dataset.collection; state.focusedKey=null; state.wallStart=0;state.wallLimit=48;render(); window.scrollTo(0,0); return; }
  if (button.dataset.channel) { announce('Live TV is mock data in this prototype.'); showToast('Mock channel — live playback is not connected.'); return; }
  if (button.hasAttribute('data-more')) { if(state.searchOpen)toggleSearch(false);toggleProfile(!state.menuOpen,true);return; }
  if (button.dataset.account) { toggleProfile(false,true);showToast(`${button.dataset.account} requires a connected Jellyfin account.`);return; }
  if (button.dataset.section) {
    const section=button.dataset.section as Section;
    if(button.hasAttribute('data-profile'))state.settingsCategory='Account & server';
    else if(button.closest('#profile-menu')&&section==='settings')state.settingsCategory='Browsing';
    chooseSection(section);
    app.querySelector<HTMLElement>(`[data-section="${section}"]`)?.focus({preventScroll:true});
    return;
  }
  if(button.hasAttribute('data-export-preferences')){exportPreferences();return;}
  if(button.hasAttribute('data-import-preferences')){app.querySelector<HTMLInputElement>('[data-preferences-file]')?.click();return;}
  if(button.hasAttribute('data-reset-settings')){
    const dialog=document.createElement('dialog');
    dialog.className='library-panel reset-panel';
    dialog.setAttribute('aria-label','Reset RetroFin preferences');
    dialog.innerHTML='<header><h2>Reset RetroFin preferences?</h2></header><div class="library-panel-content"><p>This restores local display, browsing and Home preferences.</p><form method="dialog"><button autofocus>Cancel</button> <button value="reset">Reset preferences</button></form></div>';
    app.append(dialog);dialog.showModal();
    dialog.addEventListener('close',()=>{
      if(dialog.returnValue==='reset'){
        for(const key of Object.keys(localStorage)){
          if(['retrofin:settings','retrofin:view',homeKey].includes(key)||key.startsWith('retrofin:page-size:'))localStorage.removeItem(key);
        }
        location.reload();
        return;
      }else {dialog.remove();button.focus();}
    },{once:true});
    return;
  }
  if (button.dataset.settingsCategory) { state.settingsCategory=button.dataset.settingsCategory as SettingsCategory; if(state.searchOpen)toggleSearch(false,false); renderControlChange(); return; }
  const homeSection=button.dataset.homeMove??button.dataset.homeRemove??button.dataset.homeAdd;
  if(homeSection && Object.hasOwn(homeSectionLabels,homeSection)){
    const section=homeSection as HomeSection;
    const index=state.homeOrder.indexOf(section);
    if(button.dataset.homeMove){
      const next=index+(button.dataset.direction==='up'?-1:1);
      if(index<0||next<0||next>=state.homeOrder.length)return;
      [state.homeOrder[index],state.homeOrder[next]]=[state.homeOrder[next],state.homeOrder[index]];
    }else if(button.dataset.homeRemove&&index>=0)state.homeOrder.splice(index,1);
    else if(button.dataset.homeAdd&&index<0)state.homeOrder.push(section);
    saveHome();renderContent();
    const selector=button.dataset.homeMove?'data-home-move':button.dataset.homeRemove?'data-home-add':'data-home-remove';
    app.querySelector<HTMLElement>(`[${selector}="${section}"]:not(:disabled), [data-home-reset]`)?.focus({preventScroll:true});
    return;
  }
  if(button.hasAttribute('data-home-reset')){state.homeOrder=[...homeSectionOrder];saveHome();renderContent();app.querySelector<HTMLElement>('[data-home-reset]')?.focus();return;}
  if(button.dataset.featureStep){features.step(button,Number(button.dataset.featureStep));return;}
  const featureOffset=button.closest<HTMLElement>('[data-feature-position]')?.dataset.featurePosition;
  if(featureOffset&&featureOffset!=='0'&&features.step(button,Number(featureOffset)))return;
  if(button.hasAttribute('data-edit-category')||button.dataset.settingsLibrary){
    const library=(connected.session?.libraries??demoLibraries).find(entry=>entry.id===(button.dataset.settingsLibrary??state.libraryId??state.section));
    if(!library)return;
    closeLibraryPanel();
    const opener=button.dataset.settingsLibrary?`[data-settings-library="${CSS.escape(library.id)}"]`:'[data-library-panel="more"]';
    const returnFocus=()=>app.querySelector<HTMLElement>(opener)?.focus({preventScroll:true});
    const dialog=categoryEditor(library,()=>{
      libraries=accessibleLibraries(customizeLibraries(connected.session?.libraries??demoLibraries));
      render();
      returnFocus();
    });
    dialog.addEventListener('close',()=>{
      dialog.remove();
      returnFocus();
    },{once:true});
    app.append(dialog);
    dialog.showModal();
    return;
  }
  if(button.dataset.primaryGenre||button.hasAttribute('data-genre-overview')){
    state.focusedKey=null;
    if(button.dataset.primaryGenre){
      primaryGenreLabel=button.dataset.genreLabel??'';
      connected.enterPrimaryGenre(button.dataset.primaryGenre);
    }else connected.showGenres();
    window.scrollTo(0,0);
    app.querySelector<HTMLElement>('#main h1')?.focus({preventScroll:true});
    return;
  }
  if(button.dataset.catalogOrganization){
    const group=button.dataset.catalogOrganization==='genre'?'genre':'';
    if(connected.controls.group!==group||connected.controls.primary){
      state.focusedKey=null;
      navigationMetrics.begin('library');
      if(group)connected.showGenres();
      else connected.apply({...connected.controls,primary:'',group,sort:'name',direction:'asc'});
      window.scrollTo(0,0);
    }
    return;
  }
  if(button.hasAttribute('data-toggle-az')){
    if(connected.engaged){
      connected.apply({...connected.controls,group:connected.controls.group==='genre'?'':'genre',sort:'name',direction:'asc'});
      app.querySelector<HTMLElement>('[data-toggle-az]')?.focus({preventScroll:true});
    }else{
      const prefs=currentPrefs();
      prefs.groupBy=prefs.groupBy==='none'?'genre':'none';prefs.sortBy='name';prefs.descending=false;
      saveSettings();state.wallStart=0;state.wallLimit=48;renderControlChange('[data-toggle-az]');
    }
    window.scrollTo(0,0);
    return;
  }
  if(button.hasAttribute('data-apply-filters')){
    const draft=catalogDraft, local=demoDraft;
    state.libraryPanel=null;
    catalogDraft=demoDraft=undefined;
    if(connected.engaged&&draft)connected.apply(draft);
    else if(local){Object.assign(currentPrefs(),local);updateLibrary();}
    app.querySelector<HTMLElement>('[data-library-panel="filters"]')?.focus({preventScroll:true});
    window.scrollTo(0,0);
    return;
  }
  if(button.hasAttribute('data-reset-filter-draft')){
    if(catalogDraft)catalogDraft={...defaultControls(),group:catalogDraft.group};
    if(demoDraft)demoDraft={...demoDraft,filters:{},descending:false,sortBy:'name',genre:'',groupValue:'',alpha:''};
    renderControlChange('[data-reset-filter-draft]');
    return;
  }
  if(button.dataset.libraryPanel){
    state.libraryPanel=button.dataset.libraryPanel as LibraryPanel;
    if(state.libraryPanel==='filters'){
      if(connected.engaged){
        catalogDraft={...connected.controls};
        connected.loadFacets();
      } else demoDraft=structuredClone(currentPrefs());
    }
    renderContent();
    return;
  }
  if(button.matches('[data-close-library],[data-cancel-filters]')){closeLibraryPanel();return;}
  if (button.dataset.groupValue) { const prefs=currentPrefs();prefs.sortBy=settings.defaultSort;prefs.descending=false;prefs.groupValue=button.dataset.groupValue;updateLibrary();window.scrollTo(0,0);return; }
  if (button.hasAttribute('data-clear-alpha')) { currentPrefs().alpha='';updateLibrary();return; }
  if (button.hasAttribute('data-clear-group')) { currentPrefs().groupValue='';updateLibrary();return; }
  if (button.hasAttribute('data-clear-genre')) { currentPrefs().genre='';updateLibrary();return; }
  if (button.hasAttribute('data-reset-filters')) { currentPrefs().filters={};currentPrefs().genre='';currentPrefs().groupValue='';currentPrefs().alpha='';updateLibrary();return; }
  if (button.dataset.removeFilter) { const key=button.dataset.removeFilter as FilterKey;currentPrefs().filters[key]=(currentPrefs().filters[key]||[]).filter(value=>value!==button.dataset.filterValue);updateLibrary();return; }
  if (button.hasAttribute('data-sort-order')) { currentPrefs().descending=!currentPrefs().descending;updateLibrary();return; }
  if(button.hasAttribute('data-load-more')||button.hasAttribute('data-wall-previous')){
    pageDemoWall(button.hasAttribute('data-load-more'));
    return;
  }
  if (button.dataset.alpha) { currentPrefs().alpha=button.dataset.alpha;updateLibrary();window.scrollTo(0,0);return; }
  if (button.hasAttribute('data-play-all')||button.hasAttribute('data-shuffle')) { showToast('Playback is simulated in this demo.');return; }
  if (button.hasAttribute('data-home')) { chooseSection('home'); return; }
  if (button.hasAttribute('data-back')) { goHome(); return; }
  if(button.hasAttribute('data-related-view-all')){openRelatedLibrary();return;}
  if(button.hasAttribute('data-diagnostics-refresh')){refreshDiagnostics();return;}
  if(button.hasAttribute('data-diagnostics-export')){exportDiagnostics();return;}
  if (button.hasAttribute('data-search')) {
    if(!state.searchOpen)button.focus({preventScroll:true});
    toggleSearch(!state.searchOpen);
    return;
  }
  if (button.hasAttribute('data-surprise')) { if(connected.engaged)return;state.menuOpen=false;const available=titles.filter(item=>canBrowseTitle(item,libraries));if(available.length)openTitle(available[Math.floor(Math.random()*available.length)].id); return; }
  if (validView(button.dataset.view??null)) { changeView(button.dataset.view as View); return; }
  if(button.hasAttribute('data-artwork-refresh')){if(state.selected)void loadDetailArtwork(state.selected);return;}
  if(button.matches('[data-menu-action],[data-menu-native],[data-menu-season],[data-menu-episode]')){
    const menu=button.closest<HTMLDetailsElement>('.media-menu');
    menu?.querySelector('summary')?.focus({preventScroll:true});
    if(menu)menu.open=false;
    if(button.dataset.menuNative)openNative(button.dataset.menuNative);
    else if(button.dataset.menuSeason)selectSeason(Number(button.dataset.menuSeason));
    else if(button.dataset.menuEpisode)launch(Number(button.dataset.menuEpisode));
    else{
      const action=button.dataset.menuAction??'';
      if(['catalog-launch','launch','trailer','favorite','watched'].includes(action))
        app.querySelector<HTMLButtonElement>(`.detail-actions [data-${action}]`)?.click();
    }
    return;
  }
  if(button.matches('[data-show-media-info],[data-show-case-art]')){
    const details=app.querySelector<HTMLDetailsElement>('.detail-more');
    if(details){
      details.open=true;
      const art=details.querySelector<HTMLDetailsElement>('[data-artwork-review],.artwork-source');
      if(button.hasAttribute('data-show-case-art')&&art){art.open=true;art.querySelector('summary')?.focus();}
      else details.querySelector('summary')?.focus();
    }
    button.closest('details.media-menu')?.removeAttribute('open');
    return;
  }
  if(button.hasAttribute('data-booklet')){openBooklet(button);return;}
  if(button.hasAttribute('data-close-booklet')){closeBooklet();return;}
  if(button.dataset.caseTilt!==undefined){caseMotion?.tilt(Number(button.dataset.caseTilt));return;}
  if (button.hasAttribute('data-open-case')) { toggleCase(); return; }
  if (button.dataset.seasonCard) { selectSeason(Number(button.dataset.seasonCard)); return; }
  if (button.hasAttribute('data-launch')) { launch(); return; }
  if (button.hasAttribute('data-trailer')) { showToast('Trailer is simulated in this fictional demo.'); return; }
  if (button.hasAttribute('data-favorite') || button.hasAttribute('data-watched')) { savedBrowse=undefined; const set = button.hasAttribute('data-favorite') ? state.favorite : state.watched; const id = state.selected!; if (set.has(id)) set.delete(id); else set.add(id); app.querySelectorAll(set===state.favorite?'[data-favorite],[data-menu-action=favorite]':'[data-watched],[data-menu-action=watched]').forEach(control=>control.setAttribute('aria-pressed',String(set.has(id)))); announce(`${set === state.favorite ? 'Favorite' : 'Watched'} ${set.has(id) ? 'added' : 'removed'}`); return; }
  if (button.hasAttribute('data-episode')) launch(Number(button.dataset.episode));
});
function showToast(message: string): void { const toast=document.createElement('div'); toast.className='toast'; toast.setAttribute('role','status'); toast.textContent=message; app.append(toast); window.setTimeout(()=>toast.remove(),3200); }
function focusTarget(target: HTMLElement): void {
  if(!state.selected)state.focusedKey=target.dataset.focusKey || null;
  target.focus({preventScroll:true});
  if(connected.engaged){shelfPosters.focus(target);scheduleDetailHint(target);}
  const track=target.closest<HTMLElement>('.shelf-track:not(.feature-track)');
  if(track) {
    const start=track.firstElementChild instanceof HTMLElement ? track.firstElementChild.offsetLeft : 0;
    const left=target.offsetLeft-start;
    const right=left+target.offsetWidth;
    if(left<track.scrollLeft || right>track.scrollLeft+track.clientWidth-shelfInsets(track)+1) track.scrollTo({left,behavior:motionQuery.matches||settings.instantFocus?'instant':'smooth'});
    track.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
  } else target.scrollIntoView({block:'nearest',inline:'nearest',behavior:motionQuery.matches||settings.instantFocus?'instant':'smooth'});
  spinePreview.show(target);
}
let previousScroll=window.scrollY;
function revealNavigation():void{
  app.querySelector('.site-header[data-receded]')?.removeAttribute('data-receded');
}
window.addEventListener('scroll',()=>{
  const y=window.scrollY;
  const delta=y-previousScroll;
  if(Math.abs(delta)<4)return;
  previousScroll=y;
  const header=app.querySelector<HTMLElement>('.site-header');
  if(!header)return;
  if(y<80||delta<0||state.searchOpen||state.menuOpen||header.contains(document.activeElement))revealNavigation();
  else if(y>innerHeight*.4)header.dataset.receded='';
},{passive:true});
app.addEventListener('pointermove',event=>{if(event.clientY<16)revealNavigation();},{passive:true});
app.addEventListener('focusin',event=>{if((event.target as HTMLElement).closest('.site-header'))revealNavigation();});
function moveFocus(direction: Direction): void {
  revealNavigation();
  const active = document.activeElement as HTMLElement;
  if(active && moveCast(active,direction))return;
  const current = active?.closest<HTMLElement>('.browse-row .browse-target');
  if (!current) {
    moveControlFocus(direction,active);
    return;
  }
  const row = current.closest<HTMLElement>('.browse-row')!;
  const rowCards = [...row.querySelectorAll<HTMLElement>('.browse-target')];
  if (direction==='left'||direction==='right') {
    if(features.step(current,direction==='right'?1:-1))return;
    if(connected.engaged&&state.view==='showcase'&&direction==='right'&&connected.controls.group!=='genre'){
      void connected.extend(true,holdWallPosition());
      return;
    }
    const target = rowCards[rowCards.indexOf(current)+(direction==='left'?-1:1)];
    if(target)focusTarget(target);
    return;
  }
  const rows = [...app.querySelectorAll<HTMLElement>('.browse-row')];
  const adjacent = rows[rows.indexOf(row)+(direction==='up'?-1:1)];
  if(!adjacent) {
    if(direction==='up'&&state.selected)moveControlFocus(direction,current);
    else if(direction==='up'&&state.wallStart>0&&!connected.engaged)pageDemoWall(false);
    else if(connected.indexed){
      const pager=app.querySelector<HTMLElement>(`[data-pagination="${direction==='up'?'top':'bottom'}"]`);
      (pager?.querySelector<HTMLElement>('[aria-current="page"]:enabled')??app.querySelector<HTMLElement>('#main h1'))?.focus();
    }
    else if(direction==='up'&&connected.engaged&&connected.start>0)void connected.extend(false,holdWallPosition());
    else if(direction==='up') (row.querySelector<HTMLElement>('.shelf-actions .view-all, .shelf-actions button') ?? app.querySelector<HTMLElement>('.top-nav [aria-current="page"], .top-nav [data-section="home"]'))?.focus();
    else if(connected.engaged)void connected.extend(true,holdWallPosition());
    else if(app.querySelector('[data-load-more]'))pageDemoWall(true);
    return;
  }
  if(adjacent.dataset.localGenre)demoGenres.ensure(adjacent);
  if(adjacent.dataset.catalogRow){connected.ensureGenre(adjacent);layoutShelves();}
  const candidates = [current,...adjacent.querySelectorAll<HTMLElement>('.browse-target')];
  const items = candidates.map(target=>{
    const bounds = target.getBoundingClientRect();
    return {id:target.dataset.focusKey!,row:Number(target.closest<HTMLElement>('.browse-row')!.dataset.row),x:bounds.left+bounds.width/2};
  });
  const next = nextFocus(items,current.dataset.focusKey!,direction);
  const target = candidates.find(item=>item.dataset.focusKey===next);
  if(target) focusTarget(target);
}

function moveControlFocus(direction: Direction, active: HTMLElement): void {
  if (!active || active === document.body) {
    app.querySelector<HTMLElement>('.top-nav [aria-current="page"], .top-nav button')?.focus();
    return;
  }
  const from = active.getBoundingClientRect();
  const horizontal = direction==='left'||direction==='right';
  const sign = direction==='left'||direction==='up' ? -1 : 1;
  const origin = {x:from.left+from.width/2,y:from.top+from.height/2};
  const scope=active.closest('dialog[open]')??app;
  const candidates = [...scope.querySelectorAll<HTMLElement>(
    'button:not(:disabled), input:not(:disabled), select:not(:disabled), .browse-target[tabindex="0"], .case-interaction, [data-cast-track], summary, a[href]'
  )].filter(node=>node!==active&&(!node.classList.contains('browse-target')||node.tabIndex===0));
  let best: HTMLElement | undefined;
  let distance = Infinity;
  for(const target of candidates) {
    const box=target.getBoundingClientRect();
    if(!box.width||!box.height) continue;
    const x=box.left+box.width/2-origin.x;
    const y=box.top+box.height/2-origin.y;
    const axis=sign*(horizontal?x:y);
    if(axis<4) continue;
    const score=axis+3*Math.abs(horizontal?y:x);
    if(score<distance) {best=target;distance=score;}
  }
  if(best?.classList.contains('browse-target')) focusTarget(best);
  else best?.focus();
}
app.addEventListener('focusin',event=>{
  const card=(event.target as HTMLElement).closest<HTMLElement>('.browse-target');
  if(card) {
    if(!state.selected)state.focusedKey=card.dataset.focusKey||null;
    protectedShelves.focus();
    const previous=app.querySelector<HTMLElement>('.browse-target[tabindex="0"]');
    if(previous && previous!==card) previous.tabIndex=-1;
    card.tabIndex=0;
  }
});
app.addEventListener('input', event => {
  const input = event.target as HTMLInputElement;
  if(input.matches('#library-search')){searchOverlay.change();return;}
  if (input.matches('[data-library-filter]')) { const key=input.dataset.libraryFilter as FilterKey;const prefs=demoDraft??currentPrefs();const set=new Set(prefs.filters[key]||[]);if(input.checked)set.add(input.value);else set.delete(input.value);prefs.filters[key]=[...set];if(!demoDraft)updateLibrary();return; }
  if (input.matches('[data-static]')) { settings.staticView=input.checked;state.staticView=motionQuery.matches||settings.staticView;saveSettings(); caseMotion?.refresh(); return; }
  if (input.matches('[data-setting]')) { const key = input.dataset.setting as 'light'|'accent'|'caseSize'|'density'|'animation'; (settings as Record<string,unknown>)[key] = key === 'accent' ? input.value : Number(input.value); input.parentElement?.querySelector('output')?.replaceChildren(document.createTextNode(`${input.value}%`)); applySettings(); layoutShelves(); saveSettings(); }
});
app.addEventListener('change', event => {
  const control = event.target as HTMLSelectElement;
  if(control.matches('[data-catalog-edition]')&&connectedDetails&&state.selected){
    const value=control.value;
    if(value&&!connectedDetails.editions?.some(edition=>edition.id===value))return;
    connectedEdition=value||undefined;
    artworkClient.selectEdition(state.selected,connectedEdition);
    history.replaceState({...history.state,artworkEdition:{id:state.selected,edition:connectedEdition}},'');
    protectedShelves.refresh(state.selected);
    clearArtwork(state.selected);
    artworkStatus='';
    renderContent();
    void loadRelated(state.selected);
    refreshArtworkStatus();
    app.querySelector<HTMLElement>('[data-catalog-edition]')?.focus({preventScroll:true});
    void loadDetailArtwork(state.selected);
    return;
  }
  if(control.hasAttribute('data-nav-view')&&validView(control.value)){changeView(control.value as View);return;}
  if(control.dataset.catalogControl){const key=control.dataset.catalogControl as keyof CatalogControls;
    if(catalogDraft)catalogDraft[key]=control.value;
    else connected.change(key,control.value);return;}
  if(control.matches('[data-genre-jump]')){
    const target=app.querySelector<HTMLElement>(`[data-genre-anchor="${CSS.escape(control.value)}"]`);
    if(target){
      connected.ensureGenre(target);
      target.scrollIntoView({block:'start'});
      target.querySelector<HTMLElement>('.browse-target')?.focus({preventScroll:true});
    }
    control.value='';
    return;
  }
  if(control.matches('[data-packaging-default],[data-library-packaging],[data-title-packaging]')){
    const value=packagingPreference(control.value);
    if(control.hasAttribute('data-packaging-default'))settings.packagingDefault=value;
    else{
      const title=connectedDetails?.item.media??titles.find(item=>item.id===state.selected);
      const key=control.dataset.libraryPackaging??(title?titlePackagingKey(title):'');
      if(key){
        const map=control.hasAttribute('data-library-packaging')?settings.libraryPackaging:settings.titlePackaging;
        if(value==='auto')delete map[key];else map[key]=value;
      }
      if(title&&state.selected&&control.hasAttribute('data-title-packaging'))patchConnectedCase(title);
    }
    saveSettings();return;
  }
  if(control.matches('[data-kappa-setting]')){changeKappaSetting(control);return;}
  if(control.matches('[data-poster-budget]')){void updatePosterPreparation('limit',Number(control.value));return;}
  if(control.matches('[data-preferences-file]')&&control instanceof HTMLInputElement){void importPreferences(control.files?.[0]);return;}
  if(control.matches('[data-catalog-page-size]')){
    state.focusedKey=null;
    connected.setPageSize(catalogPageSize(control.value));
    window.scrollTo(0,0);
    return;
  }
  if(control.matches('[data-index-jump]')){
    const page=Number(control.value);
    if(Number.isInteger(page)&&page>=1){
      state.focusedKey=null;
      connected.jump((page-1)*connected.pageSize);
      window.scrollTo(0,0);
    }
    return;
  }
  if (control.matches('[data-beta-theme]')) {
    settings.theme=themePreference(control.value);
    applySettings();
    const accent=app.querySelector<HTMLInputElement>('[data-setting="accent"]');
    if(accent && !settings.accent)accent.value=getComputedStyle(app).getPropertyValue('--accent').trim();
    layoutShelves(); saveSettings(); return;
  }
  if (control.matches('[data-beta-brand]')) { settings.brand=control.value; saveSettings(); render(); app.querySelector<HTMLElement>('[data-beta-brand]')?.focus(); return; }
  if (control.matches('[data-beta-rotate]')) { settings.autoRotate=(control as unknown as HTMLInputElement).checked; saveSettings(); return; }
  if (control.matches('[data-beta-open],[data-hover-lift],[data-instant-focus],[data-poster-background]')){
    const checked=(control as unknown as HTMLInputElement).checked;
    if(control.matches('[data-beta-open]'))settings.autoOpen=checked;
    if(control.matches('[data-hover-lift]'))settings.hoverLift=checked;
    if(control.matches('[data-instant-focus]'))settings.instantFocus=checked;
    if(control.matches('[data-poster-background]'))settings.posterBackground=checked;
    saveSettings();applySettings();return;
  }
  if(control.matches('[data-default-view]')&&validView(control.value)){settings.defaultView=control.value;state.view=control.value;localStorage.removeItem('retrofin:view');saveSettings();return;}
  if(control.matches('[data-default-sort]')&&Object.hasOwn(sortNames,control.value)){settings.defaultSort=control.value as SortBy;saveSettings();return;}
  if (control.matches('[data-beta-revolution]')) { settings.revolution=clamp(Number(control.value),6,30,12); control.value=String(settings.revolution); saveSettings(); return; }
  if (control.matches('[data-beta-genres]')) { settings.allGenres=(control as unknown as HTMLInputElement).checked; saveSettings(); return; }
  if (control.dataset.betaGenre) {
    if(control.value) settings.genreOverrides[control.dataset.betaGenre]=control.value;
    else delete settings.genreOverrides[control.dataset.betaGenre];
    saveSettings(); return;
  }
  if(control.matches('[data-diagnostics]')&&control instanceof HTMLInputElement){void updateDiagnostics(control.checked);return;}
  if(control.matches('[data-category-artwork]')&&control instanceof HTMLInputElement){
    settings.customCategoryArtwork=control.checked;
    saveSettings();
    return;
  }
  if(control.matches('[data-case-density]')&&['compact','comfortable','large'].includes(control.value)){
    settings.caseDensity=control.value;saveSettings();applySettings();layoutShelves();return;
  }
  if (control.matches('[data-performance-preset]')) { settings.preset=control.value as Preset;void loadLocalReference();void loadShelfArtwork();settings.animation=settings.preset==='performance'?55:100;saveSettings();applySettings();renderContent();return; }
  if(control.matches('[data-filter-letter]')&&demoDraft){demoDraft.alpha=control.value;return;}
  if(control.matches('[data-demo-filter-direction]')&&demoDraft){demoDraft.descending=control.value==='desc';return;}
  if (control.matches('[data-library-sort]')) { (demoDraft??currentPrefs()).sortBy=control.value as LibraryPrefs['sortBy'];if(!demoDraft)updateLibrary();return; }
  if (control.matches('[data-library-group]')) { currentPrefs().groupBy=control.value as LibraryPrefs['groupBy'];currentPrefs().genre='';currentPrefs().groupValue='';currentPrefs().alpha='';updateLibrary();return; }
  if (control.matches('[data-shelf-capacity]')) { currentPrefs().casesPerShelf=Number(control.value);updateLibrary();return; }
  if (control.matches('[data-season]')) { selectSeason(Number(control.value)); return; }
  if (control.matches('[data-settings-select]')) {
    state.settingsCategory=control.value as SettingsCategory;
    renderContent();
    app.querySelector<HTMLSelectElement>('[data-settings-select]')?.focus();
    return;
  }
  if (control.matches('[data-setting="material"]')) { settings.material = control.value; applySettings(); layoutShelves(); saveSettings(); }
  if (control.matches('[data-launch-mode]')) { settings.launchMode = launchPreference(control.value); saveSettings(); }
  if (control.matches('[data-override-title]')) { state.overrideTitle = control.value; const format = app.querySelector<HTMLSelectElement>('[data-override-format]'); if (format) format.value = settings.overrides[state.overrideTitle] || 'auto'; }
  if (control.matches('[data-override-format]') && state.overrideTitle) { if (control.value === 'auto') delete settings.overrides[state.overrideTitle]; else settings.overrides[state.overrideTitle] = control.value as Format; saveSettings(); announce('Case override saved.'); }
  if (control.matches('[data-wrap-title]')) { state.wrapTitle = control.value || null; }
  if (control.matches('[data-presentation-mode]')) { settings.mode=control.value; saveSettings(); applySettings(); announce(`${settings.mode==='tenfoot'?'10-Foot':'Desktop'} mode selected.`); }
  if (control.matches('[data-crop]')) { const key=control.dataset.crop as 'backEnd'|'spineEnd'; settings[key]=clamp(Number(control.value),key==='backEnd'?30:32,key==='backEnd'?60:70,key==='backEnd'?47.36:52.64); if(settings.spineEnd<=settings.backEnd+2)settings.spineEnd=settings.backEnd+2; saveSettings(); control.value=String(settings[key]); announce('Full-wrap crop updated.'); }
  if (control.matches('[data-wrap-file]')) { const file = (event.target as HTMLInputElement).files?.[0]; if (!file || !state.wrapTitle) { announce('Choose a title and image first.'); return; } if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 20_000_000) { announce('Choose a PNG, JPEG or WebP image under 20 MB.'); return; } if (state.wrapUrl) URL.revokeObjectURL(state.wrapUrl); state.wrapUrl = URL.createObjectURL(file); announce('Local wrap loaded. Open the selected title to inspect it.'); }
});
app.addEventListener('submit',event=>{
  const target=event.target as HTMLElement;
  if(target.matches('[data-catalog-connect]')){
    event.preventDefault();void connectFromForm(target as HTMLFormElement);return;
  }
  if(!target.matches('#header-search'))return;
  event.preventDefault();
  viewSearch(searchOverlay.query);
});
app.addEventListener('focusout',event=>{
  if(state.menuOpen&&(event.target as Element).closest('#profile-menu')&&
    event.relatedTarget instanceof Element&&!event.relatedTarget.closest('.menu-wrap'))toggleProfile(false);
});
document.addEventListener('pointerdown',event=>{
  if(state.searchOpen&&event.target instanceof Element&&!event.target.closest('#header-search,[data-search]'))toggleSearch(false,false);
  if(state.menuOpen&&!(event.target as Element).closest('.menu-wrap'))toggleProfile(false);
});
app.addEventListener('keydown', event => {
  const target=event.target as HTMLElement;
  const back=event.key==='Escape'||event.key==='BrowserBack'||event.key==='GoBack';
  if(back&&target.closest('details.media-menu[open]')){
    const menu=target.closest('details.media-menu[open]')!;
    menu.removeAttribute('open');menu.querySelector('summary')?.focus();event.preventDefault();return;
  }
  if(back&&target.closest('dialog.category-editor[open]')){event.preventDefault();target.closest<HTMLDialogElement>('dialog')?.close();return;}
  if(back && activeLaunch){event.preventDefault();activeLaunch();return;}
  if(back && (closeBooklet()||closeLibraryPanel()||dismissHeader()||spinePreview.close())){event.preventDefault();return;}
  if(state.searchOpen&&searchOverlay.move(event))return;
  if(target.matches('input, textarea, select,[contenteditable=true]')) return;
  if(target.closest('#profile-menu') && ['ArrowUp','ArrowDown','Home','End'].includes(event.key)) {
    event.preventDefault();
    const items=[...app.querySelectorAll<HTMLElement>('#profile-menu button')];
    const index=items.indexOf(target);
    items[event.key==='Home'?0:event.key==='End'?items.length-1:(index+(event.key==='ArrowUp'?-1:1)+items.length)%items.length]?.focus();
    return;
  }
  if(target.matches('.case-interaction')) {
    if(event.key==='ArrowLeft'||event.key==='ArrowRight') {event.preventDefault();caseMotion?.rotate(event.key==='ArrowLeft'?-15:15);return;}
    if(event.key==='Enter'||event.key===' ') {event.preventDefault();toggleCase();return;}
    if(event.key==='ArrowUp'||event.key==='ArrowDown'){event.preventDefault();caseMotion?.tilt(event.key==='ArrowUp'?-20:20);return;}
    if(event.key==='Home'){event.preventDefault();caseMotion?.tilt(0);return;}
    if(event.key==='Escape'||event.key==='Backspace') {event.preventDefault();exitInspection();return;}
  }
  if((target.matches('button,summary,[data-cast-track],[data-cast-person]')||target.closest('.browse-target')) && ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) {
    event.preventDefault(); moveFocus(event.key.slice(5).toLowerCase() as Direction); return;
  }
  if(target.closest('.browse-target') && ['MediaPlayPause','p','P'].includes(event.key)) {
    event.preventDefault();const card=target.closest<HTMLElement>('[data-open],[data-resume]');if(card?.dataset.resume)activateMedia(card);else if(card?.dataset.open){openTitle(card.dataset.open);launch();}return;
  }
  if(event.key==='Escape'||event.key==='Backspace') {
    if(state.selected){event.preventDefault();goHome();return;}
    if(state.collectionId){event.preventDefault();state.collectionId=null;render();return;}
  }
});
app.addEventListener('pointerover',event=>{
  const card=(event.target as Element).closest<HTMLElement>('.media-card[data-open]');
  if(connected.engaged&&card&&!card.contains(event.relatedTarget as Node|null))scheduleDetailHint(card);
});
app.addEventListener('pointerout',event=>{
  const card=(event.target as Element).closest<HTMLElement>('.media-card[data-open]');
  if(card&&card.dataset.open===detailHint?.id&&!card.contains(event.relatedTarget as Node|null)&&document.activeElement!==card)clearDetailHint();
});
app.addEventListener('focusin',event=>{
  if (!(event.target as HTMLElement).matches('.case-interaction:focus-visible')) return;
  caseMotion?.pause();
});
app.addEventListener('focusout',event=>{
  if (!(event.target as HTMLElement).matches('.case-interaction')) return;
  caseMotion?.resume();
});
app.addEventListener('dragstart',event=>{
  if((event.target as Element).closest('.viewer-mount,.media-card,.spine-preview,.disc-launch'))event.preventDefault();
});
// WebKit can omit the compatibility click after a tap on the 3D case.
app.addEventListener('touchend',event=>{
  const action=(event.target as HTMLElement).closest<HTMLElement>('button[data-open-case],.view-spine .media-card');
  const touch=event.changedTouches[0];
  if(!action||!event.cancelable||event.changedTouches.length!==1||event.touches.length) return;
  if(!action.contains(document.elementFromPoint(touch.clientX,touch.clientY))) return;
  event.preventDefault();
  if(action.hasAttribute('data-open-case'))toggleCase();
  else if(!spinePreview.touch(action))activateMedia(action);
},{passive:false});
app.addEventListener('pointerdown',event=>{if((event.target as HTMLElement).closest('.viewer-mount')) caseMotion?.down(event);});
app.addEventListener('pointermove',event=>caseMotion?.move(event));
app.addEventListener('pointerup',event=>caseMotion?.end(event));
app.addEventListener('pointercancel',event=>caseMotion?.end(event));
window.addEventListener('popstate', () => {
  if(state.searchOpen)toggleSearch(false,false);
  state.menuOpen=false;
  const query=new URLSearchParams(location.search).get('q')?.trim().slice(0,150)??'';
  const changed=query!==state.query;
  if(changed){state.query=query;state.section='home';state.libraryId=null;state.collectionId=null;savedBrowse=undefined;}
  leaveCase();
  const selected=renderLocation();
  if(changed&&connected.session&&!location.hash)loadConnected();
  if(!selected){
    restoreShelves();
    window.scrollTo({top:state.scrollY,behavior:'instant'});
    if(state.focusedKey)app.querySelector<HTMLElement>(`[data-focus-key="${CSS.escape(state.focusedKey)}"]`)?.focus({preventScroll:true});
  }
});
motionQuery.addEventListener('change',event=>{state.staticView=event.matches||settings.staticView;caseMotion?.refresh();if(event.matches)activeLaunch?.();});
let gamepadTimer=0; let previousButtons=new Set<number>();
function pollGamepad(): void {
  const pad=navigator.getGamepads?.().find(Boolean); if(!pad)return;
  const pressed=new Set(pad.buttons.map((button,index)=>button.pressed?index:-1).filter(index=>index>=0));
  for(const index of pressed) if(!previousButtons.has(index)) {
    if(activeLaunch){
      if(index===0)launchOverlay?.querySelector<HTMLElement>('[data-skip]')?.click();
      else if(index===1)activeLaunch();
      continue;
    }
    const direction:Record<number,Direction>={12:'up',13:'down',14:'left',15:'right'};
    if(direction[index]) {
      const active=document.activeElement;
      if(state.searchOpen){
        if(active instanceof HTMLElement&&(index===12||index===13)){
          active.dispatchEvent(new KeyboardEvent('keydown',{key:index===12?'ArrowUp':'ArrowDown',bubbles:true,cancelable:true}));
        }
        continue;
      }
      if (active instanceof HTMLInputElement && active.matches('#library-search')) continue;
      if (active instanceof HTMLElement && active.closest('#profile-menu') && (index===12||index===13)) {
        active.dispatchEvent(new KeyboardEvent('keydown',{key:index===12?'ArrowUp':'ArrowDown',bubbles:true}));
      } else if (active instanceof HTMLSelectElement && (index===14||index===15)) {
        active.selectedIndex=Math.max(0,Math.min(active.options.length-1,active.selectedIndex+(index===14?-1:1)));
        active.dispatchEvent(new Event('change',{bubbles:true}));
      } else if(active?.classList.contains('case-interaction')){
        if(index===14||index===15)caseMotion?.rotate(index===14?-15:15);
        else caseMotion?.tilt(index===12?-20:20);
      }
      else moveFocus(direction[index]);
    } else if(index===0) {
      if(state.searchOpen&&document.activeElement===searchOverlay.input)searchOverlay.input?.form?.requestSubmit();
      else if(document.activeElement instanceof HTMLInputElement && document.activeElement.matches('#library-search'))document.activeElement.form?.requestSubmit();
      else if(document.activeElement?.classList.contains('case-interaction'))toggleCase();
      else (document.activeElement as HTMLElement)?.click();
    }
    else if(index===1){
      const reset=app.querySelector<HTMLDialogElement>('.reset-panel[open]');
      if(reset){reset.close();continue;}
      if(closeBooklet()||closeLibraryPanel()||dismissHeader()||spinePreview.close())continue;
      if(document.activeElement?.classList.contains('case-interaction'))exitInspection();
      else if(state.selected)goHome();
      else if(state.collectionId){state.collectionId=null;render();}
    }
    else if(index===2){const active=document.activeElement as HTMLElement;if(active?.dataset.resume)activateMedia(active);else if(active?.dataset.open){openTitle(active.dataset.open);launch();}}
  }
  previousButtons=pressed;
}
window.addEventListener('gamepadconnected',()=>{if(!gamepadTimer)gamepadTimer=window.setInterval(pollGamepad,120);if(!saved.mode){settings.mode='tenfoot';applySettings();}});
window.addEventListener('gamepaddisconnected',()=>{if(!navigator.getGamepads?.().some(Boolean)){window.clearInterval(gamepadTimer);gamepadTimer=0;previousButtons.clear();}});
function renderLocation():Title|undefined {
  if(connected.engaged){
    state.selected=null;
    render();
    const id=location.hash.slice(1);
    if(connected.session&&/^[a-f0-9-]{36}$/.test(id))void openConnectedTitle(id,false);
    return undefined;
  }
  const selected=titles.find(item=>`#${item.id}`===location.hash&&canBrowseTitle(item,libraries));
  const season=selected?.seasons?.[0];
  state.selected=selected?.id??null;
  state.season=season?.number??1;
  render();
  if(selected){
    void loadDetailArtwork(selected.id);
    requestSeasonArtwork(selected,season);
  }
  return selected;
}
const restoring=localStorage.getItem(connectedHint)==='1';
async function restoreConnection(expected:boolean):Promise<void>{
  if(expected)app.innerHTML='<main id="main"><p class="catalog-notice" role="status">Checking Jellyfin session…</p></main>';
  try{
    const session=await connected.client.session();
    if(syntheticCatalog||connected.engaged)return;
    if(session){
      const hash=location.hash.slice(1);
      const choice=history.state?.artworkEdition;
      activateConnection(session);
      if(/^[a-f0-9-]{36}$/.test(hash)){
        if(choice?.id===hash&&typeof choice.edition==='string')artworkClient.selectEdition(hash,choice.edition);
        void openConnectedTitle(hash);
      }
    }else if(expected){
      connected.engaged=true;
      connected.expired=true;
      expireConnected();
    }else{
      void loadLocalReference();
      void loadShelfArtwork();
    }
  }catch{
    if(expected&&!connected.engaged){
      app.innerHTML='<main id="main"><div class="catalog-notice" role="alert">The Jellyfin session could not be checked. <button data-retry-session>Retry</button></div></main>';
      app.querySelector('[data-retry-session]')?.addEventListener('click',()=>void restoreConnection(true),{once:true});
    }else if(!expected){
      void loadLocalReference();
      void loadShelfArtwork();
    }
  }
}
if(!restoring){
  state.query=new URLSearchParams(location.search).get('q')?.trim().slice(0,150)??'';
  renderLocation();
}
void restoreConnection(restoring);

if(import.meta.env.DEV){
  (window as Window & {__retrofinBenchmark?:{setSyntheticCount:(count:number, grouped?:boolean,genreCount?:number)=>number; setLibraries:(value:LibraryDestination[])=>void}}).__retrofinBenchmark={setSyntheticCount(count:number,grouped=false,genreCount=4){
    syntheticCatalog=true;
    const base=titles[0]!;titles.splice(0,titles.length);
    for(let i=0;i<count;i++)titles.push({...base,id:`synthetic-${i}`,name:`Case ${String(i).padStart(5,'0')}`,year:1980+i%45,genre:genreCount>4?`Genre ${String(i%genreCount).padStart(2,'0')}`:['Drama','Action','Comedy','Mystery'][i%4],genres:i%10===0?['Adventure']:[],progress:undefined});
    state.section='movies';state.libraryId='movies';state.selected=null;state.focusedKey=null;state.wallStart=0;state.wallLimit=48;libraryPrefs.set('movies',{...defaultLibraryPrefs(),groupBy:grouped?'genre':'none'});
    const before=performance.now();render();return performance.now()-before;
  },setLibraries(value){libraries=accessibleLibraries(value);chooseSection('home');}};
}
