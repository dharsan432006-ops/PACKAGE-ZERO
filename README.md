# PACKAGE-ZERO

**Transient Packaging Computational Research & Verification Platform**

PACKAGE-ZERO is a deterministic TypeScript computational research platform for investigating transient protective packaging systems: parametric geometry formation around fragile cargo, reduced-order mechanical and environmental protection analysis, material intelligence with explicit epistemic provenance, Arrhenius-scaled lifecycle and termination pathway modeling, and gravimetric/analytical end-state verification against strict mass conservation and LOD/LOQ limits.

> **Epistemic Integrity Notice:** Absolute zero physical, chemical, informational, and energetic footprint cannot be guaranteed by known physics and is treated strictly as a theoretical research limit, not an achieved capability. Reduced-order engineering models do not substitute for 3D finite-element analysis (FEA), drop-tower testing, ASTM E96 permeation characterization, or empirical laboratory gravimetric/spectroscopic verification.

## Locked Architecture

- **Frontend:** React 19, Vite (`^8.3.0`), TypeScript, Tailwind CSS v4, Three.js (`^0.187.0`), Recharts (`^3.11.1`), jsPDF (`^4.2.1`), Lucide React.
- **Backend:** Node.js, Express (`^4.21.2`), TypeScript (`tsx server.ts`) serving port `3000`.
- **Scientific Compute:** Five deterministic TypeScript engines in `src/server/engines.ts` (Formation, Protection, Material Intelligence, Controlled Zeroing + Monte Carlo, and Verification), plus Sensitivity Analysis, Model Validation Laboratory, Multi-Parameter Pareto Optimization, and a deterministic, rule-based Research Assistant (`Module 09`, **zero external LLM calls**).
- **Persistence & Security:** Versioned browser `localStorage` (`package_zero_workspace_v2`, schema `2.0.0`) with schema-validated JSON backup/restore, paired with server-issued HMAC-SHA256 demonstration session tokens (`POST /api/auth/session`), passcode-gated `ADMIN` elevation (`PZ_ADMIN_DEMO_CODE`), backend RBAC middleware (`src/server/rbacMiddleware.ts`), and an `AuditStorageProvider` (`InMemoryAuditStorageProvider`, paginated via `GET /api/audit` and exportable via `GET /api/audit/export`).

## Ten Application Modules

1. **Command Center (`/dashboard`):** Active configuration summary, live protection status, verification alerts, and workspace epistemic boundaries.
2. **Package Designer (`/designer`):** Parametric CAD geometry, Three.js 3D enclosure preview, component mass breakdown, and Multi-Parameter Pareto Optimization sweep (`POST /api/engines/optimize`) with CSV/JSON export.
3. **Materials & Models (`/materials`):** 7-candidate material database with `Engine 3` Material Intelligence compatibility & RUL screening (`POST /api/engines/material-intelligence`), full Parameter Provenance Ledger (75 tracked parameters), and Model Validation Laboratory (`POST /api/engines/validate-model`).
4. **Lifecycle Simulator (`/simulator`):** 8-stage deterministic lifecycle progression, seeded Mulberry32 + Box-Muller Monte Carlo sweeps, Run A vs. Run B parameter/output diffing, multi-run comparison matrix, and JSON/Markdown exports.
5. **Protection Analysis (`/protection`):** 1D shock impact, thin-wall buckling, Euler-Bernoulli lid deflection, 1D lumped thermal capacitance transient profile, moisture/splash uptake, and 1-DOF vibration transmissibility.
6. **Zeroing Protocol (`/zeroing`):** 6-pathway Arrhenius transformation and recovery comparison under configurable environmental boundaries (temperature, duration, pH, soil exposure, oxygen).
7. **Verification Lab (`/verification`):** Unit-normalized (`g | kg | mg`) and sample-basis-checked (`DRY_BASIS | AS_RECEIVED | OVEN_DRIED`) mass conservation, 4-component NIST TN 1297 RSS uncertainty propagation, and LOD/LOQ gating.
8. **Experiments (`/experiments`):** RBAC-gated experimental protocol registry, protocol cloning, supervisor approval lock, and laboratory sample measurement logging.
9. **Reports & Export (`/reports`):** Printable technical reports (PDF via jsPDF, CSV, Markdown, and JSON Reproducibility Bundle) incorporating validation records, Pareto sweeps, and provenance ledgers.
10. **Settings & RBAC (`/settings`):** Simulated demo role assignment, `PZ_ADMIN_DEMO_CODE` verification for `ADMIN` elevation, `SYNTHETIC_DEMO` vs. `CLEAN_USER` mode switching, JSON workspace backup/restore, and paginated server audit log inspection.

*Note: Module 09 (Deterministic Research Assistant) operates as a slide-over drawer accessible across all modules.*

## Running Locally & Verification

```bash
npm install
npm run dev      # Starts Express + Vite dev server on http://localhost:3000
npm run lint     # Runs tsc --noEmit
npm test         # Runs unit & API integration tests via node --import tsx --test
npm run build    # Builds Vite production bundle to dist/
npm start        # Runs production server (NODE_ENV=production tsx server.ts)
```

## Companion Documentation

- `ARCHITECTURE.md` — System topology, module layout, and data-flow architecture
- `SCIENTIFIC_METHODOLOGY.md` — Governing equations, unit handling, and assumptions for all 5 engines
- `PARAMETER_PROVENANCE.md` — Parameter classification taxonomy and 75-parameter ledger overview
- `MODEL_VALIDATION.md` — Validation metrics, residual CIs, and synthetic-vs-empirical epistemic guards
- `SECURITY_AND_RBAC.md` — HMAC-SHA256 demo sessions, `ADMIN` elevation gating, RBAC matrix, and CORS/rate limits
- `API_DOCUMENTATION.md` — Complete REST endpoint contracts and permission requirements
- `TESTING.md` — Automated unit/integration suites and verification commands
- `LIMITATIONS.md` — Prototype boundaries (single-browser storage, ephemeral audit log, reduced-order physics)
- `CHANGELOG.md` — Summary of codebase audit repairs and version `2.1.0` upgrades
