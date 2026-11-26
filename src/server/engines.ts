import { DATASET_VERSION } from '../shared/modelRegistry';
import {
  ENGINE_PARAMETER_PROVENANCE,
  PATHWAY_PARAMETER_PROVENANCE,
} from '../shared/parameterProvenance';
import { SEED_MATERIALS } from '../shared/seedData';
import type {
  AssistantAnalysisResponse,
  AssistantFinding,
  CargoCategory,
  ComponentMassBreakdown,
  EnvironmentalBoundary,
  FormationResult,
  LifecycleSimulationRun,
  LifecycleStageSnapshot,
  MaterialCandidate,
  ModelValidationDataPoint,
  ModelValidationRequest,
  ModelValidationResponse,
  MonteCarloHistogramBin,
  MonteCarloResult,
  MonteCarloStats,
  OptimizationCandidate,
  OptimizationRequest,
  OptimizationResponse,
  PackageConfiguration,
  ProtectionResult,
  ProtectionThresholds,
  SensitivityAnalysisResponse,
  SensitivityParameterResult,
  SubModelDetail,
  TerminationPathwayId,
  TerminationPathwayResult,
  VerificationInput,
  VerificationResult,
  VerificationStatus,
} from '../shared/types';

export const ENGINE_VERSION = '2.1.0';
const GAS_CONSTANT_KJ_MOL_K = 0.0083144626; // kJ / (mol·K)

export class MaterialResolutionError extends Error {
  readonly statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = 'MaterialResolutionError';
  }
}

// Seeded PRNG (Mulberry32) for deterministic Monte Carlo simulations
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleGaussian(rng: () => number, mean: number, stdDev: number): number {
  const u1 = Math.max(1e-9, rng());
  const u2 = rng();
  const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return mean + z0 * stdDev;
}

function round(val: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

function assertFinitePositive(value: number, label: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be a finite positive number (received ${value}).`);
  }
}

function assertFiniteNonNegative(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${label} must be a finite non-negative number (received ${value}).`);
  }
}

export function validatePackageConfig(config: PackageConfiguration): void {
  if (!config || typeof config !== 'object') {
    throw new Error('Package configuration payload is required.');
  }
  assertFinitePositive(config.cargoLengthMm, 'Cargo length (mm)');
  assertFinitePositive(config.cargoWidthMm, 'Cargo width (mm)');
  assertFinitePositive(config.cargoHeightMm, 'Cargo height (mm)');
  assertFinitePositive(config.cargoMassG, 'Cargo mass (g)');
  assertFinitePositive(config.wallThicknessMm, 'Shell wall thickness (mm)');
  if (!Number.isFinite(config.infillFraction) || config.infillFraction < 0.05 || config.infillFraction > 0.95) {
    throw new Error('Cellular infill fraction must be between 0.05 and 0.95.');
  }
  assertFinitePositive(config.transitDurationHours, 'Transit duration (hours)');
  assertFinitePositive(config.dropHeightCm, 'Drop height (cm)');
  assertFiniteNonNegative(config.compressionLoadN, 'Compression load (N)');
  if (!Number.isFinite(config.ambientTempC) || config.ambientTempC < -60 || config.ambientTempC > 120) {
    throw new Error('Ambient temperature must be between -60 °C and 120 °C.');
  }
  if (!Number.isFinite(config.relativeHumidityPct) || config.relativeHumidityPct < 0 || config.relativeHumidityPct > 100) {
    throw new Error('Relative humidity must be between 0% and 100%.');
  }
  if (config.waterExposureEvents !== undefined) {
    assertFiniteNonNegative(config.waterExposureEvents, 'Water exposure events');
  }
  if (config.aqueousPh !== undefined && (!Number.isFinite(config.aqueousPh) || config.aqueousPh < 0 || config.aqueousPh > 14)) {
    throw new Error('Aqueous pH must be between 0 and 14.');
  }
}

export function resolveMaterial(materialId: string, customMaterials: MaterialCandidate[] = []): MaterialCandidate {
  if (typeof materialId !== 'string' || materialId.trim().length === 0) {
    throw new MaterialResolutionError('Material ID is required and cannot be empty.');
  }
  const normalizedId = materialId.trim();
  const all = [...SEED_MATERIALS, ...(Array.isArray(customMaterials) ? customMaterials : [])];
  const found = all.find((m) => m.id === normalizedId);
  if (!found) {
    throw new MaterialResolutionError(
      `Unknown materialId '${normalizedId}'. Refusing silent substitution with a default material.`
    );
  }
  if (!Number.isFinite(found.densityGPerCm3) || found.densityGPerCm3 <= 0) {
    throw new MaterialResolutionError(`Invalid material density for ${found.name}.`);
  }
  return found;
}

// ---------------------------------------------------------------------------
// ENGINE 1: FORMATION ENGINE (SI internal calculations + component accounting)
// ---------------------------------------------------------------------------
export function computeFormation(
  config: PackageConfiguration,
  material: MaterialCandidate
): FormationResult {
  validatePackageConfig(config);
  assertFinitePositive(material.densityGPerCm3, 'Material density (g/cm³)');

  // Convert mm -> m internally (SI)
  const clearanceM = 0.012; // 12 mm symmetric cushion clearance
  const wallM = config.wallThicknessMm / 1000;
  const cargoLM = config.cargoLengthMm / 1000;
  const cargoWM = config.cargoWidthMm / 1000;
  const cargoHM = config.cargoHeightMm / 1000;

  const innerLM = cargoLM + 2 * clearanceM;
  const innerWM = cargoWM + 2 * clearanceM;
  const innerHM = cargoHM + 2 * clearanceM;

  const outerLM = innerLM + 2 * wallM;
  const outerWM = innerWM + 2 * wallM;
  const outerHM = innerHM + 2 * wallM;

  const outerVolM3 = outerLM * outerWM * outerHM;
  const innerVolM3 = innerLM * innerWM * innerHM;
  const cargoVolM3 = cargoLM * cargoWM * cargoHM;

  const shellVolM3 = Math.max(1e-7, outerVolM3 - innerVolM3);
  const cushionCavityM3 = Math.max(1e-7, innerVolM3 - cargoVolM3);
  const latticeVolM3 = cushionCavityM3 * config.infillFraction;

  // Convert density g/cm³ -> kg/m³ (multiply by 1000)
  const densityKgM3 = material.densityGPerCm3 * 1000;
  const shellMassKg = shellVolM3 * densityKgM3;
  const latticeMassKg = latticeVolM3 * densityKgM3;

  const surfaceAreaM2 = 2 * (outerLM * outerWM + outerLM * outerHM + outerWM * outerHM);
  const surfaceAreaCm2 = surfaceAreaM2 * 10000;

  // Auxiliary functional components
  // 45 µm hydrophobic wax barrier (~950 kg/m³ -> 0.04275 kg/m²)
  const barrierVolM3 = config.includeMoistureBarrier ? surfaceAreaM2 * 45e-6 : 0;
  const barrierMassKg = config.includeMoistureBarrier ? barrierVolM3 * 950 : 0;

  // Mg/PVA transient conductor trace (~0.68 g = 0.00068 kg)
  const sensorMassKg = config.includeTransientSensor ? 0.00068 : 0;
  const sensorVolM3 = config.includeTransientSensor ? sensorMassKg / 1740 : 0;

  // n-Eicosane PCM pad (~0.45 kg/m² over lid area)
  const lidAreaM2 = innerLM * innerWM;
  const thermalBufferMassKg = config.includeThermalBuffer ? Math.max(0.008, lidAreaM2 * 0.45) : 0;
  const thermalBufferVolM3 = config.includeThermalBuffer ? thermalBufferMassKg / 790 : 0;

  const totalMassKg = shellMassKg + latticeMassKg + barrierMassKg + sensorMassKg + thermalBufferMassKg;
  const totalMassG = totalMassKg * 1000;

  const polymerMassG = (shellMassKg + latticeMassKg) * 1000;
  const formationEnergyKJ =
    (polymerMassG * material.formationEnergyJPerG) / 1000 +
    (config.includeMoistureBarrier ? 2.4 : 0) +
    (config.includeTransientSensor ? 1.1 : 0);

  const estimatedFormationMinutes =
    4.5 + config.wallThicknessMm * 1.35 + polymerMassG * 0.018 + (config.includeMoistureBarrier ? 3.5 : 0);

  const uncertaintyMassG = totalMassG * 0.035;

  const rawComponents: Array<{ component: string; volCm3: number; massG: number }> = [
    { component: 'Outer Structural Shell', volCm3: shellVolM3 * 1e6, massG: shellMassKg * 1000 },
    { component: 'Cellular Cushion Lattice', volCm3: latticeVolM3 * 1e6, massG: latticeMassKg * 1000 },
  ];
  if (config.includeMoistureBarrier) {
    rawComponents.push({
      component: 'Hydrophobic Barrier Film (45 µm)',
      volCm3: barrierVolM3 * 1e6,
      massG: barrierMassKg * 1000,
    });
  }
  if (config.includeTransientSensor) {
    rawComponents.push({
      component: 'Transient Mg/SiO2 Sensor Trace',
      volCm3: sensorVolM3 * 1e6,
      massG: sensorMassKg * 1000,
    });
  }
  if (config.includeThermalBuffer) {
    rawComponents.push({
      component: 'n-Eicosane PCM Thermal Pad',
      volCm3: thermalBufferVolM3 * 1e6,
      massG: thermalBufferMassKg * 1000,
    });
  }

  const components: ComponentMassBreakdown[] = rawComponents.map((c) => ({
    component: c.component,
    volumeCm3: round(c.volCm3, 3),
    massG: round(c.massG, 3),
    massKg: round(c.massG / 1000, 6),
    massSharePct: round((c.massG / Math.max(1e-6, totalMassG)) * 100, 2),
  }));

  return {
    modelVersion: ENGINE_VERSION,
    modelId: 'PZ-FORM-2.0',
    timestamp: new Date().toISOString(),
    outerLengthMm: round(outerLM * 1000, 2),
    outerWidthMm: round(outerWM * 1000, 2),
    outerHeightMm: round(outerHM * 1000, 2),
    innerLengthMm: round(innerLM * 1000, 2),
    innerWidthMm: round(innerWM * 1000, 2),
    innerHeightMm: round(innerHM * 1000, 2),
    shellVolumeCm3: round(shellVolM3 * 1e6, 2),
    latticeVolumeCm3: round(latticeVolM3 * 1e6, 2),
    shellMassG: round(shellMassKg * 1000, 2),
    latticeMassG: round(latticeMassKg * 1000, 2),
    barrierMassG: round(barrierMassKg * 1000, 3),
    sensorMassG: round(sensorMassKg * 1000, 3),
    thermalBufferMassG: round(thermalBufferMassKg * 1000, 2),
    totalPackageMassG: round(totalMassG, 2),
    totalPackageMassKg: round(totalMassKg, 5),
    surfaceAreaCm2: round(surfaceAreaCm2, 2),
    surfaceAreaM2: round(surfaceAreaM2, 4),
    estimatedFormationMinutes: round(estimatedFormationMinutes, 1),
    formationEnergyKJ: round(formationEnergyKJ, 2),
    uncertaintyMassG: round(uncertaintyMassG, 2),
    components,
    assumptions: [
      'Internal SI computation (m, kg, m², J) converted for display to mm, g, cm², kJ.',
      'Uniform outer wall thickness enclosing a 12 mm symmetric cellular cushion zone.',
      'Process mass uncertainty (±3.5%) is an assumed engineering manufacturing tolerance.',
    ],
    intermediateValues: {
      'V_outer (m³)': outerVolM3.toExponential(4),
      'V_inner (m³)': innerVolM3.toExponential(4),
      'V_shell (cm³)': round(shellVolM3 * 1e6, 2).toString(),
      'V_lattice (cm³)': round(latticeVolM3 * 1e6, 2).toString(),
      'rho_polymer (kg/m³)': densityKgM3.toFixed(1),
      'A_outer (m²)': round(surfaceAreaM2, 4).toString(),
    },
  };
}

// ---------------------------------------------------------------------------
// ENGINE 2: PROTECTION ENGINE (Analytical Mechanics + Sub-Model Exposure)
// ---------------------------------------------------------------------------
const CARGO_THRESHOLDS: Record<CargoCategory, ProtectionThresholds> = {
  FRAGILE_ELECTRONICS: {
    maxPeakG: 45,
    minCompressionSafetyFactor: 2.0,
    maxInternalTempC: 55,
    minInternalTempC: -10,
    maxMoistureIngressPct: 2.5,
  },
  GLASS_OPTICS: {
    maxPeakG: 25,
    minCompressionSafetyFactor: 2.5,
    maxInternalTempC: 60,
    minInternalTempC: -15,
    maxMoistureIngressPct: 4.0,
  },
  TEMPERATURE_SENSITIVE: {
    maxPeakG: 60,
    minCompressionSafetyFactor: 1.8,
    maxInternalTempC: 30,
    minInternalTempC: 2,
    maxMoistureIngressPct: 3.0,
  },
  MEDICAL_SUPPLIES: {
    maxPeakG: 50,
    minCompressionSafetyFactor: 2.2,
    maxInternalTempC: 28,
    minInternalTempC: 2,
    maxMoistureIngressPct: 1.5,
  },
  GENERAL_CONSUMER: {
    maxPeakG: 85,
    minCompressionSafetyFactor: 1.5,
    maxInternalTempC: 65,
    minInternalTempC: -20,
    maxMoistureIngressPct: 8.0,
  },
};

export function computeProtection(
  config: PackageConfiguration,
  material: MaterialCandidate,
  formation: FormationResult
): ProtectionResult {
  const thresholds = CARGO_THRESHOLDS[config.cargoCategory];

  // Fallback conservative modulus/yield/WVTR if material property is null/unverified
  const effectiveModulusMPa = material.youngsModulusMPa ?? 400;
  const effectiveYieldMPa = material.yieldStrengthMPa ?? 10;
  const effectiveTgC = material.glassTransitionC ?? 60;
  const effectiveKappa = material.thermalConductivityWPerMK ?? 0.2;
  const effectiveWvtr = material.wvtrGPerM2Day ?? 30;
  const fallbackNotes: string[] = [];
  if (material.youngsModulusMPa === null || material.yieldStrengthMPa === null) {
    fallbackNotes.push(
      `Mechanical property null for ${material.name}; conservative placeholder E=${effectiveModulusMPa} MPa / sigma_y=${effectiveYieldMPa} MPa applied.`
    );
  }
  if (material.wvtrGPerM2Day === null) {
    fallbackNotes.push(
      `WVTR is null/unverified for ${material.name}; placeholder baseline WVTR=${effectiveWvtr} g/m²·d applied for moisture screening (requires ASTM E96 verification).`
    );
  }

  // 1. Impact deceleration (Work-Energy + Gibson-Ashby cellular cushion stroke)
  const cushionStrokeM = 0.012 * (0.85 - 0.45 * config.infillFraction);
  const dropHeightM = Math.max(0.05, config.dropHeightCm / 100);
  const stiffnessFactor = Math.min(
    2.4,
    Math.max(0.5, (effectiveModulusMPa / 1800) * Math.pow(config.infillFraction / 0.3, 0.7))
  );
  const effectiveStoppingDistanceM = Math.max(0.0025, cushionStrokeM / stiffnessFactor);
  const estimatedPeakG = round(Math.max(6, (dropHeightM / effectiveStoppingDistanceM) * 1.45), 1);
  const impactPass = estimatedPeakG <= thresholds.maxPeakG;

  // 2. Thin-wall compression buckling + Euler-Bernoulli top lid deflection
  const perimeterMm = 2 * (formation.outerLengthMm + formation.outerWidthMm);
  const crossSectionAreaMm2 = perimeterMm * config.wallThicknessMm;
  const thermalSofteningFactor =
    config.ambientTempC >= effectiveTgC
      ? 0.25
      : config.ambientTempC >= effectiveTgC - 15
        ? 0.68
        : 1.0;
  const humidityPlasticization =
    material.moistureSensitivity === 'HIGH' && !config.includeMoistureBarrier && config.relativeHumidityPct > 65
      ? 0.62
      : 1.0;

  const bucklingCriticalLoadN = round(
    effectiveYieldMPa * crossSectionAreaMm2 * 0.045 * thermalSofteningFactor * humidityPlasticization,
    1
  );
  const compressionSafetyFactor = round(
    bucklingCriticalLoadN / Math.max(10, config.compressionLoadN),
    2
  );
  const compressionPass = compressionSafetyFactor >= thresholds.minCompressionSafetyFactor;

  // Euler-Bernoulli uniform distributed load lid deflection: delta = 5*w*L^4 / (384*E*I)
  const spanM = formation.innerLengthMm / 1000;
  const lidWidthM = formation.outerWidthMm / 1000;
  const wallM = config.wallThicknessMm / 1000;
  const momentI = (lidWidthM * Math.pow(wallM, 3)) / 12;
  const ePa = effectiveModulusMPa * 1e6 * thermalSofteningFactor * humidityPlasticization;
  const distributedLoadNPerM = config.compressionLoadN / Math.max(0.02, spanM);
  const eulerDeflectionM =
    (5 * distributedLoadNPerM * Math.pow(spanM, 4)) / Math.max(1e-9, 384 * ePa * momentI);
  const eulerBeamMaxDeflectionMm = round(eulerDeflectionM * 1000, 3);

  // 3. 1D Lumped thermal capacitance lag
  const kEff = effectiveKappa * (1 - 0.35 * (1 - config.infillFraction));
  const thicknessM = (config.wallThicknessMm + 12) / 1000;
  const areaM2 = formation.surfaceAreaM2;
  const rThermal = thicknessM / Math.max(0.01, kEff * areaM2);
  const cThermal =
    config.cargoMassG * 1.1 +
    formation.totalPackageMassG * 1.5 +
    (config.includeThermalBuffer ? formation.thermalBufferMassG * 18 : 0);
  const thermalTimeConstantHours = (rThermal * cThermal) / 3600;
  const thermalLagHours = round(thermalTimeConstantHours, 2);

  const baselineStartTempC = 20;
  const approachFraction =
    1 - Math.exp(-config.transitDurationHours / Math.max(0.25, thermalTimeConstantHours * 2.5));
  const estimatedPeakInternalTempC = round(
    baselineStartTempC + (config.ambientTempC - baselineStartTempC) * approachFraction,
    1
  );
  const thermalPass =
    estimatedPeakInternalTempC <= thresholds.maxInternalTempC &&
    estimatedPeakInternalTempC >= thresholds.minInternalTempC;

  // 4. Moisture ingress (WVTR)
  const barrierReduction = config.includeMoistureBarrier ? 0.14 : 1.0;
  const waterExposurePenalty = config.waterExposureEvents * (config.includeMoistureBarrier ? 0.25 : 2.1);
  const rhDrive = Math.max(0.1, config.relativeHumidityPct / 60);
  const moisturePermeatedG =
    effectiveWvtr * areaM2 * (config.transitDurationHours / 24) * barrierReduction * rhDrive +
    waterExposurePenalty;
  const moistureIngressPct = round(
    (moisturePermeatedG / Math.max(1, formation.totalPackageMassG)) * 100,
    2
  );
  const moisturePass = moistureIngressPct <= thresholds.maxMoistureIngressPct;

  // 5. 1-DOF vibration transmissibility
  const dampingRatio = 0.12 + 0.18 * (1 - config.infillFraction);
  const vibrationTransmissibility = round(Math.max(0.25, (1 / (2 * dampingRatio)) * 0.28), 2);

  const passCount = [impactPass, compressionPass, thermalPass, moisturePass].filter(Boolean).length;
  const integrityPenalty =
    (1 - thermalSofteningFactor) * 40 +
    (1 - humidityPlasticization) * 25 +
    config.waterExposureEvents * (config.includeMoistureBarrier ? 2 : 12);
  const overallStructuralIntegrityPct = round(Math.max(12, Math.min(100, 100 - integrityPenalty)), 1);

  let overallStatus: ProtectionResult['overallStatus'] = 'PASS_WITHIN_APPROXIMATION';
  if (passCount < 3 || overallStructuralIntegrityPct < 60) {
    overallStatus = 'EXCEEDS_THRESHOLD';
  } else if (passCount === 3 || compressionSafetyFactor < thresholds.minCompressionSafetyFactor * 1.15) {
    overallStatus = 'MARGINAL_RISK';
  }

  const subModels: SubModelDetail[] = [
    {
      id: 'PZ-PROT-IMPACT-2.0',
      name: 'Work-Energy Impact & Gibson-Ashby Cushion Stroke',
      equation: 'G_peak = (h_drop / d_stop) * 1.45',
      inputsSummary: `h_drop=${config.dropHeightCm} cm, infill=${config.infillFraction}, E=${effectiveModulusMPa} MPa`,
      outputSummary: `${estimatedPeakG} G (threshold <= ${thresholds.maxPeakG} G)`,
      units: 'G',
      validityRange: '10–250 cm drop height; cellular infill 0.15–0.70',
      assumptions: ['Uniform rigid-body deceleration across 12 mm cushion clearance'],
      limitations: ['Engineering estimate only; does not resolve corner stress concentrations (not FEA).'],
    },
    {
      id: 'PZ-PROT-STRUCT-2.0',
      name: 'Thin-Wall Buckling & Euler-Bernoulli Lid Deflection',
      equation: 'P_crit = sigma_y * A_wall * 0.045 * f_T * f_RH; delta = 5wL^4 / (384EI)',
      inputsSummary: `sigma_y=${effectiveYieldMPa} MPa, wall=${config.wallThicknessMm} mm, load=${config.compressionLoadN} N`,
      outputSummary: `P_crit=${bucklingCriticalLoadN} N (SF ${compressionSafetyFactor}x), delta_lid=${eulerBeamMaxDeflectionMm} mm`,
      units: 'N, mm, dimensionless SF',
      validityRange: 'Elastic small-deflection regime (delta < wall / 2)',
      assumptions: ['Simply supported top lid under uniform stacking load'],
      limitations: ['Lumped knockdown factor substitutes for nonlinear shell buckling FEA.'],
    },
    {
      id: 'PZ-PROT-THERM-2.0',
      name: '1D Lumped Thermal Capacitance & WVTR Permeation',
      equation: 'T_in = 20 + (T_amb - 20)*(1 - exp(-t / (2.5 * R_th * C_th)))',
      inputsSummary: `kappa=${effectiveKappa} W/m·K, WVTR=${effectiveWvtr} g/m²·d, PCM=${config.includeThermalBuffer}`,
      outputSummary: `T_peak_in=${estimatedPeakInternalTempC} °C (tau=${thermalLagHours} h), moisture=${moistureIngressPct}%`,
      units: '°C, hours, %',
      validityRange: 'Biot < 0.2 assumed; constant ambient boundary',
      assumptions: ['Initial payload temperature 20 °C; barrier reduces WVTR by 86%'],
      limitations: ['Does not model radiative solar heating or vapor condensation traps.'],
    },
  ];

  return {
    modelVersion: ENGINE_VERSION,
    modelId: 'PZ-PROT-2.0',
    timestamp: new Date().toISOString(),
    cargoCategory: config.cargoCategory,
    thresholds,
    estimatedPeakG,
    impactPass,
    bucklingCriticalLoadN,
    eulerBeamMaxDeflectionMm,
    compressionSafetyFactor,
    compressionPass,
    thermalLagHours,
    estimatedPeakInternalTempC,
    thermalPass,
    moistureIngressPct,
    moisturePass,
    vibrationTransmissibility,
    overallStructuralIntegrityPct,
    overallStatus,
    subModels,
    assumptions: [...subModels.flatMap((s) => s.assumptions), ...fallbackNotes],
    modelDisclaimer:
      'Engineering Estimate (Reduced-Order Analytical Model): Uses Euler-Bernoulli, Gibson-Ashby, and lumped capacitance equations. Not a substitute for 3D finite-element analysis (FEA) or ASTM D4169 physical testing.',
  };
}

// ---------------------------------------------------------------------------
// MONTE CARLO & ARRHENIUS KINETICS HELPERS
// ---------------------------------------------------------------------------
function arrheniusRate(
  material: MaterialCandidate,
  tempC: number,
  pathwayMultiplier: number,
  env?: Partial<EnvironmentalBoundary>
): number {
  const refK = 298.15;
  const targetK = Math.max(250, Math.min(430, tempC + 273.15));
  const ea = material.activationEnergyKJPerMol ?? 45.0; // documented fallback if null
  const exponent = (-ea / GAS_CONSTANT_KJ_MOL_K) * (1 / targetK - 1 / refK);
  const clamped = Math.max(-4.5, Math.min(3.8, exponent));

  // Environmental boundary modifiers (explicit, bounded theoretical factors)
  let envFactor = 1.0;
  if (env) {
    if (env.aqueousPh !== undefined && (env.aqueousPh < 5.0 || env.aqueousPh > 9.0)) {
      envFactor *= 1.35; // pH-accelerated ester/ionic cleavage
    }
    if (env.soilExposureActive) {
      envFactor *= 0.85; // diffusion restriction in soil matrix vs stirred bath
    }
    if (env.oxygenAvailability === 'SEALED_CHAMBER') {
      envFactor *= 0.92;
    }
  }

  return Math.max(0.0005, material.baselineRateKPerMin * pathwayMultiplier * envFactor * Math.exp(clamped));
}

function computeStats(samples: number[], units: string): MonteCarloStats {
  const sorted = [...samples].sort((a, b) => a - b);
  const n = sorted.length;
  const mean = sorted.reduce((s, v) => s + v, 0) / n;
  const variance = sorted.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / Math.max(1, n - 1);
  const pct = (p: number) => sorted[Math.min(n - 1, Math.max(0, Math.floor(n * p)))];
  return {
    mean: round(mean, 3),
    stdDev: round(Math.sqrt(variance), 3),
    p5: round(pct(0.05), 3),
    p25: round(pct(0.25), 3),
    p50: round(pct(0.5), 3),
    p75: round(pct(0.75), 3),
    p95: round(pct(0.95), 3),
    units,
  };
}

function buildHistogram(samples: number[], bins = 8, decimals = 1): MonteCarloHistogramBin[] {
  const min = Math.min(...samples);
  const max = Math.max(...samples);
  const span = Math.max(1e-6, max - min);
  const width = span / bins;
  const counts = new Array<number>(bins).fill(0);
  for (const s of samples) {
    const idx = Math.min(bins - 1, Math.floor((s - min) / width));
    counts[idx]++;
  }
  return counts.map((count, i) => {
    const lo = round(min + i * width, decimals);
    const hi = round(min + (i + 1) * width, decimals);
    return { binLabel: `${lo}–${hi}`, count };
  });
}

// ---------------------------------------------------------------------------
// ENGINE 4: ZEROING PATHWAY COMPARISON & LIFECYCLE + MONTE CARLO
// ---------------------------------------------------------------------------
const PATHWAY_META: Record<
  TerminationPathwayId,
  {
    label: string;
    classification: TerminationPathwayResult['classification'];
    mechanismSummary: string;
    epistemicCategory: TerminationPathwayResult['epistemicCategory'];
    rateMultiplier: number;
    recoveryEfficiency: number;
    energyPerGJouleFactor: number;
    tempRequirementC: number;
    conditionsText: string;
    releaseNotes: string;
    riskLevel: TerminationPathwayResult['releaseRiskLevel'];
  }
> = {
  REVERSIBLE_DISASSEMBLY: {
    label: 'Reversible Disassembly',
    classification: 'PHYSICAL_SEPARATION',
    mechanismSummary: 'Modeled thermal or ionic crosslink cleavage yielding recoverable polymer chains.',
    epistemicCategory: 'ESTABLISHED_SCIENCE',
    rateMultiplier: 1.0,
    recoveryEfficiency: 0.91,
    energyPerGJouleFactor: 0.52,
    tempRequirementC: 65,
    conditionsText: 'Modeled thermal/aqueous disassembly regime (55–120 °C)',
    releaseNotes: 'Closed-loop liquid separation; minimal airborne vapor.',
    riskLevel: 'LOW',
  },
  CONTROLLED_DEPOLYMERIZATION: {
    label: 'Controlled Depolymerization',
    classification: 'DEPOLYMERIZATION',
    mechanismSummary: 'Theoretical end-cap cleavage unzipping chains into recoverable monomer units.',
    epistemicCategory: 'EMERGING_TECHNOLOGY',
    rateMultiplier: 1.65,
    recoveryEfficiency: 0.84,
    energyPerGJouleFactor: 0.78,
    tempRequirementC: 95,
    conditionsText: 'Modeled photolytic or thermal unzipping in sealed condensation chamber',
    releaseNotes: 'Volatile monomer fraction requires chilled closed-loop condensation capture.',
    riskLevel: 'REQUIRES_CONTAINMENT',
  },
  CHEMICAL_NEUTRALIZATION: {
    label: 'Chemical Transformation / Neutralization',
    classification: 'CHEMICAL_TRANSFORMATION',
    mechanismSummary: 'Modeled hydrolysis or ion-exchange conversion into benign soluble salts/oligomers.',
    epistemicCategory: 'ESTABLISHED_SCIENCE',
    rateMultiplier: 0.82,
    recoveryEfficiency: 0.38,
    energyPerGJouleFactor: 0.34,
    tempRequirementC: 45,
    conditionsText: 'Modeled aqueous pH/chelation boundary (35–55 °C)',
    releaseNotes: 'Dissolved aqueous byproducts remain in effluent; not zero residue.',
    riskLevel: 'MODERATE',
  },
  MATERIAL_RECOVERY: {
    label: 'Material Recovery & Separation',
    classification: 'MATERIAL_RECOVERY',
    mechanismSummary: 'Selective dissolution-filtration model isolating binder and reinforcing fiber.',
    epistemicCategory: 'ESTABLISHED_SCIENCE',
    rateMultiplier: 0.72,
    recoveryEfficiency: 0.94,
    energyPerGJouleFactor: 0.64,
    tempRequirementC: 55,
    conditionsText: 'Modeled selective dissolution + solid-liquid separation cycle',
    releaseNotes: 'High feedstock recovery; energy cost dominated by separation phase.',
    riskLevel: 'LOW',
  },
  TRANSIENT_ELECTRONIC_DEACTIVATION: {
    label: 'Transient Electronic Deactivation',
    classification: 'DISSOLUTION',
    mechanismSummary: 'Modeled hydrolysis of thin Mg conductor traces and dielectric encapsulation.',
    epistemicCategory: 'EMERGING_TECHNOLOGY',
    rateMultiplier: 1.25,
    recoveryEfficiency: 0.25,
    energyPerGJouleFactor: 0.28,
    tempRequirementC: 40,
    conditionsText: 'Modeled aqueous barrier breach & Mg trace hydrolysis',
    releaseNotes: 'Produces trace dissolved Mg2+ species; persistent heavy metals prohibited.',
    riskLevel: 'MODERATE',
  },
  INFORMATION_ERASURE: {
    label: 'Physical Information Erasure',
    classification: 'INFORMATION_DEACTIVATION',
    mechanismSummary: 'Irreversible structural erasure of transient conductive patterns and volatile telemetry.',
    epistemicCategory: 'ESTABLISHED_SCIENCE',
    rateMultiplier: 2.1,
    recoveryEfficiency: 0.15,
    energyPerGJouleFactor: 0.18,
    tempRequirementC: 50,
    conditionsText: 'Modeled trace open-circuiting + surface morphological erasure',
    releaseNotes: 'Bounded below by Landauer thermodynamic minimum (k_B T ln 2 per bit).',
    riskLevel: 'LOW',
  },
};

export function compareTerminationPathways(
  initialMassG: number,
  material: MaterialCandidate,
  terminationTempC: number,
  durationMin: number,
  seed = 42026,
  env?: Partial<EnvironmentalBoundary>
): TerminationPathwayResult[] {
  assertFinitePositive(initialMassG, 'Initial mass (g)');
  assertFinitePositive(durationMin, 'Duration (min)');

  const rng = createSeededRng(seed);
  const pathways = Object.keys(PATHWAY_META) as TerminationPathwayId[];

  return pathways.map((pathwayId) => {
    const meta = PATHWAY_META[pathwayId];
    const feasibleForMaterial =
      material.supportedPathways.includes(pathwayId) ||
      pathwayId === 'INFORMATION_ERASURE' ||
      pathwayId === 'TRANSIENT_ELECTRONIC_DEACTIVATION';

    const effectiveTempC = Math.max(terminationTempC, meta.tempRequirementC - 10);
    const kBase =
      arrheniusRate(material, effectiveTempC, meta.rateMultiplier, env) *
      (feasibleForMaterial ? 1 : 0.25);

    const remainingSamples: number[] = [];
    for (let i = 0; i < 300; i++) {
      const kSample = Math.max(0.0005, sampleGaussian(rng, kBase, kBase * 0.12));
      remainingSamples.push(initialMassG * Math.exp(-kSample * durationMin));
    }
    remainingSamples.sort((a, b) => a - b);
    const meanRemaining = remainingSamples.reduce((s, v) => s + v, 0) / remainingSamples.length;
    const ciHalf =
      (remainingSamples[Math.floor(300 * 0.975)] - remainingSamples[Math.floor(300 * 0.025)]) / 2;

    const transformedMass = Math.max(0, initialMassG - meanRemaining);
    const recoveredMass = transformedMass * meta.recoveryEfficiency;
    const dissolvedOrEffluent = Math.max(0, transformedMass - recoveredMass);
    const energyKJ =
      initialMassG * meta.energyPerGJouleFactor +
      Math.max(0, effectiveTempC - 25) * 0.18 * (initialMassG / 50);
    const t95Min = Math.min(480, Math.log(20) / Math.max(0.002, kBase));

    return {
      pathwayId,
      label: meta.label,
      classification: meta.classification,
      mechanismSummary: meta.mechanismSummary,
      epistemicCategory: meta.epistemicCategory,
      initialMassG: round(initialMassG, 2),
      transformationConditions: meta.conditionsText,
      estimatedRemainingMassG: round(meanRemaining, 3),
      estimatedRecoveredMassG: round(recoveredMass, 3),
      estimatedDissolvedOrEffluentG: round(dissolvedOrEffluent, 3),
      estimatedUnaccountedMassG: 0, // theoretical closed model accounts for dissolved fraction explicitly
      recoveryEfficiencyPct: round((recoveredMass / initialMassG) * 100, 1),
      energyConsumptionKJ: round(energyKJ, 2),
      processingTimeMin: round(t95Min, 1),
      environmentalReleaseNotes: meta.releaseNotes,
      releaseRiskLevel: meta.riskLevel,
      uncertainty95PctG: round(ciHalf, 3),
      kEffectivePerMin: round(kBase, 4),
      feasibleForMaterial,
      parameterProvenance: PATHWAY_PARAMETER_PROVENANCE[pathwayId],
    };
  });
}

export function runLifecycleSimulation(
  config: PackageConfiguration,
  material: MaterialCandidate,
  pathwayId: TerminationPathwayId,
  terminationTempC: number,
  seed = 202611,
  iterations = 400
): LifecycleSimulationRun {
  validatePackageConfig(config);
  if (!PATHWAY_META[pathwayId]) {
    throw new Error(`Unknown termination pathway '${String(pathwayId)}'.`);
  }
  if (!Number.isFinite(terminationTempC) || terminationTempC < -40 || terminationTempC > 250) {
    throw new Error(`Termination temperature must be between -40 °C and 250 °C (received ${terminationTempC}).`);
  }
  if (!Number.isFinite(seed)) {
    throw new Error(`Simulation seed must be a finite number (received ${seed}).`);
  }
  if (!Number.isFinite(iterations) || iterations <= 0) {
    throw new Error(`Monte Carlo iteration count must be positive (received ${iterations}).`);
  }
  const normalizedSeed = Math.trunc(seed);
  const clampedIter = Math.max(50, Math.min(2000, Math.round(iterations)));
  const formation = computeFormation(config, material);
  const protection = computeProtection(config, material, formation);
  const m0 = formation.totalPackageMassG;
  const meta = PATHWAY_META[pathwayId];

  const envBoundary: Partial<EnvironmentalBoundary> = {
    ambientTempC: config.ambientTempC,
    relativeHumidityPct: config.relativeHumidityPct,
    aqueousPh: config.aqueousPh,
    oxygenAvailability: config.oxygenAvailability,
    soilExposureActive: config.soilExposureActive,
  };
  const kEff = arrheniusRate(material, terminationTempC, meta.rateMultiplier, envBoundary);

  const rng = createSeededRng(seed);
  const terminationWindowMin = 90;

  // Monte Carlo distributions across all 4 required output dimensions
  const residualSamples: number[] = [];
  const recoveryPctSamples: number[] = [];
  const timeT95Samples: number[] = [];
  const energySamples: number[] = [];

  for (let i = 0; i < clampedIter; i++) {
    const kDraw = Math.max(0.0005, sampleGaussian(rng, kEff, kEff * 0.14));
    const effDraw = Math.min(0.99, Math.max(0.05, sampleGaussian(rng, meta.recoveryEfficiency, 0.035)));
    const mRem = m0 * Math.exp(-kDraw * terminationWindowMin);
    const mTransformed = Math.max(0, m0 - mRem);
    const mRec = mTransformed * effDraw;
    const t95 = Math.min(480, Math.log(20) / kDraw);
    const eDraw = Math.max(
      1,
      sampleGaussian(
        rng,
        formation.formationEnergyKJ + m0 * meta.energyPerGJouleFactor + Math.max(0, terminationTempC - 25) * 0.12 + 4.2,
        3.5
      )
    );

    residualSamples.push(mRem);
    recoveryPctSamples.push((mRec / m0) * 100);
    timeT95Samples.push(t95);
    energySamples.push(eDraw);
  }

  const mcResult: MonteCarloResult = {
    seed,
    iterations: clampedIter,
    modelVersion: ENGINE_VERSION,
    datasetVersion: DATASET_VERSION,
    timestamp: new Date().toISOString(),
    distributionAssumptions: [
      'Rate constant k sampled from assumed Normal prior (COV = 14%) — not derived from experimental replicate variance unless calibrated.',
      'Recovery efficiency sampled from Normal prior (sigma = 3.5 percentage points) clipped to [5%, 99%].',
      'Process energy sampled from Normal prior (sigma = 3.5 kJ) around deterministic thermodynamic baseline.',
    ],
    residualMassStats: computeStats(residualSamples, 'g'),
    recoveryEfficiencyStats: computeStats(recoveryPctSamples, '%'),
    transformationTimeStats: computeStats(timeT95Samples, 'min'),
    energyConsumptionStats: computeStats(energySamples, 'kJ'),
    residualHistogram: buildHistogram(residualSamples, 8, 2),
    recoveryHistogram: buildHistogram(recoveryPctSamples, 8, 1),
    timeHistogram: buildHistogram(timeT95Samples, 8, 1),
    energyHistogram: buildHistogram(energySamples, 8, 1),
  };

  // Time-series kinetic curve with seeded deterministic sampling
  const curveRng = createSeededRng(seed ^ 0x9e3779b9);
  const kineticCurve: LifecycleSimulationRun['kineticCurve'] = [];
  for (let t = 0; t <= terminationWindowMin; t += 5) {
    const pts: number[] = [];
    for (let j = 0; j < Math.min(250, clampedIter); j++) {
      const kDraw = Math.max(0.0005, sampleGaussian(curveRng, kEff, kEff * 0.14));
      pts.push(m0 * Math.exp(-kDraw * t));
    }
    pts.sort((a, b) => a - b);
    const meanM = pts.reduce((a, b) => a + b, 0) / pts.length;
    const ciLower = pts[Math.floor(pts.length * 0.025)];
    const ciUpper = pts[Math.floor(pts.length * 0.975)];
    const transformed = Math.max(0, m0 - meanM);
    kineticCurve.push({
      timeMin: t,
      remainingMassG: round(meanM, 3),
      ciLowerG: round(ciLower, 3),
      ciUpperG: round(ciUpper, 3),
      recoveredMassG: round(transformed * meta.recoveryEfficiency, 3),
    });
  }

  const finalPoint = kineticCurve[kineticCurve.length - 1];
  const terminationEnergyKJ = round(
    m0 * meta.energyPerGJouleFactor + Math.max(0, terminationTempC - 25) * 0.12,
    2
  );
  const totalEnergyKJ = round(formation.formationEnergyKJ + terminationEnergyKJ + 4.2, 2);
  const dissolvedOrVolatileFinal = round(
    Math.max(0, m0 - finalPoint.recoveredMassG - finalPoint.remainingMassG),
    3
  );

  const transitH = config.transitDurationHours;
  const snapshots: LifecycleStageSnapshot[] = [
    {
      stage: 'UNFORMED',
      elapsedHours: 0,
      materialStateLabel: 'Unformed Precursor Stock',
      entryConditions: 'Valid cargo dimensions and positive material density verified.',
      exitConditions: 'Formation energy budget and shell geometry computed.',
      requiredParameters: ['cargoLengthMm', 'cargoWidthMm', 'cargoHeightMm', 'materialId'],
      validationPassed: true,
      validationMessage: 'Precursor mass and material bounds valid.',
      engineSource: 'Material Intelligence + Formation Engine',
      remainingMassG: round(m0, 2),
      recoveredMassG: 0,
      dissolvedOrVolatileMassG: 0,
      cumulativeEnergyKJ: 0,
      ambientTempC: 22,
      relativeHumidityPct: 45,
      structuralIntegrityPct: 0,
      crosslinkFraction: 0.0,
      remainingUsefulLifeHours: transitH + 24,
      uncertaintyMassG: round(formation.uncertaintyMassG, 2),
      transformationEvent: `Staged ${round(m0, 2)} g precursor mass for ${material.name}.`,
    },
    {
      stage: 'FORMATION',
      elapsedHours: round(formation.estimatedFormationMinutes / 60, 2),
      materialStateLabel: 'Formed Protective Enclosure',
      entryConditions: 'Precursor mass allocated and shell thickness > 0.',
      exitConditions: 'Outer shell and cellular lattice geometry assembled.',
      requiredParameters: ['wallThicknessMm', 'infillFraction'],
      validationPassed: true,
      validationMessage: `Total mass ${formation.totalPackageMassG} g; formation energy ${formation.formationEnergyKJ} kJ.`,
      engineSource: 'Formation Engine (PZ-FORM-2.0)',
      remainingMassG: round(m0, 2),
      recoveredMassG: 0,
      dissolvedOrVolatileMassG: 0,
      cumulativeEnergyKJ: formation.formationEnergyKJ,
      ambientTempC: 24,
      relativeHumidityPct: 48,
      structuralIntegrityPct: 100,
      crosslinkFraction: 0.98,
      remainingUsefulLifeHours: transitH + 18,
      uncertaintyMassG: round(formation.uncertaintyMassG, 2),
      transformationEvent: `Formed ${formation.outerLengthMm}×${formation.outerWidthMm}×${formation.outerHeightMm} mm shell (${formation.components.length} components).`,
    },
    {
      stage: 'PROTECTION',
      elapsedHours: round(transitH * 0.35, 1),
      materialStateLabel: 'Active Mechanical & Thermal Shielding',
      entryConditions: 'Structural integrity >= 60% post-formation.',
      exitConditions: 'Impact, buckling, thermal, and vibration envelopes evaluated.',
      requiredParameters: ['dropHeightCm', 'compressionLoadN', 'cargoCategory'],
      validationPassed: protection.overallStatus !== 'EXCEEDS_THRESHOLD',
      validationMessage: `Impact ${protection.estimatedPeakG} G · SF ${protection.compressionSafetyFactor}x · Status ${protection.overallStatus}`,
      engineSource: 'Protection Engine (PZ-PROT-2.0)',
      remainingMassG: round(m0, 2),
      recoveredMassG: 0,
      dissolvedOrVolatileMassG: 0,
      cumulativeEnergyKJ: round(formation.formationEnergyKJ + 1.4, 2),
      ambientTempC: config.ambientTempC,
      relativeHumidityPct: config.relativeHumidityPct,
      structuralIntegrityPct: protection.overallStructuralIntegrityPct,
      crosslinkFraction: 0.96,
      remainingUsefulLifeHours: round(transitH * 0.65 + 12, 1),
      uncertaintyMassG: round(formation.uncertaintyMassG * 1.1, 2),
      transformationEvent: `Shielding ${config.cargoMassG} g payload (${protection.estimatedPeakG} G peak, ${protection.eulerBeamMaxDeflectionMm} mm lid deflection).`,
    },
    {
      stage: 'ADAPTATION',
      elapsedHours: round(transitH * 0.72, 1),
      materialStateLabel: 'Environmental Boundary Equilibration',
      entryConditions: 'Transit exposure time > 0 h.',
      exitConditions: 'Moisture uptake and thermal lag equilibrium updated.',
      requiredParameters: ['ambientTempC', 'relativeHumidityPct', 'waterExposureEvents'],
      validationPassed: protection.moisturePass && protection.thermalPass,
      validationMessage: `Moisture ingress ${protection.moistureIngressPct}% · Internal T_peak ${protection.estimatedPeakInternalTempC} °C`,
      engineSource: 'Protection + Material Intelligence Engine',
      remainingMassG: round(m0 * (1 + protection.moistureIngressPct / 100), 2),
      recoveredMassG: 0,
      dissolvedOrVolatileMassG: 0,
      cumulativeEnergyKJ: round(formation.formationEnergyKJ + 2.8, 2),
      ambientTempC: config.ambientTempC + 1.5,
      relativeHumidityPct: config.relativeHumidityPct,
      structuralIntegrityPct: round(Math.max(40, protection.overallStructuralIntegrityPct - 4.5), 1),
      crosslinkFraction: 0.91,
      remainingUsefulLifeHours: round(transitH * 0.28 + 6, 1),
      uncertaintyMassG: round(formation.uncertaintyMassG * 1.25, 2),
      transformationEvent: config.includeMoistureBarrier
        ? `Barrier restricted moisture gain to ${protection.moistureIngressPct}% across ${transitH} h.`
        : `No hydrophobic barrier: ${protection.moistureIngressPct}% moisture gain recorded.`,
    },
    {
      stage: 'DELIVERY',
      elapsedHours: transitH,
      materialStateLabel: 'Cargo Extracted · Pre-Termination Ready',
      entryConditions: 'Transit window completed and payload undamaged within model bounds.',
      exitConditions: 'Package separated from payload and staged for controlled termination.',
      requiredParameters: ['terminationPathway'],
      validationPassed: true,
      validationMessage: 'Payload removed; ready for controlled transformation trigger.',
      engineSource: 'Material Intelligence Engine',
      remainingMassG: round(m0, 2),
      recoveredMassG: 0,
      dissolvedOrVolatileMassG: 0,
      cumulativeEnergyKJ: round(formation.formationEnergyKJ + 3.4, 2),
      ambientTempC: 23,
      relativeHumidityPct: 50,
      structuralIntegrityPct: round(Math.max(35, protection.overallStructuralIntegrityPct - 6), 1),
      crosslinkFraction: 0.89,
      remainingUsefulLifeHours: 0,
      uncertaintyMassG: round(formation.uncertaintyMassG * 1.25, 2),
      transformationEvent: 'Cargo removed intact; package routed to termination evaluation.',
    },
    {
      stage: 'TERMINATION',
      elapsedHours: round(transitH + 0.75, 2),
      materialStateLabel: `${meta.label} (${meta.classification.replace(/_/g, ' ')})`,
      entryConditions: 'Payload absent; termination temperature and pathway validated.',
      exitConditions: 'First-order transformation kinetics integrated over 90 min window.',
      requiredParameters: ['terminationTempC', 'seed', 'iterations'],
      validationPassed: true,
      validationMessage: `k_eff = ${round(kEff, 4)} min⁻¹ at ${terminationTempC} °C.`,
      engineSource: 'Zeroing Engine (PZ-KIN-ARRHENIUS-2.0)',
      remainingMassG: kineticCurve[Math.floor(kineticCurve.length / 2)].remainingMassG,
      recoveredMassG: kineticCurve[Math.floor(kineticCurve.length / 2)].recoveredMassG,
      dissolvedOrVolatileMassG: round(
        Math.max(
          0,
          m0 -
            kineticCurve[Math.floor(kineticCurve.length / 2)].remainingMassG -
            kineticCurve[Math.floor(kineticCurve.length / 2)].recoveredMassG
        ),
        2
      ),
      cumulativeEnergyKJ: round(formation.formationEnergyKJ + terminationEnergyKJ * 0.65, 2),
      ambientTempC: terminationTempC,
      relativeHumidityPct: 80,
      structuralIntegrityPct: 14,
      crosslinkFraction: 0.22,
      remainingUsefulLifeHours: 0,
      uncertaintyMassG: round(
        (kineticCurve[Math.floor(kineticCurve.length / 2)].ciUpperG -
          kineticCurve[Math.floor(kineticCurve.length / 2)].ciLowerG) /
          2,
        3
      ),
      transformationEvent: `Modeled m(t) = ${round(m0, 2)}·exp(-${round(kEff, 4)}·t) via ${meta.label}.`,
    },
    {
      stage: 'RESIDUAL_ANALYSIS',
      elapsedHours: round(transitH + terminationWindowMin / 60, 2),
      materialStateLabel: 'Post-Termination Residual & Recovery Accounting',
      entryConditions: 'Kinetic window completed; mass fractions partitioned.',
      exitConditions: 'Mass conservation and Monte Carlo confidence intervals computed.',
      requiredParameters: ['m_initial', 'm_recovered', 'm_residual'],
      validationPassed: true,
      validationMessage: `Residual mean ${mcResult.residualMassStats.mean} g (95% CI [${mcResult.residualMassStats.p5}, ${mcResult.residualMassStats.p95}] g).`,
      engineSource: 'Zeroing + Verification Engine',
      remainingMassG: finalPoint.remainingMassG,
      recoveredMassG: finalPoint.recoveredMassG,
      dissolvedOrVolatileMassG: dissolvedOrVolatileFinal,
      cumulativeEnergyKJ: totalEnergyKJ,
      ambientTempC: 25,
      relativeHumidityPct: 50,
      structuralIntegrityPct: 0,
      crosslinkFraction: 0.02,
      remainingUsefulLifeHours: 0,
      uncertaintyMassG: round((finalPoint.ciUpperG - finalPoint.ciLowerG) / 2, 3),
      transformationEvent: `Partitioned ${round(m0, 2)} g -> ${finalPoint.recoveredMassG} g recovered + ${finalPoint.remainingMassG} g residual + ${dissolvedOrVolatileFinal} g dissolved/effluent.`,
    },
    {
      stage: 'VERIFIED_END_STATE',
      elapsedHours: round(transitH + terminationWindowMin / 60 + 0.5, 2),
      materialStateLabel: 'Simulation End-State Archived (Awaiting Physical LOD Assay)',
      entryConditions: 'Residual accounting closed without negative mass.',
      exitConditions: 'Reproducible run archived with seed, model version, and parameter snapshot.',
      requiredParameters: ['seed', 'modelVersion'],
      validationPassed: true,
      validationMessage: 'Computational end-state archived; physical lab verification remains independent.',
      engineSource: 'Verification Engine (PZ-VERIFY-MC-2.0)',
      remainingMassG: finalPoint.remainingMassG,
      recoveredMassG: finalPoint.recoveredMassG,
      dissolvedOrVolatileMassG: dissolvedOrVolatileFinal,
      cumulativeEnergyKJ: totalEnergyKJ,
      ambientTempC: 23,
      relativeHumidityPct: 48,
      structuralIntegrityPct: 0,
      crosslinkFraction: 0,
      remainingUsefulLifeHours: 0,
      uncertaintyMassG: round((finalPoint.ciUpperG - finalPoint.ciLowerG) / 2, 3),
      transformationEvent: `Run reproducible with seed=${seed}, iterations=${clampedIter}, model=${ENGINE_VERSION}.`,
    },
  ];

  return {
    id: `sim-${normalizedSeed}-${Date.now().toString(36)}`,
    modelVersion: ENGINE_VERSION,
    datasetVersion: DATASET_VERSION,
    seed: normalizedSeed,
    iterations: clampedIter,
    timestamp: new Date().toISOString(),
    dataOrigin: 'CALCULATED_SIMULATION',
    configName: config.name,
    materialId: material.id,
    materialName: material.name,
    initialPackageMassG: round(m0, 2),
    terminationPathway: pathwayId,
    terminationTempC,
    parameterSnapshot: {
      config: { ...config, materialId: material.id },
      parameterIds: [
        ...ENGINE_PARAMETER_PROVENANCE.map((p) => p.id),
        ...PATHWAY_PARAMETER_PROVENANCE[pathwayId].map((p) => p.id),
      ],
      units: {
        mass: 'g',
        energy: 'kJ',
        time: 'min',
        temperature: '°C',
        rateConstant: 'min⁻¹',
        recoveryEfficiency: '%',
      },
    },
    snapshots,
    kineticCurve,
    monteCarlo: mcResult,
    summary: {
      totalEnergyKJ,
      finalRemainingMassG: finalPoint.remainingMassG,
      finalRecoveredMassG: finalPoint.recoveredMassG,
      finalUnaccountedMassG: dissolvedOrVolatileFinal,
      terminationDurationMin: terminationWindowMin,
      monteCarloTrials: clampedIter,
    },
  };
}

// ---------------------------------------------------------------------------
// ENGINE 5: VERIFICATION ENGINE (LOD, LOQ, Mass Balance, Uncertainty)
// ---------------------------------------------------------------------------
export function verifyFinalMaterialState(input: VerificationInput): VerificationResult {
  if (!input || typeof input !== 'object') {
    throw new Error('Verification input payload is required.');
  }
  assertFinitePositive(input.initialMassG, 'Initial mass (g)');
  assertFiniteNonNegative(input.recoveredMassG, 'Recovered mass (g)');
  assertFiniteNonNegative(input.measuredResidualMassG, 'Measured residual mass (g)');
  assertFinitePositive(input.balanceUncertaintyG, 'Balance uncertainty (g)');
  if (input.samplingUncertaintyG !== undefined) {
    assertFiniteNonNegative(input.samplingUncertaintyG, 'Sampling uncertainty (g)');
  }
  assertFinitePositive(input.analyticalLodMgPerKg, 'Analytical LOD (mg/kg)');
  assertFinitePositive(input.analyticalLoqMgPerKg, 'Analytical LOQ (mg/kg)');

  if (input.analyticalLoqMgPerKg < input.analyticalLodMgPerKg) {
    throw new Error(
      `Analytical LOQ (${input.analyticalLoqMgPerKg} mg/kg) cannot be less than analytical LOD (${input.analyticalLodMgPerKg} mg/kg).`
    );
  }
  if (
    !Number.isFinite(input.acceptanceTolerancePct) ||
    input.acceptanceTolerancePct <= 0 ||
    input.acceptanceTolerancePct > 100
  ) {
    throw new Error(
      `Acceptance tolerance (%) must be a finite number in (0, 100] (received ${input.acceptanceTolerancePct}).`
    );
  }
  if (
    input.recoveredMassG > input.initialMassG * 1.5 ||
    input.measuredResidualMassG > input.initialMassG * 1.5
  ) {
    throw new Error(
      'Recovered or measured residual mass exceeds 150% of initial mass (physically implausible gravimetric input).'
    );
  }

  const loqPpm = input.analyticalLoqMgPerKg;
  const tolerancePct = input.acceptanceTolerancePct;

  const m0 = input.initialMassG;
  const unaccountedMassG = m0 - input.recoveredMassG - input.measuredResidualMassG;
  const massDiscrepancyPct = (Math.abs(unaccountedMassG) / m0) * 100;

  // Separated uncertainty propagation (NIST TN 1297 Root-Sum-Square):
  // 1) Instrument uncertainty across 3 gravimetric readings (m0, m_rec, m_res)
  // 2) Sampling/transfer uncertainty (user-supplied or default 0.1% prior)
  // 3) Model / container adsorption residual uncertainty prior (0.4% of m0)
  // 4) Parameter / moisture calibration uncertainty prior (0.1% of m0)
  const sigmaBalance = input.balanceUncertaintyG;
  const instrumentUncertaintyG = Math.sqrt(3) * sigmaBalance;
  const samplingUncertaintyG =
    input.samplingUncertaintyG !== undefined ? input.samplingUncertaintyG : m0 * 0.001;
  const modelUncertaintyG = m0 * 0.004;
  const parameterUncertaintyG = m0 * 0.001;

  const propagatedUncertaintyG = Math.sqrt(
    instrumentUncertaintyG * instrumentUncertaintyG +
      samplingUncertaintyG * samplingUncertaintyG +
      modelUncertaintyG * modelUncertaintyG +
      parameterUncertaintyG * parameterUncertaintyG
  );
  const ciLow = round(unaccountedMassG - 1.96 * propagatedUncertaintyG, 4);
  const ciHigh = round(unaccountedMassG + 1.96 * propagatedUncertaintyG, 4);

  const residualPpm = (input.measuredResidualMassG / m0) * 1_000_000;
  const belowLod = residualPpm <= input.analyticalLodMgPerKg;
  const belowLoq = residualPpm <= loqPpm;

  const analyticalInterpretation = belowLod
    ? 'Not detected above the specified analytical detection limit.'
    : belowLoq
      ? `Detected above LOD (${input.analyticalLodMgPerKg} ppm) but below LOQ (${loqPpm} ppm); semi-quantitative estimate only.`
      : `Quantified residual (${round(residualPpm, 2)} ppm) exceeds both LOD (${input.analyticalLodMgPerKg} ppm) and LOQ (${loqPpm} ppm).`;

  const missingEvidenceFlags: string[] = [];
  if (!input.gcmsPerformed) missingEvidenceFlags.push('GC-MS volatile/monomer residue scan not recorded');
  if (!input.ftirPerformed) missingEvidenceFlags.push('FTIR-ATR chemical identity confirmation missing');
  if (!input.environmentalReleaseConfirmed) missingEvidenceFlags.push('Effluent / vapor release containment confirmation missing');
  if (!input.informationReadbackCleared) missingEvidenceFlags.push('Information erasure electrical/optical readback check incomplete');

  const statusRationale: string[] = [];
  let status: VerificationStatus;

  if (unaccountedMassG < -propagatedUncertaintyG * 2 || massDiscrepancyPct > tolerancePct) {
    status = 'FAILED_MASS_BALANCE';
    statusRationale.push(
      `Initial mass was ${round(m0, 2)} g, recovered mass was ${round(input.recoveredMassG, 2)} g, and measured residual was ${round(input.measuredResidualMassG, 3)} g, leaving ${round(unaccountedMassG, 3)} g unaccounted (${round(massDiscrepancyPct, 2)}% discrepancy).`
    );
    statusRationale.push(
      `Mass-balance discrepancy (${round(massDiscrepancyPct, 2)}%) exceeds the configured acceptance threshold (${tolerancePct.toFixed(2)}%).`
    );
  } else if (input.electronicTracesDetected || !input.informationReadbackCleared) {
    status = 'NOT_VERIFIED';
    if (input.electronicTracesDetected) {
      statusRationale.push('Persistent electronic components or metallic conductor traces remain detectable.');
    }
    if (!input.informationReadbackCleared) {
      statusRationale.push('Encoded shipment/sensor information has not passed physical erasure verification.');
    }
  } else if (!input.gcmsPerformed && !input.ftirPerformed) {
    status = 'INSUFFICIENT_EVIDENCE';
    statusRationale.push(
      'Gravimetric weighing alone cannot confirm molecular transformation without at least one spectroscopic or chromatographic assay (FTIR or GC-MS).'
    );
  } else if (!belowLod) {
    status = 'NOT_VERIFIED';
    statusRationale.push(analyticalInterpretation);
  } else if (missingEvidenceFlags.length > 0) {
    status = 'INCONCLUSIVE';
    statusRationale.push(
      `${analyticalInterpretation} However, incomplete secondary checks prevent full verification.`
    );
  } else {
    status = 'VERIFIED_WITHIN_DETECTION_LIMITS';
    statusRationale.push(
      `Mass balance closes within ${round(massDiscrepancyPct, 2)}% (tolerance ${tolerancePct.toFixed(2)}%, ±${round(propagatedUncertaintyG, 3)} g).`
    );
    statusRationale.push(analyticalInterpretation);
  }

  const calculationSteps = [
    `Unaccounted Mass = ${round(m0, 4)} - ${round(input.recoveredMassG, 4)} - ${round(input.measuredResidualMassG, 4)} = ${round(unaccountedMassG, 4)} g`,
    `Mass Discrepancy = (|${round(unaccountedMassG, 4)}| / ${round(m0, 4)}) * 100 = ${round(massDiscrepancyPct, 2)}% (Limit: ${tolerancePct.toFixed(2)}%)`,
    `Uncertainty Breakdown: sigma_inst=${round(instrumentUncertaintyG, 4)} g, sigma_sampling=${round(samplingUncertaintyG, 4)} g, sigma_model=${round(modelUncertaintyG, 4)} g, sigma_param=${round(parameterUncertaintyG, 4)} g -> sigma_comb = ${round(propagatedUncertaintyG, 4)} g`,
    `95% Unaccounted Mass CI = [${ciLow}, ${ciHigh}] g`,
    `Residual Concentration = (${round(input.measuredResidualMassG, 4)} / ${round(m0, 4)}) * 10^6 = ${round(residualPpm, 2)} ppm (LOD=${input.analyticalLodMgPerKg} ppm, LOQ=${loqPpm} ppm)`,
  ];

  return {
    id: `ver-${Date.now().toString(36)}`,
    timestamp: new Date().toISOString(),
    modelVersion: `PZ-VERIFY-${ENGINE_VERSION}`,
    input: { ...input, analyticalLoqMgPerKg: loqPpm, acceptanceTolerancePct: tolerancePct },
    unaccountedMassG: round(unaccountedMassG, 4),
    massDiscrepancyPct: round(massDiscrepancyPct, 2),
    propagatedUncertaintyG: round(propagatedUncertaintyG, 4),
    uncertaintyBreakdown: {
      instrumentUncertaintyG: round(instrumentUncertaintyG, 4),
      samplingUncertaintyG: round(samplingUncertaintyG, 4),
      modelUncertaintyG: round(modelUncertaintyG, 4),
      parameterUncertaintyG: round(parameterUncertaintyG, 4),
      combinedUncertaintyG: round(propagatedUncertaintyG, 4),
    },
    confidenceInterval95G: [ciLow, ciHigh],
    residualPpm: round(residualPpm, 2),
    belowLod,
    belowLoq,
    analyticalInterpretation,
    status,
    statusRationale,
    missingEvidenceFlags,
    calculationSteps,
  };
}

// ---------------------------------------------------------------------------
// SENSITIVITY ANALYSIS ENGINE (Section 6.3)
// ---------------------------------------------------------------------------
export function computeSensitivityAnalysis(
  config: PackageConfiguration,
  material: MaterialCandidate,
  pathwayId: TerminationPathwayId,
  terminationTempC: number,
  targetMetric: SensitivityAnalysisResponse['targetMetric']
): SensitivityAnalysisResponse {
  const evalMetric = (
    cfg: PackageConfiguration,
    mat: MaterialCandidate,
    tTerm: number
  ): number => {
    const form = computeFormation(cfg, mat);
    const prot = computeProtection(cfg, mat, form);
    const meta = PATHWAY_META[pathwayId];
    const k = arrheniusRate(mat, tTerm, meta.rateMultiplier, {
      aqueousPh: cfg.aqueousPh,
      oxygenAvailability: cfg.oxygenAvailability,
      soilExposureActive: cfg.soilExposureActive,
    });
    const m0 = form.totalPackageMassG;
    const mRem = m0 * Math.exp(-k * 90);
    const mRec = (m0 - mRem) * meta.recoveryEfficiency;
    const t95 = Math.min(480, Math.log(20) / k);
    const energy =
      form.formationEnergyKJ +
      m0 * meta.energyPerGJouleFactor +
      Math.max(0, tTerm - 25) * 0.12 +
      4.2;

    switch (targetMetric) {
      case 'residualMassG':
        return round(mRem, 3);
      case 'protectionPeakG':
        return round(prot.estimatedPeakG, 2);
      case 'transformationTimeMin':
        return round(t95, 2);
      case 'energyConsumptionKJ':
        return round(energy, 2);
      case 'recoveryEfficiencyPct':
        return round((mRec / Math.max(0.1, m0)) * 100, 2);
    }
  };

  const baselineValue = evalMetric(config, material, terminationTempC);

  const perturbations: Array<{
    parameter: string;
    parameterKey: string;
    baselineDisplay: string;
    low: number;
    high: number;
    explanation: string;
  }> = [
    {
      parameter: 'Termination Temperature',
      parameterKey: 'terminationTempC',
      baselineDisplay: `${terminationTempC} °C`,
      low: evalMetric(config, material, Math.max(20, terminationTempC * 0.8)),
      high: evalMetric(config, material, Math.min(150, terminationTempC * 1.2)),
      explanation: 'Drives exponential Arrhenius acceleration of rate constant k(T).',
    },
    {
      parameter: 'Shell Wall Thickness',
      parameterKey: 'wallThicknessMm',
      baselineDisplay: `${config.wallThicknessMm} mm`,
      low: evalMetric({ ...config, wallThicknessMm: Math.max(1.5, config.wallThicknessMm * 0.8) }, material, terminationTempC),
      high: evalMetric({ ...config, wallThicknessMm: Math.min(20, config.wallThicknessMm * 1.2) }, material, terminationTempC),
      explanation: 'Directly scales polymer volume, total mass m0, and formation/termination energy.',
    },
    {
      parameter: 'Cellular Lattice Infill',
      parameterKey: 'infillFraction',
      baselineDisplay: `${Math.round(config.infillFraction * 100)}%`,
      low: evalMetric({ ...config, infillFraction: Math.max(0.1, config.infillFraction * 0.8) }, material, terminationTempC),
      high: evalMetric({ ...config, infillFraction: Math.min(0.85, config.infillFraction * 1.2) }, material, terminationTempC),
      explanation: 'Governs cushion impact stopping stroke (G-load) and internal lattice polymer mass.',
    },
    {
      parameter: 'Drop Height',
      parameterKey: 'dropHeightCm',
      baselineDisplay: `${config.dropHeightCm} cm`,
      low: evalMetric({ ...config, dropHeightCm: Math.max(15, config.dropHeightCm * 0.8) }, material, terminationTempC),
      high: evalMetric({ ...config, dropHeightCm: Math.min(240, config.dropHeightCm * 1.2) }, material, terminationTempC),
      explanation: 'Linearly increases kinetic energy and peak deceleration during impact.',
    },
    {
      parameter: 'Activation Energy Ea',
      parameterKey: 'activationEnergyKJPerMol',
      baselineDisplay: `${material.activationEnergyKJPerMol ?? 45} kJ/mol`,
      low: evalMetric(
        config,
        { ...material, activationEnergyKJPerMol: (material.activationEnergyKJPerMol ?? 45) * 0.8 },
        terminationTempC
      ),
      high: evalMetric(
        config,
        { ...material, activationEnergyKJPerMol: (material.activationEnergyKJPerMol ?? 45) * 1.2 },
        terminationTempC
      ),
      explanation: 'Controls temperature sensitivity of transformation kinetics above 25 °C.',
    },
  ];

  const maxSwing = Math.max(
    1e-6,
    ...perturbations.map((p) => Math.abs(p.high - p.low))
  );

  const rankedParameters: SensitivityParameterResult[] = perturbations
    .map((p) => {
      const swing = round(Math.abs(p.high - p.low), 3);
      return {
        parameter: p.parameter,
        parameterKey: p.parameterKey,
        baselineValue: p.baselineDisplay,
        lowOutput: p.low,
        highOutput: p.high,
        swingMagnitude: swing,
        normalizedSensitivityPct: round((swing / maxSwing) * 100, 1),
        explanation: p.explanation,
      };
    })
    .sort((a, b) => b.swingMagnitude - a.swingMagnitude);

  const unitMap: Record<SensitivityAnalysisResponse['targetMetric'], string> = {
    residualMassG: 'g',
    protectionPeakG: 'G',
    transformationTimeMin: 'min',
    energyConsumptionKJ: 'kJ',
    recoveryEfficiencyPct: '%',
  };

  return {
    targetMetric,
    targetUnits: unitMap[targetMetric],
    baselineValue,
    rankedParameters,
  };
}

// ---------------------------------------------------------------------------
// MODULE 09: DETERMINISTIC SCIENTIFIC RESEARCH ASSISTANT (NO LLM CALLS)
// ---------------------------------------------------------------------------
export function runDeterministicAssistantAnalysis(params: {
  question?: string;
  config?: PackageConfiguration;
  material?: MaterialCandidate;
  protection?: ProtectionResult;
  verification?: VerificationResult;
  simulation?: LifecycleSimulationRun;
}): AssistantAnalysisResponse {
  const findings: AssistantFinding[] = [];
  const { question, config, material, protection, verification, simulation } = params;

  if (config && material) {
    if (material.glassTransitionC !== null && config.ambientTempC >= material.glassTransitionC - 10) {
      findings.push({
        id: 'find-tg-margin',
        severity: config.ambientTempC >= material.glassTransitionC ? 'CRITICAL' : 'WARNING',
        category: 'THERMODYNAMIC_LIMIT',
        title: `Ambient temperature (${config.ambientTempC} °C) approaches polymer Tg (${material.glassTransitionC} °C)`,
        explanation:
          'Operating within 10 °C of Tg activates viscoelastic softening and reduces thin-wall buckling capacity in the Protection Engine.',
        evidenceBasis: `Material Tg = ${material.glassTransitionC} °C; transit ambient = ${config.ambientTempC} °C.`,
        recommendedAction:
          'Select a higher-Tg candidate (e.g., Diels-Alder network, Tg 94 °C) or enable the n-Eicosane thermal buffer pad.',
      });
    }

    if (
      material.moistureSensitivity === 'HIGH' &&
      !config.includeMoistureBarrier &&
      config.relativeHumidityPct > 65
    ) {
      findings.push({
        id: 'find-moisture-unprotected',
        severity: 'CRITICAL',
        category: 'THERMODYNAMIC_LIMIT',
        title: 'High moisture sensitivity without barrier above 65% RH',
        explanation:
          'Without a hydrophobic coating, moisture ingress softens compressive strength (0.62x multiplier) and risks premature disassembly.',
        evidenceBasis: `WVTR = ${material.wvtrGPerM2Day ?? 'unknown'} g/m²·d; barrier disabled; RH = ${config.relativeHumidityPct}%.`,
        recommendedAction: 'Enable the 45 µm hydrophobic barrier layer or reduce ambient humidity.',
      });
    }

    const formation = computeFormation(config, material);
    const pathways = compareTerminationPathways(formation.totalPackageMassG, material, 60, 60, 101);
    const bestRecovery = [...pathways].sort((a, b) => b.estimatedRecoveredMassG - a.estimatedRecoveredMassG)[0];
    findings.push({
      id: 'find-pathway-opt',
      severity: 'INFO',
      category: 'PATHWAY_COMPARISON',
      title: `Highest modeled feedstock recovery: ${bestRecovery.label}`,
      explanation: `At 60 °C over 60 min, ${bestRecovery.label} recovers ${bestRecovery.estimatedRecoveredMassG} g of ${formation.totalPackageMassG} g (${bestRecovery.recoveryEfficiencyPct}%) at ${bestRecovery.energyConsumptionKJ} kJ.`,
      evidenceBasis: `Zeroing Engine (PZ-KIN-ARRHENIUS-2.0, k_eff = ${bestRecovery.kEffectivePerMin} min⁻¹).`,
      recommendedAction: 'Review effluent/containment flags before selecting this pathway for benchtop trials.',
    });
  }

  if (protection && protection.overallStatus !== 'PASS_WITHIN_APPROXIMATION') {
    findings.push({
      id: 'find-protection-fail',
      severity: protection.overallStatus === 'EXCEEDS_THRESHOLD' ? 'CRITICAL' : 'WARNING',
      category: 'PARAMETER_VALIDATION',
      title: `Protection threshold exceedance for ${protection.cargoCategory.replace(/_/g, ' ')}`,
      explanation: `Peak deceleration is ${protection.estimatedPeakG} G (limit ${protection.thresholds.maxPeakG} G) and compression SF is ${protection.compressionSafetyFactor}x (min ${protection.thresholds.minCompressionSafetyFactor}x).`,
      evidenceBasis: `Protection Engine (${protection.modelId}) analytical estimate.`,
      recommendedAction: 'Increase wall thickness or tune cellular infill fraction and re-evaluate.',
    });
  }

  if (simulation) {
    const mc = simulation.monteCarlo;
    findings.push({
      id: 'find-uncertainty-bounds',
      severity: 'INFO',
      category: 'UNCERTAINTY_EXPLANATION',
      title: `Monte Carlo 95% residual mass interval: [${mc.residualMassStats.p5}, ${mc.residualMassStats.p95}] g`,
      explanation: `Across ${mc.iterations} seeded iterations (seed ${mc.seed}), modeled residual mass mean is ${mc.residualMassStats.mean} g (SD ${mc.residualMassStats.stdDev} g), assuming Normal COV=14% on rate k.`,
      evidenceBasis: `Simulation ${simulation.id} · Model ${simulation.modelVersion}.`,
      recommendedAction: 'Treat this interval as an assumed prior; calibrate k variance with >= 3 gravimetric replicates.',
    });
  }

  if (verification) {
    if (verification.status === 'FAILED_MASS_BALANCE') {
      findings.push({
        id: 'find-mass-balance-fail',
        severity: 'CRITICAL',
        category: 'MASS_BALANCE',
        title: `Verification failed mass-balance closure (${verification.massDiscrepancyPct}% discrepancy)`,
        explanation: verification.statusRationale.join(' '),
        evidenceBasis: `Verification ${verification.id} (${verification.calculationSteps[0]}).`,
        recommendedAction: 'Audit filtration losses, drying completeness, and volatile trap seals before re-running verification.',
      });
    } else if (verification.missingEvidenceFlags.length > 0 || verification.status !== 'VERIFIED_WITHIN_DETECTION_LIMITS') {
      findings.push({
        id: 'find-evidence-gaps',
        severity: 'WARNING',
        category: 'EVIDENCE_GAP',
        title: `Verification status: ${verification.status}`,
        explanation: `${verification.statusRationale.join(' ')} ${verification.missingEvidenceFlags.join('; ')}`,
        evidenceBasis: `Verification ${verification.id} · LOD ${verification.input.analyticalLodMgPerKg} ppm.`,
        recommendedAction: 'Complete FTIR/GC-MS characterization and verify residual <= LOD before certification.',
      });
    }
  }

  // Deterministic Question Answering
  let directAnswer: string | undefined;
  if (question && question.trim().length > 0) {
    const q = question.toLowerCase();
    if (q.includes('fail') || q.includes('why') || q.includes('verification') || q.includes('mass')) {
      if (verification) {
        directAnswer = `Record ${verification.id} (${verification.status}): The initial mass was ${verification.input.initialMassG} g. The recovered mass was ${verification.input.recoveredMassG} g, and the measured residual was ${verification.input.measuredResidualMassG} g. This leaves ${verification.unaccountedMassG} g unaccounted (${verification.massDiscrepancyPct}% discrepancy vs ${verification.input.acceptanceTolerancePct}% limit). ${verification.statusRationale.join(' ')}`;
      } else {
        directAnswer = 'No verification record is currently selected. Submit a sample in the Verification Lab to evaluate mass conservation.';
      }
    } else if (q.includes('uncert') || q.includes('monte carlo') || q.includes('confidence')) {
      if (simulation) {
        const s = simulation.monteCarlo.residualMassStats;
        directAnswer = `Based on simulation ${simulation.id} (seed ${simulation.seed}, ${simulation.iterations} trials), residual mass has mean ${s.mean} g, median ${s.p50} g, and 95% bounds [${s.p5}, ${s.p95}] g. Note: these intervals rely on assumed Normal priors on k (±14% COV) rather than empirical replicate variance.`;
      } else if (verification) {
        directAnswer = `Verification ${verification.id} propagates balance uncertainty (±${verification.input.balanceUncertaintyG} g) via root-sum-square, giving sigma = ±${verification.propagatedUncertaintyG} g and 95% unaccounted mass CI [${verification.confidenceInterval95G[0]}, ${verification.confidenceInterval95G[1]}] g.`;
      } else {
        directAnswer = 'Run a Lifecycle Simulation or Verification assay to generate quantitative uncertainty bounds.';
      }
    } else if (q.includes('pathway') || q.includes('compare') || q.includes('zero')) {
      if (config && material) {
        const form = computeFormation(config, material);
        const list = compareTerminationPathways(form.totalPackageMassG, material, 60, 60, 101);
        const top = list.filter((p) => p.feasibleForMaterial).sort((a, b) => b.estimatedRecoveredMassG - a.estimatedRecoveredMassG);
        directAnswer = `For ${material.name} (${form.totalPackageMassG} g), ${top.length} supported pathways were evaluated at 60 °C / 60 min: ${top.map((p) => `${p.label} (${p.estimatedRecoveredMassG} g recovered, ${p.energyConsumptionKJ} kJ, t95=${p.processingTimeMin} min)`).join('; ')}.`;
      } else {
        directAnswer = 'Select a material and package configuration in the Package Designer to compare pathways.';
      }
    } else if (q.includes('next') || q.includes('experiment') || q.includes('suggest')) {
      directAnswer =
        'Recommended next empirical step: Run a 3-replicate gravimetric disassembly trial at two temperatures (e.g., 35 °C and 55 °C) with FTIR-ATR and GC-MS assays to replace the assumed ±14% kinetic COV with measured variance and verify whether barrier delamination generates micro-particulate residue.';
    } else {
      directAnswer = `Evaluated active state (${material?.name || 'no material loaded'}). ${findings.map((f) => f.title).join(' · ')}. Ask specifically about verification failure, uncertainty bounds, pathway comparisons, or next experiments.`;
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    engineMode: 'DETERMINISTIC_ANALYTICAL_V2',
    questionAnswered: question?.trim() || undefined,
    directAnswer,
    summary: `Audited active workspace via deterministic physical, kinetic, and conservation rules (${findings.length} structured finding${findings.length === 1 ? '' : 's'}).`,
    findings,
  };
}

// ---------------------------------------------------------------------------
// MODEL VALIDATION LABORATORY (Predicted vs Reference Comparison Metrics)
// ---------------------------------------------------------------------------
export function evaluateModelValidation(
  req: ModelValidationRequest,
  customMaterials: MaterialCandidate[] = []
): ModelValidationResponse {
  if (!req || !Array.isArray(req.points) || req.points.length === 0) {
    throw new Error('At least one reference data point is required for model validation.');
  }
  if (!req.datasetName || !req.datasetName.trim()) {
    throw new Error('Validation dataset name is required.');
  }
  if (!req.modelId || !req.modelId.trim()) {
    throw new Error('Target modelId is required.');
  }

  const evaluatedPoints: ModelValidationDataPoint[] = req.points.map((pt, idx) => {
    if (!Number.isFinite(pt.referenceValue)) {
      throw new Error(`Point ${idx + 1} ('${pt.label}') has non-finite referenceValue.`);
    }

    let predicted: number;
    if (pt.predictedValue !== undefined && Number.isFinite(pt.predictedValue)) {
      predicted = pt.predictedValue;
    } else if (
      req.modelId === 'PZ-KIN-ARRHENIUS-2.0' &&
      pt.materialId &&
      Number.isFinite(pt.initialMassG) &&
      Number.isFinite(pt.timeMin)
    ) {
      const mat = resolveMaterial(pt.materialId, customMaterials);
      const pathway: TerminationPathwayId = pt.pathwayId || 'REVERSIBLE_DISASSEMBLY';
      const meta = PATHWAY_META[pathway];
      if (!meta) throw new Error(`Unknown pathwayId '${pathway}' in validation point ${idx + 1}.`);
      const k = arrheniusRate(mat, pt.terminationTempC ?? 50, meta.rateMultiplier);
      predicted = round(pt.initialMassG! * Math.exp(-k * Math.max(0, pt.timeMin!)), 4);
    } else {
      throw new Error(
        `Point ${idx + 1} ('${pt.label}') must supply predictedValue (or materialId + initialMassG + timeMin for PZ-KIN-ARRHENIUS-2.0).`
      );
    }

    const residual = round(predicted - pt.referenceValue, 4);
    const absError = round(Math.abs(residual), 4);
    const pctError =
      Math.abs(pt.referenceValue) > 1e-9
        ? round((absError / Math.abs(pt.referenceValue)) * 100, 2)
        : null;

    return {
      label: pt.label || `Point ${idx + 1}`,
      referenceValue: round(pt.referenceValue, 4),
      predictedValue: round(predicted, 4),
      residual,
      absError,
      pctError,
    };
  });

  const n = evaluatedPoints.length;
  const mae = round(
    evaluatedPoints.reduce((s, p) => s + p.absError, 0) / n,
    4
  );
  const rmse = round(
    Math.sqrt(evaluatedPoints.reduce((s, p) => s + p.residual * p.residual, 0) / n),
    4
  );
  const validPct = evaluatedPoints.map((p) => p.pctError).filter((x): x is number => x !== null);
  const mapePct =
    validPct.length > 0
      ? round(validPct.reduce((s, v) => s + v, 0) / validPct.length, 2)
      : null;

  const meanRef = evaluatedPoints.reduce((s, p) => s + p.referenceValue, 0) / n;
  const ssTot = evaluatedPoints.reduce((s, p) => s + Math.pow(p.referenceValue - meanRef, 2), 0);
  const ssRes = evaluatedPoints.reduce((s, p) => s + p.residual * p.residual, 0);
  const r2 = n >= 3 && ssTot > 1e-12 ? round(1 - ssRes / ssTot, 4) : null;

  const notes: string[] = [
    `Dataset origin explicitly tagged as ${req.dataOrigin.replace(/_/g, ' ')}.`,
  ];
  if (r2 === null) {
    notes.push('Coefficient of determination R² omitted (requires N >= 3 with non-zero variance in reference values).');
  }
  if (mapePct === null) {
    notes.push('MAPE omitted because reference values include zero.');
  }
  if (req.notes) notes.push(req.notes);

  return {
    datasetName: req.datasetName.trim(),
    modelId: req.modelId.trim(),
    dataOrigin: req.dataOrigin,
    units: req.units || 'units',
    evaluatedAt: new Date().toISOString(),
    points: evaluatedPoints,
    metrics: {
      mae,
      rmse,
      mapePct,
      r2,
      sampleCount: n,
    },
    interpretationNotes: notes,
  };
}

// ---------------------------------------------------------------------------
// MULTI-PARAMETER DESIGN OPTIMIZATION (Pareto Trade-Off Sweep)
// ---------------------------------------------------------------------------
export function runMultiParameterOptimization(
  req: OptimizationRequest,
  customMaterials: MaterialCandidate[] = []
): OptimizationResponse {
  validatePackageConfig(req.config);
  if (!PATHWAY_META[req.pathwayId]) {
    throw new Error(`Unknown termination pathway '${String(req.pathwayId)}'.`);
  }
  if (!Number.isFinite(req.terminationTempC) || req.terminationTempC < -40 || req.terminationTempC > 250) {
    throw new Error('Termination temperature must be between -40 °C and 250 °C.');
  }

  const candidateMaterialIds =
    Array.isArray(req.materialIds) && req.materialIds.length > 0
      ? req.materialIds
      : ['mat-pva-mcc', 'mat-cppa-da', 'mat-da-vitrimer', 'mat-alginate-ca', 'mat-plga-5050'];

  const resolvedMaterials = candidateMaterialIds.map((id) => resolveMaterial(id, customMaterials));

  const wallMin = Math.max(1.5, req.wallMinMm ?? 2.5);
  const wallMax = Math.min(20, Math.max(wallMin, req.wallMaxMm ?? 9.5));
  const wallSteps = Math.max(2, Math.min(6, Math.round(req.wallSteps ?? 4)));

  const infillMin = Math.max(0.08, req.infillMin ?? 0.16);
  const infillMax = Math.min(0.85, Math.max(infillMin, req.infillMax ?? 0.62));
  const infillSteps = Math.max(2, Math.min(6, Math.round(req.infillSteps ?? 4)));

  const baseThresholds = CARGO_THRESHOLDS[req.config.cargoCategory];
  const maxPeakG =
    req.maxPeakGOverride !== undefined && Number.isFinite(req.maxPeakGOverride) && req.maxPeakGOverride > 0
      ? req.maxPeakGOverride
      : baseThresholds.maxPeakG;
  const minSF =
    req.minCompressionSfOverride !== undefined &&
    Number.isFinite(req.minCompressionSfOverride) &&
    req.minCompressionSfOverride > 0
      ? req.minCompressionSfOverride
      : baseThresholds.minCompressionSafetyFactor;

  const linspace = (min: number, max: number, steps: number) => {
    if (steps <= 1 || Math.abs(max - min) < 1e-6) return [round(min, 3)];
    return Array.from({ length: steps }, (_, i) => round(min + ((max - min) * i) / (steps - 1), 3));
  };

  const walls = linspace(wallMin, wallMax, wallSteps);
  const infills = linspace(infillMin, infillMax, infillSteps);
  const meta = PATHWAY_META[req.pathwayId];
  const candidates: OptimizationCandidate[] = [];

  for (const mat of resolvedMaterials) {
    for (const wall of walls) {
      for (const infill of infills) {
        if (candidates.length >= 120) break;
        const cfg: PackageConfiguration = {
          ...req.config,
          materialId: mat.id,
          wallThicknessMm: wall,
          infillFraction: infill,
        };
        const form = computeFormation(cfg, mat);
        const prot = computeProtection(cfg, mat, form);
        const m0 = form.totalPackageMassG;
        const kEff = arrheniusRate(mat, req.terminationTempC, meta.rateMultiplier, {
          aqueousPh: cfg.aqueousPh,
          oxygenAvailability: cfg.oxygenAvailability,
          soilExposureActive: cfg.soilExposureActive,
        });
        const finalRemainingMassG = round(m0 * Math.exp(-kEff * 90), 3);
        const transformed = Math.max(0, m0 - finalRemainingMassG);
        const recovered = transformed * meta.recoveryEfficiency;
        const totalEnergyKJ = round(
          form.formationEnergyKJ +
            m0 * meta.energyPerGJouleFactor +
            Math.max(0, req.terminationTempC - 25) * 0.12 +
            4.2,
          2
        );

        const constraintNotes: string[] = [];
        if (prot.estimatedPeakG > maxPeakG) {
          constraintNotes.push(`Peak G ${prot.estimatedPeakG} > ${maxPeakG} G limit`);
        }
        if (prot.compressionSafetyFactor < minSF) {
          constraintNotes.push(`Buckling SF ${prot.compressionSafetyFactor}x < ${minSF}x min`);
        }
        const feasible = constraintNotes.length === 0;

        candidates.push({
          id: `${mat.id}-w${wall}-i${Math.round(infill * 100)}`,
          materialId: mat.id,
          materialName: mat.name,
          wallThicknessMm: wall,
          infillFraction: infill,
          totalPackageMassG: form.totalPackageMassG,
          estimatedPeakG: prot.estimatedPeakG,
          compressionSafetyFactor: prot.compressionSafetyFactor,
          totalEnergyKJ,
          finalRemainingMassG,
          recoveryEfficiencyPct: round((recovered / Math.max(1e-6, m0)) * 100, 1),
          feasible,
          paretoOptimal: false,
          constraintNotes,
        });
      }
    }
  }

  // Exact Pareto non-dominance check among feasible candidates:
  // Minimize: totalPackageMassG, totalEnergyKJ, finalRemainingMassG
  // Maximize: recoveryEfficiencyPct
  const feasibleList = candidates.filter((c) => c.feasible);
  for (const a of feasibleList) {
    const dominated = feasibleList.some(
      (b) =>
        b.id !== a.id &&
        b.totalPackageMassG <= a.totalPackageMassG &&
        b.totalEnergyKJ <= a.totalEnergyKJ &&
        b.finalRemainingMassG <= a.finalRemainingMassG &&
        b.recoveryEfficiencyPct >= a.recoveryEfficiencyPct &&
        (b.totalPackageMassG < a.totalPackageMassG ||
          b.totalEnergyKJ < a.totalEnergyKJ ||
          b.finalRemainingMassG < a.finalRemainingMassG ||
          b.recoveryEfficiencyPct > a.recoveryEfficiencyPct)
    );
    a.paretoOptimal = !dominated;
  }

  const paretoFrontier = feasibleList
    .filter((c) => c.paretoOptimal)
    .sort((a, b) => a.totalPackageMassG - b.totalPackageMassG);

  return {
    evaluatedCount: candidates.length,
    feasibleCount: feasibleList.length,
    paretoCount: paretoFrontier.length,
    constraints: {
      maxPeakG,
      minCompressionSafetyFactor: minSF,
      pathwayId: req.pathwayId,
      terminationTempC: req.terminationTempC,
    },
    assumptions: [
      'Deterministic grid sweep over reduced-order Formation, Protection, and Arrhenius models.',
      'Pareto non-dominance evaluated simultaneously across minimum mass, minimum energy, minimum residual solid, and maximum feedstock recovery — no scalar composite score or single overall winner is assigned.',
    ],
    candidates,
    paretoFrontier,
  };
}

