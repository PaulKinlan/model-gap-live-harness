import {
  CUTOFF_DATES,
  DATASET_META,
  PUBLISHED_MODELS,
  computeModelGapReport,
  runSyncFeatureProbes
} from './lib/feature-catalog.js';
import { LINTER_SAMPLES, lintStaleWebCode } from './lib/stale-code-linter.js';
import { highlightElement } from './lib/syntax-highlight.js';

/**
 * @typedef {{
 *   enforced: boolean;
 *   pending: boolean;
 *   detail: string;
 *   reports?: Array<Record<string, unknown>>;
 *   allowlistResult?: Record<string, unknown> | null;
 *   controlResult?: Record<string, unknown> | null;
 *   status?: number | null;
 *   error?: string | null;
 * }} AllowlistProbeState
 */

/**
 * @typedef {{
 *   available: boolean;
 *   pending?: boolean;
 *   detail: string;
 * }} AsyncProbeOverride
 */

const state = {
  cutoffDate: '2024-06',
  /** @type {string | null} */
  selectedModelName: null,
  categoryFilter: 'All',
  searchQuery: '',
  selectedId: 'invoker-commands',
  /** @type {AllowlistProbeState} */
  allowlistProbe: {
    enforced: false,
    pending: true,
    detail: 'Running paired /probe/allowlist vs /probe/control iframe check...',
    reports: [],
    allowlistResult: null,
    controlResult: null
  },
  /** @type {Record<string, string | number | null> | null} */
  allowlistHeaders: null,
  /** @type {Record<string, AsyncProbeOverride>} */
  asyncOverrides: {},
  /** @type {{ userAgentSummary?: { family: string; majorVersion: string | null; platform: string }; totalFeatures?: number } | null} */
  serverMeta: null,
  /** @type {string[]} */
  wireLog: [],
  linterSource: LINTER_SAMPLES['prompt-webgpu'].code,
  lastJsonSignature: ''
};

/** @type {number | null} */
let probeTimeoutId = null;
let activeProbeRunId = 0;

/** @type {{ allowlist: Record<string, unknown> | null; control: Record<string, unknown> | null }} */
let pendingPairedResults = { allowlist: null, control: null };

/**
 * Set up ?embed=1 compact mode and rAF-throttled ResizeObserver height reporting.
 */
function setupEmbedBridge() {
  const params = new URLSearchParams(window.location.search);
  const isEmbed = params.get('embed') === '1';
  if (isEmbed) {
    document.documentElement.dataset.embed = '1';
  }

  let rafPending = false;
  let lastHeight = 0;

  const postHeight = () => {
    rafPending = false;
    if (window.parent === window) return;
    const height = Math.ceil(document.documentElement.scrollHeight);
    if (height <= 0 || height === lastHeight) return;
    lastHeight = height;
    try {
      window.parent.postMessage({ type: 'aifocus:lab-height', height }, '*');
    } catch {
      // Ignore parent messaging restriction
    }
  };

  const scheduleHeightPost = () => {
    if (rafPending || window.parent === window) return;
    rafPending = true;
    window.requestAnimationFrame(postHeight);
  };

  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(scheduleHeightPost);
    observer.observe(document.documentElement);
  }
  window.addEventListener('resize', scheduleHeightPost);
  scheduleHeightPost();
}

/**
 * @param {string} tag
 * @param {{ className?: string; id?: string; text?: string; attrs?: Record<string, string | number | boolean | null | undefined> }} [options]
 * @param {...(Node | string | null | undefined)} children
 */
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
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    }
  }
  return node;
}

/**
 * @param {string} title
 * @param {string[]} lines
 */
function appendWireEntry(title, lines) {
  const ts = new Date().toISOString();
  const block = [`[${ts}] ${title}`, ...lines].join('\n');
  state.wireLog.unshift(block);
  if (state.wireLog.length > 14) {
    state.wireLog.length = 14;
  }
}

/**
 * Build merged synchronous + async probe results for all 25 catalog features.
 */
function buildCurrentBrowserResults() {
  const base = runSyncFeatureProbes(state.allowlistProbe);
  for (const [featureId, override] of Object.entries(state.asyncOverrides)) {
    if (base[featureId] && override) {
      base[featureId] = {
        ...base[featureId],
        available: override.available,
        pending: Boolean(override.pending),
        detail: override.detail
      };
    }
  }
  return base;
}

/**
 * @param {string} statusKey
 */
function statusBadgeClass(statusKey) {
  if (statusKey === 'gap') return 'badge badge-gap';
  if (statusKey === 'covered') return 'badge badge-covered';
  return 'badge badge-missing';
}

/**
 * Populate the published model selector from real aifocus/static/model-gap.json data.
 */
function populateModelSelector() {
  const select = /** @type {HTMLSelectElement | null} */ (document.getElementById('published-model-select'));
  if (!select) return;

  const placeholder = el('option', {
    text: `Preset cutoff (${CUTOFF_DATES.join(' / ')})`,
    attrs: { value: '' }
  });

  const options = PUBLISHED_MODELS.map((m) =>
    el('option', {
      text: `${m.vendor} · ${m.model} (${m.cutoff})`,
      attrs: { value: m.model }
    })
  );

  select.replaceChildren(placeholder, ...options);
}

/**
 * @param {import('./lib/feature-catalog.js').ModelGapReport} report
 */
function renderVerdictStrip(report) {
  const verdictEl = document.getElementById('live-verdict-summary');
  if (!verdictEl) return;

  const ua = state.serverMeta?.userAgentSummary;
  const runtimePrefix = ua ? `${ua.family}${ua.majorVersion ? ` ${ua.majorVersion}` : ''}` : 'This browser';
  const modelLabel = state.selectedModelName
    ? `${state.selectedModelName} (${report.cutoffDate})`
    : `cutoff ${report.cutoffDate}`;

  verdictEl.textContent = `${runtimePrefix} · ${report.availableCount}/${report.totalCatalogCount} native APIs active · ${report.gapCount} blind spots vs. ${modelLabel} (${report.baselineGapCount} Baseline, ${report.nonBaselineGapCount} non-Baseline)`;
}

/**
 * @param {import('./lib/feature-catalog.js').ModelGapReport} report
 */
function renderKpis(report) {
  const availEl = document.getElementById('kpi-available');
  const availSubEl = document.getElementById('kpi-available-sub');
  const gapsEl = document.getElementById('kpi-gaps');
  const gapsSubEl = document.getElementById('kpi-gaps-sub');
  const pctEl = document.getElementById('kpi-gap-pct');
  const pctSubEl = document.getElementById('kpi-gap-pct-sub');
  const allowEl = document.getElementById('kpi-allowlist');
  const allowSubEl = document.getElementById('kpi-allowlist-sub');

  if (availEl) availEl.textContent = `${report.availableCount} / ${report.totalCatalogCount}`;
  if (availSubEl) {
    availSubEl.textContent = `${report.baselineAvailableCount} Baseline · ${report.nonBaselineAvailableCount} non-Baseline active`;
  }

  if (gapsEl) {
    gapsEl.textContent = String(report.gapCount);
    gapsEl.className = report.gapCount > 0 ? 'kpi-value kpi-danger' : 'kpi-value kpi-ok';
  }
  if (gapsSubEl) {
    gapsSubEl.textContent = `${report.baselineGapCount} Baseline · ${report.nonBaselineGapCount} non-Baseline · ${report.coveredCount} covered`;
  }

  if (pctEl) pctEl.textContent = `${report.gapPct}%`;
  if (pctSubEl) {
    const delta = report.chromeReleaseDelta;
    pctSubEl.textContent = `${report.gapCount}/${report.availableCount} missed · ${delta.milestonesAfterCutoff} Chrome releases (${delta.featuresAfterCutoff} shipped features) after ${report.cutoffDate}`;
  }

  if (allowEl && allowSubEl) {
    if (state.allowlistProbe.pending) {
      allowEl.textContent = 'Probing...';
      allowEl.className = 'kpi-value kpi-small';
      allowSubEl.textContent = 'Comparing /probe/allowlist against /probe/control';
    } else if (state.allowlistProbe.enforced) {
      allowEl.textContent = 'ENFORCED (Verified)';
      allowEl.className = 'kpi-value kpi-small kpi-ok';
      allowSubEl.textContent = state.allowlistProbe.detail;
    } else {
      allowEl.textContent = 'NOT ENFORCED';
      allowEl.className = 'kpi-value kpi-small kpi-danger';
      allowSubEl.textContent = state.allowlistProbe.detail;
    }
  }
}

/**
 * @param {import('./lib/feature-catalog.js').ModelGapReport} report
 */
function renderControls(report) {
  const cutoffButtons = document.querySelectorAll('#cutoff-tabs [data-cutoff]');
  cutoffButtons.forEach((btn) => {
    const active = !state.selectedModelName && btn.getAttribute('data-cutoff') === state.cutoffDate;
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  const modelSelect = /** @type {HTMLSelectElement | null} */ (document.getElementById('published-model-select'));
  if (modelSelect) {
    modelSelect.value = state.selectedModelName || '';
  }

  const categoryButtons = document.querySelectorAll('#category-tabs [data-category]');
  categoryButtons.forEach((btn) => {
    const active = btn.getAttribute('data-category') === state.categoryFilter;
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  const summaryEl = document.getElementById('cutoff-summary');
  if (summaryEl) {
    const delta = report.chromeReleaseDelta;
    const rangeNote =
      delta.firstMilestoneAfter && delta.latestMilestone
        ? `Chrome ${delta.firstMilestoneAfter.m} (${delta.firstMilestoneAfter.date})–${delta.latestMilestone.m} (${delta.latestMilestone.date}): ${delta.featuresAfterCutoff} shipped entries in model-gap.json (updated ${DATASET_META.updated}).`
        : `No Chrome milestones in model-gap.json after ${report.cutoffDate}.`;

    const children = [
      `${report.cutoffMeta.summary} ${rangeNote}`
    ];
    if (report.cutoffMeta.card) {
      summaryEl.replaceChildren(
        document.createTextNode(`${children[0]} `),
        el('a', {
          text: 'Model card',
          attrs: {
            href: report.cutoffMeta.card,
            target: '_blank',
            rel: 'noopener noreferrer'
          }
        })
      );
    } else {
      summaryEl.textContent = children[0];
    }
  }

  const breakdownHost = document.getElementById('category-breakdown');
  if (breakdownHost) {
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
}

/**
 * @param {import('./lib/feature-catalog.js').ModelGapReport} report
 */
function renderMatrix(report) {
  const tbody = document.getElementById('matrix-tbody');
  const countNote = document.getElementById('matrix-count-note');
  if (countNote) {
    countNote.textContent = `Showing ${report.items.length} of ${report.totalCatalogCount} probed APIs (${report.filteredSummary.gapCount} blind spots in current view)`;
  }
  if (!tbody) return;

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

    const baselineTag =
      item.baseline === 'widely'
        ? el('span', { className: 'cat-tag', text: 'Baseline Widely' })
        : item.baseline === 'newly'
          ? el('span', { className: 'cat-tag', text: 'Baseline Newly' })
          : el('span', { className: 'cat-tag', text: 'Non-Baseline' });

    const capabilityCell = el(
      'td',
      {},
      el('span', { className: 'cap-name', text: item.name }),
      el(
        'div',
        { className: 'cap-meta' },
        el('span', { className: 'cat-tag', text: item.category }),
        baselineTag,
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
      ? el('span', { className: 'badge badge-covered', text: `Covered <= ${report.cutoffDate}` })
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

/**
 * Render the pasteable stale-code anti-pattern linter results against live browser probes.
 * @param {Record<string, import('./lib/feature-catalog.js').BrowserProbeResult>} browserResults
 */
function renderLinter(browserResults) {
  const summaryText = document.getElementById('linter-summary-text');
  const savingsPill = document.getElementById('linter-savings-pill');
  const listEl = document.getElementById('linter-findings-list');
  if (!listEl) return;

  const lintReport = lintStaleWebCode(state.linterSource, browserResults);

  if (summaryText) {
    if (lintReport.findingCount === 0) {
      summaryText.textContent = `Scanned ${lintReport.sourceBytes} B (~${Math.round(lintReport.sourceBytes / 4)} tokens) · No stale or deprecated anti-patterns matched.`;
    } else {
      const pctSaved =
        lintReport.sourceBytes > 0
          ? Math.min(99, Math.round((lintReport.estimatedSavedBytes / lintReport.sourceBytes) * 100))
          : 0;
      summaryText.textContent = `${lintReport.findingCount} findings (${lintReport.deprecatedCount} deprecated/removed, ${lintReport.workaroundCount} workarounds) · Delta: -${lintReport.estimatedSavedBytes} B / -${lintReport.estimatedSavedTokens} tokens (~${pctSaved}% of ${lintReport.sourceBytes} B snippet)`;
    }
  }

  if (savingsPill) {
    savingsPill.textContent =
      lintReport.findingCount > 0
        ? `-${lintReport.estimatedSavedBytes} B · -${lintReport.estimatedSavedTokens} tok (${lintReport.replaceableNowCount}/${lintReport.findingCount} active)`
        : '0 findings';
    savingsPill.className =
      lintReport.deprecatedCount > 0
        ? 'badge badge-gap'
        : lintReport.findingCount > 0
          ? 'badge badge-warn'
          : 'badge badge-covered';
  }

  if (lintReport.findings.length === 0) {
    listEl.replaceChildren(
      el('p', {
        className: 'lint-empty',
        text: 'Paste generated JS/HTML/CSS or choose one of the stale samples above to flag deprecated window.ai.*, LanguageModel systemPrompt, removed WebGPU calls, or legacy UI workarounds.'
      })
    );
    return;
  }

  const cards = lintReport.findings.map((finding) => {
    const badgeClass = finding.severity === 'error' ? 'badge badge-gap' : 'badge badge-warn';
    const cardClass = finding.severity === 'error' ? 'lint-card lint-card-error' : 'lint-card';

    return el(
      'article',
      { className: cardClass },
      el(
        'div',
        { className: 'lint-card-head' },
        el('span', { className: 'lint-card-title', text: `L${finding.line}: ${finding.title}` }),
        el('span', { className: badgeClass, text: finding.category })
      ),
      el('code', { className: 'lint-card-snippet', text: finding.snippet || finding.matchedText }),
      el('p', { className: 'lint-card-desc', text: finding.reason }),
      el('p', { className: 'lint-card-fix', text: `Replacement: ${finding.replacement}` }),
      el(
        'p',
        {
          className:
            finding.runtimeSupported === true
              ? 'lint-card-runtime lint-card-runtime-ok'
              : 'lint-card-runtime'
        },
        `${finding.runtimeNote} · est. delta -${finding.estimatedSavedBytes} B (~${Math.round(finding.estimatedSavedBytes / 4)} tok) · `,
        el('a', {
          text: 'Docs',
          attrs: { href: finding.mdnUrl, target: '_blank', rel: 'noopener noreferrer' }
        })
      )
    );
  });

  listEl.replaceChildren(...cards);
}

/**
 * @param {import('./lib/feature-catalog.js').ModelGapReport} report
 * @param {Record<string, import('./lib/feature-catalog.js').BrowserProbeResult>} browserResults
 */
function buildExportPayload(report, browserResults) {
  const lintSummary = lintStaleWebCode(state.linterSource, browserResults);
  return {
    schemaVersion: '2.0',
    generatedAt: new Date().toISOString(),
    datasetMeta: DATASET_META,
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
      selectedModel: state.selectedModelName,
      totalCatalogCount: report.totalCatalogCount,
      availableCount: report.availableCount,
      baselineAvailableCount: report.baselineAvailableCount,
      nonBaselineAvailableCount: report.nonBaselineAvailableCount,
      gapCount: report.gapCount,
      baselineGapCount: report.baselineGapCount,
      nonBaselineGapCount: report.nonBaselineGapCount,
      coveredCount: report.coveredCount,
      missingCount: report.missingCount,
      gapPct: report.gapPct,
      chromeReleaseDelta: report.chromeReleaseDelta,
      categoryBreakdown: report.categoryBreakdown
    },
    linterSummary: {
      findingCount: lintSummary.findingCount,
      deprecatedCount: lintSummary.deprecatedCount,
      workaroundCount: lintSummary.workaroundCount,
      replaceableNowCount: lintSummary.replaceableNowCount,
      estimatedSavedBytes: lintSummary.estimatedSavedBytes
    },
    capabilities: report.allItems.map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category,
      baseline: item.baseline,
      effectiveDate: item.effectiveDate,
      chromeMilestone: item.chromeMilestone,
      available: item.available,
      knownAtCutoff: item.knownAtCutoff,
      status: item.status,
      probeDetail: item.probeDetail
    }))
  };
}

/**
 * @param {import('./lib/feature-catalog.js').ModelGapReport} report
 * @param {Record<string, import('./lib/feature-catalog.js').BrowserProbeResult>} browserResults
 * @param {boolean} [forceJsonRefresh]
 */
function renderInspector(report, browserResults, forceJsonRefresh = false) {
  const selected =
    report.items.find((i) => i.id === state.selectedId) ||
    report.allItems.find((i) => i.id === state.selectedId) ||
    report.allItems[0];

  if (!selected) return;

  const titleEl = document.getElementById('diff-feature-title');
  const consEl = document.getElementById('diff-feature-consequence');
  const badge = document.getElementById('diff-status-badge');
  const specLink = document.getElementById('diff-spec-link');
  const staleLabel = document.getElementById('stale-cutoff-label');
  const nativeLabel = document.getElementById('native-probe-label');
  const staleView = document.getElementById('stale-code-view');
  const nativeView = document.getElementById('native-code-view');
  const wireView = document.getElementById('wire-log-view');
  const jsonView = document.getElementById('json-preview-view');
  const jsonDetails = /** @type {HTMLDetailsElement | null} */ (document.getElementById('json-preview-details'));

  if (titleEl) titleEl.textContent = selected.name;
  if (consEl) consEl.textContent = selected.gapConsequence;

  if (badge) {
    badge.className = statusBadgeClass(selected.statusKey);
    badge.textContent = selected.status;
  }

  if (specLink) {
    specLink.setAttribute('href', selected.mdnUrl);
    specLink.textContent = 'Spec / MDN Reference';
  }

  if (staleLabel) {
    staleLabel.textContent = selected.knownAtCutoff
      ? `Legacy workaround superseded at ${report.cutoffDate} cutoff`
      : `Workaround emitted at ${report.cutoffDate} cutoff`;
  }
  if (nativeLabel) nativeLabel.textContent = selected.probeSummary;

  if (staleView) highlightElement(staleView, selected.staleModelPattern, 'auto');
  if (nativeView) highlightElement(nativeView, selected.nativePattern, 'auto');

  const wireText =
    state.wireLog.length > 0 ? state.wireLog.join('\n\n') : 'Awaiting live HTTP wire telemetry...';
  if (wireView) highlightElement(wireView, wireText, 'wire');

  const jsonSignature = [
    report.cutoffDate,
    state.selectedModelName || '',
    report.availableCount,
    report.gapCount,
    state.allowlistProbe.pending,
    state.allowlistProbe.enforced,
    state.wireLog.length,
    Object.keys(state.asyncOverrides).length
  ].join('|');

  if (jsonView && (forceJsonRefresh || (jsonDetails?.open && jsonSignature !== state.lastJsonSignature))) {
    state.lastJsonSignature = jsonSignature;
    const exportPayload = buildExportPayload(report, browserResults);
    highlightElement(jsonView, JSON.stringify(exportPayload, null, 2), 'json');
  }
}

/**
 * Single-pass render: builds browserResults and computes the report ONCE per UI update.
 * @param {{ includeLinter?: boolean; forceJson?: boolean }} [options]
 */
function renderAll(options = {}) {
  const { includeLinter = true, forceJson = false } = options;
  const browserResults = buildCurrentBrowserResults();
  const report = computeModelGapReport({
    browserResults,
    cutoffDate: state.cutoffDate,
    modelName: state.selectedModelName,
    categoryFilter: state.categoryFilter,
    searchQuery: state.searchQuery
  });

  renderVerdictStrip(report);
  renderKpis(report);
  renderControls(report);
  renderMatrix(report);
  if (includeLinter) {
    renderLinter(browserResults);
  }
  renderInspector(report, browserResults, forceJson);
}

async function fetchServerCatalogMeta() {
  try {
    const res = await fetch('/api/catalog', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    state.serverMeta = data;
    const uaChip = document.getElementById('runtime-ua-chip');
    const ua = data.userAgentSummary;
    if (uaChip && ua) {
      const ver = ua.majorVersion ? ` ${ua.majorVersion}` : '';
      uaChip.textContent = `${ua.family}${ver} · ${ua.platform}`;
    }
    appendWireEntry('GET /api/catalog', [
      `HTTP ${res.status} OK · content-type: ${res.headers.get('content-type')}`,
      `Parsed UA: ${ua?.family ?? 'Unknown'} ${ua?.majorVersion ?? ''} (${ua?.platform ?? 'Unknown'})`,
      `Catalog entries: ${data.totalFeatures} · Published models: ${data.publishedModelsCount} · Chrome milestones: ${data.chromeMilestonesCount}`
    ]);
  } catch (err) {
    appendWireEntry('GET /api/catalog (error)', [String(err)]);
  }
}

async function inspectAllowlistHeaders() {
  try {
    const [allowRes, controlRes] = await Promise.all([
      fetch('/probe/allowlist', { method: 'HEAD', cache: 'no-store' }),
      fetch('/probe/control', { method: 'HEAD', cache: 'no-store' })
    ]);
    const headers = {
      status: allowRes.status,
      controlStatus: controlRes.status,
      connectionAllowlist: allowRes.headers.get('connection-allowlist'),
      controlConnectionAllowlist: controlRes.headers.get('connection-allowlist'),
      reportingEndpoints: allowRes.headers.get('reporting-endpoints'),
      contentSecurityPolicy: allowRes.headers.get('content-security-policy'),
      cacheControl: allowRes.headers.get('cache-control')
    };
    state.allowlistHeaders = headers;
    appendWireEntry('HEAD /probe/allowlist vs HEAD /probe/control (Edge HTTP Headers)', [
      `Allowlist HTTP ${allowRes.status} · connection-allowlist: ${headers.connectionAllowlist ?? '(missing)'}`,
      `Control   HTTP ${controlRes.status} · connection-allowlist: ${headers.controlConnectionAllowlist ?? '(none — control baseline)'}`,
      `reporting-endpoints: ${headers.reportingEndpoints ?? '(missing)'}`,
      `content-security-policy: ${headers.contentSecurityPolicy ?? '(missing)'}`
    ]);
  } catch (err) {
    appendWireEntry('HEAD /probe/allowlist header check failed', [String(err)]);
  }
}

/**
 * Run async capability refinements that can flip `available` to true or false.
 */
async function runAsyncCapabilityRefinements() {
  // 1. WebAuthn PRF: flip available based on getClientCapabilities()['extension:prf']
  try {
    if ('PublicKeyCredential' in window && typeof PublicKeyCredential.getClientCapabilities === 'function') {
      const caps = await PublicKeyCredential.getClientCapabilities();
      const prfValue = /** @type {Record<string, unknown>} */ (caps)?.['extension:prf'] ??
        /** @type {Record<string, unknown>} */ (caps)?.prf;
      if (typeof prfValue === 'boolean') {
        state.asyncOverrides['webauthn-prf'] = {
          available: prfValue,
          pending: false,
          detail: prfValue
            ? 'PublicKeyCredential.getClientCapabilities()["extension:prf"] === true'
            : 'PublicKeyCredential.getClientCapabilities()["extension:prf"] === false'
        };
      } else {
        state.asyncOverrides['webauthn-prf'] = {
          available: false,
          pending: false,
          detail: 'PublicKeyCredential.getClientCapabilities() omitted extension:prf'
        };
      }
    }
  } catch (err) {
    state.asyncOverrides['webauthn-prf'] = {
      available: false,
      pending: false,
      detail: `getClientCapabilities() error: ${err instanceof Error ? err.message : String(err)}`
    };
  }

  // 2. Built-in Summarizer: flip available to false when availability() === 'unavailable'
  try {
    const win = /** @type {any} */ (window);
    if ('Summarizer' in window && typeof win.Summarizer?.availability === 'function') {
      const avail = String(
        await win.Summarizer.availability({
          type: 'key-points',
          format: 'plain-text',
          length: 'medium'
        })
      );
      const active = avail !== 'unavailable';
      state.asyncOverrides['built-in-summarizer'] = {
        available: active,
        pending: false,
        detail: `window.Summarizer.availability() === "${avail}"`
      };
    }
  } catch (err) {
    state.asyncOverrides['built-in-summarizer'] = {
      available: false,
      pending: false,
      detail: `Summarizer.availability() rejected: ${err instanceof Error ? err.message : String(err)}`
    };
  }

  // 3. Built-in LanguageModel: flip available to false when availability() === 'unavailable'
  try {
    const win = /** @type {any} */ (window);
    if ('LanguageModel' in window && typeof win.LanguageModel?.availability === 'function') {
      const avail = String(await win.LanguageModel.availability());
      const active = avail !== 'unavailable';
      state.asyncOverrides['built-in-language-model'] = {
        available: active,
        pending: false,
        detail: `window.LanguageModel.availability() === "${avail}"`
      };
    }
  } catch (err) {
    state.asyncOverrides['built-in-language-model'] = {
      available: false,
      pending: false,
      detail: `LanguageModel.availability() rejected: ${err instanceof Error ? err.message : String(err)}`
    };
  }

  // 4. WebGPU: verify navigator.gpu.requestAdapter() returns an adapter
  try {
    const nav = /** @type {any} */ (navigator);
    if ('gpu' in navigator && typeof nav.gpu?.requestAdapter === 'function') {
      const adapter = await nav.gpu.requestAdapter();
      state.asyncOverrides['webgpu'] = {
        available: Boolean(adapter),
        pending: false,
        detail: adapter
          ? `navigator.gpu.requestAdapter() succeeded${adapter.info?.vendor ? ` (${adapter.info.vendor})` : ''}`
          : 'navigator.gpu present, but requestAdapter() returned null'
      };
    }
  } catch (err) {
    state.asyncOverrides['webgpu'] = {
      available: false,
      pending: false,
      detail: `navigator.gpu.requestAdapter() failed: ${err instanceof Error ? err.message : String(err)}`
    };
  }
}

/**
 * Evaluate the paired /probe/allowlist + /probe/control iframe responses.
 */
function finalizePairedAllowlistProbe() {
  const allow = pendingPairedResults.allowlist;
  const control = pendingPairedResults.control;
  if (!allow || !control) return;

  if (probeTimeoutId !== null) {
    clearTimeout(probeTimeoutId);
    probeTimeoutId = null;
  }

  const allowReached = Boolean(allow.reached);
  const controlReached = Boolean(control.reached);
  const reports = Array.isArray(allow.reports) ? allow.reports : [];

  let enforced = false;
  let detail = '';

  if (controlReached && !allowReached) {
    enforced = true;
    detail =
      reports.length > 0
        ? `Control reached HTTP 200 while /probe/allowlist blocked fetch and emitted ${reports.length} ReportingObserver report(s).`
        : 'Control iframe reached /api/probe-noop (HTTP 200) while /probe/allowlist blocked fetch before network response.';
  } else if (!controlReached && !allowReached) {
    enforced = false;
    detail =
      'Both /probe/control and /probe/allowlist failed to reach /api/probe-noop (offline or blocked) — cannot confirm Connection-Allowlist enforcement.';
  } else {
    enforced = false;
    detail =
      'Both /probe/control (HTTP 200) and /probe/allowlist (HTTP 200) reached /api/probe-noop; Connection-Allowlist: () was not enforced.';
  }

  state.allowlistProbe = {
    enforced,
    pending: false,
    detail,
    reports,
    allowlistResult: allow,
    controlResult: control
  };

  appendWireEntry('PAIRED IFRAME VERDICT (/probe/allowlist vs /probe/control)', [
    `runId: ${activeProbeRunId}`,
    `control frame reached /api/probe-noop: ${controlReached} (status: ${control.status ?? 'threw'})`,
    `allowlist frame reached /api/probe-noop: ${allowReached} (status: ${allow.status ?? 'threw'})`,
    `ReportingObserver connection-allowlist reports: ${reports.length}`,
    `verified enforcement: ${enforced}`,
    `detail: ${detail}`
  ]);

  renderAll({ includeLinter: true });
}

/**
 * Launch paired /probe/allowlist and /probe/control iframes.
 * @param {boolean} [renderImmediately]
 */
function triggerAllowlistIframeProbe(renderImmediately = false) {
  activeProbeRunId += 1;
  const runId = activeProbeRunId;
  pendingPairedResults = { allowlist: null, control: null };

  if (probeTimeoutId !== null) {
    clearTimeout(probeTimeoutId);
    probeTimeoutId = null;
  }

  state.allowlistProbe = {
    enforced: false,
    pending: true,
    detail: 'Running paired /probe/allowlist vs /probe/control iframe check...',
    reports: [],
    allowlistResult: null,
    controlResult: null
  };

  if (renderImmediately) {
    renderAll({ includeLinter: false });
  }

  const ts = Date.now();
  const allowFrame = /** @type {HTMLIFrameElement | null} */ (document.getElementById('allowlist-probe-frame'));
  const controlFrame = /** @type {HTMLIFrameElement | null} */ (document.getElementById('control-probe-frame'));

  if (allowFrame) {
    allowFrame.src = `/probe/allowlist?run=${runId}&t=${ts}`;
  }
  if (controlFrame) {
    controlFrame.src = `/probe/control?run=${runId}&t=${ts}`;
  }

  probeTimeoutId = window.setTimeout(() => {
    if (runId !== activeProbeRunId || !state.allowlistProbe.pending) return;
    state.allowlistProbe = {
      enforced: false,
      pending: false,
      detail: 'Paired iframe probe timed out waiting for /probe/allowlist and /probe/control postMessages.',
      reports: [],
      allowlistResult: pendingPairedResults.allowlist,
      controlResult: pendingPairedResults.control
    };
    appendWireEntry('Paired iframe probe timeout', [state.allowlistProbe.detail]);
    renderAll({ includeLinter: false });
  }, 3500);
}

async function runReprobeSequence() {
  triggerAllowlistIframeProbe(true);
  await Promise.allSettled([inspectAllowlistHeaders(), runAsyncCapabilityRefinements()]);
  renderAll({ includeLinter: true });
}

/**
 * @param {string} id
 */
function scrollToSection(id) {
  const elSection = document.getElementById(id);
  if (!elSection) return;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  elSection.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
}

function wireEvents() {
  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin) return;
    const data = event.data;
    if (!data || data.type !== 'ALLOWLIST_PROBE_RESULT') return;
    if (String(data.runId) !== String(activeProbeRunId)) return;

    const allowFrame = /** @type {HTMLIFrameElement | null} */ (document.getElementById('allowlist-probe-frame'));
    const controlFrame = /** @type {HTMLIFrameElement | null} */ (document.getElementById('control-probe-frame'));
    const fromAllow = Boolean(allowFrame && event.source === allowFrame.contentWindow);
    const fromControl = Boolean(controlFrame && event.source === controlFrame.contentWindow);
    if (!fromAllow && !fromControl) return;

    if (fromAllow && data.probeKind === 'allowlist') {
      pendingPairedResults.allowlist = data;
    } else if (fromControl && data.probeKind === 'control') {
      pendingPairedResults.control = data;
    }

    finalizePairedAllowlistProbe();
  });

  const cutoffTabs = document.getElementById('cutoff-tabs');
  cutoffTabs?.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target.closest('[data-cutoff]') : null;
    const cutoff = target?.getAttribute('data-cutoff');
    if (!cutoff) return;
    state.selectedModelName = null;
    state.cutoffDate = cutoff;
    renderAll({ includeLinter: false });
  });

  const modelSelect = /** @type {HTMLSelectElement | null} */ (document.getElementById('published-model-select'));
  modelSelect?.addEventListener('change', () => {
    const selectedName = modelSelect.value;
    if (!selectedName) {
      state.selectedModelName = null;
      state.cutoffDate = '2024-06';
    } else {
      const model = PUBLISHED_MODELS.find((m) => m.model === selectedName);
      if (model) {
        state.selectedModelName = model.model;
        state.cutoffDate = model.cutoff;
      }
    }
    renderAll({ includeLinter: false });
  });

  const categoryTabs = document.getElementById('category-tabs');
  categoryTabs?.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target.closest('[data-category]') : null;
    const category = target?.getAttribute('data-category');
    if (!category) return;
    state.categoryFilter = category;
    renderAll({ includeLinter: false });
  });

  const searchInput = /** @type {HTMLInputElement | null} */ (document.getElementById('feature-search'));
  searchInput?.addEventListener('input', () => {
    state.searchQuery = searchInput.value;
    renderAll({ includeLinter: false });
  });

  const matrixTbody = document.getElementById('matrix-tbody');
  matrixTbody?.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target.closest('[data-inspect-id]') : null;
    const id = target?.getAttribute('data-inspect-id');
    if (!id) return;
    state.selectedId = id;
    renderAll({ includeLinter: false });
    scrollToSection('inspector-section');
  });

  const linterTextarea = /** @type {HTMLTextAreaElement | null} */ (document.getElementById('linter-textarea'));
  if (linterTextarea) {
    linterTextarea.value = state.linterSource;
    linterTextarea.addEventListener('input', () => {
      state.linterSource = linterTextarea.value;
      renderLinter(buildCurrentBrowserResults());
    });
  }

  document.querySelectorAll('.sample-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-sample');
      if (!key || !(key in LINTER_SAMPLES)) return;
      const sample = LINTER_SAMPLES[/** @type {keyof typeof LINTER_SAMPLES} */ (key)];
      state.linterSource = sample.code;
      if (linterTextarea) linterTextarea.value = sample.code;
      renderLinter(buildCurrentBrowserResults());
    });
  });

  document.getElementById('linter-clear-btn')?.addEventListener('click', () => {
    state.linterSource = '';
    if (linterTextarea) linterTextarea.value = '';
    renderLinter(buildCurrentBrowserResults());
  });

  const jsonDetails = /** @type {HTMLDetailsElement | null} */ (document.getElementById('json-preview-details'));
  jsonDetails?.addEventListener('toggle', () => {
    if (jsonDetails.open) {
      renderAll({ includeLinter: false, forceJson: true });
    }
  });

  // Step 1: Live <button commandfor="native-command-dialog" command="show-modal"> <dialog closedby="any"> test
  const nativeDialog = /** @type {HTMLDialogElement | null} */ (document.getElementById('native-command-dialog'));
  const nativeDialogStatus = document.getElementById('native-dialog-status');
  const nativeDialogBadge = document.getElementById('native-dialog-badge');
  const commandForSupported =
    typeof HTMLButtonElement !== 'undefined' && 'commandForElement' in HTMLButtonElement.prototype;
  const closedBySupported =
    typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype;

  /** @param {boolean} openedViaNativeCommand */
  const updateNativeDialogStatus = (openedViaNativeCommand) => {
    if (nativeDialogBadge) {
      nativeDialogBadge.textContent = openedViaNativeCommand
        ? 'Opened Declaratively (Zero JS Click)'
        : 'Opened via JS Fallback';
      nativeDialogBadge.className = openedViaNativeCommand ? 'badge badge-covered' : 'badge badge-warn';
    }
    if (nativeDialogStatus) {
      nativeDialogStatus.textContent = openedViaNativeCommand
        ? `Native HTML Invoker Commands fired ("command" event handled without JS showModal()). closedBy="any" support: ${closedBySupported}.`
        : `This browser lacks HTMLButtonElement.prototype.commandForElement (${commandForSupported}), so a JS fallback called dialog.showModal(). closedBy="any" support: ${closedBySupported}.`;
    }
  };

  nativeDialog?.addEventListener('command', () => {
    updateNativeDialogStatus(true);
    appendWireEntry('LIVE DOM PROBE: <button commandfor> command event', [
      'command="show-modal" dispatched natively on #native-command-dialog',
      `HTMLDialogElement.prototype.closedBy: ${closedBySupported}`
    ]);
  });

  document.getElementById('try-commandfor-btn')?.addEventListener('click', () => {
    if (!nativeDialog) return;
    if (!commandForSupported && !nativeDialog.open) {
      updateNativeDialogStatus(false);
      nativeDialog.showModal();
    } else if (commandForSupported) {
      // Wait a microtask in case the native command event fired cleanly
      queueMicrotask(() => {
        if (nativeDialog.open) {
          updateNativeDialogStatus(true);
        }
      });
    }
  });

  document.getElementById('native-dialog-close-btn')?.addEventListener('click', () => {
    if (!commandForSupported && nativeDialog?.open) {
      nativeDialog.close();
    }
  });

  // Step 2: Toggle between earliest (DeepSeek V3 2024-07-31) and latest (Claude Opus 5.5 2026-06-30) published models
  document.getElementById('try-model-toggle-btn')?.addEventListener('click', () => {
    const earliest = PUBLISHED_MODELS.find((m) => m.model === 'DeepSeek V3') || PUBLISHED_MODELS[0];
    const latest = PUBLISHED_MODELS.find((m) => m.model === 'Claude Opus 5.5') || PUBLISHED_MODELS[PUBLISHED_MODELS.length - 1];
    const nextModel = state.selectedModelName === earliest?.model ? latest : earliest;
    if (nextModel) {
      state.selectedModelName = nextModel.model;
      state.cutoffDate = nextModel.cutoff;
    }
    state.categoryFilter = 'All';
    state.searchQuery = '';
    if (searchInput) searchInput.value = '';
    renderAll({ includeLinter: false });
  });

  // Step 3: Run live stale-code lint on Prompt API + WebGPU sample and jump to byte/token delta results
  document.getElementById('try-lint-btn')?.addEventListener('click', () => {
    const sample = LINTER_SAMPLES['prompt-webgpu'];
    state.linterSource = sample.code;
    if (linterTextarea) linterTextarea.value = sample.code;
    renderLinter(buildCurrentBrowserResults());
    scrollToSection('linter-section');
  });

  document.getElementById('reprobe-btn')?.addEventListener('click', () => {
    void runReprobeSequence();
  });

  document.getElementById('export-btn')?.addEventListener('click', () => {
    const browserResults = buildCurrentBrowserResults();
    const report = computeModelGapReport({
      browserResults,
      cutoffDate: state.cutoffDate,
      modelName: state.selectedModelName
    });
    const payload = buildExportPayload(report, browserResults);
    const jsonText = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `model-gap-report-${state.cutoffDate}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);

    appendWireEntry(`Exported model-gap-report-${state.cutoffDate}.json`, [
      `availableCount: ${report.availableCount}, gapCount: ${report.gapCount}, gapPct: ${report.gapPct}%`
    ]);
    renderAll({ includeLinter: false, forceJson: true });
  });
}

function highlightStaticCodeBlocks() {
  document.querySelectorAll('.blueprint-code code').forEach((codeEl) => {
    if (codeEl instanceof HTMLElement) {
      highlightElement(codeEl);
    }
  });
}

async function init() {
  setupEmbedBridge();
  populateModelSelector();
  highlightStaticCodeBlocks();
  wireEvents();

  // Single initial render before async boot tasks settle
  renderAll({ includeLinter: true });

  // Launch paired iframe probes without triggering an extra sync render, and coalesce boot fetches
  triggerAllowlistIframeProbe(false);
  await Promise.allSettled([
    fetchServerCatalogMeta(),
    inspectAllowlistHeaders(),
    runAsyncCapabilityRefinements()
  ]);

  // Single coalesced post-boot render
  renderAll({ includeLinter: true });
}

void init();
