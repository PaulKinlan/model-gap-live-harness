import type { BrowserProbeResult } from './feature-catalog.js';

export type LintSeverity = 'error' | 'warn';

export interface LintRule {
  readonly id: string;
  readonly title: string;
  readonly category: 'Deprecated / Removed API' | 'Stale Workaround';
  readonly severity: LintSeverity;
  readonly featureId: string | null;
  readonly pattern: RegExp;
  readonly reason: string;
  readonly replacement: string;
  readonly estimatedSavedBytes: number;
  readonly mdnUrl: string;
}

export interface LintFinding {
  ruleId: string;
  title: string;
  category: 'Deprecated / Removed API' | 'Stale Workaround';
  severity: LintSeverity;
  featureId: string | null;
  line: number;
  matchedText: string;
  snippet: string;
  reason: string;
  replacement: string;
  mdnUrl: string;
  estimatedSavedBytes: number;
  runtimeSupported: boolean | null;
  runtimeNote: string;
}

export interface LintReport {
  sourceBytes: number;
  findingCount: number;
  deprecatedCount: number;
  workaroundCount: number;
  replaceableNowCount: number;
  estimatedSavedBytes: number;
  estimatedSavedTokens: number;
  findings: LintFinding[];
}

export interface LinterSample {
  readonly label: string;
  readonly code: string;
}

export declare const LINT_RULES: readonly LintRule[];
export declare const LINTER_SAMPLES: Readonly<Record<string, LinterSample>>;

export declare function lintStaleWebCode(
  source: string,
  browserResults?: Record<string, BrowserProbeResult>
): LintReport;
