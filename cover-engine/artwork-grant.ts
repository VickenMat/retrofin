import { createHmac, timingSafeEqual } from 'node:crypto';

const mediaPattern = /^[a-z0-9_-]{1,200}$/;
const userPattern = /^[a-f0-9]{32}$/;
const lifetimeSeconds = 45;
const scope = 'retrofin-artwork-read-v1';

function signature(secret: string, claims: string, purpose = scope) {
  return createHmac('sha256', secret).update(purpose).update('\0').update(claims).digest('base64url');
}

// For trusted Project A server code only, after a successful Jellyfin item authorization.
export function issueArtworkGrant(secret: string, mediaId: string, jellyfinUserId: string, now = Date.now()) {
  const userId = jellyfinUserId.replaceAll('-', '').toLowerCase();
  if (Buffer.byteLength(secret) < 32 || !mediaPattern.test(mediaId) || !userPattern.test(userId)) throw new Error('Invalid artwork grant configuration');
  const claims = `v1.${Math.floor(now / 1000) + lifetimeSeconds}.${mediaId}.${userId}`;
  return `CoverGrant ${claims}.${signature(secret, claims)}`;
}

export function readArtworkGrant(secret: string, authorization?: string, now = Date.now()) {
  if (!authorization || authorization.length > 350) return undefined;
  const token = /^CoverGrant (v1\.(\d{1,12})\.([a-z0-9_-]{1,200})\.([a-f0-9]{32}))\.([A-Za-z0-9_-]{43})$/.exec(authorization);
  if (!token) return undefined;
  const [, claims, encodedExpiry, mediaId, userId, proof] = token;
  const current = Math.floor(now / 1000);
  const expiry = Number(encodedExpiry);
  if (expiry <= current || expiry - current > lifetimeSeconds) return undefined;
  if (!timingSafeEqual(Buffer.from(proof!), Buffer.from(signature(secret, claims!)))) return undefined;
  return { mediaId: mediaId!, userId: userId! };
}

const nativeScope = 'retrofin-native-artwork-read-v2';

// Only the trusted gateway issues these, after native and source viewer authorization.
export function issueNativeArtworkGrant(secret: string, mediaId: string, userId: string, editionId?: string, now = Date.now()) {
  if (Buffer.byteLength(secret) < 32 || !mediaPattern.test(mediaId) || !userPattern.test(userId) ||
    (editionId !== undefined && !mediaPattern.test(editionId))) throw new Error('Invalid native artwork grant scope');
  const claims = `v2.${Math.floor(now / 1000) + lifetimeSeconds}.${mediaId}.${userId}.${editionId ?? ''}`;
  return `CoverNative ${claims}.${signature(secret, claims, nativeScope)}`;
}

export function readNativeArtworkGrant(secret: string, authorization?: string, now = Date.now()) {
  if (!authorization || authorization.length > 540) return undefined;
  const token = /^CoverNative (v2\.(\d{1,12})\.([a-z0-9_-]{1,200})\.([a-f0-9]{32})\.([a-z0-9_-]{0,200}))\.([A-Za-z0-9_-]{43})$/.exec(authorization);
  if (!token) return undefined;
  const [, claims, expiry, mediaId, userId, editionId, proof] = token;
  const remaining = Number(expiry) - Math.floor(now / 1000);
  if (remaining <= 0 || remaining > lifetimeSeconds ||
    !timingSafeEqual(Buffer.from(proof!), Buffer.from(signature(secret, claims!, nativeScope)))) return undefined;
  return { mediaId: mediaId!, userId: userId!, editionId: editionId || undefined };
}
