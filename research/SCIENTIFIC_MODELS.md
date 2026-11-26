# PACKAGE-ZERO Scientific Models Specification

All models in `src/server/engines.ts` and `src/shared/modelRegistry.ts` operate deterministically in SI units internally and expose explicit assumptions and validity domains.

## 1. Formation Engine (`PZ-FORM-2.0`)
- **Geometry:** Outer shell dimensions incorporate symmetric 12 mm cushion clearance and uniform wall thickness $t_{\text{wall}}$.
- **Mass Accounting:** $m_i = \rho_i V_i$, summing outer shell, cellular infill lattice ($V_{\text{lattice}} = (V_{\text{inner}} - V_{\text{cargo}}) \phi_{\text{infill}}$), optional 45 $\mu$m hydrophobic wax barrier, Mg/SiO$_2$ trace (0.68 g), and optional n-eicosane PCM pad.

## 2. Protection Engine (`PZ-PROT-IMPACT-2.0`, `PZ-PROT-STRUCT-2.0`, `PZ-PROT-THERM-2.0`)
- **Impact Deceleration:** $G_{\text{peak}} = (h_{\text{drop}} / d_{\text{stop}}) \cdot K_{\text{dyn}}$.
- **Thin-Wall Buckling:** $P_{\text{crit}} = \sigma_y A_{\text{wall}} K_{\text{knockdown}} f_T f_{RH}$.
- **Euler-Bernoulli Lid Deflection:** $\delta_{\max} = \frac{5 w L^4}{384 E I}$ for a simply supported rectangular top span.
- **Thermal Lag & WVTR:** 1D lumped thermal capacitance $\tau = R_{\text{th}} C_{\text{th}}$ and ASTM-style WVTR permeation scaled by barrier factor and relative humidity.

## 3. Kinetics & Monte Carlo (`PZ-KIN-ARRHENIUS-2.0`)
- **First-Order Kinetics:** $m(t) = m_0 \exp(-k_{\text{eff}}(T) t)$ with Arrhenius scaling $k(T) = k_{\text{ref}} f_{\text{pathway}} f_{\text{env}} \exp\left(-\frac{E_a}{R}\left(\frac{1}{T} - \frac{1}{T_{\text{ref}}}\right)\right)$.
- **Monte Carlo Uncertainty:** Seeded Mulberry32 PRNG + Box-Muller Gaussian sampling over $N$ trials generating empirical percentiles (`p5`, `p25`, `p50`, `p75`, `p95`) and histograms for residual mass, recovery efficiency, $t_{95}$, and energy demand.

## 4. Verification Engine (`PZ-VERIFY-MC-2.0`)
- **Mass Conservation:** $m_{\text{unacc}} = m_0 - m_{\text{rec}} - m_{\text{res}}$; discrepancy $(\%) = \frac{|m_{\text{unacc}}|}{m_0} \times 100$.
- **Uncertainty Propagation:** $\sigma_{\text{comb}} = \sqrt{3\sigma_{\text{bal}}^2 + (0.004 m_0)^2}$.
- **LOD/LOQ Gating:** Residual $\le \text{LOD}$ outputs `"Not detected above the specified analytical detection limit."`.
