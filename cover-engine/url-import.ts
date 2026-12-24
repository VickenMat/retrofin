import { lookup } from 'node:dns/promises';
import { get } from 'node:https';
import { BlockList, isIP } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { defaultLimits } from './image.ts';

const reserved = new BlockList();
for (const [prefix, bits] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],
  ['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.88.99.0',24],['192.168.0.0',16],['198.18.0.0',15],
  ['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',3]] as const) reserved.addSubnet(prefix, bits, 'ipv4');

export function approvedImageUrl(input: unknown, origins: readonly string[]) {
  if (typeof input !== 'string' || input.length > 2048) throw new Error('Enter a direct HTTPS image URL.');
  let url;
  try { url = new URL(input.trim()); } catch { throw new Error('Enter a direct HTTPS image URL.'); }
  if (url.protocol !== 'https:' || !origins.includes(url.origin) || url.username || url.password || url.search || url.hash ||
    isIP(url.hostname) || !url.hostname.includes('.') || /(?:^|\.)(?:localhost|local|internal|test)\.?$/i.test(url.hostname)) {
    throw new Error('Use an approved public HTTPS origin and a direct URL without credentials, query parameters or fragments.');
  }
  return url;
}

export async function fetchApprovedImage(input: unknown, origins: readonly string[], signal: AbortSignal) {
  const url = approvedImageUrl(input, origins);
  const controller = new AbortController();
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(10_000), controller.signal]);
  try {
    const addresses = await Promise.race([
      lookup(url.hostname, { family: 4, all: true }),
      delay(12_000, [], { signal: deadline })
    ]).catch(() => []);
    const address = addresses[0]?.address;
    if (deadline.aborted || !address || addresses.some(entry => reserved.check(entry.address, 'ipv4'))) throw new Error('The image origin did not resolve to an approved public address.');
    const data = await new Promise<Buffer>((resolve, reject) => {
      const request = get(url, { signal: deadline, family: 4, agent: false,
        lookup: (_host, _options, callback) => callback(null, address, 4),
        headers: { accept: 'image/png, image/jpeg, image/webp, image/avif, image/tiff' } }, async response => {
        if (response.statusCode !== 200 || !/^image\/(?:png|jpeg|webp|avif|tiff)(?:;|$)/i.test(String(response.headers['content-type']))) {
          response.destroy();
          reject(new Error('The origin did not return a direct raster image. Redirects and HTML pages are unavailable.'));
          return;
        }
        try {
          const parts: Buffer[] = [];
          let size = 0;
          for await (const part of response) {
            size += part.length;
            if (size > defaultLimits.maxBytes) throw new Error('The remote image exceeds the import size limit.');
            parts.push(part);
          }
          resolve(Buffer.concat(parts, size));
        } catch (error) { response.destroy(); reject(error); }
      });
      request.on('error', () => reject(new Error('The authorized image did not download successfully.')));
    });
    return { data, sourceUrl: url.href };
  } finally { controller.abort(); }
}
