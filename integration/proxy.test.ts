import test from 'node:test';
import assert from 'node:assert/strict';
import { isPublicArtworkPath } from './proxy.ts';
test('development proxy exposes only versioned manifest and image reads',()=>{
  assert.equal(isPublicArtworkPath('/v1/artwork/shelves'),true);
  assert.equal(isPublicArtworkPath('/v1/media/local-reference/manifest'),true);
  assert.equal(isPublicArtworkPath('/v1/artwork/00000000-0000-4000-8000-000000000001/file/front_400'),true);
  for(const path of ['/admin','/v1/admin/wanted','/v1/admin/generation','/v1/session','/v1/media/local-reference/artwork','/v1/artwork/00000000-0000-4000-8000-000000000001/confirm','/v1/artwork/00000000-0000-4000-8000-000000000001/crop'])assert.equal(isPublicArtworkPath(path),false);
});
