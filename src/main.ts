import './styles/main.css';
import { selectTitles, titles, type Kind, type View } from './data/media.ts';
import { detailView, escapeHtml, homeView } from './components/render.ts';

const app = document.querySelector<HTMLDivElement>('#app')!;
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
const storedView = localStorage.getItem('retrofin:view');
const storedLaunch = localStorage.getItem('retrofin:launch');
const state = {
  view: (['cover','spine','showcase'].includes(storedView || '') ? storedView : 'cover') as View,
  library: 'all' as 'all' | Kind,
  query: '', selected: null as string | null, season: 1, angle: 0, open: false,
  staticView: motionQuery.matches, launchMode: ['full','quick','off'].includes(storedLaunch || '') ? storedLaunch! : 'off',
  scrollY: 0, favorite: new Set<string>(), watched: new Set<string>(),
};
let launchTimer = 0;

function shell(): string {
  return `<a class="skip-link" href="#main">Skip to content</a><header class="site-header"><button class="brand" data-home aria-label="RetroFin home"><span class="brand-icon"><span></span></span><span>RETRO<span>FIN</span></span></button>
    <nav class="main-nav" aria-label="Primary"><button data-library="all" class="${state.library === 'all' ? 'active' : ''}">Discover</button><button data-library="movie" class="${state.library === 'movie' ? 'active' : ''}">Movies</button><button data-library="series" class="${state.library === 'series' ? 'active' : ''}">Series</button></nav>
    <div class="header-end"><label class="search-box"><span aria-hidden="true">⌕</span><input type="search" placeholder="Search your collection" aria-label="Search your collection" value="${escapeHtml(state.query)}"/></label><span class="header-avatar" title="Demo collection">R</span></div></header>
    <div id="content"></div><footer class="site-footer"><span>RETROFIN <b>·</b> YOUR DIGITAL LIBRARY. YOUR PHYSICAL COLLECTION.</span><span>STANDALONE PROTOTYPE · FICTIONAL MEDIA</span></footer><div class="sr-only" id="announcer" aria-live="polite"></div>`;
}

function render(preserveFocus = false): void {
  const active = preserveFocus ? (document.activeElement as HTMLElement)?.dataset : undefined;
  app.innerHTML = shell();
  renderContent();
  if (active?.view) app.querySelector<HTMLElement>(`[data-view="${active.view}"]`)?.focus();
}
function renderContent(): void {
  const content = app.querySelector<HTMLDivElement>('#content')!;
  const selected = titles.find(item => item.id === state.selected);
  content.innerHTML = selected
    ? detailView(selected, state.season, state.angle, state.open, state.staticView, state.launchMode)
    : homeView(selectTitles(state.query, state.library), state.view, state.query);
  if (selected) {
    app.querySelector<HTMLButtonElement>('[data-favorite]')?.setAttribute('aria-pressed', String(state.favorite.has(selected.id)));
    app.querySelector<HTMLButtonElement>('[data-watched]')?.setAttribute('aria-pressed', String(state.watched.has(selected.id)));
  }
}
function announce(message: string): void {
  const region = app.querySelector('#announcer');
  if (region) region.textContent = message;
}
function updateViewer(): void {
  const rotator = app.querySelector<HTMLElement>('.viewer-rotator');
  if (!rotator) return;
  rotator.style.setProperty('--angle', `${state.angle}deg`);
  rotator.classList.toggle('is-open', state.open);
  app.querySelector('.viewer-stage')?.classList.toggle('static-view', state.staticView);
  const button = app.querySelector<HTMLButtonElement>('[data-open-case]');
  if (button) { button.textContent = state.open ? 'Close case' : 'Open case'; button.setAttribute('aria-pressed', String(state.open)); }
}
function openTitle(id: string): void {
  if (!titles.some(item => item.id === id)) return;
  if (!state.selected) state.scrollY = window.scrollY;
  state.selected = id; state.season = 1; state.angle = 0; state.open = false;
  history.pushState({id}, '', `#${id}`);
  render(); window.scrollTo(0,0);
  app.querySelector<HTMLElement>('.back-link')?.focus();
}
function goHome(restore = true): void {
  state.selected = null; state.open = false; state.angle = 0;
  history.pushState({}, '', location.pathname + location.search);
  render();
  window.scrollTo(0, restore ? state.scrollY : 0);
}
function launch(): void {
  const selected = titles.find(item => item.id === state.selected);
  if (!selected) return;
  window.clearTimeout(launchTimer);
  const reduced = motionQuery.matches || state.staticView;
  const mode = reduced ? 'off' : state.launchMode;
  const duration = mode === 'full' ? 760 : mode === 'quick' ? 300 : 0;
  const overlay = document.createElement('div');
  overlay.className = `launch-overlay launch-${mode}`;
  overlay.innerHTML = `<div class="launch-content"><div class="launch-disc"><span>RETROFIN</span><strong>${escapeHtml(selected.name)}</strong></div><div class="launch-slot"></div><p>Preparing your feature…</p><button data-skip>Skip animation</button></div>`;
  app.append(overlay);
  state.open = true; updateViewer();
  const finish = () => {
    window.clearTimeout(launchTimer);
    overlay.remove();
    announce(`Demo only. Playback for ${selected.name} is not connected.`);
    const notice = document.createElement('div');
    notice.className = 'toast'; notice.setAttribute('role','status');
    notice.textContent = 'Demo preview — Jellyfin playback is not connected yet.';
    app.append(notice);
    window.setTimeout(() => notice.remove(), 3700);
  };
  overlay.querySelector('[data-skip]')?.addEventListener('click', finish, {once:true});
  launchTimer = window.setTimeout(finish, duration);
}

app.addEventListener('click', event => {
  const button = (event.target as HTMLElement).closest<HTMLElement>('button');
  if (!button) return;
  if (button.dataset.open) { openTitle(button.dataset.open); return; }
  if (button.hasAttribute('data-back')) { goHome(); return; }
  if (button.hasAttribute('data-home')) { goHome(false); return; }
  if (button.dataset.library) { state.library = button.dataset.library as typeof state.library; if (state.selected) state.selected = null; render(); window.scrollTo(0,0); return; }
  if (button.dataset.view) { state.view = button.dataset.view as View; localStorage.setItem('retrofin:view', state.view); render(true); announce(`${state.view} view`); return; }
  if (button.dataset.rotate) { state.angle += Number(button.dataset.rotate); updateViewer(); return; }
  if (button.hasAttribute('data-open-case')) { state.open = !state.open; updateViewer(); return; }
  if (button.hasAttribute('data-reset')) { state.angle = 0; state.open = false; updateViewer(); return; }
  if (button.dataset.seasonCard) { state.season = Number(button.dataset.seasonCard); renderContent(); app.querySelector<HTMLButtonElement>(`[data-season-card="${state.season}"]`)?.focus(); return; }
  if (button.hasAttribute('data-launch')) { launch(); return; }
  if (button.hasAttribute('data-favorite') || button.hasAttribute('data-watched')) {
    const set = button.hasAttribute('data-favorite') ? state.favorite : state.watched;
    const id = state.selected!;
    if (set.has(id)) set.delete(id); else set.add(id);
    button.setAttribute('aria-pressed', String(set.has(id)));
    announce(`${set === state.favorite ? 'Favorite' : 'Watched'} ${set.has(id) ? 'added' : 'removed'}`);
    return;
  }
  if (button.hasAttribute('data-episode')) { announce('Episode playback is a demo placeholder.'); return; }
});
app.addEventListener('input', event => {
  const input = event.target as HTMLInputElement;
  if (input.matches('.search-box input')) {
    const cursor = input.selectionStart;
    state.query = input.value; state.selected = null;
    renderContent();
    input.setSelectionRange(cursor, cursor);
  }
  if (input.matches('[data-static]')) { state.staticView = input.checked; if (state.staticView) {state.angle = 0; state.open = false;} updateViewer(); }
});
app.addEventListener('change', event => {
  const select = event.target as HTMLSelectElement;
  if (select.matches('[data-season]')) { state.season = Number(select.value); renderContent(); app.querySelector<HTMLSelectElement>('[data-season]')?.focus(); }
  if (select.matches('[data-launch-mode]')) { state.launchMode = select.value; localStorage.setItem('retrofin:launch', state.launchMode); }
});
app.addEventListener('keydown', event => {
  const target = event.target as HTMLElement;
  if (!target.matches('.viewer-rotator')) return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); state.angle += event.key === 'ArrowLeft' ? -15 : 15; updateViewer(); }
  if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); state.open = !state.open; updateViewer(); }
  if (event.key === 'Escape') { state.angle = 0; state.open = false; updateViewer(); }
});
let dragStart: number | null = null;
app.addEventListener('pointerdown', event => {
  const viewer = (event.target as HTMLElement).closest<HTMLElement>('.viewer-rotator');
  if (!viewer || state.staticView) return;
  dragStart = event.clientX; viewer.setPointerCapture(event.pointerId);
});
app.addEventListener('pointermove', event => {
  if (dragStart === null || state.staticView) return;
  const delta = event.clientX - dragStart; dragStart = event.clientX;
  state.angle += delta * 0.6; updateViewer();
});
app.addEventListener('pointerup', () => { dragStart = null; });
app.addEventListener('pointercancel', () => { dragStart = null; });
window.addEventListener('popstate', () => {
  state.selected = titles.find(item => `#${item.id}` === location.hash)?.id || null;
  render();
  if (!state.selected) window.scrollTo(0, state.scrollY);
});
motionQuery.addEventListener('change', event => { state.staticView = event.matches; updateViewer(); });
state.selected = titles.find(item => `#${item.id}` === location.hash)?.id || null;
render();
