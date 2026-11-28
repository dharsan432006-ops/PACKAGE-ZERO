import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { hasPermission, type Permission } from '../shared/rbac';
import type { AuditLogEntry, UserRole } from '../shared/types';

export const VALID_ROLES = new Set<UserRole>([
  'RESEARCHER',
  'ENGINEER',
  'LAB_OPERATOR',
  'SUPERVISOR',
  'INDUSTRIAL_ANALYST',
  'ADMIN',
]);

export const SELF_SERVICE_DEMO_ROLES = new Set<UserRole>([
  'RESEARCHER',
  'ENGINEER',
  'LAB_OPERATOR',
  'SUPERVISOR',
  'INDUSTRIAL_ANALYST',
]);

// Server-only HMAC key (never exposed to browser)
const SERVER_HMAC_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

export interface VerifiedSessionIdentity {
  actorName: string;
  roles: UserRole[];
  sessionId: string;
  simulatedAuth: true;
}

export interface AuditStorageProvider {
  readonly storageMode: 'EPHEMERAL_IN_MEMORY_APPEND_ONLY' | 'PERSISTENT_EXTERNAL';
  append(entry: Omit<AuditLogEntry, 'id' | 'eventId' | 'timestamp' | 'source'>): AuditLogEntry;
  list(limit?: number, offset?: number): AuditLogEntry[];
  count(): number;
  exportJson(): string;
}

export class InMemoryAuditStorageProvider implements AuditStorageProvider {
  readonly storageMode = 'EPHEMERAL_IN_MEMORY_APPEND_ONLY' as const;
  private readonly entries: AuditLogEntry[] = [];
  private readonly maxEntries: number;

  constructor(maxEntries = 1000) {
    this.maxEntries = maxEntries;
    this.append({
      actorName: 'System Kernel',
      actorRoles: ['ADMIN'],
      action: 'ENGINE_INITIALIZED',
      resource: 'scientific-compute-layer',
      outcome: 'ALLOWED',
      details:
        'Deterministic TypeScript engines, HMAC demo session verification, and append-oriented audit interface initialized.',
      newValue: { auditMode: this.storageMode },
    });
  }

  append(entry: Omit<AuditLogEntry, 'id' | 'eventId' | 'timestamp' | 'source'>): AuditLogEntry {
    const id = `aud-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
    const eventId = crypto.randomUUID();
    const full: AuditLogEntry = Object.freeze({
      id,
      eventId,
      timestamp: new Date().toISOString(),
      source: 'BACKEND_SERVER',
      ...entry,
      actorRoles: Object.freeze([...entry.actorRoles]) as unknown as UserRole[],
    });
    // Append-oriented log stored newest-first for UI inspection without mutating prior records
    this.entries.unshift(full);
    if (this.entries.length > this.maxEntries) {
      this.entries.length = this.maxEntries;
    }
    return full;
  }

  list(limit = 250, offset = 0): AuditLogEntry[] {
    const safeOffset = Math.max(0, offset);
    const safeLimit = Math.max(1, limit);
    return this.entries.slice(safeOffset, safeOffset + safeLimit);
  }

  count(): number {
    return this.entries.length;
  }

  exportJson(): string {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        storageMode: this.storageMode,
        ephemeralNotice:
          'In-memory backend audit log resets when the Node.js server restarts. Production deployment requires external append-only storage (e.g., PostgreSQL WORM table or Cloud Logging).',
        entryCount: this.entries.length,
        entries: this.entries,
      },
      null,
      2
    );
  }
}

const defaultAuditProvider = new InMemoryAuditStorageProvider(1000);

export function recordServerAudit(
  entry: Omit<AuditLogEntry, 'id' | 'eventId' | 'timestamp' | 'source'>,
  req?: Request
): AuditLogEntry {
  const requestContext = req
    ? {
        method: req.method,
        path: req.originalUrl || req.path,
        ip: req.ip,
      }
    : entry.requestContext;
  return defaultAuditProvider.append({
    ...entry,
    requestContext,
  });
}

export function getServerAuditLogs(limit = 250, offset = 0): AuditLogEntry[] {
  return defaultAuditProvider.list(limit, offset);
}

export function getServerAuditPage(page = 1, limit = 50): {
  logs: AuditLogEntry[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
} {
  const safeLimit = Math.max(1, Math.min(250, Math.floor(limit)));
  const total = defaultAuditProvider.count();
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const safePage = Math.max(1, Math.min(totalPages, Math.floor(page)));
  const offset = (safePage - 1) * safeLimit;
  return {
    logs: defaultAuditProvider.list(safeLimit, offset),
    page: safePage,
    limit: safeLimit,
    total,
    totalPages,
  };
}

export function exportServerAuditJson(): string {
  return defaultAuditProvider.exportJson();
}

export function validateRolesStrict(inputRoles: unknown): {
  valid: boolean;
  roles: UserRole[];
  invalidRoles: string[];
} {
  if (!Array.isArray(inputRoles) || inputRoles.length === 0) {
    return { valid: false, roles: [], invalidRoles: ['<empty or non-array roles>'] };
  }
  const normalized = inputRoles.map((r) => String(r).trim().toUpperCase());
  const invalidRoles = normalized.filter((r) => !VALID_ROLES.has(r as UserRole));
  if (invalidRoles.length > 0) {
    return { valid: false, roles: [], invalidRoles };
  }
  return {
    valid: true,
    roles: Array.from(new Set(normalized as UserRole[])),
    invalidRoles: [],
  };
}

export function canAuthorizeAdminSession(req: Request, adminDemoCode?: unknown): boolean {
  const existingIdentity = getRequestIdentity(req);
  if (existingIdentity && hasPermission(existingIdentity.roles, 'admin:manage_roles')) {
    return true;
  }
  const expectedCode = process.env.PZ_ADMIN_DEMO_CODE?.trim();
  if (!expectedCode || typeof adminDemoCode !== 'string' || adminDemoCode.trim().length === 0) {
    return false;
  }
  const providedBuf = Buffer.from(adminDemoCode.trim(), 'utf8');
  const expectedBuf = Buffer.from(expectedCode, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

export function sanitizeRoles(inputRoles: unknown): UserRole[] {
  const checked = validateRolesStrict(inputRoles);
  return checked.valid ? checked.roles : ['RESEARCHER'];
}

export function issueDemoSessionToken(
  actorName: string,
  roles: UserRole[],
  ttlMs = 1000 * 60 * 60 * 12
): string {
  const checked = validateRolesStrict(roles);
  if (!checked.valid) {
    throw new Error(`Invalid roles requested: ${checked.invalidRoles.join(', ')}`);
  }
  const payloadObj = {
    actorName: String(actorName || 'Workspace Researcher').replace(/[<>]/g, '').slice(0, 80),
    roles: checked.roles,
    sessionId: crypto.randomUUID(),
    iat: Date.now(),
    exp: Date.now() + ttlMs,
    simulatedAuth: true as const,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SERVER_HMAC_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token: string): VerifiedSessionIdentity | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', SERVER_HMAC_SECRET)
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      actorName?: string;
      roles?: unknown;
      sessionId?: string;
      exp?: number;
    };
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    const roleCheck = validateRolesStrict(parsed.roles);
    if (!roleCheck.valid) return null;
    return {
      actorName: String(parsed.actorName || 'Workspace Researcher'),
      roles: roleCheck.roles,
      sessionId: String(parsed.sessionId || 'unknown'),
      simulatedAuth: true,
    };
  } catch {
    return null;
  }
}

export function getRequestIdentity(req: Request): VerifiedSessionIdentity | null {
  const authHeader = req.header('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  return verifySessionToken(token);
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const identity = getRequestIdentity(req);
  if (!identity) {
    recordServerAudit(
      {
        actorName: 'Unauthenticated Caller',
        actorRoles: [],
        action: 'AUTH_REJECTED',
        resource: req.originalUrl || req.path,
        outcome: 'DENIED',
        details: 'Missing, tampered, or expired session token.',
      },
      req
    );
    res.status(401).json({
      error: 'Unauthorized',
      message: 'Valid server-signed session token required. Raw client role headers are rejected.',
    });
    return;
  }
  (req as Request & { pzIdentity?: VerifiedSessionIdentity }).pzIdentity = identity;
  next();
}

export function requirePermission(permission: Permission, resourceName: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const identity = getRequestIdentity(req);
    if (!identity) {
      recordServerAudit(
        {
          actorName: 'Unauthenticated Caller',
          actorRoles: [],
          action: permission,
          resource: resourceName,
          outcome: 'DENIED',
          details: `Rejected missing, tampered, or expired session token on '${resourceName}'.`,
        },
        req
      );
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Valid server-signed session token required.',
      });
      return;
    }

    if (!hasPermission(identity.roles, permission)) {
      recordServerAudit(
        {
          actorName: identity.actorName,
          actorRoles: identity.roles,
          action: permission,
          resource: resourceName,
          outcome: 'DENIED',
          details: `Role(s) [${identity.roles.join(', ')}] lack required permission '${permission}'.`,
        },
        req
      );
      res.status(403).json({
        error: 'Forbidden',
        message: `Access denied: verified role(s) [${identity.roles.join(', ')}] lack permission '${permission}'.`,
        requiredPermission: permission,
      });
      return;
    }

    (req as Request & { pzIdentity?: VerifiedSessionIdentity }).pzIdentity = identity;
    next();
  };
}
