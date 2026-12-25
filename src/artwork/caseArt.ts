import type { ArtworkManifest } from './client.ts';
import type { Season, Title } from '../data/media.ts';
import { publicTextureUrl } from './client.ts';
import { getArtwork } from './state.ts';

const fixtureIds = ['night-drive','moon-garden','glass-ocean','last-broadcast','silverline','paper-stars','atlas-house','signal-83','evergreen','after-hours','borrowed-time','red-earth','northbound','small-hours','sunward'];

// Media supplied by an adapter must use a same-origin image route.
export function mediaImage(value?: string):string | null {
  return value && /^\/(?!\/)[a-z0-9/_%.?&=+-]+$/i.test(value) ? value : null;
}

type PhysicalSurface='front'|'back'|'spine'|'disc'|'interior'|'insert';
export function approvedSurface(manifest:ArtworkManifest|undefined,kind:PhysicalSurface):string|null{
  return publicTextureUrl(manifest?.textures[kind]??(kind==='insert'?manifest?.textures.interior:undefined));
}

export function caseArt(item:Title, season?:Season, manifest?:ArtworkManifest) {
  const edition=manifest ?? (season?.id ? getArtwork(season.id) : undefined);
  const itemArt=getArtwork(item.id);
  const surface=(kind:'front'|'back'|'spine'|'disc'|'interior'|'insert')=>
    approvedSurface(edition,kind) ?? approvedSurface(itemArt,kind);
  return {
    front:approvedSurface(edition,'front') ?? mediaImage(season?.artwork) ?? surface('front') ?? mediaImage(item.poster),
    back:surface('back'), spine:surface('spine'), disc:surface('disc'), interior:surface('interior'), insert:surface('insert'),
    suggestedCase:edition?.displayCase ?? edition?.suggestedCase ?? itemArt?.displayCase ?? itemArt?.suggestedCase
  };
}

export function mediaBackdrops(item:Title, previewFront?:string | null, preferPoster=false,quality='high'):string[] {
  const poster=[mediaImage(previewFront??undefined),caseArt(item).front];
  const still=fixtureIds.includes(item.id)?`/art/backdrops/${item.id}.webp`:null;
  const width=quality==='balanced'?640:1280;
  return [...new Set([
    mediaThumbnail(item.backdrop,width),
    mediaThumbnail(item.alternateBackdrop,width),
    ...(preferPoster?[...poster,still]:[still,...poster])
  ].filter((url):url is string=>Boolean(url)))];
}

export function mediaThumbnail(value:string|undefined,width:96|192|320|640|1280):string|undefined {
  const url=mediaImage(value);
  return url&&/^\/catalog-api\/art\/[a-f0-9-]{36}$/.test(url)?url+'?w='+width:url??undefined;
}
