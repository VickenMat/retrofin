/// <reference types="vite/client" />
import './styles/main.css';
import './styles/modern.css';
import './styles/immersive.css';
import './styles/refinement.css';
import { titles, type Format, type Title, type View } from './data/media.ts';
import { browseView, type BrowseSection } from './components/browse.ts';
import { nextFocus, type Direction } from './navigation/directional.ts';
import { detailView, escapeHtml, settingsView } from './components/render.ts';
import { visibleFace } from './components/caseGeometry.ts';
import { initialCaseAngle } from './components/caseGeometry.ts';
import { ArtworkClient, decodeTexture, publicTextureUrl } from './artwork/client.ts';
import { getArtwork, setArtwork } from './artwork/state.ts';
import { defaultLibraryPrefs, normalizePrefs, type FilterKey, type LibraryPrefs } from './data/catalog.ts';
import { normalizeHomeOrder, refinementSettings, type Preset, type SettingsCategory } from './components/refinementSettings.ts';
import { homeSectionOrder, type HomeSection } from './data/browse.ts';
import type { ArtworkManifest } from '../cover-engine/manifest.ts';

type Section = BrowseSection | 'settings';
const app = document.querySelector<HTMLDivElement>('#app')!;
const artworkClient = new ArtworkClient();
let detailArtworkRequest: AbortController | null = null;
const localReference: Title = { ...titles[0]!, id:'local-reference', name:'Spectre', kicker:'LOCAL REFERENCE', year:2015, runtime:'2h 28m', rating:'PG-13', genre:'Action', genres:[],tags:['Local reference'],features:[],videoType:'Feature',hdr:'SDR',audioLanguages:[],subtitleLanguages:[], synopsis:'A cryptic message sends James Bond on a trail that reveals a hidden organization.', resolution:undefined, progress:undefined };
app.addEventListener('load',event=>{const image=event.target as HTMLElement;if(image.classList?.contains('authentic-front'))image.closest('.cover-art')?.classList.add('art-loaded');},true);
app.addEventListener('error',event=>{const image=event.target as HTMLElement;if(image.classList?.contains('authentic-front')||image.classList?.contains('authentic-back')||image.classList?.contains('authentic-disc'))image.remove();},true);
async function decodedManifest(manifest: ArtworkManifest, kinds: ReadonlyArray<'front'|'back'|'spine'|'disc'|'interior'> = ['front','back','spine','disc','interior'], signal?: AbortSignal): Promise<ArtworkManifest> {
  const textures={...manifest.textures};
  for(const kind of ['front','back','spine','disc','interior'] as const) {
    if(!kinds.includes(kind)){textures[kind]=null;continue;}
    const url=publicTextureUrl(textures[kind]);
    if(url) try { await decodeTexture(url,3500,signal); } catch { textures[kind]=null; }
  }
  return {...manifest,textures};
}
async function loadLocalReference(): Promise<void> {
  try {
    const manifest=await artworkClient.getManifest('local-reference',settings.preset==='performance'?192:settings.preset==='showcase'?640:400);
    if(manifest.availability!=='ready' || !publicTextureUrl(manifest.textures.front)) return;
    const decoded=await decodedManifest(manifest,['front']);
    if(!decoded.textures.front) return;
    setArtwork(localReference.id,decoded);
    if(!titles.some(item=>item.id===localReference.id))titles.push(localReference);
    if(location.hash==='#local-reference')state.selected=localReference.id;
    render();
    if(state.selected===localReference.id)void loadDetailArtwork(localReference.id);
  } catch (error) { console.warn("Local artwork fallback:", error); }
}
async function loadDetailArtwork(id: string): Promise<void> {
  if(id!=='local-reference')return;
  detailArtworkRequest?.abort();
  const controller=new AbortController();detailArtworkRequest=controller;
  try {
    const manifest=await artworkClient.getManifest(id,settings.preset==='performance'?640:1280,controller.signal);
    if(manifest.availability!=='ready')return;
    const decoded=await decodedManifest(manifest,undefined,controller.signal);
    if(controller.signal.aborted||state.selected!==id||!decoded.textures.front)return;
    setArtwork(id,decoded);renderContent();
  } catch { /* Keep the previously decoded shelf texture or fictional fallback. */ }
}
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
const validView = (value: string | null): value is View => ['cover','spine','showcase'].includes(value || '');
const saved = (() => { try { return JSON.parse(localStorage.getItem('retrofin:settings') || '{}') as Record<string, unknown>; } catch { return {}; } })();
const clamp = (value: unknown, min: number, max: number, fallback: number) => typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
const settings = {
  material: ['walnut','oak','black','metal'].includes(String(saved.material)) ? String(saved.material) : 'walnut',
  light: clamp(saved.light, 0, 100, 60), accent: /^#[0-9a-fA-F]{6}$/.test(String(saved.accent)) ? String(saved.accent) : '#e7b16b',
  caseSize: clamp(saved.caseSize, 80, 120, 100), density: clamp(saved.density, 80, 120, 100), animation: clamp(saved.animation, 0, 100, 100),
  launchMode: ['off','quick','full'].includes(String(saved.launchMode)) ? String(saved.launchMode) : 'off',
  mode: saved.mode === 'tenfoot' ? 'tenfoot' : 'desktop',
  backEnd: clamp(saved.backEnd,30,60,47.36), spineEnd: clamp(saved.spineEnd,32,70,52.64),
  staticView: saved.staticView===true,
  preset: ['performance','balanced','showcase'].includes(String(saved.preset)) ? String(saved.preset) as Preset : 'balanced' as Preset,
  overrides: (saved.overrides && typeof saved.overrides === 'object' && !Array.isArray(saved.overrides)) ? saved.overrides as Record<string, Format> : {} as Record<string, Format>,
};
const state = {
  view: validView(localStorage.getItem('retrofin:view')) ? localStorage.getItem('retrofin:view') as View : 'cover',
  section: 'home' as Section, query: '', selected: null as string | null, season: 1, angle: initialCaseAngle, open: false,
  staticView: motionQuery.matches || settings.staticView, scrollY: 0, favorite: new Set<string>(), watched: new Set<string>(),
  wrapTitle: null as string | null, wrapUrl: null as string | null, overrideTitle: '',
  focusedKey: null as string | null, collectionId: null as string | null, menuOpen: false,
  homeOrder: normalizeHomeOrder(saved.homeOrder), hiddenHome: Array.isArray(saved.hiddenHome)?saved.hiddenHome.filter((item):item is HomeSection=>homeSectionOrder.includes(item)):[] as HomeSection[],
  libraryPrefs: {movies:normalizePrefs(saved.moviesPrefs),series:normalizePrefs(saved.seriesPrefs)} as Record<'movies'|'series',LibraryPrefs>,
  filterOpen:false, wallLimit:48, settingsCategory:'RetroFin appearance' as SettingsCategory
};
let launchTimer = 0;

function saveSettings(): void { localStorage.setItem('retrofin:settings', JSON.stringify({...settings,homeOrder:state.homeOrder,hiddenHome:state.hiddenHome,moviesPrefs:state.libraryPrefs.movies,seriesPrefs:state.libraryPrefs.series})); }
function currentPrefs():LibraryPrefs { return state.libraryPrefs[state.section==='series'?'series':'movies']; }
function updateLibrary():void { saveSettings(); state.wallLimit=48; renderContent(); }
function applySettings(): void {
  app.dataset.material = settings.material;
  app.dataset.preset = settings.preset;
  app.dataset.mode = settings.mode;
  app.style.setProperty('--accent', settings.accent);
  app.style.setProperty('--light-strength', String(settings.light / 100));
  app.style.setProperty('--case-scale', String(settings.caseSize / 100));
  app.style.setProperty('--density', String(settings.density / 100));
  app.style.setProperty('--animation-intensity', String(settings.animation / 100));
  app.style.setProperty('--motion-duration', `${Math.round(settings.animation * 2)}ms`);
  app.style.setProperty('--open-duration', `${Math.round(settings.animation * 5)}ms`);
}
function navButton(section: Section, icon: string, label: string): string {
  return `<button data-section="${section}" class="${state.section === section && !state.selected ? 'active' : ''}" ${state.section === section && !state.selected ? 'aria-current="page"' : ''}><span class="nav-icon" aria-hidden="true">${icon}</span><span>${label}</span></button>`;
}
function shell(): string {
  return `<a class="skip-link" href="#main">Skip to content</a><div class="app-layout"><div class="main-column"><header class="site-header"><button class="brand" data-home aria-label="RetroFin home"><span class="brand-icon">▣</span><span>Retro<span>Fin</span></span></button><nav class="top-nav" aria-label="Primary">${navButton('home','','Home')}${navButton('movies','','Movies')}${navButton('series','','TV Shows')}${navButton('collections','','Collections')}${navButton('live','','Live TV')}</nav><div class="header-end"><label class="search-box"><span aria-hidden="true">⌕</span><input type="search" placeholder="Search your collection" aria-label="Search your collection" value="${escapeHtml(state.query)}"/></label><button class="header-icon" data-search aria-label="Search">⌕</button><button class="header-icon" data-section="settings" aria-label="Settings">⚙</button><div class="menu-wrap"><button class="header-avatar" data-more aria-label="Profile and more options" aria-expanded="${state.menuOpen}">R</button><div class="more-menu" ${state.menuOpen?'':'hidden'} role="menu"><button role="menuitem" data-section="settings" data-profile>Profile</button><button role="menuitem" data-section="favorites">Favorites</button><button role="menuitem" data-section="continue">Continue Watching</button><button role="menuitem" data-surprise>Surprise Me</button><button role="menuitem" data-section="settings">Settings</button><div class="menu-note">Dashboard · Metadata Manager · Quick Connect · Sign Out require Jellyfin sign-in</div></div></div></div></header><div id="content"></div><footer class="site-footer"><span>RETROFIN · A PERSONAL VIDEO STORE</span><span>FICTIONAL DEMO COLLECTION</span></footer></div></div><div class="sr-only" id="announcer" aria-live="polite"></div>`;
}
function render(preserveFocus = false): void {
  const active = preserveFocus ? (document.activeElement as HTMLElement)?.dataset : undefined;
  app.innerHTML = shell(); applySettings(); renderContent();
  if (active?.view) app.querySelector<HTMLElement>(`[data-view="${active.view}"]`)?.focus();
}
function renderContent(): void {
  const content = app.querySelector<HTMLDivElement>('#content')!;
  const selected = titles.find(item => item.id === state.selected);
  content.innerHTML = selected ? detailView(selected, state.season, state.angle, state.open, state.staticView, settings.launchMode, settings.overrides[selected.id], state.wrapTitle === selected.id ? state.wrapUrl || undefined : undefined,{backEnd:settings.backEnd,spineEnd:settings.spineEnd})
    : state.section === 'settings' ? `<main id="main" class="refinement-settings" data-category="${state.settingsCategory}">${refinementSettings(state.settingsCategory,state.homeOrder,state.hiddenHome,settings.preset)}${['RetroFin appearance','RetroFin animations','Display','TV Mode','Artwork'].includes(state.settingsCategory)?settingsView(settings.material,settings.light,settings.accent,settings.caseSize,settings.density,settings.animation,settings.launchMode,state.staticView,settings.overrides,state.wrapTitle,settings.mode,{backEnd:settings.backEnd,spineEnd:settings.spineEnd}):''}</main>`
    : browseView({section:state.section,view:state.view,query:state.query,favorites:state.favorite,watched:state.watched,overrides:settings.overrides,focusedKey:state.focusedKey,collectionId:state.collectionId,homeOrder:state.homeOrder.filter(item=>!state.hiddenHome.includes(item)),libraryPrefs:state.libraryPrefs,filterOpen:state.filterOpen,wallLimit:state.wallLimit,artwork:new Map(titles.filter(item=>getArtwork(item.id)).map(item=>[item.id,getArtwork(item.id)?.authenticity||'Unverified']))});
  if (selected) {
    app.querySelector<HTMLButtonElement>('[data-favorite]')?.setAttribute('aria-pressed', String(state.favorite.has(selected.id)));
    app.querySelector<HTMLButtonElement>('[data-watched]')?.setAttribute('aria-pressed', String(state.watched.has(selected.id)));
  }
  const overrideTitle = app.querySelector<HTMLSelectElement>('[data-override-title]');
  if (overrideTitle) overrideTitle.value = state.overrideTitle;
  const overrideFormat = app.querySelector<HTMLSelectElement>('[data-override-format]');
  if (overrideFormat) overrideFormat.value = settings.overrides[state.overrideTitle] || 'auto';
}
function announce(message: string): void { const region = app.querySelector('#announcer'); if (region) region.textContent = message; }
function updateViewer(): void {
  const rotator = app.querySelector<HTMLElement>('.viewer-rotator'); if (!rotator) return;
  rotator.style.setProperty('--angle', `${state.angle}deg`); rotator.classList.toggle('is-open', state.open);
  rotator.classList.remove('face-front','face-back','face-spine','face-interior');
  rotator.classList.add(`face-${visibleFace(state.angle,state.open)}`);
  app.querySelector('.viewer-stage')?.classList.toggle('static-view', state.staticView);
  const button = app.querySelector<HTMLButtonElement>('[data-open-case]');
  if (button) { button.textContent = state.open ? 'Close' : 'Open'; button.setAttribute('aria-pressed', String(state.open)); }
}
function openTitle(id: string): void {
  if (!titles.some(item => item.id === id)) return;
  if (!state.selected) state.scrollY = window.scrollY;
  state.selected = id; state.season = 1; state.angle = initialCaseAngle; state.open = false;
  history.pushState({id}, '', `#${id}`); render(); window.scrollTo(0,0);
  app.querySelector<HTMLElement>('.back-link')?.focus();
  void loadDetailArtwork(id);
}
function goHome(restore = true): void {
  detailArtworkRequest?.abort();
  state.selected = null; state.open = false; state.angle = 0;
  history.pushState({}, '', location.pathname + location.search); render(); window.scrollTo(0, restore ? state.scrollY : 0);
  if (restore && state.focusedKey) app.querySelector<HTMLElement>(`[data-focus-key="${state.focusedKey}"]`)?.focus({preventScroll:true});
}
function launch(): void {
  const selected = titles.find(item => item.id === state.selected); if (!selected) return;
  window.clearTimeout(launchTimer);
  const mode = motionQuery.matches || state.staticView || settings.animation === 0 ? 'off' : settings.launchMode;
  const duration = mode === 'full' ? 800 : mode === 'quick' ? 360 : 0;
  const overlay = document.createElement('div'); overlay.className = `launch-overlay launch-${mode}`;
  overlay.innerHTML = `<div class="launch-content"><div class="launch-case"><div class="launch-disc"><span>RETROFIN</span><strong>${escapeHtml(selected.name)}</strong></div></div><div class="launch-player"><div class="player-slot"></div><span>RETROFIN · DISC PLAYER</span></div><div class="launch-screen"><span>PREPARING FEATURE</span></div><p>Simulated playback · No Jellyfin connection</p><button data-skip>Skip animation</button></div>`;
  app.append(overlay); state.open = true; updateViewer();
  const finish = () => { window.clearTimeout(launchTimer); overlay.remove(); announce(`Demo only. Playback for ${selected.name} is not connected.`); const notice = document.createElement('div'); notice.className = 'toast'; notice.setAttribute('role','status'); notice.textContent = 'Demo preview — Jellyfin playback is not connected yet.'; app.append(notice); window.setTimeout(() => notice.remove(), 3700); };
  overlay.querySelector('[data-skip]')?.addEventListener('click', finish, {once:true});
  launchTimer = window.setTimeout(finish, duration);
}
function chooseSection(section: Section): void { state.section = section; state.selected = null; state.query = ''; state.collectionId = null; state.focusedKey = null; state.menuOpen = false; state.filterOpen=false; state.wallLimit=48; history.pushState({}, '', location.pathname + location.search); render(); window.scrollTo(0,0); }
app.addEventListener('click', event => {
  const button = (event.target as HTMLElement).closest<HTMLElement>('button'); if (!button) return;
  if (button.dataset.open) { openTitle(button.dataset.open); return; }
  if (button.dataset.collection) { state.section='collections'; state.collectionId=button.dataset.collection; state.focusedKey=null; render(); window.scrollTo(0,0); return; }
  if (button.dataset.channel) { announce('Live TV is mock data in this prototype.'); showToast('Mock channel — live playback is not connected.'); return; }
  if (button.hasAttribute('data-more')) { state.menuOpen=!state.menuOpen; button.setAttribute('aria-expanded',String(state.menuOpen)); const menu=app.querySelector<HTMLElement>('.more-menu'); if(menu) menu.hidden=!state.menuOpen; return; }
  if (button.dataset.section) { chooseSection(button.dataset.section as Section); if(button.hasAttribute('data-profile')){state.settingsCategory='Profile';renderContent();} return; }
  if (button.dataset.settingsCategory) { state.settingsCategory=button.dataset.settingsCategory as SettingsCategory; renderContent(); return; }
  if (button.dataset.homeMove) { const index=state.homeOrder.indexOf(button.dataset.homeMove as HomeSection);const next=index+(button.dataset.direction==='up'?-1:1);if(index>=0&&next>=0&&next<state.homeOrder.length){[state.homeOrder[index],state.homeOrder[next]]=[state.homeOrder[next],state.homeOrder[index]];saveSettings();renderContent();}return; }
  if (button.hasAttribute('data-filter-toggle')) { state.filterOpen=!state.filterOpen;renderContent();return; }
  if (button.dataset.groupValue) { currentPrefs().groupValue=button.dataset.groupValue;updateLibrary();window.scrollTo(0,0);return; }
  if (button.hasAttribute('data-clear-alpha')) { currentPrefs().alpha='';updateLibrary();return; }
  if (button.hasAttribute('data-clear-group')) { currentPrefs().groupValue='';updateLibrary();return; }
  if (button.hasAttribute('data-clear-genre')) { currentPrefs().genre='';updateLibrary();return; }
  if (button.hasAttribute('data-reset-filters')) { currentPrefs().filters={};currentPrefs().genre='';currentPrefs().groupValue='';currentPrefs().alpha='';updateLibrary();return; }
  if (button.dataset.removeFilter) { const key=button.dataset.removeFilter as FilterKey;currentPrefs().filters[key]=(currentPrefs().filters[key]||[]).filter(value=>value!==button.dataset.filterValue);updateLibrary();return; }
  if (button.hasAttribute('data-sort-order')) { currentPrefs().descending=!currentPrefs().descending;updateLibrary();return; }
  if (button.hasAttribute('data-load-more')) { const oldLimit=state.wallLimit;state.wallLimit+=48;renderContent();const next=app.querySelectorAll<HTMLElement>('.wall-track .browse-target')[oldLimit];if(next)focusTarget(next);return; }
  if (button.dataset.alpha) { currentPrefs().alpha=button.dataset.alpha;updateLibrary();window.scrollTo(0,0);return; }
  if (button.hasAttribute('data-play-all')||button.hasAttribute('data-shuffle')) { showToast('Playback is simulated in this demo.');return; }
  if (button.hasAttribute('data-home')) { chooseSection('home'); return; }
  if (button.hasAttribute('data-back')) { goHome(); return; }
  if (button.hasAttribute('data-search')) { app.querySelector<HTMLInputElement>('.search-box input')?.focus(); return; }
  if (button.hasAttribute('data-surprise')) { const pool = titles; if (pool.length) openTitle(pool[Math.floor(Math.random()*pool.length)].id); state.menuOpen=false; return; }
  if (button.hasAttribute('data-exit-inspection')) { app.querySelector<HTMLButtonElement>('.back-link')?.focus(); return; }
  if (button.dataset.view) { if(state.section==='movies'||state.section==='series'){currentPrefs().view=button.dataset.view as View;saveSettings();renderContent();}else{state.view=button.dataset.view as View;localStorage.setItem('retrofin:view',state.view);render(true);}announce(`${button.dataset.view} view`); return; }
  if (button.dataset.rotate) { state.angle += Number(button.dataset.rotate); updateViewer(); return; }
  if (button.hasAttribute('data-front')) { state.angle = 0; state.open = false; updateViewer(); return; }
  if (button.hasAttribute('data-back-view')) { state.angle = 180; state.open = false; updateViewer(); return; }
  if (button.hasAttribute('data-spine-view')) { state.angle = -90; state.open = false; updateViewer(); return; }
  if (button.hasAttribute('data-open-case')) { state.angle = 0; state.open = !state.open; updateViewer(); return; }
  if (button.hasAttribute('data-reset')) { state.angle = initialCaseAngle; state.open = false; updateViewer(); return; }
  if (button.dataset.seasonCard) { state.season = Number(button.dataset.seasonCard); renderContent(); app.querySelector<HTMLButtonElement>(`[data-season-card="${state.season}"]`)?.focus(); return; }
  if (button.hasAttribute('data-launch')) { launch(); return; }
  if (button.hasAttribute('data-trailer')) { showToast('Trailer is simulated in this fictional demo.'); return; }
  if (button.hasAttribute('data-favorite') || button.hasAttribute('data-watched')) { const set = button.hasAttribute('data-favorite') ? state.favorite : state.watched; const id = state.selected!; if (set.has(id)) set.delete(id); else set.add(id); button.setAttribute('aria-pressed',String(set.has(id))); announce(`${set === state.favorite ? 'Favorite' : 'Watched'} ${set.has(id) ? 'added' : 'removed'}`); return; }
  if (button.hasAttribute('data-episode')) { announce('Episode playback is a demo placeholder.'); }
});
function showToast(message: string): void { const toast=document.createElement('div'); toast.className='toast'; toast.setAttribute('role','status'); toast.textContent=message; app.append(toast); window.setTimeout(()=>toast.remove(),3200); }
function focusTarget(target: HTMLElement): void {
  for(const card of app.querySelectorAll<HTMLElement>('.browse-target')) card.tabIndex=card===target?0:-1;
  state.focusedKey=target.dataset.focusKey || null;
  target.focus({preventScroll:true});
  target.scrollIntoView({block:'nearest',inline:'nearest',behavior:motionQuery.matches?'instant':'smooth'});
}
function moveFocus(direction: Direction): void {
  const targets=[...app.querySelectorAll<HTMLElement>('.browse-row .browse-target')];
  if(!targets.length) return;
  const current=(document.activeElement as HTMLElement)?.closest<HTMLElement>('.browse-target') || targets.find(item=>item.dataset.focusKey===state.focusedKey) || targets[0];
  const items=targets.map(target=>({id:target.dataset.focusKey!,row:Number(target.closest<HTMLElement>('.browse-row')!.dataset.row),x:target.getBoundingClientRect().left+target.getBoundingClientRect().width/2}));
  const next=nextFocus(items,current.dataset.focusKey!,direction);
  const target=targets.find(item=>item.dataset.focusKey===next);
  if(target) focusTarget(target);
}
app.addEventListener('focusin',event=>{
  const card=(event.target as HTMLElement).closest<HTMLElement>('.browse-target');
  if(card) { state.focusedKey=card.dataset.focusKey||null; for(const other of app.querySelectorAll<HTMLElement>('.browse-target')) other.tabIndex=other===card?0:-1; }
});
app.addEventListener('input', event => {
  const input = event.target as HTMLInputElement;
  if (input.matches('.search-box input')) { state.query = input.value; state.selected = null; if (state.section === 'settings') state.section = 'home'; renderContent(); return; }
  if (input.matches('[data-home-visible]')) { const section=input.dataset.homeVisible as HomeSection;state.hiddenHome=input.checked?state.hiddenHome.filter(item=>item!==section):[...state.hiddenHome,section];saveSettings();return; }
  if (input.matches('[data-library-filter]')) { const key=input.dataset.libraryFilter as FilterKey;const set=new Set(currentPrefs().filters[key]||[]);if(input.checked)set.add(input.value);else set.delete(input.value);currentPrefs().filters[key]=[...set];updateLibrary();state.filterOpen=true;return; }
  if (input.matches('[data-static]')) { settings.staticView=input.checked;state.staticView=motionQuery.matches||settings.staticView;saveSettings(); if (state.staticView) {state.angle=0;state.open=false;} updateViewer(); return; }
  if (input.matches('[data-setting]')) { const key = input.dataset.setting as 'light'|'accent'|'caseSize'|'density'|'animation'; (settings as Record<string,unknown>)[key] = key === 'accent' ? input.value : Number(input.value); input.parentElement?.querySelector('output')?.replaceChildren(document.createTextNode(`${input.value}%`)); applySettings(); saveSettings(); }
});
app.addEventListener('change', event => {
  const control = event.target as HTMLSelectElement;
  if (control.matches('[data-performance-preset]')) { settings.preset=control.value as Preset;void loadLocalReference();settings.animation=settings.preset==='performance'?30:settings.preset==='showcase'?100:70;saveSettings();applySettings();renderContent();return; }
  if (control.matches('[data-library-sort]')) { currentPrefs().sortBy=control.value as LibraryPrefs['sortBy'];updateLibrary();return; }
  if (control.matches('[data-library-group]')) { currentPrefs().groupBy=control.value as LibraryPrefs['groupBy'];currentPrefs().genre='';currentPrefs().groupValue='';currentPrefs().alpha='';updateLibrary();return; }
  if (control.matches('[data-shelf-capacity]')) { currentPrefs().casesPerShelf=Number(control.value);updateLibrary();return; }
  if (control.matches('[data-season]')) { state.season = Number(control.value); renderContent(); app.querySelector<HTMLSelectElement>('[data-season]')?.focus(); }
  if (control.matches('[data-setting="material"]')) { settings.material = control.value; applySettings(); saveSettings(); }
  if (control.matches('[data-launch-mode]')) { settings.launchMode = control.value; saveSettings(); }
  if (control.matches('[data-override-title]')) { state.overrideTitle = control.value; const format = app.querySelector<HTMLSelectElement>('[data-override-format]'); if (format) format.value = settings.overrides[state.overrideTitle] || 'auto'; }
  if (control.matches('[data-override-format]') && state.overrideTitle) { if (control.value === 'auto') delete settings.overrides[state.overrideTitle]; else settings.overrides[state.overrideTitle] = control.value as Format; saveSettings(); announce('Case override saved.'); }
  if (control.matches('[data-wrap-title]')) { state.wrapTitle = control.value || null; }
  if (control.matches('[data-presentation-mode]')) { settings.mode=control.value; saveSettings(); applySettings(); announce(`${settings.mode==='tenfoot'?'10-Foot':'Desktop'} mode selected.`); }
  if (control.matches('[data-crop]')) { const key=control.dataset.crop as 'backEnd'|'spineEnd'; settings[key]=clamp(Number(control.value),key==='backEnd'?30:32,key==='backEnd'?60:70,key==='backEnd'?47.36:52.64); if(settings.spineEnd<=settings.backEnd+2)settings.spineEnd=settings.backEnd+2; saveSettings(); control.value=String(settings[key]); announce('Full-wrap crop updated.'); }
  if (control.matches('[data-wrap-file]')) { const file = (event.target as HTMLInputElement).files?.[0]; if (!file || !state.wrapTitle) { announce('Choose a title and image first.'); return; } if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 20_000_000) { announce('Choose a PNG, JPEG or WebP image under 20 MB.'); return; } if (state.wrapUrl) URL.revokeObjectURL(state.wrapUrl); state.wrapUrl = URL.createObjectURL(file); announce('Local wrap loaded. Open the selected title to inspect it.'); }
});
app.addEventListener('keydown', event => {
  const target=event.target as HTMLElement;
  if(target.matches('input, textarea, select,[contenteditable=true]')) return;
  if(target.matches('.viewer-rotator')) {
    if(event.key==='ArrowLeft'||event.key==='ArrowRight') {event.preventDefault();state.angle+=event.key==='ArrowLeft'?-15:15;updateViewer();return;}
    if(event.key==='Enter'||event.key===' ') {event.preventDefault();state.open=!state.open;updateViewer();return;}
    if(event.key==='Escape') {event.preventDefault();app.querySelector<HTMLButtonElement>('[data-exit-inspection]')?.focus();return;}
  }
  if(target.closest('.browse-target') && ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) {
    event.preventDefault(); moveFocus(event.key.slice(5).toLowerCase() as Direction); return;
  }
  if(target.closest('.browse-target') && ['MediaPlayPause','p','P'].includes(event.key)) {
    event.preventDefault(); const id=target.closest<HTMLElement>('[data-open]')?.dataset.open; if(id){openTitle(id);launch();}return;
  }
  if(event.key==='Escape'||event.key==='Backspace') {
    if(state.menuOpen){state.menuOpen=false;const menu=app.querySelector<HTMLElement>('.more-menu');if(menu)menu.hidden=true;return;}
    if(state.selected){event.preventDefault();goHome();return;}
    if(state.collectionId){event.preventDefault();state.collectionId=null;render();return;}
  }
});
let dragStart: number | null = null;
app.addEventListener('pointerdown', event => { const viewer = (event.target as HTMLElement).closest<HTMLElement>('.viewer-rotator'); if (!viewer || state.staticView) return; dragStart=event.clientX; viewer.setPointerCapture(event.pointerId); });
app.addEventListener('pointermove', event => { if (dragStart===null || state.staticView) return; const delta=event.clientX-dragStart;dragStart=event.clientX;state.angle+=delta*.6;updateViewer(); });
app.addEventListener('pointerup', () => { dragStart=null; }); app.addEventListener('pointercancel', () => { dragStart=null; });
window.addEventListener('popstate', () => { state.selected=titles.find(item=>`#${item.id}`===location.hash)?.id||null;render();if(state.selected)void loadDetailArtwork(state.selected);if(!state.selected){window.scrollTo(0,state.scrollY);if(state.focusedKey)app.querySelector<HTMLElement>(`[data-focus-key="${state.focusedKey}"]`)?.focus({preventScroll:true});} });
motionQuery.addEventListener('change', event => { state.staticView=event.matches||settings.staticView;updateViewer(); });
let gamepadTimer=0; let previousButtons=new Set<number>();
function pollGamepad(): void {
  const pad=navigator.getGamepads?.().find(Boolean); if(!pad)return;
  const pressed=new Set(pad.buttons.map((button,index)=>button.pressed?index:-1).filter(index=>index>=0));
  for(const index of pressed) if(!previousButtons.has(index)) {
    const direction:Record<number,Direction>={12:'up',13:'down',14:'left',15:'right'};
    if(direction[index]) {
      if(document.activeElement?.classList.contains('viewer-rotator')){state.angle+=index===14?-15:index===15?15:0;updateViewer();}
      else moveFocus(direction[index]);
    } else if(index===0)(document.activeElement as HTMLElement)?.click();
    else if(index===1){if(state.selected)goHome();else if(state.collectionId){state.collectionId=null;render();}}
    else if(index===2){const id=(document.activeElement as HTMLElement)?.dataset.open;if(id){openTitle(id);launch();}}
  }
  previousButtons=pressed;
}
window.addEventListener('gamepadconnected',()=>{if(!gamepadTimer)gamepadTimer=window.setInterval(pollGamepad,120);if(!saved.mode){settings.mode='tenfoot';applySettings();}});
window.addEventListener('gamepaddisconnected',()=>{if(!navigator.getGamepads?.().some(Boolean)){window.clearInterval(gamepadTimer);gamepadTimer=0;previousButtons.clear();}});
state.selected=titles.find(item=>`#${item.id}`===location.hash)?.id||null;render();void loadLocalReference();

if(import.meta.env.DEV){
  (window as Window & {__retrofinBenchmark?:{setSyntheticCount:(count:number)=>number}}).__retrofinBenchmark={setSyntheticCount(count:number){
    const base=titles[0]!;titles.splice(0,titles.length);
    for(let i=0;i<count;i++)titles.push({...base,id:`synthetic-${i}`,name:`Case ${String(i).padStart(5,'0')}`,year:1980+i%45,genre:['Drama','Action','Comedy','Mystery'][i%4],genres:i%10===0?['Adventure']:[],progress:undefined});
    state.section='movies';state.selected=null;state.focusedKey=null;state.libraryPrefs.movies=defaultLibraryPrefs();
    const before=performance.now();render();return performance.now()-before;
  }};
}
