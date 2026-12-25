import {packagingOptions,type Packaging} from '../data/packaging.ts';
import { relatedTitles, shelves, visualFormat, type Format, type Title, type View } from '../data/media.ts';
import { caseInsert } from './booklet.ts';
import { caseGeometry, wrapCrop } from './caseGeometry.ts';
import { demoDetails } from '../data/details.ts';
import { caseArt, mediaBackdrops, mediaImage, mediaThumbnail } from '../artwork/caseArt.ts';
import { artworkUrl, getArtwork } from '../artwork/state.ts';
import type {CatalogCard,CatalogEdition} from '../jellyfin/types.ts';
import { shelfHeader } from './shelfHeader.ts';
import { resumeEntry, type ResumeEntry } from '../data/playback.ts';
import { escapeHtml } from './html.ts';
export { escapeHtml } from './html.ts';

export function artPosition(item: Title): string {
  const index = Math.max(0, mediaArtIds.indexOf(item.id));
  const row=Math.floor(index/5);
  return `--art-x:${(index % 5) * 25}%;--art-y:${row * 50}%;--land-y:${row * 41}%;--backdrop-y:${row * 38}%`;
}
const mediaArtIds = ['night-drive','moon-garden','glass-ocean','last-broadcast','silverline','paper-stars','atlas-house','signal-83','evergreen','after-hours','borrowed-time','red-earth','northbound','small-hours','sunward'];

export function cover(item: Title, authentic = artworkUrl(item.id,'front') ?? mediaImage(item.poster), viewer=false,deferred=false): string {
  const approved=Boolean(authentic?.startsWith('/catalog-api/cover/')||authentic?.startsWith('/cover-api/'));
  const fallback=approved?mediaImage(item.poster):null;
  const composed=item.connected&&!approved&&item.posterRatio!==undefined&&item.posterRatio>1.08;
  const fit=item.name.length>55?.62:item.name.length>35?.76:item.name.length>22?.9:1;
  const style=artPosition(item)+(item.connected?';'+spineDesign(item.name).style+';--sleeve-fit:'+fit:'');
  return `<span class="cover-art ${!mediaArtIds.includes(item.id) ? 'basic-art' : ''} ${composed?'landscape-package':''}" style="${style}" ${item.connected&&!authentic?'data-poster-state="unavailable"':''} aria-hidden="true"><span class="cover-image"></span><span class="cover-vignette"></span><span class="cover-copy"><small>${escapeHtml(item.kicker)}</small><strong>${escapeHtml(item.name)}</strong><i>${item.connected?item.year||'':'RETROFIN · '+item.year}</i></span>${viewer&&fallback?`<img class="front-fallback" draggable="false" src="${escapeHtml(fallback)}"${responsivePoster(fallback,false)} alt="" decoding="async"/>`:''}${authentic ? `<img class="authentic-front" ${approved?'data-approved-front':''} draggable="false" ${fallback?`data-artwork-fallback="${escapeHtml(fallback)}"`:''} ${deferred?'data-poster-src':'src'}="${escapeHtml(authentic)}"${responsivePoster(authentic,viewer,deferred)} alt="" loading="${viewer?'eager':'lazy'}" ${viewer?'fetchpriority="high"':''} decoding="async"/>` : ''}</span>`;
}

function responsivePoster(url:string,viewer:boolean,deferred=false):string{
  if(!/^\/catalog-api\/art\/[a-f0-9-]{36}$/.test(url))return '';
  const widths=viewer?[192,320,640]:[192,320];
  const candidates=widths.map(width=>url+'?w='+width+' '+width+'w').join(', ');
  return (deferred?' data-poster-srcset="':' srcset="')+candidates+'" sizes="'+(viewer?'(max-width: 680px) 215px, 290px':'auto, (max-width: 580px) 115px, 190px')+'"';
}

export function displayFormat(item: Title, override?: Format, suggested=getArtwork(item.id)?.displayCase??(item.connected?undefined:getArtwork(item.id)?.suggestedCase)): Format {
  if (override) return override;
  if (suggested==='dvd') return 'DVD';
  if (suggested==='bluray') return 'Blu-ray';
  if (suggested==='uhd') return 'UHD';
  return visualFormat(item);
}
export const caseLabel=(format:Format)=>format==='UHD'?'4K ULTRA HD':format==='Blu-ray'?'BLU-RAY':'DVD VIDEO';
const shellType=(format:Format)=>format==='UHD'?'uhd':format==='Blu-ray'?'bluray':'dvd';
type CaseAction='data-open'|'data-resume'|'data-collection'|'data-catalog-collection'|'data-channel'|'data-native-item';
function shelfCase({id,key,label,tabIndex,action,size='',format='DVD',header,art,spine='',overlay='',meta}:{
  id:string;key:string;label:string;tabIndex:number;action:CaseAction;size?:string;format?:Format;
  header:string;art:string;spine?:string;overlay?:string;meta:string;
}):string{
  return '<button class="media-card browse-target '+size+'" '+action+'="'+escapeHtml(id)+'" data-focus-key="'+escapeHtml(key)+
    '" tabindex="'+tabIndex+'" aria-label="'+label+'"><span class="case-shell '+shellType(format)+'"><span class="case-top">'+header+
    '</span>'+art+'<span class="case-spine">'+spine+'</span>'+overlay+'</span>'+meta+'</button>';
}

export function categoryCase(args:{
  id:string;key:string;title:string;action:CaseAction;tabIndex:number;view:View;kind:'collection'|'channel';
  art?:string;logo?:string;member?:Title;program?:string;number?:string;progress?:number;demo?:boolean;
}):string{
  const {id,key,title,action,tabIndex,view,kind,member,program,number,progress,demo}=args;
  const name=escapeHtml(title);
  const hero=mediaImage(args.art);
  const logo=mediaImage(args.logo);
  const info=kind==='channel'?(program?escapeHtml(program):''):'';
  const art=view==='spine'?'':'<span class="category-cover category-'+kind+(hero||member?' has-category-art':'')+
    '" aria-hidden="true">'+(hero?'<img class="category-art" src="'+escapeHtml(hero)+'" alt="" loading="lazy" decoding="async">':
      member?cover(member):'')+(logo?'<img class="category-logo" src="'+escapeHtml(logo)+'" alt="" loading="lazy" decoding="async">':'')+
    '<span class="category-copy"><strong>'+name+'</strong>'+(info?'<small>'+info+'</small>':'')+
    (progress!==undefined?'<span class="category-progress"><i style="width:'+Math.max(0,Math.min(100,progress))+'%"></i></span>':'')+'</span></span>';
  const label=kind==='channel'?(number?escapeHtml(number)+' · ':'')+name+(info?' · '+info:''):name;
  const header=kind==='collection'?'COLLECTION':(number?escapeHtml(number)+' · ':'')+(demo?'LIVE DEMO':'LIVE TV');
  const spineImage=hero||logo;
  const spine=(view==='spine'&&spineImage?'<img class="spine-fragment" src="'+escapeHtml(spineImage)+'" alt="" loading="lazy" decoding="async">':'')+
    '<b>'+name+'</b>';
  return shelfCase({id,key,label,tabIndex,action,size:kind==='channel'?'channel-case':'',header,art,spine,meta:
    '<span class="card-meta"><strong>'+name+'</strong>'+(info?'<span>'+info+'</span>':'')+'</span>'});
}

export type RatingMark='community'|'critic';
export function ratingMark(sort:string):RatingMark|undefined{
  if(sort==='rating'||sort==='communityRating')return 'community';
  if(sort==='critic'||sort==='criticRating')return 'critic';
}
function caseRating(item:Title,kind:RatingMark|undefined):string{
  if(!kind)return '';
  const value=kind==='critic'?item.criticRating:item.communityRating;
  const label=kind==='critic'?'Critic rating':'Community rating';
  const valid=typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=(kind==='critic'?100:10);
  const score=valid?(kind==='critic'?Math.round(value)+'%':value.toFixed(1)):'—';
  const spoken=valid?(kind==='critic'?score:score+' out of 10'):'unavailable';
  return `<span class="case-rating ${valid?'':'rating-missing'}" aria-label="${label} ${spoken}"><span aria-hidden="true">${kind==='critic'?'':'★'}</span> ${score}</span>`;
}
function spineDesign(title:string):{style:string;treatment:number}{
  let hash=0;
  for(let i=0;i<title.length;i++)hash=(Math.imul(hash,31)+title.charCodeAt(i))>>>0;
  const palette=[12,26,37,154,178,206,222,254,285,334];
  const hue=palette[hash%palette.length];
  const size=title.length>52?9:title.length>36?10:title.length>24?11:13;
  return {style:`--sleeve-hue:${hue};--spine-font:${size}px`,treatment:hash%4};
}
function spinePrint(item:Title,format:Format):string{
  const {style,treatment}=spineDesign(item.name);
  const tall=item.name.length>36?' long':'';
  const words=item.name.split(/ +/);
  const split=tall&&words.length>2?Math.round(words.length/2):0;
  const name=split?[words.slice(0,split).join(' '),words.slice(split).join(' ')]:[item.name];
  const cap=format==='Blu-ray'?'BLU-RAY':format==='UHD'?'UHD':'DVD';
  return `<span class="spine-print treatment-${treatment}${tall}" style="${style}">
    <b class="spine-title">${name.map(value=>'<span>'+escapeHtml(value)+'</span>').join('')}</b><span class="spine-format">${cap}</span>
  </span>`;
}

export function mediaCard(item: Title, size = '', override?: Format, tabIndex = -1, focusKey = item.id, resume?: ResumeEntry, view:View='cover', rating?:RatingMark): string {
  const format=displayFormat(item,override);
  const name = escapeHtml(item.name);
  const label = resume ? `Resume ${name}${resume.episode ? `, ${escapeHtml(resume.episode)}` : ''}, ${resume.progress}% watched${item.connected?'':' (demo)'}` : `View ${name}${item.year?`, ${item.year}`:''}`;
  const remaining = resume?.remaining ? `${resume.remaining} left` : `${resume?.progress}% watched`;
  const meta = resume
    ? `<span class="resume-meta"><span class="resume-progress" aria-hidden="true"><span style="width:${resume.progress}%"></span></span><span>${resume.episode ? escapeHtml(resume.episode) : name}</span><small>${escapeHtml(remaining)}</small></span>`
    : `<span class="card-meta"><strong>${name}</strong><span>${item.year} · ${escapeHtml(item.genre)}</span></span>`;
  const spine=view==='spine' ? artworkUrl(item.id,'spine') : null;
  const fragmentURL=mediaImage(item.spinePoster??item.poster);
  const fragment=fragmentURL?.startsWith('/catalog-api/art/')?fragmentURL+'?w=192':fragmentURL;
  const spineImage=spine ? `<img class="authentic-spine" src="${escapeHtml(spine)}" alt="" draggable="false" loading="lazy" decoding="async">` :
    view==='spine'&&fragment?`<img class="spine-fragment" ${item.connected?'data-poster-src':'src'}="${escapeHtml(fragment)}" alt="" draggable="false" loading="lazy" decoding="async">`:
    view==='spine'&&mediaArtIds.includes(item.id)?`<span class="spine-fragment spine-demo-fragment" style="${artPosition(item)}"></span>`:'';
  return shelfCase({id:item.id,key:focusKey,label,tabIndex,action:resume?'data-resume':'data-open',size:size+(resume?' continue-card':''),
    format,header:caseLabel(format),art:view==='spine'?'':cover(item,undefined,false,item.connected===true),spine:spineImage+(view==='spine'?spinePrint(item,format):'<b>'+name+'</b>'),
    meta:meta+caseRating(item,rating),overlay:resume?'<span class="case-resume-overlay" aria-hidden="true">▶ Resume'+(item.connected?'':' demo')+'</span>':''});
}

export function homeView(items: Title[], view: View, query: string, section = 'Home', overrides: Record<string, Format> = {}): string {
  const groups = shelves.map(shelf => ({ shelf, titles: items.filter(item => item.shelf === shelf) })).filter(group => group.titles.length);
  return `<main id="main" class="home"><div class="collection-head"><div><div class="eyebrow muted">YOUR LIBRARY</div><h1>${escapeHtml(section)} <span class="count">${items.length} titles</span></h1></div><div class="view-switch" role="group" aria-label="Browsing view">${(['cover','spine','showcase'] as View[]).map(mode => `<button data-view="${mode}" class="${view === mode ? 'active' : ''}" aria-pressed="${view === mode}" title="${mode} view">${mode === 'cover' ? '▦' : mode === 'spine' ? '▥' : '◫'}<span>${mode[0].toUpperCase()+mode.slice(1)}</span></button>`).join('')}</div></div>
  ${groups.length ? groups.map(group => `<section class="shelf-section"><div class="shelf-heading"><div><h2>${escapeHtml(group.shelf)}</h2></div><span>${group.titles.length} CASES</span></div><div class="shelf-niche"><div class="shelf-track view-${view}">${group.titles.map(item => mediaCard(item, '', overrides[item.id],-1,item.id,undefined,view)).join('')}</div><div class="shelf-surface"></div><div class="shelf-edge"></div></div></section>`).join('') : `<div class="empty-state"><h2>No cases found</h2><p>Try another search or collection filter.</p></div>`}
  </main>`;
}

export function episodeRows(item: Title, seasonNumber: number): string {
  const season = item.seasons?.find(entry => entry.number === seasonNumber);
  if (!season) return '';
  return season.episodes.map((episode,index) => {
    const progress = episode.watched ? 100 : episode.progress ?? 0;
    const verb = progress > 0 && progress < 100 ? 'Resume' : 'Play';
    const still=mediaImage(episode.still)??mediaBackdrops(item)[0];
    return `<article class="episode">
      <div class="episode-still" style="${artPosition(item)}" aria-hidden="true">
        ${still?`<img src="${escapeHtml(still)}" alt="" loading="lazy" decoding="async">`:''}
        <span class="episode-number">${String(episode.number??index+1).padStart(2,'0')}</span>
      </div>
      <div class="episode-copy">
        <h3>${escapeHtml(episode.title)}</h3>
        <p>${escapeHtml(episode.description)}</p>
        <span class="episode-status">${escapeHtml(episode.duration)} <span aria-hidden="true">·</span> ${episode.watched ? 'Watched' : progress ? `${progress}% viewed` : 'Unwatched'}</span>
        ${progress ? `<progress value="${progress}" max="100" aria-label="Episode playback progress"></progress>` : ''}
      </div>
      ${item.connected&&episode.id?`<button data-native-item="${escapeHtml(episode.id)}" aria-label="Open ${escapeHtml(episode.title)} in Jellyfin">Open in Jellyfin</button>`:
      `<button data-episode="${index}" aria-label="${verb} ${escapeHtml(episode.title)} demo"><span aria-hidden="true">▶</span> ${verb}</button>`}
      ${mediaActions(episode.title,(item.connected&&episode.id?mediaActionLink(episode.id):
        `<button data-menu-episode="${index}">${verb} demo</button>`)+'<button data-show-media-info>Media information</button>',Boolean(item.connected))}
    </article>`;
  }).join('');
}

function seasonsView(item: Title, seasonNumber: number): string {
  if (!item.seasons?.length) return '';
  return `<section class="seasons" aria-labelledby="season-heading">
    <div class="section-title-row"><h2 id="season-heading">Seasons & episodes</h2>
      <select data-season aria-label="Choose season">${item.seasons.map(s=>`<option value="${s.number}" ${s.number===seasonNumber?'selected':''}>Season ${s.number}</option>`).join('')}</select>
    </div>
    <div class="season-cases">${item.seasons.map(s=>`<div class="season-entry"><button class="season-case ${s.number===seasonNumber?'active':''}" data-season-card="${s.number}" aria-pressed="${s.number===seasonNumber}">
      <span class="season-case-art ${item.format==='DVD'?'season-dvd':''}" style="${artPosition(item)}">${mediaImage(s.artwork) ? `<img draggable="false" src="${escapeHtml(mediaImage(s.artwork)!)}" alt="" loading="lazy"/>` : ''}</span>
      <span>Season ${s.number}</span></button>
      ${mediaActions('Season '+s.number,`<button data-menu-season="${s.number}">View episodes</button>`+
        (item.connected&&s.id?mediaActionLink(s.id):'')+'<button data-show-case-art>Case artwork</button>',Boolean(item.connected))}</div>`).join('')}
    </div>
    <div class="episode-list" aria-label="Season ${seasonNumber} episodes">${episodeRows(item,seasonNumber)}</div>
  </section>`;
}

function artworkDetails(item: Title): string {
  const manifest = getArtwork(item.id);
  if (!manifest) return '';
  const original = artworkUrl(item.id,'original');
  const surfaces = (['front','back','spine','disc','interior','insert'] as const).map(surface=>{
    const texture=manifest.textures[surface];
    if (!texture) return '';
    const source=surface==='interior' ? undefined : manifest.surfaceProvenance?.[surface];
    return `<li><strong>${surface}</strong> · ${escapeHtml(source?.authenticity ?? texture.authenticity)} · ${escapeHtml(source?.provider ?? texture.provider)} · ${texture.width}×${texture.height}px</li>`;
  }).join('');
  return `<details class="artwork-source"><summary>Artwork source and editions</summary>
    <p>${escapeHtml(manifest.acquisitionStatus.replaceAll('_',' '))} · ${manifest.alternates.length} editions${original ? ` · <a href="${escapeHtml(original)}" target="_blank" rel="noopener">View original wrap</a>` : ''}</p>
    <ul>${surfaces}</ul>
    ${manifest.provenance ? `<p>Acquired ${escapeHtml(manifest.provenance.acquiredAt)} · SHA-256 <code>${escapeHtml(manifest.provenance.hash)}</code></p>` : ''}
    <ul>${manifest.alternates.map(edition=>`<li>${escapeHtml(edition.kind)} · ${escapeHtml(edition.authenticity)} · ${edition.width}×${edition.height}px${edition.pinned?' · pinned':''}</li>`).join('')}</ul>
  </details>`;
}

function caseViewer(item: Title, format: Format, seasonNumber:number, angle: number, isOpen: boolean, staticView: boolean, wrapUrl: string | undefined, cropBounds: {backEnd:number;spineEnd:number},packaging:Packaging): string {
  const geometry = caseGeometry(format,packaging);
  const depth = item.kind === 'series' && packaging==='auto' ? Math.round(geometry.depthPx * 1.62) : geometry.depthPx;
  const crop = wrapCrop(cropBounds.backEnd,cropBounds.spineEnd);
  const season=item.seasons?.find(season=>season.number===seasonNumber);
  const {front:regularFront,back,spine,disc,interior}=caseArt(item,season);
  const approvedFront=artworkUrl(season?.id??item.id,'front')??artworkUrl(item.id,'front');
  const front=approvedFront || (season?.artwork?null:mediaImage(item.viewerPoster)) || regularFront;
  const fallbackBack=item.connected?mediaThumbnail(item.poster,320):undefined;
  const facts=[item.year||'',item.runtime,item.rating].filter(Boolean).join(' · ');
  const texture = (key: string, value: string|null|undefined) => value ? `--${key}:url('${escapeHtml(value)}');` : '';
  const styles = [
    `--case-width:${geometry.widthPx}px;--case-height:${geometry.heightPx}px;--case-depth:${depth}px;--angle:${angle}deg;`,
    `--wrap-back-scale:${crop.backScale}%;--wrap-front-scale:${crop.frontScale}%;--wrap-spine-position:${crop.spinePosition}%;`,
    texture('wrap-url',wrapUrl)
  ].join('');
  return `<section class="viewer-panel" aria-label="Physical case viewer">
    <div class="viewer-stage beta-tabletop floating-case ${staticView?'case-static':''}" style="${styles}">
      <div class="viewer-floor" aria-hidden="true"></div>
      <div class="case-interaction" tabindex="0" role="button" aria-describedby="case-controls-help" aria-label="${escapeHtml(item.name)} case" aria-pressed="${isOpen}">
        <div class="viewer-mount"><div class="viewer-rotator ${isOpen?'is-open':''}" aria-hidden="true">
          <div data-packaging="${geometry.packaging}" class="viewer-case ${shellType(format)} ${item.kind==='series'?'series-box':''} ${wrapUrl?'has-wrap':''} ${approvedFront?'has-authentic':''} ${back?'has-auth-back':''} ${spine?'has-auth-spine':''} ${interior?'has-auth-interior':''}">
            <div class="viewer-back"><div class="back-art" style="${artPosition(item)}"><div class="back-image"></div>
              ${wrapUrl ? `<img draggable="false" class="wrap-back-img" src="${escapeHtml(wrapUrl)}" alt=""/>` : ''}
              ${fallbackBack?`<img draggable="false" class="back-fallback" src="${escapeHtml(fallbackBack)}" alt="" loading="lazy" decoding="async">`:''}
              ${back ? `<img draggable="false" class="authentic-back" src="${escapeHtml(back)}" alt="" decoding="async"/>` : ''}
              <div class="back-copy">${mediaArtIds.includes(item.id)?'<small>RETROFIN ORIGINAL</small>':''}<h3>${escapeHtml(item.name)}</h3>${item.synopsis?`<p>${escapeHtml(item.synopsis)}</p>`:''}<small>${escapeHtml(facts)}</small></div>
            </div></div>
            <div class="viewer-interior"><div class="tray-ring"></div><div class="disc-hub"></div>
              <div class="disc" style="${artPosition(item)}"><strong class="basic-disc-label">${escapeHtml(item.name)}</strong>${disc?`<img draggable="false" class="authentic-disc" src="${escapeHtml(disc)}" alt="" decoding="async">`:''}</div>
            </div>
            <div class="case-lid"><div class="lid-liner">${caseInsert(item,seasonNumber,false,format)}</div><div class="viewer-cover">
              <div class="case-top">${item.kind==='series'?'SERIES COLLECTION':caseLabel(format)}</div>
              ${cover(item,front,true)}${wrapUrl ? `<img draggable="false" class="wrap-front-img" src="${escapeHtml(wrapUrl)}" alt=""/>` : ''}
            </div>
              <div class="lid-edge lid-edge-top"></div><div class="lid-edge lid-edge-bottom"></div>
              <div class="lid-edge lid-edge-opening"><span class="lid-latch"></span></div>
              <div class="lid-edge lid-edge-hinge"></div>
            </div>
            <div class="viewer-spine"><span>${wrapUrl?'':escapeHtml(item.name)}</span>${spine?`<img class="viewer-spine-art" src="${escapeHtml(spine)}" alt="" draggable="false" decoding="async"/>`:''}</div><div class="viewer-top"></div>
            <div class="viewer-bottom"></div><div class="viewer-outer"><span class="case-grip"></span><span class="tray-latch"></span></div><div class="viewer-hinge"></div>
          </div>
        </div></div>
      </div>
    </div>
    <div class="case-action"><button data-open-case aria-pressed="${isOpen}">${isOpen?'Close case':'Open case'}</button>
      <span class="sr-only" id="case-controls-help">Use a pointer, touch or the direction keys to inspect the case. Press Enter to open and Escape to leave the viewer.</span></div>
  </section>`;
}

function externalLink(value?:string):string|null {
  if(!value)return null;
  try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:null;}
  catch{return null;}
}

function mediaActions(title:string,actions:string,connected:boolean):string{
  const unavailable=connected?`<p class="media-menu-unavailable">Favorites, watched status, playlists and collections can be changed in Jellyfin with a permitted account.</p>`:
    '<p class="media-menu-unavailable">Playlists and collections require a connected library.</p>';
  return `<details class="media-menu"><summary aria-label="Actions for ${escapeHtml(title)}" title="More actions"><span aria-hidden="true">⋯</span></summary>
    <div class="media-menu-body">${actions}${unavailable}</div></details>`;
}
function mediaActionLink(id:string,label='Open in Jellyfin'):string{
  return `<button type="button" data-menu-native="${escapeHtml(id)}">${label}</button>`;
}

export function detailView(item: Title, seasonNumber: number, angle: number, isOpen: boolean, staticView: boolean, _launchMode: string, override?: Format, wrapUrl?: string, cropBounds = {backEnd:47.36,spineEnd:52.64}, previewFront?:string | null, permittedTitle?:(item:Title)=>boolean, preferPoster=true, catalog?:{editions?:CatalogEdition[];edition?:string;resume?:CatalogCard['resume'];playback?:boolean},backdropQuality='balanced',caseMaterial='auto',packaging:Packaging='auto',explicitPackaging:Packaging='auto'): string {
  const format=displayFormat(item,override);
  const fictional=mediaArtIds.includes(item.id);
  const info=fictional||item.id==='local-reference'?demoDetails(item):null;
  const people=item.people??info?.cast??[];
  const [backdrop,...fallbacks]=backdropQuality==='off'?[]:mediaBackdrops(item,previewFront,preferPoster,backdropQuality);
  const edition=catalog?.editions?.find(option=>option.id===catalog.edition);
  const genres=[...new Set([item.genre,...(item.genres??[])].filter(Boolean))].join(' / ');
  const logo=mediaImage(item.logo);
  const trailer=externalLink(item.trailer);
  const credits=[
    ['Director',item.director??info?.director],
    ['Writers',item.writers?.join(', ')],
    ['Studios',item.studios?.join(', ')??item.studio??info?.studio]
  ].filter((entry):entry is [string,string]=>Boolean(entry[1]));
  const specs=[
    ['Case',format],
    ['Video',[(edition?.resolution??item.resolution)?`${edition?.resolution??item.resolution}p`:undefined,item.hdr].filter(Boolean).join(' · ')],
    ['Audio',(edition?.audio??item.audioLanguages)?.join(', ')],
    ['Subtitles',(edition?.subtitles??item.subtitleLanguages)?.join(', ')]
  ].filter((entry):entry is [string,string]=>Boolean(entry[1]));
  const providers=item.providerLinks?.flatMap(provider=>{const url=externalLink(provider.url);return url?[`<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(provider.name)}</a>`]:[];})??[];
  const resume=resumeEntry(item);
  const remaining=item.kind==='movie'&&item.runtimeMs?item.runtimeMs-(catalog?.resume?.positionMs??resume?.request.positionMs??0):0;
  const finish=remaining>0?new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit'}).format(Date.now()+remaining):'';
  const primaryAction=item.connected?(catalog?.playback?`<button data-menu-action="catalog-launch">${catalog.resume?'Resume':'Play'} in Jellyfin</button>`:''):
    `<button data-menu-action="launch">${resume?'Resume':'Play'} demo</button>`;
  const actionTrailer=trailer?`<a href="${escapeHtml(trailer)}" target="_blank" rel="noopener noreferrer">Trailer</a>`:
    fictional?'<button data-menu-action="trailer">Trailer demo</button>':'';
  const localState=item.connected?'':`<button data-menu-action="favorite" aria-pressed="false">Favorite</button><button data-menu-action="watched" aria-pressed="false">Watched</button>`;
  const extras=item.features??info?.extras??[];
  const related=item.connected?[]:relatedTitles(item,undefined,value=>(item.kind!=='series'||value.kind==='series')&&Boolean(permittedTitle?.(value)??true));
  return `<main id="main" class="detail polish-detail screening-detail ${item.connected?'connected-detail':''} ${item.kind==='series'?'series-detail':'movie-detail'}" data-case-material="${escapeHtml(caseMaterial)}" data-backdrop-quality="${escapeHtml(backdropQuality)}" style="${artPosition(item)}">
    <div class="detail-background" aria-hidden="true">${backdrop?`<img src="${escapeHtml(backdrop)}" data-backdrops="${escapeHtml(JSON.stringify(fallbacks))}" alt="" draggable="false" decoding="async"/>`:''}</div>
    <button class="back-link" data-back>← <span>Back to library</span></button>
    <div class="detail-grid">
      ${caseViewer(item,format,seasonNumber,angle,isOpen,staticView,wrapUrl,cropBounds,packaging)}
      <article class="detail-info">
        ${genres?`<p class="detail-overline">${escapeHtml(genres)}</p>`:''}
        <h1><span class="detail-title-text">${escapeHtml(item.name)}</span>${logo?`<img class="detail-logo" src="${escapeHtml(logo)}" alt="" aria-hidden="true" decoding="async">`:''}</h1>
        <div class="detail-metadata">${[item.year||'',item.rating,item.runtime].filter(Boolean).map(value=>`<span>${escapeHtml(String(value))}</span>`).join('')}
          ${item.communityRating===undefined?'':`<span aria-label="Community rating ${item.communityRating.toFixed(1)} out of 10">★ ${item.communityRating.toFixed(1)}</span>`}
          ${item.criticRating===undefined?'':`<span aria-label="Critic rating ${item.criticRating} percent">${item.criticRating}% critics</span>`}
          ${finish?`<span title="Estimated if started now">Finishes around ${escapeHtml(finish)}</span>` : ''}
        </div>
        <div class="detail-actions">
          ${item.connected?`${catalog?.playback?`<button class="play-button" data-catalog-launch>▶ ${catalog.resume?'Resume':'Play'} in Jellyfin</button>`: ''}<button class="secondary-button" data-native-item="${escapeHtml(item.id)}">Open in Jellyfin</button>`:
          `<button class="play-button" data-launch>▶ <span>${resume?'Resume':item.kind==='series'?'Play episode':'Play'} <small>demo</small></span></button>`}
          ${trailer?`<a class="secondary-button" href="${escapeHtml(trailer)}" target="_blank" rel="noopener noreferrer">Trailer</a>`:fictional?'<button class="secondary-button" data-trailer>Trailer <small>demo</small></button>':''}
          ${item.connected?'':`<button class="secondary-button" data-favorite aria-pressed="false">♡ <span>Favorite</span></button>
          <button class="secondary-button" data-watched aria-pressed="false">✓ <span>Watched</span></button>`}
          ${mediaActions(item.name,primaryAction+actionTrailer+localState+
            '<button data-show-media-info>Media information</button><button data-show-case-art>Case artwork</button>'+
            (item.connected?mediaActionLink(item.id):''),Boolean(item.connected))}
        </div>
        ${resume?.episode?`<p class="detail-resume">${escapeHtml(resume.episode)}${resume.remaining?` · ${escapeHtml(resume.remaining)} left`:''}</p>`:''}
        ${catalog?.resume?`<p class="detail-resume">${catalog.resume.progress}% watched</p>`: ''}
        ${catalog?.editions&&catalog.editions.length>1?`<label class="catalog-edition">Case edition <select data-catalog-edition>
          <option value="">Default</option>${catalog.editions.map(option=>`<option value="${escapeHtml(option.id)}" ${edition?.id===option.id?'selected':''}>${escapeHtml(option.title)}${option.resolution?' · '+option.resolution+'p':''}</option>`).join('')}</select></label>`:''}
        ${item.tagline?`<p class="detail-tagline">${escapeHtml(item.tagline)}</p>`: ''}
        ${item.synopsis?item.synopsis.length>420?`<details class="detail-synopsis"><summary>Synopsis</summary><p class="synopsis">${escapeHtml(item.synopsis)}</p></details>`:`<p class="synopsis">${escapeHtml(item.synopsis)}</p>`:''}
        ${credits.length?`<dl class="screening-credits">${credits.map(([label,value])=>`<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl>`:''}
        <details class="detail-more"><summary>Media information</summary><label class="catalog-edition">Physical package <select data-title-packaging>${packagingOptions(explicitPackaging).replace('Match approved artwork or title','Use library default')}</select></label><dl class="screening-credits">${specs.map(([label,value])=>`<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl>
          ${providers.length?`<div class="provider-links">${providers.join('')}</div>`:''}
          ${artworkDetails(item)}
          ${item.connected?'<details class="artwork-review" data-artwork-review><summary>Case artwork</summary><p data-artwork-note role="status"></p><dl>'+(['front','spine','back','disc','insert'] as const).map(surface=>'<div><dt>'+surface+'</dt><dd data-surface-state="'+surface+'">Fallback</dd></div>').join('')+'</dl><button data-artwork-refresh>Refresh case artwork</button></details>':''}
          <button data-booklet>Read printed insert</button>
        </details>
      </article>
    </div>
    <div class="detail-lower">
      ${seasonsView(item,seasonNumber)}
      ${people.length?`<section class="detail-cast"><h2>Cast & crew${fictional?'<small>Fictional cast</small>':''}</h2>
        <div class="cast-list" role="list" aria-label="Cast and crew" tabindex="0" data-cast-track>
        ${people.map(person=>{const portrait=mediaImage(person.portrait);return `<div class="cast-person" role="listitem" tabindex="-1" data-cast-person>
          ${portrait?`<img src="${escapeHtml(portrait)}" alt="" loading="lazy" decoding="async" width="108" height="136"/>`:`<span class="cast-avatar" aria-hidden="true">${escapeHtml(person.name.split(' ').map(word=>word[0]).join(''))}</span>`}
          <strong>${escapeHtml(person.name)}</strong>${person.character?`<small>${escapeHtml(person.character)}</small>`:''}
        </div>`;}).join('')}</div>
      </section>`:''}
      ${item.connected?'<div data-catalog-supplement-content></div>':''}
      ${extras.length?`<section class="screening-extras"><h2>Extras</h2><ul class="extras-list">${extras.map(extra=>`<li>${escapeHtml(extra)}</li>`).join('')}</ul></section>`:''}
    </div>
    ${related.length?`<section class="related browse-row" data-row="0" aria-label="${item.kind==='series'?'Related shows':'More like this'}">${shelfHeader(item.kind==='series'?'Related shows':'More like this','<button data-related-view-all>View all</button>')}<div class="shelf-niche"><div class="shelf-track view-cover">${related.map((value,index)=>mediaCard(value,'related-card',undefined,index===0?0:-1,`related:${value.id}`)).join('')}</div><div class="shelf-surface"></div><div class="shelf-edge"></div></div></section>`:''}
  </main>`;
}

export function settingsView(material: string, light: number, accent: string, caseSize: number, density: number, animation: number, launchMode: string, staticView: boolean, overrides: Record<string, Format>, wrapTitle: string | null, mode = 'desktop', crop = {backEnd:47.36,spineEnd:52.64}, category?: string): string {

  const cards: Record<string, string> = {};
  if (!category || category === 'Appearance') cards.material = `<section class="settings-card"><h3>Library atmosphere</h3><p>Change the shelf material and light that frame your cases.</p><label>Shelf material<select data-setting="material">${['theme','walnut','oak','black','metal'].map(value => `<option value="${value}" ${material === value ? 'selected' : ''}>${value==='theme'?'Theme default':value[0].toUpperCase()+value.slice(1)}</option>`).join('')}</select></label><label>Ambient lighting <output>${light}%</output><input type="range" min="0" max="100" value="${light}" data-setting="light"/></label><label>Accent color<input type="color" value="${escapeHtml(accent || '#c9a36c')}" data-setting="accent"/></label></section>`;
  if (!category || category === 'Browsing') cards.presentation = `<section class="settings-card"><h3>Case presentation</h3><p>Control the size and spacing of your physical collection.</p><label>Case size <output>${caseSize}%</output><input type="range" min="80" max="120" value="${caseSize}" data-setting="caseSize"/></label><label>Shelf spacing <output>${density}%</output><input type="range" min="80" max="120" value="${density}" data-setting="density" aria-label="Shelf spacing"/></label></section>`;
  if (!category || category === 'Accessibility & controls') {
    cards.motion = `<section class="settings-card"><h3>Motion</h3>
      <label>Animation intensity <output>${animation}%</output><input type="range" min="0" max="100" value="${animation}" data-setting="animation"/></label>
      <label class="checkbox-setting"><input type="checkbox" data-static ${staticView?'checked':''}/> Static case view</label>
    </section>`;
  }
  if (!category || category === 'Playback') {
    cards.launch = `<section class="settings-card"><h3>Disc Launch</h3><label>Animation<select data-launch-mode><option value="off" ${launchMode === 'off' ? 'selected' : ''}>Disabled</option><option value="quick" ${launchMode === 'quick' ? 'selected' : ''}>Quick · 2.8 seconds</option><option value="full" ${launchMode === 'full' ? 'selected' : ''}>Cinematic · 5.3 seconds</option></select></label></section>`;
  }
  if (!category || category === 'Advanced') {
    const titleChoices = titlesForSettings.slice(0,200).map(item=>`<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join('');
    cards.overrides = `<section class="settings-card"><h3>Case overrides</h3><p>Choose a presentation for titles with known packaging preferences.</p><label>Title<select data-override-title><option value="">Choose a title</option>${titleChoices}</select></label><label>Case type<select data-override-format><option value="auto">Automatic</option><option value="DVD">Black DVD</option><option value="Blu-ray">Blue Blu-ray</option><option value="UHD">Black UHD</option></select></label><p class="setting-status">${Object.keys(overrides).length} manual override${Object.keys(overrides).length === 1 ? '' : 's'}</p></section>`;
    cards.wrap = `<section class="settings-card wrap-settings"><h3>Local full-wrap test</h3><p>Choose a title and a local image to preview in this browser session.</p><label>Title<select data-wrap-title><option value="">Choose a title</option>${titlesForSettings.slice(0,200).map(item => `<option value="${escapeHtml(item.id)}" ${wrapTitle === item.id ? 'selected' : ''}>${escapeHtml(item.name)}</option>`).join('')}</select></label><label>Full-wrap image<input type="file" accept="image/png,image/jpeg,image/webp" data-wrap-file/></label><span class="setting-status">Back · spine · front layout</span><label>Back edge (%)<input type="number" min="30" max="60" step="0.01" value="${crop.backEnd}" data-crop="backEnd"/></label><label>Spine edge (%)<input type="number" min="32" max="70" step="0.01" value="${crop.spineEnd}" data-crop="spineEnd"/></label></section>`;
  }
  if (!category || category === 'Accessibility & controls') cards.television = `<section class="settings-card"><h3>Presentation mode</h3><p>Select desktop or television viewing independently of screen resolution.</p><label>Interface scale<select data-presentation-mode><option value="desktop" ${mode==='desktop'?'selected':''}>Desktop</option><option value="tenfoot" ${mode==='tenfoot'?'selected':''}>10-Foot Mode</option></select></label><p>Directional controls work in both modes. A connected gamepad can suggest 10-Foot Mode until you choose a mode manually.</p></section>`;
  return Object.values(cards).join('');
}
import { titles as titlesForSettings } from '../data/media.ts';
