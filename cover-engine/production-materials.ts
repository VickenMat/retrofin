import { releaseMaterials, type ReleaseMaterial } from './release-materials.ts';

type DisplayBox = readonly [width: number, height: number];
type Group = 'default' | 'variants';

export type ProductionMaterial = ReleaseMaterial & {
  group: Group;
  display: DisplayBox;
  decision: string;
};

const core = new Set(['dvd-shell', 'molded-tray', 'case-hinge', 'case-hub', 'disc-silver', 'booklet-classic']);
const finish = new Map<string, string>([
  ['dvd-shell','#24272b'], ['bluray-shell','#1b4b73'], ['uhd-shell','#181b20'], ['steelbook','#515a61'],
  ['vhs-shell','#27241f'], ['collector-board','#494238'], ['shelf-oak','#584438']
]);

const hardware: Record<string, DisplayBox> = {
  'case-hub': [48,48], 'case-hinge': [23,249], 'case-latch': [110,47], 'case-edge': [238,38],
  'rounded-corner': [38,38], 'booklet-clip': [21,40], 'paper-sleeve': [191,267],
  'protective-film': [240,338]
};

function softenLines(body: string, max: number) {
  return body.replace(/stroke-opacity="([.d]+)"/g, (_whole, opacity: string) => `stroke-opacity="${Math.min(Number(opacity),max)}"`);
}

function refine(material: ReleaseMaterial): ProductionMaterial {
  const {name, body, category} = material;
  const group = core.has(name) ? 'default' : 'variants';
  const item: ReleaseMaterial & {group: Group} = { ...material, group, default: group === 'default' };
  const isDisk = name.startsWith('disc-');
  const isLiner = name.startsWith('booklet-') && name !== 'booklet-clip';

  if (category === 'tile') {
    const normalized = body.replace(/(<rect[^>]*fill=")([^"]+)(")/, (_match, start: string, base: string, end: string) =>
      start + (finish.get(name) ?? base) + end).replace(/(<rect[^>]*\/>)([\s\S]+)/, '$1<g opacity=".78">$2</g>');
    return { ...item, body:normalized, display:[96,96],
      decision:'Even matte baseline and quieter repeat grain. Keep opaque to avoid noisy shelf lighting.' };
  }
  if (isDisk) {
    // A 15 mm bore on a 120 mm optical disc gives a 1:8 ratio of diameters.
    // The shared geometry keeps the substrate and label stationary in the same texture during rotation.
    const restrained = body.replace('r="247" fill="white"', 'r="248" fill="white"')
      .replace('r="57" fill="#777"', 'r="57" fill="#888"')
      .replace('stop-opacity="0.49"', 'stop-opacity="0.33"')
      .replace('opacity=".22"', 'opacity=".14"')
      .replace('stroke-opacity=".17"', 'stroke-opacity=".105"')
      .replace('stroke-opacity=".68" stroke-width="4"', 'stroke-opacity=".52" stroke-width="3"');
    return { ...item, body:restrained, display:[215,215],
      decision:'Shared 1:8 bore and light-transmitting hub. Reduced mirror band and fine ruled label to avoid glare.' };
  }
  if (isLiner) {
    const restrained = softenLines(body,.65).replace('opacity=".73"', 'opacity=".55"');
    const paperEdge = '<path d="M22 562h383m-370 7h353" stroke="#412e20" stroke-width="1" stroke-opacity=".20"/>';
    return { ...item, body:restrained+paperEdge, display:[188,263],
      decision:'Trim-safe paper edge at original proportions. Large graphic first, quieter rules below, no readable film claims.' };
  }
  if (name === 'translucent-blue' || name === 'transparent-shell') {
    const muted = softenLines(body,.55).replace('stop-opacity="0.28"', 'stop-opacity="0.20"').replace('stop-opacity="0.24"', 'stop-opacity="0.17"');
    return { ...item, body:muted, vector:true, display:[240,338],
      decision:'Preserve artwork through the shell. Softened edge reflections and clear center use one light direction.' };
  }
  if (name === 'molded-tray') {
    const softened = body.replace('#778089','#65717c').replace('#3a4148','#343c43').replace('#626a71','#586570');
    return { ...item, compactEdge:352, body:softened, display:[240,338],
      decision:'Toned down tray speculars. Kept the rim, disc well and latch relief visible at Details scale.' };
  }
  return { ...item, body:softenLines(body,.52), display:hardware[name] ?? [240,338],
    decision:'Retained the molded geometry with restrained edge highlights. Place individually over the existing case.' };
}

export const productionMaterials = releaseMaterials.map(refine);
