import { escapeHtml } from './html.ts';

export function shelfHeader(label:string, action = '', level:1|2=2):string {
  return `<div class="shelf-heading"><h${level}>${escapeHtml(label)}</h${level}><div class="shelf-actions">${action}</div></div>`;
}
