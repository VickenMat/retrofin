# Performance

The image pipeline uses Sharp/libvips and a maximum of four derivative sizes per part. Queue concurrency is bounded to 1–8 and should default to 1 on the UGREEN DXP4800 Plus until real NAS measurements justify more. SQLite and content hashes avoid repeated imports of unchanged art. The queue does no work during browsing.

Run `npm run cover:demo` for a representative synthetic 3000×2000 wrap. It reports image processing duration, original bytes and RSS at the end of the operation. These are local process observations, not peak memory sampling or NAS benchmarks. Record platform and the actual numbers in the completion report. Tests use smaller deterministic images and should not be presented as throughput benchmarks.

On 2026-12-23, one run on the development machine (Node 24.8.0) processed the fictional 3000×2000 PNG in **682 ms**. The original was 166,115 bytes and process RSS after processing was **248,184,832 bytes**. The synthetic flat-color image compresses much better than photographic scans; these numbers do not predict real cover throughput.

Future measurements: sample peak RSS throughout batch runs, derivative sizes, import throughput under 1/2/4 workers, SQLite hit rates, duplicates avoided and impact on concurrent Jellyfin transcoding. Add configurable cache limits and never evict pinned originals.
