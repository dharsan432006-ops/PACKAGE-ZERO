# PACKAGE-ZERO Scientific Methodology

All scientific calculations reside in `src/server/engines.ts` (`ENGINE_VERSION = '2.1.0'`) and operate deterministically using SI units internally.

## 1. Engine 1: Formation Engine (`PZ-FORM-2.0`)

- **Geometry:** Converts cargo dimensions (`cargoLengthMm`, `cargoWidthMm`, `cargoHeightMm`) and `wallThicknessMm` from `mm` to `m`. Applies `12 mm` symmetric internal clearance (`param-clearance-mm`) to compute inner cavity dimensions, outer shell volume $V_{\text{shell}} = V_{\text{outer}} - V_{\text{inner}}$, and cellular cushion lattice volume $V_{\text{lattice}} = (V_{\text{inner}} - V_{\text{cargo}})\,\phi_{\text{infill}}$.
- **Component Mass Accounting:** $m_i = \rho_i V_i$ converting $\text{g/cm}^3 \to \text{kg/m}^3$. Optionally includes a $45\,\mu\text{m}$ hydrophobic wax barrier ($\rho = 950\,\text{kg/m}^3$), Mg/SiO$_2$ sensor trace ($0.68\,\text{g}$ nominal), and microencapsulated n-eicosane PCM pad ($\ge 8\,\text{g}$).
- **Uncertainty:** Reports `±3.5%` formation mass tolerance (`param-formation-mass-tol`) as an explicit engineering prior.

## 2. Engine 2: Protection Engine (`PZ-PROT-IMPACT-2.0`, `PZ-PROT-STRUCT-2.0`, `PZ-PROT-THERM-2.0`)

- **Impact Shock (`PZ-PROT-IMPACT-2.0`):** 1D work-energy deceleration $G_{\text{peak}} = (h_{\text{drop}} / d_{\text{stop}}) \cdot K_{\text{dyn}}$ with $K_{\text{dyn}} = 1.45$ and cushion stroke scaling based on Gibson-Ashby cellular plateau densification.
- **Structural Buckling & Bending (`PZ-PROT-STRUCT-2.0`):**
  - Thin-wall critical load $P_{\text{crit}} = \sigma_y A_{\text{wall}} K_{\text{knockdown}} f_T f_{\text{RH}}$ with $K_{\text{knockdown}} = 0.045$ and thermal/humidity softening multipliers.
  - Euler-Bernoulli simply supported top lid deflection $\delta_{\max} = \frac{5 w L^4}{384 E I}$.
- **Thermal & Moisture (`PZ-PROT-THERM-2.0`):** 1D lumped thermal capacitance $\tau = 2.5 R_{\text{th}} C_{\text{th}}$ and ASTM-style WVTR moisture permeation plus discrete splash uptake (`waterExposureEvents`).
- **Vibration Transmissibility:** 1-DOF linear damped transmissibility estimate using base polymer hysteretic damping plus infill void contribution.
- **Unknown Property Guard:** When a material property (`youngsModulusMPa`, `yieldStrengthMPa`, `glassTransitionC`, `thermalConductivityWPerMK`, `wvtrGPerM2Day`) is `null`, the engine substitutes a documented conservative screening placeholder, adds an entry to `unknownPropertyFlags`, and raises `incompleteDataWarning`.

## 3. Engine 3: Material Intelligence (`PZ-MATINTEL-2.0`)

- Evaluates candidate compatibility across `Primary Load-Bearing Suitability`, `Transit Thermal Envelope vs. Tg`, and `Humidity & Water Barrier Compatibility` (`COMPATIBLE`, `CAUTION`, `INCOMPATIBLE`, or `INSUFFICIENT_DATA`).
- Surfaces `unknownPropertyFlags`, `structuralRoleSuitability`, `barrierSynergyNote`, pathway trigger matrix, and a reduced-order Remaining Useful Life (RUL) screening proxy (`LOW_CONFIDENCE_MISSING_DATA` when core fields are `null`).

## 4. Engine 4: Controlled Zeroing & Lifecycle Simulation (`PZ-KIN-ARRHENIUS-2.0`)

- **Arrhenius Rate Scaling:**
  $$k_{\text{eff}}(T) = k_{\text{ref}} f_{\text{pathway}} f_{\text{env}} \exp\!\left(-\frac{E_a}{R}\left(\frac{1}{T} - \frac{1}{T_{\text{ref}}}\right)\right)$$
  with $R = 8.3144626 \times 10^{-3}\text{ kJ/(mol}\cdot\text{K)}$ and $T_{\text{ref}} = 298.15\text{ K}$.
- **First-Order Kinetics:** $m(t) = m_0 \exp(-k_{\text{eff}}(T)\,t)$ across 6 pathways (`REVERSIBLE_DISASSEMBLY`, `CONTROLLED_DEPOLYMERIZATION`, `CHEMICAL_NEUTRALIZATION`, `MATERIAL_RECOVERY`, `TRANSIENT_ELECTRONIC_DEACTIVATION`, `INFORMATION_ERASURE`).
- **Deterministic Monte Carlo:** Uses seeded Mulberry32 PRNG + Box-Muller Gaussian sampling (`14%` COV on $k$ in lifecycle runs, `12%` COV in pathway screening; `±3.5 pp` efficiency sigma; `±3.5 kJ` energy sigma) to produce reproducible `p5`, `p25`, `p50`, `p75`, `p95` quantiles and histograms.

## 5. Engine 5: Verification Engine (`PZ-VERIFY-MC-2.0`)

- **Unit & Basis Consistency:** Normalizes `g`, `kg`, and `mg` inputs to internal grams (`g`). Rejects invalid units or mismatched `sampleBasis` vs. `recoveredSampleBasis` (`DRY_BASIS`, `AS_RECEIVED`, `OVEN_DRIED`).
- **Mass Conservation:** $m_{\text{unacc}} = m_0 - m_{\text{rec}} - m_{\text{res}}$ and discrepancy $(\%) = \frac{|m_{\text{unacc}}|}{m_0}\times 100$.
- **4-Component RSS Uncertainty (NIST TN 1297):**
  $$\sigma_{\text{comb}} = \sqrt{(\sqrt{3}\sigma_{\text{bal}})^2 + \sigma_{\text{sampling}}^2 + (0.004\,m_0)^2 + (0.001\,m_0)^2}$$
- **5 Verification Outcomes:** `VERIFIED_WITHIN_DETECTION_LIMITS`, `FAILED_MASS_BALANCE`, `INSUFFICIENT_EVIDENCE`, `INCONCLUSIVE`, and `NOT_VERIFIED`. Residual $\le \text{LOD}$ strictly outputs `"Not detected above the specified analytical detection limit."`.
