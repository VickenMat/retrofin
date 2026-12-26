'use strict';

const $ = id => document.getElementById(id);
const label = value => String(value ?? '').replaceAll('_', ' ');
const itemLabel = row => [row.title, row.seasonNumber === undefined ? '' : `Season ${row.seasonNumber}`, row.edition].filter(Boolean).join(' · ');
const date = millis => millis ? new Date(millis).toLocaleString() : '—';
const status = message => { $('status').textContent = message; $('status').hidden = !message; };
const wantedMessage = message => { $('wanted-message').textContent = message; };
const jsonHeaders = { 'content-type': 'application/json' };
let current = null;
let activeView = 'overview';
let libraryPage = 1;
let wantedPage = 1;
const wantedSelection = new Set();
let wantedVersion = 0;
let libraryVersion = 0;
let caseVersion = 0;
let compareVersion = 0;
let currentCase;
let visibleLibraryRows = [];
const librarySelection = new Set();
let librarySummary = '';
let visibleWantedRows = [];
let jellyfinTimer;
let jellyfinFormRevision;
let jellyfinRenderVersion = 0;
let jellyfinActionPending = false;
let candidatePage = 1;
let queuePage = 1;
let queueVersion = 0;
let queuePaused = false;
let overviewTimer;
const selectedJobs = new Set();

const localDevelopment = document.body.dataset.localDevelopment === 'true';
let localSessionRequest;

function preference(key, value) {
  try {
    if (value === undefined) return localStorage.getItem(`cover-engine:${key}`);
    localStorage.setItem(`cover-engine:${key}`, value);
  } catch {}
}

const systemTheme = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const selected = $('theme').value;
  document.documentElement.dataset.theme = selected === 'system' ? (systemTheme.matches ? 'dark' : 'light') : selected;
}
const savedTheme = preference('theme');
$('theme').value = ['light', 'dark'].includes(savedTheme) ? savedTheme : 'system';
applyTheme();
systemTheme.addEventListener('change', applyTheme);
$('theme').addEventListener('change', () => { preference('theme', $('theme').value); applyTheme(); });

function applySidebar(compact) {
  document.documentElement.dataset.compact = String(compact);
  $('sidebar-toggle').setAttribute('aria-expanded', String(!compact));
  $('sidebar-toggle').setAttribute('aria-label', compact ? 'Expand sidebar' : 'Collapse sidebar');
}
const phone = matchMedia('(max-width: 760px)');
const syncSidebar = () => applySidebar((preference('compact') ?? String(phone.matches)) === 'true');
syncSidebar();
phone.addEventListener('change', syncSidebar);
const applyFilterLayout = () => { $('library-filters').open = !phone.matches; };
applyFilterLayout();
phone.addEventListener('change', applyFilterLayout);
$('sidebar-toggle').addEventListener('click', () => {
  preference('compact', String(document.documentElement.dataset.compact !== 'true'));
  syncSidebar();
});

function confirmAction(message) {
  const dialog = $('confirmation');
  if (dialog.open) return Promise.resolve(false);
  $('confirmation-message').textContent = message;
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise(resolve => dialog.addEventListener('close', () => resolve(dialog.returnValue === 'confirm'), { once: true }));
}


async function request(path, options = {}) {
  const headers = new Headers(options.headers);
  if (options.method && options.method !== 'GET') headers.set('x-cover-admin', '1');
  return fetch(path, { ...options, headers, mode: 'same-origin', credentials: 'same-origin' });
}

async function responseError(response) {
  let message = response.statusText;
  try { message = (await response.json()).error || message; } catch {}
  return new Error(message || `Request failed (${response.status})`);
}

function showLogin(message = '') {
  $('workspace').hidden = true;
  $('login-section').hidden = false;
  $('login-status').textContent = message;
}

async function readSession() {
  const response = await request('/v1/session');
  if (response.status === 401) return null;
  if (!response.ok) throw await responseError(response);
  return response.json();
}

function ensureLocalSession() {
  if (localSessionRequest) return localSessionRequest;
  localSessionRequest = (async () => {
    const existing = await readSession();
    if (existing) return existing;
    const response = await request('/v1/session/local', { method: 'POST' });
    if (!response.ok) throw await responseError(response);
    return response.json();
  })().finally(() => { localSessionRequest = undefined; });
  return localSessionRequest;
}

async function call(path, options = {}) {
  let response = await request(path, options);
  if (response.status === 401 && localDevelopment && path !== '/v1/session') {
    try {
      // Unauthorized requests are rejected before dispatch, so one retry cannot repeat a mutation.
      await ensureLocalSession();
    } catch (error) {
      showLogin(`Local sign-in failed. ${error.message}`);
      throw error;
    }
    response = await request(path, options);
  }
  if (response.status === 401 && !$('workspace').hidden) {
    showLogin(localDevelopment ? 'Local sign-in expired. Retry the local session.' : 'Session expired. Enter the administrator token.');
  }
  if (!response.ok) throw await responseError(response);
  return response;
}

const get = async path => (await call(path)).json();
const post = (path, data) => call(path, { method: 'POST', headers: jsonHeaders, body: JSON.stringify(data) });
const action = (task, report = status) => async () => {
  try { await task(); } catch (error) { report(error.message); }
};

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(host, title, handler) {
  const control = element('button', title);
  control.type = 'button';
  control.addEventListener('click', handler);
  host.append(control);
  return control;
}

function table(id, headers, rows, empty, actions) {
  const host = $(id);
  if (!rows.length) {
    host.replaceChildren(element('p', empty, 'empty'));
    return;
  }
  const grid = element('table');
  const head = grid.createTHead().insertRow();
  for (const header of headers) {
    const cell = element('th', header);
    cell.scope = 'col';
    head.append(cell);
  }
  const body = grid.createTBody();
  for (const { row, values } of rows) {
    const line = body.insertRow();
    for (const value of values) {
      const cell = line.insertCell();
      if (value instanceof Node) cell.append(value);
      else cell.textContent = String(value ?? '');
    }
    if (actions) {
      const cell = line.insertCell();
      cell.className = 'row-actions';
      actions(row, cell);
    }
  }
  host.replaceChildren(grid);
  host.tabIndex = 0;
}

function preview(img, url) {
  img.hidden = !url;
  if (url) img.src = url;
  else img.removeAttribute('src');
}

function posterImage(img, url) {
  img.loading = 'lazy';
  img.decoding = 'async';
  img.addEventListener('error', () => {
    if (img.closest('.catalog-card')) img.replaceWith(element('div', 'Preview unavailable', 'poster-placeholder'));
    else img.remove();
  }, { once: true });
  img.src = url;
}

function card(title, detail, url, controls) {
  const container = element('article', undefined, 'artwork-card');
  if (url) {
    const img = element('img', undefined, 'preview');
    img.alt = title;
    posterImage(img, url);
    container.append(img);
  }
  const body = element('div', undefined, 'card-body');
  body.append(element('h3', title), element('p', detail, 'muted'));
  if (controls) controls(body);
  container.append(body);
  return container;
}

function titleCell(row) {
  const cell = element('span', undefined, 'title-cell');
  if (row.preview) {
    const image = element('img');
    image.alt = '';
    posterImage(image, row.preview);
    cell.append(image);
  }
  cell.append(document.createTextNode(itemLabel(row)));
  return cell;
}

function surfaceBadges(row) {
  const group = element('div', undefined, 'surface-badges');
  for (const [kind, state] of Object.entries(row.surfaces ?? {})) {
    const badge = element('span', `${kind === 'interior' ? 'Insert' : label(kind)} · ${state === 'verified_retail' ? 'authentic' : label(state)}`, 'surface-badge');
    badge.dataset.state = state;
    group.append(badge);
  }
  return group;
}

function editionOptions(select, versions, editionId) {
  select.replaceChildren(new Option('Default artwork', ''), ...versions.filter(version => version.id)
    .map((version, index) => new Option(version.name || `Edition ${index + 1}`, version.id, false, version.id === editionId)));
}

const pages = {
  overview: 'Overview', library: 'Artwork library', wanted: 'Wanted artwork', queue: 'Processing queue',
  review: 'Review artwork', 'import-media': 'Import artwork', providers: 'Providers', jellyfin: 'Jellyfin', settings: 'Settings'
};
function displayPage(view) {
  const aliases = { directories: 'import-media', inspection: 'review', generation: 'queue' };
  activeView = Object.hasOwn(pages, view) ? view : Object.hasOwn(aliases, view) ? aliases[view] : 'overview';
  $('page-heading').textContent = pages[activeView];
  for (const section of document.querySelectorAll('[data-view]')) section.hidden = section.dataset.view !== activeView;
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === `#${activeView}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

function navigate(view) {
  if (location.hash !== `#${view}`) history.pushState(null, '', `#${view}`);
  status('');
  clearTimeout(overviewTimer);
  clearTimeout(jellyfinTimer);
  displayPage(view);
  $('page-heading').focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', () => {
  if ($('workspace').hidden) return;
  navigate(location.hash.slice(1));
  void refresh();
});

const bleedEdges = ['left', 'top', 'right', 'bottom'];
const readBleed = () => Object.fromEntries(bleedEdges.map(edge => [edge, Number($(`bleed-${edge}`).value)]));

function cuts() {
  const print = $('print-area');
  print.hidden = !current?.crop;
  if (current?.crop) {
    const values = readBleed();
    for (const edge of bleedEdges) {
      const total = ['left', 'right'].includes(edge) ? current.correctedWidth ?? current.width : current.correctedHeight ?? current.height;
      print.style[edge] = `${values[edge] / total * 100}%`;
    }
  }
  for (const [id, input] of [['back-cut', 'back-end'], ['spine-cut', 'spine-end']]) {
    $(id).hidden = !current?.crop;
    if (current?.crop) $(id).style.left = `${Number($(input).value) / (current.correctedWidth ?? current.width) * 100}%`;
  }
}

function show(record) {
  if (current?.id !== record.id) {
    $('approval-edition-control').hidden = true;
    $('approval-edition').replaceChildren(new Option('Default artwork', ''));
  }
  current = record;
  navigate('review');
  $('inspection').open = true;
  $('preview-empty').hidden = true;
  $('crop-fields').hidden = record.kind !== 'full_wrap';
  $('reprocess').hidden = record.kind !== 'full_wrap';
  $('disc-mask').hidden = record.kind !== 'disc' || record.approved || record.pinned || Boolean(record.generation);
  $('disc-mask').textContent = record.discMask ? 'Remove centered disc mask' : 'Apply centered disc mask';
  $('bleed-fields').hidden = record.kind !== 'full_wrap';
  for (const edge of bleedEdges) $(`bleed-${edge}`).value = record.crop?.trim?.[edge] ?? 0;
  const evidence = record.matchEvidence;
  const warnings = [...(record.qualityWarnings ?? []), ...(record.generation?.warnings ?? []),
    ...(evidence ? [`Identity evidence: ${label(evidence.confidence)} · edition ${label(evidence.release)}`] : [])];
  $('inspection-warnings').replaceChildren(...warnings.map(warning => element('li', warning)));
  $('inspection-warnings').hidden = !warnings.length;
  $('back-end').value = record.crop?.backEnd ?? '';
  $('spine-end').value = record.crop?.spineEnd ?? '';
  $('back-end').max = (record.correctedWidth ?? record.width) - 2;
  $('spine-end').max = (record.correctedWidth ?? record.width) - 1;
  $('orientation-controls').hidden = false;
  $('image-rotation').value = record.orientation?.rotation ?? 0;
  $('image-mirror').checked = record.orientation?.mirror ?? false;
  $('preview-original').href = record.variants.original.url;
  $('reject').disabled = false;
  $('pin').checked = record.pinned;
  $('release-form').hidden = false;
  $('release-edition').value = record.release?.edition ?? '';
  $('release-barcode').value = record.release?.upcEan ?? '';
  $('release-region').value = record.release?.region ?? '';
  $('release-format').value = record.release?.physicalFormat ?? '';
  $('release-package').value = record.release?.packageType ?? '';
  $('release-language').value = record.release?.language ?? '';
  $('release-disc-label').hidden = record.kind !== 'disc' || Boolean(record.generation);
  $('release-disc').disabled = Boolean(record.approved || record.pinned);
  $('release-disc').value = record.release?.discNumber ?? '';
  $('verify-release').checked = false;
  $('verify-release-control').hidden = ['generated','verified_retail'].includes(record.authenticity);
  $('details').textContent = JSON.stringify(record, null, 2);
  $('reprocess').disabled = !$('back-end').value || record.kind !== 'full_wrap';
  $('confirm').disabled = false;
  preview($('wrap-image'), record.variants.corrected_1280?.url ?? record.variants.wrap_1280?.url ?? record.variants.original?.url);
  for (const part of ['front', 'spine', 'back', 'disc', 'interior']) {
    const url = record.variants[`${part}_640`]?.url;
    preview($(part), url);
    $(part).closest('figure').hidden = !url;
  }
  cuts();
  status(`${label(record.kind)} · ${record.width} × ${record.height} · ${label(record.authenticity)}`);
}

async function inspect(id, editionId) {
  const record = await get(`/v1/artwork/${encodeURIComponent(id)}`);
  show(record);
  const manifest = await get(`/v1/media/${encodeURIComponent(record.mediaItemId)}/manifest`);
  if (current?.id === id) {
    const versions = manifest.catalog?.versions ?? [];
    $('known-editions').replaceChildren(...versions.filter(version => version.name).map(version => new Option(version.name, version.name)));
    $('approval-edition-control').hidden = !versions.some(version => version.id);
    editionOptions($('approval-edition'), versions, editionId);
  }
  await refresh();
}

async function showCase(mediaId, title, editionId) {
  const version = ++caseVersion;
  navigate('library');
  $('case-title').textContent = title;
  $('jellyfin-case-form').hidden = true;
  $('case-physical').hidden = true;
  $('case-edition-control').hidden = true;
  $('case-history').replaceChildren();
  $('history-title').hidden = true;
  $('case-preview').replaceChildren(element('p', 'Loading surfaces…', 'empty'));
  const id = encodeURIComponent(mediaId);
  const suffix = editionId ? `?editionId=${encodeURIComponent(editionId)}` : '';
  const [manifest, history] = await Promise.all([get(`/v1/media/${id}/manifest${suffix}`), get(`/v1/media/${id}/artwork-history${suffix}`)]);
  if (version !== caseVersion) return;
  currentCase = { mediaId, title, editionId };
  const versions = manifest.catalog?.versions ?? [];
  $('case-edition-control').hidden = !versions.some(row => row.id);
  editionOptions($('case-edition'), versions, editionId);
  $('jellyfin-case-form').hidden = manifest.catalog?.source !== 'jellyfin';
  $('jellyfin-case-type').value = manifest.displayCase === 'uhd' ? 'uhd' : manifest.catalog?.caseOverride ?? '';
  $('case-title').textContent = `${title} · ${label(manifest.displayCase ?? manifest.suggestedCase)}`;
  const spine = element('span', undefined, 'case-spine');
  const cover = element('span', title, 'case-cover');
  for (const [part, host] of [['front', cover], ['spine', spine]]) {
    const texture = manifest.textures[part];
    if (texture) {
      const image = element('img');
      image.alt = `Case ${part}`;
      image.src = texture.url;
      host.replaceChildren(image);
    }
  }
  $('case-physical').replaceChildren(spine, cover);
  $('case-physical').hidden = false;
  $('case-preview').replaceChildren(...['original', 'front', 'spine', 'back', 'disc', 'interior'].map(part => {
    const texture = manifest.textures[part];
    const provenance = manifest.surfaceProvenance?.[part];
    const detail = texture ? `${label(provenance?.authenticity ?? texture.authenticity)} · ${texture.width} × ${texture.height}`
      : part === 'front' && manifest.presentation === 'basic' ? 'Catalog poster · basic case' : 'Missing';
    const thumbnail = part === 'original' ? undefined : texture?.url.replace(/_1280$/, '_400');
    return card(({ original: 'Full wrap', interior: 'Insert' })[part] ?? part[0].toUpperCase() + part.slice(1), detail, thumbnail, host => {
      if (texture) button(host, 'Inspect', action(() => inspect(texture.artworkId, editionId)));
      button(host, texture ? 'Import replacement' : 'Import', action(async () => {
        navigate('import-media');
        await renderDirectories();
        pickMedia('media', { mediaId, title });
        $('import-kind').value = part === 'original' ? 'full_wrap' : part;
        $('file').focus();
      }));
    });
  }));
  $('history-title').hidden = !history.length;
  if (history.length) table('case-history', ['Surface', 'Replaced', 'Actions'], history.map(row => ({
    row, values: [label(row.kind), date(row.replacedAt)]
  })), '', (row, host) => {
    button(host, 'Inspect', action(() => inspect(row.artworkId, editionId)));
    button(host, 'Restore', action(async () => {
      if (!await confirmAction(`Restore the previous ${label(row.kind)} selection?`)) return;
      await post(`/v1/artwork/${row.artworkId}/confirm`, { pin: false, editionId });
      await showCase(mediaId, title, editionId);
      status('Previous selection restored.');
    }));
  });
  await renderLibrary();
  if (activeView === 'library') $('case-surfaces').scrollIntoView({ block: 'nearest' });
}

const libraryFilters = { q: 'artwork-search', libraryId: 'library-source', mediaType: 'library-type', primaryGenre: 'library-genre',
  edition: 'library-edition', region: 'library-region', country: 'library-country', language: 'library-language', caseFormat: 'library-case', complete: 'library-coverage',
  provenance: 'library-provenance', pinned: 'library-pin', reviewStatus: 'library-review', sort: 'library-sort' };
function libraryParams() {
  const params = new URLSearchParams({ page: libraryPage });
  for (const [key, control] of Object.entries(libraryFilters)) if ($(control).value) params.set(key, $(control).value);
  return params;
}

async function renderLibrary() {
  const version = ++libraryVersion;
  const [result, connection] = await Promise.all([
    get(`/v1/admin/library/catalog?${libraryParams()}&thumbnails=1`), get('/v1/admin/jellyfin?summary=0')
  ]);
  if (version !== libraryVersion) return;
  const source = $('library-source').value;
  $('library-source').replaceChildren(new Option('All libraries', ''), ...(connection.libraries ?? []).map(row =>
    new Option(row.title, row.id, false, row.id === source)));
  libraryPage = result.page;
  visibleLibraryRows = result.items;
  $('library-posters').hidden = !result.items.some(row => row.basicArtwork && !row.preview);
  librarySummary = `${catalogLabel(result.catalogSource)} · ${result.total.toLocaleString()} titles · Page ${result.page} of ${result.pages}`;
  updateLibrarySelection();
  $('library-prev').disabled = result.page <= 1;
  $('library-next').disabled = result.page >= result.pages;
  $('library-bulk').disabled = !result.total;
  const host = $('library-list');
  const tableMode = $('library-layout').value === 'table';
  host.className = tableMode ? 'scroll' : 'artwork-grid';
  const empty = result.catalogSource === 'jellyfin' && !connection.ready
    ? 'Connect Jellyfin and synchronize a library to browse titles.' : 'No titles match these filters.';
  const openCase = (item, node) => {
    const control = element('input');
    control.type = 'checkbox';
    control.checked = librarySelection.has(item.mediaId);
    control.setAttribute('aria-label', `Select ${itemLabel(item)}`);
    control.addEventListener('change', () => {
      if (control.checked) librarySelection.add(item.mediaId);
      else librarySelection.delete(item.mediaId);
      updateLibrarySelection();
    });
    node.append(control);
    button(node, 'Case surfaces', action(() => showCase(item.mediaId, itemLabel(item))));
  };
  if (tableMode) {
    table('library-list', ['Title', 'Year', 'Genre', 'Coverage', 'Provenance', 'Edition / region', 'Case', 'Updated', 'Pinned', 'Review', 'Actions'],
      result.items.map(row => ({ row, values: [titleCell(row), row.year, row.primaryGenre, surfaceBadges(row),
        row.provenance.map(label).join(', '), [row.edition, row.region].filter(Boolean).join(' · '), label(row.caseFormat), date(row.updated),
        row.pinned ? 'Yes' : '', row.reviewStatus === 'needs_review' ? 'Pending' : ''] })), empty, openCase);
  } else {
    host.removeAttribute('tabindex');
    host.replaceChildren(...result.items.map(item => {
      const poster = card(itemLabel(item), [item.year, label(item.mediaType), item.complete ? 'Complete' : 'Missing surfaces',
        item.pinned ? 'Pinned' : '', item.reviewStatus === 'needs_review' ? 'Needs review' : ''].filter(Boolean).join(' · '),
        item.preview, node => openCase(item, node));
      poster.classList.add('catalog-card');
      poster.querySelector('.card-body').append(surfaceBadges(item));
      if (!item.preview) poster.prepend(element('div', item.basicArtwork ? 'Basic case' : 'No cover', 'poster-placeholder'));
      return poster;
    }));
    if (!result.items.length) host.append(element('p', empty, 'empty'));
  }
}

function updateLibrarySelection() {
  $('library-count').textContent = `${librarySummary} · ${librarySelection.size.toLocaleString()} selected`;
  $('library-generate-selected').disabled = !librarySelection.size;
}

function wantedParams() {
  const params = new URLSearchParams({ page: wantedPage, scope: $('wanted-authentic').checked ? 'authentic' : 'usable' });
  const filters = { q: 'wanted-search', sort: 'wanted-sort', mediaType: 'wanted-type', kind: 'wanted-kind', caseFormat: 'wanted-case',
    availability: 'wanted-status', reviewStatus: 'wanted-review', generationStatus: 'wanted-job-status', issue: 'wanted-issue' };
  for (const [key, id] of Object.entries(filters)) if ($(id).value && $(id).value !== 'item') params.set(key, $(id).value);
  if ($('wanted-ignored').checked) params.set('ignored', '1');
  return params;
}

function pickMedia(id, row) {
  const select = $(id);
  const option = new Option(itemLabel(row), row.mediaId ?? row.id, true, true);
  select.replaceChildren(option);
  $(`${id}-search`).value = row.title;
}
async function searchPicker(id) {
  const search = $(`${id}-search`);
  const q = search.value;
  const params = new URLSearchParams({ q, pageSize: 30 });
  const { items } = await get(`/v1/admin/catalog?${params}`);
  if (search.value !== q) return;
  const previous = $(id).value;
  const options = items.map(item => new Option(itemLabel(item), item.id, false, item.id === previous));
  $(id).replaceChildren(...(options.length ? options : [new Option('No matching titles', '')]));
}

async function renderWanted() {
  const version = ++wantedVersion;
  const params = wantedParams();
  const result = await get(`/v1/admin/wanted?${params}&thumbnails=1`);
  if (version !== wantedVersion) return;
  wantedPage = result.page;
  visibleWantedRows = result.items;
  $('wanted-posters').hidden = !result.items.some(row => row.basicArtwork && !row.preview);
  const scope = params.get('scope');
  const ignored = params.has('ignored');
  const field = ignored ? (scope === 'authentic' ? 'ignoredAuthentic' : 'ignoredUsable') : scope;
  const summary = `${catalogLabel(result.catalogSource)} · ${result.total} matches of ${result.catalogTotal} titles · Page ${result.page} of ${result.pages}`;
  const open = Object.entries(result.counts[scope]).map(([key, count]) => `${label(key)} ${count}`).join(' · ');
  const updateCount = () => { $('wanted-counts').textContent = `${summary} · ${wantedSelection.size} selected. Open warnings: ${open}`; };
  updateCount();
  $('wanted-prev').disabled = result.page <= 1;
  $('wanted-next').disabled = result.page >= result.pages;
  $('wanted-ignore').textContent = ignored ? 'Restore selected warnings' : 'Ignore selected warnings';
  $('wanted-ignore').disabled = !$('wanted-kind').value && !params.has('issue');
  $('wanted-bulk').disabled = !result.total;
  table('wanted-list', ['Title', 'Year', 'Type', 'Case', 'Artwork', 'Warnings', 'Actions'],
    result.items.map(row => {
      const issue = params.get('issue');
      const warnings = issue ? (ignored ? row.ignoredIssues : row.issues)[issue] : row[field];
      return { row, values: [titleCell(row), row.year, label(row.mediaType), label(row.caseFormat), surfaceBadges(row),
        warnings.map(warning => label(warning === 'item' ? issue : warning)).join(', ')] };
    }),
    result.catalogSource === 'jellyfin' && !result.catalogTotal
      ? 'Artwork warnings appear after Jellyfin publishes catalog titles.' : 'No artwork warnings match these filters.', (row, td) => {
      const checkbox = element('input');
      checkbox.type = 'checkbox';
      checkbox.checked = wantedSelection.has(row.mediaId);
      checkbox.setAttribute('aria-label', `Select ${itemLabel(row)}`);
      checkbox.addEventListener('change', () => {
        if (checkbox.checked) wantedSelection.add(row.mediaId);
        else wantedSelection.delete(row.mediaId);
        updateCount();
      });
      td.append(checkbox);
      button(td, 'Import', action(async () => {
        navigate('import-media');
        pickMedia('media', row);
        const kind = $('wanted-kind').value;
        $('import-kind').value = !kind || kind === 'season_packaging' || kind === 'item' ? 'full_wrap' : kind;
        $('file').focus();
        await renderDirectories();
      }));
      button(td, 'Case surfaces', action(() => showCase(row.mediaId, itemLabel(row))));
      button(td, 'Generate missing', action(() => requestGeneration(row.mediaId)));
      if (row.candidateId) button(td, 'Review', action(() => inspect(row.candidateId)));
      if (row.generationStatus === 'failed') button(td, 'Retry generation', action(async () => {
        await post(`/v1/admin/generation/jobs/${row.generationJobId}/retry`);
        await renderWanted();
      }));
    });
}

async function requestGeneration(mediaIds, kinds, explicit = false, batch = false) {
  const bulk = Array.isArray(mediaIds);
  if (!bulk && !mediaIds) throw new Error('Choose a title first.');
  await post(`/v1/admin/generation${bulk ? '/bulk' : ''}`, {
    ...(bulk ? { mediaIds } : { mediaId: mediaIds }), kinds, explicit, review: true, useCatalogPoster: $('generate-poster').checked, template: $('template').value || undefined
  });
  if (!batch) { status('Generation requested. Track progress in Queue, then approve candidates in Review.'); await refresh(); }
}

async function bulkGeneration(ids) {
  if (!ids.length) throw new Error('Select at least one title.');
  if (ids.length > 2000) throw new Error('Narrow the selection to at most 2,000 titles per request.');
  const estimate = await get('/v1/admin/generation/estimate');
  const cost = estimate ? ` Recent jobs took about ${seconds(estimate.medianMs)} per title (median of ${estimate.samples}).` : '';
  if (!await confirmAction(`Request artwork generation for ${ids.length.toLocaleString()} titles?${cost}`)) return;
  for (let i = 0; i < ids.length; i += 100) await requestGeneration(ids.slice(i, i + 100), undefined, false, true);
  status(`Generation requested for ${ids.length} titles. Track progress in Queue, then approve candidates in Review.`);
  await refresh();
}

const numeric = value => Number(value ?? 0).toLocaleString();
const size = bytes => `${(bytes / (1024 * 1024)).toLocaleString(undefined, { maximumFractionDigits: 1 })} MiB`;
const seconds = ms => typeof ms === 'number' ? `${(ms / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 })} s` : 'Unavailable';

async function renderOverview() {
  clearTimeout(overviewTimer);
  const data = await get('/v1/admin/overview');
  const totals = [['Movies', data.counts.movie], ['Series', data.counts.series], ['Seasons', data.counts.season], ['Collections', data.counts.collection],
    ['Jellyfin posters', data.jellyfinPosters], ['Titles with approvals', data.approvedTitles], ['No usable artwork', data.missingArtwork]];
  const processing = [['Awaiting review', data.needsReview], ['Queued', (data.jobs.queued ?? 0) + (data.jobs.retry ?? 0)],
    ['Running', data.jobs.running], ['Completed', data.jobs.complete], ['Failed', data.jobs.failed]];
  for (const [section, metrics] of [['overview-metrics', totals], ['overview-jobs', processing]]) {
    $(section).replaceChildren(...metrics.map(([name, value]) => {
      const entry = element('div', undefined, 'metric');
      entry.append(element('dt', name), element('dd', numeric(value)));
      return entry;
    }));
  }
  table('overview-coverage', ['Surface', 'Usable', 'Authentic', 'Generated', 'Missing'],
    Object.entries(data.coverage).map(([kind, counts]) => ({
      values: [kind === 'interior' ? 'Insert' : label(kind), ...['usable', 'authentic', 'generated', 'missing'].map(key => numeric(counts[key]))]
    })), 'No artwork coverage available.');
  const connection = data.jellyfin;
  $('overview-jellyfin').textContent = connection
    ? `${connection.ready ? 'Catalog connected' : 'Catalog unavailable'} · Last sync ${date(connection.lastSync)} · ${connection.automatic ? `Next sync ${date(connection.nextSync)}` : 'Scheduled sync off'}`
    : 'No Jellyfin server configured.';
  $('overview-resources').replaceChildren(...[
    ['Source originals', size(data.originalBytes)], ['Approved derivatives', size(data.storage?.approved.derivativeBytes)],
    ['Candidate artwork', size((data.storage?.candidate.originalBytes ?? 0) + (data.storage?.candidate.derivativeBytes ?? 0))],
    ['Rejected artwork', size((data.storage?.rejected.originalBytes ?? 0) + (data.storage?.rejected.derivativeBytes ?? 0))],
    ['Tracked derivatives', size(data.cacheBytes)], ['SQLite data', size(data.resources.databaseBytes)],
    ['Process memory', size(data.resources.rss)], ['Process CPU', data.resources.cpuPercent === null ? 'Awaiting sample' : `${data.resources.cpuPercent}%`],
    ['Uptime', seconds(data.resources.uptimeMs)], ['Processing profile', `${data.resources.profile} · ${data.resources.workers} worker(s)`]
  ].flatMap(([name, value]) => [element('dt', name), element('dd', value)]));
  table('overview-activity', ['Title or source', 'Job', 'Status', 'Updated'], data.recent.map(row => ({
    values: [row.title ?? row.filename ?? row.media_id, label(row.type), label(row.status), date(row.updated)]
  })), 'No processing activity yet.');
  if (activeView === 'overview' && !document.hidden) overviewTimer = setTimeout(action(renderOverview), 30000);
}

async function renderDirectories() {
  const roots = await get('/v1/admin/import-directories');
  table('directory-list', ['Directory', 'State', 'Interval', 'Last scan', 'Error', 'Actions'],
    roots.map(row => ({ row, values: [row.label, row.enabled ? 'Watching' : 'Disabled', `${row.intervalMs / 60000} min`, date(row.lastScan), row.lastError] })),
    'No watched directories configured.', (row, td) => {
      if (!row.enabled) return;
      for (const [name, command] of [['Scan', 'scan'], ['Disable', 'disable']]) button(td, name, action(async () => {
        if (command === 'disable' && !await confirmAction(`Stop watching ${row.label}?`)) return;
        await post(`/v1/admin/import-directories/${row.id}/${command}`);
        await renderDirectories();
      }));
    });
}

const reviewParts = ['front', 'spine', 'back', 'disc', 'interior'];
let reviewTitles = [];
let reviewMedia = '';
let reviewEdition = '';
let reviewLoad = 0;
let reviewModel;
const reviewPicks = new Map();
const reviewChecks = new Set();
const surfaceLabel = kind => kind === 'interior' ? 'Paper insert' : label(kind);
const variantUrl = (record, kind) => record?.variants?.[`${kind}_640`]?.url ?? record?.variants?.[kind]?.url;
const reviewRendition = (record, kind, edge = 640) => record?.variants?.[`${kind}_${edge}`] ?? record?.variants?.[kind];
const textureFacts = texture => texture
  ? [`${texture.width} × ${texture.height}`, texture.format?.toUpperCase(), `${(texture.bytes / 1024).toFixed(1)} KiB`, texture.revision?.slice(0, 10)].filter(Boolean).join(' · ')
  : '';
const reviewCandidateLabel = record => record.generation
  ? `${record.generation.templateVersion >= 15 ? 'CE-22' : record.generation.templateVersion >= 14 ? 'CE-21' : record.generation.templateVersion >= 12 ? 'CE-20' : record.generation.templateVersion >= 11 ? 'CE-19' : record.generation.templateVersion >= 10 ? 'CE-18' : record.generation.templateVersion >= 9 ? 'CE-17' : record.generation.templateVersion >= 8 ? 'CE-16' : record.generation.templateVersion >= 6 ? 'CE-15' : record.generation.templateVersion === 5 ? 'CE-14' : 'CE-13'}${record.generation.composition ? ` · ${label(record.generation.composition)}` : ''}`
  : record.authenticity === 'verified_retail' ? 'Verified retail' : label(record.authenticity);

function reviewImage(url, alt, kind = '', lazy = false) {
  const missing = () => element('div', `No ${surfaceLabel(kind).toLowerCase()}`, 'packaging-placeholder');
  if (!url) return missing();
  const image = element('img');
  image.alt = alt;
  image.decoding = 'async';
  if (lazy) image.loading = 'lazy';
  image.addEventListener('error', () => image.replaceWith(element('div',
    `${surfaceLabel(kind)} preview unavailable`, 'packaging-placeholder')), { once: true });
  image.src = url;
  return image;
}

function packagingStage(data, proposed) {
  const mode = $('packaging-layer').value;
  const imported = data.records.find(record => record.id === $('packaging-wrap-choice').value);
  const active = data.selected?.find(record => record.id === data.current.selectedArtworkId);
  const activeWrap = data.selected?.find(record => record.kind === 'full_wrap' &&
    ['back','spine','front'].every(kind => record.id === data.current.textures[kind]?.artworkId));
  const formatClass = (record, fallback) => /bluray|uhd/.test(record?.release?.physicalFormat ?? record?.generation?.template ?? fallback ?? '')
    ? 'packaging-bluray' : 'packaging-dvd';
  const current = kind => data.current.textures[kind]?.url ?? (kind === 'front' ? data.poster : undefined);
  const preview = kind => (['back','spine','front'].includes(kind) ? variantUrl(imported, kind) : undefined)
    ?? variantUrl(proposed.get(kind), kind) ?? current(kind);
  const view = (heading, cls, parts, source, wrap) => {
    const figure = element('figure', undefined, 'packaging-view');
    const frame = element('div', undefined, cls);
    if (cls === 'packaging-wrap' && wrap?.crop) {
      const trim = wrap.crop.trim ?? {};
      const [back, spine, front] = [wrap.crop.backEnd - (trim.left ?? 0), wrap.crop.spineEnd - wrap.crop.backEnd,
        (wrap.correctedWidth ?? wrap.width) - wrap.crop.spineEnd - (trim.right ?? 0)];
      const height = (wrap.correctedHeight ?? wrap.height) - (trim.top ?? 0) - (trim.bottom ?? 0);
      if ([back, spine, front, height].every(n => Number.isFinite(n) && n > 0)) {
        frame.style.gridTemplateColumns = [back, spine, front].map(value => `minmax(0,${value}fr)`).join(' ');
        frame.style.aspectRatio = `${back + spine + front} / ${height}`;
      }
    }
    for (const kind of parts) {
      const slot = element('div', undefined, `packaging-${kind}`);
      slot.append(reviewImage(source(kind), `${data.title} ${surfaceLabel(kind)}`, kind));
      frame.append(slot);
    }
    figure.append(frame, element('figcaption', heading));
    return figure;
  };
  let containers;
  const wrapParts = ['back','spine','front'];
  const currentCase = formatClass(active, data.previewCase);
  const proposedCase = formatClass(imported ?? proposed.get('back') ?? active, data.previewCase);
  if (mode === 'compare' || mode === 'shelf') {
    const parts = mode === 'compare' ? wrapParts : ['spine'];
    const cls = mode === 'compare' ? 'packaging-wrap' : 'packaging-shelf';
    containers = element('div', undefined, `packaging-comparison packaging-${mode}-mode`);
    for (const [heading, source, wrap, format] of [
      ['Current viewer delivery', current, activeWrap, currentCase],
      ['Proposed artwork', preview, imported, proposedCase]
    ]) {
      const frame = element('div', undefined, `packaging-views ${format}`);
      frame.append(view(heading, cls, parts, source, wrap));
      containers.append(frame);
    }
  } else {
    const source = mode === 'current' ? current : preview;
    containers = element('div', undefined, `packaging-views ${mode === 'current' ? currentCase : proposedCase}${mode === 'details' ? ' packaging-details' : ''}`);
    const wrap = view('Assembled wrap', 'packaging-wrap', wrapParts, source, mode === 'current' ? activeWrap : imported);
    const cases = element('div', undefined, 'packaging-cases');
    cases.append(view('Closed case', 'packaging-closed', ['spine','front'], source), view('Open case', 'packaging-open', ['interior','disc'], source));
    containers.append(wrap, cases);
  }
  const currentRelease = active?.release;
  const proposedRelease = imported?.release;
  if (proposedRelease && currentRelease && ['physicalFormat', 'upcEan', 'region', 'edition'].some(key =>
    currentRelease[key] && proposedRelease[key] && currentRelease[key] !== proposedRelease[key])) {
    containers.prepend(element('p', 'The imported wrap differs from the current release. Verify the physical edition before approval.', 'muted'));
  }
  $('packaging-stage').replaceChildren(containers);
}

function packagingCards(data, changedKind) {
  const host = $('packaging-surfaces');
  const proposed = changedKind ? data.proposed : new Map();
  if (!changedKind) host.replaceChildren();
  for (const kind of changedKind ? [changedKind] : reviewParts) {
    const choices = data.records.filter(record => !record.approved && record.kind === kind);
    const old = data.records.find(record => record.kind === kind && [9,10,11].includes(record.generation?.templateVersion));
    const current = data.current.textures[kind];
    const baseline = current?.url ?? (kind === 'front' ? data.poster : undefined);
    const pick = choices.find(record => record.id === reviewPicks.get(kind)) ??
      choices.find(record => record.generation?.composition === 'cinematic') ?? choices[0];
    if (pick) { proposed.set(kind, pick); reviewPicks.set(kind, pick.id); }
    else reviewPicks.delete(kind);
    const article = element('article', undefined, `packaging-panel packaging-panel-${kind}`);
    const heading = element('h3', surfaceLabel(kind));
    const choicesLabel = element('label', `${surfaceLabel(kind)} candidate`);
    const select = element('select');
    select.disabled = !choices.length;
    select.replaceChildren(...(choices.length ? choices.map((row, index) => new Option(`${reviewCandidateLabel(row)}${(row.release?.discNumber ?? row.generation?.discNumber) > 1 ? ` · Disc ${row.release?.discNumber ?? row.generation?.discNumber}` : ''} · ${index + 1}`, row.id, false, row.id === pick?.id)) : [new Option('No proposed artwork', '')]));
    select.addEventListener('change', () => { reviewPicks.set(kind, select.value); packagingCards(data, kind); $('packaging-surfaces').querySelector(`[data-picker="${kind}"]`)?.focus(); });
    select.dataset.picker = kind;
    choicesLabel.append(select);
    const candidateControls = element('div');
    candidateControls.append(choicesLabel);
    if (choices.length > 1) {
      const nav = element('div', undefined, 'candidate-steps');
      const index = choices.findIndex(record => record.id === pick?.id);
      for (const [text, step] of [['Previous', -1], ['Next', 1]]) {
        const target = choices[index + step];
        const control = button(nav, text, () => {
          reviewPicks.set(kind, target.id);
          packagingCards(data, kind);
          $('packaging-surfaces').querySelector(`[data-picker="${kind}"]`)?.focus();
        });
        control.disabled = !target;
        control.setAttribute('aria-label', `${text} ${surfaceLabel(kind).toLowerCase()} candidate`);
      }
      candidateControls.append(nav);
    }
    const checkLabel = element('label', `Select ${surfaceLabel(kind)}`);
    const check = element('input');
    check.type = 'checkbox';
    check.checked = reviewChecks.has(kind);
    check.addEventListener('change', () => {
      if (check.checked) reviewChecks.add(kind);
      else reviewChecks.delete(kind);
      reviewButtons();
    });
    checkLabel.prepend(check);
    const compare = element('div', undefined, 'packaging-compare');
    const tile = (url, labelText, texture) => {
      const figure = element('figure');
      const caption = element('figcaption', labelText);
      if (texture) caption.append(element('small', textureFacts(texture), 'texture-facts'));
      figure.append(reviewImage(url, `${data.title} ${labelText} ${surfaceLabel(kind)}`, kind, true), caption);
      return figure;
    };
    const pinned = data.selected?.some(record => record.id === current?.artworkId && record.pinned);
    const currentLabel = current ? `Approved${pinned ? ' · Pinned' : ''} · ${label(current.authenticity)} · ${data.current.surfaceProvenance?.[kind]?.selection ?? 'default'}`
      : baseline ? 'Current · Jellyfin poster' : 'Current';
    compare.append(tile(baseline, currentLabel, current));
    if (pick) {
      const rendition = reviewRendition(pick, kind);
      compare.append(tile(variantUrl(pick, kind), reviewCandidateLabel(pick), rendition && { ...rendition, format: rendition.format ?? 'WebP' }));
    }
    article.append(heading, compare, candidateControls, checkLabel);
    if (old && kind !== 'front' && old.id !== pick?.id && old.id !== current?.artworkId) {
      const history = element('details');
      history.append(element('summary', 'Earlier design'));
      history.addEventListener('toggle', () => {
        if (history.open && !history.querySelector('figure')) {
          const rendition = reviewRendition(old, kind, 400);
          history.append(tile(rendition?.url, reviewCandidateLabel(old), rendition));
        }
      });
      article.append(history);
    }
    if (pick) {
      const provenance = element('p', [label(pick.provider), `${pick.width} × ${pick.height}`, ...new Set((pick.generation?.sources ?? []).map(source => `${label(source.provider)} ${source.role}`))].join(' · '), 'muted');
      article.append(provenance);
      if (pick.provenanceNote) article.append(element('p', pick.provenanceNote, 'muted'));
      if (pick.generation?.warnings?.length) {
        const details = element('details');
        details.append(element('summary', `Preflight warnings (${pick.generation.warnings.length})`));
        const list = element('ul');
        for (const warning of pick.generation.warnings) list.append(element('li', warning));
        details.append(list);
        article.append(details);
      }
      button(article, 'Inspect source', action(() => inspect(pick.id, reviewEdition)));
    }
    if (changedKind) host.querySelector(`.packaging-panel-${kind}`)?.replaceWith(article);
    else host.append(article);
  }
  data.proposed = proposed;
  packagingStage(data, proposed);
  reviewButtons();
}

function reviewButtons() {
  const candidateSelected = [...reviewChecks].some(kind => reviewPicks.has(kind));
  $('packaging-approve').disabled = !candidateSelected;
  $('packaging-reject').disabled = !candidateSelected;
  $('packaging-regenerate').disabled = !reviewChecks.size;
}

async function packagingLoad() {
  const version = ++reviewLoad;
  const mediaId = reviewMedia;
  if (!mediaId) {
    reviewModel = undefined;
    $('packaging-title').textContent = 'Packaging review';
    $('packaging-summary').textContent = 'Import artwork or generate candidates to review a title.';
    $('packaging-actions').hidden = true;
    $('packaging-delivery').textContent = '';
    $('packaging-identity').hidden = true;
    $('packaging-delivery-check').hidden = true;
    $('packaging-layer').disabled = true;
    $('packaging-wrap-control').hidden = true;
    for (const id of ['packaging-stage', 'packaging-surfaces', 'packaging-wraps']) $(id).replaceChildren();
    $('packaging-history').hidden = true;
    $('packaging-wordmark').hidden = true;
    return;
  }
  const route = `/v1/admin/review/${encodeURIComponent(mediaId)}`;
  const data = await get(reviewEdition ? `${route}?editionId=${encodeURIComponent(reviewEdition)}` : route);
  if (version !== reviewLoad) return;
  const previousMapping = reviewModel?.nativeCss;
  reviewModel = data;
  const deliveryCheck = $('packaging-delivery-check');
  deliveryCheck.hidden = false;
  deliveryCheck.open = false;
  $('packaging-delivery-result').textContent = '';
  $('packaging-delivery-surfaces').replaceChildren();
  $('packaging-layer').disabled = false;
  const delivered = reviewParts.filter(kind => data.current.textures[kind]).map(surfaceLabel);
  $('packaging-delivery').title = data.current.revision ?? '';
  $('packaging-delivery').textContent = [
    data.delivery.grantsConfigured ? 'Viewer bridge ready for Project A' : 'Viewer bridge requires server configuration',
    delivered.length ? `Approved delivery: ${delivered.join(', ')}` : 'No approved textures',
    data.poster ? 'Front: Jellyfin Primary' : '',
    data.current.revision ? `Revision ${data.current.revision.slice(0, 12)}` : ''
  ].filter(Boolean).join(' · ');
  const native = data.nativeCss;
  const approvedRelease = activeRelease(data.selected, data.current.selectedArtworkId);
  $('packaging-identity').hidden = false;
  const idLabels = { tmdb: 'TMDB', imdb: 'IMDb', tvdb: 'TVDB', wikidata: 'Wikidata' };
  const nativeStored = native.surfaces.filter(surface => surface.status === 'stored');
  $('packaging-identity-fields').replaceChildren(...[
    ['Jellyfin item', native.mediaId],
    ['Original title', native.identity.originalTitle],
    ...Object.entries(native.identity.ids ?? {}).filter(([, value]) => value).map(([key, value]) => [idLabels[key] ?? key, value]),
    ['Physical release', approvedRelease || 'Unverified'],
    ['CSS mapping', nativeStored.length ? `${nativeStored.length} approved surfaces. Viewer gateway required.` : 'Uses the base theme fallback'],
    ['Missing stored surfaces', native.surfaces.filter(surface => surface.status === 'fallback').map(surface => surfaceLabel(surface.kind)).join(', ')],
    ['Referenced texture data', size(nativeStored.reduce((total, surface) => total + surface.texture.bytes, 0))]
  ].filter(([, value]) => value).flatMap(([name,value]) => [element('dt', name),element('dd', value)]));
  $('export-current-css').disabled = !nativeStored.length;
  $('export-mirror-css').disabled = !nativeStored.length;
  if (previousMapping?.mediaId !== native.mediaId || previousMapping?.editionId !== native.editionId) {
    $('mirror-item').value = '';
    $('mirror-edition').value = '';
    $('mirror-result').textContent = '';
    $('review-source-result').textContent = '';
  }
  $('mirror-edition').disabled = !native.editionId;
  $('packaging-title').textContent = data.title;
  $('packaging-summary').textContent = [data.year, data.current.displayCase && label(data.current.displayCase), `${data.records.filter(record => !record.approved).length} candidates`].filter(Boolean).join(' · ');
  editionOptions($('packaging-edition'), data.versions, reviewEdition);
  $('packaging-edition').disabled = !data.versions.some(item => item.id);
  $('packaging-actions').hidden = false;
  $('packaging-wordmark').hidden = false;
  const index = reviewTitles.findIndex(title => title.id === mediaId);
  $('packaging-prev').disabled = index <= 0;
  $('packaging-next').disabled = index < 0 || index >= reviewTitles.length - 1;
  const wrapChoices = data.records.filter(record => record.kind === 'full_wrap' && !record.approved);
  const wrapChoice = $('packaging-wrap-choice');
  wrapChoice.replaceChildren(new Option('Use individual surfaces', ''), ...wrapChoices.map((record, index) => new Option(
    `${reviewCandidateLabel(record)} · ${record.release?.edition ?? `Candidate ${index + 1}`}`, record.id)));
  $('packaging-wrap-control').hidden = !wrapChoices.length;
  packagingCards(data);
  const wraps = $('packaging-wraps');
  wraps.replaceChildren();
  for (const record of data.records.filter(record => record.kind === 'full_wrap')) {
    button(wraps, `Inspect ${reviewCandidateLabel(record)} wrap`, action(() => inspect(record.id, reviewEdition)));
  }
  $('packaging-history').hidden = !data.history.length;
  $('packaging-history-items').replaceChildren(...data.history.map(previous => {
    const row = element('p', `${surfaceLabel(previous.kind)} · ${date(previous.replacedAt)} `);
    button(row, 'Restore', action(async () => {
      if (!await confirmAction(`Restore this previous ${surfaceLabel(previous.kind)} selection?`)) return;
      await post(route, { action: 'restore', editionId: reviewEdition, artworkIds: [previous.artworkId] });
      await packagingLoad();
      status('Previous artwork restored.');
    }));
    return row;
  }));
}

async function reviewWorkspace() {
  const { items } = await get('/v1/admin/review/titles');
  reviewTitles = items;
  if (!items.some(item => item.id === reviewMedia)) reviewMedia = items[0]?.id ?? '';
  $('packaging-media').replaceChildren(...items.map(item => new Option([item.title, item.year].filter(Boolean).join(' · '), item.id, false, item.id === reviewMedia)));
  $('packaging-media').disabled = !items.length;
  await packagingLoad();
}

async function selectPackaging(id) {
  reviewMedia = id;
  reviewEdition = '';
  reviewChecks.clear();
  reviewPicks.clear();
  $('packaging-media').value = id;
  await packagingLoad();
}

$('packaging-delivery-check').addEventListener('toggle', action(async () => {
  if (!$('packaging-delivery-check').open || !reviewModel) return;
  const currentLoad = reviewLoad;
  $('packaging-delivery-result').textContent = 'Checking the selected case textures…';
  $('packaging-delivery-surfaces').replaceChildren();
  const suffix = reviewEdition ? `?editionId=${encodeURIComponent(reviewEdition)}` : '';
  try {
    const state = await get(`/v1/admin/review/${encodeURIComponent(reviewMedia)}/delivery${suffix}`);
    if (currentLoad !== reviewLoad) return;
    $('packaging-delivery-result').textContent = `Delivered revision ${state.revision.slice(0, 12)}`;
    const statusLabels = { readable: 'Readable', catalog: 'Jellyfin Primary', unavailable: 'Preview file unavailable',
      size_mismatch: 'Preview file length differs from the saved record', missing: 'No approved texture' };
    $('packaging-delivery-surfaces').replaceChildren(...state.checks.map(check => element('li',
      [surfaceLabel(check.kind), statusLabels[check.status] ?? label(check.status), check.bytes === undefined ? '' : textureFacts(check)].filter(Boolean).join(' · '))));
  } catch (error) {
    if (currentLoad === reviewLoad) $('packaging-delivery-result').textContent = error.message;
  }
}));
$('packaging-media').addEventListener('change', action(() => selectPackaging($('packaging-media').value)));
for (const [id, step] of [['packaging-prev', -1], ['packaging-next', 1]]) {
  $(id).addEventListener('click', action(() => {
    const index = reviewTitles.findIndex(item => item.id === reviewMedia) + step;
    if (reviewTitles[index]) return selectPackaging(reviewTitles[index].id);
  }));
}
$('packaging-edition').addEventListener('change', action(async () => {
  reviewEdition = $('packaging-edition').value;
  reviewChecks.clear();
  reviewPicks.clear();
  await packagingLoad();
}));
for (const control of ['packaging-layer', 'packaging-wrap-choice']) {
  $(control).addEventListener('change', () => { if (reviewModel) packagingStage(reviewModel, reviewModel.proposed); });
}
$('packaging-zoom').addEventListener('change', () => { $('packaging-canvas').dataset.zoom = $('packaging-zoom').value; });
$('packaging-wordmark-save').addEventListener('click', action(async () => {
  const file = $('packaging-wordmark-file').files[0];
  if (!reviewMedia || !file) throw new Error('Choose a title and a transparent PNG.');
  await call(`/v1/admin/review/${reviewMedia}/wordmark`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: file });
  $('packaging-wordmark-file').value = '';
  status('Title lettering saved for future generation when Jellyfin has no logo.');
}));
for (const command of ['approve','reject','regenerate']) {
  $(`packaging-${command}`).addEventListener('click', action(async () => {
    if (!reviewModel || !reviewChecks.size) return;
    const mediaId = reviewMedia;
    const editionId = reviewEdition;
    const kinds = [...reviewChecks].filter(kind => command === 'regenerate' || reviewPicks.has(kind));
    const artworkIds = kinds.map(kind => reviewPicks.get(kind)).filter(Boolean);
    if (!await confirmAction(`${command[0].toUpperCase()}${command.slice(1)} ${kinds.length} selected ${kinds.length === 1 ? 'surface' : 'surfaces'} for ${reviewModel.title}?`)) return;
    if (command === 'regenerate') await post('/v1/admin/generation', { mediaId, kinds, editionId, explicit: true, review: true, useCatalogPoster: true, alternate: true });
    else await post(`/v1/admin/review/${mediaId}`, { action: command, artworkIds, editionId, pin: $('packaging-pin').checked });
    reviewChecks.clear();
    await packagingLoad();
    status(command === 'regenerate' ? 'Candidates queued for review.' : command === 'approve' ? 'Selected surfaces approved.' : 'Selected candidates rejected.');
  }));
}

async function renderReview() {
  await reviewWorkspace();
  const [jobs, candidates] = await Promise.all([get('/v1/admin/jobs'), get(`/v1/admin/library?status=candidate&page=${candidatePage}&pageSize=25`)]);
  candidatePage = candidates.page;
  $('candidates-prev').disabled = candidatePage <= 1;
  $('candidates-next').disabled = candidatePage >= candidates.pages;
  $('candidate-count').textContent = `${candidates.total} candidates · Page ${candidatePage} of ${candidates.pages}`;
  table('candidate-list', ['Title', 'Surface', 'Source', 'Dimensions', 'Actions'], candidates.items.map(row => ({
    row, values: [row.title, label(row.kind), label(row.authenticity), `${row.width} × ${row.height}`]
  })), 'No artwork candidates are waiting for approval.', (row, host) => button(host, 'Inspect', action(() => inspect(row.id))));
  table('review-list', ['File', 'Media', 'Match score', 'Actions'],
    jobs.filter(row => row.status === 'needs_review').map(row => ({ row, values: [row.filename, row.media_id, row.score] })),
    'No watched imports are waiting for review.', (row, td) => {
      button(td, 'Inspect', action(() => inspect(row.artwork_id)));
      button(td, 'Approve', action(async () => {
        await post(`/v1/admin/jobs/${row.id}/approve`, { mediaId: row.media_id, pin: false });
        status('Artwork approved.');
        await renderReview();
      }));
    });
}

async function queueAction(input) {
  await post('/v1/admin/activity', input);
  selectedJobs.clear();
  await renderQueue();
}

async function renderQueue() {
  const version = ++queueVersion;
  const query = new URLSearchParams({ page: queuePage, status: $('job-state').value, q: $('job-search').value });
  const data = await get(`/v1/admin/activity?${query}`);
  if (version !== queueVersion) return;
  queuePaused = data.paused;
  $('queue-pause').textContent = queuePaused ? 'Resume queue' : 'Pause queue';
  $('queue-summary').textContent = queuePaused ? 'Paused. Jobs already running can finish.' : `Page ${data.page}`;
  $('queue-prev').disabled = data.page <= 1;
  $('queue-next').disabled = !data.hasNext;
  $('queue-retry').disabled = selectedJobs.size === 0;
  table('job-list', ['Title or file', 'Job', 'Status', 'Attempts', 'Progress', 'Duration', 'Priority', 'Details', 'Actions'], data.items.map(row => ({
    row, values: [row.title ?? row.filename ?? row.media_id, label(row.type), row.cancel_requested && row.status === 'running' ? 'Cancelling' : label(row.status), row.attempts,
      row.total ? `${row.progress ?? 0}/${row.total}${row.surface ? ` · ${surfaceLabel(row.surface)}` : ''}` : '—', seconds(row.durationMs), row.priority ? 'High' : 'Normal', row.error]
  })), 'No jobs match this view.', (row, td) => {
    if (row.status === 'failed') {
      const input = element('input');
      input.type = 'checkbox';
      input.setAttribute('aria-label', `Select failed job for ${row.title ?? row.filename ?? row.media_id}`);
      input.checked = selectedJobs.has(row.id);
      input.addEventListener('change', () => {
        if (input.checked) selectedJobs.add(row.id); else selectedJobs.delete(row.id);
        $('queue-retry').disabled = selectedJobs.size === 0;
      });
      td.append(input);
      button(td, 'Retry', action(() => queueAction({ action: 'retry', ids: [row.id] })));
    }
    if (['queued', 'retry'].includes(row.status)) {
      button(td, row.priority ? 'Normal priority' : 'High priority', action(() => queueAction({ priority: row.priority ? 0 : 1, ids: [row.id] })));
    }
    if (['queued', 'retry', 'running'].includes(row.status) && !row.cancel_requested) button(td, 'Cancel', action(async () => {
      if (await confirmAction('Cancel this job?')) await queueAction({ action: 'cancel', ids: [row.id] });
    }));
  });
  if ($('template').options.length === 1) {
    const templates = await get('/v1/admin/generation/templates');
    if ($('template').options.length === 1) $('template').append(...templates.map(template => new Option(template.label, template.id)));
  }
  if (!$('generation-media').value && !$('generation-media-search').value) await searchPicker('generation-media');
}

let jellyfinProbe;
let jellyfinScope;
let jellyfinConnection;
let jellyfinMetricsReady = false;
let pilotSelection = [];
const catalogLabel = source => ({ jellyfin: 'Jellyfin catalog', demo: 'Fictional demo catalog', snapshot: 'Imported catalog' }[source] ?? 'Catalog');

async function renderPilot() {
  const [data, redesign] = await Promise.all([get('/v1/admin/generation/pilot'), get('/v1/admin/generation/redesign')]);
  const redesigned = redesign.movies.filter(movie => movie.jobId).length;
  $('redesign-status').textContent = redesigned ? `Redesigned packaging queued for ${redesigned} pilot titles. Open Review to compare with CE-13.`
    : redesign.movies.length === 5 ? 'The existing five pilot titles are ready for redesigned candidates.' : '';
  $('redesign-start').hidden = redesigned > 0 || redesign.movies.length !== 5;
  $('redesign-start').dataset.ids = JSON.stringify(redesign.movies.map(movie => movie.mediaId));
  pilotSelection = data.movies.map(movie => [movie.mediaId, movie.kinds]);
  $('pilot-status').textContent = data.startedAt ? `Pilot queued ${date(data.startedAt)}. Check Queue for progress and Review for candidates.`
    : !data.available ? 'Synchronize the Movies library to prepare the pilot.'
    : data.movies.length < 5 ? `The pilot needs five eligible movies with missing usable surfaces. ${data.movies.length} available.`
    : 'Generate the listed missing surfaces for these five movies. The results will be held for review.';
  $('pilot-movies').hidden = !data.movies.length;
  $('pilot-movies').replaceChildren(...data.movies.map(movie => {
    const item = element('li', `${movie.title}${movie.year ? ` (${movie.year})` : ''} · Generate ${movie.kinds.map(label).join(', ')}`);
    item.append(surfaceBadges(movie));
    return item;
  }));
  $('pilot-start').hidden = data.movies.length !== 5;
}

$('redesign-start').addEventListener('click', action(async () => {
  const mediaIds = JSON.parse($('redesign-start').dataset.ids ?? '[]');
  if (mediaIds.length !== 5 || !await confirmAction('Queue redesigned packaging for the five pilot titles? Existing candidates stay available for comparison.')) return;
  await post('/v1/admin/generation/redesign', { mediaIds });
  await renderPilot();
}));

$('pilot-start').addEventListener('click', action(async () => {
  const selection = pilotSelection;
  if (selection.length !== 5 || !await confirmAction('Queue the listed missing surfaces for these five movies?')) return;
  await post('/v1/admin/generation/pilot', { selection });
  await renderPilot();
  status('Five movies queued. Review candidates when processing finishes.');
}));

function selectedJellyfinLibraries() {
  return [...$('jellyfin-library-list').querySelectorAll('input:checked')].map(input => input.value);
}

function renderJellyfinOrigin() {
  const input = $('jellyfin-url').value.trim();
  let url;
  try { url = new URL(input); } catch {}
  const ready = Boolean(url && jellyfinProbe?.url === url.href.replace(/\/+$/, '') + '/');
  const allow = Boolean(url && jellyfinConnection?.setup?.allowedOrigins.includes(url.origin));
  $('jellyfin-approve-origin').disabled = !allow || !!jellyfinConnection?.operation || jellyfinActionPending;
  $('jellyfin-credentials').hidden = !ready;
  $('jellyfin-credentials').disabled = !ready || !!jellyfinConnection?.operation || jellyfinActionPending;
  $('jellyfin-origin-instructions').textContent = ready
    ? `${jellyfinProbe.serverName || 'Jellyfin'} · Version ${jellyfinProbe.serverVersion} · Approved origin ${jellyfinProbe.origin}`
    : url && !allow && url.protocol === 'https:'
      ? `To allow ${url.origin}, set COVER_ENGINE_JELLYFIN_ALLOWED_ORIGINS=${url.origin} and restart Cover Engine. Then return here to approve the origin.`
      : allow ? 'Approve the exact origin to test connectivity before entering credentials.'
        : 'Enter the full trusted HTTPS URL, including any reverse-proxy path.';
}

function renderJellyfinSelection() {
  const data = jellyfinConnection;
  if (!data) return;
  const selected = selectedJellyfinLibraries();
  const saved = data.settings?.selected ?? [];
  const changing = JSON.stringify([...selected].sort()) !== JSON.stringify([...saved].sort());
  const verified = Boolean(data.ready || data.manualReviewRunId || saved.length > 1 ||
    (saved.length === 1 && jellyfinScope?.library.id === saved[0]));
  const reviewed = data.scheduleUnlocked && !changing;
  const available = new Set((data.libraries ?? []).map(library => library.id));
  const busy = !!data.operation || jellyfinActionPending;
  $('jellyfin-fieldset').disabled = !data.configured || busy;
  $('jellyfin-url').disabled = busy;
  $('jellyfin-test').disabled = !data.configured || busy;
  $('jellyfin-restore').hidden = data.ready || !data.manualReviewRunId || saved.length !== 1 || data.history?.[0]?.state !== 'completed';
  $('jellyfin-restore').disabled = busy;
  $('jellyfin-cancel').disabled = !data.operation || Boolean(data.progress?.cancelling);
  $('jellyfin-scope-button').disabled = selected.length !== 1 || busy;
  $('jellyfin-sync').disabled = !data.configured || busy || !saved.length || changing || !verified;
  $('jellyfin-full').disabled = $('jellyfin-sync').disabled;
  $('jellyfin-retry').disabled = !data.configured || busy || changing || !saved.length || saved.some(id => !available.has(id));
  $('jellyfin-automatic').disabled = !reviewed;
  $('jellyfin-minutes').disabled = !reviewed;
  $('jellyfin-schedule-note').textContent = reviewed
    ? 'This scope is reviewed. Scheduled synchronization is optional.'
    : 'Run and review a manual sync for this scope before enabling a schedule.';
  $('jellyfin-review-sync').hidden = Boolean(data.scheduleUnlocked || !data.manualReviewRunId || !data.ready || changing);
  $('jellyfin-scope').textContent = jellyfinScope && selected.length === 1 && selected[0] === jellyfinScope.library.id
    ? `${jellyfinScope.library.title} · ${Object.entries(jellyfinScope.counts).map(([kind, count]) => `${numeric(count)} ${kind}`).join(' · ')}. Episodes inform season artwork only.`
    : selected.length === 1 ? 'Preview this library, save the selection, then synchronize.' : '';
}

async function renderJellyfinDiagnostics() {
  const report = await get('/v1/admin/jellyfin/diagnostics');
  const details = report.diagnostics;
  $('jellyfin-diagnostic-counts').textContent = details
    ? `${details.discovered} discovered · ${details.processed} processed · ${details.retries} retries · ${details.quarantined} quarantined`
    : 'Run a synchronization to collect request diagnostics.';
  table('jellyfin-diagnostic-events', ['Endpoint', 'Offset / limit', 'Result', 'HTTP', 'Elapsed', 'Field / item'],
    (details?.events ?? []).map(row => ({ row, values: [row.endpoint, [row.offset, row.limit].filter(value => value != null).join(' / '),
      [label(row.stage), label(row.issue), row.retrying ? 'retry scheduled' : ''].filter(Boolean).join(' · '),
      [row.status, row.contentType].filter(Boolean).join(' · '), `${row.elapsedMs} ms`, [row.field, row.item].filter(Boolean).join(' · ')] })),
    'No request diagnostics recorded.');
}

$('jellyfin-technical').addEventListener('toggle', action(async () => {
  if ($('jellyfin-technical').open) await renderJellyfinDiagnostics();
}));
$('jellyfin-diagnostic-export').addEventListener('click', action(async () => {
  const details = await get('/v1/admin/jellyfin/diagnostics');
  const url = URL.createObjectURL(new Blob([JSON.stringify(details, null, 2)], { type: 'application/json' }));
  const download = element('a');
  download.download = 'retrofin-jellyfin-diagnostics.json';
  download.href = url;
  download.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}));

async function renderJellyfin(includeMetrics = true) {
  const version = ++jellyfinRenderVersion;
  clearTimeout(jellyfinTimer);
  const data = await get(`/v1/admin/jellyfin${includeMetrics ? '' : '?summary=0'}`);
  if (version !== jellyfinRenderVersion) return;
  if (!includeMetrics && !data.operation) return renderJellyfin();
  jellyfinConnection = data;
  $('jellyfin-controls').hidden = !data.configured && !data.operation;
  $('jellyfin-connection-form').hidden = !data.setup;
  $('jellyfin-origin-help').textContent = data.setup?.allowedOrigins.length
    ? `Allowed by deployment: ${data.setup.allowedOrigins.join(', ')}`
    : 'No Jellyfin origin is configured for browser setup.';
  if (!$('jellyfin-url').value) $('jellyfin-url').value = data.serverUrl ??
    (data.setup?.allowedOrigins.length === 1 ? data.setup.allowedOrigins[0] : '');
  renderJellyfinOrigin();
  const operation = { probe: 'Testing the approved origin…', test: 'Verifying the current Jellyfin account…',
    preview: 'Counting the selected library…', sync: 'Synchronization in progress…' }[data.operation];
  $('jellyfin-state').textContent = data.progress?.cancelling ? 'Cancelling synchronization…' : operation ?? data.error ?? (data.ready ? 'Catalog connected.' :
    data.serverVersion ? 'Account verified. Choose one library to begin.' : 'Test the Jellyfin URL to begin.');
  $('jellyfin-details').textContent = data.serverVersion
    ? `${data.serverName || 'Jellyfin Server'} · Version ${data.serverVersion}` : '';
  $('jellyfin-diagnostics').replaceChildren(...[
    ['Server URL', data.serverUrl ?? 'Unconfigured'], ['Last successful sync', date(data.lastSync)],
    ['Next scheduled sync', date(data.nextSync)], ['Scoped item query', data.capabilities?.scopedInventory ? 'Verified' : 'Unavailable']
  ].flatMap(([name, value]) => [element('dt', name), element('dd', value)]));
  $('jellyfin-progress').hidden = !data.progress;
  if (data.progress) {
    const p = data.progress;
    const library = data.libraries.find(item => item.id === p.libraryId);
    $('jellyfin-progress').textContent = [label(p.phase), library?.title,
      `${numeric(p.scanned)} discovered`, `${numeric(p.processed)} processed`,
      p.expected == null ? '' : `${numeric(p.expected)} expected`,
      p.limit == null ? '' : p.offset == null ? `Batch up to ${p.limit}` : `Page offset ${p.offset}, limit ${p.limit}`,
      `${(p.elapsedMs / 1000).toFixed(1)} s elapsed`, `${numeric(p.retries)} retries`, `${numeric(p.failed)} quarantined`].filter(Boolean).join(' · ');
  }
  $('jellyfin-retry').hidden = !['failed', 'cancelled', 'interrupted'].includes(data.history?.[0]?.state);
  const formRevision = JSON.stringify([data.libraries, data.settings, data.scheduleUnlocked]);
  if (jellyfinFormRevision !== formRevision) {
    jellyfinFormRevision = formRevision;
    const libraries = data.libraries ?? [];
    const single = !data.scheduleUnlocked && (data.settings?.selected.length ?? 0) <= 1;
    $('jellyfin-library-list').replaceChildren(...libraries.map(library => {
      const caption = element('label');
      const input = element('input');
      input.type = single ? 'radio' : 'checkbox';
      input.value = library.id;
      input.name = 'jellyfin-library';
      input.checked = data.settings.selected.includes(library.id);
      caption.append(input, document.createTextNode(` ${library.title} · ${label(library.type)}`));
      return caption;
    }));
    if (!libraries.length) $('jellyfin-library-list').append(element('p', 'Verify the account to list accessible libraries.', 'empty'));
    $('jellyfin-automatic').checked = data.settings?.automatic ?? false;
    $('jellyfin-minutes').value = data.settings?.intervalMinutes ?? 30;
  }
  renderJellyfinSelection();
  if (includeMetrics || !jellyfinMetricsReady) {
    const overview = await get('/v1/admin/overview');
    if (version !== jellyfinRenderVersion) return;
    const metrics = [
      ['Catalog titles', data.catalogSize ?? '—'], ['Complete artwork', data.artwork?.completePercent == null ? '—' : `${data.artwork.completePercent}%`],
      ['Failed jobs', overview.failedJobs], ['Pending reviews', overview.needsReview],
      ['Tracked storage', `${(overview.trackedCacheBytes / (1024 * 1024)).toFixed(1)} MiB`]
    ];
    $('jellyfin-metrics').replaceChildren(...metrics.map(([name, value]) => {
      const entry = element('div', undefined, 'metric');
      entry.append(element('dt', name), element('dd', String(value)));
      return entry;
    }));
    $('jellyfin-missing').textContent = data.artwork ? Object.entries(data.artwork.missing)
      .map(([part, count]) => `Missing ${part} ${count}`).join(' · ') : '';
    jellyfinMetricsReady = true;
  }
  table('jellyfin-history', ['Started', 'Finished', 'Result', 'Scan', 'Items', 'Resources', 'Details'], (data.history ?? []).map(row => ({
    row, values: [date(row.started), date(row.finished), label(row.state), row.full ? 'Full' : 'Incremental',
      row.counts ? `${row.counts.added} added · ${row.counts.changed} changed · ${row.counts.removed} removed · ${row.counts.unchanged} unchanged · ${row.counts.failed} quarantined` : '',
      row.metrics ? `${row.metrics.durationMs} ms elapsed · ${row.metrics.cpuMs} ms CPU · ${size(row.metrics.sampledPeakRss)} peak RSS · ${size(row.metrics.databaseGrowthBytes)} database growth` : '', row.error]
  })), 'No catalog synchronizations recorded.');
  if (includeMetrics) await renderPilot();
  if ($('jellyfin-technical').open) await renderJellyfinDiagnostics();
  if (version !== jellyfinRenderVersion) return;
  if (!document.hidden && activeView === 'jellyfin' && (data.operation || data.settings?.automatic)) {
    jellyfinTimer = setTimeout(action(() => renderJellyfin(!data.operation)), data.operation ? 1000 : 30000);
  }
}

async function jellyfinAction(route, input = {}) {
  const cancellation = route === 'cancel';
  if (jellyfinActionPending && !cancellation) return;
  if (!cancellation) jellyfinActionPending = true;
  renderJellyfinOrigin();
  renderJellyfinSelection();
  try { return await (await post(`/v1/admin/jellyfin/${route}`, input)).json(); }
  finally {
    if (!cancellation) jellyfinActionPending = false;
    await renderJellyfin();
  }
}

$('jellyfin-url').addEventListener('input', () => {
  jellyfinProbe = undefined;
  $('jellyfin-password').value = '';
  renderJellyfinOrigin();
});
$('jellyfin-approve-origin').addEventListener('click', action(async () => {
  const url = new URL($('jellyfin-url').value);
  if (!await confirmAction(`Approve ${url.origin} for a Jellyfin connectivity check?`)) return;
  jellyfinProbe = await jellyfinAction('connection/test', { url: url.href, approvedOrigin: url.origin });
  renderJellyfinOrigin();
  $('jellyfin-user').focus();
}));

$('jellyfin-connection-form').addEventListener('submit', event => {
  event.preventDefault();
  if (!jellyfinProbe) return;
  const input = { url: $('jellyfin-url').value, username: $('jellyfin-user').value,
    password: $('jellyfin-password').value, probeId: jellyfinProbe.probeId };
  $('jellyfin-password').value = '';
  void action(async () => {
    const pending = jellyfinAction('connection', input);
    $('jellyfin-credentials').disabled = true;
    $('jellyfin-controls').hidden = false;
    $('jellyfin-cancel').disabled = false;
    await pending;
    jellyfinProbe = undefined;
    jellyfinScope = undefined;
    renderJellyfinOrigin();
    renderJellyfinSelection();
    status('Account verified. Choose one library to preview.');
  })();
});
$('jellyfin-library-list').addEventListener('change', renderJellyfinSelection);
$('jellyfin-scope-button').addEventListener('click', action(async () => {
  jellyfinScope = await jellyfinAction('scope', { libraryId: selectedJellyfinLibraries()[0] });
  renderJellyfinSelection();
}));
$('jellyfin-review-sync').addEventListener('click', action(async () => {
  await jellyfinAction('review', { runId: jellyfinConnection?.manualReviewRunId });
  status('Manual synchronization reviewed. You can now enable a schedule.');
}));
$('jellyfin-retry').addEventListener('click', action(() => jellyfinAction('sync')));
$('jellyfin-test').addEventListener('click', action(() => jellyfinAction('test')));
$('jellyfin-restore').addEventListener('click', action(() => jellyfinAction('restore')));
$('jellyfin-sync').addEventListener('click', action(() => jellyfinAction('sync')));
$('jellyfin-full').addEventListener('click', action(() => jellyfinAction('sync', { full: true })));
$('jellyfin-cancel').addEventListener('click', action(() => jellyfinAction('cancel')));
$('jellyfin-settings').addEventListener('submit', event => {
  event.preventDefault();
  void action(() => jellyfinAction('settings', {
    selected: new FormData(event.currentTarget).getAll('jellyfin-library'),
    automatic: !$('jellyfin-automatic').disabled && $('jellyfin-automatic').checked,
    intervalMinutes: Number($('jellyfin-minutes').value)
  }))();
});
$('jellyfin-case-form').addEventListener('submit', event => {
  event.preventDefault();
  if (!currentCase) return;
  const { mediaId, title, editionId } = currentCase;
  void action(async () => {
    await call(`/v1/admin/jellyfin/case/${encodeURIComponent(mediaId)}`, {
      method: 'PUT', headers: jsonHeaders, body: JSON.stringify({ caseType: $('jellyfin-case-type').value || null })
    });
    await showCase(mediaId, title, editionId);
    status('Case classification saved.');
  })();
});

const shelfMessages = {
  ready: 'Ready', prepared: 'Prepared', missing_derivative: 'Thumbnail missing',
  missing_source: 'No approved source', catalog: 'Jellyfin Primary via viewer gateway',
  failed: 'File unavailable or preparation failed', unavailable: 'Access or selection changed'
};
const shelfSelected = () => Array.from($('shelf-title').selectedOptions).map(option => option.value).filter(Boolean);
const shelfBytes = bytes => bytes < 1024 ** 2 ? `${(bytes / 1024).toFixed(1)} KiB` : size(bytes);
const shelfMessage = status => shelfMessages[status] ?? label(status);
async function renderShelfCache(ids = []) {
  const params = new URLSearchParams(ids.map(id => ['id', id]));
  const data = await get(`/v1/admin/shelf?${params}`);
  const work = data.preparation;
  $('storage-budget').textContent = `${size(data.derivativeBytes)} tracked derivative files of ${size(data.derivativeLimitBytes)} configured limit`;
  $('catalog-settings').textContent = `${numeric(data.catalogSize)} titles in the current catalog.`;
  const last = work.lastSuccessfulAt ? date(work.lastSuccessfulAt) : 'None recorded';
  $('shelf-cache-metrics').replaceChildren(...[
    ['Manifest hits', numeric(data.manifestCache.hits)], ['Manifest misses', numeric(data.manifestCache.misses)],
    ['Cached manifests', `${numeric(data.manifestCache.entries)} · ${shelfBytes(data.manifestCache.bytes)}`],
    ['Tracked derivatives', size(data.derivativeBytes)], ['Last preparation', last]
  ].map(([title, value]) => {
    const row = element('div');
    row.append(element('dt', title), element('dd', value));
    return row;
  }));
  $('shelf-progress').textContent = work.state === 'idle' ? 'No preparation requested.' : `${label(work.state)} · ${work.completed} of ${work.total} titles checked`;
  $('shelf-prepare').disabled = work.state === 'paused' || work.state === 'running';
  $('shelf-pause').disabled = work.state !== 'running';
  $('shelf-resume').disabled = work.state !== 'paused';
  $('shelf-cancel').disabled = !['running','paused'].includes(work.state);
  const name = id => Array.from($('shelf-title').options).find(option => option.value === id)?.textContent ?? 'Catalog title';
  table('shelf-results', ['Prepared title', 'Front', 'Spine'], work.results.map(row => ({
    values: [row.title ?? name(row.mediaId), shelfMessage(row.front), shelfMessage(row.spine)]
  })), '');
  $('shelf-status').replaceChildren(...data.items.map(item => {
    const title = element('section', undefined, 'shelf-diagnostic');
    const cards = element('div', undefined, 'shelf-surface-list');
    for (const surface of item.surfaces) {
      const card = element('article', undefined, 'shelf-surface');
      const details = element('dl', undefined, 'resource-list');
      const rows = [
        ['Original', surface.original ? shelfBytes(surface.originalBytes) : '—'],
        ['Shelf derivative', surface.derivativeBytes ? `${surface.width} × ${surface.height} · ${shelfBytes(surface.derivativeBytes)}` : '—'],
        ['Artwork revision', surface.revision?.slice(0, 12) ?? '—']
      ];
      for (const [name, value] of rows) details.append(element('dt', name), element('dd', value));
      card.append(element('h4', label(surface.kind)), element('p', shelfMessage(surface.status)), details);
      cards.append(card);
    }
    title.append(element('h3', item.title), cards);
    return title;
  }));
}
for (const command of ['inspect','refresh','prepare','pause','resume','cancel']) {
  $(`shelf-${command}`).addEventListener('click', action(async () => {
    const mediaIds = shelfSelected();
    if (mediaIds.length > 24) throw new Error('Choose up to 24 titles.');
    if (command === 'prepare') {
      if (!mediaIds.length) throw new Error('Select titles to prepare.');
      if (!await confirmAction(`Prepare missing shelf thumbnails for ${mediaIds.length} selected titles?`)) return;
      await post('/v1/admin/shelf', { action: command, mediaIds });
    } else if (command !== 'inspect' && command !== 'refresh') await post('/v1/admin/shelf', { action: command });
    await renderShelfCache(mediaIds);
  }));
}

function activeRelease(selected, artworkId) {
  const release = selected?.find(record => record.id === artworkId)?.release;
  return release && [release.edition, release.physicalFormat && label(release.physicalFormat), release.packageType && label(release.packageType), release.region].filter(Boolean).join(' · ');
}

function downloadMapping(css) {
  if (!css) return;
  const url = URL.createObjectURL(new Blob([css], { type: 'text/css' }));
  const link = element('a');
  link.href = url;
  link.download = 'retrofin-native-artwork.private.css';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

let nativePilotCss = '';
$('native-css-load').addEventListener('click', action(async () => {
  const [pilot, audit] = await Promise.all([get('/v1/admin/native-css/pilot'), get('/v1/admin/native-css/audit')]);
  nativePilotCss = pilot.css.grouped;
  const bytes = new TextEncoder().encode(nativePilotCss).length;
  $('native-css-result').textContent = `${pilot.items.length} pilot titles · ${numeric(bytes)} CSS bytes`;
  $('native-css-download').disabled = !nativePilotCss;
  table('native-css-table', ['Movie', 'Approved CSS surfaces', 'Fallbacks'], pilot.items.map(item => ({
    values: [item.identity.title, item.surfaces.filter(surface => surface.status === 'stored').map(surface => surfaceLabel(surface.kind)).join(', ') || 'None',
      item.surfaces.filter(surface => surface.status !== 'stored').map(surface => surface.status === 'jellyfin' ? 'Jellyfin front' : surfaceLabel(surface.kind)).join(', ') || 'None']
  })), 'No authorized pilot is available in the current catalog.');
  $('native-css-audit').hidden = false;
  $('native-css-counts').replaceChildren(...[
    ['Movies', audit.movies], ['With a provider identifier', audit.identified], ['Jellyfin posters advertised', audit.advertised.jellyfinFront],
    ['Jellyfin logos advertised', audit.advertised.jellyfinLogo], ['Jellyfin disc images advertised', audit.advertised.jellyfinDisc],
    ['Approved packaging', audit.approvedTitles], ['Duplicate provider keys', audit.duplicateProviderKeys], ['Multiple media sources', audit.multipleSources]
  ].flatMap(([name,value]) => [element('dt', name),element('dd', numeric(value))]));
}));
$('native-css-download').addEventListener('click', () => downloadMapping(nativePilotCss));
$('export-current-css').addEventListener('click', action(async () => {
  const native = reviewModel?.nativeCss;
  if (!native) return;
  const exported = await (await post('/v1/admin/native-css/export', { items: [{ mediaId: native.mediaId, editionId: native.editionId }] })).json();
  downloadMapping(exported.css.grouped);
}));

$('review-sources').addEventListener('click', action(async () => {
  const native = reviewModel?.nativeCss;
  if (!native) return;
  const { advertised, readiness } = await get(`/v1/admin/review/${encodeURIComponent(native.mediaId)}/sources`);
  if (reviewModel?.nativeCss !== native) return;
  $('review-source-result').textContent = readiness === 'offline' ? 'Restore the Jellyfin catalog to check image availability.'
    : advertised.length ? `Jellyfin advertises ${advertised.join(', ')}. Physical release unverified.`
      : 'Jellyfin advertises no artwork for this title.';
}));
$('export-mirror-css').addEventListener('click', action(async () => {
  const native = reviewModel?.nativeCss;
  if (!native?.mediaId) return;
  const id = $('mirror-item').value.trim();
  const edition = $('mirror-edition').value.trim() || undefined;
  const exported = await (await post('/v1/admin/native-css/mirror', { bindings: [
    { source: { id: native.mediaId, edition: native.editionId }, target: { id, edition } }
  ] })).json();
  $('mirror-result').textContent = exported.mapped
    ? 'Mapping ready. The native host must install a viewer-authorized gateway to serve artwork.'
    : 'This title and edition have no approved textures to export.';
  downloadMapping(exported.css);
}));

async function renderBulkPolicy() {
  const { bulk } = await get('/v1/admin/generation/policy');
  $('bulk-policy').checked = bulk;
  $('bulk-policy').disabled = false;
  for (const id of ['wanted-generate','generate-bulk']) {
    $(id).disabled = !bulk;
    $(id).title = bulk ? '' : 'Bulk generation is disabled in Settings';
  }
}

$('bulk-policy').addEventListener('change', action(async () => {
  const bulk = $('bulk-policy').checked;
  $('bulk-policy').disabled = true;
  try { await post('/v1/admin/generation/policy', { bulk }); }
  finally { await renderBulkPolicy(); }
}));

let pendingRefresh = 0;
const refresh = action(async () => {
  pendingRefresh++;
  $('loading').hidden = false;
  try {
  switch (activeView) {
    case 'overview': await renderOverview(); break;
    case 'library': await renderLibrary(); break;
    case 'wanted': await Promise.all([renderWanted(), renderBulkPolicy()]); break;
    case 'queue': await Promise.all([renderQueue(), renderBulkPolicy()]); break;
    case 'review': await renderReview(); break;
    case 'import-media': await Promise.all([renderDirectories(), searchPicker('media')]); break;
    case 'providers': {
      const providers = await get('/v1/admin/providers');
      table('provider-list', ['Provider', 'Enabled', 'Availability', 'Available artwork', 'Usage'], providers.map(row => ({
        values: [row.id, row.enabled ? 'Yes' : 'No', label(row.availability), row.artworkTypes.map(label).join(', ') || '—', row.usageNotes]
      })), 'No providers configured.');
      break;
    }
    case 'jellyfin': await renderJellyfin(); break;
    case 'settings': await Promise.all([renderShelfCache(), searchPicker('shelf-title'), renderBulkPolicy()]); break;
  }
  } finally {
    pendingRefresh--;
    $('loading').hidden = pendingRefresh === 0;
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { clearTimeout(jellyfinTimer); clearTimeout(overviewTimer); }
  else if (!$('workspace').hidden && ['jellyfin', 'overview', 'queue'].includes(activeView)) void refresh();
});

function debounced(input, handler) {
  let timer;
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(handler, 180); });
}

debounced($('shelf-title-search'), action(() => searchPicker('shelf-title')));

for (const [control, remove] of [['cache-preview', false], ['cache-prune', true]]) {
  $(control).addEventListener('click', action(async () => {
    const preview = await (await post('/v1/admin/cache', { remove: false })).json();
    const describe = (result, action) => `${numeric(result.files)} unused derivatives and ${numeric(result.temporaryFiles)} stale temporary files ${action} · ${size(result.bytes + result.temporaryBytes)}`;
    if (!remove || !(preview.files + preview.temporaryFiles)) return status(describe(preview, 'found'));
    if (!await confirmAction(`${describe(preview, 'found')}. Remove eligible files?`)) return;
    const result = await (await post('/v1/admin/cache', { remove: true })).json();
    status(describe(result, 'removed'));
  }));
}
$('case-edition').addEventListener('change', action(async () => {
  if (currentCase) await showCase(currentCase.mediaId, currentCase.title, $('case-edition').value);
}));

async function loadPosters(rows, render) {
  const ids = rows.filter(row => row.basicArtwork && !row.preview).map(row => row.mediaId).slice(0, 24);
  if (!ids.length) return;
  const result = await (await post('/v1/admin/posters', { mediaIds: ids })).json();
  await render();
  status(`${result.ready} of ${result.total} posters loaded.`);
}
$('library-posters').addEventListener('click', action(() => loadPosters(visibleLibraryRows, renderLibrary)));
$('wanted-posters').addEventListener('click', action(() => loadPosters(visibleWantedRows, renderWanted)));
$('refresh').addEventListener('click', refresh);
$('candidates-prev').addEventListener('click', action(async () => { candidatePage--; await renderReview(); }));
$('candidates-next').addEventListener('click', action(async () => { candidatePage++; await renderReview(); }));
$('queue-pause').addEventListener('click', action(() => queueAction({ paused: !queuePaused })));
$('queue-prev').addEventListener('click', action(async () => { queuePage--; await renderQueue(); }));
$('queue-next').addEventListener('click', action(async () => { queuePage++; await renderQueue(); }));
$('queue-retry').addEventListener('click', action(async () => {
  if (await confirmAction(`Retry ${selectedJobs.size} failed jobs?`)) await queueAction({ action: 'retry', ids: [...selectedJobs] });
}));
const resetQueue = action(async () => { queuePage = 1; selectedJobs.clear(); await renderQueue(); });
$('job-state').addEventListener('change', resetQueue);
debounced($('job-search'), resetQueue);

$('library-prev').addEventListener('click', action(async () => { libraryPage--; await renderLibrary(); }));
$('library-next').addEventListener('click', action(async () => { libraryPage++; await renderLibrary(); }));
const resetLibrary = action(async () => { libraryPage = 1; librarySelection.clear(); await renderLibrary(); });
for (const id of Object.values(libraryFilters)) {
  if ($(id).tagName === 'SELECT') $(id).addEventListener('change', resetLibrary);
  else debounced($(id), resetLibrary);
}
$('library-layout').value = preference('library-layout') === 'table' ? 'table' : 'grid';
$('library-layout').addEventListener('change', action(async () => {
  preference('library-layout', $('library-layout').value);
  await renderLibrary();
}));
$('library-generate-selected').addEventListener('click', action(() => bulkGeneration([...librarySelection])));
$('library-bulk').addEventListener('click', action(async () => {
  const params = libraryParams();
  params.set('view', 'ids');
  const matches = await get(`/v1/admin/library/catalog?${params}`);
  if (matches.total > matches.ids.length) throw new Error('Narrow the filters to at most 2,000 matching titles per request.');
  await bulkGeneration(matches.ids);
}));
for (const id of ['media', 'generation-media']) debounced($(`${id}-search`), action(() => searchPicker(id)));
$('wanted-prev').addEventListener('click', action(async () => { wantedPage--; await renderWanted(); }, wantedMessage));
$('wanted-next').addEventListener('click', action(async () => { wantedPage++; await renderWanted(); }, wantedMessage));
$('wanted-generate').addEventListener('click', action(() => bulkGeneration([...wantedSelection]), wantedMessage));
$('wanted-bulk').addEventListener('click', action(async () => {
  const params = wantedParams();
  params.set('view', 'ids');
  params.set('limit', '2000');
  const matches = await get(`/v1/admin/wanted?${params}`);
  if (matches.total > matches.ids.length) throw new Error('Narrow the filters to at most 2,000 matching titles per request.');
  await bulkGeneration(matches.ids);
}, wantedMessage));
$('wanted-ignore').addEventListener('click', action(async () => {
  const params = wantedParams();
  const ids = [...wantedSelection];
  const kind = $('wanted-kind').value || (params.has('issue') ? 'item' : '');
  if (!ids.length || !kind) throw new Error('Choose a warning type and select titles.');
  for (let i = 0; i < ids.length; i += 100) await post('/v1/admin/wanted/ignore', {
    mediaIds: ids.slice(i, i + 100), kind, scope: params.get('issue') || params.get('scope'), ignored: !params.has('ignored')
  });
  wantedSelection.clear();
  await renderWanted();
}, wantedMessage));
const resetWanted = action(async () => { wantedPage = 1; wantedSelection.clear(); wantedMessage(''); await renderWanted(); }, wantedMessage);
for (const id of ['wanted-type', 'wanted-kind', 'wanted-issue', 'wanted-case', 'wanted-status', 'wanted-job-status', 'wanted-review', 'wanted-authentic', 'wanted-sort', 'wanted-ignored']) {
  $(id).addEventListener('change', resetWanted);
}
debounced($('wanted-search'), resetWanted);

$('generate-missing').addEventListener('click', action(() => requestGeneration($('generation-media').value)));
$('generate-bulk').addEventListener('click', action(async () => {
  const matches = await get('/v1/admin/catalog?view=ids&limit=2000');
  if (matches.total > matches.ids.length) throw new Error('Choose at most 2,000 titles from Library or Wanted.');
  await bulkGeneration(matches.ids);
}));
for (const control of document.querySelectorAll('.regen')) control.addEventListener('click',
  action(() => requestGeneration($('generation-media').value, [control.dataset.kind], true)));
$('compare').addEventListener('click', action(async () => {
  const version = ++compareVersion;
  const mediaId = $('generation-media').value;
  const kind = $('compare-kind').value;
  if (!mediaId) throw new Error('Choose a title first.');
  const [manifest, records] = await Promise.all([
    get(`/v1/media/${encodeURIComponent(mediaId)}/manifest`), get(`/v1/admin/library?${new URLSearchParams({ mediaId })}`)
  ]);
  if (version !== compareVersion) return;
  const generated = records.findLast(row => row.kind === kind && row.authenticity === 'generated');
  preview($('compare-selected'), manifest.textures[kind]?.url);
  preview($('compare-generated'), generated?.preview);
  status(manifest.textures[kind] || generated ? 'Comparison loaded.' : 'No stored images for this surface.');
}));

$('directory-form').addEventListener('submit', event => {
  event.preventDefault();
  void action(async () => {
    await post('/v1/admin/import-directories', { path: $('directory-path').value,
      intervalMs: Number($('interval').value) * 60000, autoApply: $('auto-apply').checked });
    $('directory-path').value = '';
    await renderDirectories();
  })();
});
$('import').addEventListener('click', action(async () => {
  const file = $('file').files[0];
  const media = $('media').value;
  const url = $('image-url').value.trim();
  if (!media || (!file && !url) || (file && url)) throw new Error('Choose a title and one image file or URL.');
  status('Processing image…');
  const uploaded = url ? await post('/v1/admin/artwork/import-url', { mediaId: media, kind: $('import-kind').value, physicalFormat: $('import-format').value, url, authorized: $('image-rights').checked })
    : await call(`/v1/media/${encodeURIComponent(media)}/artwork?${new URLSearchParams({ kind: $('import-kind').value, physicalFormat: $('import-format').value })}`, {
    method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: file
  });
  $('file').value = '';
  $('image-url').value = '';
  $('image-rights').checked = false;
  const record = await uploaded.json();
  await inspect(record.id, currentCase?.mediaId === media ? currentCase.editionId : undefined);
}));
$('import-jellyfin').addEventListener('click', action(async () => {
  const mediaId = $('media').value;
  const kind = $('import-kind').value;
  if (!mediaId || !['front', 'disc'].includes(kind) || !$('image-rights').checked) {
    throw new Error('Choose a title and a front or disc surface, and confirm your artwork rights.');
  }
  const uploaded = await post('/v1/admin/artwork/import-jellyfin', {
    mediaId, kind, physicalFormat: $('import-format').value, authorized: true
  });
  $('image-rights').checked = false;
  await inspect((await uploaded.json()).id);
  status('Jellyfin candidate imported. Review the physical release and approve only the intended surface.');
}));
$('load').addEventListener('click', action(async () => {
  const id = $('media').value;
  if (!id) throw new Error('Choose a title first.');
  const record = (await get(`/v1/media/${encodeURIComponent(id)}/manifest`)).alternates.at(-1);
  if (!record) throw new Error('No saved artwork for this title.');
  await inspect(record.id);
}));
$('disc-mask').addEventListener('click', action(async () => {
  if (!current) return;
  const { id, discMask } = current;
  await call(`/v1/artwork/${id}/disc-mask`, { method: 'PUT', headers: jsonHeaders, body: JSON.stringify({ enabled: !discMask }) });
  show(await get(`/v1/artwork/${id}`));
}));
$('reprocess').addEventListener('click', action(async () => {
  if (!current) return;
  const response = await call(`/v1/artwork/${current.id}/crop`, { method: 'PUT', headers: jsonHeaders,
    body: JSON.stringify({ backEnd: Number($('back-end').value), spineEnd: Number($('spine-end').value), trim: readBleed() }) });
  show(await response.json());
}));
$('confirm').addEventListener('click', action(async () => {
  if (!current) return;
  const pinned = $('pin').checked;
  await post(`/v1/artwork/${current.id}/confirm`, { pin: pinned, editionId: $('approval-edition').value });
  show(await get(`/v1/artwork/${current.id}`));
  status(pinned ? 'Artwork approved and pinned.' : 'Artwork approved.');
  await renderReview();
}));
$('preview-zoom').addEventListener('change', () => { $('wrap-scroll').dataset.zoom = $('preview-zoom').value; });
$('apply-orientation').addEventListener('click', action(async () => {
  if (!current) return;
  const result = await call(`/v1/artwork/${current.id}/orientation`, { method: 'PUT', headers: jsonHeaders,
    body: JSON.stringify({ rotation: Number($('image-rotation').value), mirror: $('image-mirror').checked }) });
  show(await result.json());
  status('Orientation updated. Original retained.');
}));
$('release-form').addEventListener('submit', event => {
  event.preventDefault();
  void action(async () => {
    if (!current) return;
    const response = await call(`/v1/artwork/${current.id}/release`, { method: 'PUT', headers: jsonHeaders,
      body: JSON.stringify({ edition: $('release-edition').value, region: $('release-region').value, upcEan: $('release-barcode').value, physicalFormat: $('release-format').value, packageType: $('release-package').value, language: $('release-language').value, ...($('release-disc-label').hidden || $('release-disc').disabled ? {} : { discNumber: $('release-disc').value }), verified: $('verify-release').checked }) });
    show(await response.json());
    status('Edition details saved.');
  })();
});
$('reject').addEventListener('click', action(async () => {
  if (!current || !await confirmAction('Reject this artwork candidate? Its original will be retained.')) return;
  await post(`/v1/artwork/${current.id}/reject`);
  $('reject').disabled = true;
  status('Artwork candidate rejected.');
  await renderReview();
}));
for (const id of ['back-end', 'spine-end', ...bleedEdges.map(edge => `bleed-${edge}`)]) $(id).addEventListener('input', cuts);

async function unlock(mode) {
  $('login-section').hidden = true;
  $('workspace').hidden = false;
  $('session-label').textContent = mode === 'local-development' ? 'Local development session' : 'Administrator session';
  displayPage(location.hash.slice(1));
  await refresh();
}

async function startSession() {
  $('retry-session').hidden = !localDevelopment;
  $('login-form').hidden = localDevelopment;
  try {
    const session = await (localDevelopment ? ensureLocalSession() : readSession());
    if (session) await unlock(session.mode);
    else showLogin();
  } catch (error) {
    showLogin(`${localDevelopment ? 'Local sign-in failed.' : 'Sign-in check failed.'} ${error.message}`);
  }
}

$('retry-session').addEventListener('click', startSession);
$('login-form').addEventListener('submit', event => {
  event.preventDefault();
  void action(async () => {
    await post('/v1/session', { token: $('token').value });
    $('token').value = '';
    await unlock('token');
  }, message => { $('login-status').textContent = message; })();
});
void startSession();
