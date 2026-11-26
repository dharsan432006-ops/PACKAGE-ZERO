import {
  ChevronLeft,
  ChevronRight,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Sliders,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useWorkspace } from '../context/WorkspaceContext';
import type {
  LifecycleSimulationRun,
  SensitivityAnalysisResponse,
  TerminationPathwayId,
} from '../shared/types';

const PATHWAY_OPTIONS: Array<{ value: TerminationPathwayId; label: string }> = [
  { value: 'REVERSIBLE_DISASSEMBLY', label: 'Reversible Disassembly / Aqueous Separation' },
  { value: 'CONTROLLED_DEPOLYMERIZATION', label: 'Controlled Thermal/Photo Depolymerization' },
  { value: 'CHEMICAL_NEUTRALIZATION', label: 'Aqueous Ion Chelation / Neutralization' },
  { value: 'MATERIAL_RECOVERY', label: 'Closed-Loop Material Recovery' },
  { value: 'TRANSIENT_ELECTRONIC_DEACTIVATION', label: 'Transient Electronic Hydrolysis' },
  { value: 'INFORMATION_ERASURE', label: 'Physical Information Erasure' },
];

export function SimulatorPage() {
  const {
    can,
    apiFetch,
    packageConfig,
    setPackageConfig,
    activeMaterial,
    activeSimulation,
    addSimulation,
  } = useWorkspace();

  const [pathwayId, setPathwayId] = useState<TerminationPathwayId>('REVERSIBLE_DISASSEMBLY');
  const [terminationTempC, setTerminationTempC] = useState(65);
  const [seed, setSeed] = useState(202611);
  const [iterations, setIterations] = useState(400);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Playback state machine controls
  const [stageIndex, setStageIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<0.5 | 1 | 2>(1);

  // Sensitivity Analysis state
  const [targetMetric, setTargetMetric] =
    useState<SensitivityAnalysisResponse['targetMetric']>('residualMassG');
  const [sensitivity, setSensitivity] = useState<SensitivityAnalysisResponse | null>(null);
  const [sensLoading, setSensLoading] = useState(false);

  const canRun = can('simulation:run');
  const canConfigure = can('design:configure');

  const handleRunSimulation = async () => {
    if (!canRun) return;
    setRunning(true);
    setError(null);
    try {
      const data = await apiFetch<{ simulation: LifecycleSimulationRun }>('/api/engines/lifecycle', {
        method: 'POST',
        body: JSON.stringify({
          config: packageConfig,
          pathwayId,
          terminationTempC,
          seed,
          iterations,
        }),
      });
      addSimulation(data.simulation);
      setStageIndex(0);
      setIsPlaying(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleRunSensitivity = async (
    metricOverride?: SensitivityAnalysisResponse['targetMetric']
  ) => {
    setSensLoading(true);
    try {
      const data = await apiFetch<{ sensitivity: SensitivityAnalysisResponse }>(
        '/api/engines/sensitivity',
        {
          method: 'POST',
          body: JSON.stringify({
            config: packageConfig,
            pathwayId,
            terminationTempC,
            targetMetric: metricOverride || targetMetric,
          }),
        }
      );
      setSensitivity(data.sensitivity);
    } catch {
      // Ignore transient sensitivity error
    } finally {
      setSensLoading(false);
    }
  };

  useEffect(() => {
    handleRunSensitivity();
  }, [pathwayId, terminationTempC, packageConfig.materialId]);

  // Playback timer
  useEffect(() => {
    if (!isPlaying || !activeSimulation) return;
    const intervalMs = Math.round(1200 / speed);
    const id = window.setInterval(() => {
      setStageIndex((prev) => {
        if (prev >= activeSimulation.snapshots.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [isPlaying, speed, activeSimulation]);

  const currentSnapshot = activeSimulation?.snapshots[stageIndex] || null;
  const mc = activeSimulation?.monteCarlo || null;

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172033]">
            Lifecycle State-Machine & Uncertainty Simulator
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Deterministic 8-stage lifecycle progression, seeded Monte Carlo distributions,
            environmental boundary modifiers, and parameter sensitivity ranking.
          </p>
        </div>

        <button
          type="button"
          disabled={!canRun || running}
          onClick={handleRunSimulation}
          className="flex items-center gap-2 rounded bg-[#0891B2] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0E7490] disabled:bg-slate-300 whitespace-nowrap shrink-0"
        >
          {!canRun ? <Lock className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {running ? 'Simulating...' : 'Run Deterministic Simulation'}
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-[#DC2626]">
          {error}
        </div>
      )}

      {/* Simulation Configuration & Environmental Boundary Controls */}
      <div className="grid gap-4 rounded-lg border border-[#E2E8F0] bg-white p-4 text-xs sm:grid-cols-2 lg:grid-cols-6">
        <div className="lg:col-span-2">
          <label className="block font-medium text-[#64748B]">Termination Pathway</label>
          <select
            value={pathwayId}
            onChange={(e) => setPathwayId(e.target.value as TerminationPathwayId)}
            className="mt-1 w-full rounded border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-[#172033]"
          >
            {PATHWAY_OPTIONS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-medium text-[#64748B]">Termination Temp (°C)</label>
          <input
            type="number"
            min={15}
            max={160}
            value={terminationTempC}
            onChange={(e) => setTerminationTempC(Number(e.target.value))}
            className="mt-1 w-full rounded border border-[#E2E8F0] px-2.5 py-1.5 font-mono"
          />
        </div>

        <div>
          <label className="block font-medium text-[#64748B]">PRNG Seed (Reproducible)</label>
          <input
            type="number"
            value={seed}
            onChange={(e) => setSeed(Number(e.target.value))}
            className="mt-1 w-full rounded border border-[#E2E8F0] px-2.5 py-1.5 font-mono"
          />
        </div>

        <div>
          <label className="block font-medium text-[#64748B]">Monte Carlo Trials (N)</label>
          <input
            type="number"
            min={50}
            max={2000}
            step={50}
            value={iterations}
            onChange={(e) => setIterations(Number(e.target.value))}
            className="mt-1 w-full rounded border border-[#E2E8F0] px-2.5 py-1.5 font-mono"
          />
        </div>

        <div>
          <label className="block font-medium text-[#64748B]">Aqueous pH / O₂ Boundary</label>
          <div className="mt-1 flex items-center gap-1.5">
            <input
              type="number"
              min={2}
              max={12}
              step={0.5}
              disabled={!canConfigure}
              value={packageConfig.aqueousPh ?? 7.0}
              onChange={(e) =>
                setPackageConfig((prev) => ({ ...prev, aqueousPh: Number(e.target.value) }))
              }
              className="w-16 rounded border border-[#E2E8F0] px-2 py-1.5 font-mono"
            />
            <select
              disabled={!canConfigure}
              value={packageConfig.oxygenAvailability ?? 'AMBIENT_AEROBIC'}
              onChange={(e) =>
                setPackageConfig((prev) => ({
                  ...prev,
                  oxygenAvailability: e.target.value as
                    | 'AMBIENT_AEROBIC'
                    | 'REDUCED_OXYGEN'
                    | 'SEALED_CHAMBER',
                }))
              }
              className="min-w-0 flex-1 rounded border border-[#E2E8F0] bg-white px-2 py-1.5 text-[11px]"
            >
              <option value="AMBIENT_AEROBIC">Aerobic</option>
              <option value="REDUCED_OXYGEN">Low O₂</option>
              <option value="SEALED_CHAMBER">Sealed</option>
            </select>
          </div>
        </div>
      </div>

      {/* State Machine Playback & Stage Inspector */}
      {activeSimulation ? (
        <>
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div>
                <h2 className="font-display text-base font-bold text-[#172033]">
                  8-Stage Lifecycle State Machine · {activeSimulation.materialName}
                </h2>
                <div className="mt-0.5 font-mono text-[11px] text-[#64748B]">
                  Run {activeSimulation.id} · Seed {activeSimulation.seed} · N=
                  {activeSimulation.iterations} · Model {activeSimulation.modelVersion}
                </div>
              </div>

              {/* Playback Toolbar */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setStageIndex((i) => Math.max(0, i - 1));
                  }}
                  disabled={stageIndex === 0}
                  className="rounded border border-[#E2E8F0] p-1.5 text-[#172033] hover:bg-[#F1F5F9] disabled:opacity-40"
                  title="Step Backward"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="flex items-center gap-1 rounded border border-[#0891B2] bg-cyan-50 px-3 py-1.5 text-xs font-semibold text-[#0891B2]"
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {isPlaying ? 'Pause' : stageIndex === 7 ? 'Resume' : 'Play'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setStageIndex((i) => Math.min(activeSimulation.snapshots.length - 1, i + 1));
                  }}
                  disabled={stageIndex >= activeSimulation.snapshots.length - 1}
                  className="rounded border border-[#E2E8F0] p-1.5 text-[#172033] hover:bg-[#F1F5F9] disabled:opacity-40"
                  title="Step Forward"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStageIndex(0);
                    setIsPlaying(true);
                  }}
                  className="flex items-center gap-1 rounded border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-medium text-[#64748B] hover:text-[#172033]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Replay
                </button>
                <div className="flex items-center rounded border border-[#E2E8F0] bg-[#F7F9FC] p-0.5">
                  {([0.5, 1, 2] as const).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setSpeed(sp)}
                      className={`rounded px-2 py-1 font-mono text-[11px] ${
                        speed === sp
                          ? 'bg-white font-semibold text-[#0891B2] shadow-xs'
                          : 'text-[#64748B]'
                      }`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Stage Stepper */}
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
              {activeSimulation.snapshots.map((snap, idx) => {
                const active = idx === stageIndex;
                return (
                  <button
                    key={snap.stage}
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setStageIndex(idx);
                    }}
                    className={`rounded border p-2 text-left transition-colors ${
                      active
                        ? 'border-[#0891B2] bg-cyan-50'
                        : idx < stageIndex
                          ? 'border-emerald-200 bg-emerald-50/40'
                          : 'border-[#E2E8F0] bg-[#F7F9FC]'
                    }`}
                  >
                    <div className="font-mono text-[10px] font-semibold text-[#64748B]">
                      0{idx + 1} · {snap.elapsedHours}h
                    </div>
                    <div className="mt-0.5 truncate text-[11px] font-bold text-[#172033]">
                      {snap.stage.replace(/_/g, ' ')}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Current Stage Detailed Readout */}
            {currentSnapshot && (
              <div className="mt-4 grid gap-4 rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-4 text-xs lg:grid-cols-12">
                <div className="space-y-2 lg:col-span-5">
                  <div className="font-mono text-[11px] font-semibold text-[#0891B2]">
                    {currentSnapshot.engineSource}
                  </div>
                  <div className="font-display text-base font-bold text-[#172033]">
                    {currentSnapshot.materialStateLabel}
                  </div>
                  <p className="text-[#64748B]">{currentSnapshot.transformationEvent}</p>
                  <div className="space-y-1 border-t border-[#E2E8F0] pt-2 text-[11px]">
                    <div>
                      <strong className="text-[#172033]">Entry:</strong>{' '}
                      <span className="text-[#64748B]">{currentSnapshot.entryConditions}</span>
                    </div>
                    <div>
                      <strong className="text-[#172033]">Exit:</strong>{' '}
                      <span className="text-[#64748B]">{currentSnapshot.exitConditions}</span>
                    </div>
                    <div
                      className={
                        currentSnapshot.validationPassed
                          ? 'font-medium text-[#059669]'
                          : 'font-medium text-[#DC2626]'
                      }
                    >
                      Validation: {currentSnapshot.validationMessage}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 font-mono tabular-nums sm:grid-cols-3 lg:col-span-7">
                  <div className="rounded border border-[#E2E8F0] bg-white p-2.5">
                    <div className="font-sans text-[11px] text-[#64748B]">Remaining Mass</div>
                    <div className="mt-0.5 text-sm font-bold text-[#172033]">
                      {currentSnapshot.remainingMassG} g
                    </div>
                  </div>
                  <div className="rounded border border-[#E2E8F0] bg-white p-2.5">
                    <div className="font-sans text-[11px] text-[#64748B]">Recovered Mass</div>
                    <div className="mt-0.5 text-sm font-bold text-[#059669]">
                      {currentSnapshot.recoveredMassG} g
                    </div>
                  </div>
                  <div className="rounded border border-[#E2E8F0] bg-white p-2.5">
                    <div className="font-sans text-[11px] text-[#64748B]">Dissolved / Effluent</div>
                    <div className="mt-0.5 text-sm font-bold text-[#D97706]">
                      {currentSnapshot.dissolvedOrVolatileMassG} g
                    </div>
                  </div>
                  <div className="rounded border border-[#E2E8F0] bg-white p-2.5">
                    <div className="font-sans text-[11px] text-[#64748B]">Cumulative Energy</div>
                    <div className="mt-0.5 text-sm font-bold text-[#172033]">
                      {currentSnapshot.cumulativeEnergyKJ} kJ
                    </div>
                  </div>
                  <div className="rounded border border-[#E2E8F0] bg-white p-2.5">
                    <div className="font-sans text-[11px] text-[#64748B]">Structural Integrity</div>
                    <div className="mt-0.5 text-sm font-bold text-[#0891B2]">
                      {currentSnapshot.structuralIntegrityPct}%
                    </div>
                  </div>
                  <div className="rounded border border-[#E2E8F0] bg-white p-2.5">
                    <div className="font-sans text-[11px] text-[#64748B]">Mass Uncertainty</div>
                    <div className="mt-0.5 text-sm font-bold text-[#64748B]">
                      ±{currentSnapshot.uncertaintyMassG} g
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Kinetic Trajectory + Monte Carlo 4-Distribution Uncertainty */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 lg:col-span-6">
              <h3 className="font-display text-base font-bold text-[#172033]">
                Termination Kinetic Trajectory & 95% Prior Band
              </h3>
              <p className="text-xs text-[#64748B]">
                First-order Arrhenius mass decay m(t) with recovered fraction over 90 min window.
              </p>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={activeSimulation.kineticCurve}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="timeMin" unit="m" tick={{ fill: '#64748B', fontSize: 11 }} />
                    <YAxis unit=" g" tick={{ fill: '#64748B', fontSize: 11 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="ciUpperG"
                      name="Upper 95% Bound (g)"
                      stroke="none"
                      fill="#CFFAFE"
                    />
                    <Line
                      type="monotone"
                      dataKey="remainingMassG"
                      name="Remaining Solid (g)"
                      stroke="#0891B2"
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="recoveredMassG"
                      name="Recovered Feedstock (g)"
                      stroke="#059669"
                      strokeWidth={2}
                      dot={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            {mc && (
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 lg:col-span-6">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-[#172033]">
                    Monte Carlo Percentile Summary (N={mc.iterations})
                  </h3>
                  <span className="font-mono text-[11px] text-[#64748B]">Seed {mc.seed}</span>
                </div>
                <p className="mt-0.5 text-xs text-[#D97706]">
                  Assumed computational priors ({mc.distributionAssumptions[0]}).
                </p>

                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono tabular-nums">
                    <thead className="border-b border-[#E2E8F0] text-[#64748B] font-sans">
                      <tr>
                        <th className="py-2 pr-2 font-semibold">Output Metric</th>
                        <th className="py-2 px-2 text-right font-semibold">Mean</th>
                        <th className="py-2 px-2 text-right font-semibold">SD</th>
                        <th className="py-2 px-2 text-right font-semibold">p5</th>
                        <th className="py-2 px-2 text-right font-semibold">p50</th>
                        <th className="py-2 pl-2 text-right font-semibold">p95</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {[
                        { label: 'Residual Mass (g)', s: mc.residualMassStats },
                        { label: 'Recovery Eff. (%)', s: mc.recoveryEfficiencyStats },
                        { label: 't95 Time (min)', s: mc.transformationTimeStats },
                        { label: 'Total Energy (kJ)', s: mc.energyConsumptionStats },
                      ].map((row) => (
                        <tr key={row.label}>
                          <td className="py-2 pr-2 font-sans font-medium text-[#172033]">
                            {row.label}
                          </td>
                          <td className="py-2 px-2 text-right">{row.s.mean}</td>
                          <td className="py-2 px-2 text-right text-[#64748B]">{row.s.stdDev}</td>
                          <td className="py-2 px-2 text-right">{row.s.p5}</td>
                          <td className="py-2 px-2 text-right font-semibold text-[#0891B2]">
                            {row.s.p50}
                          </td>
                          <td className="py-2 pl-2 text-right">{row.s.p95}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Monte Carlo Histograms */}
          {mc && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { title: 'Residual Mass (g)', data: mc.residualHistogram, color: '#0891B2' },
                { title: 'Recovery Efficiency (%)', data: mc.recoveryHistogram, color: '#059669' },
                { title: 'Transformation t95 (min)', data: mc.timeHistogram, color: '#2563EB' },
                { title: 'Energy Demand (kJ)', data: mc.energyHistogram, color: '#D97706' },
              ].map((hist) => (
                <div key={hist.title} className="rounded-lg border border-[#E2E8F0] bg-white p-4">
                  <div className="text-xs font-bold text-[#172033]">{hist.title}</div>
                  <div className="mt-2 h-36 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={hist.data}>
                        <XAxis dataKey="binLabel" tick={{ fill: '#64748B', fontSize: 9 }} />
                        <YAxis hide />
                        <Tooltip />
                        <Bar dataKey="count" name="Trials" fill={hist.color} radius={[2, 2, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="rounded-lg border border-dashed border-[#E2E8F0] bg-white p-8 text-center">
          <p className="font-display text-base font-bold text-[#172033]">
            Ready to Execute Lifecycle & Monte Carlo Simulation
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            Active Material: {activeMaterial.name} · Seed {seed} · N={iterations} trials
          </p>
          <button
            type="button"
            disabled={!canRun || running}
            onClick={handleRunSimulation}
            className="mt-4 inline-flex items-center gap-2 rounded bg-[#0891B2] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0E7490] disabled:bg-slate-300"
          >
            <Play className="h-3.5 w-3.5" />
            Execute Lifecycle Simulation
          </button>
        </div>
      )}

      {/* Sensitivity Analysis Section */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
          <div>
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-[#172033]">
              <Sliders className="h-4 w-4 text-[#0891B2]" />
              One-at-a-Time (±20%) Sensitivity Analysis
            </h2>
            <p className="text-xs text-[#64748B]">
              Ranks which input parameter exerts the largest influence on the selected output metric.
            </p>
          </div>

          <select
            value={targetMetric}
            onChange={(e) => {
              const next = e.target.value as SensitivityAnalysisResponse['targetMetric'];
              setTargetMetric(next);
              handleRunSensitivity(next);
            }}
            className="rounded border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#172033]"
          >
            <option value="residualMassG">Target: Final Residual Mass (g)</option>
            <option value="protectionPeakG">Target: Impact Peak Deceleration (G)</option>
            <option value="transformationTimeMin">Target: Transformation t95 (min)</option>
            <option value="energyConsumptionKJ">Target: Total Energy Demand (kJ)</option>
            <option value="recoveryEfficiencyPct">Target: Recovery Efficiency (%)</option>
          </select>
        </div>

        {sensLoading && (
          <div className="py-6 text-center text-xs text-[#64748B]">
            Computing ±20% parameter perturbations...
          </div>
        )}

        {sensitivity && !sensLoading && (
          <div className="mt-4 space-y-3">
            <div className="font-mono text-xs text-[#64748B]">
              Baseline Output:{' '}
              <strong className="text-[#172033]">
                {sensitivity.baselineValue} {sensitivity.targetUnits}
              </strong>
            </div>
            {sensitivity.rankedParameters.map((param) => (
              <div
                key={param.parameterKey}
                className="rounded border border-[#E2E8F0] bg-[#F7F9FC] p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#172033]">
                    {param.parameter} ({param.baselineValue})
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-[#0891B2] tabular-nums">
                    Swing: {param.swingMagnitude} {sensitivity.targetUnits} ({param.normalizedSensitivityPct}%)
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded bg-[#E2E8F0]">
                  <div
                    className="h-full bg-[#0891B2]"
                    style={{ width: `${Math.max(3, param.normalizedSensitivityPct)}%` }}
                  />
                </div>
                <div className="mt-1.5 flex flex-wrap justify-between gap-2 text-[11px] text-[#64748B]">
                  <span>{param.explanation}</span>
                  <span className="font-mono tabular-nums">
                    -20%: {param.lowOutput} · +20%: {param.highOutput} {sensitivity.targetUnits}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
