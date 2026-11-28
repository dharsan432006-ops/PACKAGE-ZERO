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
    roleSwitchError,
    clearRoleSwitchError,
    storageWarning,
    dismissStorageWarning,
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
  const [auditPage, setAuditPage] = useState(1);
  const [auditLimit, setAuditLimit] = useState(10);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditTotalPages, setAuditTotalPages] = useState(1);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [pendingAdminRoles, setPendingAdminRoles] = useState<UserRole[] | null>(null);
  const [adminCodeInput, setAdminCodeInput] = useState('');
  const [roleSwitchBusy, setRoleSwitchBusy] = useState(false);

  const canReadAudit = can('audit:read');

  const fetchServerAudit = async (page = auditPage, limit = auditLimit) => {
    if (!canReadAudit) {
      setServerLogs([]);
      setAuditTotal(0);
      setAuditTotalPages(1);
      return;
    }
    try {
      const data = await apiFetch<{
        logs: AuditLogEntry[];
        page: number;
        limit: number;
        total: number;
        totalPages: number;
      }>(`/api/audit?page=${page}&limit=${limit}`);
      setServerLogs(data.logs);
      setAuditPage(data.page);
      setAuditLimit(data.limit);
      setAuditTotal(data.total);
      setAuditTotalPages(data.totalPages);
      setAuditError(null);
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : 'Unable to load server audit logs.');
    }
  };

  const handleExportServerAudit = async () => {
    if (!canReadAudit) return;
    try {
      const data = await apiFetch<unknown>('/api/audit/export');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `package-zero-audit-log-${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      await fetchServerAudit(auditPage, auditLimit);
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : 'Unable to export server audit log.');
    }
  };

  useEffect(() => {
    fetchServerAudit(auditPage, auditLimit);
  }, [canReadAudit, activeRoles, auditPage, auditLimit]);

  const toggleRole = async (role: UserRole) => {
    clearRoleSwitchError();
    if (activeRoles.includes(role)) {
      if (activeRoles.length === 1) return;
      setPendingAdminRoles(null);
      await setActiveRoles(activeRoles.filter((r) => r !== role));
    } else if (role === 'ADMIN') {
      setPendingAdminRoles([...activeRoles, 'ADMIN']);
      setAdminCodeInput('');
    } else {
      setPendingAdminRoles(null);
      await setActiveRoles([...activeRoles, role]);
    }
  };

  const handleConfirmAdminElevation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingAdminRoles) return;
    setRoleSwitchBusy(true);
    try {
      const res = await setActiveRoles(pendingAdminRoles, adminCodeInput);
      if (res.ok) {
        setPendingAdminRoles(null);
        setAdminCodeInput('');
      }
    } finally {
      setRoleSwitchBusy(false);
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
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#D8E6FB] pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172033]">
            Settings, Simulated RBAC & Storage Governance
          </h1>
          <p className="mt-1 text-sm text-[#5B6B86]">
            Configure simulated demonstration roles, verify server-enforced permissions, back up
            versioned workspace data, and inspect backend audit logs.
          </p>
        </div>
      </div>

      {storageWarning && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-[#991B1B]">
          <div>
            <span className="font-mono font-bold">LOCAL STORAGE RECOVERY NOTICE: </span>
            {storageWarning}
          </div>
          <button
            type="button"
            onClick={dismissStorageWarning}
            className="rounded-lg border border-red-300 bg-white px-2.5 py-1 font-semibold text-[#991B1B] hover:bg-red-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Explicit Simulated Auth & Persistence Disclosure */}
      <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-xs text-[#172033]">
        <div className="font-mono font-bold text-[#B45309]">
          SIMULATED SINGLE-BROWSER DEMONSTRATION AUTHENTICATION & STORAGE NOTICE
        </div>
        <p className="mt-1 leading-relaxed text-[#5B6B86]">
          Role switching issues a real server-signed HMAC-SHA256 bearer token via{' '}
          <code className="text-[#172033]">POST /api/auth/session</code> so backend RBAC checks can
          be demonstrated and tested interactively. Workspace data is persisted in browser{' '}
          <code className="text-[#172033]">localStorage</code> (schema v{WORKSPACE_SCHEMA_VERSION}
          ), and the backend <code className="text-[#172033]">InMemoryAuditStorageProvider</code>{' '}
          resets on server restart. Production deployment requires an enterprise OIDC/IdP provider
          and persistent WORM audit storage.
        </p>
      </div>

      {/* Identity + Backup/Restore Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="pz-card space-y-4 p-5 text-xs lg:col-span-7">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-[#172033]">
            <Shield className="h-4 w-4 text-[#1E3A9A]" />
            Active Session Identity & Role Assignment
          </h2>

          {roleSwitchError && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[#DC2626]">
              <span>{roleSwitchError}</span>
              <button
                type="button"
                onClick={clearRoleSwitchError}
                className="shrink-0 font-semibold underline"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-medium text-[#5B6B86]">Actor Display Name</label>
              <input
                value={actorName}
                onChange={(e) => setActorName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block font-medium text-[#5B6B86]">Disclosure Complexity</label>
              <select
                value={disclosureLevel}
                onChange={(e) => setDisclosureLevel(e.target.value as DisclosureLevel)}
                className="mt-1 w-full rounded-xl border border-[#D8E6FB] bg-white px-3 py-1.5"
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
                  onClick={() => void toggleRole(role)}
                  className={`rounded-2xl border p-3.5 text-left transition-colors ${
                    active
                      ? 'border-[#1E3A9A] bg-[#EEF4FF]'
                      : 'border-[#E4EEFD] bg-[#F2F7FF] hover:border-[#4C9AFF]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-[#1E3A9A]">{role}</span>
                    <span className="font-mono text-[10px] font-semibold text-[#172033]">
                      {active ? 'ACTIVE' : role === 'ADMIN' ? 'REQUIRES CODE' : 'INACTIVE'}
                    </span>
                  </div>
                  <div className="mt-1 font-semibold text-[#172033]">{meta.title}</div>
                  <div className="mt-0.5 text-[11px] text-[#5B6B86]">{meta.restrictedActions}</div>
                </button>
              );
            })}
          </div>

          {pendingAdminRoles && (
            <form
              onSubmit={handleConfirmAdminElevation}
              className="space-y-2.5 rounded-2xl border border-[#1E3A9A] bg-[#EEF4FF] p-3.5"
            >
              <div className="font-semibold text-[#1E3A9A]">
                Admin Elevation Verification Required
              </div>
              <p className="text-[11px] text-[#5B6B86]">
                Enter the server-configured <code className="text-[#172033]">PZ_ADMIN_DEMO_CODE</code>{' '}
                to authorize the <code className="text-[#172033]">ADMIN</code> demonstration role.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="password"
                  value={adminCodeInput}
                  onChange={(e) => setAdminCodeInput(e.target.value)}
                  placeholder="Enter server PZ_ADMIN_DEMO_CODE"
                  aria-label="Server Admin Demo Code"
                  className="min-w-[200px] flex-1 rounded-xl border border-[#D8E6FB] bg-white px-3 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  disabled={roleSwitchBusy || !adminCodeInput.trim()}
                  className="rounded-xl bg-[#1E3A9A] px-3 py-1.5 font-semibold text-white hover:bg-[#172E7D] disabled:opacity-50"
                >
                  {roleSwitchBusy ? 'Verifying...' : 'Confirm ADMIN'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPendingAdminRoles(null);
                    setAdminCodeInput('');
                  }}
                  className="rounded-xl border border-[#D8E6FB] bg-white px-3 py-1.5 font-semibold text-[#172033]"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Workspace Mode & Backup Controls */}
        <div className="pz-card space-y-4 p-5 text-xs lg:col-span-5">
          <h2 className="font-display text-base font-bold text-[#172033]">
            Workspace Mode & JSON Backup / Restore
          </h2>

          <div className="space-y-2 rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] p-3.5">
            <div className="font-semibold text-[#172033]">
              Current Mode: <span className="font-mono text-[#1E3A9A]">{workspaceMode}</span>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => switchWorkspaceMode('SYNTHETIC_DEMO')}
                className="rounded-xl border border-[#D8E6FB] bg-white px-3 py-1.5 font-semibold text-[#172033] hover:border-[#1E3A9A]"
              >
                Load Synthetic Demo (120 g Case)
              </button>
              <button
                type="button"
                onClick={() => switchWorkspaceMode('CLEAN_USER')}
                className="rounded-xl border border-[#D8E6FB] bg-white px-3 py-1.5 font-semibold text-[#172033] hover:border-[#1E3A9A]"
              >
                Start Clean Research Workspace
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="flex items-center gap-1.5 rounded-xl bg-[#1E3A9A] px-3.5 py-2 font-semibold text-white shadow-sm hover:bg-[#172E7D]"
            >
              <Download className="h-3.5 w-3.5" />
              Export Backup JSON
            </button>
            <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#D8E6FB] bg-white px-3.5 py-2 font-semibold text-[#172033] hover:border-[#1E3A9A]">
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
            <div className="rounded-xl border border-[#D8E6FB] bg-[#EEF4FF] px-3 py-2 font-medium text-[#1E3A9A]">
              {backupMessage}
            </div>
          )}

          <div className="border-t border-[#E4EEFD] pt-3">
            {!confirmResetOpen ? (
              <button
                type="button"
                onClick={() => setConfirmResetOpen(true)}
                className="rounded-xl border border-red-200 px-3 py-1.5 font-semibold text-[#DC2626] hover:bg-red-50"
              >
                Reset LocalStorage Workspace...
              </button>
            ) : (
              <div className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3">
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
                    className="rounded-xl bg-[#DC2626] px-3 py-1 font-semibold text-white"
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetOpen(false)}
                    className="rounded-xl border border-[#D8E6FB] bg-white px-3 py-1 font-semibold text-[#172033]"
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
      <div className="pz-card p-5">
        <h2 className="font-display text-base font-bold text-[#172033]">
          Server-Enforced Role-Permission Matrix
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E4EEFD] bg-[#F2F7FF] text-[#5B6B86]">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Permission</th>
                {ALL_ROLES.map((r) => (
                  <th key={r} className="px-2 py-2.5 text-center font-mono text-[10px] font-bold">
                    {r}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4EEFD] font-mono text-[11px]">
              {KEY_PERMISSIONS.map((perm) => (
                <tr key={perm}>
                  <td className="px-3 py-2 text-[#172033]">{perm}</td>
                  {ALL_ROLES.map((r) => {
                    const allowed = ROLE_PERMISSION_MATRIX[r].includes(perm);
                    return (
                      <td
                        key={r}
                        className={`px-2 py-2 text-center font-semibold ${
                          allowed ? 'text-[#059669]' : 'text-[#CBD8F5]'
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
        <div className="pz-card p-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4EEFD] pb-2.5">
            <h2 className="font-display text-sm font-bold text-[#172033] uppercase">
              Backend Server Audit Log
            </h2>
            {canReadAudit && (
              <div className="flex flex-wrap items-center gap-3">
                <select
                  aria-label="Audit entries per page"
                  value={auditLimit}
                  onChange={(e) => {
                    setAuditLimit(Number(e.target.value));
                    setAuditPage(1);
                  }}
                  className="rounded-lg border border-[#D8E6FB] bg-white px-2 py-1 text-[11px] text-[#172033]"
                >
                  <option value={10}>10 / page</option>
                  <option value={20}>20 / page</option>
                  <option value={50}>50 / page</option>
                </select>
                <button
                  type="button"
                  onClick={handleExportServerAudit}
                  className="flex items-center gap-1 font-semibold text-[#1E3A9A] hover:underline"
                >
                  <Download className="h-3 w-3" /> Export Audit JSON
                </button>
                <button
                  type="button"
                  onClick={() => void fetchServerAudit(auditPage, auditLimit)}
                  className="flex items-center gap-1 text-[#1E3A9A] hover:underline"
                >
                  <RefreshCw className="h-3 w-3" /> Refresh
                </button>
              </div>
            )}
          </div>
          {!canReadAudit ? (
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[#B45309]">
              Restricted: Only SUPERVISOR or ADMIN roles may inspect the server audit log (403
              enforced on backend).
            </div>
          ) : auditError ? (
            <div className="mt-3 text-[#DC2626]">{auditError}</div>
          ) : (
            <>
              <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
                {serverLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                      <span className="truncate font-bold text-[#172033]">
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
                    <div className="mt-0.5 text-[11px] text-[#5B6B86]">{log.details}</div>
                    {(log.eventId || log.requestContext?.path) && (
                      <div className="mt-1 truncate font-mono text-[10px] text-[#8A99B2]">
                        {log.eventId ? `Event ${log.eventId.slice(0, 8)}` : ''}
                        {log.requestContext?.path
                          ? ` · ${log.requestContext.method || ''} ${log.requestContext.path}`
                          : ''}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-[#E4EEFD] pt-2.5 text-[11px] text-[#5B6B86]">
                <span className="font-mono">
                  Page {auditPage} of {auditTotalPages} ({auditTotal} total)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={auditPage <= 1}
                    onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-[#D8E6FB] bg-white px-2.5 py-1 font-semibold text-[#172033] hover:border-[#1E3A9A] disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={auditPage >= auditTotalPages}
                    onClick={() => setAuditPage((p) => Math.min(auditTotalPages, p + 1))}
                    className="rounded-lg border border-[#D8E6FB] bg-white px-2.5 py-1 font-semibold text-[#172033] hover:border-[#1E3A9A] disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="pz-card p-5 text-xs">
          <h2 className="border-b border-[#E4EEFD] pb-2.5 font-display text-sm font-bold text-[#172033] uppercase">
            Local Session Event Cache ({localAuditLogs.length})
          </h2>
          <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
            {localAuditLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] p-2.5"
              >
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span className="font-bold text-[#172033]">
                    {log.action} · {log.actorName}
                  </span>
                  <span className="text-[#5B6B86]">{log.source}</span>
                </div>
                <div className="mt-0.5 text-[11px] text-[#5B6B86]">{log.details}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
