import { artPosition, escapeHtml } from './render.ts';
import type { Title } from '../data/media.ts';

export const launchDuration = {off:0, quick:2400, full:4600} as const;
export type LaunchMode = keyof typeof launchDuration;
export function launchPreference(value: unknown): LaunchMode {
  return value === 'off' || value === 'full' ? value : 'quick';
}

export function discLaunch(item: Title, title: string, mode: Exclude<LaunchMode,'off'>): HTMLDialogElement {
  const dialog = document.createElement('dialog');
  dialog.className = 'disc-launch';
  dialog.setAttribute('aria-label','Disc Launch demo');
  dialog.dataset.mode = mode;
  dialog.style.setProperty('--launch-duration',`${launchDuration[mode]}ms`);
  dialog.innerHTML = `<div class="disc-launch-scene" aria-hidden="true" style="${artPosition(item)}">
    <div class="launch-tv"><div class="launch-tv-picture"><span>Playback demo</span></div></div>
    <div class="launch-deck-top"></div><div class="launch-deck"><span class="deck-slot"></span><span class="deck-eject"></span><span class="deck-led"></span></div>
    <div class="launch-tray"><div class="launch-tray-ring"></div><div class="launch-lid"></div></div>
    <div class="launch-disc-path"><div class="launch-moving-disc"><span></span></div></div>
  </div>
  <div class="disc-launch-caption"><div><strong>${escapeHtml(title)}</strong><p>Simulated playback</p></div><button data-skip autofocus>Skip animation</button></div>`;
  return dialog;
}
