import { Download, RefreshCw, Shield, Upload } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useWorkspace, WORKSPACE_SCHEMA_VERSION } from '../context/WorkspaceContext';
import { type Permission, ROLE_METADATA, ROLE_PERMISSION_MATRIX } from '../shared/rbac';
import type { AuditLogEntry, DisclosureLevel, UserRole } from '../shared/types';

const ALL_ROLES: UserRole[] = [
  'RESEARCHER',
  'ENGINEER',
  'LAB_OPERATOR',
  'SUPERVISOR',
  'INDUSTRIAL_ANALYST',
  'ADMIN',
];

const KEY_PERMISSIONS: Permission[] = [
  'design:configure',
  'simulation:run',
  'verification:submit',
  'experiment:create',
  'experiment:approve',
  'measurement:record',
  'cost:view',
  'confidential:view',
  'report:export',
  'audit:read',
  'admin:manage_roles',
];

export function SettingsPage() {
  const {
    can,
    apiFetch,
    workspaceMode,
    switchWorkspaceMode,
    activeRoles,
    setActiveRoles,
    actorName,
    setActorName,
    disclosureLevel,
    setDisclosureLevel,
    localAuditLogs,
    exportWorkspaceBundle,
    importWorkspaceBundle,
    resetWorkspaceToDefaults,
  } = useWorkspace();

  const [serverLogs, setServerLogs] = useState<AuditLogEntry[]>([]);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const canReadAudit = can('audit:read');

  const fetchServerAudit = async () => {
    if (!canReadAudit) {
      setServerLogs([]);
      return;
    }
    try {
      const data = await apiFetch<{ logs: AuditLogEntry[] }>('/api/audit');
      setServerLogs(data.logs);
      setAuditError(null);
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : 'Unable to load server audit logs.');
    }
  };

  useEffect(() => {
    fetchServerAudit();
  }, [canReadAudit, activeRoles]);

  const toggleRole = (role: UserRole) => {
    if (activeRoles.includes(role)) {
      if (activeRoles.length === 1) return;
      setActiveRoles(activeRoles.filter((r) => r !== role));
    } else {
      setActiveRoles([...activeRoles, role]);
    }
  };

  const handleDownloadBackup = () => {
    const json = exportWorkspaceBundle();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `package-zero-backup-v${WORKSPACE_SCHEMA_VERSION}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setBackupMessage('Exported versioned JSON workspace backup.');
  };

  const handleUploadBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = importWorkspaceBundle(String(reader.result || ''));
      setBackupMessage(result.message);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172033]">
            Settings, Simulated RBAC & Storage Governance
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Configure simulated demonstration roles, verify server-enforced permissions, back up
            versioned workspace data, and inspect backend audit logs.
          </p>
        </div>
      </div>

      {/* Explicit Simulated Auth & Persistence Disclosure */}
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-[#172033]">
        <div className="font-mono font-bold text-[#D97706]">
          SIMULATED SINGLE-BROWSER DEMONSTRATION AUTHENTICATION & STORAGE NOTICE
        </div>
        <p className="mt-1 leading-relaxed text-[#64748B]">
          Role switching issues a real server-signed HMAC-SHA256 bearer token via{' '}
          <code className="text-[#172033]">POST /api/auth/session</code> so backend RBAC checks can
          be demonstrated and tested interactively. Workspace data is persisted in browser{' '}
          <code className="text-[#172033]">localStorage</code> (schema v{WORKSPACE_SCHEMA_VERSION}
          ), which is browser-editable and non-tamper-proof.
        </p>
      </div>

      {/* Identity + Backup/Restore Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 rounded-lg border border-[#E2E8F0] bg-white p-5 text-xs lg:col-span-7">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-[#172033]">
            <Shield className="h-4 w-4 text-[#0891B2]" />
            Active Session Identity & Role Assignment
          </h2>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-medium text-[#64748B]">Actor Display Name</label>
              <input
                value={actorName}
                onChange={(e) => setActorName(e.target.value)}
                className="mt-1 w-full rounded border border-[#E2E8F0] px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block font-medium text-[#64748B]">Disclosure Complexity</label>
              <select
                value={disclosureLevel}
                onChange={(e) => setDisclosureLevel(e.target.value as DisclosureLevel)}
                className="mt-1 w-full rounded border border-[#E2E8F0] bg-white px-3 py-1.5"
              >
                <option value="STANDARD">Standard View</option>
                <option value="ADVANCED_SCIENTIFIC">Advanced Scientific</option>
                <option value="ADMINISTRATOR">Administrator</option>
              </select>
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {ALL_ROLES.map((role) => {
              const active = activeRoles.includes(role);
              const meta = ROLE_METADATA[role];
              return (
                <button
                  key={role}
                  type="button"
                  onClick={() => toggleRole(role)}
                  className={`rounded-lg border p-3 text-left transition-colors ${
                    active
                      ? 'border-[#0891B2] bg-cyan-50/70'
                      : 'border-[#E2E8F0] bg-[#F7F9FC] hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-[#0891B2]">{role}</span>
                    <span className="font-mono text-[10px] font-semibold text-[#172033]">
                      {active ? 'ACTIVE' : 'INACTIVE'}
                    </span>
                  </div>
                  <div className="mt-1 font-semibold text-[#172033]">{meta.title}</div>
                  <div className="mt-0.5 text-[11px] text-[#64748B]">{meta.restrictedActions}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Workspace Mode & Backup Controls */}
        <div className="space-y-4 rounded-lg border border-[#E2E8F0] bg-white p-5 text-xs lg:col-span-5">
          <h2 className="font-display text-base font-bold text-[#172033]">
            Workspace Mode & JSON Backup / Restore
          </h2>

          <div className="space-y-2 rounded border border-[#E2E8F0] bg-[#F7F9FC] p-3">
            <div className="font-semibold text-[#172033]">
              Current Mode: <span className="font-mono text-[#0891B2]">{workspaceMode}</span>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => switchWorkspaceMode('SYNTHETIC_DEMO')}
                className="rounded border border-[#E2E8F0] bg-white px-3 py-1.5 font-semibold text-[#172033] hover:border-[#0891B2]"
              >
                Load Synthetic Demo (120 g Case)
              </button>
              <button
                type="button"
                onClick={() => switchWorkspaceMode('CLEAN_USER')}
                className="rounded border border-[#E2E8F0] bg-white px-3 py-1.5 font-semibold text-[#172033] hover:border-[#0891B2]"
              >
                Start Clean Research Workspace
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="flex items-center gap-1.5 rounded bg-[#0891B2] px-3 py-2 font-semibold text-white hover:bg-[#0E7490]"
            >
              <Download className="h-3.5 w-3.5" />
              Export Backup JSON
            </button>
            <label className="flex cursor-pointer items-center gap-1.5 rounded border border-[#E2E8F0] bg-white px-3 py-2 font-semibold text-[#172033] hover:border-[#0891B2]">
              <Upload className="h-3.5 w-3.5" />
              Restore Backup JSON
              <input
                type="file"
                accept="application/json,.json"
                onChange={handleUploadBackup}
                className="hidden"
              />
            </label>
          </div>

          {backupMessage && (
            <div className="rounded border border-cyan-200 bg-cyan-50 px-3 py-2 text-[#0891B2]">
              {backupMessage}
            </div>
          )}

          <div className="border-t border-[#E2E8F0] pt-3">
            {!confirmResetOpen ? (
              <button
                type="button"
                onClick={() => setConfirmResetOpen(true)}
                className="rounded border border-red-200 px-3 py-1.5 font-semibold text-[#DC2626] hover:bg-red-50"
              >
                Reset LocalStorage Workspace...
              </button>
            ) : (
              <div className="space-y-2 rounded border border-red-200 bg-red-50 p-3">
                <div className="font-semibold text-[#DC2626]">
                  Confirm resetting localStorage state to defaults?
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      resetWorkspaceToDefaults('SYNTHETIC_DEMO');
                      setConfirmResetOpen(false);
                    }}
                    className="rounded bg-[#DC2626] px-3 py-1 font-semibold text-white"
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetOpen(false)}
                    className="rounded border border-[#E2E8F0] bg-white px-3 py-1 font-semibold text-[#172033]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Role-Permission Matrix */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
        <h2 className="font-display text-base font-bold text-[#172033]">
          Server-Enforced Role-Permission Matrix
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F7F9FC] text-[#64748B]">
              <tr>
                <th className="px-3 py-2 font-semibold">Permission</th>
                {ALL_ROLES.map((r) => (
                  <th key={r} className="px-2 py-2 text-center font-mono text-[10px] font-bold">
                    {r}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] font-mono text-[11px]">
              {KEY_PERMISSIONS.map((perm) => (
                <tr key={perm}>
                  <td className="px-3 py-2 text-[#172033]">{perm}</td>
                  {ALL_ROLES.map((r) => {
                    const allowed = ROLE_PERMISSION_MATRIX[r].includes(perm);
                    return (
                      <td
                        key={r}
                        className={`px-2 py-2 text-center font-semibold ${
                          allowed ? 'text-[#059669]' : 'text-[#CBD5E1]'
                        }`}
                      >
                        {allowed ? 'YES' : '—'}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Backend + Browser Audit Trail */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 text-xs">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
            <h2 className="font-display text-sm font-bold text-[#172033] uppercase">
              Backend Server Audit Log
            </h2>
            {canReadAudit && (
              <button
                type="button"
                onClick={fetchServerAudit}
                className="flex items-center gap-1 text-[#0891B2] hover:underline"
              >
                <RefreshCw className="h-3 w-3" /> Refresh
              </button>
            )}
          </div>
          {!canReadAudit ? (
            <div className="mt-3 rounded border border-amber-200 bg-amber-50 p-3 text-[#D97706]">
              Restricted: Only SUPERVISOR or ADMIN roles may inspect the server audit log (403
              enforced on backend).
            </div>
          ) : auditError ? (
            <div className="mt-3 text-[#DC2626]">{auditError}</div>
          ) : (
            <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
              {serverLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded border border-[#E2E8F0] bg-[#F7F9FC] p-2.5"
                >
                  <div className="flex items-center justify-between font-mono text-[10px]">
                    <span className="font-bold text-[#172033]">
                      {log.action} · {log.actorName}
                    </span>
                    <span
                      className={
                        log.outcome === 'ALLOWED' ? 'text-[#059669]' : 'text-[#DC2626]'
                      }
                    >
                      {log.outcome}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#64748B]">{log.details}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 text-xs">
          <h2 className="border-b border-[#E2E8F0] pb-2.5 font-display text-sm font-bold text-[#172033] uppercase">
            Local Session Event Cache ({localAuditLogs.length})
          </h2>
          <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
            {localAuditLogs.map((log) => (
              <div
                key={log.id}
                className="rounded border border-[#E2E8F0] bg-[#F7F9FC] p-2.5"
              >
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span className="font-bold text-[#172033]">
                    {log.action} · {log.actorName}
                  </span>
                  <span className="text-[#64748B]">{log.source}</span>
                </div>
                <div className="mt-0.5 text-[11px] text-[#64748B]">{log.details}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
