import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CATEGORIES,
  CUTOFF_DATES,
  FEATURE_CATALOG,
  computeModelGapReport,
  createSyntheticBrowserVector,
  runSyncFeatureProbes,
  summarizeCatalogForApi
} from '../public/lib/feature-catalog.js';
import { handleWorkerRequest } from '../src/worker.ts';

test('FEATURE_CATALOG contains 25 unique entries with complete required metadata', () => {
  assert.equal(FEATURE_CATALOG.length, 25);

  const ids = new Set();
  const validCategories = new Set(CATEGORIES.filter((c) => c !== 'All'));

  for (const entry of FEATURE_CATALOG) {
    assert.ok(entry.id && typeof entry.id === 'string', 'id must be a non-empty string');
    assert.ok(!ids.has(entry.id), `duplicate feature id: ${entry.id}`);
    ids.add(entry.id);

    assert.ok(entry.name && typeof entry.name === 'string', `${entry.id}: missing name`);
    assert.ok(validCategories.has(entry.category), `${entry.id}: invalid category ${entry.category}`);
    assert.ok(entry.baselineOrShipDate && typeof entry.baselineOrShipDate === 'string', `${entry.id}: missing baselineOrShipDate`);
    assert.ok(entry.probeSummary && typeof entry.probeSummary === 'string', `${entry.id}: missing probeSummary`);
    assert.ok(entry.mdnUrl && entry.mdnUrl.startsWith('https://'), `${entry.id}: missing https mdnUrl`);
    assert.ok(entry.gapConsequence && typeof entry.gapConsequence === 'string', `${entry.id}: missing gapConsequence`);
    assert.ok(entry.staleModelPattern && typeof entry.staleModelPattern === 'string', `${entry.id}: missing staleModelPattern`);
    assert.ok(entry.nativePattern && typeof entry.nativePattern === 'string', `${entry.id}: missing nativePattern`);

    for (const cutoff of CUTOFF_DATES) {
      assert.equal(
        typeof entry.cutoffSupport[cutoff],
        'boolean',
        `${entry.id}: cutoffSupport[${cutoff}] must be boolean`
      );
    }
  }
});

test('computeModelGapReport produces strictly shrinking gapCount as cutoffDate advances on all-available browser vector', () => {
  const allAvailable = createSyntheticBrowserVector('all');
  const reports = CUTOFF_DATES.map((cutoffDate) =>
    computeModelGapReport({ browserResults: allAvailable, cutoffDate })
  );

  for (const report of reports) {
    assert.equal(report.totalCatalogCount, 25);
    assert.equal(report.availableCount, 25);
    assert.equal(report.missingCount, 0);
    assert.equal(report.gapCount + report.coveredCount, 25);
  }

  for (let i = 1; i < reports.length; i += 1) {
    assert.ok(
      reports[i].gapCount < reports[i - 1].gapCount,
      `Expected gapCount at ${reports[i].cutoffDate} (${reports[i].gapCount}) < gapCount at ${reports[i - 1].cutoffDate} (${reports[i - 1].gapCount})`
    );
  }

  assert.equal(reports[reports.length - 1].gapCount, 0);
  assert.equal(reports[reports.length - 1].gapPct, 0);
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

test('runSyncFeatureProbes runs safely outside browser DOM and summarizeCatalogForApi returns 25 entries', () => {
  const probes = runSyncFeatureProbes({ enforced: false, pending: false });
  assert.equal(Object.keys(probes).length, 25);
  assert.equal(probes['connection-allowlist'].available, false);

  const apiSummary = summarizeCatalogForApi();
  assert.equal(apiSummary.totalFeatures, 25);
  assert.deepEqual(apiSummary.cutoffDates, CUTOFF_DATES);
});

test('Worker routes serve /api/catalog, /api/probe-noop, /probe/allowlist, and document CSP', async () => {
  const catalogRes = await handleWorkerRequest(
    new Request('https://example.workers.dev/api/catalog', {
      headers: { 'user-agent': 'Mozilla/5.0 Chrome/152.0.0.0' }
    })
  );
  assert.equal(catalogRes.status, 200);
  const catalogJson = await catalogRes.json();
  assert.equal(catalogJson.totalFeatures, 25);
  assert.equal(catalogJson.userAgentSummary.family, 'Chromium / Chrome');
  assert.equal(catalogJson.userAgentSummary.majorVersion, '152');

  const noopRes = await handleWorkerRequest(new Request('https://example.workers.dev/api/probe-noop'));
  assert.equal(noopRes.status, 200);
  const noopJson = await noopRes.json();
  assert.equal(noopJson.reached, true);

  const probeRes = await handleWorkerRequest(new Request('https://example.workers.dev/probe/allowlist'));
  assert.equal(probeRes.status, 200);
  assert.equal(probeRes.headers.get('connection-allowlist'), '(); report-to=gap-probe');
  assert.equal(
    probeRes.headers.get('reporting-endpoints'),
    'gap-probe="https://example.workers.dev/api/probe-noop"'
  );
  const probeCsp = probeRes.headers.get('content-security-policy') || '';
  assert.match(probeCsp, /script-src 'nonce-[^']+'/);
  assert.match(probeCsp, /frame-ancestors 'self' https:\/\/aifoc\.us/);

  const probeBody = await probeRes.text();
  assert.match(probeBody, /ALLOWLIST_PROBE_RESULT/);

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
  assert.match(rootCsp, /frame-src 'self'/);
  assert.match(
    rootCsp,
    /frame-ancestors 'self' https:\/\/aifoc\.us https:\/\/\*\.aifoc\.us http:\/\/localhost:\* http:\/\/127\.0\.0\.1:\*/
  );
  assert.equal(rootCsp.includes("'unsafe-inline'"), false);
});
