import { materials, type MaterialSource } from './material-sources.ts';

export interface ReleaseMaterial extends MaterialSource {
  default: boolean;
  vector?: boolean;
}

const panel = (name: string, label: string, width: number, height: number, compactEdge: number, detailEdge: number,
  body: string, featured = false, vector = false): ReleaseMaterial =>
  ({ name, label, category: 'overlay', width, height, compactEdge, detailEdge, body, default: featured, vector });

const ramp = (id: string, stops: [number, string, number?][], dir = 'x2="100%" y2="100%"') =>
  `<linearGradient id="${id}" ${dir}>${stops.map(([offset, color, opacity]) =>
    `<stop offset="${offset}" stop-color="${color}"${opacity === undefined ? '' : ` stop-opacity="${opacity}"`}/>`).join('')}</linearGradient>`;

function transparentShell(blue: boolean) {
  const hue = blue ? '#2b8aba' : '#aec9d2';
  const bright = blue ? '#89d5fb' : '#f6ffff';
  const dark = blue ? '#113457' : '#293c47';
  const svg = `
    <defs>${ramp('edge', [[0,bright,.88],[.12,hue,.68],[.32,dark,.6],[.65,hue,.32],[.88,bright,.69],[1,dark,.84]])}
     ${ramp('veil', [[0,hue,.28],[.35,hue,.07],[.63,hue,.018],[1,dark,.24]])}</defs>
    <rect x="6" y="6" width="468" height="664" rx="33" fill="url(#veil)" stroke="url(#edge)" stroke-width="10"/>
    <rect x="17" y="17" width="446" height="642" rx="21" fill="none" stroke="${bright}" stroke-opacity=".48" stroke-width="3"/>
    <rect x="30" y="34" width="420" height="608" rx="15" fill="none" stroke="${dark}" stroke-opacity=".44" stroke-width="2"/>
    <path d="M26 96V49Q26 24 52 24h196M454 604v26q0 25-25 25H248" fill="none" stroke="${bright}" stroke-opacity=".68" stroke-width="4"/>
    <rect x="43" y="46" width="394" height="52" rx="6" fill="${hue}" fill-opacity=".24" stroke="${bright}" stroke-opacity=".33"/>
    <path d="M18 174v-39m0 405v-37M462 175v-40m0 406v-37" stroke="${dark}" stroke-opacity=".62" stroke-width="6" stroke-linecap="round"/>`;
  return panel(blue ? 'translucent-blue' : 'transparent-shell', blue ? 'Translucent cobalt case' : 'Clear molded shell', 480, 676, 352, 704, svg, true, true);
}

const hardware = [
  panel('case-hub', 'Molded spindle hub', 176, 176, 128, 176, `
    <defs>${ramp('hub', [[0,'#8c969d'],[.32,'#495660'],[.64,'#17222a'],[1,'#62727a']])}</defs>
    <circle cx="88" cy="88" r="79" fill="#0e151b" stroke="#131e25" stroke-width="5"/>
    <circle cx="88" cy="88" r="67" fill="url(#hub)" stroke="#798892" stroke-opacity=".55" stroke-width="3"/>
    <circle cx="88" cy="88" r="48" fill="#1a2229" stroke="#10171c" stroke-width="5"/>
    <path d="M64 42l24 12 23-12 15 14-9 24 21 14-5 20-25 4-6 26H79l-7-26-25-4-5-20 22-14-10-24z" fill="url(#hub)" stroke="#89989e" stroke-opacity=".64" stroke-width="3"/>
    <circle cx="88" cy="88" r="19" fill="#323d45" stroke="#9aa3a4" stroke-opacity=".47" stroke-width="3"/>`, true, true),
  panel('case-latch', 'Snap latch and molded catch', 192, 82, 160, 256, `
    <defs>${ramp('latch', [[0,'#777f84'],[.24,'#465058'],[.66,'#20282d'],[1,'#13191d']])}</defs>
    <path d="M8 50V22Q8 12 22 12h148q14 0 14 10v28l-22 17H30Z" fill="url(#latch)" stroke="#101417" stroke-width="4"/>
    <path d="M38 49V29q0-8 8-8h101q9 0 9 8v20l-15 12H53Z" fill="#12181e" stroke="#777f84" stroke-width="2"/>
    <path d="M52 29h86l11 14-13 12H56L44 43Z" fill="url(#latch)" stroke="#11191d" stroke-width="2"/>
    <path d="M62 37h69m-64 6h58m-52 6h47" stroke="#8e9798" stroke-opacity=".5" stroke-width="2"/>`, false, true),
  panel('rounded-corner', 'Rounded corner and welded seam', 168, 168, 112, 168, `
    <defs>${ramp('curve', [[0,'#7e919d'],[.29,'#343f48'],[.63,'#151e24'],[1,'#3c464e']])}</defs>
    <path d="M9 167V76C9 38 40 9 75 9h92v41H81c-19 0-31 12-31 31v86Z" fill="url(#curve)" stroke="#0b1016" stroke-width="4"/>
    <path d="M20 167V77c0-31 26-57 57-57h90M34 167V82c0-23 19-47 48-47h85" fill="none" stroke="#a4aeb2" stroke-opacity=".45" stroke-width="2"/>`, false, true),
  panel('case-edge', 'Top or bottom exposed shell edge', 432, 68, 312, 528, `
    <defs>${ramp('rail', [[0,'#9ca6a8'],[.06,'#515e66'],[.18,'#282f36'],[.68,'#141a21'],[.91,'#080d11'],[1,'#4b5760']], 'x2="0" y2="100%"')}</defs>
    <rect x="4" y="8" width="424" height="51" rx="16" fill="url(#rail)" stroke="#0b1116" stroke-width="4"/>
    <path d="M18 18h395m-381 33h367" stroke="#becad3" stroke-opacity=".48" stroke-width="2"/>
    <path d="M23 30h362m-351 5h345" stroke="#11191e" stroke-width="2" opacity=".62"/>
    <path d="M78 21v29m275-29v29" stroke="#10171b" stroke-width="5" opacity=".73"/>`, false, true),
  panel('booklet-clip', 'Spring clip for paper inserts', 96, 184, 126, 192, `
    <defs>${ramp('clip', [[0,'#839096'],[.24,'#59686d'],[.48,'#283238'],[.77,'#171f24'],[1,'#4b585f']])}</defs>
    <path d="M14 174V37C14 22 21 17 33 13L74 3Q87 3 88 14V40L52 53V158L27 179Z" fill="url(#clip)" stroke="#0c1519" stroke-width="5"/>
    <path d="M24 161V36q0-12 14-16L76 11m-34 41v102" fill="none" stroke="#aeb9b8" stroke-opacity=".54" stroke-width="3"/>
    <path d="M54 54l31-13-5 15-23 11Z" fill="#56676b" stroke="#142022" stroke-width="2"/>`, false, true)
];

const sleeve = panel('paper-sleeve', 'Folded matte paper sleeve', 428, 598, 336, 672, `
  <defs>${ramp('paper', [[0,'#b9a68c'],[.12,'#ddd0b6'],[.38,'#eee4cf'],[.79,'#e1d3b8'],[1,'#bbaa8b']])}</defs>
  <path d="M7 9h399l15 15v557l-14 15H5V18Z" fill="#99866a"/>
  <path d="M6 4h398l14 15v556l-13 13H6Z" fill="url(#paper)" stroke="#ac997c" stroke-width="2"/>
  <path d="M9 298l96 67h215l96-67v276l-14 12H8Z" fill="#e2d2b6" stroke="#a5947b" stroke-width="1.5"/>
  <path d="M13 309l92 60h213l92-61M16 572h390" fill="none" stroke="#f4e7ce" stroke-width="2"/>
  <path d="M19 17v275m384-266v264" stroke="#ad997c" stroke-opacity=".35"/>`, false, true);

const film = panel('protective-film', 'Clear protective sleeve film', 480, 676, 288, 512, `
  <defs>${ramp('film', [[0,'#e9fbff',0],[.2,'#e9fbff',.04],[.48,'#eefcff',.18],[.56,'#effdff',.03],[1,'#e9fbff',0]], 'x2="100%" y2="27%"')}</defs>
  <rect x="4" y="3" width="472" height="669" rx="17" fill="url(#film)" stroke="#d9fbff" stroke-opacity=".36" stroke-width="2"/>
  <path d="M13 22q0-10 11-10h392l39 30 10 17M467 640q0 20-21 21H45" fill="none" stroke="#f0ffff" stroke-opacity=".45" stroke-width="2"/>
  <path d="M417 12l10 42 30-11" fill="#eaffff" fill-opacity=".17" stroke="#e5fbff" stroke-opacity=".22"/>
  <path d="M23 632c91 4 173-9 246-8" fill="none" stroke="#a5d1db" stroke-opacity=".18"/>`, false, true);

const diskStyles = [
  { name: 'disc-silver', label: 'Reflective silver disc', colors: ['#5d6975','#ecede2','#9ba7b2','#dedfd9'], accent: '#a6b9c4', film: '#dedecb' },
  { name: 'disc-iridescent', label: 'Subtle iridescent disc', colors: ['#607982','#d3ddce','#9398bf','#ddd4a9'], accent: '#8ebfc6', film: '#dfbed3' },
  { name: 'disc-rental', label: 'Decorative rental-store disc', colors: ['#67453c','#f2d8a1','#c89b6b','#a34d3c'], accent: '#962d2f', film: '#ecd1a4' },
  { name: 'disc-minimal', label: 'Minimalist printed disc', colors: ['#242f37','#475965','#58666c','#333d43'], accent: '#e5ded0', film: '#dbe9eb' },
  { name: 'disc-collector', label: 'Premium collector disc', colors: ['#28262f','#604e3b','#b59260','#403444'], accent: '#e6c789', film: '#d3af83' }
] as const;

function opticalDisc(style: typeof diskStyles[number]) {
  const {name, label, colors, accent, film: light} = style;
  const classical = name === 'disc-rental';
  const minimal = name === 'disc-minimal';
  const collector = name === 'disc-collector';
  const iridescent = name === 'disc-iridescent';
  const ornament = classical ? `
    <path d="M40 109h436v75H40z" fill="#942f31" opacity=".86"/>
    <path d="M44 122h424m-424 8h424m-420 41h416" stroke="#f9deb2" stroke-width="3"/>
    <path d="M131 413h250m-218 12h186" stroke="#8e3436" stroke-width="5"/>`
    : minimal ? '<path d="M169 383h174m-130 13h86" stroke="#e4d9a9" stroke-width="3"/>'
    : collector ? `<circle cx="256" cy="256" r="207" fill="none" stroke="${accent}" stroke-width="3"/>
      <circle cx="256" cy="256" r="194" fill="none" stroke="${accent}" stroke-width="1"/>
      <path d="M256 103l12 19 23 6-23 9-12 19-12-19-23-9 23-6Z" fill="${accent}"/>
      <path d="M146 381h220m-169 13h118" stroke="${accent}" stroke-opacity=".63" stroke-width="2"/>` : '';
  const svg = `
    <defs>${ramp('base', [[0,colors[0]],[.27,colors[1]],[.62,colors[2]],[.82,colors[3]],[1,colors[0]]])}
      ${ramp('reflect', [[0,light,0],[.38,light,.26],[.58,light,.49],[.77,light,.17],[1,light,0]], 'x2="100%" y2="65%"')}
      <mask id="disc"><circle cx="256" cy="256" r="247" fill="white"/><circle cx="256" cy="256" r="57" fill="#777"/><circle cx="256" cy="256" r="31" fill="black"/></mask>
    </defs>
    <g mask="url(#disc)">
      <circle cx="256" cy="256" r="249" fill="url(#base)"/>
      <path d="M256 256L0 87 63 15 256 256l269 173-55 69Z" fill="url(#reflect)"/>
      <path d="M256 256L139 507 78 464 256 256 378 1 455 34Z" fill="${iridescent ? '#b8b5e7' : '#f2f2e0'}" opacity="${iridescent ? '.22' : '.11'}"/>
      ${Array.from({length: 22}, (_, i) => `<circle cx="256" cy="256" r="${78 + i * 7.1}" fill="none" stroke="${i % 2 ? '#e2e7e6' : '#465867'}" stroke-width=".85" stroke-opacity=".17"/>`).join('')}
      ${ornament}
      <circle cx="256" cy="256" r="244" fill="none" stroke="${accent}" stroke-opacity=".68" stroke-width="4"/>
      <circle cx="256" cy="256" r="67" fill="none" stroke="${accent}" stroke-opacity=".7" stroke-width="3"/>
      <circle cx="256" cy="256" r="54" fill="${light}" fill-opacity=".46" stroke="#efdfbf" stroke-opacity=".7" stroke-width="2"/>
      <circle cx="256" cy="256" r="35" fill="none" stroke="#f9fbef" stroke-opacity=".78" stroke-width="4"/>
    </g>`;
  return panel(name, label, 512, 512, name === 'disc-silver' ? 352 : 320, name === 'disc-silver' ? 704 : 512, svg, name === 'disc-silver');
}

const paperStyles = [
  {name:'booklet-classic', label:'Classic cream rental booklet', page:'#e6d7b9', edge:'#b29c7a', dark:'#773a31', light:'#cfa36d'},
  {name:'booklet-cinematic', label:'Cinematic booklet insert', page:'#ddd0b7', edge:'#9f8d78', dark:'#1c3d4b', light:'#acb7ac'},
  {name:'booklet-collector', label:'Collector booklet', page:'#d3c7af', edge:'#9d8c74', dark:'#363731', light:'#baa367'},
  {name:'booklet-minimal', label:'Minimal printed liner', page:'#ece5d8', edge:'#b5aaa0', dark:'#4f5a5a', light:'#b6b4a0'}
] as const;

function booklet(style: typeof paperStyles[number]) {
  const {name, label, page, edge, dark, light} = style;
  const classic = name === 'booklet-classic';
  const collector = name === 'booklet-collector';
  const cinematic = name === 'booklet-cinematic';
  const decorations = classic ? `
   <path d="M41 84h346v28H41Z" fill="${dark}"/><path d="M47 90h334m-334 16h334" stroke="${page}" opacity=".67"/>
   <rect x="60" y="144" width="308" height="190" rx="3" fill="${light}" stroke="${dark}" stroke-width="2"/>
   <circle cx="272" cy="206" r="37" fill="${page}" opacity=".84"/>
   <path d="M61 322l83-99 56 56 38-29 129 55v29H61Z" fill="${dark}" opacity=".71"/>
   <path d="M55 377h318m-291 11h264m-292 67h320m-167 14h14" stroke="${dark}" opacity=".58" stroke-width="2"/>`
   : cinematic ? `
   <rect x="24" y="28" width="380" height="351" fill="${dark}"/>
   <circle cx="290" cy="129" r="61" fill="${light}"/><path d="M24 345l105-131 58 62 61-51 156 104v50H24Z" fill="#1a2b34"/>
   <path d="M47 338l93-95 44 43 55-46 145 100" fill="none" stroke="#61777e" stroke-width="2"/>
   <path d="M39 414h351m-351 18h220m-220 17h291" stroke="${dark}" stroke-width="2" opacity=".72"/>`
   : collector ? `
   <rect x="22" y="21" width="384" height="550" fill="${dark}"/>
   <rect x="34" y="34" width="360" height="524" fill="none" stroke="${light}"/>
   <path d="M214 102l68 94-68 97-68-97Z" fill="none" stroke="${light}" stroke-width="3"/>
   <circle cx="214" cy="198" r="49" fill="${light}" opacity=".32"/>
   <path d="M214 135l35 64-35 62-35-62Z" fill="${light}"/>
   <path d="M77 350h274m-246 13h218m-193 106h168" stroke="${light}" stroke-width="2"/>`
   : `
   <rect x="54" y="123" width="320" height="244" fill="${light}" opacity=".59"/>
   <circle cx="214" cy="245" r="85" fill="none" stroke="${dark}" stroke-width="2"/>
   <circle cx="214" cy="245" r="35" fill="${dark}" opacity=".57"/>
   <path d="M51 424h326m-275 14h224" stroke="${dark}" stroke-width="2"/>`;
  const lines = name === 'booklet-minimal' ? '' : `<path d="M88 500h252m-195 14h138" stroke="${light}" opacity=".53"/>`;
  const svg = `
    <defs>${ramp('page', [[0,edge],[.055,page],[.39,page],[.89,page],[1,edge]])}</defs>
    <path d="M6 4h406l10 11v568l-10 10H6Z" fill="${edge}"/>
    <rect x="7" y="4" width="412" height="583" rx="5" fill="url(#page)"/>
    <rect x="17" y="16" width="394" height="559" fill="none" stroke="${edge}" opacity=".73"/>
    ${decorations}${lines}
    <path d="M12 24v542m11-540v538" stroke="${edge}" opacity=".33"/>`;
  return panel(name, label, 428, 598, 350, 672, svg, classic, !cinematic);
}

const defaultLegacy = new Set(['dvd-shell', 'bluray-shell', 'uhd-shell', 'steelbook', 'vhs-shell', 'collector-board', 'shelf-oak', 'molded-tray', 'case-hinge']);
export const releaseMaterials: ReleaseMaterial[] = [
  ...materials.filter(asset => !['optical-disc', 'blank-insert', 'case-sheen'].includes(asset.name))
    .map(asset => ({ ...asset, default: defaultLegacy.has(asset.name) })),
  transparentShell(true), transparentShell(false), ...hardware, sleeve, film,
  ...diskStyles.map(opticalDisc), ...paperStyles.map(booklet)
];
