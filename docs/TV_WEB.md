# RetroFin TV Web preview

## What works on Fire TV

The Jellyfin app distributed for Fire TV uses the native Android TV interface. It has no Jellyfin Web page on which a stylesheet could act. Personal Display CSS stays in the browser profile that saved it. Server Branding can supply CSS to participating Jellyfin Web clients, but cannot change that native interface. See the [Android TV maintainers’ answer](https://github.com/jellyfin/jellyfin-androidtv/discussions/5572), [Jellyfin Web CSS documentation](https://jellyfin.org/docs/general/clients/css-customization/) and [Amazon Silk controls](https://digprjsurvey.amazon.com/csad/help/node/TZ6CJ7nVQJW26yiItl?theme=light).

| Client | Server CSS | Personal CSS | Evidence |
| --- | --- | --- | --- |
| Fire TV store app, Android TV | No | No | Independent native client. Use its own controls for playback. |
| Amazon Silk opening Jellyfin Web | Conditional | Conditional | The Web route is the CSS-only option. Physical Stick, Silk version, security policy, remote events and codecs remain unverified. |
| Jellyfin Web 12.1 in Chrome, TV display mode | Yes unless disabled | Yes | Tested on a desktop computer with a keyboard. Installed and reloaded both the exact CDN import and the self-contained file through Display on a clean fictional server. |
| Desktop Jellyfin Web | Yes unless disabled | Yes | Preview 3 comparison and native library review in Chrome. Fictional playback also checked in Firefox and WebKit in TV mode. |
| Other web wrappers | Client dependent | Client dependent | Require matching Jellyfin Web markup, CSS support and allowed assets. Embedded players may be separate native surfaces. |
| Independent native interfaces, including Roku and Swiftfin | Outside this theme’s target | Outside this theme’s target | No support claimed. |

## Try it on the Stick

1. Open **Internet (Amazon Silk)** on Fire TV and visit your normal HTTPS Jellyfin address. Sign in with a viewing account. Use a normal browser profile so the preference survives reopening.
2. In Jellyfin Web, open **Settings → Display**. Copy your current CSS somewhere private and note the Display mode, Backdrops and server CSS checkbox. Select **TV** as the display mode, enable **Backdrops**, and enable **Disable server-provided custom CSS code** for a personal trial.
3. In **Custom CSS code**, replace the entire field with the first import below. Save and reload, then bookmark the page. If input is awkward, a paired keyboard can help. A desktop browser's personal CSS will not transfer to Silk.
4. Check the logo, lights, blue brick, shelf fronts and gold focus border. Go down to a movie rail, move across more than six items, then move back. Select a title. Leave Play focused to see the 11-second rotation. Move to a neighbouring action without selecting it to open the case, then back to Play to close. Press Back and check the same item is selected. Silk may move a pointer instead of sending arrow keys, or consume Back. CSS cannot reroute its input. A pointer over the poster also works where the browser reports a fine hover device.
5. Separately, start a title yourself, check picture and audio, pause, adjust subtitles and return to browsing. Report any failure with the device generation, Silk version, display mode, page, preset, action, result and a screenshot. Record CSS viewport and device pixel ratio if available. The TV's output resolution does not establish the browser viewport.
6. If motion is uneven, replace the import with TV Web Lite. If the logo or room is missing, confirm the correct browser profile and that the field survived reload. The hosted version requires HTTPS access to jsDelivr for styles and images. A restrictive Content Security Policy, filtering or a blocked CDN can prevent loading. The offline file uses data images and still needs native Jellyfin access. An older browser missing `:has()`, container units, registered CSS properties or trigonometric transforms can lose layout or motion even offline. No installation changes the Fire TV app.

## Complete one-paste configurations

Choose **one**. The default Video Store includes Balanced. Each offline file contains its own theme assets. None require a plugin, runtime generator, gateway, injected script or client patch. The TV variants leave the hand off. TV Lite retains open and closed states without continuous rotation or spin.

**TV Web · automatic inspection** · [Offline paste](../distribution/tv-preview/television.offline.css)

```css
@import url("https://cdn.jsdelivr.net/gh/VickenMat/retrofin@a2e0bd3cd147633caade25e68a66540c735e8080/distribution/tv-preview/television.css");
```

**TV Web Lite · still poses** · [Offline paste](../distribution/tv-preview/television-lite.offline.css)

```css
@import url("https://cdn.jsdelivr.net/gh/VickenMat/retrofin@a2e0bd3cd147633caade25e68a66540c735e8080/distribution/tv-preview/television-lite.css");
```

**Video Store · default Balanced** · [Offline paste](../distribution/tv-preview/video-store.offline.css)

```css
@import url("https://cdn.jsdelivr.net/gh/VickenMat/retrofin@a2e0bd3cd147633caade25e68a66540c735e8080/distribution/tv-preview/video-store.css");
```

**Performance · lighter shelves and no automatic turn** · [Offline paste](../distribution/tv-preview/video-store-performance.offline.css)

```css
@import url("https://cdn.jsdelivr.net/gh/VickenMat/retrofin@a2e0bd3cd147633caade25e68a66540c735e8080/distribution/tv-preview/video-store-performance.css");
```

**Cinematic · alternate generic disc and booklet** · [Offline paste](../distribution/tv-preview/video-store-cinematic.offline.css)

```css
@import url("https://cdn.jsdelivr.net/gh/VickenMat/retrofin@a2e0bd3cd147633caade25e68a66540c735e8080/distribution/tv-preview/video-store-cinematic.css");
```

**Reduced motion · still case and disc** · [Offline paste](../distribution/tv-preview/video-store-reduced.offline.css)

```css
@import url("https://cdn.jsdelivr.net/gh/VickenMat/retrofin@a2e0bd3cd147633caade25e68a66540c735e8080/distribution/tv-preview/video-store-reduced.css");
```

**Optional cartoon hand · desktop pointer** · [Offline paste](../distribution/tv-preview/video-store-hand.offline.css)

```css
@import url("https://cdn.jsdelivr.net/gh/VickenMat/retrofin@a2e0bd3cd147633caade25e68a66540c735e8080/distribution/tv-preview/video-store-hand.css");
```

**Home Cinema Light** · [Offline paste](../distribution/tv-preview/home-cinema-light.offline.css)

```css
@import url("https://cdn.jsdelivr.net/gh/VickenMat/retrofin@a2e0bd3cd147633caade25e68a66540c735e8080/distribution/tv-preview/home-cinema-light.css");
```

**Home Cinema Dark** · [Offline paste](../distribution/tv-preview/home-cinema-dark.offline.css)

```css
@import url("https://cdn.jsdelivr.net/gh/VickenMat/retrofin@a2e0bd3cd147633caade25e68a66540c735e8080/distribution/tv-preview/home-cinema-dark.css");
```

### Rollback

Restore the saved personal CSS and previous Display choices, save and reload. If your prior setup used only server styling, clear the personal field and allow server-provided CSS. To return to a pinned public baseline, replace everything including any personal mapping with one line.

**Preview 3**

```css
@import url("https://cdn.jsdelivr.net/gh/VickenMat/retrofin@d85efbedbed8f2378ca68bca801b4fda3b159e33/distribution/visual-preview-3/video-store.css");
```

**RC4**

```css
@import url("https://cdn.jsdelivr.net/gh/VickenMat/retrofin@dd6cc14fa99347a0062b98e262ed94c7bea12f3d/distribution/v1.0.0-rc.4/video-store.css");
```

## What changed and what was tested

Preview 3 targeted a React shell with a nested main element and a carousel wrapper. TV Web 12.1 puts the skin body directly under the root, renders a native scrolling slider under each vertical section, and uses a series tab and an unnamed collection page. The TV build shares the Preview 3 room, actions, cinematic backdrop and lean cases. It accounts for those route differences, removes the native negative zoom margins that misaligned TV captions and decks, and leaves native slider transforms alone. It keeps the first-card guard and the directory inset. The TV mode uses a 5% horizontal case inset and six columns. Native TV controls keep their own keyboard events. Only the selected playable portrait uses inspection. Seasons keep the parent link and subtitle instead of an overlapping series logo.

Native poster cards stay portrait. Landscape resume cards keep 16:9 faces. If available, turn off **Use episode images in “Next Up” and “Continue Watching” sections** to request the show’s own image. Web decides the card format and can still supply a landscape rail. CSS cannot request alternate metadata or force a poster from a still. No progress, count, resume or watched control is replaced. Series, sets and seasons get a thicker molded edge.

| Reported CSS viewport | DPR | First face inset | Caption size | Actual Web TV keys in Chrome |
| --- | ---: | ---: | ---: | --- |
| 1280 × 720 | 1 | 64 px | 18.4 px | Passed |
| 1920 × 1080 | 1 | 96 px | 27.6 px | Passed |
| 3840 × 2160 | 1 | 192 px | 55.3 px | Passed |
| 1920 × 1080, Lite | 2 | 96 px | 27.6 px | Passed |

The tests used keyboard arrows, Enter and Escape on real Web TV layouts. They verified focus movement in four directions, seven steps along a native carousel, a visible selected face, scrolling down the library, Play access, and Back restoring the original selection. Deck edges met the case base within one CSS pixel in the tested rail. TV viewing distance, physical overscan and Silk remote delivery require hardware review. Decoded video progressed and the pause overlay appeared on the isolated fictional server in Chrome, Firefox and WebKit. Production playback was never automated.

The scoped production trial covered Home, recently added movies and shows, Movies, Shows, series, Season, Episode, Collections, Search and the empty Favorites surface. The viewer had no Resume, global Next Up or Favorites entries, and Live TV returned 403. The guide and populated history surfaces remain open. Use an existing non-admin viewer with permitted channels, a configured guide and existing viewing activity for those checks. No production permissions, history, media, artwork or Branding were changed.

## Bounded real-library measurements

Desktop Chrome, 1600 × 900 CSS pixels, 500 px of scrolling, eight cached blocks after priming and one uncached block per arm. TV mode used the same viewport with different layout density. These are wheel measurements, separate from the key tests. Late means a frame interval over 25 ms. The table shows median work per cached block and the one measured uncached sample.

| Arm | Cached / uncached p95 | Late cached / uncached | Style ms cached / uncached | Uncached art | Traced GPU task time |
| --- | --- | --- | --- | --- | --- |
| Preview 3 desktop | 16.8 / 16.8 ms | 5 / 3 | 19.7 / 97.0 | 16, 351 kB | 56.5 ms |
| Consolidated Balanced | 16.8 / 16.8 ms | 6 / 2 | 21.8 / 79.5 | 16, 351 kB | 32.1 ms |
| TV Web | 16.8 / 16.8 ms | 2 / 0 | 23.6 / 69.4 | 12, 432 kB | 15.8 ms |

| Arm | Cached renderer CPU / GPU-process CPU | Median sampled JS heap | Fully visible posters ready | Details to Play |
| --- | --- | --- | --- | --- |
| Preview 3 | 107.8 / 44.5 ms | 38.3 MB | 16/16 in 1.74 s | 1.40 s |
| Balanced | 109.9 / 44.4 ms | 42.2 MB | 16/16 in 1.18 s | 0.14 s |
| TV Web | 123.4 / 25.6 ms | 19.6 MB | 6/6 in 0.95 s | 1.32 s |

No long tasks were observed in the measured scroll windows. The desktop runs shared a browser and the second navigation benefited from warm application state. The single Details observations cannot establish a speedup or a 10% overhead bound. GPU-process CPU and trace task duration do not measure hardware utilization. JS heap excludes decoded textures and is not total memory. TV rotation advanced 56.2 degrees in 1.71 seconds at 16.8 ms p95, with 288 ms of style work. Desktop navigation landed in an inspection state, so desktop rotation is verified separately by the motion gate. Idle animation has a real cost. Choose Lite on constrained devices. No stress workload was sent to production.

## Private packaging feasibility

The universal theme uses Jellyfin’s native front, background and metadata. Other printed surfaces have generic fallback art. The separately delivered complete personal sheets add only the existing three private mappings. Match the same server's item ID on the Details poster's Primary path in its inline style or lazy source. The printed rear, spine, disc and booklet were checked in the native renderer along with opening, rotation, lift, spin and reseating. A changed server ID mapping, removed poster, Web markup change, unavailable artwork or an unmatched item can fall back. The proof uses authorized artwork and available credits. Missing series-level credits and technical fields were omitted. Keep the sheet private because it contains readable image copies.

| Three-title experiment | Embedded original | Smaller textures | External mapping model |
| --- | ---: | ---: | ---: |
| CSS bytes | 689,121 | 207,217 | 1,529 |
| Chrome parse median / p95 | 2.5 / 2.7 ms | 0.7 / 0.8 ms | below timer resolution / 0.1 ms |
| Approximate CSS for 1,000 similar items | 230 MB | 69 MB | 0.51 MB |
| Separate image storage for 1,000 | Embedded | Embedded | 51–172 MB |

The parse comparison used 21 detached stylesheet replacements per variant. The external model used short illustrative paths in memory without any network requests. No private static host was verified. Source WebPs total 515,780 bytes, all 12 distinct. Using widths of 480 px for rears, 360 for booklets, 320 for discs and 52 for spines with WebP quality 66 reduced them to 154,348 bytes. Decoded RGBA estimates dropped from 5.88 to 2.55 MB per title. This was a size experiment. The supplied private files preserve full print detail. A smaller disc is a better first trade than shrinking text-heavy inserts.

Keep material textures in the shared theme. Deduplicate by content hash and update only changed item IDs, image tags or metadata digests offline. At the earlier sample rate of 0.9–1.3 seconds per title, 1,000 serial items project to 15–22 minutes. No bulk generation ran. Embedded CSS is appropriate for a small curated set. For library scale, compact mappings require existing authorized private static delivery that the browser can access without exposing credentials. Local files on another device, tokenized links and public redistribution are unsuitable. Without such delivery, retain the universal fallback and curated embedded packs.

## Release decision

Keep this a TV Web preview. The native app limitation is intrinsic. Physical Silk input and user-initiated playback, populated history, Live TV and guide remain acceptance gaps. The desktop measurements preserve the Preview 3 p95 in this sample, with slightly higher cached style work and one extra late frame. No RC5 tag or v1.0 release was created.

Run `npm run css:stage-tv` for the build, hosted/offline equality, RC4 comparison, TV route and inspection checks. `npm run css:verify-tv` runs the native remote suite with a populated local fictional server selected by `RF_FIXTURE_PORT` (5193 or 5196) and its expected `RETROFIN_XI_FIXTURE_SERVER` name. All 112 unit tests, TypeScript checks and the production build passed. All 46 [manifest entries](../distribution/tv-preview/SHA256SUMS) matched the pinned CDN, including CSS content types.
