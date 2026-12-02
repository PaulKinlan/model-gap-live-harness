import { MODEL_GAP_DATASET } from './model-gap-data.js';

export const DATASET_META = {
  updated: MODEL_GAP_DATASET.updated,
  cutoffBasis: MODEL_GAP_DATASET.cutoffBasis,
  note: MODEL_GAP_DATASET.note,
  modelCount: MODEL_GAP_DATASET.models.length,
  milestoneCount: MODEL_GAP_DATASET.chromeMilestones.length
};

export const PUBLISHED_MODELS = [...MODEL_GAP_DATASET.models].sort((a, b) =>
  a.cutoff.localeCompare(b.cutoff) || a.vendor.localeCompare(b.vendor) || a.model.localeCompare(b.model)
);

export const CHROME_MILESTONES = MODEL_GAP_DATASET.chromeMilestones;

export const CUTOFF_DATES = ['2024-06', '2025-03', '2025-11', '2026-06'];

/** @type {Record<string, { id: string; label: string; summary: string }>} */
export const CUTOFF_METADATA = {
  '2024-06': {
    id: '2024-06',
    label: '2024-06 Cutoff',
    summary: 'Mid-2024 training snapshot (pre-DeepSeek V3 / Llama 4). Misses late-2024 Baseline CSS, 2025 Invoker/AI APIs, and 2026 egress specs.'
  },
  '2025-03': {
    id: '2025-03',
    label: '2025-03 Cutoff',
    summary: 'Early-2025 snapshot (just after Gemini 3 Pro). Covers Anchor Positioning syntax & @starting-style; misses Invoker Commands, Summarizer, & 2026 specs.'
  },
  '2025-11': {
    id: '2025-11',
    label: '2025-11 Cutoff',
    summary: 'Late-2025 snapshot (between GPT-5.2 and GPT-5.5). Covers URLPattern, View Transitions, WebGPU, & Summarizer; misses 2026 Prompt API & Connection-Allowlist.'
  },
  '2026-06': {
    id: '2026-06',
    label: '2026-06 Cutoff',
    summary: 'Mid-2026 frontier snapshot (Claude 5.5 / GPT-6.1 Terra). Covers Chrome 148 Prompt API; still misses post-June-2026 releases such as Chrome 152 Connection-Allowlist.'
  }
};

export const CATEGORIES = ['All', 'HTML / CSS', 'Agent & Security', 'Compute & AI'];

const ISO_MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const ISO_DATE_RE = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/**
 * Convert a validated YYYY-MM or YYYY-MM-DD cutoff string into a comparable YYYY-MM-DD ceiling.
 * @param {string} cutoffDate
 * @returns {string}
 */
export function cutoffToComparisonDate(cutoffDate) {
  if (ISO_DATE_RE.test(cutoffDate)) {
    return cutoffDate;
  }
  const monthMatch = cutoffDate.match(ISO_MONTH_RE);
  if (monthMatch) {
    const year = Number(monthMatch[1]);
    const month = Number(monthMatch[2]);
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return `${monthMatch[1]}-${monthMatch[2]}-${String(lastDay).padStart(2, '0')}`;
  }
  throw new RangeError(
    `Unsupported cutoffDate "${cutoffDate}". Expected YYYY-MM or YYYY-MM-DD (e.g. ${CUTOFF_DATES.join(', ')}).`
  );
}

/**
 * Normalize and validate a cutoff string.
 * @param {string | undefined | null} cutoffDate
 * @returns {string}
 */
function normalizeCutoff(cutoffDate) {
  if (!cutoffDate) return CUTOFF_DATES[0];
  const trimmed = String(cutoffDate).trim();
  // Validate format via cutoffToComparisonDate
  cutoffToComparisonDate(trimmed);
  return trimmed;
}

/**
 * Compute whether a feature's effective coverage date falls on or before a cutoff date.
 * Rule: Baseline features use their Baseline cross-engine date; non-Baseline features use their first stable ship date
 * (or finalized syntax milestone date cross-referenced with model-gap.json).
 * @param {string} effectiveDate
 * @param {string} cutoffDate
 * @returns {boolean}
 */
export function isCoveredAtCutoff(effectiveDate, cutoffDate) {
  return effectiveDate <= cutoffToComparisonDate(cutoffDate);
}

/**
 * Build cutoffSupport record for all 4 standard preset dates directly from effectiveDate.
 * @param {string} effectiveDate
 * @returns {{ '2024-06': boolean; '2025-03': boolean; '2025-11': boolean; '2026-06': boolean }}
 */
function derivePresetSupport(effectiveDate) {
  return {
    '2024-06': isCoveredAtCutoff(effectiveDate, '2024-06'),
    '2025-03': isCoveredAtCutoff(effectiveDate, '2025-03'),
    '2025-11': isCoveredAtCutoff(effectiveDate, '2025-11'),
    '2026-06': isCoveredAtCutoff(effectiveDate, '2026-06')
  };
}

/**
 * @typedef {'widely' | 'newly' | false} BaselineStatus
 */

/**
 * @typedef {{
 *   id: string;
 *   name: string;
 *   category: 'HTML / CSS' | 'Agent & Security' | 'Compute & AI';
 *   baseline: BaselineStatus;
 *   shipDate: string;
 *   baselineDate: string | null;
 *   effectiveDate: string;
 *   chromeMilestone: number | null;
 *   chromeFeatureSlug: string | null;
 *   baselineOrShipDate: string;
 *   probeSummary: string;
 *   mdnUrl: string;
 *   cutoffSupport: Readonly<Record<'2024-06' | '2025-03' | '2025-11' | '2026-06', boolean>>;
 *   gapConsequence: string;
 *   staleModelPattern: string;
 *   nativePattern: string;
 * }} FeatureCatalogEntry
 */

/**
 * @param {{
 *   id: string;
 *   name: string;
 *   category: 'HTML / CSS' | 'Agent & Security' | 'Compute & AI';
 *   baseline: BaselineStatus;
 *   shipDate: string;
 *   baselineDate: string | null;
 *   chromeMilestone: number | null;
 *   chromeFeatureSlug: string | null;
 *   baselineOrShipDate: string;
 *   probeSummary: string;
 *   mdnUrl: string;
 *   gapConsequence: string;
 *   staleModelPattern: string;
 *   nativePattern: string;
 * }} raw
 * @returns {FeatureCatalogEntry}
 */
function defineFeature(raw) {
  const effectiveDate = raw.baselineDate ?? raw.shipDate;
  return {
    ...raw,
    effectiveDate,
    cutoffSupport: derivePresetSupport(effectiveDate)
  };
}

/** @type {readonly FeatureCatalogEntry[]} */
export const FEATURE_CATALOG = [
  defineFeature({
    id: 'invoker-commands',
    name: 'Invoker Commands (commandfor / command)',
    category: 'HTML / CSS',
    baseline: 'newly',
    shipDate: '2025-04-01',
    baselineDate: '2025-12-12',
    chromeMilestone: 135,
    chromeFeatureSlug: 'invoker-commands-the-command-and-commandfor-attributes',
    baselineOrShipDate: 'Chrome 135 (Apr 2025) · Baseline 2025-12',
    probeSummary: "'commandForElement' in HTMLButtonElement.prototype",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Invoker_Commands_API',
    gapConsequence:
      'Models trained before late 2025 emit manual querySelector click listeners and aria-expanded bookkeeping instead of declarative HTML attributes.',
    staleModelPattern: `const btn = document.querySelector('#open-btn');
const dialog = document.querySelector('#confirm-dialog');
btn.addEventListener('click', () => {
  dialog.showModal();
  btn.setAttribute('aria-expanded', 'true');
});`,
    nativePattern: `<button commandfor="confirm-dialog" command="show-modal">
  Open Confirmation
</button>
<dialog id="confirm-dialog">
  <button commandfor="confirm-dialog" command="close">Cancel</button>
</dialog>`
  }),
  defineFeature({
    id: 'popover-api',
    name: 'Native Popover Attribute',
    category: 'HTML / CSS',
    baseline: 'newly',
    shipDate: '2023-05-30',
    baselineDate: '2024-04-16',
    chromeMilestone: null,
    chromeFeatureSlug: null,
    baselineOrShipDate: 'Baseline 2024-04 (Chrome 114 / Firefox 125 / Safari 17)',
    probeSummary: "'popover' in HTMLElement.prototype",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Popover_API',
    gapConsequence:
      'Baseline since April 2024; older patterns rely on custom portal containers, z-index stacks, and document click-outside listeners.',
    staleModelPattern: `document.addEventListener('click', (e) => {
  if (!menu.contains(e.target) && e.target !== trigger) {
    menu.classList.remove('is-open');
  }
});`,
    nativePattern: `<button popovertarget="info-flyout">Details</button>
<div id="info-flyout" popover>
  Promoted to top layer with native light-dismiss.
</div>`
  }),
  defineFeature({
    id: 'css-anchor-positioning',
    name: 'CSS Anchor Positioning (anchor-name / position-area)',
    category: 'HTML / CSS',
    baseline: false,
    shipDate: '2024-09-17',
    baselineDate: null,
    chromeMilestone: 129,
    chromeFeatureSlug: 'rename-inset-area-to-position-area',
    baselineOrShipDate: 'Chrome 125/129 (Sep 2024 final syntax) · Safari 26',
    probeSummary: "CSS.supports('anchor-name: --a')",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_anchor_positioning',
    gapConsequence:
      'Older cutoffs pull in Floating UI, scroll/resize observers, or pre-M129 renamed properties (inset-area / position-try-options).',
    staleModelPattern: `function placeTooltip(anchor, tip) {
  const rect = anchor.getBoundingClientRect();
  tip.style.top = \`\${rect.bottom + window.scrollY + 8}px\`;
  tip.style.left = \`\${rect.left + window.scrollX}px\`;
}
window.addEventListener('scroll', () => placeTooltip(btn, tip));`,
    nativePattern: `.trigger { anchor-name: --menu-btn; }
.flyout {
  position: fixed;
  position-anchor: --menu-btn;
  position-area: block-end span-inline-end;
  position-try-fallbacks: flip-block, flip-inline;
}`
  }),
  defineFeature({
    id: 'exclusive-details-accordion',
    name: 'Exclusive <details name="..."> Accordion',
    category: 'HTML / CSS',
    baseline: 'newly',
    shipDate: '2023-12-05',
    baselineDate: '2024-09-03',
    chromeMilestone: null,
    chromeFeatureSlug: null,
    baselineOrShipDate: 'Baseline 2024-09 (Chrome 120 / Firefox 130 / Safari 17.2)',
    probeSummary: "'name' in HTMLDetailsElement.prototype",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/HTML/Element/details#name',
    gapConsequence:
      'Cutoffs prior to Baseline 2024-09 emit toggle event loops to close sibling <details> panels manually.',
    staleModelPattern: `const panels = document.querySelectorAll('details.accordion');
panels.forEach((panel) => {
  panel.addEventListener('toggle', () => {
    if (panel.open) {
      panels.forEach((other) => other !== panel && (other.open = false));
    }
  });
});`,
    nativePattern: `<details name="inspector" open>
  <summary>Section 1</summary>
  <p>Mutually exclusive with zero JavaScript.</p>
</details>
<details name="inspector">
  <summary>Section 2</summary>
  <p>Opening this panel automatically closes Section 1.</p>
</details>`
  }),
  defineFeature({
    id: 'declarative-shadow-dom',
    name: 'Declarative Shadow DOM (shadowrootmode)',
    category: 'HTML / CSS',
    baseline: 'newly',
    shipDate: '2023-03-07',
    baselineDate: '2024-02-20',
    chromeMilestone: null,
    chromeFeatureSlug: null,
    baselineOrShipDate: 'Baseline 2024-02 (Chrome 111 / Firefox 123 / Safari 16.4)',
    probeSummary: "'shadowRootMode' in HTMLTemplateElement.prototype",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Web_components/Using_shadow_DOM#declarative_shadow_dom',
    gapConsequence: 'Avoids FOUC and imperative attachShadow() calls during SSR hydration.',
    staleModelPattern: `class CardEl extends HTMLElement {
  connectedCallback() {
    const shadow = this.attachShadow({ mode: 'open' });
    shadow.textContent = 'Client-only shadow root';
  }
}`,
    nativePattern: `<card-el>
  <template shadowrootmode="open">
    <style>:host { display: block; }</style>
    <slot></slot>
  </template>
</card-el>`
  }),
  defineFeature({
    id: 'css-has',
    name: 'CSS :has() Relational Selector',
    category: 'HTML / CSS',
    baseline: 'widely',
    shipDate: '2022-08-30',
    baselineDate: '2023-12-19',
    chromeMilestone: null,
    chromeFeatureSlug: null,
    baselineOrShipDate: 'Baseline 2023-12 (Widely Available)',
    probeSummary: "CSS.supports('selector(:has(*))')",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/CSS/:has',
    gapConsequence: 'Replaces parent-class toggling scripts and MutationObservers with pure CSS state matching.',
    staleModelPattern: `document.querySelectorAll('.field input').forEach((input) => {
  input.addEventListener('invalid', () => {
    input.closest('.field').classList.add('has-error');
  });
});`,
    nativePattern: `.field:has(:user-invalid) {
  border-color: var(--danger);
}`
  }),
  defineFeature({
    id: 'css-starting-style',
    name: 'CSS @starting-style Entry Transitions',
    category: 'HTML / CSS',
    baseline: 'newly',
    shipDate: '2023-09-12',
    baselineDate: '2024-08-06',
    chromeMilestone: null,
    chromeFeatureSlug: null,
    baselineOrShipDate: 'Baseline 2024-08 (Chrome 117 / Firefox 129 / Safari 17.5)',
    probeSummary: "'CSSStartingStyleRule' in globalThis",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/CSS/@starting-style',
    gapConsequence:
      'Pre-Aug-2024 cutoffs force double requestAnimationFrame() hacks or forced layout reflows before adding an animation class.',
    staleModelPattern: `dialog.showModal();
requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    dialog.classList.add('is-visible');
  });
});`,
    nativePattern: `dialog[open] {
  opacity: 1;
  transition: opacity 0.2s ease, display 0.2s allow-discrete;
}
@starting-style {
  dialog[open] { opacity: 0; }
}`
  }),
  defineFeature({
    id: 'css-container-queries',
    name: 'CSS Container Queries (@container)',
    category: 'HTML / CSS',
    baseline: 'widely',
    shipDate: '2022-08-30',
    baselineDate: '2023-02-14',
    chromeMilestone: null,
    chromeFeatureSlug: null,
    baselineOrShipDate: 'Baseline 2023-02 (Widely Available)',
    probeSummary: "CSS.supports('container-type: inline-size')",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_containment/Container_queries',
    gapConsequence: 'Eliminates ResizeObserver width-class scripts for self-adapting card and grid components.',
    staleModelPattern: `new ResizeObserver(([entry]) => {
  entry.target.classList.toggle('compact', entry.contentRect.width < 420);
}).observe(card);`,
    nativePattern: `.card-host { container: card / inline-size; }
@container card (inline-size >= 420px) {
  .card-body { display: grid; grid-template-columns: 1fr 2fr; }
}`
  }),
  defineFeature({
    id: 'dialog-closedby',
    name: '<dialog closedby="any"> Light-Dismiss Modals',
    category: 'HTML / CSS',
    baseline: false,
    shipDate: '2025-03-04',
    baselineDate: null,
    chromeMilestone: 134,
    chromeFeatureSlug: 'dialog-light-dismiss',
    baselineOrShipDate: 'Chrome 134 (Mar 2025) · Firefox 141',
    probeSummary: "'closedBy' in HTMLDialogElement.prototype",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/HTML/Element/dialog#closedby',
    gapConsequence:
      'Pre-2025 cutoffs emit backdrop coordinate click handlers checking rect bounds to close modals on outside clicks.',
    staleModelPattern: `dialog.addEventListener('click', (event) => {
  const rect = dialog.getBoundingClientRect();
  const inside = event.clientX >= rect.left && event.clientX <= rect.right &&
                 event.clientY >= rect.top && event.clientY <= rect.bottom;
  if (!inside) dialog.close();
});`,
    nativePattern: `<dialog id="modal" closedby="any">
  <p>Closes on Escape or backdrop click natively.</p>
</dialog>`
  }),
  defineFeature({
    id: 'view-transitions',
    name: 'Same-Document View Transitions',
    category: 'HTML / CSS',
    baseline: 'newly',
    shipDate: '2023-03-07',
    baselineDate: '2025-10-14',
    chromeMilestone: null,
    chromeFeatureSlug: null,
    baselineOrShipDate: 'Baseline 2025-10 (Chrome 111 / Safari 18 / Firefox 144)',
    probeSummary: "'startViewTransition' in document",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Document/startViewTransition',
    gapConsequence:
      'Older cutoffs write imperative FLIP (First-Last-Invert-Play) bounding-box scripts for DOM state transitions.',
    staleModelPattern: `const first = card.getBoundingClientRect();
updateDomState();
const last = card.getBoundingClientRect();
card.animate([{ transform: \`translate(\${first.left - last.left}px, 0)\` }, { transform: 'none' }], 220);`,
    nativePattern: `if (document.startViewTransition) {
  document.startViewTransition(() => updateDomState());
} else {
  updateDomState();
}`
  }),
  defineFeature({
    id: 'connection-allowlist',
    name: 'Connection-Allowlist HTTP Egress Firewall',
    category: 'Agent & Security',
    baseline: false,
    shipDate: '2026-08-25',
    baselineDate: null,
    chromeMilestone: 152,
    chromeFeatureSlug: 'connection-allowlists',
    baselineOrShipDate: 'Chrome 152 (Aug 2026)',
    probeSummary: 'Paired iframe probe: /probe/allowlist vs /probe/control',
    mdnUrl: 'https://chromestatus.com/feature/5175745573945344',
    gapConsequence:
      'Pre-Aug-2026 cutoffs approximate egress lockdown via partial CSP connect-src + monkey-patched window.fetch/XMLHttpRequest, missing WebRTC, DNS prefetch, and navigations.',
    staleModelPattern: `const nativeFetch = window.fetch;
window.fetch = (input, init) => {
  const url = new URL(String(input), location.origin);
  if (url.origin !== location.origin) throw new Error('Blocked');
  return nativeFetch(input, init);
};`,
    nativePattern: `HTTP/1.1 200 OK
Connection-Allowlist: ("https://api.example.com/*"); report-to=egress
Reporting-Endpoints: egress="https://logs.example.com/reports"`
  }),
  defineFeature({
    id: 'reporting-observer',
    name: 'ReportingObserver Runtime Policy Telemetry',
    category: 'Agent & Security',
    baseline: false,
    shipDate: '2018-09-04',
    baselineDate: null,
    chromeMilestone: null,
    chromeFeatureSlug: null,
    baselineOrShipDate: 'Chrome 69 / Edge 79 (Sep 2018)',
    probeSummary: "'ReportingObserver' in globalThis",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/ReportingObserver',
    gapConsequence:
      'Without ReportingObserver, client telemetry polls window.onerror and misses structured policy violation reports.',
    staleModelPattern: `window.addEventListener('securitypolicyviolation', (e) => {
  navigator.sendBeacon('/csp-log', JSON.stringify({ uri: e.blockedURI }));
});`,
    nativePattern: `const observer = new ReportingObserver((reports) => {
  for (const r of reports) sendTelemetry(r.type, r.body);
}, { types: ['connection-allowlist', 'csp-violation'], buffered: true });
observer.observe();`
  }),
  defineFeature({
    id: 'url-pattern',
    name: 'URLPattern Native Route Matcher',
    category: 'Agent & Security',
    baseline: 'newly',
    shipDate: '2021-10-19',
    baselineDate: '2025-09-15',
    chromeMilestone: null,
    chromeFeatureSlug: null,
    baselineOrShipDate: 'Baseline 2025-09 (Chrome 95 / Firefox 142 / Safari 26)',
    probeSummary: "'URLPattern' in globalThis",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/URLPattern',
    gapConsequence:
      'Pre-Baseline-2025-09 cutoffs bundle path-to-regexp or custom regex routing tables for edge Workers and SPAs.',
    staleModelPattern: `const match = pathname.match(/^\\/users\\/([^/]+)\\/posts\\/(\\d+)$/);
if (match) {
  const [, userId, postId] = match;
  handlePost(userId, postId);
}`,
    nativePattern: `const route = new URLPattern({ pathname: '/users/:userId/posts/:postId' });
const result = route.exec(request.url);
if (result) handlePost(result.pathname.groups);`
  }),
  defineFeature({
    id: 'navigation-api',
    name: 'Navigation API (window.navigation)',
    category: 'Agent & Security',
    baseline: 'newly',
    shipDate: '2022-05-24',
    baselineDate: '2026-01-13',
    chromeMilestone: null,
    chromeFeatureSlug: null,
    baselineOrShipDate: 'Baseline 2026-01 (Chrome 102 / Firefox 147 / Safari 26.2)',
    probeSummary: "'navigation' in window",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Navigation_API',
    gapConsequence:
      'Older cutoffs patch history.pushState, intercept global document clicks, and track scroll restoration by hand.',
    staleModelPattern: `document.addEventListener('click', (e) => {
  const link = e.target.closest('a[href]');
  if (!link || link.origin !== location.origin) return;
  e.preventDefault();
  history.pushState({}, '', link.href);
  renderRoute(link.pathname);
});`,
    nativePattern: `navigation.addEventListener('navigate', (event) => {
  if (!event.canIntercept) return;
  event.intercept({
    handler: () => renderRoute(new URL(event.destination.url).pathname)
  });
});`
  }),
  defineFeature({
    id: 'document-pip',
    name: 'Document Picture-in-Picture',
    category: 'Agent & Security',
    baseline: false,
    shipDate: '2023-08-15',
    baselineDate: null,
    chromeMilestone: null,
    chromeFeatureSlug: null,
    baselineOrShipDate: 'Chrome 116 (Aug 2023)',
    probeSummary: "'documentPictureInPicture' in window",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Document_Picture-in-Picture_API',
    gapConsequence:
      'Cutoffs predating Document PiP fall back to window.open() popups or canvas-streamed <video> PiP hacks.',
    staleModelPattern: `const popup = window.open('/mini-hud', 'hud', 'width=360,height=240');
// Must serialize state across separate browsing contexts via postMessage`,
    nativePattern: `const pipWindow = await documentPictureInPicture.requestWindow({
  width: 360,
  height: 240
});
pipWindow.document.body.append(hudElement);`
  }),
  defineFeature({
    id: 'broadcast-channel',
    name: 'BroadcastChannel Cross-Context Messaging',
    category: 'Agent & Security',
    baseline: 'widely',
    shipDate: '2016-10-12',
    baselineDate: '2022-03-14',
    chromeMilestone: null,
    chromeFeatureSlug: null,
    baselineOrShipDate: 'Baseline 2022-03 (Widely Available)',
    probeSummary: "'BroadcastChannel' in globalThis",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/BroadcastChannel',
    gapConsequence: 'Legacy snippets abuse localStorage "storage" events for same-origin tab synchronization.',
    staleModelPattern: `window.addEventListener('storage', (e) => {
  if (e.key === 'sync_msg') handleSync(JSON.parse(e.newValue));
});
localStorage.setItem('sync_msg', JSON.stringify(payload));`,
    nativePattern: `const channel = new BroadcastChannel('agent-state');
channel.addEventListener('message', (e) => handleSync(e.data));
channel.postMessage(payload);`
  }),
  defineFeature({
    id: 'opfs-storage',
    name: 'Origin Private File System (OPFS)',
    category: 'Agent & Security',
    baseline: 'widely',
    shipDate: '2022-05-24',
    baselineDate: '2023-03-14',
    chromeMilestone: null,
    chromeFeatureSlug: null,
    baselineOrShipDate: 'Baseline 2023-03 (Widely Available)',
    probeSummary: "typeof navigator.storage?.getDirectory === 'function'",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system',
    gapConsequence:
      'Legacy snippets store large binary blobs inside IndexedDB transaction chunks instead of native OPFS file handles.',
    staleModelPattern: `const tx = db.transaction('files', 'readwrite');
tx.objectStore('files').put({ id: 'model.bin', blob: uint8Array });`,
    nativePattern: `const root = await navigator.storage.getDirectory();
const handle = await root.getFileHandle('model.bin', { create: true });
const writable = await handle.createWritable();
await writable.write(uint8Array);
await writable.close();`
  }),
  defineFeature({
    id: 'compression-streams',
    name: 'CompressionStream / DecompressionStream',
    category: 'Agent & Security',
    baseline: 'widely',
    shipDate: '2020-02-04',
    baselineDate: '2023-05-09',
    chromeMilestone: null,
    chromeFeatureSlug: null,
    baselineOrShipDate: 'Baseline 2023-05 (Widely Available)',
    probeSummary: "'CompressionStream' in globalThis",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Compression_Streams_API',
    gapConsequence:
      'Avoids shipping ~45 KB pako/fflate gzip bundles when native streaming compression is built in.',
    staleModelPattern: `import pako from 'pako';
const compressed = pako.gzip(new TextEncoder().encode(jsonText));`,
    nativePattern: `const stream = new Blob([jsonText]).stream()
  .pipeThrough(new CompressionStream('gzip'));
const compressed = await new Response(stream).arrayBuffer();`
  }),
  defineFeature({
    id: 'structured-clone',
    name: 'structuredClone() Deep Serialization',
    category: 'Agent & Security',
    baseline: 'widely',
    shipDate: '2022-01-25',
    baselineDate: '2022-03-14',
    chromeMilestone: null,
    chromeFeatureSlug: null,
    baselineOrShipDate: 'Baseline 2022-03 (Widely Available)',
    probeSummary: "typeof globalThis.structuredClone === 'function'",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Window/structuredClone',
    gapConsequence:
      'Avoids JSON.parse(JSON.stringify(x)) bugs that drop Date, Map, Set, ArrayBuffer, and cyclic references.',
    staleModelPattern: `const copy = JSON.parse(JSON.stringify(state));`,
    nativePattern: `const copy = structuredClone(state);`
  }),
  defineFeature({
    id: 'scheduler-yield',
    name: 'scheduler.yield() Cooperative Main-Thread Yield',
    category: 'Agent & Security',
    baseline: false,
    shipDate: '2024-09-17',
    baselineDate: null,
    chromeMilestone: 129,
    chromeFeatureSlug: 'scheduler-yield',
    baselineOrShipDate: 'Chrome 129 (Sep 2024)',
    probeSummary: "typeof globalThis.scheduler?.yield === 'function'",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Scheduler/yield',
    gapConsequence:
      'Pre-Sep-2024 cutoffs emit setTimeout(resolve, 0) macros that lose task queue priority behind unrelated scripts.',
    staleModelPattern: `for (const chunk of workChunks) {
  processChunk(chunk);
  await new Promise((resolve) => setTimeout(resolve, 0));
}`,
    nativePattern: `for (const chunk of workChunks) {
  processChunk(chunk);
  if ('yield' in (globalThis.scheduler ?? {})) {
    await scheduler.yield();
  }
}`
  }),
  defineFeature({
    id: 'webgpu',
    name: 'WebGPU Compute & Rendering (navigator.gpu)',
    category: 'Compute & AI',
    baseline: 'newly',
    shipDate: '2023-05-02',
    baselineDate: '2025-11-01',
    chromeMilestone: null,
    chromeFeatureSlug: null,
    baselineOrShipDate: 'Baseline 2025-11 (Chrome 113 / Firefox 141 / Safari 26)',
    probeSummary: "'gpu' in navigator + await navigator.gpu.requestAdapter()",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API',
    gapConsequence:
      'Older cutoffs drop to WebGL2 fragment-shader GPGPU textures or emit removed requestAdapterInfo() calls.',
    staleModelPattern: `const adapter = await navigator.gpu?.requestAdapter();
const info = await adapter?.requestAdapterInfo(); // Removed in Chrome 131`,
    nativePattern: `const adapter = await navigator.gpu?.requestAdapter();
const device = await adapter?.requestDevice();
const info = adapter?.info;
const module = device?.createShaderModule({ code: wgslComputeSource });`
  }),
  defineFeature({
    id: 'webnn',
    name: 'WebNN Hardware ML Graph (navigator.ml)',
    category: 'Compute & AI',
    baseline: false,
    shipDate: '2026-05-01',
    baselineDate: null,
    chromeMilestone: null,
    chromeFeatureSlug: null,
    baselineOrShipDate: 'Chromium NPU / GPU Backend (2026)',
    probeSummary: "'ml' in navigator",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Web_Neural_Network_API',
    gapConsequence:
      'Older cutoffs default to WASM-only inference runtimes instead of targeting OS NPU/DirectML/CoreML execution via navigator.ml.',
    staleModelPattern: `import * as ort from 'onnxruntime-web';
const session = await ort.InferenceSession.create('/model.onnx', {
  executionProviders: ['wasm']
});`,
    nativePattern: `const context = await navigator.ml.createContext({ deviceType: 'npu' });
const builder = new MLGraphBuilder(context);
const graph = await builder.build({ output });`
  }),
  defineFeature({
    id: 'built-in-summarizer',
    name: 'Built-in Summarizer API (On-Device)',
    category: 'Compute & AI',
    baseline: false,
    shipDate: '2025-06-24',
    baselineDate: null,
    chromeMilestone: 138,
    chromeFeatureSlug: 'summarizer-api',
    baselineOrShipDate: 'Chrome / Edge 138 (Jun 2025)',
    probeSummary: "'Summarizer' in window + await Summarizer.availability()",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Summarizer',
    gapConsequence:
      'Pre-mid-2025 cutoffs either proxy every page summary to a cloud API or emit the deprecated window.ai.summarizer namespace.',
    staleModelPattern: `const summarizer = await window.ai.summarizer.create();
const summary = await summarizer.summarize(text);`,
    nativePattern: `const opts = { type: 'key-points', format: 'plain-text', length: 'medium' };
const status = await Summarizer.availability(opts);
if (status !== 'unavailable') {
  const summarizer = await Summarizer.create(opts);
  const summary = await summarizer.summarize(text);
}`
  }),
  defineFeature({
    id: 'built-in-language-model',
    name: 'Built-in LanguageModel Prompt API (On-Device)',
    category: 'Compute & AI',
    baseline: false,
    shipDate: '2026-05-05',
    baselineDate: null,
    chromeMilestone: 148,
    chromeFeatureSlug: 'prompt-api',
    baselineOrShipDate: 'Chrome 148 Desktop (May 2026)',
    probeSummary: "'LanguageModel' in window + await LanguageModel.availability()",
    mdnUrl: 'https://developer.chrome.com/docs/ai/prompt-api',
    gapConsequence:
      'Pre-2026 cutoffs emit deprecated window.ai.assistant.create() calls, deprecated systemPrompt options, or omit responseConstraint JSON schema enforcement.',
    staleModelPattern: `const session = await window.ai.assistant.create({
  systemPrompt: 'Return JSON only'
});
const raw = await session.prompt(input);`,
    nativePattern: `const availability = await LanguageModel.availability();
if (availability !== 'unavailable') {
  const session = await LanguageModel.create({
    initialPrompts: [{ role: 'system', content: 'Return JSON only' }]
  });
  const json = await session.prompt(input, { responseConstraint: schema });
  session.destroy();
}`
  }),
  defineFeature({
    id: 'webauthn-prf',
    name: 'WebAuthn PRF & Client Capabilities',
    category: 'Compute & AI',
    baseline: 'newly',
    shipDate: '2025-02-04',
    baselineDate: '2025-05-27',
    chromeMilestone: 133,
    chromeFeatureSlug: 'web-authentication-api-publickeycredential-s-getclientcapabilities-method',
    baselineOrShipDate: 'Baseline 2025-05 (Chrome 133 / Safari 18.4 / Firefox 139)',
    probeSummary: "PublicKeyCredential.getClientCapabilities()['extension:prf']",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/PublicKeyCredential/getClientCapabilities_static',
    gapConsequence:
      'Older cutoffs ask users for separate encryption passphrases instead of deriving deterministic keys from passkey PRF assertions.',
    staleModelPattern: `const keyMaterial = await crypto.subtle.importKey(
  'raw', new TextEncoder().encode(userPassword), 'PBKDF2', false, ['deriveKey']
);`,
    nativePattern: `const caps = await PublicKeyCredential.getClientCapabilities?.();
if (caps?.['extension:prf']) {
  const assertion = await navigator.credentials.get({
    publicKey: { challenge, extensions: { prf: { eval: { first: salt } } } }
  });
}`
  })
];

/**
 * Determine whether a catalog feature has cross-engine Baseline status.
 * Uses the typed baseline property rather than substring matching.
 * @param {{ baseline?: BaselineStatus }} feature
 * @returns {boolean}
 */
export function isBaselineFeature(feature) {
  return feature.baseline === 'widely' || feature.baseline === 'newly';
}

/**
 * Summarize real Chrome stable milestones and shipped features from model-gap.json
 * that landed strictly AFTER the given cutoff date.
 * @param {string} cutoffDate
 */
export function summarizeMilestonesAfterCutoff(cutoffDate) {
  const ceiling = cutoffToComparisonDate(cutoffDate);
  const after = CHROME_MILESTONES.filter((entry) => entry.date > ceiling);
  const featureCount = after.reduce((sum, entry) => sum + entry.features.length, 0);
  const latest = CHROME_MILESTONES[CHROME_MILESTONES.length - 1] ?? null;
  const firstAfter = after[0] ?? null;
  return {
    cutoffCeiling: ceiling,
    milestonesAfterCutoff: after.length,
    featuresAfterCutoff: featureCount,
    firstMilestoneAfter: firstAfter ? { m: firstAfter.m, date: firstAfter.date } : null,
    latestMilestone: latest ? { m: latest.m, date: latest.date } : null
  };
}

/**
 * Resolve metadata for either a preset cutoff or a published model cutoff date.
 * @param {string} cutoffDate
 * @param {string | null} [modelName]
 */
function resolveCutoffMeta(cutoffDate, modelName = null) {
  if (modelName) {
    const matched = PUBLISHED_MODELS.find((m) => m.model === modelName);
    if (matched) {
      return {
        id: matched.cutoff,
        label: `${matched.vendor} ${matched.model} (${matched.cutoffLabel})`,
        summary: `Published ${DATASET_META.cutoffBasis}: ${matched.cutoffLabel} (${matched.cutoff}).`,
        vendor: matched.vendor,
        model: matched.model,
        card: matched.card
      };
    }
  }
  if (CUTOFF_METADATA[cutoffDate]) {
    return {
      ...CUTOFF_METADATA[cutoffDate],
      vendor: null,
      model: null,
      card: null
    };
  }
  return {
    id: cutoffDate,
    label: `${cutoffDate} Cutoff`,
    summary: `Comparing probed runtime capabilities against cutoff date ${cutoffDate}.`,
    vendor: null,
    model: null,
    card: null
  };
}

/**
 * @param {FeatureCatalogEntry} feature
 * @param {{ available?: boolean; pending?: boolean; detail?: string; meta?: Record<string, unknown> | null } | undefined} probeResult
 * @param {string} cutoffDate
 */
function classifyItem(feature, probeResult, cutoffDate) {
  const available = Boolean(probeResult?.available);
  const knownAtCutoff = isCoveredAtCutoff(feature.effectiveDate, cutoffDate);

  /** @type {'Model Gap (Blind Spot)' | 'Covered by Cutoff' | 'Browser Missing'} */
  let status = 'Browser Missing';
  /** @type {'gap' | 'covered' | 'missing'} */
  let statusKey = 'missing';
  if (available && !knownAtCutoff) {
    status = 'Model Gap (Blind Spot)';
    statusKey = 'gap';
  } else if (available && knownAtCutoff) {
    status = 'Covered by Cutoff';
    statusKey = 'covered';
  }

  return {
    ...feature,
    available,
    knownAtCutoff,
    status,
    statusKey,
    pending: Boolean(probeResult?.pending),
    probeDetail: probeResult?.detail ?? (available ? 'Detected in runtime' : 'Not detected in this browser'),
    probeMeta: probeResult?.meta ?? null
  };
}

/**
 * @param {Array<{ available: boolean; statusKey: string }>} items
 */
function summarizeList(items) {
  const totalCount = items.length;
  let availableCount = 0;
  let gapCount = 0;
  let coveredCount = 0;
  let missingCount = 0;

  for (const item of items) {
    if (item.available) availableCount += 1;
    if (item.statusKey === 'gap') gapCount += 1;
    else if (item.statusKey === 'covered') coveredCount += 1;
    else missingCount += 1;
  }

  const gapPct = availableCount > 0 ? Math.round((gapCount / availableCount) * 100) : 0;
  return {
    totalCount,
    availableCount,
    gapCount,
    coveredCount,
    missingCount,
    gapPct
  };
}

/**
 * Compute full and filtered model-gap reports for a browser probe vector.
 * @param {{
 *   browserResults?: Record<string, { available?: boolean; pending?: boolean; detail?: string; meta?: Record<string, unknown> | null }>;
 *   cutoffDate?: string;
 *   modelName?: string | null;
 *   categoryFilter?: string;
 *   searchQuery?: string;
 * }} [options]
 */
export function computeModelGapReport({
  browserResults = {},
  cutoffDate = '2024-06',
  modelName = null,
  categoryFilter = 'All',
  searchQuery = ''
} = {}) {
  const normalizedCutoff = normalizeCutoff(cutoffDate);
  const normalizedCategory = categoryFilter || 'All';
  const query = String(searchQuery || '').trim().toLowerCase();

  const evaluatedAll = FEATURE_CATALOG.map((feature) =>
    classifyItem(feature, browserResults?.[feature.id], normalizedCutoff)
  );

  const overall = summarizeList(evaluatedAll);
  const baselineAvailableCount = evaluatedAll.filter(
    (item) => item.available && isBaselineFeature(item)
  ).length;
  const baselineGapCount = evaluatedAll.filter(
    (item) => item.statusKey === 'gap' && isBaselineFeature(item)
  ).length;

  const categoryBreakdown = CATEGORIES.filter((cat) => cat !== 'All').map((category) => {
    const groupItems = evaluatedAll.filter((item) => item.category === category);
    return {
      category: /** @type {'HTML / CSS' | 'Agent & Security' | 'Compute & AI'} */ (category),
      ...summarizeList(groupItems)
    };
  });

  const items = evaluatedAll.filter((item) => {
    if (normalizedCategory !== 'All' && item.category !== normalizedCategory) {
      return false;
    }
    if (!query) return true;
    const haystack = [
      item.id,
      item.name,
      item.category,
      item.baselineOrShipDate,
      item.probeSummary,
      item.gapConsequence,
      item.status,
      item.chromeFeatureSlug || ''
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });

  const filteredSummary = summarizeList(items);
  const chromeReleaseDelta = summarizeMilestonesAfterCutoff(normalizedCutoff);

  return {
    cutoffDate: normalizedCutoff,
    cutoffMeta: resolveCutoffMeta(normalizedCutoff, modelName),
    categoryFilter: normalizedCategory,
    searchQuery: String(searchQuery || ''),
    totalCatalogCount: FEATURE_CATALOG.length,
    availableCount: overall.availableCount,
    baselineAvailableCount,
    nonBaselineAvailableCount: overall.availableCount - baselineAvailableCount,
    gapCount: overall.gapCount,
    baselineGapCount,
    nonBaselineGapCount: overall.gapCount - baselineGapCount,
    coveredCount: overall.coveredCount,
    missingCount: overall.missingCount,
    gapPct: overall.gapPct,
    chromeReleaseDelta,
    filteredSummary,
    categoryBreakdown,
    allItems: evaluatedAll,
    items
  };
}

/**
 * Create a deterministic synthetic probe vector for testing.
 * @param {'all' | string[]} [availableIds]
 */
export function createSyntheticBrowserVector(availableIds = 'all') {
  /** @type {Record<string, { available: boolean; detail: string }>} */
  const result = {};
  const allowSet = availableIds === 'all' ? null : new Set(availableIds);
  for (const feature of FEATURE_CATALOG) {
    const available = allowSet ? allowSet.has(feature.id) : true;
    result[feature.id] = {
      available,
      detail: available ? 'Synthetic browser vector: supported' : 'Synthetic browser vector: unsupported'
    };
  }
  return result;
}

/**
 * Execute non-mutating synchronous browser feature probes.
 * Note: Deprecated window.ai.* namespaces are NOT counted as native support.
 * WebAuthn PRF requires getClientCapabilities() (and is refined asynchronously).
 * @param {{ enforced: boolean; pending?: boolean; detail?: string; [key: string]: unknown } | null} [allowlistProbe]
 */
export function runSyncFeatureProbes(allowlistProbe = null) {
  const hasWindow = typeof window !== 'undefined';
  const hasDocument = typeof document !== 'undefined';
  const hasNavigator = typeof navigator !== 'undefined';
  /** @param {string} expr */
  const cssSupports = (expr) => {
    try {
      return typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports(expr);
    } catch {
      return false;
    }
  };
  /**
   * @param {unknown} obj
   * @param {string} prop
   */
  const safeHasProp = (obj, prop) => {
    try {
      return Boolean(obj && typeof obj === 'object' && prop in obj);
    } catch {
      return false;
    }
  };

  /** @type {Record<string, { available: boolean; pending?: boolean; detail: string; meta?: Record<string, unknown> | null }>} */
  const results = {};

  results['invoker-commands'] = (() => {
    const ok = typeof HTMLButtonElement !== 'undefined' && safeHasProp(HTMLButtonElement.prototype, 'commandForElement');
    return {
      available: ok,
      detail: ok
        ? 'HTMLButtonElement.prototype.commandForElement present'
        : 'HTMLButtonElement.prototype.commandForElement missing'
    };
  })();

  results['popover-api'] = (() => {
    const ok = typeof HTMLElement !== 'undefined' && safeHasProp(HTMLElement.prototype, 'popover');
    return {
      available: ok,
      detail: ok ? 'HTMLElement.prototype.popover present' : 'HTMLElement.prototype.popover missing'
    };
  })();

  results['css-anchor-positioning'] = (() => {
    const ok = cssSupports('anchor-name: --a');
    return {
      available: ok,
      detail: ok ? 'CSS.supports("anchor-name: --a") === true' : 'CSS.supports("anchor-name: --a") === false'
    };
  })();

  results['exclusive-details-accordion'] = (() => {
    const ok = typeof HTMLDetailsElement !== 'undefined' && safeHasProp(HTMLDetailsElement.prototype, 'name');
    return {
      available: ok,
      detail: ok ? 'HTMLDetailsElement.prototype.name present' : 'HTMLDetailsElement.prototype.name missing'
    };
  })();

  results['declarative-shadow-dom'] = (() => {
    const ok = typeof HTMLTemplateElement !== 'undefined' && safeHasProp(HTMLTemplateElement.prototype, 'shadowRootMode');
    return {
      available: ok,
      detail: ok
        ? 'HTMLTemplateElement.prototype.shadowRootMode present'
        : 'HTMLTemplateElement.prototype.shadowRootMode missing'
    };
  })();

  results['css-has'] = (() => {
    const ok = cssSupports('selector(:has(*))');
    return {
      available: ok,
      detail: ok ? 'CSS.supports("selector(:has(*))") === true' : 'CSS.supports("selector(:has(*))") === false'
    };
  })();

  results['css-starting-style'] = (() => {
    const hasRule = 'CSSStartingStyleRule' in globalThis;
    const hasDiscrete = cssSupports('transition-behavior: allow-discrete');
    return {
      available: hasRule,
      detail: hasRule
        ? `CSSStartingStyleRule present (allow-discrete: ${hasDiscrete})`
        : `CSSStartingStyleRule missing (allow-discrete: ${hasDiscrete})`
    };
  })();

  results['css-container-queries'] = (() => {
    const ok = cssSupports('container-type: inline-size');
    return {
      available: ok,
      detail: ok
        ? 'CSS.supports("container-type: inline-size") === true'
        : 'CSS.supports("container-type: inline-size") === false'
    };
  })();

  results['dialog-closedby'] = (() => {
    const ok = typeof HTMLDialogElement !== 'undefined' && safeHasProp(HTMLDialogElement.prototype, 'closedBy');
    return {
      available: ok,
      detail: ok ? 'HTMLDialogElement.prototype.closedBy present' : 'HTMLDialogElement.prototype.closedBy missing'
    };
  })();

  results['view-transitions'] = (() => {
    const ok = hasDocument && 'startViewTransition' in document;
    return {
      available: ok,
      detail: ok ? 'document.startViewTransition present' : 'document.startViewTransition missing'
    };
  })();

  results['connection-allowlist'] = allowlistProbe
    ? {
        available: Boolean(allowlistProbe.enforced),
        pending: Boolean(allowlistProbe.pending),
        detail:
          allowlistProbe.detail ||
          (allowlistProbe.enforced
            ? 'Connection-Allowlist enforced natively (allowlist blocked, control succeeded)'
            : 'Connection-Allowlist not enforced on /probe/allowlist'),
        meta: allowlistProbe
      }
    : {
        available: false,
        pending: true,
        detail: 'Running paired /probe/allowlist vs /probe/control iframe check...'
      };

  results['reporting-observer'] = (() => {
    const ok = 'ReportingObserver' in globalThis;
    return {
      available: ok,
      detail: ok ? 'globalThis.ReportingObserver present' : 'ReportingObserver missing'
    };
  })();

  results['url-pattern'] = (() => {
    const ok = 'URLPattern' in globalThis;
    return {
      available: ok,
      detail: ok ? 'globalThis.URLPattern present' : 'URLPattern missing'
    };
  })();

  results['navigation-api'] = (() => {
    const ok = hasWindow && 'navigation' in window;
    return {
      available: ok,
      detail: ok ? 'window.navigation present' : 'window.navigation missing'
    };
  })();

  results['document-pip'] = (() => {
    const ok = hasWindow && 'documentPictureInPicture' in window;
    return {
      available: ok,
      detail: ok ? 'window.documentPictureInPicture present' : 'documentPictureInPicture missing'
    };
  })();

  results['broadcast-channel'] = (() => {
    const ok = 'BroadcastChannel' in globalThis;
    return {
      available: ok,
      detail: ok ? 'globalThis.BroadcastChannel present' : 'BroadcastChannel missing'
    };
  })();

  results['opfs-storage'] = (() => {
    const ok = hasNavigator && typeof navigator.storage?.getDirectory === 'function';
    return {
      available: ok,
      detail: ok ? 'navigator.storage.getDirectory() present' : 'navigator.storage.getDirectory() missing'
    };
  })();

  results['compression-streams'] = (() => {
    const ok = 'CompressionStream' in globalThis && 'DecompressionStream' in globalThis;
    return {
      available: ok,
      detail: ok ? 'CompressionStream & DecompressionStream present' : 'CompressionStream missing'
    };
  })();

  results['structured-clone'] = (() => {
    const ok = typeof globalThis.structuredClone === 'function';
    return {
      available: ok,
      detail: ok ? 'globalThis.structuredClone present' : 'structuredClone missing'
    };
  })();

  results['scheduler-yield'] = (() => {
    const ok = typeof (/** @type {any} */ (globalThis)).scheduler?.yield === 'function';
    return {
      available: ok,
      detail: ok ? 'scheduler.yield() present' : 'scheduler.yield() missing'
    };
  })();

  results['webgpu'] = (() => {
    const ok = hasNavigator && 'gpu' in navigator;
    return {
      available: ok,
      detail: ok ? 'navigator.gpu present (verifying adapter...)' : 'navigator.gpu missing'
    };
  })();

  results['webnn'] = (() => {
    const ok = hasNavigator && 'ml' in navigator;
    return {
      available: ok,
      detail: ok ? 'navigator.ml present' : 'navigator.ml missing'
    };
  })();

  results['built-in-summarizer'] = (() => {
    const topLevel = hasWindow && 'Summarizer' in window;
    const legacyAi = hasWindow && Boolean((/** @type {any} */ (window)).ai?.summarizer);
    return {
      available: topLevel,
      detail: topLevel
        ? 'window.Summarizer present (verifying availability...)'
        : legacyAi
          ? 'Deprecated window.ai.summarizer detected; standard window.Summarizer missing'
          : 'Summarizer API missing in this browser'
    };
  })();

  results['built-in-language-model'] = (() => {
    const topLevel = hasWindow && 'LanguageModel' in window;
    const legacyAi =
      hasWindow &&
      Boolean((/** @type {any} */ (window)).ai?.languageModel || (/** @type {any} */ (window)).ai?.assistant);
    return {
      available: topLevel,
      detail: topLevel
        ? 'window.LanguageModel present (verifying availability...)'
        : legacyAi
          ? 'Deprecated window.ai.* namespace detected; standard window.LanguageModel missing'
          : 'LanguageModel API missing in this browser'
    };
  })();

  results['webauthn-prf'] = (() => {
    const hasCred = hasWindow && 'PublicKeyCredential' in window;
    const hasCaps = hasCred && typeof PublicKeyCredential.getClientCapabilities === 'function';
    return {
      available: hasCaps,
      pending: hasCaps,
      detail: hasCaps
        ? 'PublicKeyCredential.getClientCapabilities() present (querying extension:prf...)'
        : hasCred
          ? 'PublicKeyCredential present, but getClientCapabilities() / PRF check missing'
          : 'PublicKeyCredential missing'
    };
  })();

  return results;
}

export function summarizeCatalogForApi() {
  return {
    totalFeatures: FEATURE_CATALOG.length,
    datasetMeta: DATASET_META,
    publishedModelsCount: PUBLISHED_MODELS.length,
    chromeMilestonesCount: CHROME_MILESTONES.length,
    cutoffDates: CUTOFF_DATES,
    cutoffMetadata: CUTOFF_METADATA,
    categories: CATEGORIES.filter((c) => c !== 'All'),
    features: FEATURE_CATALOG.map((feature) => ({
      id: feature.id,
      name: feature.name,
      category: feature.category,
      baseline: feature.baseline,
      shipDate: feature.shipDate,
      baselineDate: feature.baselineDate,
      effectiveDate: feature.effectiveDate,
      chromeMilestone: feature.chromeMilestone,
      chromeFeatureSlug: feature.chromeFeatureSlug,
      baselineOrShipDate: feature.baselineOrShipDate,
      probeSummary: feature.probeSummary,
      mdnUrl: feature.mdnUrl,
      cutoffSupport: feature.cutoffSupport
    }))
  };
}
