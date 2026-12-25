import { homeSectionLabels, type HomeSection } from '../data/home.ts';
export type Preset='performance'|'balanced'|'showcase';
export const settingsCategories=['Account & server','Appearance','Browsing','Physical media','Playback','Performance & storage','Accessibility & controls','Advanced'] as const;
export type SettingsCategory=typeof settingsCategories[number];
export function settingsNavigation(category: SettingsCategory): string {
  const options=settingsCategories.map(name=>`<option value="${name}" ${category===name?'selected':''}>${name}</option>`).join('');
  return `<nav class="settings-categories" aria-label="Settings categories">
    ${settingsCategories.map(name=>`<button data-settings-category="${name}" aria-label="${name} preferences" class="${category===name?'active':''}" aria-current="${category===name?'page':'false'}">${name}</button>`).join('')}
  </nav><label class="settings-category-picker">Category<select data-settings-select aria-label="Settings category">${options}</select></label>`;
}
export function refinementSettings(category:SettingsCategory,homeOrder:HomeSection[],preset:Preset):string {
 let content='';
 if(category==='Browsing'){
   const available=(Object.keys(homeSectionLabels) as HomeSection[]).filter(section=>!homeOrder.includes(section));
   content=`<section class="settings-card"><h3>Home sections</h3><ol class="home-order-list">${homeOrder.map((section,index)=>{
     const label=homeSectionLabels[section];
     return `<li><span>${label}</span><span><button data-home-move="${section}" data-direction="up" ${index===0?'disabled':''} aria-label="Move ${label} up">↑</button><button data-home-move="${section}" data-direction="down" ${index===homeOrder.length-1?'disabled':''} aria-label="Move ${label} down">↓</button><button data-home-remove="${section}" aria-label="Remove ${label}">Remove</button></span></li>`;
   }).join('')}</ol>${available.length?`<h3>Add a section</h3><div class="home-available">${available.map(section=>`<button data-home-add="${section}">Add ${homeSectionLabels[section]}</button>`).join('')}</div>`:''}<button data-home-reset>Reset to defaults</button></section>`;
 } else if(category==='Performance & storage')content=`<section class="settings-card"><h3>Performance preset</h3><p>Eco uses lighter artwork and room finishes. Balanced is the default. Ultra increases artwork detail on capable displays.</p><label>Preset<select data-performance-preset>${(['performance','balanced','showcase'] as Preset[]).map(value=>`<option value="${value}" ${preset===value?'selected':''}>${({performance:'Eco',balanced:'Balanced',showcase:'Ultra'} as const)[value]}</option>`).join('')}</select></label><p>Reduced motion always takes priority over animation settings.</p></section>`;
 else if(category==='Playback')content=`<section class="settings-card"><h3>Native Jellyfin playback</h3><p>RetroFin controls the Disc Launch animation and opens the title in Jellyfin when the account permits playback. Audio tracks, subtitles, streaming quality and playback progress are controlled in Jellyfin.</p></section>`;
 else if(category==='Accessibility & controls')content=`<section class="settings-card"><h3>Navigation and reduced motion</h3><p>Use directional keys or a remote to move between controls. On the case, Left and Right turn it, Up and Down tilt it, and Enter opens it. Reduced motion follows your system preference.</p></section>`;
 return content;
}
