export interface MaterialSource {
  name: string;
  label: string;
  category: 'tile' | 'overlay';
  width: number;
  height: number;
  compactEdge: number;
  detailEdge: number;
  body: string;
}

export const materialSvg = ({ width, height, body }: MaterialSource) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${body}</svg>`;

const rect = (w: number, h: number, fill: string) => `<rect width="${w}" height="${h}" fill="${fill}"/>`;
const line = (path: string, color: string, width: number) => `<path d="${path}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
function gradient(id: string, stops: readonly [number, string, number?][], axis = 'x2="100%" y2="0"') {
  return `<linearGradient id="${id}" ${axis}>${stops.map(([offset, color, opacity]) =>
    `<stop offset="${offset}" stop-color="${color}"${opacity === undefined ? '' : ` stop-opacity="${opacity}"`}/>`).join('')}</linearGradient>`;
}

function tile(name: string, label: string, base: string, grain: 'plastic' | 'metal' | 'fiber' | 'wood', seed: number): MaterialSource {
  const size = 96;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const marks = Array.from({ length: grain === 'metal' ? 192 : 252 }, () => {
    const x = Math.floor(random() * size);
    const y = Math.floor(random() * size);
    const color = random() > .49 ? '#fff' : '#000';
    const length = grain === 'metal' ? 8 + random() * 48 : grain === 'wood' ? 2 + random() * 11 : 1 + random() * 2.2;
    const rise = grain === 'wood' ? length * .44 : grain === 'fiber' ? random() - .5 : 0;
    const opacity = (0.035 + random() * (grain === 'plastic' ? .06 : .135)).toFixed(3);
    // Duplicate the coordinates across tile boundaries so marks continue through an edge.
    const draw = (dx: number, dy: number) => `<path d="M${x + dx} ${y + dy}l${length.toFixed(1)} ${rise.toFixed(1)}" stroke="${color}" stroke-opacity="${opacity}" stroke-width="${grain === 'metal' ? .5 : .8}" stroke-linecap="round"/>`;
    return draw(0, 0) + (x + length + 1 >= size ? draw(-size, 0) : '') +
      (y + rise + 1 >= size ? draw(0, -size) + (x + length + 1 >= size ? draw(-size, -size) : '') : '');
  }).join('');
  return { name, label, category: 'tile', width: size, height: size, compactEdge: size, detailEdge: size,
    body: rect(size, size, base) + marks };
}

const overlay = (name: string, label: string, width: number, height: number, compactEdge: number, detailEdge: number, body: string): MaterialSource =>
  ({ name, label, category: 'overlay', width, height, compactEdge, detailEdge, body });

const tray = overlay('molded-tray', 'Molded keep-case tray', 480, 676, 368, 740, `
  <defs>
   ${gradient('plastic', [[0,'#101419'],[.09,'#303740'],[.47,'#232930'],[.82,'#171c22'],[1,'#363c43']], 'x2="100%" y2="100%"')}
   ${gradient('rim', [[0,'#778089'],[.35,'#232932'],[.67,'#0a0d10'],[1,'#4f565d']], 'x2="86%" y2="100%"')}
   <radialGradient id="well"><stop offset=".79" stop-color="#181f25"/><stop offset=".95" stop-color="#3a4148"/><stop offset="1" stop-color="#12171c"/></radialGradient>
  </defs>
  <rect x="3" y="3" width="474" height="670" rx="29" fill="url(#plastic)" stroke="#0b0e13" stroke-width="6"/>
  <rect x="15" y="16" width="450" height="643" rx="21" fill="none" stroke="url(#rim)" stroke-width="6"/>
  <rect x="28" y="35" width="425" height="606" rx="39" fill="none" stroke="#596169" stroke-opacity=".36" stroke-width="2"/>
  <circle cx="240" cy="337" r="208" fill="#0a0d11" stroke="url(#rim)" stroke-width="6"/>
  <circle cx="240" cy="337" r="201" fill="url(#well)" stroke="#0a0e14" stroke-width="3"/>
  <circle cx="240" cy="337" r="183" fill="none" stroke="#626a71" stroke-opacity=".23" stroke-width="2"/>
  <path d="M415 292c20-12 37 0 37 22v42c0 20-17 34-37 24-11-6-16-21-16-43s5-39 16-45z" fill="url(#plastic)" stroke="#434b52" stroke-width="3"/>
  <circle cx="240" cy="337" r="53" fill="#0d1319" stroke="#69747b" stroke-opacity=".55" stroke-width="4"/>
  <circle cx="240" cy="337" r="40" fill="#343c43" stroke="#0c1014" stroke-width="5"/>
  <path d="M239 310h18l12 18v18l-13 17h-29l-15-17v-20l13-16z" fill="#252a32" stroke="#747d85" stroke-width="3"/>
  <path d="M35 110v-28q0-18 17-18h32m313 0h30q16 0 16 18v34M35 565v32q0 16 18 16h34m307 0h34q14 0 14-18v-29" fill="none" stroke="#757c83" stroke-opacity=".35" stroke-width="5"/>
  <path d="M149 49h180m-180 575h180" stroke="#080d12" stroke-width="3" stroke-linecap="round"/>`);

const hinge = overlay('case-hinge', 'Molded hinge channel', 68, 676, 338, 676, `
  <defs>${gradient('hinge', [[0,'#080b0e'],[.09,'#535c64'],[.19,'#262d34'],[.38,'#14191e'],[.55,'#22292f'],[.79,'#343c44'],[.93,'#67717b'],[1,'#101417']])}</defs>
  <rect x="2" y="4" width="64" height="668" rx="8" fill="url(#hinge)"/>
  ${line('M19 18v640M49 18v640', '#353d44', 2)}
  ${[49, 297, 545].map(y => `<rect x="6" y="${y}" width="56" height="82" rx="7" fill="url(#hinge)" stroke="#747e86" stroke-opacity=".54" stroke-width="2"/>
   <path d="M10 ${y + 8}h48m-48 64h48" stroke="#060a0d" stroke-width="3"/>`).join('')}`);

const disc = overlay('optical-disc', 'Pressed optical-disc material', 512, 512, 352, 704, `
 <defs>
  ${gradient('silver', [[0,'#5a656e'],[.17,'#cdd4d1'],[.29,'#858d9a'],[.48,'#f2eee0'],[.62,'#aeb5c3'],[.82,'#e3e6e1'],[1,'#646b78']], 'x2="100%" y2="88%"')}
  ${gradient('spectrum', [[0,'#63acc9',0],[.2,'#85d8d6',.52],[.39,'#b5a6de',.49],[.53,'#f4d18a',.54],[.79,'#6da2be',.25],[1,'#899ec9',0]], 'x2="100%" y2="100%"')}
  <mask id="shape"><circle cx="256" cy="256" r="248" fill="white"/><circle cx="256" cy="256" r="33" fill="black"/></mask>
 </defs>
 <g mask="url(#shape)">
  <circle cx="256" cy="256" r="248" fill="url(#silver)"/>
  <path d="M256 256L-100 103l68-136L256 256 612 410 548 553z" fill="url(#spectrum)"/>
  <path d="M256 256L56 520l-41-71L256 256 460-35l36 72z" fill="#f3f0ef" fill-opacity=".22"/>
  ${Array.from({ length: 34 }, (_, i) => `<circle cx="256" cy="256" r="${92 + i * 4.5}" fill="none" stroke="${i % 2 ? '#e9edf0' : '#465668'}" stroke-width=".55" stroke-opacity=".19"/>`).join('')}
  <circle cx="256" cy="256" r="245" fill="none" stroke="#d3dce2" stroke-width="5"/>
  <circle cx="256" cy="256" r="69" fill="#d4d9d5" fill-opacity=".43" stroke="#fafafa" stroke-opacity=".55" stroke-width="2"/>
  <circle cx="256" cy="256" r="46" fill="#838f99" fill-opacity=".28" stroke="#606b74" stroke-opacity=".54" stroke-width="2"/>
  <circle cx="256" cy="256" r="35" fill="none" stroke="#e2eae9" stroke-width="3"/>
 </g>`);

const paper = overlay('blank-insert', 'Unprinted cream paper insert', 428, 598, 334, 668, `
 <defs>${gradient('paper', [[0,'#cabb9f'],[.065,'#f0e6d2'],[.41,'#f6eddc'],[.92,'#e7d8be'],[1,'#cbb899']])}</defs>
 <path d="M9 5h405l8 10v569l-10 9H7l-2-11V16z" fill="#b5a68d"/>
 <rect x="7" y="5" width="410" height="583" rx="3" fill="url(#paper)"/>
 <path d="M18 17h384v557H18z" fill="none" stroke="#8d775d" stroke-opacity=".33"/>
 <path d="M23 10v571m6-571v571m364-571v571m19-567v563" stroke="#a88f6c" stroke-opacity=".17"/>
 <path d="M33 570h365m-359-4h351m-355 8h363" stroke="#dcc8aa" stroke-width="1.1"/>`);

const light = overlay('case-sheen', 'Translucent case lighting', 480, 676, 256, 512, `
 <defs>${gradient('gloss', [[0,'#e4f8ff',0],[.29,'#e4f8ff',0],[.39,'#e4f8ff',.21],[.44,'#e4f8ff',.32],[.49,'#e4f8ff',.09],[.62,'#e4f8ff',0],[1,'#e4f8ff',0]], 'x2="100%" y2="75%"')}</defs>
 <rect x="2" y="2" rx="25" width="476" height="672" fill="url(#gloss)"/>`);

export const materials = [
  tile('dvd-shell', 'Charcoal molded DVD plastic', '#272b30', 'plastic', 12),
  tile('bluray-shell', 'Cobalt Blu-ray plastic', '#174873', 'plastic', 58),
  tile('uhd-shell', 'Smoked UHD plastic', '#14151a', 'plastic', 96),
  tile('steelbook', 'Brushed steel', '#51585f', 'metal', 38),
  tile('vhs-shell', 'Grained VHS shell', '#24211c', 'plastic', 23),
  tile('collector-board', 'Cloth-bound collector board', '#423d34', 'fiber', 789),
  tile('shelf-oak', 'Dark quarter-sawn shelf', '#594032', 'wood', 673),
  tray, hinge, disc, paper, light
] satisfies MaterialSource[];
