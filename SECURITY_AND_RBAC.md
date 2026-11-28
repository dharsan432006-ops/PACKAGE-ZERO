# Security, Authentication & RBAC Architecture

## 1. Simulated Single-Browser Demo Authentication (`DEMO_MODE_NOT_PRODUCTION_AUTH`)

PACKAGE-ZERO uses server-signed HMAC-SHA256 bearer tokens issued by `POST /api/auth/session` to enforce real backend RBAC checks without requiring an external identity provider during single-browser prototyping:

- **Token Signing:** Signed server-side in `src/server/rbacMiddleware.ts` with `SESSION_SECRET` (if configured $\ge 16$ chars) or a random 256-bit ephemeral secret generated on startup. Tokens expire after 12 hours (`ttlMs`) and are held strictly in browser React memory (`tokenRef`), never persisted in `localStorage`.
- **Fail-Closed Header Rejection:** Raw unsigned client role headers (e.g., `x-pz-roles`) and tampered/expired bearer tokens are rejected with `401 Unauthorized` and logged to the backend audit trail.
- **`ADMIN` Elevation Gating:** Self-service session creation (`POST /api/auth/session`) cannot claim `ADMIN` unless either:
  1. The caller presents a matching `adminDemoCode` equal to server `process.env.PZ_ADMIN_DEMO_CODE` (compared via `crypto.timingSafeEqual`), OR
  2. The caller already holds a valid `ADMIN` bearer token with `admin:manage_roles`.
  Unauthorized `ADMIN` claims return `403 Forbidden` (`Admin Elevation Forbidden`). Workspace JSON backup imports also strip `ADMIN` from `activeRoles` unless re-authenticated.

## 2. Six Roles & Backend-Enforced Permission Matrix

Enforced in `src/shared/rbac.ts` and `src/server/rbacMiddleware.ts`:

| Role | Key Capabilities | Notable Restrictions |
| :--- | :--- | :--- |
| `RESEARCHER` | Design, simulation, zeroing, verification, experiments, exports, confidential drafts | Cannot approve protocols (`experiment:approve`), read audit log, or manage roles |
| `ENGINEER` | Design, simulation, protection, zeroing, cost view, exports | Cannot submit verification, approve/edit experiments, or view confidential drafts |
| `LAB_OPERATOR` | Materials read, simulation view, `verification:submit`, `measurement:record` | Cannot run simulations/sweeps, configure designs, export reports, or read audits |
| `SUPERVISOR` | Simulation, `experiment:approve`, `measurement:record`, `audit:read`, confidential drafts | Cannot edit/create protocols or configure designs |
| `INDUSTRIAL_ANALYST` | Read-only design/simulation/protection/zeroing, `cost:view`, `report:export` | Cannot run simulations, submit verifications, or modify experiments |
| `ADMIN` | Full operational permissions + `audit:read` + `admin:manage_roles` | `confidential:view` excluded unless paired with `RESEARCHER` or `SUPERVISOR` |

## 3. Transport & Abuse Protections

- **CORS Allowlist:** `/api/*` restricts cross-origin headers to same-origin or `ALLOWED_ORIGINS` env entries.
- **Rate Limiting:** Sliding 60-second window per IP (`RATE_LIMIT_MAX`, default `600`).
- **JSON Payload Validation:** `express.json({ limit: '1mb' })` paired with sanitized `400 Malformed JSON` error handling.
- **Audit Logging:** `InMemoryAuditStorageProvider` records immutable (`Object.freeze`) server events with `eventId`, `timestamp`, `actorName`, `actorRoles`, `action`, `outcome`, and `requestContext`. Supports paginated inspection (`GET /api/audit?page=&limit=`) and JSON export (`GET /api/audit/export`) gated by `audit:read`.
