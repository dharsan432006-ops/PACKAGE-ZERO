import type { ModelCalculationMetadata } from './types';

export const DATASET_VERSION = 'PZ-MATDB-2.1.0';

export const SCIENTIFIC_MODEL_REGISTRY: ModelCalculationMetadata[] = [
  {
    modelId: 'PZ-FORM-2.0',
    modelName: 'Parametric Enclosure Geometry & Component Mass Accounting',
    version: '2.0.0',
    equation:
      'V_shell = V_outer - V_inner; V_lattice = (V_inner - V_cargo) * phi_infill; m_i = rho_i * V_i',
    inputUnits: 'mm (converted internally to m), g/cm³ (converted to kg/m³), dimensionless infill',
    outputUnits: 'kg (displayed as g), m² (cm²), kJ, min',
    validityRange: 'Rectangular prismatic cargo 30–400 mm; wall thickness 1.5–25 mm; infill 0.10–0.80',
    validationStatus: 'ANALYTICALLY_VERIFIED',
    assumptions: [
      'Uniform wall thickness around a 12 mm symmetric internal cushion clearance.',
      'Isotropic cellular cushion lattice with linear volume scaling by infill fraction.',
      'Formation energy represents polymer processing/curing enthalpy; upstream resin synthesis excluded.',
    ],
    limitations: [
      'Does not model non-rectangular curved or ribbed shell topologies.',
      'Process mass variance (±3.5%) is an assumed engineering tolerance.',
    ],
  },
  {
    modelId: 'PZ-PROT-IMPACT-2.0',
    modelName: '1D Work-Energy Cushion Impact & Gibson-Ashby Plateau Scaling',
    version: '2.0.0',
    equation:
      'G_peak = (h_drop / d_stop) * K_dyn; d_stop = d_clearance * (0.85 - 0.45 * phi_infill) / k_stiff',
    inputUnits: 'cm (m), MPa, dimensionless infill fraction',
    outputUnits: 'G (dimensionless multiples of 9.81 m/s²)',
    validityRange: 'Drop height 10–250 cm; open-cell elastomer/polymer cushion infill 0.15–0.70',
    validationStatus: 'REDUCED_ORDER_ESTIMATE',
    assumptions: [
      'Rigid cargo mass decelerated uniformly across effective cushion stroke.',
      'Dynamic amplification factor K_dyn = 1.45 approximates non-ideal pulse shape.',
    ],
    limitations: [
      'Engineering estimate only; does not resolve stress concentration or full 3D finite-element contact.',
    ],
  },
  {
    modelId: 'PZ-PROT-STRUCT-2.0',
    modelName: 'Thin-Wall Buckling & Euler-Bernoulli Lid Deflection Approximation',
    version: '2.0.0',
    equation:
      'P_crit = sigma_y * A_wall * K_knockdown * f_T * f_RH; delta_max = (5 * w * L^4) / (384 * E * I)',
    inputUnits: 'MPa, mm, N, °C, % RH',
    outputUnits: 'N, mm, dimensionless safety factor',
    validityRange: 'Wall thickness / span ratio < 0.15; elastic small-deflection regime (delta < wall/2)',
    validationStatus: 'REDUCED_ORDER_ESTIMATE',
    assumptions: [
      'Simply supported rectangular top plate for Euler-Bernoulli deflection estimate.',
      'Knockdown factor 0.045 accounts conservatively for shell imperfection buckling.',
    ],
    limitations: [
      'Lumped thermal softening near Tg and humidity plasticization are empirical multipliers, not viscoelastic FEA.',
    ],
  },
  {
    modelId: 'PZ-PROT-THERM-2.0',
    modelName: '1D Lumped Thermal Capacitance & ASTM-Style WVTR Permeation',
    version: '2.0.0',
    equation:
      'T_in(t) = T_0 + (T_amb - T_0) * (1 - exp(-t / (2.5 * R_th * C_th))); m_H2O = WVTR * A * t_days * f_barrier',
    inputUnits: 'W/m·K, m², g, hours, g/(m²·day)',
    outputUnits: '°C, hours (τ), % moisture mass gain',
    validityRange: 'Biot number < 0.2 assumed; constant ambient boundary temperature',
    validationStatus: 'REDUCED_ORDER_ESTIMATE',
    assumptions: [
      '20 °C conditioned initial cargo temperature.',
      'Microencapsulated n-eicosane phase-change pad modeled via effective latent heat capacity boost.',
    ],
    limitations: [
      'Does not capture diurnal solar radiation spikes or condensation phase-change inside voids.',
    ],
  },
  {
    modelId: 'PZ-KIN-ARRHENIUS-2.0',
    modelName: 'First-Order Transformation Kinetics & Arrhenius Thermal Scaling',
    version: '2.0.0',
    equation:
      'm(t) = m_0 * exp(-k(T) * t); k(T) = k_ref * f_pathway * f_env * exp((-E_a / R) * (1/T - 1/T_ref))',
    inputUnits: 'g (kg), min, kJ/mol, K (converted from °C + 273.15), R = 8.31446e-3 kJ/(mol·K)',
    outputUnits: 'g, min⁻¹, kJ',
    validityRange: '250 K ≤ T ≤ 420 K; thin films or porous lattices without severe diffusion limitation',
    validationStatus: 'LITERATURE_CALIBRATED',
    assumptions: [
      'Homogeneous first-order kinetics across accessible polymer mass.',
      'Environmental modifiers (pH, soil moisture, oxygen) act multiplicatively on effective rate.',
    ],
    limitations: [
      'Thick monolithic walls (>6 mm) typically deviate toward sigmoidal/diffusion-limited profiles.',
      'Visual disappearance of polymer never implies atomic destruction.',
    ],
  },
  {
    modelId: 'PZ-VERIFY-MC-2.0',
    modelName: 'Mass-Balance Conservation, LOD/LOQ Gating & Monte Carlo Uncertainty',
    version: '2.0.0',
    equation:
      'm_unacc = m_0 - m_rec - m_res; sigma_comb = sqrt(sigma_m0^2 + sigma_rec^2 + sigma_res^2 + (0.004 * m_0)^2)',
    inputUnits: 'g, mg/kg (ppm)',
    outputUnits: 'g, %, ppm, 95% CI [lower, upper]',
    validityRange: 'm_0 > 0; gravimetric uncertainty > 0; calibrated analytical LOD ≤ LOQ',
    validationStatus: 'ANALYTICALLY_VERIFIED',
    assumptions: [
      'Independent Gaussian balance uncertainties combined via root-sum-square (NIST TN 1297).',
      'Monte Carlo kinetic uncertainty assumes Normal ±12–14% COV on k unless experimental variance is supplied.',
    ],
    limitations: [
      'Assumed parameter distributions are explicitly labeled as computational priors, not empirical replicate distributions.',
    ],
  },
];
