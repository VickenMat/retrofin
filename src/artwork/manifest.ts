import type { ArtworkManifest as EngineManifest, TextureRef } from '../../cover-engine/manifest.ts';

export type ArtworkManifest = Omit<EngineManifest,'textures'|'surfaceProvenance'> & {
  revision?:string;
  textures:EngineManifest['textures'] & {insert?:TextureRef|null};
  surfaceProvenance?:NonNullable<EngineManifest['surfaceProvenance']> & {insert?:NonNullable<EngineManifest['surfaceProvenance']>['front']};
};
export type ArtworkSize = 192 | 400 | 640 | 1280;
const texturePath = /^\/v1\/artwork\/[a-f0-9-]{36}\/file\/[a-z0-9_]+$/;
const scopedTextures = /^\/catalog-api\/cover\/([a-f0-9-]{36})\/texture\/(front|spine|back|disc|interior)\?size=(192|400|640|1280)(?:&edition=[a-f0-9-]{36})?(?:&v=[a-f0-9]{24})?$/;
const textureKeys = ['front','back','spine','disc','interior','original','insert'] as const;

export function parseManifest(value: unknown, mediaId: string, scoped = false, allowPartial = false): ArtworkManifest {
  if (!value || typeof value !== 'object') throw new Error('Invalid artwork manifest');
  const m = value as Record<string, unknown>;
  if (m.version !== 1 || m.mediaId !== mediaId || !['ready','missing','pending_review'].includes(String(m.availability)) || !m.textures || typeof m.textures !== 'object') throw new Error('Unsupported or invalid artwork manifest');
  const textures = m.textures as Record<string, unknown>;
  for (const key of textureKeys) {
    const ref = textures[key];
    if (ref == null) continue;
    if (typeof ref !== 'object') {
      if(allowPartial){textures[key]=null;continue;}
      throw new Error(`Invalid ${key} texture`);
    }
    const t = ref as Record<string, unknown>;
    const path=typeof t.url==='string'?t.url:'';
    const scopedPath=scopedTextures.exec(path);
    const valid=scoped?key!=='original'&&scopedPath?.[1]===mediaId&&scopedPath[2]===(key==='insert'?'interior':key):texturePath.test(path);
    if (typeof t.url !== 'string' || !valid || !Number.isSafeInteger(t.width) || Number(t.width) < 1 || !Number.isSafeInteger(t.height) || Number(t.height) < 1 || !Number.isSafeInteger(t.bytes) || Number(t.bytes) < 1 || typeof t.format !== 'string' || typeof t.artworkId !== 'string') {
      if(allowPartial){textures[key]=null;continue;}
      throw new Error(`Invalid ${key} texture`);
    }
  }
  if(m.revision!==undefined&&(typeof m.revision!=='string'||!(scoped? /^[a-f0-9]{24}$/ : /^[A-Za-z0-9_-]{16,64}$/).test(m.revision)))throw new Error('Invalid artwork revision');
  if (!Array.isArray(m.alternates) || typeof m.suggestedCase !== 'string' || typeof m.acquisitionStatus !== 'string' || (m.authenticity != null && typeof m.authenticity !== 'string')) throw new Error('Incomplete artwork manifest');
  if (m.provenance != null && (typeof m.provenance !== 'object' || typeof (m.provenance as Record<string,unknown>).provider !== 'string' || typeof (m.provenance as Record<string,unknown>).hash !== 'string' || typeof (m.provenance as Record<string,unknown>).acquiredAt !== 'string')) throw new Error('Invalid artwork provenance');
  for(const alternate of m.alternates) {
    if(!alternate || typeof alternate !== 'object') throw new Error('Invalid alternate edition');
    const entry=alternate as Record<string,unknown>;
    if(typeof entry.id !== 'string' || typeof entry.kind !== 'string' || typeof entry.authenticity !== 'string' || !Number.isSafeInteger(entry.width) || !Number.isSafeInteger(entry.height) || typeof entry.pinned !== 'boolean') throw new Error('Invalid alternate edition');
  }
  if (m.surfaceProvenance != null) {
    if (typeof m.surfaceProvenance !== 'object' || Array.isArray(m.surfaceProvenance)) throw new Error('Invalid surface provenance');
    for (const [surface,value] of Object.entries(m.surfaceProvenance)) {
      const record = value as Record<string,unknown> | null;
      if (!['front','back','spine','disc','interior','insert'].includes(surface) || !record || typeof record !== 'object' ||
          typeof record.artworkId !== 'string' || typeof record.provider !== 'string' ||
          typeof record.authenticity !== 'string') throw new Error('Invalid surface provenance');
    }
  }
  return m as unknown as ArtworkManifest;
}
export function publicTextureUrl(ref: TextureRef | null | undefined): string | null {
  if(!ref)return null;
  if(scopedTextures.test(ref.url))return ref.url;
  return texturePath.test(ref.url)?`/cover-api${ref.url}`:null;
}
