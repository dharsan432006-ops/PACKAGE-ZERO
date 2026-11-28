# Parameter Provenance & Epistemic Ledger

Every scientific constant, engineering prior, and pathway multiplier used by PACKAGE-ZERO is cataloged in `src/shared/parameterProvenance.ts` and exposed via `GET /api/parameters`.

## 1. Provenance Classifications

Parameters are classified into five `ParameterSourceType` categories:

| Source Type | Meaning |
| :--- | :--- |
| `EXPERIMENTALLY_MEASURED` | Physical constant or directly measured benchtop datum |
| `LITERATURE_DERIVED` | Value extracted or bounded from peer-reviewed literature or thermophysical handbooks |
| `ENGINEERING_ESTIMATE` | Reduced-order engineering sizing prior or conservative screening fallback |
| `ILLUSTRATIVE_ASSUMPTION` | Computational heuristic / prior requiring empirical calibration before production claims |
| `UNKNOWN` | Uncharacterized parameter explicitly flagged for measurement |

## 2. Current Ledger Inventory (`75` Tracked Parameters)

A runtime inspection of `getAllParameterProvenance()` reports **75** parameters (`DATASET_VERSION = 'PZ-MATDB-2.2.0'`, `modelVersion = '2.1.0'`):

- **`ILLUSTRATIVE_ASSUMPTION` (48):** Pathway kinetic multipliers, nominal pathway recovery efficiencies (`eta`), specific energy factors, Monte Carlo assumed priors (`COV_k_sim = 0.14`, `COV_k_zero = 0.12`, `sigma_eta = 0.035`, `sigma_E = 3.5 kJ`), thermal/humidity softening heuristics (`f_T_gt_Tg`, `f_T_near_Tg`, `f_RH`), splash uptake priors, and environmental rate modifiers (`f_pH`, `f_soil`, `f_O2_sealed`).
- **`ENGINEERING_ESTIMATE` (23):** Conservative `null`-property screening fallbacks (`E_fallback = 400 MPa`, `sigma_y_fallback = 10 MPa`, `Tg_fallback = 60 °C`, `kappa_fallback = 0.2 W/m·K`, `WVTR_fallback = 30 g/m²·d`), buckling knockdown (`K_knockdown = 0.045`), impact dynamic amplification (`K_dyn = 1.45`), barrier permeation factor (`f_barrier = 0.14`), and unmodeled verification process residual (`0.4%`).
- **`LITERATURE_DERIVED` (3):** Hydrophobic wax density (`950 kg/m³`), n-eicosane PCM density (`790 kg/m³`), and solid polymer heat capacity (`1.5 J/(g·K)`).
- **`EXPERIMENTALLY_MEASURED` (1):** Pure polycrystalline magnesium reference density (`1740 kg/m³`).

## 3. Material Citation Integrity (`SEED_MATERIALS`)

The 7 seed materials in `src/shared/seedData.ts` explicitly separate verified literature baselines from composite estimates:

- `mat-cppa-da`: End-Capped Cyclic Poly(phthalaldehyde) (`LITERATURE_DERIVED`, `wvtr: 14`)
- `mat-pva-mcc`: Polyvinyl Alcohol / Microcrystalline Cellulose (`ENGINEERING_ESTIMATE`, `wvtr: null`, `requiresVerification: true`; explicitly flags Gaaz et al. 2015 as studying PVA/HNT nanocomposites (`SCOPE_MISMATCH_FLAGGED`) rather than PVA/MCC)
- `mat-da-vitrimer`: Furan–Maleimide Diels-Alder Covalent Adaptable Network (`LITERATURE_DERIVED`, `wvtr: 9`)
- `mat-alginate-ca`: Calcium-Crosslinked Alginate Cellular Matrix (`ENGINEERING_ESTIMATE`, `wvtr: 95`)
- `mat-plga-5050`: Poly(lactic-co-glycolic acid) 50:50 (`LITERATURE_DERIVED`, `wvtr: 22`)
- `mat-mg-sio2-trace`: Magnesium / Silicon Dioxide Transient Electronic Trace (`LITERATURE_DERIVED`, `wvtr: null`)
- `mat-neicosane-pcm`: Microencapsulated n-Eicosane Phase-Change Thermal Buffer (`ENGINEERING_ESTIMATE`, `wvtr: null`)
