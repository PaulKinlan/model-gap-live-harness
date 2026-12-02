// Probe runner executed inside /probe/allowlist and /probe/control iframes.
// Reads runId and probe kind from dataset attributes set on <body data-probe-kind data-run-id>.

/**
 * @typedef {{ type: string; url: string; body: { url: string | null; disposition: string | null; connection: string | null } | null }} AllowlistReportItem
 */

(async () => {
  const bodyEl = document.body;
  const statusEl = document.getElementById('probe-status');
  const probeKind = bodyEl?.dataset.probeKind === 'control' ? 'control' : 'allowlist';
  const runId = bodyEl?.dataset.runId || '0';
  /** @type {AllowlistReportItem[]} */
  const reports = [];
  /** @type {any} */
  let observer = null;

  /**
   * @param {any} entry
   */
  const pushEntry = (entry) => {
    if (!entry || entry.type !== 'connection-allowlist') return;
    reports.push({
      type: String(entry.type),
      url: String(entry.url || ''),
      body: entry.body
        ? {
            url: entry.body.url ?? null,
            disposition: entry.body.disposition ?? null,
            connection: entry.body.connection ?? null
          }
        : null
    });
  };

  if (probeKind === 'allowlist') {
    try {
      if ('ReportingObserver' in window) {
        const RO = /** @type {any} */ (window).ReportingObserver;
        observer = new RO(
          /** @param {any[]} entries */ (entries) => {
            for (const entry of entries) {
              pushEntry(entry);
            }
          },
          { types: ['connection-allowlist'], buffered: true }
        );
        observer.observe();
      }
    } catch {
      // ReportingObserver unsupported or rejects connection-allowlist type
    }
  }

  /**
   * @param {Record<string, unknown>} payload
   */
  const emitResult = (payload) => {
    if (statusEl) {
      statusEl.textContent = JSON.stringify(payload, null, 2);
    }
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(payload, window.location.origin);
      }
    } catch {
      // Ignore parent messaging restriction
    }
  };

  const flushReports = async () => {
    if (!observer) return;
    await new Promise((resolve) => window.setTimeout(resolve, 80));
    try {
      const taken = observer.takeRecords?.() ?? [];
      for (const entry of taken) {
        pushEntry(entry);
      }
    } catch {
      // Ignore takeRecords error
    }
  };

  const noopUrl = `/api/probe-noop?kind=${encodeURIComponent(probeKind)}&run=${encodeURIComponent(runId)}`;

  try {
    const res = await fetch(noopUrl, { cache: 'no-store' });
    const body = await res.json().catch(() => null);
    await flushReports();
    emitResult({
      type: 'ALLOWLIST_PROBE_RESULT',
      probeKind,
      runId,
      blocked: false,
      enforced: false,
      status: res.status,
      reached: Boolean(body && body.reached),
      reports,
      detail:
        probeKind === 'control'
          ? `Control fetch reached GET /api/probe-noop (HTTP ${res.status}); same-origin network path is healthy.`
          : `GET /api/probe-noop returned HTTP ${res.status}; browser did not enforce Connection-Allowlist: ().`,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    await flushReports();
    const message =
      err && typeof err === 'object' && 'message' in err ? String(err.message) : String(err);
    emitResult({
      type: 'ALLOWLIST_PROBE_RESULT',
      probeKind,
      runId,
      blocked: true,
      enforced: probeKind === 'allowlist',
      status: 0,
      reached: false,
      error: message,
      reports,
      detail:
        probeKind === 'control'
          ? `Control fetch failed before response (${message}); network may be offline or blocked.`
          : reports.length > 0
            ? 'Connection blocked before network egress and reported via ReportingObserver (connection-allowlist).'
            : 'fetch(/api/probe-noop) rejected before network response under Connection-Allowlist: ().',
      timestamp: new Date().toISOString()
    });
  }
})();
