import { themes, type Theme } from '../data/appearance.ts';
import { titleGenres } from '../data/catalog.ts';
import { titles } from '../data/media.ts';
import { escapeHtml } from './render.ts';
import type { SettingsCategory } from './refinementSettings.ts';

interface AppearanceSettings {
  theme: Theme;
  brand: string;
  autoRotate: boolean;
  revolution: number;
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
    <label>Seconds per revolution <input data-beta-revolution type="number" min="6" max="30" value="${settings.revolution}"/></label>
  </section>`;
  if (category === 'RetroFin browsing') {
    const options = titles.filter(item=>titleGenres(item).length>1).slice(0,60);
    return `<section class="settings-card beta-settings">
      <h3>Genre shelves</h3>
      <label><input type="checkbox" data-beta-genres ${settings.allGenres?'checked':''}/> Show titles in every matching genre</label>
      <details><summary>Primary genre overrides</summary>
        ${options.map(item=>`<label>${escapeHtml(item.name)} <select data-beta-genre="${escapeHtml(item.id)}"><option value="">Catalog default</option>${titleGenres(item).map(genre=>`<option ${settings.genreOverrides[item.id]===genre?'selected':''}>${escapeHtml(genre)}</option>`).join('')}</select></label>`).join('')}
      </details>
    </section>`;
  }
  return '';
}
