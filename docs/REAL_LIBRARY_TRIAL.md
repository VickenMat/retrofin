# RC2 real-library trial and rollback

The trial starts after owner approval. Use a dedicated non-administrator viewer in a dedicated Jellyfin Web browser profile. In a clean Jellyfin Web 12.1.0 fixture, the native Display CSS appeared in the browser profile that saved it. The same account in a fresh browser context and a different account in another context showed no override. The trial left the server Branding response byte-for-byte unchanged. Keep the trial profile separate when switching accounts on one device. Server Branding can affect every Web viewer who accepts server-supplied CSS. A server-wide trial requires separate approval.

## Back up and install

1. In the trial profile, record the Jellyfin server and Web versions, browser and version, viewport, browser zoom, layout, display scaling and reduced-motion preference. Record the viewer’s visible libraries and counts without exporting private titles or item IDs.
2. Open **Settings → Display**. Copy the current Custom CSS exactly into a local backup. Record the **Disable server-provided custom CSS** flag and save screenshots of the original profile settings if needed. For a later authorized Branding trial, back up the exact Dashboard CSS separately.
3. In the trial profile, enable **Disable server-provided custom CSS** and paste the Video Store import below into the personal Custom CSS field. Save. For a self-contained trial, paste the entire `video-store.min.css` from the RC2 offline ZIP into that field. Use one theme at a time. [Other themes and optional presets](NATIVE_CSS.md)
4. Reload Jellyfin Web. Use a hard reload once if the previously pinned stylesheet is still displayed. Verify that the header and poster cases reflect RC2. For a cold client test, capture a clean profile or temporarily disable the browser cache in developer tools. Keep that separate from a warm reload and preserve the server’s existing cache.
5. Leave the same account in a fresh comparison profile without the trial paste. Apply the same flag to disable server CSS for a stock control. Confirm the rest of the viewer’s environment still behaves normally.

```css
@import url("https://cdn.jsdelivr.net/gh/VickenMat/retrofin@c2c80c4ec076e9143841b39bdeabceb062cc8a65/distribution/v1.0.0-rc.2/video-store.css");
```

## Full-library review

- Inventory **every library visible to the intended viewer**. Include Movies, series, Seasons, Episodes, Collections, Favorites, Continue Watching, Next Up, Recently Added, music, playlists and Live TV when present. Mark unavailable types in the run notes.
- For each browsable library, open the first, middle and final native pages. Verify counts, A–Z, filters, sorts and genre views where Jellyfin exposes them. Search across all available categories. Check that back navigation returns to the expected page and position.
- Inspect representative compact and long titles, variable logo sizes, bright backdrops, missing artwork, full cast and credits, language and rating metadata. Confirm that title actions, native names, captions and the entire synopsis are reachable. Check the carousel’s first, middle and last cards and keyboard focus.
- Compare the six-sided Details case, seated and raised disc, liner and hinge at first open, interruption and dismissal. On touch, verify native taps and the closed case. Test the default reduced-motion path and Web TV directional navigation where available.
- In this read-only trial, inspect playback entry controls. Keep actual movie and episode playback, track changes, watched changes, favorites and other user-state changes in the fictional test installation.
- Repeat the same Home, Movies, Details, Back and scroll path in stock and RC2. Collect at least 30 warm first-view poster and navigation samples per condition. Collect new and revisited scroll windows separately. Match browser version, hardware, viewport, zoom and input sequence. Report median, p90, p95, p99 and worst with the sample count. Keep network wait and transfer, decode time and rendering trace separately. [Benchmark method](PERFORMANCE.md#live-psi-release-candidate)
- Flag missing native actions, blocked playback controls, inaccessible focus or stylesheet leaks as release blockers. Compare RC2 scroll against 16.8 ms p95 cached, 20 ms p95 uncached and ordinary browsing within 10% of stock. Record a gap when the controlled run misses a gate.

## Roll back

Restore the saved personal CSS and the previous **Disable server-provided custom CSS** value in the trial browser profile. Save, reload and verify the former appearance and native controls. For a separately approved server-wide trial, restore the exact previous Branding CSS from the dashboard, then verify an independent Web profile. Removing the theme involves only its CSS configuration. Retain measurements and visual evidence privately, with server addresses, session data and private artwork omitted from any public report.
