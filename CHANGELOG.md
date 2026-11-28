# PACKAGE-ZERO Changelog

## Version `2.1.0` — Audit Repair, Scientific Provenance & Hardening

### Scientific Engines & Epistemic Integrity
- Added full `ScientificParameter` provenance (`75` tracked parameters across `src/shared/parameterProvenance.ts`) exposed via `GET /api/parameters` and rendered in the Materials Parameter Provenance Ledger and Technical Reports.
- Added Engine 3 (`evaluateMaterialIntelligence`, `PZ-MATINTEL-2.0`) and `POST /api/engines/material-intelligence` providing compatibility checks, `unknownPropertyFlags`, trigger matrices, and reduced-order RUL screening.
- Added `massUnit` (`g | kg | mg`) normalization and `sampleBasis` vs. `recoveredSampleBasis` consistency validation to Engine 5 (`verifyFinalMaterialState`), plus explicit `uncertaintyMethodology` and `limitations`.
- Upgraded Model Validation Lab (`evaluateModelValidation`) with `datasetVersion`, independent/dependent variable labels, residual bias, min/median/max/SD quantiles, 95% mean residual CI (`N >= 3`), acceptance criteria evaluation, and strict `SYNTHETIC_BENCHMARK_ONLY` outcome gating.
- Added inverted bound validation, `uncertaintyMassG`, `objectiveDirections`, and `uncertaintyDisclosure` to Multi-Parameter Pareto Optimization (`runMultiParameterOptimization`).

### Security, RBAC & Persistence
- Hardened `POST /api/auth/session` to require `PZ_ADMIN_DEMO_CODE` (or an existing `ADMIN` bearer token) before issuing `ADMIN` role sessions, returning `403 Admin Elevation Forbidden` otherwise.
- Added inline `PZ_ADMIN_DEMO_CODE` verification prompt in `SettingsPage.tsx` and safe `ADMIN` routing in `WorkspaceLayout.tsx` without embedding any secrets in client code.
- Added paginated `GET /api/audit?page=&limit=` support (`getServerAuditPage`) and UI pagination controls in `SettingsPage.tsx`.
- Added strict JSON backup schema validation (`validateImportedPackageConfig`), `ADMIN` role stripping on import, and `storageWarning` corruption recovery banners in `WorkspaceContext.tsx`, `WorkspaceLayout.tsx`, and `SettingsPage.tsx`.

### UI, Charts & Exports
- Protection Analysis: added `waterExposureEvents` and `transitDurationHours` controls, 6th KPI card (`Vibration Transmissibility`), uncertainty bounds, incomplete data alerts, and Recharts Drop-Height Shock & 1D Thermal Transient charts.
- Simulator, Designer, Materials, Verification, Experiments, and Reports: added Run A/B parameter ID diffs, Monte Carlo p5/p50/p95 across-run charts, Multi-Run Comparison Matrix, protocol cloning, Markdown/CSV/JSON exports, and jsPDF report inclusion of validation records and optimization sweeps.
- Research Assistant (`ResearchAssistantDrawer.tsx`): wired `secondSimulation` comparisons and expanded quick prompts for run diffs, missing material fields, and unsupported zero-impact claim guards.

### Documentation & Automated Testing
- Expanded automated tests to 21 passing tests across `tests/scientificEngines.test.ts` (14) and `tests/apiAndWorkflow.test.ts` (7).
- Updated `README.md` and added 9 companion architecture, scientific, provenance, validation, security, API, testing, and limitations documents.
