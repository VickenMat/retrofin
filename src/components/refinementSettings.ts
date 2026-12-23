import { homeSectionOrder, type HomeSection } from '../data/browse.ts';
import { escapeHtml } from './render.ts';
export type Preset='performance'|'balanced'|'showcase';
export const settingsCategories=['Profile','Display','Home','Playback','Subtitles','Accessibility','Remote control','RetroFin appearance','RetroFin browsing','RetroFin animations','Performance','TV Mode','Artwork'] as const;
export type SettingsCategory=typeof settingsCategories[number];
export function normalizeHomeOrder(value:unknown):HomeSection[]{
 const order=Array.isArray(value)?value.filter((x):x is HomeSection=>homeSectionOrder.includes(x)):[];
 return [...new Set([...order,...homeSectionOrder])];
}
export function refinementSettings(category:SettingsCategory,homeOrder:HomeSection[],hidden:HomeSection[],preset:Preset):string {
 const nav=`<nav class="settings-categories" aria-label="Settings categories">${settingsCategories.map(name=>`<button data-settings-category="${escapeHtml(name)}" aria-label="${escapeHtml(name)} preferences" class="${category===name?'active':''}" aria-current="${category===name?'page':'false'}">${escapeHtml(name)}</button>`).join('')}</nav>`;
 let content='';
 if(category==='Home')content=`<section class="settings-card"><h2>Home sections</h2><p>Choose which sections appear and move them into your preferred order.</p><ol class="home-order-list">${homeOrder.map((section,index)=>`<li><label><input type="checkbox" data-home-visible="${section}" ${hidden.includes(section)?'':'checked'}/> ${section==='continue'?'Continue Watching':section==='series'?'TV Shows':section==='live'?'Live TV':section[0].toUpperCase()+section.slice(1)}</label><span><button data-home-move="${section}" data-direction="up" ${index===0?'disabled':''} aria-label="Move ${section} up">↑</button><button data-home-move="${section}" data-direction="down" ${index===homeOrder.length-1?'disabled':''} aria-label="Move ${section} down">↓</button></span></li>`).join('')}</ol></section>`;
 else if(category==='Performance')content=`<section class="settings-card"><h2>Performance preset</h2><p>Controls artwork derivatives, shadow strength and default animation length. Individual appearance settings remain available.</p><label>Preset<select data-performance-preset>${(['performance','balanced','showcase'] as Preset[]).map(value=>`<option value="${value}" ${preset===value?'selected':''}>${value[0].toUpperCase()+value.slice(1)}</option>`).join('')}</select></label><p>Reduced motion always takes priority over animation settings.</p></section>`;
 else if(category==='Profile')content=`<section class="settings-card"><h2>Local demo profile</h2><p>RetroFin is displaying fictional sample media. Jellyfin account details, sign out and Quick Connect require authenticated server integration.</p></section>`;
 else if(category==='Playback'||category==='Subtitles'||category==='Remote control')content=`<section class="settings-card"><h2>${escapeHtml(category)}</h2><p>Requires a connected Jellyfin account and compatible server capabilities. Current playback controls are clearly marked as demo.</p></section>`;
 else if(category==='Accessibility')content=`<section class="settings-card"><h2>Accessibility</h2><p>Keyboard and directional navigation are available throughout browsing. Reduced motion follows the operating system preference. Static case view and animation intensity can be changed in RetroFin animations.</p></section>`;
 else if(category==='RetroFin browsing')content=`<section class="settings-card"><h2>Browsing preferences</h2><p>Movies and TV Shows each save grouping, sorting, presentation, shelf capacity and filters independently in this browser profile.</p></section>`;
 else content='';
 return `${nav}<div class="settings-category-content">${content}</div>`;
}
