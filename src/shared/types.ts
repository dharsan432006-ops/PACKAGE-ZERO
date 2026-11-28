export type UserRole =
  | 'RESEARCHER'
  | 'ENGINEER'
  | 'LAB_OPERATOR'
  | 'SUPERVISOR'
  | 'INDUSTRIAL_ANALYST'
  | 'ADMIN';

export type DisclosureLevel =
  | 'STANDARD'
  | 'ADVANCED_SCIENTIFIC'
  | 'ADMINISTRATOR';

export type EpistemicCategory =
  | 'ESTABLISHED_SCIENCE'
  | 'EMERGING_TECHNOLOGY'
  | 'EXPERIMENTAL_HYPOTHESIS'
  | 'COMPUTATIONAL_APPROXIMATION'
  | 'LONG_TERM_SPECULATIVE_RESEARCH'
  | 'LONG_TERM_SPECULATIVE';

export type DataOrigin =
  | 'PUBLISHED_EXPERIMENTAL'
  | 'LITERATURE_DERIVED'
  | 'ENGINEERING_ESTIMATE'
  | 'SYNTHETIC_DEMO'
  | 'CALCULATED_SIMULATION'
  | 'MEASURED_LAB';

export type CargoCategory =
  | 'FRAGILE_ELECTRONICS'
  | 'GLASS_OPTICS'
  | 'TEMPERATURE_SENSITIVE'
  | 'MEDICAL_SUPPLIES'
  | 'GENERAL_CONSUMER';

export type LifecycleStage =
  | 'UNFORMED'
  | 'FORMATION'
  | 'PROTECTION'
  | 'ADAPTATION'
  | 'DELIVERY'
  | 'TERMINATION'
  | 'RESIDUAL_ANALYSIS'
  | 'VERIFIED_END_STATE';

export type TerminationPathwayId =
  | 'REVERSIBLE_DISASSEMBLY'
  | 'CONTROLLED_DEPOLYMERIZATION'
  | 'CHEMICAL_NEUTRALIZATION'
  | 'MATERIAL_RECOVERY'
  | 'TRANSIENT_ELECTRONIC_DEACTIVATION'
  | 'INFORMATION_ERASURE';

export type VerificationStatus =
  | 'VERIFIED_WITHIN_DETECTION_LIMITS'
  | 'NOT_VERIFIED'
  | 'INCONCLUSIVE'
  | 'FAILED_MASS_BALANCE'
  | 'INSUFFICIENT_EVIDENCE';

export type ParameterSourceType =
  | 'EXPERIMENTALLY_MEASURED'
  | 'LITERATURE_DERIVED'
  | 'ENGINEERING_ESTIMATE'
  | 'ILLUSTRATIVE_ASSUMPTION'
  | 'UNKNOWN';

export type EvidenceMaturity =
  | 'EXPERIMENTAL_DATA'
  | 'LITERATURE_VALUE'
  | 'CALCULATED_MODEL_OUTPUT'
  | 'ENGINEERING_ESTIMATE'
  | 'ILLUSTRATIVE_PRIOR'
  | 'SYNTHETIC_DEMO_RECORD';

export interface ScientificParameter {
  id: string;
  name: string;
  symbol: string;
  value: number | null;
  numericalRange?: [number, number] | null;
  unit: string;
  sourceType: ParameterSourceType;
  sourceReference: string;
  urlOrDoi: string | null;
  uncertainty: string;
  assumptions: string;
  description: string;
  applicabilityConditions: string;
  evidenceMaturity: EvidenceMaturity;
  modelVersion: string;
  lastReviewedDate: string;
  appliesToModelIds: string[];
}

export type ReferenceVerificationStatus =
  | 'LITERATURE_VERIFIED'
  | 'REQUIRES_DOI_VERIFICATION'
  | 'SCOPE_MISMATCH_FLAGGED';

export interface MaterialReference {
  title: string;
  authors: string;
  venue: string;
  year: number;
  urlOrDoi: string | null;
  supportedProperties: string;
  materialsStudied: string;
  experimentalConditions: string;
  verificationStatus: ReferenceVerificationStatus;
}

export interface MaterialCandidate {
  id: string;
  name: string;
  polymerClass: string;
  chemicalNotation: string;
  epistemicCategory: EpistemicCategory;
  dataOrigin: DataOrigin;
  confidenceLevel: 'HIGH' | 'MODERATE' | 'PRELIMINARY';
  dataProvenance: string;
  pureComponentBaselineNote?: string;
  unverifiedProperties?: string[];
  requiresVerification?: boolean;
  references: MaterialReference[];
  densityGPerCm3: number;
  youngsModulusMPa: number | null;
  yieldStrengthMPa: number | null;
  elongationAtBreakPct: number | null;
  glassTransitionC: number | null;
  ceilingTempC?: number | null;
  thermalConductivityWPerMK: number | null;
  moistureSensitivity: 'LOW' | 'MODERATE' | 'HIGH';
  wvtrGPerM2Day: number | null;
  formationEnergyJPerG: number;
  baselineRateKPerMin: number;
  activationEnergyKJPerMol: number | null;
  arrheniusPreFactorPerMin: number | null;
  triggerConditions: string;
  supportedPathways: TerminationPathwayId[];
  knownByproducts: string[];
  estimatedCostUSDPerKg: number | null;
  colorHex: string;
  roughness: number;
  metalness: number;
  opacity: number;
  limitations: string;
}

export interface EnvironmentalBoundary {
  ambientTempC: number;
  relativeHumidityPct: number;
  waterExposureEvents: number;
  soilExposureActive: boolean;
  aqueousPh: number;
  oxygenAvailability: 'AMBIENT_AEROBIC' | 'REDUCED_OXYGEN' | 'SEALED_CHAMBER';
  exposureDurationHours: number;
}

export interface PackageConfiguration {
  id: string;
  name: string;
  cargoLengthMm: number;
  cargoWidthMm: number;
  cargoHeightMm: number;
  cargoMassG: number;
  cargoCategory: CargoCategory;
  wallThicknessMm: number;
  infillFraction: number;
  materialId: string;
  includeMoistureBarrier: boolean;
  includeTransientSensor: boolean;
  includeThermalBuffer: boolean;
  ambientTempC: number;
  relativeHumidityPct: number;
  transitDurationHours: number;
  dropHeightCm: number;
  compressionLoadN: number;
  waterExposureEvents: number;
  aqueousPh?: number;
  oxygenAvailability?: 'AMBIENT_AEROBIC' | 'REDUCED_OXYGEN' | 'SEALED_CHAMBER';
  soilExposureActive?: boolean;
}

export type ModelValidationStatus =
  | 'MATHEMATICALLY_TESTED'
  | 'LITERATURE_SUPPORTED'
  | 'EXPERIMENTALLY_VALIDATED'
  | 'REDUCED_ORDER_ESTIMATE'
  | 'NOT_VALIDATED';

export interface ValidationErrorMetrics {
  mae: number;
  rmse: number;
  bias: number;
  mapePct: number | null;
  r2: number | null;
  sampleCount: number;
  minResidual?: number;
  maxResidual?: number;
  medianResidual?: number;
  stdDevResidual?: number;
  meanResidualCi95?: [number, number] | null;
}

export interface ValidationRecord {
  validationDataset: string;
  dataOrigin: DataOrigin;
  referenceValues: number[];
  predictedValues: number[];
  units: string;
  errorMetrics: ValidationErrorMetrics;
  testDate: string;
  validationNotes: string;
}

export interface ModelCalculationMetadata {
  modelId: string;
  modelName: string;
  version: string;
  equation: string;
  inputUnits: string;
  outputUnits: string;
  validityRange: string;
  validationStatus: ModelValidationStatus;
  requiredParameters: string[];
  evidenceProvenance: string;
  assumptions: string[];
  limitations: string[];
  validationRecords: ValidationRecord[];
}

export interface ComponentMassBreakdown {
  component: string;
  volumeCm3: number;
  massG: number;
  massKg: number;
  massSharePct: number;
}

export interface FormationResult {
  modelVersion: string;
  modelId: string;
  timestamp: string;
  outerLengthMm: number;
  outerWidthMm: number;
  outerHeightMm: number;
  innerLengthMm: number;
  innerWidthMm: number;
  innerHeightMm: number;
  shellVolumeCm3: number;
  latticeVolumeCm3: number;
  shellMassG: number;
  latticeMassG: number;
  barrierMassG: number;
  sensorMassG: number;
  thermalBufferMassG: number;
  totalPackageMassG: number;
  totalPackageMassKg: number;
  surfaceAreaCm2: number;
  surfaceAreaM2: number;
  estimatedFormationMinutes: number;
  formationEnergyKJ: number;
  uncertaintyMassG: number;
  components: ComponentMassBreakdown[];
  assumptions: string[];
  intermediateValues: Record<string, string>;
}

export interface ProtectionThresholds {
  maxPeakG: number;
  minCompressionSafetyFactor: number;
  maxInternalTempC: number;
  minInternalTempC: number;
  maxMoistureIngressPct: number;
}

export interface SubModelDetail {
  id: string;
  name: string;
  equation: string;
  inputsSummary: string;
  outputSummary: string;
  units: string;
  validityRange: string;
  assumptions: string[];
  limitations: string[];
}

export interface ProtectionResult {
  modelVersion: string;
  modelId: string;
  timestamp: string;
  epistemicMaturity: EpistemicCategory;
  cargoCategory: CargoCategory;
  thresholds: ProtectionThresholds;
  estimatedPeakG: number;
  impactPass: boolean;
  bucklingCriticalLoadN: number;
  eulerBeamMaxDeflectionMm: number;
  compressionSafetyFactor: number;
  compressionPass: boolean;
  thermalLagHours: number;
  estimatedPeakInternalTempC: number;
  thermalPass: boolean;
  moistureIngressPct: number;
  moisturePass: boolean;
  vibrationTransmissibility: number;
  overallStructuralIntegrityPct: number;
  overallStatus: 'PASS_WITHIN_APPROXIMATION' | 'MARGINAL_RISK' | 'EXCEEDS_THRESHOLD';
  unknownPropertyFlags: string[];
  incompleteDataWarning?: string;
  uncertaintyBounds: {
    estimatedPeakGRange: [number, number];
    bucklingLoadRangeN: [number, number];
    moistureIngressRangePct: [number, number];
  };
  subModels: SubModelDetail[];
  assumptions: string[];
  modelDisclaimer: string;
}

export interface MaterialCompatibilityCheck {
  checkName: string;
  status: 'COMPATIBLE' | 'CAUTION' | 'INCOMPATIBLE' | 'INSUFFICIENT_DATA';
  detail: string;
}

export interface MaterialIntelligenceResult {
  modelId: string;
  modelVersion: string;
  datasetVersion: string;
  timestamp: string;
  materialId: string;
  materialName: string;
  epistemicMaturity: EpistemicCategory;
  dataOrigin: DataOrigin;
  unknownPropertyFlags: string[];
  compatibilityChecks: MaterialCompatibilityCheck[];
  lifecycleStateAssessment: {
    polymerClass: string;
    chemicalNotation: string;
    structuralRoleSuitability: string;
    barrierSynergyNote: string;
  };
  modeledRulEstimate: {
    estimatedHours: number;
    confidenceLabel: 'REDUCED_ORDER_BOUNDED' | 'LOW_CONFIDENCE_MISSING_DATA';
    limitingFactor: string;
    note: string;
  };
  environmentalTriggers: Array<{
    pathwayId: TerminationPathwayId;
    triggerDescription: string;
    supportedByMaterial: boolean;
  }>;
  assumptions: string[];
  limitations: string[];
}

export interface LifecycleStageSnapshot {
  stage: LifecycleStage;
  elapsedHours: number;
  materialStateLabel: string;
  entryConditions: string;
  exitConditions: string;
  requiredParameters: string[];
  validationPassed: boolean;
  validationMessage: string;
  engineSource: string;
  remainingMassG: number;
  recoveredMassG: number;
  dissolvedOrVolatileMassG: number;
  cumulativeEnergyKJ: number;
  ambientTempC: number;
  relativeHumidityPct: number;
  structuralIntegrityPct: number;
  crosslinkFraction: number;
  remainingUsefulLifeHours: number;
  uncertaintyMassG: number;
  transformationEvent: string;
}

export interface MonteCarloStats {
  mean: number;
  stdDev: number;
  p5: number;
  p25: number;
  p50: number;
  p75: number;
  p95: number;
  units: string;
}

export interface MonteCarloHistogramBin {
  binLabel: string;
  count: number;
}

export interface MonteCarloResult {
  seed: number;
  iterations: number;
  modelVersion: string;
  datasetVersion: string;
  timestamp: string;
  distributionAssumptions: string[];
  residualMassStats: MonteCarloStats;
  recoveryEfficiencyStats: MonteCarloStats;
  transformationTimeStats: MonteCarloStats;
  energyConsumptionStats: MonteCarloStats;
  residualHistogram: MonteCarloHistogramBin[];
  recoveryHistogram: MonteCarloHistogramBin[];
  timeHistogram: MonteCarloHistogramBin[];
  energyHistogram: MonteCarloHistogramBin[];
}

export interface LifecycleSimulationRun {
  id: string;
  modelVersion: string;
  datasetVersion: string;
  seed: number;
  iterations: number;
  timestamp: string;
  dataOrigin: DataOrigin;
  configName: string;
  materialId: string;
  materialName: string;
  initialPackageMassG: number;
  terminationPathway: TerminationPathwayId;
  terminationTempC: number;
  parameterSnapshot?: {
    config: PackageConfiguration;
    parameterIds: string[];
    units: Record<string, string>;
  };
  snapshots: LifecycleStageSnapshot[];
  kineticCurve: Array<{
    timeMin: number;
    remainingMassG: number;
    ciLowerG: number;
    ciUpperG: number;
    recoveredMassG: number;
  }>;
  monteCarlo: MonteCarloResult;
  summary: {
    totalEnergyKJ: number;
    finalRemainingMassG: number;
    finalRecoveredMassG: number;
    finalUnaccountedMassG: number;
    terminationDurationMin: number;
    monteCarloTrials: number;
  };
}

export interface TerminationPathwayResult {
  pathwayId: TerminationPathwayId;
  label: string;
  classification:
    | 'PHYSICAL_SEPARATION'
    | 'CHEMICAL_TRANSFORMATION'
    | 'DEPOLYMERIZATION'
    | 'DISSOLUTION'
    | 'MATERIAL_RECOVERY'
    | 'INFORMATION_DEACTIVATION';
  mechanismSummary: string;
  epistemicCategory: EpistemicCategory;
  initialMassG: number;
  transformationConditions: string;
  estimatedRemainingMassG: number;
  estimatedRecoveredMassG: number;
  estimatedDissolvedOrEffluentG: number;
  estimatedUnaccountedMassG: number;
  recoveryEfficiencyPct: number;
  energyConsumptionKJ: number;
  processingTimeMin: number;
  environmentalReleaseNotes: string;
  releaseRiskLevel: 'LOW' | 'MODERATE' | 'REQUIRES_CONTAINMENT';
  uncertainty95PctG: number;
  kEffectivePerMin: number;
  feasibleForMaterial: boolean;
  parameterProvenance?: ScientificParameter[];
}

export type MassUnit = 'g' | 'kg' | 'mg';
export type SampleBasis = 'DRY_BASIS' | 'AS_RECEIVED' | 'OVEN_DRIED';

export interface VerificationInput {
  runId: string;
  materialId: string;
  dataOrigin: DataOrigin;
  massUnit?: MassUnit;
  sampleBasis?: SampleBasis;
  recoveredSampleBasis?: SampleBasis;
  initialMassG: number;
  recoveredMassG: number;
  measuredResidualMassG: number;
  balanceUncertaintyG: number;
  samplingUncertaintyG?: number;
  analyticalLodMgPerKg: number;
  analyticalLoqMgPerKg: number;
  acceptanceTolerancePct: number;
  gcmsPerformed: boolean;
  ftirPerformed: boolean;
  electronicTracesDetected: boolean;
  informationReadbackCleared: boolean;
  energyConsumedKJ: number;
  environmentalReleaseConfirmed: boolean;
  operatorNotes: string;
}

export interface VerificationUncertaintyBreakdown {
  instrumentUncertaintyG: number;
  samplingUncertaintyG: number;
  modelUncertaintyG: number;
  parameterUncertaintyG: number;
  combinedUncertaintyG: number;
}

export interface VerificationResult {
  id: string;
  timestamp: string;
  modelVersion: string;
  normalizedUnits: 'g';
  sampleBasis: SampleBasis;
  input: VerificationInput;
  unaccountedMassG: number;
  massDiscrepancyPct: number;
  propagatedUncertaintyG: number;
  uncertaintyBreakdown?: VerificationUncertaintyBreakdown;
  uncertaintyMethodology: string;
  limitations: string[];
  confidenceInterval95G: [number, number];
  residualPpm: number;
  belowLod: boolean;
  belowLoq: boolean;
  analyticalInterpretation: string;
  status: VerificationStatus;
  statusRationale: string[];
  missingEvidenceFlags: string[];
  calculationSteps: string[];
}

export interface LabMeasurement {
  id: string;
  recordedAt: string;
  recordedBy: string;
  sampleCode: string;
  dataOrigin: DataOrigin;
  ambientTempC: number;
  relativeHumidityPct: number;
  initialMassG: number;
  recoveredMassG: number;
  measuredResidualMassG: number;
  simulatedPredictedResidualG?: number;
  instrumentUsed: string;
  anomalyFlagged: boolean;
  anomalyNotes: string;
}

export interface ExperimentProtocol {
  id: string;
  title: string;
  hypothesis: string;
  objective: string;
  materialId: string;
  epistemicCategory: EpistemicCategory;
  dataOrigin: DataOrigin;
  independentVariables: string[];
  dependentVariables: string[];
  controlConditions: string;
  procedureSteps: string[];
  measurementInstruments: string[];
  expectedOutcomes: string;
  failureCriteria: string;
  safetyConsiderations: string;
  attachedSimulationId?: string;
  contradictoryEvidence?: string;
  modelVersion?: string;
  datasetVersion?: string;
  provenanceSnapshot?: string[];
  limitations?: string[];
  status: 'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'IN_EXECUTION' | 'COMPLETED' | 'FAILED' | 'REJECTED';
  isConfidential: boolean;
  createdBy: string;
  approvedBy?: string;
  updatedAt: string;
  measurements: LabMeasurement[];
}

export interface AuditLogEntry {
  id: string;
  eventId?: string;
  timestamp: string;
  actorName: string;
  actorRoles: UserRole[];
  action: string;
  resource: string;
  outcome: 'ALLOWED' | 'DENIED';
  source: 'BACKEND_SERVER' | 'BROWSER_SESSION_CACHE';
  details: string;
  previousValue?: unknown;
  newValue?: unknown;
  requestContext?: {
    method?: string;
    path?: string;
    ip?: string;
  };
}

export interface SensitivityParameterResult {
  parameter: string;
  parameterKey: string;
  baselineValue: string;
  lowOutput: number;
  highOutput: number;
  swingMagnitude: number;
  normalizedSensitivityPct: number;
  explanation: string;
}

export interface SensitivityAnalysisResponse {
  targetMetric: 'residualMassG' | 'protectionPeakG' | 'transformationTimeMin' | 'energyConsumptionKJ' | 'recoveryEfficiencyPct';
  targetUnits: string;
  baselineValue: number;
  rankedParameters: SensitivityParameterResult[];
}

export interface ModelValidationDataPoint {
  label: string;
  referenceValue: number;
  predictedValue: number;
  residual: number;
  absError: number;
  pctError: number | null;
}

export type ValidationOutcome =
  | 'NOT_VALIDATED'
  | 'SYNTHETIC_BENCHMARK_ONLY'
  | 'CRITERIA_MET_LITERATURE_OR_LAB'
  | 'CRITERIA_FAILED';

export interface ModelValidationRequest {
  datasetName: string;
  datasetVersion?: string;
  modelId: string;
  dataOrigin: DataOrigin;
  units: string;
  independentVariable?: string;
  dependentVariable?: string;
  validationCriteria?: {
    maxRmse?: number;
    minR2?: number;
  };
  points: Array<{
    label: string;
    referenceValue: number;
    predictedValue?: number;
    timeMin?: number;
    initialMassG?: number;
    terminationTempC?: number;
    materialId?: string;
    pathwayId?: TerminationPathwayId;
  }>;
  notes?: string;
}

export interface ModelValidationResponse {
  id?: string;
  datasetName: string;
  datasetVersion: string;
  modelId: string;
  modelVersion: string;
  dataOrigin: DataOrigin;
  units: string;
  independentVariable: string;
  dependentVariable: string;
  evaluatedAt: string;
  parameterSnapshot: string[];
  validationOutcome: ValidationOutcome;
  validationCriteria?: {
    maxRmse?: number;
    minR2?: number;
  };
  points: ModelValidationDataPoint[];
  metrics: ValidationErrorMetrics;
  interpretationNotes: string[];
  epistemicDisclaimer: string;
}

export interface OptimizationCandidate {
  id: string;
  materialId: string;
  materialName: string;
  wallThicknessMm: number;
  infillFraction: number;
  totalPackageMassG: number;
  uncertaintyMassG: number;
  estimatedPeakG: number;
  compressionSafetyFactor: number;
  totalEnergyKJ: number;
  finalRemainingMassG: number;
  recoveryEfficiencyPct: number;
  feasible: boolean;
  paretoOptimal: boolean;
  constraintNotes: string[];
}

export interface OptimizationRequest {
  config: PackageConfiguration;
  pathwayId: TerminationPathwayId;
  terminationTempC: number;
  materialIds?: string[];
  wallMinMm?: number;
  wallMaxMm?: number;
  wallSteps?: number;
  infillMin?: number;
  infillMax?: number;
  infillSteps?: number;
  maxPeakGOverride?: number;
  minCompressionSfOverride?: number;
}

export interface OptimizationResponse {
  id?: string;
  evaluatedAt: string;
  modelVersion: string;
  datasetVersion: string;
  evaluatedCount: number;
  feasibleCount: number;
  paretoCount: number;
  constraints: {
    maxPeakG: number;
    minCompressionSafetyFactor: number;
    pathwayId: TerminationPathwayId;
    terminationTempC: number;
  };
  objectiveDirections: {
    minimize: string[];
    maximize: string[];
  };
  uncertaintyDisclosure: string;
  assumptions: string[];
  candidates: OptimizationCandidate[];
  paretoFrontier: OptimizationCandidate[];
}

export interface AssistantFinding {
  id: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  category:
    | 'MASS_BALANCE'
    | 'THERMODYNAMIC_LIMIT'
    | 'EVIDENCE_GAP'
    | 'PATHWAY_COMPARISON'
    | 'UNCERTAINTY_EXPLANATION'
    | 'PARAMETER_VALIDATION'
    | 'NEXT_EXPERIMENT';
  title: string;
  explanation: string;
  evidenceBasis: string;
  recommendedAction: string;
}

export interface AssistantAnalysisResponse {
  generatedAt: string;
  engineMode: 'DETERMINISTIC_ANALYTICAL_V2';
  questionAnswered?: string;
  directAnswer?: string;
  summary: string;
  findings: AssistantFinding[];
}
