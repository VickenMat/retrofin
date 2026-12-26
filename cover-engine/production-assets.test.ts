import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { writeMaterialFile } from './material-file.ts';
import { productionHand, productionHandSvg, handPoses } from './production-hand.ts';

const bundle = new URL('../assets/physical-media/v3/',import.meta.url);
const checksum = (file: Buffer) => createHash('sha256').update(file).digest('hex');

test('production assets have checksums, an independent default tier and correct disc alpha', async () => {
  const manifest = JSON.parse(await readFile(new URL('manifest.json',bundle),'utf8')) as {
    designs: {group:string;name:string;normal:string;detail?:string}[];
    files: {file:string;sha256:string;bytes:number;attribution:string;license:string}[];
  };
  assert.equal(manifest.designs.length,27);
  assert.equal(manifest.designs.filter(asset=>asset.group==='default').length,6);
  const defaults = await readFile(new URL('default.css',bundle),'utf8');
  assert.ok(Buffer.byteLength(defaults)<30_000);
  assert.doesNotMatch(defaults, /@import|https?:|--rf-hand-|--rf-detail-|--rf-media-disc-collector/);
  for (const file of manifest.files) {
    const bytes = await readFile(new URL(file.file,bundle));
    assert.equal(bytes.length,file.bytes);
    assert.equal(checksum(bytes),file.sha256);
    assert.equal(file.license,'CC0-1.0');
    assert.equal(file.attribution,'None required');
  }
  const checksums = await readFile(new URL('SHA256SUMS',bundle),'utf8');
  assert.match(checksums,new RegExp(checksum(await readFile(new URL('manifest.json',bundle)))+'  manifest\\.json'));
  const optics = manifest.designs.filter(item=>item.name.startsWith('disc-'));
  assert.equal(optics.length,5);
  for (const optic of optics) {
    assert.ok(optic.detail);
    for (const source of [optic.normal,optic.detail]) {
      const {data,info} = await sharp(await readFile(new URL(source,bundle))).ensureAlpha().raw().toBuffer({resolveWithObject:true});
      const middle = Math.floor(info.width/2);
      const alpha = (x:number,y:number) => data[(y*info.width+x)*4+3]!;
      assert.equal(info.width,info.height);
      assert.equal(alpha(0,0),0);
      assert.equal(alpha(middle,middle),0);
      const innerRing = alpha(middle+Math.round(info.width*.086),middle);
      assert.ok(innerRing>=105&&innerRing<=165,optic.name);
      assert.ok(alpha(middle+Math.round(info.width*.13),middle)>244);
    }
  }
});

test('all registered hand layers use the same transparent frame, with no clipped sides', async () => {
  for (const pose of handPoses) {
    for (const layer of ['whole','front','rear'] as const) {
      const suffix = layer==='whole'?'':'-'+layer;
      const source = await readFile(new URL(`hand/${pose}${suffix}.svg`,bundle),'utf8');
      assert.equal(source,productionHandSvg(pose,layer));
      assert.doesNotMatch(source,/<(?:image|filter|script|use|foreignObject)\b|href=/);
      const {data,info} = await sharp(Buffer.from(source)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
      assert.deepEqual([info.width,info.height],[productionHand.width,productionHand.height]);
      const alpha = (x:number,y:number) => data[(y*info.width+x)*4+3]!;
      for (let x=0;x<info.width;x++) assert.equal(alpha(x,0)+alpha(x,info.height-1),0,pose);
      for (let y=0;y<info.height;y++) assert.equal(alpha(0,y)+alpha(info.width-1,y),0,pose);
      assert.ok(data.some((value,index)=>index%4===3&&value===255));
    }
  }
});

test('legacy material rebuilds never follow a symbolic output path', async () => {
  const root = await mkdtemp(join(tmpdir(),'material-output-'));
  const canonical = await import('node:fs/promises').then(fs=>fs.realpath(root));
  try {
    const protectedFile = join(canonical,'sentinel.txt');
    await writeFile(protectedFile,'unchanged');
    await symlink(protectedFile,join(canonical,'materials.css'));
    await assert.rejects(writeMaterialFile(canonical,'materials.css','replacement',false),/regular material file/);
    await assert.rejects(writeMaterialFile(canonical,'../materials.css','replacement',false),/Invalid managed material path/);
    await symlink(canonical,join(canonical,'images'),'dir');
    await assert.rejects(writeMaterialFile(canonical,'images/swatch.svg','replacement',false),/cannot use a symbolic link/);
    assert.equal(await readFile(protectedFile,'utf8'),'unchanged');
    await writeMaterialFile(canonical,'materials.json','{}',false);
    assert.equal(await readFile(join(canonical,'materials.json'),'utf8'),'{}');
  } finally { await rm(root,{recursive:true,force:true}); }
});
