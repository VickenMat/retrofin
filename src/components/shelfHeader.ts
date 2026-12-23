import { escapeHtml } from './html.ts';

export function shelfHeader(label:string, action = '', paging = false):string {
  return `<div class="shelf-heading"><h2>${escapeHtml(label)}</h2><div class="shelf-actions">${action}${paging ? '<div class="shelf-paging" hidden><button data-shelf-step="-1" aria-label="Previous case">‹</button><button data-shelf-step="1" aria-label="Next case">›</button></div>' : ''}</div></div>`;
}
