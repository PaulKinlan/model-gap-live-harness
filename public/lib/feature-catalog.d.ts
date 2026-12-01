export type CutoffDate = '2024-06' | '2025-03' | '2025-11' | '2026-06';
export type FeatureCategory = 'HTML / CSS' | 'Agent & Security' | 'Compute & AI';
export type CategoryFilter = 'All' | FeatureCategory;
export type GapStatusLabel = 'Model Gap (Blind Spot)' | 'Covered by Cutoff' | 'Browser Missing';
export type GapStatusKey = 'gap' | 'covered' | 'missing';

export interface CutoffMeta {
  id: CutoffDate;
  label: string;
  summary: string;
}

export interface FeatureCatalogEntry {
  readonly id: string;
  readonly name: string;
  readonly category: FeatureCategory;
  readonly baselineOrShipDate: string;
  readonly probeSummary: string;
  readonly mdnUrl: string;
  readonly cutoffSupport: Readonly<Record<CutoffDate, boolean>>;
  readonly gapConsequence: string;
  readonly staleModelPattern: string;
  readonly nativePattern: string;
}

export interface BrowserProbeResult {
  available: boolean;
  pending?: boolean;
  detail?: string;
  meta?: Record<string, unknown> | null;
}

export interface EvaluatedFeature extends FeatureCatalogEntry {
  available: boolean;
  knownAtCutoff: boolean;
  status: GapStatusLabel;
  statusKey: GapStatusKey;
  pending: boolean;
  probeDetail: string;
  probeMeta: Record<string, unknown> | null;
}

export interface GapSummaryCounts {
  totalCount: number;
  availableCount: number;
  gapCount: number;
  coveredCount: number;
  missingCount: number;
  gapPct: number;
}

export interface CategoryBreakdown extends GapSummaryCounts {
  category: FeatureCategory;
}

export interface ModelGapReport {
  cutoffDate: CutoffDate;
  cutoffMeta: CutoffMeta;
  categoryFilter: string;
  searchQuery: string;
  totalCatalogCount: number;
  availableCount: number;
  gapCount: number;
  coveredCount: number;
  missingCount: number;
  gapPct: number;
  filteredSummary: GapSummaryCounts;
  categoryBreakdown: CategoryBreakdown[];
  items: EvaluatedFeature[];
}

export declare const CUTOFF_DATES: readonly CutoffDate[];
export declare const CUTOFF_METADATA: Readonly<Record<CutoffDate, CutoffMeta>>;
export declare const CATEGORIES: readonly CategoryFilter[];
export declare const FEATURE_CATALOG: readonly FeatureCatalogEntry[];

export declare function computeModelGapReport(options?: {
  browserResults?: Record<string, BrowserProbeResult>;
  cutoffDate?: CutoffDate;
  categoryFilter?: CategoryFilter | string;
  searchQuery?: string;
}): ModelGapReport;

export declare function createSyntheticBrowserVector(
  availableIds?: 'all' | string[]
): Record<string, BrowserProbeResult>;

export declare function runSyncFeatureProbes(
  allowlistProbe?: { enforced: boolean; pending?: boolean; detail?: string; [key: string]: unknown } | null
): Record<string, BrowserProbeResult>;

export declare function summarizeCatalogForApi(): {
  totalFeatures: number;
  cutoffDates: readonly CutoffDate[];
  cutoffMetadata: Readonly<Record<CutoffDate, CutoffMeta>>;
  categories: readonly FeatureCategory[];
  features: Array<{
    id: string;
    name: string;
    category: FeatureCategory;
    baselineOrShipDate: string;
    probeSummary: string;
    mdnUrl: string;
    cutoffSupport: Readonly<Record<CutoffDate, boolean>>;
  }>;
};
