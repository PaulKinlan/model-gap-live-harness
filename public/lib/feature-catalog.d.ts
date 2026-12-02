import type { ChromeMilestoneRelease, PublishedModelCutoff } from './model-gap-data.js';

export type PresetCutoffDate = '2024-06' | '2025-03' | '2025-11' | '2026-06';
export type CutoffDate = PresetCutoffDate | string;
export type FeatureCategory = 'HTML / CSS' | 'Agent & Security' | 'Compute & AI';
export type CategoryFilter = 'All' | FeatureCategory;
export type BaselineStatus = 'widely' | 'newly' | false;
export type GapStatusLabel = 'Model Gap (Blind Spot)' | 'Covered by Cutoff' | 'Browser Missing';
export type GapStatusKey = 'gap' | 'covered' | 'missing';

export interface DatasetMeta {
  readonly updated: string;
  readonly cutoffBasis: string;
  readonly note: string;
  readonly modelCount: number;
  readonly milestoneCount: number;
}

export interface CutoffMeta {
  id: string;
  label: string;
  summary: string;
  vendor?: string | null;
  model?: string | null;
  card?: string | null;
}

export interface ChromeReleaseDelta {
  cutoffCeiling: string;
  milestonesAfterCutoff: number;
  featuresAfterCutoff: number;
  firstMilestoneAfter: { m: number; date: string } | null;
  latestMilestone: { m: number; date: string } | null;
}

export interface FeatureCatalogEntry {
  readonly id: string;
  readonly name: string;
  readonly category: FeatureCategory;
  readonly baseline: BaselineStatus;
  readonly shipDate: string;
  readonly baselineDate: string | null;
  readonly effectiveDate: string;
  readonly chromeMilestone: number | null;
  readonly chromeFeatureSlug: string | null;
  readonly baselineOrShipDate: string;
  readonly probeSummary: string;
  readonly mdnUrl: string;
  readonly cutoffSupport: Readonly<Record<PresetCutoffDate, boolean>>;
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
  cutoffDate: string;
  cutoffMeta: CutoffMeta;
  categoryFilter: string;
  searchQuery: string;
  totalCatalogCount: number;
  availableCount: number;
  baselineAvailableCount: number;
  nonBaselineAvailableCount: number;
  gapCount: number;
  baselineGapCount: number;
  nonBaselineGapCount: number;
  coveredCount: number;
  missingCount: number;
  gapPct: number;
  chromeReleaseDelta: ChromeReleaseDelta;
  filteredSummary: GapSummaryCounts;
  categoryBreakdown: CategoryBreakdown[];
  allItems: EvaluatedFeature[];
  items: EvaluatedFeature[];
}

export declare const DATASET_META: DatasetMeta;
export declare const PUBLISHED_MODELS: readonly PublishedModelCutoff[];
export declare const CHROME_MILESTONES: readonly ChromeMilestoneRelease[];
export declare const CUTOFF_DATES: readonly PresetCutoffDate[];
export declare const CUTOFF_METADATA: Readonly<Record<string, CutoffMeta>>;
export declare const CATEGORIES: readonly CategoryFilter[];
export declare const FEATURE_CATALOG: readonly FeatureCatalogEntry[];

export declare function cutoffToComparisonDate(cutoffDate: string): string;
export declare function isCoveredAtCutoff(effectiveDate: string, cutoffDate: string): boolean;
export declare function isBaselineFeature(feature: { baseline?: BaselineStatus }): boolean;
export declare function summarizeMilestonesAfterCutoff(cutoffDate: string): ChromeReleaseDelta;

export declare function computeModelGapReport(options?: {
  browserResults?: Record<string, BrowserProbeResult>;
  cutoffDate?: CutoffDate;
  modelName?: string | null;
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
  datasetMeta: DatasetMeta;
  publishedModelsCount: number;
  chromeMilestonesCount: number;
  cutoffDates: readonly PresetCutoffDate[];
  cutoffMetadata: Readonly<Record<string, CutoffMeta>>;
  categories: readonly FeatureCategory[];
  features: Array<{
    id: string;
    name: string;
    category: FeatureCategory;
    baseline: BaselineStatus;
    shipDate: string;
    baselineDate: string | null;
    effectiveDate: string;
    chromeMilestone: number | null;
    chromeFeatureSlug: string | null;
    baselineOrShipDate: string;
    probeSummary: string;
    mdnUrl: string;
    cutoffSupport: Readonly<Record<PresetCutoffDate, boolean>>;
  }>;
};
