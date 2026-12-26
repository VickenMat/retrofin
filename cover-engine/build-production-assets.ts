import { createHash } from 'node:crypto';
import { lstat, mkdir, readdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import sharp from 'sharp';
import { materialSvg } from './material-sources.ts';
import { handPoses, productionHand, productionHandSvg } from './production-hand.ts';
import { productionMaterials, type ProductionMaterial } from './production-materials.ts';

const committed = fileURLToPath(new URL('../assets/physical-media/v3/', import.meta.url));
const authorFiles = ['LICENSE.md','README.md','gallery.css','gallery.html'];
const rights = {
  creator:'RetroFin project contributors',
  license:'CC0-1.0',
  redistribution:'Permitted, including commercial redistribution',
  modification:'Permitted',
  attribution:'None required'
};
type Box = readonly [width: number, height: number];

interface ImageProfile {
  format: 'svg' | 'webp';
  intrinsic: Box;
  display: Box;
  alpha: boolean;
}

const files = new Map<string, { bytes: Buffer; origin: string; image?: ImageProfile }>();
const digest = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
function add(path: string, contents: string | Buffer, origin: string, image?: ImageProfile) {
  if (!/^[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)*$/.test(path) && !authorFiles.includes(path)) throw new Error('Invalid production asset filename');
  if (files.has(path)) throw new Error('Duplicate production asset: ' + path);
  files.set(path, { bytes:Buffer.from(contents),origin,image });
  return path;
}

const fragment = (title: string, rules: string[]) => `/* RetroFin ${title}. Original artwork, CC0-1.0. */\n:root {\n${rules.join('\n')}\n}\n`;
const declaration = (token: string, value: string) => `  ${token}: ${value};`;
const inline = (bytes: Buffer, svg: boolean) => `url("data:image/${svg ? 'svg+xml' : 'webp'};base64,${bytes.toString('base64')}")`;
const tidy = (svg: string) => svg.replace(/>\s+</g, '><').trim();
const materialOrigin = 'Original procedural RetroFin design, refined from the CE-24 material recipes.';
const handOrigin = 'Original RetroFin vector drawing. The owner-approved Live Chi cartoon hand served as a visual reference.';

async function raster(material: ProductionMaterial, svg: string, edge: number) {
  const density = Math.ceil(72 * Math.max(1, edge / Math.max(material.width, material.height)));
  const options = material.category === 'tile' ? { nearLossless:true, quality:83 } : { quality:84, alphaQuality:100 };
  return sharp(Buffer.from(svg), { density }).resize(edge, edge, { fit:'inside' })
    .webp({ ...options, effort:5 }).toBuffer({resolveWithObject:true});
}

async function normal(material: ProductionMaterial, svg: string) {
  const base = 'media/' + material.name;
  if (material.vector) {
    const bytes = Buffer.from(svg);
    return { bytes,file:add(base+'.svg',svg+'\n',materialOrigin,{ format:'svg',
      intrinsic:[material.width,material.height],display:material.display,alpha:true }) };
  }
  const { data, info } = await raster(material, svg, material.compactEdge);
  return { bytes:data,file:add(base+'.webp',data,materialOrigin,{ format:'webp',intrinsic:[info.width,info.height],
    display:material.display,alpha:info.channels===4 }) };
}

async function detail(material: ProductionMaterial, svg: string) {
  if (material.detailEdge <= material.compactEdge || (material.vector && !material.name.startsWith('booklet-'))) return undefined;
  if (material.name === 'booklet-clip') return undefined;
  const { data, info } = await raster(material, svg, material.detailEdge);
  const file = add('media/'+material.name+'-detail.webp',data,materialOrigin,{ format:'webp',
    intrinsic:[info.width,info.height],display:material.display,alpha:info.channels===4 });
  return { file, bytes:data };
}

async function checkedFile(root: string, file: string) {
  const path = join(root,file);
  if (await realpath(path) !== path || !(await lstat(path)).isFile()) throw new Error('Expected a regular asset file without symlinks: '+file);
  return readFile(path);
}

const argumentsGiven = process.argv.slice(2);
const [operation, target] = argumentsGiven;
const verify = operation === '--check' && argumentsGiven.length <= 2;
if (!(verify || (operation === '--out' && argumentsGiven.length === 2 && target))) {
  console.error('Usage: cover:production-assets -- --out NEW-DIRECTORY | --check [DIRECTORY]');
  process.exit(1);
}
const start = performance.now();
const cpu = process.cpuUsage();
sharp.cache(false);
sharp.concurrency(1);
const root = await realpath(committed);
const defaultCSS: string[] = [];
const variantsCSS: string[] = [];
const detailsCSS: string[] = [];
const urlsCSS: string[] = [];
const handCSS: string[] = [];
const designs = [];
const poses = [];
for (const material of productionMaterials) {
  const svg = tidy(materialSvg(material));
  const primary = await normal(material,svg);
  const high = await detail(material,svg);
  const token = '--rf-media-'+material.name;
  (material.group === 'default' ? defaultCSS : variantsCSS).push(declaration(token,inline(primary.bytes,material.vector===true)));
  urlsCSS.push(declaration(token,`url("${primary.file}")`));
  if (high) {
    const detailToken = '--rf-detail-'+material.name;
    urlsCSS.push(declaration(detailToken,`url("${high.file}")`));
    if (material.group === 'default') detailsCSS.push(declaration(detailToken,inline(high.bytes,false)));
  }
  designs.push({ name:material.name,label:material.label,group:material.group,normal:primary.file,detail:high?.file,
    token, audit:material.decision });
}
for (const name of handPoses) {
  const layerFiles = (['whole','front','rear'] as const).map(layer => {
    const svg = productionHandSvg(name,layer);
    const suffix = layer === 'whole' ? '' : '-'+layer;
    const file = add('hand/'+name+suffix+'.svg',svg,handOrigin,{ format:'svg',
      intrinsic:[productionHand.width,productionHand.height],display:[76,38],alpha:true });
    const token = '--rf-hand-'+name+suffix;
    if (layer === 'whole') handCSS.push(declaration(token,inline(Buffer.from(svg.trim()),true)));
    urlsCSS.push(declaration(token,`url("${file}")`));
    return {layer,file,token};
  });
  poses.push({name,layers:layerFiles});
}
const guide = `<svg xmlns="http://www.w3.org/2000/svg" width="448" height="224" viewBox="0 0 448 224"><path d="M126 6v212m-40-106h80" stroke="#efdeab" stroke-width="2" stroke-dasharray="5 4"/><circle cx="126" cy="112" r="6" fill="none" stroke="#7ac8da" stroke-width="2"/><path d="M116 83h20m-20 60h20" stroke="#ff9f24" stroke-width="3" stroke-linecap="round"/></svg>\n`;
add('hand/alignment.svg',guide,'Original grip coordinate guide.',{format:'svg',intrinsic:[448,224],display:[224,112],alpha:true});
for (const [name, rules] of Object.entries({
  'default.css':defaultCSS,'variants.css':variantsCSS,'details.css':detailsCSS,'hand.css':handCSS,'urls.css':urlsCSS
})) add(name,fragment(name,rules),'Generated presentation stylesheet for original RetroFin assets.');
for (const name of authorFiles) files.set(name,{bytes:await checkedFile(root,name),origin:'Original RetroFin release documentation or static visual example.'});

const sorted = () => [...files.entries()].sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0);
const manifest = { version:3, target:'RetroFin v1.0.0-rc.2', designs, hand:{ ...productionHand,poses,guide:'hand/alignment.svg' },
  files:sorted().map(([file,{bytes,origin,image}]) => ({
    file,sha256:digest(bytes),bytes:bytes.length,...rights,origin,
    image:image && {...image,rgbaBytes:image.intrinsic[0]*image.intrinsic[1]*4}
  })) };
add('manifest.json',JSON.stringify(manifest,null,2)+'\n','Generated license and integrity manifest.');
files.set('SHA256SUMS',{ bytes:Buffer.from(sorted().map(([path, {bytes}]) => digest(bytes)+'  '+path).join('\n')+'\n'),origin:'Release integrity list.' });

if (verify) {
  const destination = target ? await realpath(resolve(target)) : root;
  const entries = await readdir(destination,{recursive:true,withFileTypes:true});
  const shipped = entries.filter(entry => !entry.isDirectory()).map(entry => join(entry.parentPath,entry.name).slice(destination.length+1)).sort();
  if (JSON.stringify(shipped) !== JSON.stringify([...files.keys()].sort())) throw new Error('Production release contains missing or undeclared files');
  for (const [filename, {bytes}] of sorted()) {
    if (!(await checkedFile(destination,filename)).equals(bytes)) throw new Error(`Production asset differs: ${filename}`);
  }
} else {
  const requested = resolve(target!);
  const parent = await realpath(dirname(requested));
  const destination = join(parent,basename(requested));
  // Resolve only the existing parent. Exclusive creation refuses even empty existing directories and symlinks.
  await mkdir(destination,{mode:0o700});
  await mkdir(join(destination,'media'));
  await mkdir(join(destination,'hand'));
  for (const [filename, {bytes}] of sorted().filter(([name]) => name !== 'SHA256SUMS')) {
    await writeFile(join(destination,filename),bytes,{flag:'wx'});
  }
  await writeFile(join(destination,'SHA256SUMS'),files.get('SHA256SUMS')!.bytes,{flag:'wx'});
}
const usage = process.cpuUsage(cpu);
console.log(JSON.stringify({ operation:verify?'verify':'build',files:files.size,materials:designs.length,poses:poses.length,
  bundles:sorted().filter(([file])=>file.endsWith('.css')).map(([file,{bytes}])=>({file,bytes:bytes.length,gzipBytes:gzipSync(bytes).length})),
  elapsedMs:Math.round(performance.now()-start),cpuMs:Math.round((usage.user+usage.system)/1000),peakRssKiB:process.resourceUsage().maxRSS }));
