import { readFile } from 'node:fs/promises';
import { chromium, firefox } from '@playwright/test';
import postcss from 'postcss';
// The fixture reproduces the native poster wrapper and adds/removes only its
// BlurHash canvas. It never contacts Jellyfin or loads real media.
const pinned = new URL('../distribution/v1.0.0-rc.4/video-store.css', import.meta.url);
const css = await readFile(pinned, 'utf8');
const preview = await readFile(new URL('../distribution/visual-preview-1/video-store.offline.css', import.meta.url), 'utf8');
const minimal = await readFile(new URL('../native-css/experiments/minimal-movie-shelf.css', import.meta.url), 'utf8');
const map = new Map([
  ['disc-placeholder', s => /\.cardPadder\s*>\s*\*\s*>\s*\*/.test(s)],
  ['details-genre', s => s.includes('.itemDetailsGroup>') && s.includes('genreId') && s.includes(':has(')],
  ['details-logo', s => s.includes('.detailLogo.lazy-image-fadein-fast') && s.includes('[style')],
  ['details-backdrop', s => s.includes('.displayingBackdropImage') && s.includes('[style')],
  ['cast-art', s => s.includes('.cardScalable:not(:has(.cardImageContainer[style')],
  ['category-art', s => s.includes('.cardScalable:not(:has(') && s.includes('[data-collectiontype]')],
  ['room', s => s.startsWith('html:has(.page:is(') && s.includes('.backgroundContainer')],
  ['selection', s => s.startsWith('html:has(.selectionCommandsPanel')],
  ['interface', s => s.startsWith('html:has(:is(.page:is(')],
  ['movie-wall', s => s.includes('.itemsContainer.vertical-wrap') && s.includes(':has(>.card.portraitCard)')],
  ['case-focus', s => s.includes(':focus-within') && s.includes('.cardScalable') && s.includes('#moviesPage')],
]);
const altered = (name, selectors) => {
  const tree = postcss.parse(css);
  let dropped = 0;
  tree.walkRules(rule => {
    if (!selectors.some(selector => map.get(selector)(rule.selector))) return;
    rule.remove();
    dropped++;
  });
  return { name, css: tree.toString(), dropped };
};
const variants = [
  { name: 'stock', css: '', dropped: 0 },
  { name: 'rc4', css, dropped: 0 },
  { name: 'visual-preview', css: preview, dropped: 0 },
  { name: 'minimal-border', css: minimal + ':root{--rf-minimal-return:none;--rf-minimal-contact:none;--rf-minimal-lift:none}', dropped: 0 },
  { name: 'minimal-edge', css: minimal + ':root{--rf-minimal-contact:none;--rf-minimal-lift:none}', dropped: 0 },
  { name: 'minimal-contact', css: minimal + ':root{--rf-minimal-lift:none}', dropped: 0 },
  { name: 'minimal-shelf', css: minimal, dropped: 0 },
  ...[...map.keys()].map(name => altered(name, [name])),
  altered('art-state', ['details-logo','details-backdrop','cast-art','category-art']),
  altered('details-leaves', ['disc-placeholder','details-genre']),
  altered('art-and-leaves', ['details-logo','details-backdrop','cast-art','category-art','disc-placeholder','details-genre']),
  altered('root-guards', ['interface','selection','room']),
  { name: 'positive-root', css: 'html:has(canvas) .card { --replay-signal: red } .card { color: var(--replay-signal, white) }', dropped: 0 },
  { name: 'positive-card', css: '.card:has(canvas) { --replay-signal: red } .card { color: var(--replay-signal, white) }', dropped: 0 },
];
const card = `
  <div class="card portraitCard card-hoverable card-withuserdata" data-type="Movie">
    <div class="cardBox cardBox-bottompadded">
      <div class="cardScalable">
        <div class="cardContent">
          <div class="cardImageContainer coveredImage">
            <div class="art"><div class="image"></div></div>
          </div>
        </div>
        <div class="cardPadder"><span><svg></svg></span></div>
        <div class="cardOverlayContainer">
          <button>Play</button><button>Favorite</button><button>More</button>
        </div>
      </div>
      <div class="cardText cardText-first"><a href="#details">Fixture</a></div>
    </div>
  </div>`;
const html = `<!doctype html>
  <html class="layout-desktop">
    <style>
      body { margin: 0; background: #172338; color: white; }
      .hide, [hidden] { display: none !important; }
      .itemsContainer { display: flex; flex-wrap: wrap; }
      .card { width: 12.5%; }
      .cardScalable { position: relative; aspect-ratio: 2/3; }
      .cardBox, .cardImageContainer { position: relative; }
      .cardImageContainer, .cardImageContainer > div, .cardContent { height: 100%; }
      .cardContent, .cardOverlayContainer { position: absolute; inset: 0; }
      .cardImageContainer div { position: absolute; inset: 0; }
      canvas { width: 100%; height: 100%; object-fit: cover; }
    </style>
    <body class="libraryDocument withSectionTabs">
      <div id="reactRoot">
        <div class="backgroundContainer"></div>
        <header class="MuiAppBar-root"><div class="MuiToolbar-root"></div></header>
        <main>
          <div class="skinBody">
            <div id="moviesPage" class="page mainAnimatedPage libraryPage pageWithAbsoluteTabs withTabs">
              <div class="padded-bottom-page MuiBox-root">
                <div class="itemsContainer padded-left padded-right vertical-wrap MuiBox-root css-0">${card.repeat(100)}</div>
              </div>
            </div>
            <div id="itemDetailPage" class="page hide"><div class="detailImageContainer hide-mobile"></div></div>
          </div>
        </main>
      </div>
    </body>
  </html>`;
const engine = process.argv[2] ?? 'chrome';
if (!['chrome', 'firefox'].includes(engine)) throw new Error('Expected chrome or firefox.');
const browser = engine === 'chrome' ? await chromium.launch({ channel: 'chrome' }) : await firefox.launch();
const rows = [];
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await page.route('**/*', route => route.abort());
  const cdp = engine === 'chrome' ? await page.context().newCDPSession(page) : null;
  for (const variant of variants) {
    await page.setContent(html);
    if (variant.css) await page.addStyleTag({ content: variant.css });
    const events = [];
    const onTrace = e => events.push(...e.value);
    if (cdp) {
      cdp.on('Tracing.dataCollected', onTrace);
      await cdp.send('Tracing.start', { categories: 'devtools.timeline,blink.user_timing', transferMode: 'ReportEvents' });
    }
    const sample = await page.evaluate(name => {
      const art = Array.from(document.querySelectorAll('.art')).slice(24,40);
      const unrelated = document.querySelector('.card:last-child');
      const samples = [];
      unrelated.getBoundingClientRect();
      performance.mark('retrofin-replay-start-' + name);
      for (let i=0; i<30; i++) {
        const time = performance.now();
        for (const node of art) {
          if (i%2) node.lastElementChild.remove();
          else {
            const canvas = document.createElement('canvas');
            canvas.width = 24;
            canvas.height = 36;
            canvas.style.display = 'block';
            node.append(canvas);
          }
        }
        unrelated.getBoundingClientRect();
        samples.push(performance.now()-time);
      }
      performance.mark('retrofin-replay-end-' + name);
      const properties = ['--rf-case-edge', '--rf-resting-depth', '--rf-shelf-surfaces', '--rf-row-pitch', '--rf-shelf-start'];
      const nodes = [art[0].closest('.cardScalable'), unrelated, unrelated.parentElement];
      const values = () => nodes.map(node => properties.map(key => getComputedStyle(node).getPropertyValue(key)));
      const before = values();
      const canvas = document.createElement('canvas');
      art[0].append(canvas);
      const after = values();
      canvas.remove();
      const changedProperties = properties.filter((_,index)=>before.some((state,row)=>state[index]!==after[row][index]));
      return { timings: samples, changedProperties };
    }, variant.name);
    if (cdp) {
      const done = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
      await cdp.send('Tracing.end');
      await done;
      cdp.off('Tracing.dataCollected', onTrace);
    }
    const start = events.find(e=>e.name==='retrofin-replay-start-'+variant.name)?.ts;
    const end = events.find(e=>e.name==='retrofin-replay-end-'+variant.name)?.ts;
    const passes = events.filter(e=>e.name==='UpdateLayoutTree'&&start<=e.ts&&e.ts<=end);
    if (cdp && !passes.length) throw new Error('Chrome trace did not contain the replay markers.');
    rows.push({
      name: variant.name, dropped: variant.dropped,
      elapsed: sample.timings.reduce((sum,time)=>sum+time,0),
      changedProperties: sample.changedProperties,
      style: cdp ? passes.reduce((sum,event)=>sum+event.dur/1000,0) : null,
      visits: cdp ? passes.reduce((sum,event)=>sum+(event.args.elementCount??0),0) : null,
      max: cdp ? Math.max(0,...passes.map(event=>event.args.elementCount??0)) : null
    });
  }
  console.log(JSON.stringify({ engine, rows }, null, 2));
} finally {
  await browser.close();
}
