export const CUTOFF_DATES = ['2024-06', '2025-03', '2025-11', '2026-06'];

export const CUTOFF_METADATA = {
  '2024-06': {
    id: '2024-06',
    label: '2024-06 Cutoff',
    summary: 'Training snapshot ending June 2024. Misses Baseline late-2024, 2025, and 2026 primitives.'
  },
  '2025-03': {
    id: '2025-03',
    label: '2025-03 Cutoff',
    summary: 'Training snapshot ending March 2025. Covers Anchor Positioning & @starting-style, misses Invoker Commands & Built-in AI.'
  },
  '2025-11': {
    id: '2025-11',
    label: '2025-11 Cutoff',
    summary: 'Training snapshot ending November 2025. Covers Invoker Commands, URLPattern, & Summarizer; misses 2026 egress & prompt specs.'
  },
  '2026-06': {
    id: '2026-06',
    label: '2026-06 Cutoff',
    summary: 'Training snapshot ending June 2026. Covers Connection-Allowlist, LanguageModel, and WebNN.'
  }
};

export const CATEGORIES = ['All', 'HTML / CSS', 'Agent & Security', 'Compute & AI'];

/** @type {const} */
export const FEATURE_CATALOG = [
  {
    id: 'invoker-commands',
    name: 'Invoker Commands (commandfor / command)',
    category: 'HTML / CSS',
    baselineOrShipDate: 'Chrome 135 (Apr 2025) · Baseline 2025-12',
    probeSummary: "'commandForElement' in HTMLButtonElement.prototype",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Invoker_Commands_API',
    cutoffSupport: {
      '2024-06': false,
      '2025-03': false,
      '2025-11': true,
      '2026-06': true
    },
    gapConsequence: 'Models trained before mid-2025 emit manual querySelector click listeners and aria-expanded bookkeeping instead of declarative HTML attributes.',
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
  },
  {
    id: 'popover-api',
    name: 'Native Popover Attribute',
    category: 'HTML / CSS',
    baselineOrShipDate: 'Baseline 2025-01 (Chrome 114 / Firefox 125 / Safari 17)',
    probeSummary: "'popover' in HTMLElement.prototype",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Popover_API',
    cutoffSupport: {
      '2024-06': true,
      '2025-03': true,
      '2025-11': true,
      '2026-06': true
    },
    gapConsequence: 'Baseline-covered since early 2025; older patterns rely on custom portal containers, z-index stacks, and document click-outside listeners.',
    staleModelPattern: `document.addEventListener('click', (e) => {
  if (!menu.contains(e.target) && e.target !== trigger) {
    menu.classList.remove('is-open');
  }
});`,
    nativePattern: `<button popovertarget="info-flyout">Details</button>
<div id="info-flyout" popover>
  Promoted to top layer with native light-dismiss.
</div>`
  },
  {
    id: 'css-anchor-positioning',
    name: 'CSS Anchor Positioning (anchor-name)',
    category: 'HTML / CSS',
    baselineOrShipDate: 'Chrome 125 (May 2024) · Safari 26',
    probeSummary: "CSS.supports('anchor-name: --a')",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_anchor_positioning',
    cutoffSupport: {
      '2024-06': false,
      '2025-03': true,
      '2025-11': true,
      '2026-06': true
    },
    gapConsequence: 'Older cutoffs pull in Floating UI or getBoundingClientRect() scroll/resize observers to tether menus to trigger buttons.',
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
  },
  {
    id: 'exclusive-details-accordion',
    name: 'Exclusive <details name="..."> Accordion',
    category: 'HTML / CSS',
    baselineOrShipDate: 'Baseline 2024-09 (Chrome 120 / Firefox 130 / Safari 17.2)',
    probeSummary: "'name' in HTMLDetailsElement.prototype",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/HTML/Element/details#name',
    cutoffSupport: {
      '2024-06': false,
      '2025-03': true,
      '2025-11': true,
      '2026-06': true
    },
    gapConsequence: 'Cutoffs prior to Baseline 2024-09 emit toggle event loops to close sibling <details> panels manually.',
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
  },
  {
    id: 'declarative-shadow-dom',
    name: 'Declarative Shadow DOM (shadowrootmode)',
    category: 'HTML / CSS',
    baselineOrShipDate: 'Baseline 2024-08 (Chrome 111 / Firefox 123 / Safari 16.4)',
    probeSummary: "'shadowRootMode' in HTMLTemplateElement.prototype",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Web_components/Using_shadow_DOM#declarative_shadow_dom',
    cutoffSupport: {
      '2024-06': true,
      '2025-03': true,
      '2025-11': true,
      '2026-06': true
    },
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
  },
  {
    id: 'css-has',
    name: 'CSS :has() Relational Selector',
    category: 'HTML / CSS',
    baselineOrShipDate: 'Baseline 2023-12',
    probeSummary: "CSS.supports('selector(:has(*))')",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/CSS/:has',
    cutoffSupport: {
      '2024-06': true,
      '2025-03': true,
      '2025-11': true,
      '2026-06': true
    },
    gapConsequence: 'Replaces parent-class toggling scripts and MutationObservers with pure CSS state matching.',
    staleModelPattern: `document.querySelectorAll('.field input').forEach((input) => {
  input.addEventListener('invalid', () => {
    input.closest('.field').classList.add('has-error');
  });
});`,
    nativePattern: `.field:has(:user-invalid) {
  border-color: var(--danger);
}`
  },
  {
    id: 'css-starting-style',
    name: 'CSS @starting-style Entry Transitions',
    category: 'HTML / CSS',
    baselineOrShipDate: 'Baseline 2024-08 (Chrome 117 / Firefox 129 / Safari 17.5)',
    probeSummary: "'CSSStartingStyleRule' in globalThis",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/CSS/@starting-style',
    cutoffSupport: {
      '2024-06': false,
      '2025-03': true,
      '2025-11': true,
      '2026-06': true
    },
    gapConsequence: 'Pre-Aug-2024 cutoffs force double requestAnimationFrame() hacks or forced layout reflows before adding an animation class.',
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
  },
  {
    id: 'css-container-queries',
    name: 'CSS Container Queries (@container)',
    category: 'HTML / CSS',
    baselineOrShipDate: 'Baseline 2023-02',
    probeSummary: "CSS.supports('container-type: inline-size')",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_containment/Container_queries',
    cutoffSupport: {
      '2024-06': true,
      '2025-03': true,
      '2025-11': true,
      '2026-06': true
    },
    gapConsequence: 'Eliminates ResizeObserver width-class scripts for self-adapting card and grid components.',
    staleModelPattern: `new ResizeObserver(([entry]) => {
  entry.target.classList.toggle('compact', entry.contentRect.width < 420);
}).observe(card);`,
    nativePattern: `.card-host { container: inline-size / card; }
@container card (inline-size >= 420px) {
  .card-body { display: grid; grid-template-columns: 1fr 2fr; }
}`
  },
  {
    id: 'dialog-closedby',
    name: '<dialog closedby="any"> Light-Dismiss Modals',
    category: 'HTML / CSS',
    baselineOrShipDate: 'Chrome 134 (Mar 2025) · Firefox 141',
    probeSummary: "'closedBy' in HTMLDialogElement.prototype",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/HTML/Element/dialog#closedby',
    cutoffSupport: {
      '2024-06': false,
      '2025-03': false,
      '2025-11': true,
      '2026-06': true
    },
    gapConsequence: 'Pre-2025 cutoffs emit backdrop coordinate click handlers checking rect bounds to close modals on outside clicks.',
    staleModelPattern: `dialog.addEventListener('click', (event) => {
  const rect = dialog.getBoundingClientRect();
  const inside = event.clientX >= rect.left && event.clientX <= rect.right &&
                 event.clientY >= rect.top && event.clientY <= rect.bottom;
  if (!inside) dialog.close();
});`,
    nativePattern: `<dialog id="modal" closedby="any">
  <p>Closes on Escape or backdrop click natively.</p>
</dialog>`
  },
  {
    id: 'view-transitions',
    name: 'Same-Document View Transitions',
    category: 'HTML / CSS',
    baselineOrShipDate: 'Baseline 2025-10 (Chrome 111 / Safari 18 / Firefox 144)',
    probeSummary: "'startViewTransition' in document",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Document/startViewTransition',
    cutoffSupport: {
      '2024-06': false,
      '2025-03': false,
      '2025-11': true,
      '2026-06': true
    },
    gapConsequence: 'Older cutoffs write imperative FLIP (First-Last-Invert-Play) bounding-box scripts for DOM state transitions.',
    staleModelPattern: `const first = card.getBoundingClientRect();
updateDomState();
const last = card.getBoundingClientRect();
card.animate([{ transform: \`translate(\${first.left - last.left}px, 0)\` }, { transform: 'none' }], 220);`,
    nativePattern: `if (document.startViewTransition) {
  document.startViewTransition(() => updateDomState());
} else {
  updateDomState();
}`
  },
  {
    id: 'connection-allowlist',
    name: 'Connection-Allowlist HTTP Egress Firewall',
    category: 'Agent & Security',
    baselineOrShipDate: 'Chrome 152 (2026)',
    probeSummary: 'Live iframe HTTP probe: Connection-Allowlist: (); report-to=gap-probe',
    mdnUrl: 'https://chromestatus.com/feature/5175745573945344',
    cutoffSupport: {
      '2024-06': false,
      '2025-03': false,
      '2025-11': false,
      '2026-06': true
    },
    gapConsequence: 'Pre-2026 cutoffs approximate egress lockdown via partial CSP connect-src + monkey-patched window.fetch/XMLHttpRequest, missing WebRTC, DNS prefetch, and navigations.',
    staleModelPattern: `const nativeFetch = window.fetch;
window.fetch = (input, init) => {
  const url = new URL(String(input), location.origin);
  if (url.origin !== location.origin) throw new Error('Blocked');
  return nativeFetch(input, init);
};`,
    nativePattern: `HTTP/1.1 200 OK
Connection-Allowlist: ("https://api.example.com/*"); report-to=egress
Reporting-Endpoints: egress="https://logs.example.com/reports"`
  },
  {
    id: 'reporting-observer',
    name: 'ReportingObserver Runtime Policy Telemetry',
    category: 'Agent & Security',
    baselineOrShipDate: 'Chrome 69 / Edge 79',
    probeSummary: "'ReportingObserver' in globalThis",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/ReportingObserver',
    cutoffSupport: {
      '2024-06': true,
      '2025-03': true,
      '2025-11': true,
      '2026-06': true
    },
    gapConsequence: 'Without ReportingObserver, client telemetry polls window.onerror and misses structured policy violation reports.',
    staleModelPattern: `window.addEventListener('securitypolicyviolation', (e) => {
  navigator.sendBeacon('/csp-log', JSON.stringify({ uri: e.blockedURI }));
});`,
    nativePattern: `const observer = new ReportingObserver((reports) => {
  for (const r of reports) sendTelemetry(r.type, r.body);
}, { types: ['connection-allowlist', 'csp-violation'], buffered: true });
observer.observe();`
  },
  {
    id: 'url-pattern',
    name: 'URLPattern Native Route Matcher',
    category: 'Agent & Security',
    baselineOrShipDate: 'Baseline 2025-09 (Chrome 95 / Firefox 142 / Safari 26)',
    probeSummary: "'URLPattern' in globalThis",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/URLPattern',
    cutoffSupport: {
      '2024-06': false,
      '2025-03': false,
      '2025-11': true,
      '2026-06': true
    },
    gapConsequence: 'Pre-Baseline-2025-09 cutoffs bundle path-to-regexp or custom regex routing tables for edge Workers and SPAs.',
    staleModelPattern: `const match = pathname.match(/^\\/users\\/([^/]+)\\/posts\\/(\\d+)$/);
if (match) {
  const [, userId, postId] = match;
  handlePost(userId, postId);
}`,
    nativePattern: `const route = new URLPattern({ pathname: '/users/:userId/posts/:postId' });
const result = route.exec(request.url);
if (result) handlePost(result.pathname.groups);`
  },
  {
    id: 'navigation-api',
    name: 'Navigation API (window.navigation)',
    category: 'Agent & Security',
    baselineOrShipDate: 'Chrome 102 / Firefox 147 / Safari 26.2',
    probeSummary: "'navigation' in window",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Navigation_API',
    cutoffSupport: {
      '2024-06': false,
      '2025-03': false,
      '2025-11': true,
      '2026-06': true
    },
    gapConsequence: 'Older cutoffs patch history.pushState, intercept global document clicks, and track scroll restoration by hand.',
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
  },
  {
    id: 'document-pip',
    name: 'Document Picture-in-Picture',
    category: 'Agent & Security',
    baselineOrShipDate: 'Chrome 116 (Aug 2023)',
    probeSummary: "'documentPictureInPicture' in window",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Document_Picture-in-Picture_API',
    cutoffSupport: {
      '2024-06': false,
      '2025-03': true,
      '2025-11': true,
      '2026-06': true
    },
    gapConsequence: 'Cutoffs unaware of Document PiP fall back to window.open() popups or canvas-streamed <video> PiP hacks.',
    staleModelPattern: `const popup = window.open('/mini-hud', 'hud', 'width=360,height=240');
// Must serialize state across separate browsing contexts via postMessage`,
    nativePattern: `const pipWindow = await documentPictureInPicture.requestWindow({
  width: 360,
  height: 240
});
pipWindow.document.body.append(hudElement);`
  },
  {
    id: 'broadcast-channel',
    name: 'BroadcastChannel Cross-Context Messaging',
    category: 'Agent & Security',
    baselineOrShipDate: 'Baseline 2022-03',
    probeSummary: "'BroadcastChannel' in globalThis",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/BroadcastChannel',
    cutoffSupport: {
      '2024-06': true,
      '2025-03': true,
      '2025-11': true,
      '2026-06': true
    },
    gapConsequence: 'Legacy snippets abuse localStorage "storage" events for same-origin tab synchronization.',
    staleModelPattern: `window.addEventListener('storage', (e) => {
  if (e.key === 'sync_msg') handleSync(JSON.parse(e.newValue));
});
localStorage.setItem('sync_msg', JSON.stringify(payload));`,
    nativePattern: `const channel = new BroadcastChannel('agent-state');
channel.addEventListener('message', (e) => handleSync(e.data));
channel.postMessage(payload);`
  },
  {
    id: 'opfs-storage',
    name: 'Origin Private File System (OPFS)',
    category: 'Agent & Security',
    baselineOrShipDate: 'Baseline 2023-03',
    probeSummary: "typeof navigator.storage?.getDirectory === 'function'",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system',
    cutoffSupport: {
      '2024-06': true,
      '2025-03': true,
      '2025-11': true,
      '2026-06': true
    },
    gapConsequence: 'Legacy models store large binary blobs inside IndexedDB transaction chunks instead of native OPFS file handles.',
    staleModelPattern: `const tx = db.transaction('files', 'readwrite');
tx.objectStore('files').put({ id: 'model.bin', blob: uint8Array });`,
    nativePattern: `const root = await navigator.storage.getDirectory();
const handle = await root.getFileHandle('model.bin', { create: true });
const writable = await handle.createWritable();
await writable.write(uint8Array);
await writable.close();`
  },
  {
    id: 'compression-streams',
    name: 'CompressionStream / DecompressionStream',
    category: 'Agent & Security',
    baselineOrShipDate: 'Baseline 2023-05',
    probeSummary: "'CompressionStream' in globalThis",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Compression_Streams_API',
    cutoffSupport: {
      '2024-06': true,
      '2025-03': true,
      '2025-11': true,
      '2026-06': true
    },
    gapConsequence: 'Avoids shipping ~45 KB pako/fflate gzip bundles when native streaming compression is built in.',
    staleModelPattern: `import pako from 'pako';
const compressed = pako.gzip(new TextEncoder().encode(jsonText));`,
    nativePattern: `const stream = new Blob([jsonText]).stream()
  .pipeThrough(new CompressionStream('gzip'));
const compressed = await new Response(stream).arrayBuffer();`
  },
  {
    id: 'structured-clone',
    name: 'structuredClone() Deep Serialization',
    category: 'Agent & Security',
    baselineOrShipDate: 'Baseline 2022-03',
    probeSummary: "typeof globalThis.structuredClone === 'function'",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Window/structuredClone',
    cutoffSupport: {
      '2024-06': true,
      '2025-03': true,
      '2025-11': true,
      '2026-06': true
    },
    gapConsequence: 'Avoids JSON.parse(JSON.stringify(x)) bugs that drop Date, Map, Set, ArrayBuffer, and cyclic references.',
    staleModelPattern: `const copy = JSON.parse(JSON.stringify(state));`,
    nativePattern: `const copy = structuredClone(state);`
  },
  {
    id: 'scheduler-yield',
    name: 'scheduler.yield() Cooperative Main-Thread Yield',
    category: 'Agent & Security',
    baselineOrShipDate: 'Chrome 129 (Sep 2024)',
    probeSummary: "typeof globalThis.scheduler?.yield === 'function'",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Scheduler/yield',
    cutoffSupport: {
      '2024-06': false,
      '2025-03': true,
      '2025-11': true,
      '2026-06': true
    },
    gapConsequence: 'Pre-Sep-2024 cutoffs emit setTimeout(resolve, 0) macros that lose task queue priority behind unrelated scripts.',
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
  },
  {
    id: 'webgpu',
    name: 'WebGPU Compute & Rendering (navigator.gpu)',
    category: 'Compute & AI',
    baselineOrShipDate: 'Chrome 113 · Safari 26 · Firefox 141',
    probeSummary: "'gpu' in navigator",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API',
    cutoffSupport: {
      '2024-06': false,
      '2025-03': false,
      '2025-11': true,
      '2026-06': true
    },
    gapConsequence: 'Older cutoffs drop to WebGL2 fragment-shader GPGPU textures or single-threaded CPU TypedArray loops.',
    staleModelPattern: `const gl = canvas.getContext('webgl2');
// Pack compute tensors into RGBA32F textures and draw a fullscreen quad`,
    nativePattern: `const adapter = await navigator.gpu?.requestAdapter();
const device = await adapter?.requestDevice();
const module = device.createShaderModule({ code: wgslComputeSource });`
  },
  {
    id: 'webnn',
    name: 'WebNN Hardware ML Graph (navigator.ml)',
    category: 'Compute & AI',
    baselineOrShipDate: 'Chromium NPU / GPU Backend (2025-2026)',
    probeSummary: "'ml' in navigator",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Web_Neural_Network_API',
    cutoffSupport: {
      '2024-06': false,
      '2025-03': false,
      '2025-11': false,
      '2026-06': true
    },
    gapConsequence: 'Older models always load WASM-only inference runtimes instead of targeting OS NPU/DirectML/CoreML execution via navigator.ml.',
    staleModelPattern: `import * as ort from 'onnxruntime-web';
const session = await ort.InferenceSession.create('/model.onnx', {
  executionProviders: ['wasm']
});`,
    nativePattern: `const context = await navigator.ml.createContext({ deviceType: 'npu' });
const builder = new MLGraphBuilder(context);
const graph = await builder.build({ output });`
  },
  {
    id: 'built-in-summarizer',
    name: 'Built-in Summarizer API (On-Device)',
    category: 'Compute & AI',
    baselineOrShipDate: 'Chrome / Edge 138 (Jun 2025)',
    probeSummary: "'Summarizer' in window || Boolean(window.ai?.summarizer)",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Summarizer',
    cutoffSupport: {
      '2024-06': false,
      '2025-03': false,
      '2025-11': true,
      '2026-06': true
    },
    gapConsequence: 'Pre-mid-2025 cutoffs either proxy every page summary to a cloud API or emit the deprecated window.ai.summarizer namespace.',
    staleModelPattern: `const res = await fetch('/api/summarize', {
  method: 'POST',
  body: JSON.stringify({ text })
});`,
    nativePattern: `const opts = { type: 'key-points', format: 'plain-text', length: 'medium' };
const status = await Summarizer.availability(opts);
if (status !== 'unavailable') {
  const summarizer = await Summarizer.create(opts);
  const summary = await summarizer.summarize(text);
}`
  },
  {
    id: 'built-in-language-model',
    name: 'Built-in LanguageModel Prompt API (On-Device)',
    category: 'Compute & AI',
    baselineOrShipDate: 'Chrome 148 Desktop (2026)',
    probeSummary: "'LanguageModel' in window || Boolean(window.ai?.languageModel)",
    mdnUrl: 'https://developer.chrome.com/docs/ai/prompt-api',
    cutoffSupport: {
      '2024-06': false,
      '2025-03': false,
      '2025-11': false,
      '2026-06': true
    },
    gapConsequence: 'Pre-2026 cutoffs emit deprecated window.ai.assistant.create() calls or omit responseConstraint JSON schema enforcement.',
    staleModelPattern: `const session = await window.ai.assistant.create();
const raw = await session.prompt('Return JSON: ' + input);
const parsed = JSON.parse(raw.replace(/\`\`\`json|\\n\`\`\`/g, ''));`,
    nativePattern: `const availability = await LanguageModel.availability();
if (availability !== 'unavailable') {
  const session = await LanguageModel.create();
  const json = await session.prompt(input, { responseConstraint: schema });
  session.destroy();
}`
  },
  {
    id: 'webauthn-prf',
    name: 'WebAuthn PRF & Client Capabilities',
    category: 'Compute & AI',
    baselineOrShipDate: 'Chrome 133 / Safari 18.4 / Firefox 139 (2025)',
    probeSummary: "'PublicKeyCredential' in window",
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/PublicKeyCredential/getClientCapabilities_static',
    cutoffSupport: {
      '2024-06': false,
      '2025-03': false,
      '2025-11': true,
      '2026-06': true
    },
    gapConsequence: 'Older cutoffs ask users for separate encryption passphrases instead of deriving deterministic keys from passkey PRF assertions.',
    staleModelPattern: `const keyMaterial = await crypto.subtle.importKey(
  'raw', new TextEncoder().encode(userPassword), 'PBKDF2', false, ['deriveKey']
);`,
    nativePattern: `const caps = await PublicKeyCredential.getClientCapabilities?.();
const assertion = await navigator.credentials.get({
  publicKey: { challenge, extensions: { prf: { eval: { first: salt } } } }
});`
  }
];

function normalizeCutoff(cutoffDate) {
  if (!cutoffDate) return CUTOFF_DATES[0];
  if (!CUTOFF_DATES.includes(cutoffDate)) {
    throw new RangeError(`Unsupported cutoffDate "${cutoffDate}". Expected one of: ${CUTOFF_DATES.join(', ')}`);
  }
  return cutoffDate;
}

function classifyItem(feature, probeResult, cutoffDate) {
  const available = Boolean(probeResult?.available);
  const knownAtCutoff = Boolean(feature.cutoffSupport[cutoffDate]);

  let status = 'Browser Missing';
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

export function computeModelGapReport({
  browserResults = {},
  cutoffDate = '2024-06',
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

  const categoryBreakdown = CATEGORIES.filter((cat) => cat !== 'All').map((category) => {
    const groupItems = evaluatedAll.filter((item) => item.category === category);
    return {
      category,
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
      item.status
    ].join(' ').toLowerCase();
    return haystack.includes(query);
  });

  const filteredSummary = summarizeList(items);

  return {
    cutoffDate: normalizedCutoff,
    cutoffMeta: CUTOFF_METADATA[normalizedCutoff],
    categoryFilter: normalizedCategory,
    searchQuery: String(searchQuery || ''),
    totalCatalogCount: FEATURE_CATALOG.length,
    availableCount: overall.availableCount,
    gapCount: overall.gapCount,
    coveredCount: overall.coveredCount,
    missingCount: overall.missingCount,
    gapPct: overall.gapPct,
    filteredSummary,
    categoryBreakdown,
    items
  };
}

export function createSyntheticBrowserVector(availableIds = 'all') {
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

export function runSyncFeatureProbes(allowlistProbe = null) {
  const hasWindow = typeof window !== 'undefined';
  const hasDocument = typeof document !== 'undefined';
  const hasNavigator = typeof navigator !== 'undefined';
  const cssSupports = (expr) => {
    try {
      return typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports(expr);
    } catch {
      return false;
    }
  };
  const safeHasProp = (obj, prop) => {
    try {
      return Boolean(obj && prop in obj);
    } catch {
      return false;
    }
  };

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
    const ok = hasRule;
    return {
      available: ok,
      detail: ok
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
        detail: allowlistProbe.detail || (allowlistProbe.enforced
          ? 'Connection-Allowlist enforced natively on /probe/allowlist'
          : 'GET /api/probe-noop succeeded; Connection-Allowlist not enforced'),
        meta: allowlistProbe
      }
    : {
        available: false,
        pending: true,
        detail: 'Running live iframe probe against GET /probe/allowlist...'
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
    const ok = typeof globalThis.scheduler?.yield === 'function';
    return {
      available: ok,
      detail: ok ? 'scheduler.yield() present' : 'scheduler.yield() missing'
    };
  })();

  results['webgpu'] = (() => {
    const ok = hasNavigator && 'gpu' in navigator;
    return {
      available: ok,
      detail: ok ? 'navigator.gpu present' : 'navigator.gpu missing'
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
    const legacyAi = hasWindow && Boolean(/** @type {any} */ (window).ai?.summarizer);
    const ok = topLevel || legacyAi;
    return {
      available: ok,
      detail: topLevel
        ? 'window.Summarizer present (standard API)'
        : legacyAi
          ? 'window.ai.summarizer present (legacy namespace)'
          : 'Summarizer API missing in this browser'
    };
  })();

  results['built-in-language-model'] = (() => {
    const topLevel = hasWindow && 'LanguageModel' in window;
    const legacyAi = hasWindow && Boolean(/** @type {any} */ (window).ai?.languageModel);
    const ok = topLevel || legacyAi;
    return {
      available: ok,
      detail: topLevel
        ? 'window.LanguageModel present (standard API)'
        : legacyAi
          ? 'window.ai.languageModel present (legacy namespace)'
          : 'LanguageModel API missing in this browser'
    };
  })();

  results['webauthn-prf'] = (() => {
    const hasCred = hasWindow && 'PublicKeyCredential' in window;
    const hasCaps = hasCred && typeof PublicKeyCredential.getClientCapabilities === 'function';
    return {
      available: hasCred,
      detail: hasCred
        ? `PublicKeyCredential present (getClientCapabilities: ${hasCaps})`
        : 'PublicKeyCredential missing'
    };
  })();

  return results;
}

export function summarizeCatalogForApi() {
  return {
    totalFeatures: FEATURE_CATALOG.length,
    cutoffDates: CUTOFF_DATES,
    cutoffMetadata: CUTOFF_METADATA,
    categories: CATEGORIES.filter((c) => c !== 'All'),
    features: FEATURE_CATALOG.map((feature) => ({
      id: feature.id,
      name: feature.name,
      category: feature.category,
      baselineOrShipDate: feature.baselineOrShipDate,
      probeSummary: feature.probeSummary,
      mdnUrl: feature.mdnUrl,
      cutoffSupport: feature.cutoffSupport
    }))
  };
}
