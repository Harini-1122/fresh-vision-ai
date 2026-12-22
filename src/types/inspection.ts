export type FreshnessLabel = 'Fresh' | 'Rotten' | 'Uncertain';

export type ActionDisposition = 'Approve for Sale' | 'Inspect Manually' | 'Quarantine / Reject';

export type GradCamColormap = 'jet' | 'turbo' | 'viridis' | 'inferno';

export type ViewerMode = 'overlay' | 'original' | 'split';

export type NavTab = 'inspect' | 'architecture' | 'training' | 'evaluation' | 'validation';

export interface ClassProbability {
  label: string;
  probability: number;
}

export interface AttentionRegion {
  x: number;
  y: number;
  radius: number;
  intensity: number;
  label: string;
}

export interface InspectionResponse {
  isValidProduce: boolean;
  rejectionReason: string;
  produceType: string;
  freshness: FreshnessLabel;
  predictedClass: string;
  confidence: number;
  surfaceQualityScore: number;
  topClasses: ClassProbability[];
  visualIndicators: string[];
  shelfLifeEstimate: string;
  storageRecommendation: string;
  actionDisposition: ActionDisposition;
  attentionRegions: AttentionRegion[];
  inferenceMs: number;
  mimeType: string;
  decodedBytes: number;
  modelUsed: string;
}

export interface InspectionRecord extends InspectionResponse {
  id: string;
  sampleName: string;
  timestamp: string;
  imageUrl: string;
  thumbnailDataUrl: string;
  notes: string;
  sourceImageRefUrl?: string;
  syncedToCloud?: boolean;
}

export interface SampleProduceItem {
  id: string;
  name: string;
  expectedLabel: FreshnessLabel;
  produceType: string;
  description: string;
  src: string;
}

export interface DatasetClassRow {
  id: string;
  produceType: string;
  freshCount: number;
  rottenCount: number;
  totalCount: number;
  keyFreshCue: string;
  keyRotCue: string;
  challenge: string;
}

export interface ArchitectureLayer {
  id: string;
  name: string;
  kind: 'input' | 'conv' | 'mbconv' | 'head' | 'output';
  inputShape: string;
  outputShape: string;
  params: string;
  trainableStage1: boolean;
  trainableStage2: boolean;
  gradCamTarget?: boolean;
  summary: string;
}

export interface TrainingEpoch {
  epoch: number;
  stage: 1 | 2;
  trainAcc: number;
  valAcc: number;
  trainLoss: number;
  valLoss: number;
  lr: number;
}

export interface PerClassMetric {
  label: string;
  produceType: string;
  condition: 'Fresh' | 'Rotten';
  precision: number;
  recall: number;
  f1: number;
  support: number;
}

export interface ModelComparisonRow {
  model: string;
  params: string;
  inputSize: string;
  valAccuracy: number;
  macroF1: number;
  inferenceMsCpu: number;
  top1Notes: string;
}
