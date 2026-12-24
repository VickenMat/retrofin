import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';

type SessionMode = 'token' | 'local-development';
const tokenLifetime = 8 * 60 * 60;
const localLifetime = 30 * 60;

export function tokenMatches(provided: unknown, expected: string) {
  if (typeof provided !== 'string') return false;
  const input = Buffer.from(provided);
  const secret = Buffer.from(expected);
  return input.length === secret.length && timingSafeEqual(input, secret);
}

export function isDirectLoopback(req: IncomingMessage) {
  const { localAddress, remoteAddress, localPort } = req.socket;
  const loopbackHost = localPort === 80
    ? /^(?:localhost|127\.0\.0\.1)(?::80)?$/.test(req.headers.host ?? '')
    : req.headers.host === `127.0.0.1:${localPort}` || req.headers.host === `localhost:${localPort}`;
  const forwarded = Object.keys(req.headers).some(name => name === 'forwarded' || name.startsWith('x-forwarded-'));
  return localAddress === '127.0.0.1' && remoteAddress === '127.0.0.1' && loopbackHost && !forwarded;
}

export class AdminSessions {
  private readonly sessions = new Map<string, { mode: SessionMode; expires: number }>();

  issue(res: ServerResponse, mode: SessionMode, port?: number, secure = false) {
    const now = Date.now();
    for (const [id, session] of this.sessions) if (session.expires <= now) this.sessions.delete(id);
    if (this.sessions.size >= 256) this.sessions.delete(this.sessions.keys().next().value!);
    const id = randomBytes(32).toString('hex');
    const lifetime = mode === 'local-development' ? localLifetime : tokenLifetime;
    this.sessions.set(id, { mode, expires: now + lifetime * 1000 });
    const name = mode === 'local-development' ? `rf_cover_dev_${port}` : 'rf_cover';
    res.setHeader('set-cookie', `${name}=${id}; HttpOnly; SameSite=Strict; Path=/v1; Max-Age=${lifetime}${secure ? '; Secure' : ''}`);
  }

  read(req: IncomingMessage): SessionMode | undefined {
    const site = req.headers['sec-fetch-site'];
    if (site === 'cross-site' || site === 'same-site') return undefined;
    const names = ['rf_cover', `rf_cover_dev_${req.socket.localPort}`];
    for (const pair of (req.headers.cookie ?? '').split(';')) {
      const [name, value] = pair.trim().split('=', 2);
      if (!name || !names.includes(name) || !value) continue;
      const session = this.sessions.get(value);
      if (!session || session.expires <= Date.now()) continue;
      if (session.mode === 'local-development') {
        if (name !== names[1] || !isDirectLoopback(req)) continue;
      } else if (name !== names[0]) continue;
      return session.mode;
    }
    return undefined;
  }
}
