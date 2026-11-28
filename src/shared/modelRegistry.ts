import type { ModelCalculationMetadata } from './types';

export const DATASET_VERSION = 'PZ-MATDB-2.2.0';

export const SCIENTIFIC_MODEL_REGISTRY: ModelCalculationMetadata[] = [
  {
    modelId: 'PZ-FORM-2.0',
    modelName: 'Parametric Enclosure Geometry & Component Mass Accounting',
    version: '2.1.0',
    equation:
      'V_shell = V_outer - V_inner; V_lattice = (V_inner - V_cargo) * phi_infill; m_i = rho_i * V_i',
    inputUnits: 'mm (converted internally to m), g/cm³ (converted to kg/m³), dimensionless infill',
    outputUnits: 'kg (displayed as g), m² (cm²), kJ, min',
    validityRange: 'Rectangular prismatic cargo 30–400 mm; wall thickness 1.5–25 mm; infill 0.05–0.95',
    validationStatus: 'MATHEMATICALLY_TESTED',
    requiredParameters: [
      'cargoLengthMm',
      'cargoWidthMm',
      'cargoHeightMm',
      'wallThicknessMm',
      'infillFraction',
      'material.densityGPerCm3',
      'material.formationEnergyJPerG',
    ],
    evidenceProvenance:
      'Exact Euclidean prismatic volume conservation and SI mass summation verified in automated unit tests; 3.5% process dispersion is an engineering prior.',
    assumptions: [
      'Uniform wall thickness around a 12 mm symmetric internal cushion clearance.',
      'Isotropic cellular cushion lattice with linear volume scaling by infill fraction.',
      'Formation energy represents polymer processing/curing enthalpy; upstream resin synthesis excluded.',
    ],
    limitations: [
      'Does not model non-rectangular curved or ribbed shell topologies.',
      'Process mass variance (±3.5%) is an assumed engineering tolerance.',
    ],
    validationRecords: [
      {
        validationDataset: 'Internal Euclidean Shell Conservation Benchmark (Unit Verified)',
        dataOrigin: 'CALCULATED_SIMULATION',
        referenceValues: [120.0],
        predictedValues: [120.0],
        units: 'g (component sum conservation check)',
        errorMetrics: {
          mae: 0,
          rmse: 0,
          bias: 0,
          mapePct: 0,
          r2: null,
          sampleCount: 1,
          minResidual: 0,
          maxResidual: 0,
          medianResidual: 0,
          stdDevResidual: 0,
          meanResidualCi95: null,
        },
        testDate: '2026-11-26',
        validationNotes:
          'Verified sum of component masses equals totalPackageMassG within 0.2 g rounding tolerance; N=1 conservation check only (R² omitted for N<3).',
      },
    ],
  },
  {
    modelId: 'PZ-PROT-IMPACT-2.0',
    modelName: '1D Work-Energy Cushion Impact & Gibson-Ashby Plateau Scaling',
    version: '2.1.0',
    equation:
      'G_peak = (h_drop / d_stop) * K_dyn; d_stop = d_clearance * (0.85 - 0.45 * phi_infill) / k_stiff',
    inputUnits: 'cm (m), MPa, dimensionless infill fraction',
    outputUnits: 'G (dimensionless multiples of 9.81 m/s²)',
    validityRange: 'Drop height 10–250 cm; open-cell elastomer/polymer cushion infill 0.15–0.70',
    validationStatus: 'REDUCED_ORDER_ESTIMATE',
    requiredParameters: [
      'dropHeightCm',
      'infillFraction',
      'material.youngsModulusMPa',
      'param-impact-k-dyn',
    ],
    evidenceProvenance:
      '1D kinematic work-energy balance paired with Gibson & Ashby (1997) cellular scaling and engineering dynamic amplification factor K_dyn = 1.45. Not calibrated against physical drop-tower accelerometers.',
    assumptions: [
      'Rigid cargo mass decelerated uniformly across effective cushion stroke.',
      'Dynamic amplification factor K_dyn = 1.45 approximates non-ideal pulse shape.',
    ],
    limitations: [
      'Reduced-order engineering estimate only; does not resolve stress concentration or 3D finite-element contact.',
    ],
    validationRecords: [],
  },
  {
    modelId: 'PZ-PROT-STRUCT-2.0',
    modelName: 'Thin-Wall Buckling & Euler-Bernoulli Lid Deflection Approximation',
    version: '2.1.0',
    equation:
      'P_crit = sigma_y * A_wall * K_knockdown * f_T * f_RH; delta_max = (5 * w * L^4) / (384 * E * I)',
    inputUnits: 'MPa, mm, N, °C, % RH',
    outputUnits: 'N, mm, dimensionless safety factor',
    validityRange: 'Wall thickness / span ratio < 0.15; elastic small-deflection regime (delta < wall/2)',
    validationStatus: 'REDUCED_ORDER_ESTIMATE',
    requiredParameters: [
      'wallThicknessMm',
      'compressionLoadN',
      'ambientTempC',
      'relativeHumidityPct',
      'material.yieldStrengthMPa',
      'material.youngsModulusMPa',
      'material.glassTransitionC',
    ],
    evidenceProvenance:
      'Analytical Euler-Bernoulli beam formula paired with empirical shell knockdown (0.045) and thermal/humidity softening heuristics. Not validated against UTM box-crush tests.',
    assumptions: [
      'Simply supported rectangular top plate for Euler-Bernoulli deflection estimate.',
      'Knockdown factor 0.045 accounts conservatively for shell imperfection buckling.',
    ],
    limitations: [
      'Lumped thermal softening near Tg and humidity plasticization are empirical multipliers, not viscoelastic FEA.',
    ],
    validationRecords: [],
  },
  {
    modelId: 'PZ-PROT-THERM-2.0',
    modelName: '1D Lumped Thermal Capacitance & ASTM-Style WVTR Permeation',
    version: '2.1.0',
    equation:
      'T_in(t) = T_0 + (T_amb - T_0) * (1 - exp(-t / (2.5 * R_th * C_th))); m_H2O = WVTR * A * t_days * f_barrier',
    inputUnits: 'W/m·K, m², g, hours, g/(m²·day)',
    outputUnits: '°C, hours (τ), % moisture mass gain',
    validityRange: 'Biot number < 0.2 assumed; constant ambient boundary temperature',
    validationStatus: 'REDUCED_ORDER_ESTIMATE',
    requiredParameters: [
      'ambientTempC',
      'relativeHumidityPct',
      'transitDurationHours',
      'cargoMassG',
      'material.thermalConductivityWPerMK',
      'material.wvtrGPerM2Day',
    ],
    evidenceProvenance:
      'Lumped RC thermal network analogy and linear Fickian permeation estimate; lacks experimental environmental chamber validation.',
    assumptions: [
      '20 °C conditioned initial cargo temperature.',
      'Microencapsulated n-eicosane phase-change pad modeled via effective latent heat capacity boost.',
    ],
    limitations: [
      'Does not capture diurnal solar radiation spikes or condensation phase-change inside voids.',
    ],
    validationRecords: [],
  },
  {
    modelId: 'PZ-KIN-ARRHENIUS-2.0',
    modelName: 'First-Order Transformation Kinetics & Arrhenius Thermal Scaling',
    version: '2.1.0',
    equation:
      'm(t) = m_0 * exp(-k(T) * t); k(T) = k_ref * f_pathway * f_env * exp((-E_a / R) * (1/T - 1/T_ref))',
    inputUnits: 'g (kg), min, kJ/mol, K (converted from °C + 273.15), R = 8.31446e-3 kJ/(mol·K)',
    outputUnits: 'g, min⁻¹, kJ',
    validityRange: '250 K ≤ T ≤ 430 K; thin films or porous lattices without severe diffusion limitation',
    validationStatus: 'LITERATURE_SUPPORTED',
    requiredParameters: [
      'material.baselineRateKPerMin',
      'material.activationEnergyKJPerMol',
      'terminationTempC',
      'pathwayId',
      'aqueousPh',
      'oxygenAvailability',
    ],
    evidenceProvenance:
      'Arrhenius exponential scaling is established physical chemistry; pathway rate multipliers, recovery fractions, and environmental modifiers are explicit illustrative engineering priors.',
    assumptions: [
      'Homogeneous first-order kinetics across accessible polymer mass.',
      'Environmental modifiers (pH, soil moisture, oxygen) act multiplicatively on effective rate.',
    ],
    limitations: [
      'Thick monolithic walls (>6 mm) typically deviate toward sigmoidal/diffusion-limited profiles.',
      'Visual disappearance of polymer never implies atomic destruction.',
    ],
    validationRecords: [],
  },
  {
    modelId: 'PZ-VERIFY-MC-2.0',
    modelName: 'Mass-Balance Conservation, LOD/LOQ Gating & Monte Carlo Uncertainty',
    version: '2.1.0',
    equation:
      'm_unacc = m_0 - m_rec - m_res; sigma_comb = sqrt(sigma_inst^2 + sigma_samp^2 + sigma_model^2 + sigma_param^2)',
    inputUnits: 'g, mg/kg (ppm)',
    outputUnits: 'g, %, ppm, 95% CI [lower, upper]',
    validityRange: 'm_0 > 0; gravimetric uncertainty > 0; calibrated analytical LOD ≤ LOQ; tolerance in (0, 100]',
    validationStatus: 'MATHEMATICALLY_TESTED',
    requiredParameters: [
      'initialMassG',
      'recoveredMassG',
      'measuredResidualMassG',
      'balanceUncertaintyG',
      'analyticalLodMgPerKg',
      'analyticalLoqMgPerKg',
      'acceptanceTolerancePct',
    ],
    evidenceProvenance:
      'Mass conservation algebra, NIST TN 1297 root-sum-square uncertainty propagation, and seeded Mulberry32 Monte Carlo quantiles verified in automated mathematical regression tests.',
    assumptions: [
      'Independent Gaussian uncertainties across instrument, sampling, model, and parameter components combined via root-sum-square.',
      'Monte Carlo kinetic uncertainty assumes Normal ±12–14% COV on k unless experimental replicate variance is supplied.',
    ],
    limitations: [
      'Assumed parameter distributions are computational priors, not empirical replicate distributions.',
    ],
    validationRecords: [
      {
        validationDataset: 'Synthetic 120 g Mass-Balance Failure Benchmark (120 / 112.4 / 5.8 g)',
        dataOrigin: 'SYNTHETIC_DEMO',
        referenceValues: [1.8],
        predictedValues: [1.8],
        units: 'g (unaccounted mass)',
        errorMetrics: {
          mae: 0,
          rmse: 0,
          bias: 0,
          mapePct: 0,
          r2: null,
          sampleCount: 1,
          minResidual: 0,
          maxResidual: 0,
          medianResidual: 0,
          stdDevResidual: 0,
          meanResidualCi95: null,
        },
        testDate: '2026-11-26',
        validationNotes:
          'Exact deterministic algebraic check against synthetic reference case; not physical experimental evidence.',
      },
    ],
  },
];
