import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, mkdir, open, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { JellyfinClient, JellyfinError } from './jellyfin.ts';

export interface JellyfinSetupOptions {
  allowedOrigins: string[];
  deviceId?: string;
  allowLoopbackFixture?: boolean;
}

export class JellyfinSetup {
  private readonly file: string;
  private readonly directory: string;
  private readonly deviceId: string;
  readonly allowedOrigins: readonly string[];
  private readonly allowLoopback: boolean;
  private probe?: { id: string; url: string; serverId: string; expires: number };

  constructor(directory: string, options: JellyfinSetupOptions) {
    this.directory = join(directory, 'credentials');
    this.file = join(this.directory, 'jellyfin-user.json');
    this.deviceId = options.deviceId ?? 'retrofin-cover-engine';
    this.allowLoopback = options.allowLoopbackFixture === true;
    this.allowedOrigins = [...new Set(options.allowedOrigins.map(origin => {
      const parsed = new URL(origin);
      if (parsed.origin !== origin ||
        (parsed.protocol !== 'https:' && !(this.allowLoopback && parsed.protocol === 'http:' && parsed.hostname === '127.0.0.1'))) {
        throw new Error('Configure exact approved Jellyfin HTTPS origins');
      }
      return origin;
    }))];
  }

  private allowed(input: unknown) {
    if (typeof input !== 'string' || input.length > 2048) throw new JellyfinError('Enter the approved Jellyfin server URL.');
    let url: URL;
    try { url = new URL(input.trim()); } catch { throw new JellyfinError('Enter a complete Jellyfin server URL.'); }
    if (url.username || url.password || url.search || url.hash || !this.allowedOrigins.includes(url.origin)) {
      throw new JellyfinError('This origin is not approved. Check the Jellyfin URL and the server allowlist.', 403);
    }
    url.pathname = url.pathname.replace(/\/+$/, '') + '/';
    return url.href;
  }

  async testOrigin(input: Record<string, unknown>, signal: AbortSignal) {
    const url = this.allowed(input.url);
    const origin = new URL(url).origin;
    if (input.approvedOrigin !== origin) throw new JellyfinError('Approve the exact server origin before testing it.', 403);
    this.probe = undefined;
    const client = new JellyfinClient({ url, deviceId: this.deviceId, token: '' });
    const { serverId, serverName, serverVersion } = await client.identify(signal);
    signal.throwIfAborted();
    const probeId = randomUUID();
    this.probe = { id: probeId, url, serverId, expires: Date.now() + 10 * 60_000 };
    return { probeId, url, origin, serverName, serverVersion };
  }

  testedServer(input: Record<string, unknown>) {
    if (input.probeId === undefined) return undefined;
    const url = this.allowed(input.url);
    if (!this.probe || input.probeId !== this.probe.id || url !== this.probe.url || this.probe.expires <= Date.now()) {
      throw new JellyfinError('Test the exact approved URL again before saving credentials.', 403);
    }
    return this.probe.serverId;
  }

  proposed(input: Record<string, unknown>) {
    const url = this.allowed(input.url);
    const { username, password } = input;
    if (typeof username !== 'string' || !username.trim() || username.length > 200 ||
      typeof password !== 'string' || !password.length || password.length > 1024) {
      throw new JellyfinError('Enter the dedicated Jellyfin username and password.');
    }
    return new JellyfinClient({ url, deviceId: this.deviceId, username: username.trim(), password });
  }

  private async checkDirectory() {
    const info = await lstat(this.directory);
    if (!info.isDirectory() || (info.mode & 0o077) !== 0) throw new Error('Jellyfin credential directory must be private');
  }

  async load() {
    let file;
    try { await this.checkDirectory(); file = await open(this.file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
      throw new Error('Cannot read the protected Jellyfin connection file');
    }
    try {
      const info = await file.stat();
      if (!info.isFile() || info.size > 8192 || (info.mode & 0o077) !== 0) throw new Error('Invalid connection file');
      const value = JSON.parse(await file.readFile('utf8')) as { url?: unknown; token?: unknown };
      if (typeof value.token !== 'string' || !value.token || value.token.length > 4096) throw new Error('Invalid saved credential');
      return new JellyfinClient({ url: this.allowed(value.url), token: value.token, deviceId: this.deviceId });
    } catch { throw new Error('Check the protected Jellyfin connection file and approved origin list'); }
    finally { await file.close(); }
  }

  async save(client: JellyfinClient) {
    const { url, token } = client.verifiedCredential();
    this.allowed(url);
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    await this.checkDirectory();
    const temporary = join(this.directory, `.${randomUUID()}.tmp`);
    try {
      await writeFile(temporary, JSON.stringify({ url, token }), { flag: 'wx', mode: 0o600 });
      await rename(temporary, this.file);
    } catch {
      await unlink(temporary).catch(() => {});
      throw new JellyfinError('Cannot save the scoped credential. Check the Cover Engine data directory permissions.');
    }
    this.probe = undefined;
    return new JellyfinClient({ url, token, deviceId: this.deviceId });
  }
}
