# model-gap-live-harness

Standalone Web + AI prototype measuring the divergence between native capabilities present in the user's current browser session and selected language-model training cutoffs (`2024-06`, `2025-03`, `2025-11`, `2026-06`).

- Motivating essays:
  - https://aifoc.us/please-mind-the-model-gap/
  - https://aifoc.us/stats/
- Primary capability & spec references:
  - https://webstatus.dev
  - https://github.com/web-platform-dx/web-features
  - https://chromestatus.com/feature/5175745573945344 (`Connection-Allowlist`)

## Architecture

1. **`public/lib/feature-catalog.js` (+ `.d.ts`)**
   - 25 curated modern Web Platform capabilities across `HTML / CSS`, `Agent & Security`, and `Compute & AI`.
   - Synchronous runtime detection (`runSyncFeatureProbes`) and cutoff gap classification (`computeModelGapReport`).
   - Side-by-side stale workaround vs. native primitive snippets for every capability.
2. **`src/worker.ts`**
   - `GET /`: serves static harness UI with explicit CSP (`script-src 'self'`, `frame-src 'self'`, and `frame-ancestors` allowing `aifoc.us` and localhost).
   - `GET /probe/allowlist`: returns `Connection-Allowlist: (); report-to=gap-probe` and `Reporting-Endpoints: gap-probe="<origin>/api/probe-noop"`, executing an in-iframe `fetch('/api/probe-noop')` + `ReportingObserver` check and posting `ALLOWLIST_PROBE_RESULT` to the parent page.
   - `GET /api/probe-noop`: returns `200 OK { reached: true }` when outbound requests are not blocked by `Connection-Allowlist`.
   - `GET /api/catalog`: returns catalog summary, cutoff metadata, and parsed `User-Agent` header telemetry.
3. **`public/index.html`, `public/styles.css`, `public/app.js`**
   - Warm archival interface paired with dark (`#18181b` / `#f4f4f5`) code comparison and HTTP wire inspector panels.
   - Zero `innerHTML` usage; all DOM updates constructed via `createElement` and `textContent`.

## Local Development & Verification

```sh
npm install
npm run types
npm run check
npm run dev
```
