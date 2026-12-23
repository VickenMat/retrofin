import { relatedTitles, shelves, type Title, type View } from '../data/media.ts';

export function escapeHtml(value: string | number): string {
  return String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]!));
}

function cover(item: Title): string {
  return `<span class="cover-art palette-${escapeHtml(item.palette)} art-${escapeHtml(item.art)}" aria-hidden="true">
    <span class="cover-grain"></span><span class="art-symbol"></span>
    <span class="cover-copy"><small>${escapeHtml(item.kicker)}</small><strong>${escapeHtml(item.name)}</strong><i>RETROFIN ORIGINAL · ${item.year}</i></span>
  </span>`;
}

export function mediaCard(item: Title, size = ''): string {
  return `<button class="media-card ${size}" data-open="${escapeHtml(item.id)}" aria-label="View ${escapeHtml(item.name)}, ${item.year}">
    <span class="case-shell ${item.format === 'Blu-ray' ? 'bluray' : 'dvd'}">
      <span class="case-top">${item.format === 'Blu-ray' ? 'BLU-RAY' : 'DVD VIDEO'}</span>
      ${cover(item)}
      <span class="case-spine"><b>${escapeHtml(item.name)}</b><em>${item.format === 'Blu-ray' ? 'B' : 'D'}</em></span>
    </span>
    <span class="card-meta"><strong>${escapeHtml(item.name)}</strong><span>${item.year} <span aria-hidden="true">·</span> ${escapeHtml(item.genre)}</span></span>
  </button>`;
}

export function homeView(items: Title[], view: View, query: string): string {
  const groups = shelves.map(shelf => ({ shelf, titles: items.filter(item => item.shelf === shelf) })).filter(group => group.titles.length);
  return `<main id="main" class="home">
    <section class="hero"><div class="hero-copy"><div class="eyebrow"><span class="eyebrow-line"></span> YOUR PERSONAL VIDEO STORE</div>
      <h1>Good stories are<br/><em>worth keeping.</em></h1><p>Pull up a shelf. Pick out a case. Get lost in your collection all over again.</p>
      <button class="hero-action" data-open="night-drive">Explore tonight's pick <span aria-hidden="true">↗</span></button>
    </div><div class="hero-display" aria-hidden="true"><div class="hero-glow"></div><div class="hero-case">${cover(items.find(item => item.id === 'night-drive') || {name:'Night Drive',kicker:'THE ROAD REMEMBERS',year:1987,palette:'violet',art:'road'} as Title)}</div><div class="hero-display-label">01 / THE FEATURED COLLECTION</div></div></section>
    <section class="collection-head" aria-label="Collection controls"><div><div class="eyebrow muted">THE COLLECTION</div><h2>Browse the shelves<span class="count"> ${items.length} titles</span></h2></div>
      <div class="view-switch" role="group" aria-label="Browsing view">
        ${(['cover','spine','showcase'] as View[]).map(mode => `<button data-view="${mode}" class="${view === mode ? 'active' : ''}" aria-pressed="${view === mode}">${mode === 'cover' ? '▦' : mode === 'spine' ? '▥' : '◫'} <span>${mode[0].toUpperCase()+mode.slice(1)}</span></button>`).join('')}
      </div></section>
    ${groups.length ? groups.map(group => `<section class="shelf-section"><div class="shelf-heading"><div><span class="shelf-dot"></span><h3>${escapeHtml(group.shelf)}</h3></div><span>${group.titles.length} TITLES</span></div><div class="shelf-track view-${view}">${group.titles.map(item => mediaCard(item)).join('')}</div><div class="shelf-edge"></div></section>`).join('') : `<div class="empty-state"><h3>No cases found</h3><p>Try another search or collection filter.</p></div>`}
    ${query ? '' : '<div class="end-note">THE END? <span>There is always another shelf.</span></div>'}
  </main>`;
}

export function detailView(item: Title, seasonNumber: number, angle: number, isOpen: boolean, staticView: boolean, launchMode: string): string {
  const seasons = item.seasons || [];
  const season = seasons.find(value => value.number === seasonNumber) || seasons[0];
  return `<main id="main" class="detail">
    <button class="back-link" data-back>← <span>Back to the shelves</span></button>
    <div class="detail-grid"><section class="viewer-panel" aria-label="Physical case viewer">
      <div class="viewer-stage ${staticView ? 'static-view' : ''}"><div class="viewer-halo"></div>
        <div class="viewer-rotator ${isOpen ? 'is-open' : ''}" style="--angle:${angle}deg" tabindex="0" role="group" aria-label="${escapeHtml(item.name)} case. Use left and right arrows to rotate. Press Enter to open or close.">
          <div class="viewer-case ${item.format === 'Blu-ray' ? 'bluray' : 'dvd'}">
            <div class="viewer-back"><div class="back-art palette-${escapeHtml(item.palette)}"><small>RETROFIN ORIGINAL</small><h3>${escapeHtml(item.name)}</h3><p>${escapeHtml(item.synopsis)}</p><div class="back-lines"></div><small>${item.year} · ${escapeHtml(item.runtime)} · ${escapeHtml(item.rating)}</small></div></div>
            <div class="viewer-interior"><div class="disc"><span>${escapeHtml(item.name)}</span><small>${item.format}</small></div></div>
            <div class="viewer-cover"><div class="case-top">${item.format === 'Blu-ray' ? 'BLU-RAY' : 'DVD VIDEO'}</div>${cover(item)}</div>
            <div class="viewer-spine">${escapeHtml(item.name)}</div>
          </div>
        </div>
        <div class="viewer-floor"></div>
      </div>
      <div class="viewer-controls"><button data-rotate="-45" aria-label="Rotate left">↶</button><button data-open-case aria-pressed="${isOpen}">${isOpen ? 'Close case' : 'Open case'}</button><button data-rotate="45" aria-label="Rotate right">↷</button><button data-reset aria-label="Reset case">Reset</button></div>
      <label class="static-toggle"><input type="checkbox" data-static ${staticView ? 'checked' : ''}/> Static view</label>
      <p class="viewer-hint">Drag to rotate · Arrow keys to turn · Enter to open</p>
    </section>
    <article class="detail-info"><div class="eyebrow"><span class="eyebrow-line"></span> ${item.kind === 'series' ? 'SERIES BOX SET' : 'FROM YOUR COLLECTION'}</div>
      <h1>${escapeHtml(item.name)}</h1><div class="detail-metadata"><span>${item.year}</span><span>${escapeHtml(item.rating)}</span><span>${escapeHtml(item.runtime)}</span><span>${escapeHtml(item.genre)}</span></div>
      <div class="detail-actions"><button class="play-button" data-launch>▶ <span>${item.progress ? 'Resume' : 'Play'} <small>demo</small></span></button><button class="secondary-button" data-favorite aria-pressed="false">♡ <span>Favorite</span></button><button class="secondary-button" data-watched aria-pressed="false">✓ <span>Watched</span></button></div>
      <div class="launch-preference"><label for="launch-mode">Disc Launch</label><select id="launch-mode" data-launch-mode><option value="off" ${launchMode === 'off' ? 'selected' : ''}>Off</option><option value="quick" ${launchMode === 'quick' ? 'selected' : ''}>Quick animation</option><option value="full" ${launchMode === 'full' ? 'selected' : ''}>Full animation</option></select><span>Playback is simulated in this demo.</span></div>
      <div class="detail-divider"></div><div class="info-section"><div class="section-label">THE STORY</div><p class="synopsis">${escapeHtml(item.synopsis)}</p></div>
      ${seasons.length ? `<div class="info-section seasons"><div class="section-label">THE EPISODES</div><div class="section-title-row"><h2>Seasons & episodes</h2><select data-season aria-label="Choose season">${seasons.map(s => `<option value="${s.number}" ${s.number === (season?.number || 1) ? 'selected' : ''}>Season ${s.number}</option>`).join('')}</select></div><div class="season-cases">${seasons.map(s => `<button class="season-case ${s.number === season?.number ? 'active' : ''}" data-season-card="${s.number}" aria-pressed="${s.number === season?.number}"><span class="season-case-art palette-${escapeHtml(item.palette)}"><small>${escapeHtml(item.name)}</small><strong>S${String(s.number).padStart(2,'0')}</strong></span><span>Season ${s.number}</span></button>`).join('')}</div><div class="episode-list">${season?.episodes.map((episode,index) => `<button class="episode" data-episode="${index}"><span class="episode-number">${String(index+1).padStart(2,'0')}</span><span class="episode-copy"><strong>${escapeHtml(episode.title)}</strong><span>${escapeHtml(episode.description)}</span></span><span class="episode-time">${escapeHtml(episode.duration)}</span></button>`).join('') || ''}</div></div>` : ''}
      <div class="info-section specifications"><div class="section-label">THE DETAILS</div><div class="spec-row"><span>FORMAT</span><strong>${item.format}</strong></div><div class="spec-row"><span>GENRE</span><strong>${escapeHtml(item.genre)}</strong></div><div class="spec-row"><span>RELEASE</span><strong>${item.year}</strong></div></div>
    </article></div>
    <section class="related"><div class="shelf-heading"><div><span class="shelf-dot"></span><h3>More like this</h3></div></div><div class="shelf-track view-cover">${relatedTitles(item).map(value => mediaCard(value,'related-card')).join('')}</div><div class="shelf-edge"></div></section>
  </main>`;
}
