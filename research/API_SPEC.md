# PACKAGE-ZERO REST API Specification

All protected routes require `Authorization: Bearer <token>` obtained from `POST /api/auth/session`. Raw client role headers without a valid HMAC-SHA256 signature are rejected with `401 Unauthorized`.

| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Service health & engine version |
| `GET` | `/api/models` | Public | Registered scientific model equations & validity ranges |
| `POST` | `/api/auth/session` | Public | Issues signed HMAC-SHA256 demo session token |
| `POST` | `/api/engines/design-evaluate` | `design:configure` | Formation + Protection computation |
| `POST` | `/api/engines/design-preview` | `simulation:view` | Read-only Formation + Protection preview |
| `POST` | `/api/engines/lifecycle` | `simulation:run` | 8-stage lifecycle + seeded Monte Carlo engine |
| `POST` | `/api/engines/zeroing` | `zeroing:compare` | 6-pathway transformation & recovery comparison |
| `POST` | `/api/engines/sensitivity` | `simulation:view` | One-at-a-time ±20% parameter sensitivity ranking |
| `POST` | `/api/engines/verification` | `verification:submit` | Mass conservation, RSS uncertainty & LOD/LOQ verification |
| `POST` | `/api/assistant/analyze` | Authenticated | Deterministic rule/model Q&A and workspace critique |
| `POST` | `/api/experiments/authorize-action` | Authenticated | Role-gated protocol creation, editing, approval, & logging |
| `POST` | `/api/reports/authorize-export` | `report:export` | Server authorization & audit logging for PDF/CSV/JSON exports |
| `GET` | `/api/audit` | `audit:read` | Server-recorded authorization and engine audit events |
