import { caseArt,mediaThumbnail, mediaBackdrops } from '../artwork/caseArt.ts';
import type { Format, Title } from '../data/media.ts';
import { escapeHtml } from './html.ts';

function guideRows(item:Title,seasonNumber:number) {
  if(item.kind==='series'){
    const season=item.seasons?.find(entry=>entry.number===seasonNumber);
    return season?.episodes.map((episode,index)=>({title:episode.title,number:episode.number??index+1,caption:episode.duration}))??[];
  }
  return item.chapters?.flatMap((chapter,index)=>{
    if(typeof chapter==='string')return chapter.trim()?[{title:chapter,number:index+1,caption:''}]:[];
    return chapter.title.trim()?[{title:chapter.title,number:chapter.number??index+1,caption:/^\d{1,2}:\d{2}(?::\d{2})?$/.test(chapter.time??'')?chapter.time!:''}]:[];
  })??[];
}

export function caseInsert(item:Title,seasonNumber:number,expanded=false,format:Format=item.format):string {
  const season=item.seasons?.find(entry=>entry.number===seasonNumber);
  const artwork=caseArt(item,season);
  const art=mediaThumbnail(artwork.front??mediaBackdrops(item)[0],192);
  const rows=guideRows(item,seasonNumber);
  const guide=rows.length?item.kind==='series'?'Episode guide':'Chapter guide':'';
  const meta=[item.kind==='series'?`Season ${seasonNumber}`:item.year||'',item.runtime].filter(Boolean).join(' · ');
  const page=`<div class="booklet-print ${guide?'has-guide':'art-leaf'}">
    <div class="booklet-art">${art?`<img src="${escapeHtml(art)}" alt="" draggable="false" loading="lazy" decoding="async">`:''}<strong>${escapeHtml(item.name)}</strong></div>
    ${!guide&&(item.director||item.studio||item.synopsis)?`<div class="booklet-notes">${item.director||item.studio?`<strong>${escapeHtml([item.director,item.studio].filter(Boolean).join(' · '))}</strong>`:''}${item.synopsis?`<p>${escapeHtml(item.synopsis)}</p>`:''}</div>`:''}
    ${guide?`<div class="booklet-caption"><span>${guide}</span><span>${escapeHtml(meta)}</span></div>
    <ol>${(expanded?rows:rows.slice(0,6)).map(row=>`<li><span>${String(row.number).padStart(2,'0')}</span><span>${escapeHtml(row.title)}</span>${row.caption?`<small>${escapeHtml(row.caption)}</small>`:''}</li>`).join('')}</ol>`:''}
    <div class="booklet-colophon"><span>${escapeHtml(guide?item.name:[item.director,item.studio].filter(Boolean).join(' · ')||item.name)}</span><span>${escapeHtml(guide?format:meta)}</span></div>
  </div>`;
  const leaf=artwork.insert?`<div class="authorized-insert"><img src="${escapeHtml(artwork.insert)}" alt="${escapeHtml(item.name)} printed insert" data-insert-art draggable="false" decoding="async"></div>`:'';
  return `<div class="case-insert ${expanded?'expanded-insert':''}">${leaf}${page}</div>`;
}
