import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Database,
  Play,
  Scale,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useWorkspace } from '../context/WorkspaceContext';

export function DashboardPage() {
  const {
    navigate,
    workspaceMode,
    switchWorkspaceMode,
    materials,
    models,
    experiments,
    simulations,
    verifications,
    activeMaterial,
    packageConfig,
    formation,
    protection,
    notifications,
  } = useWorkspace();

  const latestVerification = verifications[0] || null;
  const pendingReviewCount = experiments.filter((e) => e.status === 'PENDING_REVIEW').length;
  const anomalyCount = experiments.reduce(
    (sum, e) => sum + e.measurements.filter((m) => m.anomalyFlagged).length,
    0
  );

  // Verification status distribution strictly from stored verification records
  const statusCounts = verifications.reduce<Record<string, number>>((acc, v) => {
    acc[v.status] = (acc[v.status] || 0) + 1;
    return acc;
  }, {});
  const verificationStatusData = Object.entries(statusCounts).map(([status, count]) => ({
    status: status.replace(/_/g, ' '),
    count,
  }));

  // Mass-balance chart for latest verification record
  const massBalanceData = latestVerification
    ? [
        {
          fraction: 'Initial Mass',
          grams: latestVerification.input.initialMassG,
          fill: '#172033',
        },
        {
          fraction: 'Recovered',
          grams: latestVerification.input.recoveredMassG,
          fill: '#059669',
        },
        {
          fraction: 'Residual',
          grams: latestVerification.input.measuredResidualMassG,
          fill: '#D97706',
        },
        {
          fraction: 'Unaccounted',
          grams: Math.abs(latestVerification.unaccountedMassG),
          fill: latestVerification.status === 'FAILED_MASS_BALANCE' ? '#DC2626' : '#0891B2',
        },
      ]
    : [];

  // Material property comparison (excludes null modulus cleanly)
  const materialChartData = materials
    .filter((m) => m.youngsModulusMPa !== null && m.youngsModulusMPa < 10000)
    .map((m) => ({
      name: m.id.replace('mat-', '').toUpperCase(),
      modulusMPa: m.youngsModulusMPa,
      yieldMPa: m.yieldStrengthMPa ?? 0,
    }));

  // Simulation history series
  const simulationHistoryData = [...simulations]
    .reverse()
    .map((s, idx) => ({
      run: `#${idx + 1}`,
      residualG: s.summary.finalRemainingMassG,
      recoveredG: s.summary.finalRecoveredMassG,
    }));

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      {/* Header & Workspace Mode Notice */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172033]">
            Research Command Center
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Live state overview derived strictly from stored material models, simulation runs,
            experiments, and verification assays.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              switchWorkspaceMode(
                workspaceMode === 'SYNTHETIC_DEMO' ? 'CLEAN_USER' : 'SYNTHETIC_DEMO'
              )
            }
            className="rounded border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#172033] transition-colors hover:border-[#0891B2] hover:text-[#0891B2] whitespace-nowrap shrink-0"
          >
            {workspaceMode === 'SYNTHETIC_DEMO'
              ? 'Switch to Clean Research Workspace'
              : 'Load Synthetic 120 g Demo Workspace'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/designer')}
            className="flex items-center gap-1.5 rounded bg-[#0891B2] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0E7490] whitespace-nowrap shrink-0"
          >
            Open 3D Designer
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {workspaceMode === 'SYNTHETIC_DEMO' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-[#172033]">
          <div>
            <span className="font-mono font-semibold text-[#D97706]">SYNTHETIC DEMO MODE:</span>{' '}
            Preloaded with the 120 g PVA/MCC failure demonstration record (112.4 g recovered, 5.8 g
            residual, 1.8 g unaccounted = 1.50% discrepancy) and 3 sample protocols. Not empirical
            laboratory output.
          </div>
          <button
            type="button"
            onClick={() => navigate('/verification')}
            className="font-semibold text-[#0891B2] hover:underline whitespace-nowrap shrink-0"
          >
            Inspect 120 g Record →
          </button>
        </div>
      )}

      {/* Primary KPI Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs font-medium text-[#64748B]">Active Package Design</div>
          <div className="mt-1 truncate font-display text-base font-bold text-[#172033]">
            {packageConfig.name}
          </div>
          <div className="mt-1.5 font-mono text-xs text-[#0891B2] tabular-nums">
            {formation ? `${formation.totalPackageMassG} g` : 'Evaluating...'} ·{' '}
            {activeMaterial.id}
          </div>
          <div className="mt-1 text-xs text-[#64748B]">
            Protection:{' '}
            <span className="font-semibold text-[#172033]">
              {protection ? protection.overallStatus.replace(/_/g, ' ') : '—'}
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs font-medium text-[#64748B]">Latest Verification Assay</div>
          <div className="mt-1 font-mono text-lg font-bold text-[#172033] tabular-nums">
            {latestVerification ? latestVerification.input.runId : 'None Recorded'}
          </div>
          <div
            className={`mt-1.5 font-mono text-xs font-semibold ${
              latestVerification?.status === 'VERIFIED_WITHIN_DETECTION_LIMITS'
                ? 'text-[#059669]'
                : latestVerification?.status === 'FAILED_MASS_BALANCE'
                  ? 'text-[#DC2626]'
                  : 'text-[#D97706]'
            }`}
          >
            {latestVerification ? latestVerification.status : 'Awaiting assay'}
          </div>
          <div className="mt-1 text-xs text-[#64748B]">
            {latestVerification
              ? `Discrepancy ${latestVerification.massDiscrepancyPct}% · ${latestVerification.input.dataOrigin}`
              : 'Submit run in Verification Lab'}
          </div>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs font-medium text-[#64748B]">Stored Simulations</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#172033] tabular-nums">
            {simulations.length}
          </div>
          <div className="mt-1 text-xs text-[#64748B]">
            {simulations[0]
              ? `Latest seed ${simulations[0].seed} · Mean residual ${simulations[0].monteCarlo.residualMassStats.mean} g`
              : 'No lifecycle simulations executed yet'}
          </div>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs font-medium text-[#64748B]">Governance & Anomalies</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#172033] tabular-nums">
            {pendingReviewCount} <span className="text-xs font-normal text-[#64748B]">pending</span> ·{' '}
            {anomalyCount} <span className="text-xs font-normal text-[#64748B]">anomalies</span>
          </div>
          <div className="mt-1 text-xs text-[#64748B]">
            {notifications.length} active workspace alert{notifications.length === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {/* Real Data Charts Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Chart 1: Latest Verification Mass Balance */}
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#172033]">
                Mass-Balance Conservation Breakdown
              </h2>
              <p className="text-xs text-[#64748B]">
                {latestVerification
                  ? `${latestVerification.input.runId} (${latestVerification.input.dataOrigin})`
                  : 'No verification record present'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/verification')}
              className="text-xs font-semibold text-[#0891B2] hover:underline whitespace-nowrap shrink-0"
            >
              Verification Lab →
            </button>
          </div>

          <div className="mt-4 h-60 w-full">
            {massBalanceData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={massBalanceData} margin={{ top: 10, right: 16, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="fraction" tick={{ fill: '#64748B', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#64748B', fontSize: 11 }} unit=" g" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="grams" name="Mass (g)" radius={[4, 4, 0, 0]}>
                    {massBalanceData.map((entry, idx) => (
                      <Cell key={`cell-${idx}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full flex-col items-center justify-center rounded border border-dashed border-[#E2E8F0] bg-[#F7F9FC] p-6 text-center">
                <Scale className="mb-2 h-7 w-7 text-[#94A3B8]" />
                <p className="text-xs text-[#64748B]">
                  No verification assays recorded in this workspace.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/verification')}
                  className="mt-2 rounded border border-[#0891B2] px-3 py-1 text-xs font-semibold text-[#0891B2] hover:bg-cyan-50"
                >
                  Run First Verification
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Chart 2: Polymer Structural Modulus Comparison */}
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#172033]">
                Polymer Modulus Comparison (MPa)
              </h2>
              <p className="text-xs text-[#64748B]">
                Literature structural polymers with numeric Young&apos;s modulus (excludes null)
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/materials')}
              className="text-xs font-semibold text-[#0891B2] hover:underline whitespace-nowrap shrink-0"
            >
              Material Lab →
            </button>
          </div>

          <div className="mt-4 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={materialChartData} margin={{ top: 10, right: 16, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 10 }} />
                <YAxis tick={{ fill: '#64748B', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="modulusMPa" name="Young's Modulus (MPa)" fill="#0891B2" radius={[4, 4, 0, 0]} />
                <Bar dataKey="yieldMPa" name="Yield Strength (MPa)" fill="#2563EB" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 3: Simulation History */}
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#172033]">
                Lifecycle Simulation History
              </h2>
              <p className="text-xs text-[#64748B]">
                Final recovered vs. residual mass across executed runs
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/simulator')}
              className="text-xs font-semibold text-[#0891B2] hover:underline whitespace-nowrap shrink-0"
            >
              Simulator →
            </button>
          </div>

          <div className="mt-4 h-56 w-full">
            {simulationHistoryData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={simulationHistoryData} margin={{ top: 10, right: 16, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="run" tick={{ fill: '#64748B', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#64748B', fontSize: 11 }} unit=" g" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line type="monotone" dataKey="recoveredG" name="Recovered (g)" stroke="#059669" strokeWidth={2} />
                  <Line type="monotone" dataKey="residualG" name="Residual (g)" stroke="#D97706" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full flex-col items-center justify-center rounded border border-dashed border-[#E2E8F0] bg-[#F7F9FC] p-6 text-center">
                <Activity className="mb-2 h-7 w-7 text-[#94A3B8]" />
                <p className="text-xs text-[#64748B]">
                  No lifecycle simulations executed in this session yet.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/simulator')}
                  className="mt-2 flex items-center gap-1 rounded bg-[#0891B2] px-3 py-1 text-xs font-semibold text-white hover:bg-[#0E7490]"
                >
                  <Play className="h-3 w-3" />
                  Launch Lifecycle Simulator
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Chart 4: Verification Status Ledger + Model Validation */}
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#172033]">
                Registered Model Validation & Verification Counts
              </h2>
              <p className="text-xs text-[#64748B]">
                Current model epistemic calibration status across {models.length} engines
              </p>
            </div>
            <Database className="h-4 w-4 text-[#64748B]" />
          </div>

          <div className="mt-3 space-y-2">
            {models.map((mod) => (
              <div
                key={mod.modelId}
                className="flex items-center justify-between gap-3 rounded border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold text-[#172033]">
                    <span className="font-mono text-[#0891B2]">{mod.modelId}</span> ·{' '}
                    {mod.modelName}
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[11px] font-medium text-[#64748B]">
                  {mod.validationStatus.replace(/_/g, ' ')}
                </span>
              </div>
            ))}
          </div>

          {verificationStatusData.length > 0 && (
            <div className="mt-3 border-t border-[#E2E8F0] pt-3 text-xs text-[#64748B]">
              Stored Verification Outcomes:{' '}
              {verificationStatusData.map((d) => `${d.status}: ${d.count}`).join(' · ')}
            </div>
          )}
        </div>
      </div>

      {/* Stored Experiment & Anomaly Queue */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-base font-bold text-[#172033]">
            Experiment Protocols & Anomaly Queue
          </h2>
          <button
            type="button"
            onClick={() => navigate('/experiments')}
            className="text-xs font-semibold text-[#0891B2] hover:underline whitespace-nowrap shrink-0"
          >
            Open Experiments Lab →
          </button>
        </div>

        {experiments.length === 0 ? (
          <div className="mt-4 rounded border border-dashed border-[#E2E8F0] bg-[#F7F9FC] p-6 text-center text-xs text-[#64748B]">
            Clean workspace: no experiment protocols created yet. Create a hypothesis in the
            Experiments module.
          </div>
        ) : (
          <div className="mt-4 divide-y divide-[#E2E8F0]">
            {experiments.map((exp) => {
              const hasAnom = exp.measurements.some((m) => m.anomalyFlagged);
              return (
                <div
                  key={exp.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {hasAnom ? (
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#D97706]" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#059669]" />
                      )}
                      <span className="truncate font-semibold text-[#172033]">{exp.title}</span>
                    </div>
                    <div className="mt-0.5 text-[#64748B]">
                      {exp.dataOrigin} · {exp.measurements.length} measurement(s) · Material{' '}
                      {exp.materialId}
                    </div>
                  </div>
                  <div className="font-mono text-[11px] font-semibold text-[#0891B2] shrink-0">
                    {exp.status}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
