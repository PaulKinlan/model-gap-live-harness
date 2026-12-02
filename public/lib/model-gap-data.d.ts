export interface PublishedModelCutoff {
  readonly vendor: string;
  readonly model: string;
  readonly cutoff: string;
  readonly cutoffLabel: string;
  readonly card: string;
}

export interface ChromeMilestoneRelease {
  readonly m: number;
  readonly date: string;
  readonly features: readonly string[];
}

export interface ModelGapDataset {
  readonly updated: string;
  readonly cutoffBasis: string;
  readonly note: string;
  readonly models: readonly PublishedModelCutoff[];
  readonly chromeMilestones: readonly ChromeMilestoneRelease[];
}

export declare const MODEL_GAP_DATASET: ModelGapDataset;
