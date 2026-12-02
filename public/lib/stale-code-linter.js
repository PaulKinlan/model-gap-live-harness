/**
 * Pasteable stale-code anti-pattern linter.
 * Detects deprecated, removed, or hallucinated Web Platform API shapes and
 * post-cutoff JS workarounds, cross-referenced against live browser probe results.
 */

/**
 * @typedef {'error' | 'warn'} LintSeverity
 */

/**
 * @typedef {{
 *   id: string;
 *   title: string;
 *   category: 'Deprecated / Removed API' | 'Stale Workaround';
 *   severity: LintSeverity;
 *   featureId: string | null;
 *   pattern: RegExp;
 *   reason: string;
 *   replacement: string;
 *   estimatedSavedBytes: number;
 *   mdnUrl: string;
 * }} LintRule
 */

/** @type {readonly LintRule[]} */
export const LINT_RULES = [
  {
    id: 'deprecated-window-ai',
    title: 'Deprecated window.ai.* namespace',
    category: 'Deprecated / Removed API',
    severity: 'error',
    featureId: 'built-in-language-model',
    pattern: /\b(?:window\.ai|self\.ai|globalThis\.ai)\s*(?:\?\.|\.)\s*(?:assistant|languageModel|summarizer|writer|rewriter|translator|canCreateTextSession|createTextSession)\b/g,
    reason: 'Early origin-trial shapes under window.ai.* (such as window.ai.assistant or window.ai.languageModel) were replaced by top-level constructors.',
    replacement: 'Use top-level LanguageModel.availability() / LanguageModel.create() or Summarizer.availability() / Summarizer.create().',
    estimatedSavedBytes: 140,
    mdnUrl: 'https://developer.chrome.com/docs/ai/prompt-api'
  },
  {
    id: 'deprecated-languagemodel-systemprompt',
    title: 'Deprecated systemPrompt option in LanguageModel.create()',
    category: 'Deprecated / Removed API',
    severity: 'error',
    featureId: 'built-in-language-model',
    pattern: /\bLanguageModel\.create\s*\(\s*\{[^}]*\bsystemPrompt\s*:/gs,
    reason: 'LanguageModel.create({ systemPrompt }) was superseded by initialPrompts with role: "system".',
    replacement: 'Pass initialPrompts: [{ role: "system", content: "..." }] to LanguageModel.create().',
    estimatedSavedBytes: 80,
    mdnUrl: 'https://developer.chrome.com/docs/ai/prompt-api'
  },
  {
    id: 'removed-webgpu-requestadapterinfo',
    title: 'Removed GPUAdapter.requestAdapterInfo() method',
    category: 'Deprecated / Removed API',
    severity: 'error',
    featureId: 'webgpu',
    pattern: /\.requestAdapterInfo\s*\(/g,
    reason: 'Non-standard GPUAdapter.requestAdapterInfo() was removed in Chrome 131 (Nov 2024) in favor of synchronous adapter.info.',
    replacement: 'Read adapter.info directly (GPUAdapter.info attribute shipped in Chrome 127).',
    estimatedSavedBytes: 60,
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/GPUAdapter/info'
  },
  {
    id: 'deprecated-webgpu-legacy-limits',
    title: 'Deprecated WebGPU limit/attribute (maxInterStageShaderComponents / isFallbackAdapter)',
    category: 'Deprecated / Removed API',
    severity: 'error',
    featureId: 'webgpu',
    pattern: /\b(?:maxInterStageShaderComponents|adapter\.isFallbackAdapter)\b/g,
    reason: 'maxInterStageShaderComponents was removed in Chrome 135 (Apr 2025) and GPUAdapter.isFallbackAdapter was deprecated in Chrome 138 (Jun 2025) in favor of GPUAdapterInfo.isFallbackAdapter.',
    replacement: 'Read adapter.info.isFallbackAdapter and use standard maxInterStageShaderVariables.',
    estimatedSavedBytes: 64,
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API'
  },
  {
    id: 'deprecated-speculation-rules-source',
    title: 'Legacy Speculation Rules "source" field or <link rel="prerender">',
    category: 'Deprecated / Removed API',
    severity: 'warn',
    featureId: null,
    pattern: /"source"\s*:\s*"(?:list|document)"|<link\b[^>]*\brel\s*=\s*["']prerender["']|\bwindow\.SpeculationRules\b/gi,
    reason: 'Explicit "source": "list"/"document" is redundant in current Speculation Rules syntax, <link rel="prerender"> is obsolete, and window.SpeculationRules does not exist.',
    replacement: 'Use <script type="speculationrules"> with "urls" or "where" + "eagerness" directly.',
    estimatedSavedBytes: 90,
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script/type/speculationrules'
  },
  {
    id: 'renamed-css-anchor-properties',
    title: 'Renamed CSS Anchor properties (inset-area / position-try-options)',
    category: 'Deprecated / Removed API',
    severity: 'error',
    featureId: 'css-anchor-positioning',
    pattern: /\b(?:inset-area|position-try-options)\s*:/g,
    reason: 'Chrome 128 renamed position-try-options to position-try-fallbacks, and Chrome 129 renamed inset-area to position-area (deprecated in Chrome 131).',
    replacement: 'Replace inset-area with position-area and position-try-options with position-try-fallbacks.',
    estimatedSavedBytes: 40,
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/CSS/position-area'
  },
  {
    id: 'stale-floating-ui-scroll-positioning',
    title: 'Imperative scroll-listener / Floating UI tooltip positioning',
    category: 'Stale Workaround',
    severity: 'warn',
    featureId: 'css-anchor-positioning',
    pattern: /@floating-ui\/dom|\bcomputePosition\s*\(|addEventListener\s*\(\s*['"]scroll['"][\s\S]{0,220}getBoundingClientRect\s*\(/g,
    reason: 'Scroll/resize JS positioning loops emulate anchor tethering that native CSS Anchor Positioning handles on the compositor thread.',
    replacement: 'Use CSS anchor-name, position-anchor, position-area, and position-try-fallbacks.',
    estimatedSavedBytes: 420,
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_anchor_positioning'
  },
  {
    id: 'stale-modal-click-wiring',
    title: 'Imperative click listener for dialog.showModal() / backdrop rect check',
    category: 'Stale Workaround',
    severity: 'warn',
    featureId: 'invoker-commands',
    pattern: /addEventListener\s*\(\s*['"]click['"][\s\S]{0,180}\.showModal\s*\(|getBoundingClientRect\s*\(\)[\s\S]{0,220}\.close\s*\(/g,
    reason: 'Manual click listeners for opening/closing <dialog> duplicate declarative HTML Invoker Commands and <dialog closedby="any">.',
    replacement: 'Use <button commandfor="modal" command="show-modal"> and <dialog id="modal" closedby="any">.',
    estimatedSavedBytes: 260,
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Invoker_Commands_API'
  },
  {
    id: 'stale-details-accordion-loop',
    title: 'Manual <details> toggle listener loop for exclusive accordions',
    category: 'Stale Workaround',
    severity: 'warn',
    featureId: 'exclusive-details-accordion',
    pattern: /addEventListener\s*\(\s*['"]toggle['"][\s\S]{0,200}\.open\s*=\s*false/g,
    reason: 'Closing sibling <details> panels via JS toggle handlers is unnecessary once <details name="..."> is supported.',
    replacement: 'Share a matching name="..." attribute across sibling <details> elements.',
    estimatedSavedBytes: 240,
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/HTML/Element/details#name'
  },
  {
    id: 'stale-double-raf-transition',
    title: 'Double requestAnimationFrame() entry-transition hack',
    category: 'Stale Workaround',
    severity: 'warn',
    featureId: 'css-starting-style',
    pattern: /requestAnimationFrame\s*\([\s\S]{0,80}requestAnimationFrame\s*\(/g,
    reason: 'Nested requestAnimationFrame() callbacks work around display: none transition entry states that @starting-style solves declaratively.',
    replacement: 'Define initial keyframe values inside @starting-style with transition-behavior: allow-discrete.',
    estimatedSavedBytes: 180,
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/CSS/@starting-style'
  },
  {
    id: 'stale-json-deep-clone',
    title: 'JSON.parse(JSON.stringify(...)) deep clone workaround',
    category: 'Stale Workaround',
    severity: 'warn',
    featureId: 'structured-clone',
    pattern: /JSON\.parse\s*\(\s*JSON\.stringify\s*\(/g,
    reason: 'JSON round-tripping strips Date, Map, Set, RegExp, and ArrayBuffer values and throws on cyclic graphs.',
    replacement: 'Use native structuredClone(value).',
    estimatedSavedBytes: 50,
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Window/structuredClone'
  },
  {
    id: 'stale-monkeypatch-fetch-egress',
    title: 'Monkey-patching window.fetch for network egress control',
    category: 'Stale Workaround',
    severity: 'warn',
    featureId: 'connection-allowlist',
    pattern: /\bwindow\.fetch\s*=\s*/g,
    reason: 'Overriding window.fetch only intercepts JS fetch() calls and misses subresources, WebSockets, WebRTC, and navigations.',
    replacement: 'Enforce browser-level egress policy with the Connection-Allowlist HTTP response header.',
    estimatedSavedBytes: 310,
    mdnUrl: 'https://chromestatus.com/feature/5175745573945344'
  },
  {
    id: 'stale-settimeout-yield',
    title: 'setTimeout(resolve, 0) cooperative main-thread yield',
    category: 'Stale Workaround',
    severity: 'warn',
    featureId: 'scheduler-yield',
    pattern: /new\s+Promise\s*\(\s*\(?resolve\)?\s*=>\s*setTimeout\s*\(\s*resolve\s*,\s*0\s*\)\s*\)/g,
    reason: 'setTimeout(resolve, 0) loses task continuation priority behind unrelated queued macrotasks.',
    replacement: 'Use await scheduler.yield() with feature detection.',
    estimatedSavedBytes: 75,
    mdnUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Scheduler/yield'
  }
];

export const LINTER_SAMPLES = {
  'prompt-webgpu': {
    label: 'Stale Prompt API + WebGPU',
    code: `// Generated from pre-2026 training data (mixes removed & legacy APIs)
const session = await window.ai.languageModel.create();
const alt = await LanguageModel.create({
  systemPrompt: "Summarize the page in 3 bullets"
});

const adapter = await navigator.gpu?.requestAdapter();
const info = await adapter?.requestAdapterInfo();
if (adapter?.isFallbackAdapter) {
  console.warn("Software adapter; maxInterStageShaderComponents exceeded");
}`
  },
  'ui-boilerplate': {
    label: 'Stale UI Boilerplate',
    code: `import { computePosition } from "@floating-ui/dom";

/* Old Chrome 125-128 anchor syntax */
.flyout {
  inset-area: bottom span-right;
  position-try-options: flip-block;
}

btn.addEventListener("click", () => {
  dialog.showModal();
  requestAnimationFrame(() => {
    requestAnimationFrame(() => dialog.classList.add("is-visible"));
  });
});

panels.forEach((panel) => {
  panel.addEventListener("toggle", () => {
    if (panel.open) panels.forEach((o) => o !== panel && (o.open = false));
  });
});`
  },
  'speculation-egress': {
    label: 'Speculation Rules + Egress Patch',
    code: `<link rel="prerender" href="/next">
<script type="speculationrules">
{
  "prerender": [{ "source": "list", "urls": ["/next"] }]
}
</script>

// App-level egress patch + legacy clone & yield
const nativeFetch = window.fetch;
window.fetch = (url, init) => nativeFetch(url, init);

const snapshot = JSON.parse(JSON.stringify(state));
await new Promise((resolve) => setTimeout(resolve, 0));`
  }
};

/**
 * Compute 1-based line number and trimmed line snippet for a match index.
 * @param {string} source
 * @param {number} index
 * @returns {{ line: number; snippet: string }}
 */
function locateMatch(source, index) {
  const before = source.slice(0, index);
  const line = before.split('\n').length;
  const lines = source.split('\n');
  const snippet = (lines[line - 1] || '').trim().slice(0, 120);
  return { line, snippet };
}

/**
 * Lint a pasted code snippet against stale/deprecated Web Platform anti-patterns
 * and cross-reference each finding with the current browser's live probe results.
 *
 * @param {string} source
 * @param {Record<string, { available?: boolean; detail?: string }>} [browserResults]
 */
export function lintStaleWebCode(source, browserResults = {}) {
  const text = String(source || '');
  const findings = [];

  for (const rule of LINT_RULES) {
    const regex = new RegExp(rule.pattern.source, rule.pattern.flags);
    let match = regex.exec(text);
    while (match !== null) {
      const { line, snippet } = locateMatch(text, match.index);
      const probe = rule.featureId ? browserResults?.[rule.featureId] : null;
      const runtimeSupported = rule.featureId ? Boolean(probe?.available) : null;

      findings.push({
        ruleId: rule.id,
        title: rule.title,
        category: rule.category,
        severity: rule.severity,
        featureId: rule.featureId,
        line,
        matchedText: match[0].slice(0, 100),
        snippet,
        reason: rule.reason,
        replacement: rule.replacement,
        mdnUrl: rule.mdnUrl,
        estimatedSavedBytes: rule.estimatedSavedBytes,
        runtimeSupported,
        runtimeNote:
          rule.featureId === null
            ? 'Standardized syntax independent of feature probe'
            : runtimeSupported
              ? 'Native replacement is active in this browser runtime'
              : 'Native replacement not active in this browser — keep progressive fallback'
      });

      if (match.index === regex.lastIndex) {
        regex.lastIndex += 1;
      }
      match = regex.exec(text);
    }
  }

  findings.sort((a, b) => a.line - b.line || (a.severity === 'error' ? -1 : 1));

  const deprecatedCount = findings.filter((f) => f.category === 'Deprecated / Removed API').length;
  const workaroundCount = findings.filter((f) => f.category === 'Stale Workaround').length;
  const replaceableNowCount = findings.filter(
    (f) => f.category === 'Deprecated / Removed API' || f.runtimeSupported === true
  ).length;
  const estimatedSavedBytes = findings.reduce((sum, f) => sum + f.estimatedSavedBytes, 0);
  const estimatedSavedTokens = Math.round(estimatedSavedBytes / 4);

  return {
    sourceBytes: new TextEncoder().encode(text).length,
    findingCount: findings.length,
    deprecatedCount,
    workaroundCount,
    replaceableNowCount,
    estimatedSavedBytes,
    estimatedSavedTokens,
    findings
  };
}
