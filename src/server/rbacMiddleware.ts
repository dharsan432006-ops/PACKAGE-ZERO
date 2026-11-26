import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { hasPermission, type Permission } from '../shared/rbac';
import type { AuditLogEntry, UserRole } from '../shared/types';

const VALID_ROLES = new Set<UserRole>([
  'RESEARCHER',
  'ENGINEER',
  'LAB_OPERATOR',
  'SUPERVISOR',
  'INDUSTRIAL_ANALYST',
  'ADMIN',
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

const serverAuditLogs: AuditLogEntry[] = [
  {
    id: 'aud-boot-001',
    timestamp: new Date().toISOString(),
    actorName: 'System Kernel',
    actorRoles: ['ADMIN'],
    action: 'ENGINE_INITIALIZED',
    resource: 'scientific-compute-layer',
    outcome: 'ALLOWED',
    source: 'BACKEND_SERVER',
    details: 'Deterministic TypeScript engines, HMAC session verification, and RBAC matrix initialized.',
  },
];

export function recordServerAudit(
  entry: Omit<AuditLogEntry, 'id' | 'timestamp' | 'source'>
): AuditLogEntry {
  const full: AuditLogEntry = {
    id: `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    source: 'BACKEND_SERVER',
    ...entry,
  };
  serverAuditLogs.unshift(full);
  if (serverAuditLogs.length > 250) {
    serverAuditLogs.length = 250;
  }
  return full;
}

export function getServerAuditLogs(): AuditLogEntry[] {
  return [...serverAuditLogs];
}

export function sanitizeRoles(inputRoles: unknown): UserRole[] {
  if (!Array.isArray(inputRoles)) return ['RESEARCHER'];
  const clean = inputRoles
    .map((r) => String(r).trim().toUpperCase())
    .filter((r): r is UserRole => VALID_ROLES.has(r as UserRole));
  return clean.length > 0 ? Array.from(new Set(clean)) : ['RESEARCHER'];
}

export function issueDemoSessionToken(actorName: string, roles: UserRole[]): string {
  const payloadObj = {
    actorName: String(actorName || 'Workspace Researcher').replace(/[<>]/g, '').slice(0, 80),
    roles: sanitizeRoles(roles),
    sessionId: crypto.randomUUID(),
    iat: Date.now(),
    exp: Date.now() + 1000 * 60 * 60 * 12,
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
      roles?: UserRole[];
      sessionId?: string;
      exp?: number;
    };
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return {
      actorName: String(parsed.actorName || 'Workspace Researcher'),
      roles: sanitizeRoles(parsed.roles),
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
      recordServerAudit({
        actorName: 'Unauthenticated Caller',
        actorRoles: [],
        action: permission,
        resource: resourceName,
        outcome: 'DENIED',
        details: `Rejected missing or invalid session token on '${resourceName}'.`,
      });
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Valid server-signed session token required.',
      });
      return;
    }

    if (!hasPermission(identity.roles, permission)) {
      recordServerAudit({
        actorName: identity.actorName,
        actorRoles: identity.roles,
        action: permission,
        resource: resourceName,
        outcome: 'DENIED',
        details: `Role(s) [${identity.roles.join(', ')}] lack required permission '${permission}'.`,
      });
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
