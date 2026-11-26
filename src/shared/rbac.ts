import type { UserRole } from './types';

export type Permission =
  | 'materials:read'
  | 'materials:write'
  | 'design:configure'
  | 'design:modify_approved'
  | 'simulation:view'
  | 'simulation:run'
  | 'protection:analyze'
  | 'zeroing:compare'
  | 'verification:submit'
  | 'experiment:create'
  | 'experiment:edit_protocol'
  | 'experiment:approve'
  | 'measurement:record'
  | 'cost:view'
  | 'report:export'
  | 'confidential:view'
  | 'audit:read'
  | 'admin:manage_roles';

export const ROLE_PERMISSION_MATRIX: Record<UserRole, Permission[]> = {
  RESEARCHER: [
    'materials:read',
    'materials:write',
    'design:configure',
    'design:modify_approved',
    'simulation:view',
    'simulation:run',
    'protection:analyze',
    'zeroing:compare',
    'verification:submit',
    'experiment:create',
    'experiment:edit_protocol',
    'measurement:record',
    'report:export',
    'confidential:view',
  ],
  ENGINEER: [
    'materials:read',
    'design:configure',
    'design:modify_approved',
    'simulation:view',
    'simulation:run',
    'protection:analyze',
    'zeroing:compare',
    'cost:view',
    'report:export',
  ],
  LAB_OPERATOR: [
    'materials:read',
    'simulation:view',
    'verification:submit',
    'measurement:record',
  ],
  SUPERVISOR: [
    'materials:read',
    'simulation:view',
    'simulation:run',
    'protection:analyze',
    'zeroing:compare',
    'experiment:approve',
    'measurement:record',
    'cost:view',
    'report:export',
    'confidential:view',
    'audit:read',
  ],
  INDUSTRIAL_ANALYST: [
    'materials:read',
    'simulation:view',
    'protection:analyze',
    'zeroing:compare',
    'cost:view',
    'report:export',
  ],
  ADMIN: [
    'materials:read',
    'materials:write',
    'design:configure',
    'design:modify_approved',
    'simulation:view',
    'simulation:run',
    'protection:analyze',
    'zeroing:compare',
    'verification:submit',
    'experiment:create',
    'experiment:edit_protocol',
    'experiment:approve',
    'measurement:record',
    'cost:view',
    'report:export',
    'audit:read',
    'admin:manage_roles',
  ],
};

export interface RoleMetadata {
  role: UserRole;
  title: string;
  focusSummary: string;
  restrictedActions: string;
}

export const ROLE_METADATA: Record<UserRole, RoleMetadata> = {
  RESEARCHER: {
    role: 'RESEARCHER',
    title: 'Materials Scientist / Researcher',
    focusSummary:
      'Creates simulations, modifies designs, authors hypotheses, investigates transformation kinetics, and exports findings.',
    restrictedActions: 'Cannot approve own protocols or manage system roles',
  },
  ENGINEER: {
    role: 'ENGINEER',
    title: 'Packaging & Product Engineer',
    focusSummary:
      'Configures 3D geometry, evaluates impact/compression/thermal protection, compares pathways, and inspects unit costs.',
    restrictedActions: 'Cannot approve protocols or access confidential pre-publication drafts',
  },
  LAB_OPERATOR: {
    role: 'LAB_OPERATOR',
    title: 'Laboratory Technician / Operator',
    focusSummary:
      'Records sample measurements, runs verification checks, and flags laboratory anomalies.',
    restrictedActions: 'Cannot create simulations, edit approved protocols, or view cost analysis',
  },
  SUPERVISOR: {
    role: 'SUPERVISOR',
    title: 'Research Supervisor / PI',
    focusSummary:
      'Reviews hypotheses, approves/rejects protocols, inspects failed runs, evaluates evidence quality, and audits logs.',
    restrictedActions: 'Cannot modify system role permissions directly',
  },
  INDUSTRIAL_ANALYST: {
    role: 'INDUSTRIAL_ANALYST',
    title: 'Industrial & Logistics Analyst',
    focusSummary:
      'Evaluates feedstock costs, energy demand, scale-up constraints, and residual environmental risks.',
    restrictedActions: 'Cannot create arbitrary experiments, record lab data, or view confidential drafts',
  },
  ADMIN: {
    role: 'ADMIN',
    title: 'Platform Administrator',
    focusSummary:
      'Manages simulated demo roles, audits backend event logs, and oversees workspace integrity.',
    restrictedActions: 'Confidential pre-publication drafts hidden unless also assigned Researcher/Supervisor',
  },
};

export function getEffectivePermissions(roles: UserRole[]): Set<Permission> {
  const perms = new Set<Permission>();
  for (const role of roles) {
    const list = ROLE_PERMISSION_MATRIX[role] || [];
    for (const p of list) perms.add(p);
  }
  return perms;
}

export function hasPermission(roles: UserRole[], permission: Permission): boolean {
  return getEffectivePermissions(roles).has(permission);
}
