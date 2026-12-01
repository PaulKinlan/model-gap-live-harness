import {
  CUTOFF_METADATA,
  computeModelGapReport,
  runSyncFeatureProbes
} from '/lib/feature-catalog.js';
import { highlightElement } from '/lib/syntax-highlight.js';

const state = {
  cutoffDate: '2024-06',
  categoryFilter: 'All',
  searchQuery: '',
  selectedId: 'invoker-commands',
  allowlistProbe: {
    enforced: false,
    pending: true,
    detail: 'Running live iframe probe against GET /probe/allowlist...'
  },
  allowlistHeaders: null,
  asyncDetails: {},
  serverMeta: null,
  wireLog: []
};

let probeTimeoutId = null;
let activeProbeRunId = 0;

function el(tag, options = {}, ...children) {
  const node = document.createElement(tag);
  if (options.className) node.className = options.className;
  if (options.id) node.id = options.id;
  if (options.text !== undefined) node.textContent = options.text;
  if (options.attrs) {
    for (const [k, v] of Object.entries(options.attrs)) {
      if (v !== undefined && v !== null) {
        node.setAttribute(k, String(v));
      }
    }
  }
  for (const child of children) {
    if (child !== null && child !== undefined) {
      node.append(typeof child === 'string' ? document.createTextNode(child) : child);
    }
  }
  return node;
}

function appendWireEntry(title, lines) {
  const ts = new Date().toISOString();
  const block = [`[${ts}] ${title}`, ...lines].join('\n');
  state.wireLog.unshift(block);
  if (state.wireLog.length > 12) {
    state.wireLog.length = 12;
  }
}

function buildCurrentBrowserResults() {
  const base = runSyncFeatureProbes(state.allowlistProbe);
  for (const [featureId, extraDetail] of Object.entries(state.asyncDetails)) {
    if (base[featureId] && extraDetail) {
      base[featureId] = {
        ...base[featureId],
        detail: `${base[featureId].detail} · ${extraDetail}`
      };
    }
  }
  return base;
}

function statusBadgeClass(statusKey) {
  if (statusKey === 'gap') return 'badge badge-gap';
  if (statusKey === 'covered') return 'badge badge-covered';
  return 'badge badge-missing';
}

function isBaselineFeature(item) {
  return typeof item.baselineOrShipDate === 'string' && item.baselineOrShipDate.includes('Baseline');
}

function renderKpis(report) {
  const availEl = document.getElementById('kpi-available');
  const availSubEl = document.getElementById('kpi-available-sub');
  const gapsEl = document.getElementById('kpi-gaps');
  const gapsSubEl = document.getElementById('kpi-gaps-sub');
  const pctEl = document.getElementById('kpi-gap-pct');
  const pctSubEl = document.getElementById('kpi-gap-pct-sub');
  const allowEl = document.getElementById('kpi-allowlist');
  const allowSubEl = document.getElementById('kpi-allowlist-sub');

  const allReport = computeModelGapReport({
    browserResults: buildCurrentBrowserResults(),
    cutoffDate: state.cutoffDate
  });
  const baselineAvailable = allReport.items.filter(
    (item) => item.available && isBaselineFeature(item)
  ).length;
  const nonBaselineAvailable = report.availableCount - baselineAvailable;
  const baselineGaps = allReport.items.filter(
    (item) => item.statusKey === 'gap' && isBaselineFeature(item)
  ).length;
  const nonBaselineGaps = report.gapCount - baselineGaps;

  availEl.textContent = `${report.availableCount} / ${report.totalCatalogCount}`;
  availSubEl.textContent = `${baselineAvailable} Baseline · ${nonBaselineAvailable} non-Baseline active`;
  gapsEl.textContent = String(report.gapCount);
  gapsEl.className = report.gapCount > 0 ? 'kpi-value kpi-danger' : 'kpi-value kpi-ok';
  gapsSubEl.textContent = `${baselineGaps} Baseline · ${nonBaselineGaps} non-Baseline · ${report.coveredCount} covered`;

  pctEl.textContent = `${report.gapPct}%`;
  pctSubEl.textContent = `${report.gapCount} of ${report.availableCount} available APIs missed at ${report.cutoffDate}`;

  if (state.allowlistProbe.pending) {
    allowEl.textContent = 'Probing...';
    allowEl.className = 'kpi-value kpi-small';
    allowSubEl.textContent = 'Testing GET /probe/allowlist inside same-origin iframe';
  } else if (state.allowlistProbe.enforced) {
    allowEl.textContent = 'ENFORCED (Native)';
    allowEl.className = 'kpi-value kpi-small kpi-ok';
    allowSubEl.textContent = state.allowlistProbe.detail;
  } else {
    allowEl.textContent = 'NOT ENFORCED';
    allowEl.className = 'kpi-value kpi-small kpi-danger';
    allowSubEl.textContent = state.allowlistProbe.detail;
  }
}

function renderControls(report) {
  const cutoffButtons = document.querySelectorAll('#cutoff-tabs [data-cutoff]');
  cutoffButtons.forEach((btn) => {
    const active = btn.getAttribute('data-cutoff') === state.cutoffDate;
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  const categoryButtons = document.querySelectorAll('#category-tabs [data-category]');
  categoryButtons.forEach((btn) => {
    const active = btn.getAttribute('data-category') === state.categoryFilter;
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  const summaryEl = document.getElementById('cutoff-summary');
  summaryEl.textContent = CUTOFF_METADATA[state.cutoffDate]?.summary ?? '';

  const breakdownHost = document.getElementById('category-breakdown');
  const cards = report.categoryBreakdown.map((cat) =>
    el(
      'div',
      { className: 'breakdown-pill' },
      el('span', { className: 'breakdown-name', text: cat.category }),
      el('span', {
        className: 'breakdown-stats',
        text: `${cat.availableCount}/${cat.totalCount} here · ${cat.gapCount} gap (${cat.gapPct}%)`
      })
    )
  );
  breakdownHost.replaceChildren(...cards);
}

function renderMatrix(report) {
  const tbody = document.getElementById('matrix-tbody');
  const countNote = document.getElementById('matrix-count-note');
  countNote.textContent = `Showing ${report.items.length} of ${report.totalCatalogCount} probed APIs (${report.filteredSummary.gapCount} blind spots in current view)`;

  if (!report.items.some((item) => item.id === state.selectedId) && report.items.length > 0) {
    const firstGap = report.items.find((item) => item.statusKey === 'gap');
    state.selectedId = (firstGap || report.items[0]).id;
  }

  if (report.items.length === 0) {
    const emptyRow = el(
      'tr',
      {},
      el('td', {
        attrs: { colspan: 5 },
        text: 'No capabilities match the current category or search filter.'
      })
    );
    tbody.replaceChildren(emptyRow);
    return;
  }

  const rows = report.items.map((item) => {
    const isSelected = item.id === state.selectedId;

    const capabilityCell = el(
      'td',
      {},
      el('span', { className: 'cap-name', text: item.name }),
      el(
        'div',
        { className: 'cap-meta' },
        el('span', { className: 'cat-tag', text: item.category }),
        el('span', { text: item.baselineOrShipDate }),
        el('a', {
          text: 'Docs',
          attrs: { href: item.mdnUrl, target: '_blank', rel: 'noopener noreferrer' }
        })
      )
    );

    const probeBadge = item.pending
      ? el('span', { className: 'badge badge-warn', text: 'Probing' })
      : item.available
        ? el('span', { className: 'badge badge-covered', text: 'Supported' })
        : el('span', { className: 'badge badge-missing', text: 'Missing' });

    const probeCell = el(
      'td',
      {},
      probeBadge,
      el('span', { className: 'probe-signal', text: item.probeDetail })
    );

    const cutoffBadge = item.knownAtCutoff
      ? el('span', { className: 'badge badge-covered', text: `In ${report.cutoffDate}` })
      : el('span', { className: 'badge badge-warn', text: `Post-${report.cutoffDate}` });

    const cutoffCell = el('td', {}, cutoffBadge);

    const classCell = el(
      'td',
      {},
      el('span', { className: statusBadgeClass(item.statusKey), text: item.status })
    );

    const inspectBtn = el('button', {
      className: 'row-inspect-btn',
      text: isSelected ? 'Inspecting' : 'View Diff',
      attrs: {
        type: 'button',
        'aria-pressed': isSelected ? 'true' : 'false',
        'data-inspect-id': item.id
      }
    });

    const actionCell = el('td', {}, inspectBtn);

    return el(
      'tr',
      { className: isSelected ? 'is-selected' : '' },
      capabilityCell,
      probeCell,
      cutoffCell,
      classCell,
      actionCell
    );
  });

  tbody.replaceChildren(...rows);
}

function renderInspector(report) {
  const allReport = computeModelGapReport({
    browserResults: buildCurrentBrowserResults(),
    cutoffDate: state.cutoffDate
  });
  const selected =
    report.items.find((i) => i.id === state.selectedId) ||
    allReport.items.find((i) => i.id === state.selectedId) ||
    allReport.items[0];

  if (!selected) return;

  document.getElementById('diff-feature-title').textContent = selected.name;
  document.getElementById('diff-feature-consequence').textContent = selected.gapConsequence;

  const badge = document.getElementById('diff-status-badge');
  badge.className = statusBadgeClass(selected.statusKey);
  badge.textContent = selected.status;

  const specLink = document.getElementById('diff-spec-link');
  specLink.setAttribute('href', selected.mdnUrl);
  specLink.textContent = 'Spec / MDN Reference';

  document.getElementById('stale-cutoff-label').textContent =
    selected.knownAtCutoff
      ? `Legacy workaround superseded at ${report.cutoffDate} cutoff`
      : `Workaround emitted at ${report.cutoffDate} cutoff`;
  document.getElementById('native-probe-label').textContent = selected.probeSummary;

  highlightElement(document.getElementById('stale-code-view'), selected.staleModelPattern, 'auto');
  highlightElement(document.getElementById('native-code-view'), selected.nativePattern, 'auto');

  const wireText = state.wireLog.length > 0
    ? state.wireLog.join('\n\n')
    : 'Awaiting live HTTP wire telemetry...';
  highlightElement(document.getElementById('wire-log-view'), wireText, 'wire');

  const exportPayload = buildExportPayload(allReport);
  highlightElement(
    document.getElementById('json-preview-view'),
    JSON.stringify(exportPayload, null, 2),
    'json'
  );
}

function buildExportPayload(report) {
  return {
    schemaVersion: '1.0',
    generatedAt: new Date().toISOString(),
    runtime: {
      userAgent: navigator.userAgent,
      platform: navigator.platform || null,
      serverUaSummary: state.serverMeta?.userAgentSummary ?? null,
      origin: window.location.origin
    },
    allowlistHeaderProbe: {
      result: state.allowlistProbe,
      observedHttpHeaders: state.allowlistHeaders
    },
    summary: {
      cutoffDate: report.cutoffDate,
      totalCatalogCount: report.totalCatalogCount,
      availableCount: report.availableCount,
      gapCount: report.gapCount,
      coveredCount: report.coveredCount,
      missingCount: report.missingCount,
      gapPct: report.gapPct,
      categoryBreakdown: report.categoryBreakdown
    },
    capabilities: report.items.map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category,
      available: item.available,
      knownAtCutoff: item.knownAtCutoff,
      status: item.status,
      probeDetail: item.probeDetail
    }))
  };
}

function renderAll() {
  const browserResults = buildCurrentBrowserResults();
  const report = computeModelGapReport({
    browserResults,
    cutoffDate: state.cutoffDate,
    categoryFilter: state.categoryFilter,
    searchQuery: state.searchQuery
  });

  renderKpis(report);
  renderControls(report);
  renderMatrix(report);
  renderInspector(report);
}

async function fetchServerCatalogMeta() {
  try {
    const res = await fetch('/api/catalog', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    state.serverMeta = data;
    const uaChip = document.getElementById('runtime-ua-chip');
    const ua = data.userAgentSummary;
    if (ua) {
      const ver = ua.majorVersion ? ` ${ua.majorVersion}` : '';
      uaChip.textContent = `${ua.family}${ver} · ${ua.platform}`;
    }
    appendWireEntry('GET /api/catalog', [
      `HTTP ${res.status} OK · content-type: ${res.headers.get('content-type')}`,
      `Parsed UA: ${ua?.family ?? 'Unknown'} ${ua?.majorVersion ?? ''} (${ua?.platform ?? 'Unknown'})`,
      `Catalog entries: ${data.totalFeatures}`
    ]);
    renderAll();
  } catch (err) {
    appendWireEntry('GET /api/catalog (error)', [String(err)]);
    renderAll();
  }
}

async function inspectAllowlistHeaders() {
  try {
    const res = await fetch('/probe/allowlist', { cache: 'no-store' });
    const headers = {
      status: res.status,
      connectionAllowlist: res.headers.get('connection-allowlist'),
      reportingEndpoints: res.headers.get('reporting-endpoints'),
      contentSecurityPolicy: res.headers.get('content-security-policy'),
      cacheControl: res.headers.get('cache-control')
    };
    state.allowlistHeaders = headers;
    appendWireEntry('GET /probe/allowlist (Edge HTTP Headers)', [
      `HTTP ${res.status} OK`,
      `connection-allowlist: ${headers.connectionAllowlist ?? '(missing)'}`,
      `reporting-endpoints: ${headers.reportingEndpoints ?? '(missing)'}`,
      `content-security-policy: ${headers.contentSecurityPolicy ?? '(missing)'}`
    ]);
    renderAll();
  } catch (err) {
    appendWireEntry('GET /probe/allowlist header check failed', [String(err)]);
    renderAll();
  }
}

async function runAsyncCapabilityRefinements() {
  try {
    if ('PublicKeyCredential' in window && typeof PublicKeyCredential.getClientCapabilities === 'function') {
      const caps = await PublicKeyCredential.getClientCapabilities();
      const prfCap = caps?.['extension:prf'] ?? caps?.prf ?? null;
      if (prfCap !== null) {
        state.asyncDetails['webauthn-prf'] = `extension:prf=${Boolean(prfCap)}`;
      }
    }
  } catch {
    // Ignore capability query errors
  }

  try {
    if ('Summarizer' in window && typeof window.Summarizer?.availability === 'function') {
      const avail = await window.Summarizer.availability({
        type: 'key-points',
        format: 'plain-text',
        length: 'medium'
      });
      state.asyncDetails['built-in-summarizer'] = `availability="${avail}"`;
    }
  } catch {
    // Ignore availability check errors
  }

  try {
    if ('LanguageModel' in window && typeof window.LanguageModel?.availability === 'function') {
      const avail = await window.LanguageModel.availability();
      state.asyncDetails['built-in-language-model'] = `availability="${avail}"`;
    }
  } catch {
    // Ignore availability check errors
  }

  renderAll();
}

function triggerAllowlistIframeProbe() {
  activeProbeRunId += 1;
  const runId = activeProbeRunId;

  if (probeTimeoutId !== null) {
    clearTimeout(probeTimeoutId);
    probeTimeoutId = null;
  }

  state.allowlistProbe = {
    enforced: false,
    pending: true,
    detail: 'Running live iframe probe against GET /probe/allowlist...'
  };
  renderAll();

  const frame = document.getElementById('allowlist-probe-frame');
  frame.src = `/probe/allowlist?run=${runId}&t=${Date.now()}`;

  probeTimeoutId = window.setTimeout(() => {
    if (runId !== activeProbeRunId || !state.allowlistProbe.pending) return;
    state.allowlistProbe = {
      enforced: false,
      pending: false,
      detail: 'Iframe probe timed out waiting for postMessage from /probe/allowlist.'
    };
    appendWireEntry('Iframe /probe/allowlist timeout', [state.allowlistProbe.detail]);
    renderAll();
  }, 3000);
}

function runAllProbes() {
  inspectAllowlistHeaders();
  triggerAllowlistIframeProbe();
  runAsyncCapabilityRefinements();
}

function scrollToInspector() {
  const elSection = document.getElementById('inspector-section');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  elSection.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
}

function wireEvents() {
  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin) return;
    const data = event.data;
    if (!data || data.type !== 'ALLOWLIST_PROBE_RESULT') return;

    if (probeTimeoutId !== null) {
      clearTimeout(probeTimeoutId);
      probeTimeoutId = null;
    }

    state.allowlistProbe = {
      enforced: Boolean(data.enforced),
      pending: false,
      detail: data.detail || 'Probe completed',
      reports: Array.isArray(data.reports) ? data.reports : [],
      status: data.status ?? null,
      error: data.error ?? null
    };

    appendWireEntry('POSTMESSAGE ALLOWLIST_PROBE_RESULT (from /probe/allowlist)', [
      `enforced: ${state.allowlistProbe.enforced}`,
      `fetch(/api/probe-noop) status: ${data.status ?? 'threw'}`,
      `ReportingObserver connection-allowlist reports: ${state.allowlistProbe.reports.length}`,
      `detail: ${state.allowlistProbe.detail}`
    ]);

    renderAll();
  });

  document.getElementById('cutoff-tabs').addEventListener('click', (event) => {
    const btn = event.target.closest('[data-cutoff]');
    if (!btn) return;
    state.cutoffDate = btn.getAttribute('data-cutoff');
    renderAll();
  });

  document.getElementById('category-tabs').addEventListener('click', (event) => {
    const btn = event.target.closest('[data-category]');
    if (!btn) return;
    state.categoryFilter = btn.getAttribute('data-category');
    renderAll();
  });

  document.getElementById('feature-search').addEventListener('input', (event) => {
    state.searchQuery = event.target.value;
    renderAll();
  });

  document.getElementById('matrix-tbody').addEventListener('click', (event) => {
    const btn = event.target.closest('[data-inspect-id]');
    if (!btn) return;
    state.selectedId = btn.getAttribute('data-inspect-id');
    renderAll();
    scrollToInspector();
  });

  document.getElementById('try-2024-btn').addEventListener('click', () => {
    state.cutoffDate = '2024-06';
    state.categoryFilter = 'All';
    state.searchQuery = '';
    document.getElementById('feature-search').value = '';
    const report = computeModelGapReport({
      browserResults: buildCurrentBrowserResults(),
      cutoffDate: '2024-06'
    });
    const firstGap = report.items.find((item) => item.statusKey === 'gap');
    if (firstGap) state.selectedId = firstGap.id;
    renderAll();
  });

  document.getElementById('try-2026-btn').addEventListener('click', () => {
    state.cutoffDate = '2026-06';
    state.categoryFilter = 'All';
    state.searchQuery = '';
    document.getElementById('feature-search').value = '';
    renderAll();
  });

  document.getElementById('try-inspect-btn').addEventListener('click', () => {
    const report = computeModelGapReport({
      browserResults: buildCurrentBrowserResults(),
      cutoffDate: state.cutoffDate,
      categoryFilter: state.categoryFilter,
      searchQuery: state.searchQuery
    });
    const candidate = report.items.find((item) => item.statusKey === 'gap') || report.items[0];
    if (candidate) {
      state.selectedId = candidate.id;
      renderAll();
    }
    scrollToInspector();
  });

  document.getElementById('reprobe-btn').addEventListener('click', () => {
    runAllProbes();
  });

  document.getElementById('export-btn').addEventListener('click', () => {
    const report = computeModelGapReport({
      browserResults: buildCurrentBrowserResults(),
      cutoffDate: state.cutoffDate
    });
    const payload = buildExportPayload(report);
    const jsonText = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `model-gap-report-${state.cutoffDate}.json`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);

    appendWireEntry(`Exported model-gap-report-${state.cutoffDate}.json`, [
      `availableCount: ${report.availableCount}, gapCount: ${report.gapCount}, gapPct: ${report.gapPct}%`
    ]);
    renderAll();
  });
}

function highlightStaticCodeBlocks() {
  document.querySelectorAll('.blueprint-code code').forEach((codeEl) => {
    highlightElement(codeEl);
  });
}

function init() {
  highlightStaticCodeBlocks();
  wireEvents();
  renderAll();
  fetchServerCatalogMeta();
  runAllProbes();
}

init();
