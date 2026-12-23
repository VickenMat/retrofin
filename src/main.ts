import './styles/main.css';
import './styles/modern.css';
import { selectTitles, titles, type Format, type View } from './data/media.ts';
import { detailView, escapeHtml, homeView, settingsView } from './components/render.ts';

type Section = 'home' | 'movies' | 'series' | 'collections' | 'favorites' | 'continue' | 'settings';
const app = document.querySelector<HTMLDivElement>('#app')!;
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
const validView = (value: string | null): value is View => ['cover','spine','showcase'].includes(value || '');
const saved = (() => { try { return JSON.parse(localStorage.getItem('retrofin:settings') || '{}') as Record<string, unknown>; } catch { return {}; } })();
const clamp = (value: unknown, min: number, max: number, fallback: number) => typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
const settings = {
  material: ['walnut','oak','black','metal'].includes(String(saved.material)) ? String(saved.material) : 'walnut',
  light: clamp(saved.light, 0, 100, 60), accent: /^#[0-9a-fA-F]{6}$/.test(String(saved.accent)) ? String(saved.accent) : '#e7b16b',
  caseSize: clamp(saved.caseSize, 80, 120, 100), density: clamp(saved.density, 80, 120, 100), animation: clamp(saved.animation, 0, 100, 100),
  launchMode: ['off','quick','full'].includes(String(saved.launchMode)) ? String(saved.launchMode) : 'off',
  overrides: (saved.overrides && typeof saved.overrides === 'object' && !Array.isArray(saved.overrides)) ? saved.overrides as Record<string, Format> : {} as Record<string, Format>,
};
const state = {
  view: validView(localStorage.getItem('retrofin:view')) ? localStorage.getItem('retrofin:view') as View : 'cover',
  section: 'home' as Section, query: '', selected: null as string | null, season: 1, angle: 0, open: false,
  staticView: motionQuery.matches, scrollY: 0, favorite: new Set<string>(), watched: new Set<string>(),
  wrapTitle: null as string | null, wrapUrl: null as string | null, overrideTitle: ''
};
let launchTimer = 0;

function saveSettings(): void { localStorage.setItem('retrofin:settings', JSON.stringify(settings)); }
function applySettings(): void {
  app.dataset.material = settings.material;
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
  return `<a class="skip-link" href="#main">Skip to content</a><div class="app-layout"><aside class="sidebar"><button class="brand" data-home aria-label="RetroFin home"><span class="brand-icon">▣</span><span>Retro<span>Fin</span></span></button><nav class="side-nav" aria-label="Primary">${navButton('home','⌂','Home')}${navButton('movies','▣','Movies')}${navButton('series','▤','TV Shows')}${navButton('collections','▥','Collections')}<div class="nav-rule"></div>${navButton('favorites','♡','Favorites')}${navButton('continue','◷','Continue Watching')}<button data-surprise><span class="nav-icon" aria-hidden="true">✦</span><span>Surprise Me</span></button><div class="nav-rule"></div>${navButton('settings','⚙','Settings')}</nav><div class="sidebar-foot"><span class="sidebar-foot-mark">◉</span><span>YOUR COLLECTION<br/>YOUR WAY</span></div></aside><div class="main-column"><header class="site-header"><div class="header-title">RETROFIN <span>/</span> ${state.selected ? 'CASE DETAILS' : state.section.toUpperCase()}</div><div class="header-end"><label class="search-box"><span aria-hidden="true">⌕</span><input type="search" placeholder="Search your collection" aria-label="Search your collection" value="${escapeHtml(state.query)}"/></label><button class="header-icon" data-search aria-label="Search">⌕</button><button class="header-avatar" data-section="settings" aria-label="Profile and settings">R</button></div></header><div id="content"></div><footer class="site-footer"><span>RETROFIN · A PERSONAL VIDEO STORE</span><span>FICTIONAL DEMO COLLECTION</span></footer></div></div><div class="sr-only" id="announcer" aria-live="polite"></div>`;
}
function currentItems() {
  let items = selectTitles(state.query, state.section === 'movies' ? 'movie' : state.section === 'series' ? 'series' : 'all');
  if (state.section === 'favorites') items = items.filter(item => state.favorite.has(item.id));
  if (state.section === 'continue') items = items.filter(item => Boolean(item.progress));
  return items;
}
function render(preserveFocus = false): void {
  const active = preserveFocus ? (document.activeElement as HTMLElement)?.dataset : undefined;
  app.innerHTML = shell(); applySettings(); renderContent();
  if (active?.view) app.querySelector<HTMLElement>(`[data-view="${active.view}"]`)?.focus();
}
function renderContent(): void {
  const content = app.querySelector<HTMLDivElement>('#content')!;
  const selected = titles.find(item => item.id === state.selected);
  const names: Record<Section,string> = {home:'Your collection',movies:'Movies',series:'TV shows',collections:'Collections',favorites:'Favorites',continue:'Continue watching',settings:'Settings'};
  content.innerHTML = selected ? detailView(selected, state.season, state.angle, state.open, state.staticView, settings.launchMode, settings.overrides[selected.id], state.wrapTitle === selected.id ? state.wrapUrl || undefined : undefined)
    : state.section === 'settings' ? settingsView(settings.material,settings.light,settings.accent,settings.caseSize,settings.density,settings.animation,settings.launchMode,state.staticView,settings.overrides,state.wrapTitle)
    : homeView(currentItems(), state.view, state.query, names[state.section], settings.overrides);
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
  app.querySelector('.viewer-stage')?.classList.toggle('static-view', state.staticView);
  const button = app.querySelector<HTMLButtonElement>('[data-open-case]');
  if (button) { button.textContent = state.open ? 'Close' : 'Open'; button.setAttribute('aria-pressed', String(state.open)); }
}
function openTitle(id: string): void {
  if (!titles.some(item => item.id === id)) return;
  if (!state.selected) state.scrollY = window.scrollY;
  state.selected = id; state.season = 1; state.angle = 0; state.open = false;
  history.pushState({id}, '', `#${id}`); render(); window.scrollTo(0,0);
  app.querySelector<HTMLElement>('.back-link')?.focus();
}
function goHome(restore = true): void {
  state.selected = null; state.open = false; state.angle = 0;
  history.pushState({}, '', location.pathname + location.search); render(); window.scrollTo(0, restore ? state.scrollY : 0);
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
function chooseSection(section: Section): void { state.section = section; state.selected = null; state.query = ''; history.pushState({}, '', location.pathname + location.search); render(); window.scrollTo(0,0); }
app.addEventListener('click', event => {
  const button = (event.target as HTMLElement).closest<HTMLElement>('button'); if (!button) return;
  if (button.dataset.open) { openTitle(button.dataset.open); return; }
  if (button.dataset.section) { chooseSection(button.dataset.section as Section); return; }
  if (button.hasAttribute('data-home')) { chooseSection('home'); return; }
  if (button.hasAttribute('data-back')) { goHome(); return; }
  if (button.hasAttribute('data-search')) { app.querySelector<HTMLInputElement>('.search-box input')?.focus(); return; }
  if (button.hasAttribute('data-surprise')) { const pool = currentItems(); if (pool.length) openTitle(pool[Math.floor(Math.random()*pool.length)].id); return; }
  if (button.dataset.view) { state.view = button.dataset.view as View; localStorage.setItem('retrofin:view',state.view); render(true); announce(`${state.view} view`); return; }
  if (button.dataset.rotate) { state.angle += Number(button.dataset.rotate); updateViewer(); return; }
  if (button.hasAttribute('data-front')) { state.angle = 0; state.open = false; updateViewer(); return; }
  if (button.hasAttribute('data-back-view')) { state.angle = 180; state.open = false; updateViewer(); return; }
  if (button.hasAttribute('data-spine-view')) { state.angle = -90; state.open = false; updateViewer(); return; }
  if (button.hasAttribute('data-open-case')) { state.angle = 0; state.open = !state.open; updateViewer(); return; }
  if (button.hasAttribute('data-reset')) { state.angle = 0; state.open = false; updateViewer(); return; }
  if (button.dataset.seasonCard) { state.season = Number(button.dataset.seasonCard); renderContent(); app.querySelector<HTMLButtonElement>(`[data-season-card="${state.season}"]`)?.focus(); return; }
  if (button.hasAttribute('data-launch')) { launch(); return; }
  if (button.hasAttribute('data-favorite') || button.hasAttribute('data-watched')) { const set = button.hasAttribute('data-favorite') ? state.favorite : state.watched; const id = state.selected!; if (set.has(id)) set.delete(id); else set.add(id); button.setAttribute('aria-pressed',String(set.has(id))); announce(`${set === state.favorite ? 'Favorite' : 'Watched'} ${set.has(id) ? 'added' : 'removed'}`); return; }
  if (button.hasAttribute('data-episode')) { announce('Episode playback is a demo placeholder.'); }
});
app.addEventListener('input', event => {
  const input = event.target as HTMLInputElement;
  if (input.matches('.search-box input')) { state.query = input.value; state.selected = null; if (state.section === 'settings') state.section = 'home'; renderContent(); return; }
  if (input.matches('[data-static]')) { state.staticView = input.checked; if (state.staticView) {state.angle=0;state.open=false;} updateViewer(); return; }
  if (input.matches('[data-setting]')) { const key = input.dataset.setting as 'light'|'accent'|'caseSize'|'density'|'animation'; (settings as Record<string,unknown>)[key] = key === 'accent' ? input.value : Number(input.value); input.parentElement?.querySelector('output')?.replaceChildren(document.createTextNode(`${input.value}%`)); applySettings(); saveSettings(); }
});
app.addEventListener('change', event => {
  const control = event.target as HTMLSelectElement;
  if (control.matches('[data-season]')) { state.season = Number(control.value); renderContent(); app.querySelector<HTMLSelectElement>('[data-season]')?.focus(); }
  if (control.matches('[data-setting="material"]')) { settings.material = control.value; applySettings(); saveSettings(); }
  if (control.matches('[data-launch-mode]')) { settings.launchMode = control.value; saveSettings(); }
  if (control.matches('[data-override-title]')) { state.overrideTitle = control.value; const format = app.querySelector<HTMLSelectElement>('[data-override-format]'); if (format) format.value = settings.overrides[state.overrideTitle] || 'auto'; }
  if (control.matches('[data-override-format]') && state.overrideTitle) { if (control.value === 'auto') delete settings.overrides[state.overrideTitle]; else settings.overrides[state.overrideTitle] = control.value as Format; saveSettings(); announce('Case override saved.'); }
  if (control.matches('[data-wrap-title]')) { state.wrapTitle = control.value || null; }
  if (control.matches('[data-wrap-file]')) { const file = (event.target as HTMLInputElement).files?.[0]; if (!file || !state.wrapTitle) { announce('Choose a title and image first.'); return; } if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 20_000_000) { announce('Choose a PNG, JPEG or WebP image under 20 MB.'); return; } if (state.wrapUrl) URL.revokeObjectURL(state.wrapUrl); state.wrapUrl = URL.createObjectURL(file); announce('Local wrap loaded. Open the selected title to inspect it.'); }
});
app.addEventListener('keydown', event => { const target = event.target as HTMLElement; if (!target.matches('.viewer-rotator')) return; if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); state.angle += event.key === 'ArrowLeft' ? -15 : 15; updateViewer(); } if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); state.open = !state.open; updateViewer(); } if (event.key === 'Escape') { state.angle=0;state.open=false;updateViewer(); } });
let dragStart: number | null = null;
app.addEventListener('pointerdown', event => { const viewer = (event.target as HTMLElement).closest<HTMLElement>('.viewer-rotator'); if (!viewer || state.staticView) return; dragStart=event.clientX; viewer.setPointerCapture(event.pointerId); });
app.addEventListener('pointermove', event => { if (dragStart===null || state.staticView) return; const delta=event.clientX-dragStart;dragStart=event.clientX;state.angle+=delta*.6;updateViewer(); });
app.addEventListener('pointerup', () => { dragStart=null; }); app.addEventListener('pointercancel', () => { dragStart=null; });
window.addEventListener('popstate', () => { state.selected=titles.find(item=>`#${item.id}`===location.hash)?.id||null;render();if(!state.selected)window.scrollTo(0,state.scrollY); });
motionQuery.addEventListener('change', event => { state.staticView=event.matches;updateViewer(); });
state.selected=titles.find(item=>`#${item.id}`===location.hash)?.id||null;render();
