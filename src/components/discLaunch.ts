import type { ArtworkManifest } from '../artwork/client.ts';
import { caseArt, mediaBackdrops, mediaImage } from '../artwork/caseArt.ts';
import { cover, displayFormat, escapeHtml } from './render.ts';
import type { Format, Season, Title } from '../data/media.ts';

export const launchDuration = {off:0, quick:2760, full:5290} as const;
export type LaunchMode = keyof typeof launchDuration;
export function launchPreference(value: unknown): LaunchMode {
  return value === 'off' || value === 'full' ? value : 'quick';
}

export function paintLaunchArtwork(dialog:HTMLDialogElement,item:Title,season?:Season,override?:Format,manifest?:ArtworkManifest,still?:string):void {
  const art=caseArt(item,season,manifest);
  const format=displayFormat(item,override,art.suggestedCase);
  const label=season ? `Season ${season.number}` : format;
  if(!mediaBackdrops(item)[0]&&!art.front)dialog.classList.add('launch-no-still');
  else dialog.classList.remove('launch-no-still');
  const front=dialog.querySelector('.launch-cover')!;
  front.innerHTML=`<span class="launch-edition">${escapeHtml(label)}</span>${cover(item,art.front)}`;
  dialog.dataset.caseFormat=format;
  for(const [selector,url] of [
    ['.launch-back',art.back],
    ['.launch-spine',art.spine],
    ['.launch-moving-disc',art.disc],
    ['.launch-tv-picture',mediaImage(still) ?? mediaBackdrops(item)[0] ?? art.front]
  ] as const){
    const surface=dialog.querySelector(selector)!;
    const previous=surface.querySelector('img');
    if(previous?.getAttribute('src')===url)continue;
    previous?.remove();
    if(url)surface.insertAdjacentHTML('afterbegin',`<img src="${escapeHtml(url)}" alt="" draggable="false" decoding="async">`);
  }
}

export function discLaunch(item: Title, title: string, mode: Exclude<LaunchMode,'off'>, season?:Season, override?:Format, still?:string, handoff=false): HTMLDialogElement {
  const dialog = document.createElement('dialog');
  dialog.className = 'disc-launch';
  dialog.setAttribute('aria-label',handoff?'Disc Launch':'Disc Launch demo');
  dialog.dataset.mode = mode;
  dialog.style.setProperty('--launch-duration',`${launchDuration[mode]}ms`);
  dialog.innerHTML = `<div class="disc-launch-scene" aria-hidden="true">
    <div class="launch-tv"><div class="launch-tv-picture"><span>${handoff?'Jellyfin':'Playback demo'}</span></div></div>
    <div class="launch-deck-top"></div><div class="launch-deck"><span class="deck-slot"></span><span class="deck-eject"></span><span class="deck-led"></span></div>
    <div class="launch-tray"><div class="launch-tray-ring"></div><div class="launch-back"></div>
      <div class="launch-lid"><div class="launch-cover"></div><div class="launch-spine"></div></div>
    </div>
    <div class="launch-disc-path"><div class="launch-moving-disc"><span></span></div></div>
  </div>
  <div class="disc-launch-caption"><div><strong>${escapeHtml(title)}</strong><p>${handoff?'Opening details in Jellyfin':'Simulated playback'}</p></div>${handoff?'<button data-native-cancel>Cancel</button>':''}<button data-skip autofocus>Skip animation</button></div>`;
  paintLaunchArtwork(dialog,item,season,override,undefined,still);
  return dialog;
}
