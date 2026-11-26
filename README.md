# PACKAGE-ZERO

**Programmable Materials & Transient Packaging Research Platform**

PACKAGE-ZERO is a deterministic computational research platform investigating whether protective packaging can be modeled as a temporary, verifiable material state: forming around physical cargo, providing mechanical and thermal protection, undergoing controlled separation or transformation, and verifying final material state against strict mass conservation and analytical detection limits.

> **Epistemic Integrity Notice:** Absolute zero physical, chemical, informational, and energetic footprint cannot be guaranteed by known physics and is modeled strictly as a theoretical research limit, not an achieved capability. Reduced-order engineering calculations do not substitute for 3D FEA or empirical laboratory characterization.

## Architecture & Tech Stack

- **Frontend:** React 19, Vite (`^8.3.0`), TypeScript, Tailwind CSS v4, Three.js (`^0.187.0`), Recharts, jsPDF, Lucide React.
- **Backend:** Node.js, Express (`^4.21.2`), TypeScript (`tsx server.ts`) on port `3000`.
- **Scientific Compute:** Deterministic TypeScript engines (`src/server/engines.ts`) with SI internal unit handling, seeded Mulberry32 + Box-Muller Monte Carlo sampling, sensitivity perturbation, and mass-balance verification.
- **Persistence & Security:** Versioned `localStorage` (`package_zero_workspace_v2`, JSON backup/restore) paired with server-issued HMAC-SHA256 demonstration session tokens (`POST /api/auth/session`) and backend RBAC middleware (`src/server/rbacMiddleware.ts`).

## Installation & Running

```bash
npm install
npm run dev      # Starts Express + Vite dev server on http://localhost:3000
npm run lint     # Runs tsc --noEmit
npm test         # Runs unit & API integration tests via node --import tsx --test
npm run build    # Builds Vite production bundle to dist/
npm start        # Runs production server (NODE_ENV=production tsx server.ts)
```

## Synthetic 120 g Demonstration Scenario

The workspace defaults to **Synthetic Demo Mode** (switchable to **Clean Research Workspace** from the top bar or Settings). It includes an explicitly tagged `SYNTHETIC_DEMO` verification record:

- **Initial Mass:** `120.0 g`
- **Recovered Mass:** `112.4 g`
- **Measured Residual Mass:** `5.8 g`
- **Unaccounted Mass:** `1.8 g` (`1.50%` discrepancy, exceeding `1.00%` tolerance)
- **Resulting Status:** `FAILED_MASS_BALANCE`

## Known Prototype Limitations

- **Single-Browser Storage:** `localStorage` is browser-editable and non-tamper-proof; production deployments require an external authenticated database.
- **Simulated Demo Auth:** Role switching uses a server-signed HMAC bearer token for RBAC demonstration without an enterprise identity provider.
- **Reduced-Order Physics:** Protection mechanics use 1D shock, Euler-Bernoulli beam bending, and lumped thermal capacitance rather than nonlinear 3D finite-element analysis.
