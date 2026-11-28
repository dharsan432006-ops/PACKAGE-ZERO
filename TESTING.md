# PACKAGE-ZERO Testing & Verification Guide

Automated tests run via Node.js native test runner with `tsx` (`node --import tsx --test tests/*.test.ts`).

## 1. Running Test, Typecheck, and Build Commands

```bash
npm test         # Runs tests/scientificEngines.test.ts and tests/apiAndWorkflow.test.ts
npm run lint     # Runs tsc --noEmit across frontend, shared, server, and tests
npm run build    # Builds production Vite SPA bundle to dist/
```

## 2. Test Coverage Overview

### `tests/scientificEngines.test.ts` (14 unit tests)
- Strict `resolveMaterial` rejection of empty/unknown `materialId` (no default fallback) and Gaaz et al. 2015 citation scope mismatch verification.
- Engine 1 (`computeFormation`) SI geometry, component mass conservation, and invalid parameter rejection.
- Engine 2 (`computeProtection`) impact, buckling, Euler-Bernoulli deflection, thermal lag, and `null` WVTR fallback logging.
- Engine 3 (`evaluateMaterialIntelligence`) compatibility checks, unknown property flags, and RUL screening label.
- Engine 4 (`runLifecycleSimulation` & `compareTerminationPathways`) bit-for-bit Mulberry32 Monte Carlo determinism, `parameterSnapshot` capture, and Arrhenius thermal acceleration across 6 pathways.
- Engine 5 (`verifyFinalMaterialState`) synthetic 120 g failure benchmark (`1.8 g` / `1.50%`), 4-component RSS uncertainty, `kg`/`mg` unit normalization, `sampleBasis` consistency rejection, all 5 verification statuses, and strict LOD/LOQ/tolerance validation.
- Model Validation Lab (`evaluateModelValidation`) guarded $R^2$/MAPE, residual bias & 95% CI, and forced `SYNTHETIC_BENCHMARK_ONLY` outcome on synthetic/simulated datasets.
- Multi-Parameter Optimization (`runMultiParameterOptimization`) inverted bound rejection, non-dominated Pareto verification, and `uncertaintyMassG` exposure.
- Sensitivity Analysis & Deterministic Research Assistant (`runDeterministicAssistantAnalysis`) parameter ranking, two-run comparison diffing, and unsupported absolute-zero claim guard.

### `tests/apiAndWorkflow.test.ts` (7 integration tests)
- Unauthenticated `401` rejection, unsigned `x-pz-roles` header rejection, tampered/expired bearer token rejection.
- Strict role validation (`400`) and `ADMIN` passcode gating (`403` without `PZ_ADMIN_DEMO_CODE`, `200` with matching `PZ_ADMIN_DEMO_CODE`, and `ADMIN` session re-issuance).
- Unknown `materialId` (`400`) and negative geometry (`400`) validation across endpoints.
- Server-enforced RBAC denials (`403` for `LAB_OPERATOR` on design/simulation/optimization/audit/experiment creation).
- Malformed JSON body returning sanitized `400`.
- Full end-to-end connected workflow across `/api/health`, `/api/models`, `/api/parameters`, `/api/auth/session`, `/api/engines/*`, `/api/assistant/analyze`, `/api/reports/authorize-export`, `/api/audit?page=1&limit=2`, and `/api/audit/export`.

## 3. Environment Note on UI Verification

Headless browser automation (e.g., Playwright/Chromium screenshot capture) is not run inside the Node test suite; runtime verification covers Node/TypeScript unit tests, Express super-test style HTTP integration checks against `createApp()`, Vite compilation, `tsc --noEmit`, and live port-3000 HTTP endpoint smoke checks.
