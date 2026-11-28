# PACKAGE-ZERO System Architecture

## 1. Runtime & Directory Topology

PACKAGE-ZERO runs as a unified Express + Vite TypeScript application on port `3000`:

- **`server.ts`**: Express REST API (`createApp()`) and HTTP server entrypoint (`startServer()`). In development (`NODE_ENV !== 'production'`), mounts Vite middlewares in `middlewareMode` with optional HMR suppression (`DISABLE_HMR=true`). In production, serves the compiled `dist/` SPA bundle.
- **`src/server/engines.ts`**: Pure deterministic computational backend implementing all 5 scientific engines (`ENGINE_VERSION = '2.1.0'`), sensitivity sweeps, model validation metrics, Pareto optimization, and the deterministic rule-based Research Assistant.
- **`src/server/rbacMiddleware.ts`**: HMAC-SHA256 bearer token issuance/verification, `PZ_ADMIN_DEMO_CODE` elevation verification, RBAC permission middleware (`requireAuth`, `requirePermission`), and `InMemoryAuditStorageProvider`.
- **`src/shared/`**: Shared TypeScript contracts (`types.ts`), role-permission matrix (`rbac.ts`), model registry (`modelRegistry.ts`), 75-entry parameter provenance catalog (`parameterProvenance.ts`), and literature/synthetic seed datasets (`seedData.ts`).
- **`src/context/WorkspaceContext.tsx`**: Client state manager synchronizing `localStorage` (`package_zero_workspace_v2`, schema `2.0.0`), in-memory bearer session tokens, live engine evaluation, and workspace notifications.
- **`src/pages/` & `src/components/`**: 10 workspace views, Three.js interactive 3D enclosure visualizer (`ThreePackagePreview.tsx`), `WorkspaceLayout.tsx`, and `ResearchAssistantDrawer.tsx`.

## 2. Persistence Boundaries

- **Client Workspace State:** Stored in browser `localStorage` under `package_zero_workspace_v2` (`schemaVersion: '2.0.0'`). Persists `workspaceMode`, `activeRoles`, `actorName`, `disclosureLevel`, `packageConfig`, `customMaterials`, `experiments`, `simulations`, `verifications`, `validationRecords`, `optimizationRuns`, and `localAuditLogs`.
- **Corruption Recovery & Backup Validation:** `loadInitialState()` detects malformed JSON or invalid `packageConfig` numbers and recovers cleanly while raising a dismissible `storageWarning` banner. `importWorkspaceBundle()` strictly validates geometry/infill/humidity bounds, verifies array fields, and strips unauthenticated `ADMIN` roles on import.
- **Session Tokens:** HMAC-SHA256 signed bearer tokens are kept strictly in React memory (`tokenRef`) and never written to `localStorage`.
- **Backend Audit Log:** `InMemoryAuditStorageProvider` holds up to `1000` frozen audit entries (`Object.freeze`) in memory and resets on server restart.

## 3. Data Flow

1. User edits parameters in `Package Designer`, `Protection Analysis`, `Zeroing Protocol`, or `Verification Lab`.
2. `WorkspaceContext.apiFetch` attaches the in-memory `Authorization: Bearer <token>` header to Express REST endpoints.
3. `rbacMiddleware` validates the HMAC signature and checks `ROLE_PERMISSION_MATRIX` before invoking `src/server/engines.ts`.
4. All scientific computations convert UI inputs into SI units internally, return explicit uncertainty ranges, parameter provenance IDs, and limitations, and record allowed/denied events in the server audit log.
