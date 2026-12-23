import { escapeHtml } from './html.ts';

export function shelfHeader(label:string, action = '', paging = false, level:1|2=2):string {
  return `<div class="shelf-heading">${level===1?'<h1>':'<h2>'}${escapeHtml(label)}${level===1?'</h1>':'</h2>'}<div class="shelf-actions">${action}${paging ? '<div class="shelf-paging" hidden><button data-shelf-step="-1" aria-label="Previous case">‹</button><button data-shelf-step="1" aria-label="Next case">›</button></div>' : ''}</div></div>`;
}
