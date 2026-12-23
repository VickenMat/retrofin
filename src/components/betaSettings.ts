import { themes, type Theme } from '../data/appearance.ts';
import { sortNames, titleGenres } from '../data/catalog.ts';
import { titles } from '../data/media.ts';
import { escapeHtml } from './render.ts';
import type { SettingsCategory } from './refinementSettings.ts';

interface AppearanceSettings {
  theme: Theme;
  brand: string;
  autoRotate: boolean;
  revolution: number;
  autoOpen:boolean; hoverLift:boolean; defaultView:string; defaultSort:string; instantFocus:boolean; posterBackground:boolean;
  allGenres: boolean;
  genreOverrides: Record<string, string>;
}

export function betaSettings(category: SettingsCategory, settings: AppearanceSettings, serverName: string): string {
  if (category === 'RetroFin appearance') return `<section class="settings-card beta-settings">
    <h3>Theme and branding</h3>
    <label>Theme <select data-beta-theme>${Object.entries(themes).map(([id,name])=>`<option value="${id}" ${settings.theme===id?'selected':''}>${name}</option>`).join('')}</select></label>
    <label>Header brand <select data-beta-brand><option value="retrofin">RetroFin</option><option value="server" ${settings.brand==='server'?'selected':''}>${escapeHtml(serverName)}</option></select></label>
  </section>`;
  if (category === 'RetroFin animations') return `<section class="settings-card beta-settings">
    <h3>Case rotation</h3>
    <label><input type="checkbox" data-beta-rotate ${settings.autoRotate?'checked':''}/> Automatically rotate closed cases</label>
    <label><input type="checkbox" data-beta-open ${settings.autoOpen?'checked':''}/> Open the case after its automatic turn</label>
    <label><input type="checkbox" data-hover-lift ${settings.hoverLift?'checked':''}/> Lift cases on mouse hover</label>
    <label>Seconds per revolution <input data-beta-revolution type="number" min="6" max="30" value="${settings.revolution}"/></label>
  </section>`;
  if (category === 'RetroFin browsing') {
    const options = titles.filter(item=>titleGenres(item).length>1).slice(0,60);
    return `<section class="settings-card beta-settings">
      <h3>Library defaults</h3>
      <label>Browsing mode <select data-default-view>${['cover','spine','showcase'].map(value=>`<option value="${value}" ${settings.defaultView===value?'selected':''}>${value[0].toUpperCase()+value.slice(1)}</option>`).join('')}</select></label>
      <label>Sort order <select data-default-sort>${Object.entries(sortNames).map(([value,label])=>`<option value="${value}" ${settings.defaultSort===value?'selected':''}>${label}</option>`).join('')}</select></label>
      <label><input type="checkbox" data-beta-genres ${settings.allGenres?'checked':''}/> Show titles in every matching genre</label>
      <details><summary>Primary genre overrides</summary>
        ${options.map(item=>`<label>${escapeHtml(item.name)} <select data-beta-genre="${escapeHtml(item.id)}"><option value="">Catalog default</option>${titleGenres(item).map(genre=>`<option ${settings.genreOverrides[item.id]===genre?'selected':''}>${escapeHtml(genre)}</option>`).join('')}</select></label>`).join('')}
      </details>
    </section>`;
  }
  if(category==='Remote control')return `<section class="settings-card"><h3>Directional focus</h3><label><input type="checkbox" data-instant-focus ${settings.instantFocus?'checked':''}/> Move instantly to focused cases</label><p>Use direction keys to move, Select to activate and Back to leave an overlay or details.</p></section>`;
  if(category==='Artwork')return `<section class="settings-card"><h3>Backdrop fallback</h3><label><input type="checkbox" data-poster-background ${settings.posterBackground?'checked':''}/> Prefer a poster when a landscape backdrop is unavailable</label></section>`;
  if(category==='Advanced')return '<section class="settings-card"><h3>Local preferences</h3><button data-reset-settings>Reset RetroFin preferences</button></section>';
  return '';
}
