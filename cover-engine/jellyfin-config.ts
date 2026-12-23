import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { JellyfinClient } from './jellyfin.ts';

export async function protectedSecret(path: string) {
  // Mount a read-only secret or protect a local file with chmod 600.
  const file = await open(path, constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW);
  try {
    const info = await file.stat();
    if (!info.isFile() || info.size > 4096 || (info.mode & 0o077) !== 0) throw new Error('Invalid protected secret file');
    const value = Buffer.alloc(info.size);
    const { bytesRead } = await file.read(value, 0, value.length, 0);
    const text = value.toString('utf8', 0, bytesRead).replace(/\r?\n$/, '');
    if (bytesRead !== info.size || !text || /[\x00-\x1f\x7f]/.test(text)) throw new Error('Invalid protected secret file');
    return text;
  } finally { await file.close(); }
}

export async function jellyfinFromEnvironment(env: NodeJS.ProcessEnv) {
  const url = env.COVER_ENGINE_JELLYFIN_URL;
  if (!url) return undefined;
  const deviceId = env.COVER_ENGINE_JELLYFIN_DEVICE_ID ?? 'retrofin-cover-engine';
  const tokenFile = env.COVER_ENGINE_JELLYFIN_TOKEN_FILE;
  const passwordFile = env.COVER_ENGINE_JELLYFIN_PASSWORD_FILE;
  const username = env.COVER_ENGINE_JELLYFIN_USERNAME;
  try {
    if (tokenFile && !passwordFile && !username) return new JellyfinClient({ url, deviceId, token: await protectedSecret(tokenFile) });
    if (username && passwordFile && !tokenFile) return new JellyfinClient({ url, deviceId, username, password: await protectedSecret(passwordFile) });
  } catch {
    throw new Error('Invalid Jellyfin configuration. Check the trusted URL and protected secret file.');
  }
  throw new Error('Configure one Jellyfin credential method using a protected secret file.');
}
