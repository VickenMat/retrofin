import type { ArtworkManifest } from '../../cover-engine/manifest.ts';
import { publicTextureUrl } from './client.ts';
const artwork = new Map<string, ArtworkManifest>();
export function setArtwork(id: string, manifest: ArtworkManifest): void { artwork.set(id,manifest); }
export function getArtwork(id: string): ArtworkManifest | undefined { return artwork.get(id); }
export function artworkUrl(id: string, kind: keyof ArtworkManifest['textures']): string | null { return publicTextureUrl(artwork.get(id)?.textures[kind]); }

export function clearArtwork(id: string): void { artwork.delete(id); }
