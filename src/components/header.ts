import type {View} from '../data/media.ts';

const icons = {
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  profile:'<circle cx="12" cy="8" r="3"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="m10 3-.5 2.1-2 .9-2-.8-2 3.5 1.7 1.4v2.2L3.5 14l2 3.5 2-.8 2 .9.5 2.4h4l.5-2.4 2-.9 2 .8 2-3.5-1.7-1.7v-2.2l1.7-1.4-2-3.5-2 .8-2-.9L14 3Z"/>',
  dashboard:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M10 9v11"/>',
  metadata:'<path d="M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4m-6 2v4"/>',
  connect:'<path d="M12 3 5 13h6l-1 8 9-11h-6l1-7Z"/>',
  favorite:'<path d="M20.8 8.5c0 4.1-8.8 9.5-8.8 9.5S3.2 12.6 3.2 8.5a4.4 4.4 0 0 1 8.8-1 4.4 4.4 0 0 1 8.8 1Z"/>',
  resume:'<path d="M7 4v16l13-8Z"/>',
  surprise:'<path d="M4 7h3l10 10h3m-4-4 4 4-4 4M4 17h3l3-3m4-4 3-3h3m-4-4 4 4-4 4"/>',
  signout:'<path d="M12 4H5v16h7m2-13 5 5-5 5m5-5H9"/>'
};

function icon(type:keyof typeof icons):string {
  return `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">${icons[type]}</svg>`;
}

const viewNames={cover:'Cover',spine:'Spine',showcase:'Showcase'} as const;
const viewModes=Object.entries(viewNames);
export function navigationViews(view:View):string{
  return `<div class="nav-views" data-nav-views>
    <div class="nav-view-buttons" role="group" aria-label="Browsing view">${viewModes.map(([mode,label])=>
      `<button type="button" data-view="${mode}" aria-label="${label} view" aria-pressed="${view===mode}">${label}</button>`).join('')}</div>
    <select data-nav-view aria-label="Browsing view">${viewModes.map(([mode,label])=>
      `<option value="${mode}" ${view===mode?'selected':''}>${label}</option>`).join('')}</select>
  </div>`;
}

export function headerControls(searchOpen:boolean, menuOpen:boolean, connected=false):string {
  const menuButton = (label:string,symbol:keyof typeof icons,attributes:string,placeholder=false) =>
    `<button role="menuitem" ${attributes}>${icon(symbol)}<span>${label}</span>${placeholder?'<small>Connect</small>':''}</button>`;
  return `<div class="header-end">
    <button type="button" class="header-icon" data-search aria-label="Search" aria-controls="header-search" aria-expanded="${searchOpen}">${icon('search')}</button>
    <button type="button" class="header-icon" data-section="settings" aria-label="Settings">${icon('settings')}</button>
    <div class="menu-wrap"><button type="button" class="header-avatar" data-more aria-label="Profile and more options" aria-haspopup="menu" aria-controls="profile-menu" aria-expanded="${menuOpen}">R</button>
      <div id="profile-menu" class="more-menu" ${menuOpen?'':'hidden'} role="menu" aria-label="Profile menu">
        ${menuButton('Profile','profile','data-section="settings" data-profile')}
        ${menuButton('Settings','settings','data-section="settings"')}
        ${menuButton('Favorites','favorite','data-section="favorites"')}
        ${menuButton('Continue Watching','resume','data-section="continue"')}
        ${connected?'':menuButton('Surprise Me','surprise','data-surprise')}
        <div role="separator"></div>
        ${connected?'':menuButton('Dashboard','dashboard','data-account="Dashboard"',true)}
        ${connected?'':menuButton('Metadata Manager','metadata','data-account="Metadata Manager"',true)}
        <div role="separator"></div>
        ${connected?'':menuButton('Quick Connect','connect','data-account="Quick Connect"',true)}
        ${connected?menuButton('Sign Out','signout','data-catalog-disconnect'):menuButton('Sign Out','signout','data-account="Sign Out"',true)}
      </div>
    </div>
  </div>
  <form id="header-search" class="header-search" role="search" aria-label="Library search" ${searchOpen?'':'hidden'}>
    <label class="sr-only" for="library-search">Search your collection</label>
    <input id="library-search" type="search" inputmode="search" enterkeyhint="search" placeholder="Search your collection" autocomplete="off">
    <div id="search-suggestions"></div>
  </form>`;
}
