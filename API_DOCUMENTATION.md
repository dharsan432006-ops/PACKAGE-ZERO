# PACKAGE-ZERO REST API Documentation

All protected endpoints require `Authorization: Bearer <token>` issued by `POST /api/auth/session`. Invalid/missing tokens return `401 Unauthorized`; insufficient role permissions return `403 Forbidden`; invalid physical/material inputs return `400 Bad Request` without silent fallback.

## Public & Session Endpoints

| Method | Endpoint | Auth / Permission | Description & Key Fields |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Returns `{ status, service, engineVersion, computeMode: "deterministic-typescript", authMode: "DEMO_MODE_NOT_PRODUCTION_AUTH", timestamp }`. |
| `GET` | `/api/models` | Public | Returns `{ models: SCIENTIFIC_MODEL_REGISTRY }` (6 registered equations, units, validity ranges, and validation benchmarks). |
| `GET` | `/api/parameters` | Public | Returns `{ engineParameters, pathwayParameters, allParameters }` covering all 75 tracked provenance parameters. |
| `POST` | `/api/auth/session` | Public (gated for `ADMIN`) | Validates `{ actorName, roles, adminDemoCode? }`. Rejects empty/unknown roles with `400`; rejects unauthenticated `ADMIN` claims without matching `PZ_ADMIN_DEMO_CODE` with `403`. |

## Scientific Engine Endpoints

| Method | Endpoint | Permission | Description & Behavior |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/engines/design-evaluate` | `design:configure` | Runs Engine 1 (`computeFormation`) + Engine 2 (`computeProtection`). Rejects unknown `materialId` or invalid geometry with `400`. |
| `POST` | `/api/engines/design-preview` | `simulation:view` | Read-only Formation + Protection preview for roles without `design:configure`. |
| `POST` | `/api/engines/material-intelligence` | `materials:read` | Runs Engine 3 (`evaluateMaterialIntelligence`) returning compatibility checks, unknown property flags, trigger matrix, and RUL estimate. |
| `POST` | `/api/engines/lifecycle` | `simulation:run` | Runs 8-stage lifecycle + seeded Mulberry32/Box-Muller Monte Carlo sweep (`seed`, `iterations`, `parameterSnapshot`) and logs `SIMULATION_EXECUTED`. |
| `POST` | `/api/engines/zeroing` | `zeroing:compare` | Compares all 6 termination pathways (`compareTerminationPathways`) with Arrhenius scaling and environmental boundary modifiers. |
| `POST` | `/api/engines/sensitivity` | `simulation:view` | One-at-a-time ±20% perturbation ranking across 5 parameters for a selected `targetMetric`. |
| `POST` | `/api/engines/validate-model` | `simulation:view` | Computes MAE, RMSE, bias, guarded MAPE, guarded $R^2$, residual quantiles, and `validationOutcome` (`SYNTHETIC_BENCHMARK_ONLY` forced on synthetic/simulated origins). |
| `POST` | `/api/engines/optimize` | `simulation:run` | Grid sweep over materials, wall thickness, and infill fraction; checks mechanical constraints and computes exact multi-objective Pareto frontier (`paretoFrontier`). |
| `POST` | `/api/engines/verification` | `verification:submit` | Normalizes `g`/`kg`/`mg` to `g`, enforces matching `sampleBasis` vs. `recoveredSampleBasis`, computes 4-component RSS uncertainty and LOD/LOQ gating, and audits result. |

## Assistant, Governance & Audit Endpoints

| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/assistant/analyze` | Authenticated (`requireAuth`) | Module 09 deterministic rule/equation analyzer accepting `{ question, config, materialId, protection, verification, simulation, secondSimulation }`. |
| `POST` | `/api/experiments/authorize-action` | Authenticated (`requireAuth`) | Authorizes `CREATE`, `EDIT_PROTOCOL`, `APPROVE`, `RECORD_MEASUREMENT`, `VIEW_CONFIDENTIAL`; locks `APPROVED` protocols against non-Supervisor/Admin edits (`403`). |
| `POST` | `/api/reports/authorize-export` | `report:export` | Server authorization and audit logging for PDF, CSV, Markdown, and JSON Reproducibility Bundle exports. |
| `GET` | `/api/audit` | `audit:read` | Paginated server audit log (`?page=1&limit=50`) returning `{ logs, page, limit, total, totalPages }`. |
| `GET` | `/api/audit/export` | `audit:read` | Downloads full JSON snapshot of `InMemoryAuditStorageProvider` with `ephemeralNotice` and logs export event. |
