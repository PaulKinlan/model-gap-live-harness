import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  CATEGORIES,
  CHROME_MILESTONES,
  CUTOFF_DATES,
  DATASET_META,
  FEATURE_CATALOG,
  PUBLISHED_MODELS,
  computeModelGapReport,
  createSyntheticBrowserVector,
  isBaselineFeature,
  runSyncFeatureProbes,
  summarizeCatalogForApi,
  summarizeMilestonesAfterCutoff
} from '../public/lib/feature-catalog.js';
import { LINTER_SAMPLES, lintStaleWebCode } from '../public/lib/stale-code-linter.js';
import { handleWorkerRequest, parseUserAgentSummary } from '../src/worker.ts';

test('FEATURE_CATALOG contains 25 unique entries with typed baseline metadata and monotonic cutoffSupport', () => {
  assert.equal(FEATURE_CATALOG.length, 25);

  const ids = new Set();
  const validCategories = new Set(CATEGORIES.filter((c) => c !== 'All'));

  for (const entry of FEATURE_CATALOG) {
    assert.ok(entry.id && typeof entry.id === 'string', 'id must be a non-empty string');
    assert.ok(!ids.has(entry.id), `duplicate feature id: ${entry.id}`);
    ids.add(entry.id);

    assert.ok(entry.name && typeof entry.name === 'string', `${entry.id}: missing name`);
    assert.ok(validCategories.has(entry.category), `${entry.id}: invalid category ${entry.category}`);
    assert.ok(
      entry.baseline === 'widely' || entry.baseline === 'newly' || entry.baseline === false,
      `${entry.id}: invalid typed baseline ${String(entry.baseline)}`
    );
    assert.match(entry.effectiveDate, /^\d{4}-\d{2}-\d{2}$/, `${entry.id}: invalid effectiveDate`);
    assert.ok(entry.baselineOrShipDate && typeof entry.baselineOrShipDate === 'string', `${entry.id}: missing baselineOrShipDate`);
    assert.ok(entry.probeSummary && typeof entry.probeSummary === 'string', `${entry.id}: missing probeSummary`);
    assert.ok(entry.mdnUrl && entry.mdnUrl.startsWith('https://'), `${entry.id}: missing https mdnUrl`);
    assert.ok(entry.gapConsequence && typeof entry.gapConsequence === 'string', `${entry.id}: missing gapConsequence`);
    assert.ok(entry.staleModelPattern && typeof entry.staleModelPattern === 'string', `${entry.id}: missing staleModelPattern`);
    assert.ok(entry.nativePattern && typeof entry.nativePattern === 'string', `${entry.id}: missing nativePattern`);

    // Assert monotonicity: once covered at an earlier cutoff, never reverts to false at a later cutoff
    let seenTrue = false;
    for (const cutoff of CUTOFF_DATES) {
      const supported = entry.cutoffSupport[cutoff];
      assert.equal(typeof supported, 'boolean', `${entry.id}: cutoffSupport[${cutoff}] must be boolean`);
      if (seenTrue) {
        assert.equal(supported, true, `${entry.id}: cutoffSupport reverted to false at ${cutoff}`);
      }
      if (supported) seenTrue = true;
    }
  }

  // Verify typed Baseline classification includes previously misclassified APIs
  for (const baselineId of ['navigation-api', 'webgpu', 'webauthn-prf', 'css-has']) {
    const item = FEATURE_CATALOG.find((f) => f.id === baselineId);
    assert.ok(item, `${baselineId} must exist`);
    assert.equal(isBaselineFeature(item), true, `${baselineId} must be classified as Baseline`);
  }
});

test('Bundled real model-gap.json dataset exposes published models and Chrome milestone deltas', () => {
  assert.ok(PUBLISHED_MODELS.length >= 25, 'Expected published models from aifocus/static/model-gap.json');
  assert.ok(CHROME_MILESTONES.length >= 30, 'Expected Chrome milestones from aifocus/static/model-gap.json');
  assert.match(DATASET_META.updated, /^\d{4}-\d{2}-\d{2}$/);

  const claude55 = PUBLISHED_MODELS.find((m) => m.model === 'Claude Opus 5.5');
  assert.ok(claude55, 'Expected Claude Opus 5.5 in published dataset');
  assert.equal(claude55.cutoff, '2026-06-30');

  const delta2024 = summarizeMilestonesAfterCutoff('2024-06');
  const delta2026 = summarizeMilestonesAfterCutoff('2026-06-30');
  assert.ok(delta2024.milestonesAfterCutoff > delta2026.milestonesAfterCutoff);
  assert.ok(delta2026.milestonesAfterCutoff > 0, 'Chrome 151-157 shipped after 2026-06-30');
});

test('computeModelGapReport strictly shrinks gapCount as cutoff advances and supports published YYYY-MM-DD dates', () => {
  const allAvailable = createSyntheticBrowserVector('all');
  const reports = CUTOFF_DATES.map((cutoffDate) =>
    computeModelGapReport({ browserResults: allAvailable, cutoffDate })
  );

  for (const report of reports) {
    assert.equal(report.totalCatalogCount, 25);
    assert.equal(report.availableCount, 25);
    assert.equal(report.missingCount, 0);
    assert.equal(report.gapCount + report.coveredCount, 25);
    assert.equal(report.baselineAvailableCount + report.nonBaselineAvailableCount, 25);
  }

  for (let i = 1; i < reports.length; i += 1) {
    assert.ok(
      reports[i].gapCount < reports[i - 1].gapCount,
      `Expected gapCount at ${reports[i].cutoffDate} (${reports[i].gapCount}) < gapCount at ${reports[i - 1].cutoffDate} (${reports[i - 1].gapCount})`
    );
  }

  // Real model-gap.json fact: connection-allowlists shipped in Chrome 152 (2026-08-25), after 2026-06
  const june2026 = reports[reports.length - 1];
  assert.equal(june2026.gapCount, 1);
  assert.equal(june2026.items.find((i) => i.statusKey === 'gap')?.id, 'connection-allowlist');

  // By 2026-11-01 all 25 catalog entries are covered
  const nov2026 = computeModelGapReport({ browserResults: allAvailable, cutoffDate: '2026-11-01' });
  assert.equal(nov2026.gapCount, 0);
  assert.equal(nov2026.gapPct, 0);
});

test('computeModelGapReport throws RangeError on invalid cutoffDate', () => {
  assert.throws(
    () => computeModelGapReport({ cutoffDate: 'not-a-date' }),
    RangeError
  );
  assert.throws(
    () => computeModelGapReport({ cutoffDate: '2025-13' }),
    RangeError
  );
});

test('computeModelGapReport classifies Model Gap, Covered by Cutoff, and Browser Missing accurately', () => {
  const partialVector = createSyntheticBrowserVector(['invoker-commands', 'css-has']);
  const report = computeModelGapReport({
    browserResults: partialVector,
    cutoffDate: '2024-06'
  });

  const invokers = report.items.find((item) => item.id === 'invoker-commands');
  const cssHas = report.items.find((item) => item.id === 'css-has');
  const allowlist = report.items.find((item) => item.id === 'connection-allowlist');

  assert.equal(invokers?.status, 'Model Gap (Blind Spot)');
  assert.equal(invokers?.available, true);
  assert.equal(invokers?.knownAtCutoff, false);

  assert.equal(cssHas?.status, 'Covered by Cutoff');
  assert.equal(cssHas?.available, true);
  assert.equal(cssHas?.knownAtCutoff, true);

  assert.equal(allowlist?.status, 'Browser Missing');
  assert.equal(allowlist?.available, false);

  assert.equal(report.availableCount, 2);
  assert.equal(report.gapCount, 1);
  assert.equal(report.coveredCount, 1);
  assert.equal(report.missingCount, 23);
  assert.equal(report.gapPct, 50);
});

test('computeModelGapReport filters by categoryFilter and searchQuery cleanly', () => {
  const allAvailable = createSyntheticBrowserVector('all');

  const htmlOnly = computeModelGapReport({
    browserResults: allAvailable,
    cutoffDate: '2024-06',
    categoryFilter: 'HTML / CSS'
  });
  assert.equal(htmlOnly.items.length, 10);
  assert.ok(htmlOnly.items.every((item) => item.category === 'HTML / CSS'));

  const aiOnly = computeModelGapReport({
    browserResults: allAvailable,
    cutoffDate: '2024-06',
    categoryFilter: 'Compute & AI'
  });
  assert.equal(aiOnly.items.length, 5);
  assert.ok(aiOnly.items.every((item) => item.category === 'Compute & AI'));

  const allowlistSearch = computeModelGapReport({
    browserResults: allAvailable,
    cutoffDate: '2024-06',
    searchQuery: 'allowlist'
  });
  assert.equal(allowlistSearch.items.length, 1);
  assert.equal(allowlistSearch.items[0].id, 'connection-allowlist');

  const combinedSearch = computeModelGapReport({
    browserResults: allAvailable,
    cutoffDate: '2025-03',
    categoryFilter: 'HTML / CSS',
    searchQuery: 'commandfor'
  });
  assert.equal(combinedSearch.items.length, 1);
  assert.equal(combinedSearch.items[0].id, 'invoker-commands');
  assert.equal(combinedSearch.filteredSummary.gapCount, 1);
});

test('lintStaleWebCode detects window.ai.*, systemPrompt, old WebGPU, Speculation Rules, and renamed CSS anchor props', () => {
  const vector = createSyntheticBrowserVector(['built-in-language-model', 'webgpu', 'css-anchor-positioning', 'invoker-commands']);

  const promptWebgpuReport = lintStaleWebCode(LINTER_SAMPLES['prompt-webgpu'].code, vector);
  const ids1 = new Set(promptWebgpuReport.findings.map((f) => f.ruleId));
  assert.ok(ids1.has('deprecated-window-ai'), 'must flag window.ai.*');
  assert.ok(ids1.has('deprecated-languagemodel-systemprompt'), 'must flag LanguageModel.create({ systemPrompt })');
  assert.ok(ids1.has('removed-webgpu-requestadapterinfo'), 'must flag adapter.requestAdapterInfo()');
  assert.ok(ids1.has('deprecated-webgpu-legacy-limits'), 'must flag isFallbackAdapter / maxInterStageShaderComponents');
  assert.ok(promptWebgpuReport.deprecatedCount >= 4);

  const uiReport = lintStaleWebCode(LINTER_SAMPLES['ui-boilerplate'].code, vector);
  const ids2 = new Set(uiReport.findings.map((f) => f.ruleId));
  assert.ok(ids2.has('renamed-css-anchor-properties'), 'must flag inset-area / position-try-options');
  assert.ok(ids2.has('stale-floating-ui-scroll-positioning'), 'must flag @floating-ui/dom');
  assert.ok(ids2.has('stale-modal-click-wiring'), 'must flag dialog.showModal click listener');
  assert.ok(ids2.has('stale-double-raf-transition'), 'must flag double rAF');
  assert.ok(ids2.has('stale-details-accordion-loop'), 'must flag details toggle loop');

  const specReport = lintStaleWebCode(LINTER_SAMPLES['speculation-egress'].code, vector);
  const ids3 = new Set(specReport.findings.map((f) => f.ruleId));
  assert.ok(ids3.has('deprecated-speculation-rules-source'), 'must flag legacy Speculation Rules source/prerender');
  assert.ok(ids3.has('stale-monkeypatch-fetch-egress'), 'must flag window.fetch override');
  assert.ok(ids3.has('stale-json-deep-clone'), 'must flag JSON.parse(JSON.stringify)');
  assert.ok(ids3.has('stale-settimeout-yield'), 'must flag setTimeout(resolve, 0)');
});

test('runSyncFeatureProbes runs safely outside browser DOM and summarizeCatalogForApi includes dataset metadata', () => {
  const probes = runSyncFeatureProbes({ enforced: false, pending: false });
  assert.equal(Object.keys(probes).length, 25);
  assert.equal(probes['connection-allowlist'].available, false);
  assert.equal(probes['built-in-language-model'].available, false);
  assert.equal(probes['webauthn-prf'].available, false);

  const apiSummary = summarizeCatalogForApi();
  assert.equal(apiSummary.totalFeatures, 25);
  assert.deepEqual(apiSummary.cutoffDates, CUTOFF_DATES);
  assert.equal(apiSummary.publishedModelsCount, PUBLISHED_MODELS.length);
  assert.equal(apiSummary.chromeMilestonesCount, CHROME_MILESTONES.length);
});

test('parseUserAgentSummary parses Edge, Firefox, Safari, Chrome, curl, mobile, and empty UAs', () => {
  assert.deepEqual(parseUserAgentSummary(''), {
    raw: 'Unknown',
    family: 'Unknown',
    majorVersion: null,
    platform: 'Unknown'
  });

  const edge = parseUserAgentSummary('Mozilla/5.0 (Windows NT 10.0) Chrome/135.0.0.0 Edg/135.0.0.0');
  assert.equal(edge.family, 'Edge');
  assert.equal(edge.majorVersion, '135');
  assert.equal(edge.platform, 'Windows');

  const firefox = parseUserAgentSummary('Mozilla/5.0 (X11; Linux x86_64; rv:141.0) Gecko/20100101 Firefox/141.0');
  assert.equal(firefox.family, 'Firefox');
  assert.equal(firefox.majorVersion, '141');
  assert.equal(firefox.platform, 'Linux');

  const safari = parseUserAgentSummary('Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) Version/18.4 Safari/604.1');
  assert.equal(safari.family, 'Safari');
  assert.equal(safari.majorVersion, '18.4');
  assert.equal(safari.platform, 'iOS');

  const curl = parseUserAgentSummary('curl/8.7.1');
  assert.equal(curl.family, 'curl');
  assert.equal(curl.majorVersion, '8.7.1');
});

test('Worker routes serve paired /probe/allowlist + /probe/control, HEAD, POST 204, 405, 404, and strict CSP', async () => {
  const catalogRes = await handleWorkerRequest(
    new Request('https://example.workers.dev/api/catalog', {
      headers: { 'user-agent': 'Mozilla/5.0 Chrome/152.0.0.0' }
    })
  );
  assert.equal(catalogRes.status, 200);
  const catalogJson = await catalogRes.json();
  assert.equal(catalogJson.totalFeatures, 25);
  assert.equal(catalogJson.probeEndpoints.control, '/probe/control');
  assert.equal(catalogJson.userAgentSummary.family, 'Chromium / Chrome');
  assert.equal(catalogJson.userAgentSummary.majorVersion, '152');

  const headCatalog = await handleWorkerRequest(
    new Request('https://example.workers.dev/api/catalog', { method: 'HEAD' })
  );
  assert.equal(headCatalog.status, 200);

  const datasetRes = await handleWorkerRequest(new Request('https://example.workers.dev/api/model-gap-dataset'));
  assert.equal(datasetRes.status, 200);
  const datasetJson = await datasetRes.json();
  assert.equal(datasetJson.models.length, PUBLISHED_MODELS.length);

  const noopRes = await handleWorkerRequest(new Request('https://example.workers.dev/api/probe-noop?kind=control&run=7'));
  assert.equal(noopRes.status, 200);
  const noopJson = await noopRes.json();
  assert.equal(noopJson.reached, true);
  assert.equal(noopJson.runId, '7');

  const noopPost = await handleWorkerRequest(
    new Request('https://example.workers.dev/api/probe-noop', { method: 'POST', body: '[]' })
  );
  assert.equal(noopPost.status, 204);

  const method405 = await handleWorkerRequest(
    new Request('https://example.workers.dev/api/catalog', { method: 'DELETE' })
  );
  assert.equal(method405.status, 405);

  const notFound404 = await handleWorkerRequest(new Request('https://example.workers.dev/api/unknown'));
  assert.equal(notFound404.status, 404);

  // /probe/allowlist
  const probeRes = await handleWorkerRequest(new Request('https://example.workers.dev/probe/allowlist?run=42'));
  assert.equal(probeRes.status, 200);
  assert.equal(probeRes.headers.get('connection-allowlist'), '(); report-to=gap-probe');
  assert.equal(
    probeRes.headers.get('reporting-endpoints'),
    'gap-probe="https://example.workers.dev/api/probe-noop"'
  );
  const probeCsp = probeRes.headers.get('content-security-policy') || '';
  assert.match(probeCsp, /script-src 'self'/);
  assert.match(probeCsp, /frame-ancestors 'self' https:\/\/aifoc\.us/);
  const probeBody = await probeRes.text();
  assert.match(probeBody, /data-probe-kind="allowlist"/);
  assert.match(probeBody, /data-run-id="42"/);
  assert.match(probeBody, /src="\/lib\/allowlist-probe\.js"/);

  // /probe/control (must NOT include Connection-Allowlist)
  const controlRes = await handleWorkerRequest(new Request('https://example.workers.dev/probe/control?run=42'));
  assert.equal(controlRes.status, 200);
  assert.equal(controlRes.headers.get('connection-allowlist'), null);
  const controlBody = await controlRes.text();
  assert.match(controlBody, /data-probe-kind="control"/);
  assert.match(controlBody, /data-run-id="42"/);

  const headAllow = await handleWorkerRequest(
    new Request('https://example.workers.dev/probe/allowlist', { method: 'HEAD' })
  );
  assert.equal(headAllow.status, 200);
  assert.equal(headAllow.headers.get('connection-allowlist'), '(); report-to=gap-probe');

  const mockAssets = {
    fetch: async () =>
      new Response('<!doctype html><html></html>', {
        status: 200,
        headers: {
          'content-type': 'text/html',
          'x-frame-options': 'DENY'
        }
      })
  };
  for (const assetPath of ['/', '/index.html', '/styles.css', '/app.js', '/lib/syntax-highlight.js']) {
    const assetRes = await handleWorkerRequest(new Request(`https://example.workers.dev${assetPath}`), {
      ASSETS: /** @type {any} */ (mockAssets)
    });
    assert.equal(assetRes.status, 200);
    assert.equal(assetRes.headers.get('cache-control'), 'no-cache', `${assetPath} must set Cache-Control: no-cache`);
    assert.equal(assetRes.headers.get('x-frame-options'), null, `${assetPath} must not send X-Frame-Options`);
  }

  const rootRes = await handleWorkerRequest(new Request('https://example.workers.dev/'), {
    ASSETS: /** @type {any} */ (mockAssets)
  });
  assert.equal(rootRes.status, 200);
  const rootCsp = rootRes.headers.get('content-security-policy') || '';
  assert.match(rootCsp, /script-src 'self'/);
  assert.match(rootCsp, /style-src 'self';/);
  assert.match(rootCsp, /frame-src 'self'/);
  assert.equal(rootCsp.includes('fonts.googleapis.com'), false);
  assert.equal(rootCsp.includes("'unsafe-inline'"), false);
});

test('public/index.html satisfies static hygiene (no <svg><text>, no inline scripts, safe external links)', () => {
  const html = fs.readFileSync(path.resolve('public/index.html'), 'utf8');
  assert.equal(/<text\b/i.test(html), false, 'public/index.html must not contain <text> inside <svg>');
  assert.equal(/<script(?![^>]*\bsrc=)/i.test(html), false, 'public/index.html must not contain inline <script>');
  assert.equal(/\bon[a-z]+\s*=/i.test(html), false, 'public/index.html must not contain inline on*= handlers');
  assert.equal(/fonts\.googleapis\.com/i.test(html), false, 'public/index.html must not load Google Fonts');

  const blankLinks = html.match(/<a\b[^>]*target="_blank"[^>]*>/gi) || [];
  assert.ok(blankLinks.length > 0);
  for (const tag of blankLinks) {
    assert.match(tag, /rel="noopener noreferrer"/, `External link missing rel="noopener noreferrer": ${tag}`);
  }

  // Verify live Step 1 <button commandfor> <dialog closedby="any"> test markup
  assert.match(html, /commandfor="native-command-dialog"\s+command="show-modal"/);
  assert.match(html, /<dialog\s+id="native-command-dialog"[^>]*\bclosedby="any"/);
});
