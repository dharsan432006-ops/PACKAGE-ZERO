import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  GitCompare,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Sliders,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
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
    simulations,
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

  // Comparison Workspace state
  const [runAId, setRunAId] = useState<string>(simulations[1]?.id || simulations[0]?.id || '');
  const [runBId, setRunBId] = useState<string>(simulations[0]?.id || '');

  // Sensitivity Analysis state
  const [targetMetric, setTargetMetric] =
    useState<SensitivityAnalysisResponse['targetMetric']>('residualMassG');
  const [sensitivity, setSensitivity] = useState<SensitivityAnalysisResponse | null>(null);
  const [sensLoading, setSensLoading] = useState(false);

  useEffect(() => {
    if (simulations.length === 0) return;
    setRunBId((prev) => (simulations.some((s) => s.id === prev) ? prev : simulations[0].id));
    setRunAId((prev) =>
      simulations.some((s) => s.id === prev)
        ? prev
        : (simulations[1]?.id || simulations[0].id)
    );
  }, [simulations]);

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

  const handleRunComparisonVariant = async () => {
    if (!canRun) return;
    const altTemp = Math.min(160, terminationTempC + 15);
    setRunning(true);
    setError(null);
    try {
      const data = await apiFetch<{ simulation: LifecycleSimulationRun }>('/api/engines/lifecycle', {
        method: 'POST',
        body: JSON.stringify({
          config: packageConfig,
          pathwayId,
          terminationTempC: altTemp,
          seed,
          iterations,
        }),
      });
      addSimulation(data.simulation);
      if (simulations[0]) setRunAId(simulations[0].id);
      setRunBId(data.simulation.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Comparison variant simulation failed.');
    } finally {
      setRunning(false);
    }
  };

  const currentSnapshot = activeSimulation?.snapshots[stageIndex] || null;
  const mc = activeSimulation?.monteCarlo || null;

  const comparison = useMemo(() => {
    const runA = simulations.find((s) => s.id === runAId) || null;
    const runB = simulations.find((s) => s.id === runBId) || null;
    if (!runA || !runB) return null;

    const versionMismatch =
      runA.modelVersion !== runB.modelVersion || runA.datasetVersion !== runB.datasetVersion;

    const cfgA = runA.parameterSnapshot?.config;
    const cfgB = runB.parameterSnapshot?.config;

    const paramIdsA = (runA.parameterSnapshot?.parameterIds || []).join(', ');
    const paramIdsB = (runB.parameterSnapshot?.parameterIds || []).join(', ');

    const inputDiffs = [
      {
        label: 'Material',
        valA: runA.materialName,
        valB: runB.materialName,
        changed: runA.materialId !== runB.materialId,
      },
      {
        label: 'Termination Pathway',
        valA: runA.terminationPathway,
        valB: runB.terminationPathway,
        changed: runA.terminationPathway !== runB.terminationPathway,
      },
      {
        label: 'Termination Temp (°C)',
        valA: `${runA.terminationTempC} °C`,
        valB: `${runB.terminationTempC} °C`,
        changed: runA.terminationTempC !== runB.terminationTempC,
      },
      {
        label: 'Initial Package Mass (g)',
        valA: `${runA.initialPackageMassG} g`,
        valB: `${runB.initialPackageMassG} g`,
        changed: runA.initialPackageMassG !== runB.initialPackageMassG,
      },
      {
        label: 'Wall / Infill',
        valA: cfgA ? `${cfgA.wallThicknessMm} mm / ${Math.round(cfgA.infillFraction * 100)}%` : 'N/A',
        valB: cfgB ? `${cfgB.wallThicknessMm} mm / ${Math.round(cfgB.infillFraction * 100)}%` : 'N/A',
        changed: Boolean(
          cfgA &&
            cfgB &&
            (cfgA.wallThicknessMm !== cfgB.wallThicknessMm ||
              cfgA.infillFraction !== cfgB.infillFraction)
        ),
      },
      {
        label: 'PRNG Seed / Trials',
        valA: `${runA.seed} / N=${runA.iterations}`,
        valB: `${runB.seed} / N=${runB.iterations}`,
        changed: runA.seed !== runB.seed || runA.iterations !== runB.iterations,
      },
      {
        label: 'Model / Dataset',
        valA: `${runA.modelVersion} / ${runA.datasetVersion}`,
        valB: `${runB.modelVersion} / ${runB.datasetVersion}`,
        changed: versionMismatch,
      },
      {
        label: 'Tracked Parameter IDs',
        valA: paramIdsA || 'None',
        valB: paramIdsB || 'None',
        changed: paramIdsA !== paramIdsB,
      },
    ];

    const fmtDelta = (a: number, b: number, unit: string) => {
      const diff = Math.round((b - a) * 1000) / 1000;
      const pct = a !== 0 ? Math.round(((b - a) / Math.abs(a)) * 1000) / 10 : null;
      return {
        a,
        b,
        diff,
        pct,
        unit,
      };
    };

    const spreadA =
      Math.round((runA.monteCarlo.residualMassStats.p95 - runA.monteCarlo.residualMassStats.p5) * 100) /
      100;
    const spreadB =
      Math.round((runB.monteCarlo.residualMassStats.p95 - runB.monteCarlo.residualMassStats.p5) * 100) /
      100;

    const outputDeltas = [
      { label: 'Final Remaining Solid', ...fmtDelta(runA.summary.finalRemainingMassG, runB.summary.finalRemainingMassG, 'g') },
      { label: 'Final Recovered Feedstock', ...fmtDelta(runA.summary.finalRecoveredMassG, runB.summary.finalRecoveredMassG, 'g') },
      { label: 'Total Lifecycle Energy', ...fmtDelta(runA.summary.totalEnergyKJ, runB.summary.totalEnergyKJ, 'kJ') },
      { label: 'Transformation t95', ...fmtDelta(runA.summary.terminationDurationMin, runB.summary.terminationDurationMin, 'min') },
      { label: 'Monte Carlo Residual p50', ...fmtDelta(runA.monteCarlo.residualMassStats.p50, runB.monteCarlo.residualMassStats.p50, 'g') },
      { label: 'MC Residual p5–p95 Spread', ...fmtDelta(spreadA, spreadB, 'g') },
    ];

    const causalNotes: string[] = [];
    if (runA.id === runB.id) {
      causalNotes.push('Run A and Run B refer to the same simulation ID (zero delta).');
    } else {
      if (runA.materialId !== runB.materialId) {
        causalNotes.push(
          `Material switched (${runA.materialName} → ${runB.materialName}), altering density, activation energy E_a, and baseline kinetic rate k₀.`
        );
      }
      if (runA.terminationPathway !== runB.terminationPathway) {
        causalNotes.push(
          `Termination pathway changed (${runA.terminationPathway} → ${runB.terminationPathway}), shifting partitioning fractions and specific energy demand.`
        );
      }
      if (runA.terminationTempC !== runB.terminationTempC) {
        const dt = Math.round((runB.terminationTempC - runA.terminationTempC) * 10) / 10;
        causalNotes.push(
          `Termination temperature shifted by ${dt > 0 ? `+${dt}` : dt} °C, scaling Arrhenius k_eff = k₀·exp(-E_a/R·(1/T - 1/T_ref)) and thermal heating energy.`
        );
      }
      if (runA.initialPackageMassG !== runB.initialPackageMassG) {
        causalNotes.push(
          `Initial package mass changed (${runA.initialPackageMassG} g → ${runB.initialPackageMassG} g) due to shell wall/infill/material density changes.`
        );
      }
      if (runA.seed !== runB.seed || runA.iterations !== runB.iterations) {
        causalNotes.push(
          `Monte Carlo sampling configuration changed (seed ${runA.seed}/N=${runA.iterations} → ${runB.seed}/N=${runB.iterations}), altering empirical p5/p50/p95 percentiles.`
        );
      }
      if (causalNotes.length === 0) {
        causalNotes.push('Inputs and PRNG seed are identical; deterministic outputs match bit-for-bit.');
      }
    }

    return { runA, runB, versionMismatch, inputDiffs, outputDeltas, causalNotes };
  }, [simulations, runAId, runBId]);

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#D8E6FB] pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172033]">
            Lifecycle State-Machine & Uncertainty Simulator
          </h1>
          <p className="mt-1 text-sm text-[#5B6B86]">
            Deterministic 8-stage lifecycle progression, seeded Monte Carlo distributions,
            environmental boundary modifiers, and parameter sensitivity ranking.
          </p>
        </div>

        <button
          type="button"
          disabled={!canRun || running}
          onClick={handleRunSimulation}
          className="flex items-center gap-2 rounded-xl bg-[#1E3A9A] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#172E7D] disabled:bg-slate-300 whitespace-nowrap shrink-0"
        >
          {!canRun ? <Lock className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {running ? 'Simulating...' : 'Run Deterministic Simulation'}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-[#DC2626]">
          {error}
        </div>
      )}

      {/* Simulation Configuration & Environmental Boundary Controls */}
      <div className="pz-card grid gap-4 p-4 text-xs sm:grid-cols-2 lg:grid-cols-6">
        <div className="lg:col-span-2">
          <label className="block font-medium text-[#5B6B86]">Termination Pathway</label>
          <select
            value={pathwayId}
            onChange={(e) => setPathwayId(e.target.value as TerminationPathwayId)}
            className="mt-1 w-full rounded-xl border border-[#D8E6FB] bg-white px-2.5 py-1.5 text-xs text-[#172033] focus:border-[#1E3A9A] focus:outline-none"
          >
            {PATHWAY_OPTIONS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-medium text-[#5B6B86]">Termination Temp (°C)</label>
          <input
            type="number"
            min={15}
            max={160}
            value={terminationTempC}
            onChange={(e) => setTerminationTempC(Number(e.target.value))}
            className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
          />
        </div>

        <div>
          <label className="block font-medium text-[#5B6B86]">PRNG Seed (Reproducible)</label>
          <input
            type="number"
            value={seed}
            onChange={(e) => setSeed(Number(e.target.value))}
            className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
          />
        </div>

        <div>
          <label className="block font-medium text-[#5B6B86]">Monte Carlo Trials (N)</label>
          <input
            type="number"
            min={50}
            max={2000}
            step={50}
            value={iterations}
            onChange={(e) => setIterations(Number(e.target.value))}
            className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
          />
        </div>

        <div>
          <label className="block font-medium text-[#5B6B86]">Aqueous pH / O₂ Boundary</label>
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
              className="w-16 rounded-xl border border-[#D8E6FB] px-2 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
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
              className="min-w-0 flex-1 rounded-xl border border-[#D8E6FB] bg-white px-2 py-1.5 text-[11px] focus:border-[#1E3A9A] focus:outline-none"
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
          <div className="pz-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4EEFD] pb-3">
              <div>
                <h2 className="font-display text-base font-bold text-[#172033]">
                  8-Stage Lifecycle State Machine · {activeSimulation.materialName}
                </h2>
                <div className="mt-0.5 font-mono text-[11px] text-[#5B6B86]">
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
                  className="rounded-xl border border-[#D8E6FB] p-1.5 text-[#172033] hover:bg-[#F2F7FF] disabled:opacity-40"
                  title="Step Backward"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="flex items-center gap-1 rounded-xl border border-[#1E3A9A] bg-[#EEF4FF] px-3 py-1.5 text-xs font-semibold text-[#1E3A9A]"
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
                  className="rounded-xl border border-[#D8E6FB] p-1.5 text-[#172033] hover:bg-[#F2F7FF] disabled:opacity-40"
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
                  className="flex items-center gap-1 rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 text-xs font-medium text-[#5B6B86] hover:text-[#172033]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Replay
                </button>
                <div className="flex items-center rounded-xl border border-[#D8E6FB] bg-[#F2F7FF] p-0.5">
                  {([0.5, 1, 2] as const).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setSpeed(sp)}
                      className={`rounded-lg px-2 py-1 font-mono text-[11px] ${
                        speed === sp
                          ? 'bg-white font-semibold text-[#1E3A9A] shadow-xs'
                          : 'text-[#5B6B86]'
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
                    className={`rounded-xl border p-2.5 text-left transition-colors ${
                      active
                        ? 'border-[#1E3A9A] bg-[#EEF4FF]'
                        : idx < stageIndex
                          ? 'border-emerald-200 bg-emerald-50/50'
                          : 'border-[#E4EEFD] bg-[#F2F7FF]'
                    }`}
                  >
                    <div className="font-mono text-[10px] font-semibold text-[#5B6B86]">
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
              <div className="mt-4 grid gap-4 rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] p-4 text-xs lg:grid-cols-12">
                <div className="space-y-2 lg:col-span-5">
                  <div className="font-mono text-[11px] font-semibold text-[#1E3A9A]">
                    {currentSnapshot.engineSource}
                  </div>
                  <div className="font-display text-base font-bold text-[#172033]">
                    {currentSnapshot.materialStateLabel}
                  </div>
                  <p className="text-[#5B6B86]">{currentSnapshot.transformationEvent}</p>
                  <div className="space-y-1 border-t border-[#D8E6FB] pt-2 text-[11px]">
                    <div>
                      <strong className="text-[#172033]">Entry:</strong>{' '}
                      <span className="text-[#5B6B86]">{currentSnapshot.entryConditions}</span>
                    </div>
                    <div>
                      <strong className="text-[#172033]">Exit:</strong>{' '}
                      <span className="text-[#5B6B86]">{currentSnapshot.exitConditions}</span>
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
                  <div className="rounded-xl border border-[#E4EEFD] bg-white p-2.5">
                    <div className="font-sans text-[11px] text-[#5B6B86]">Remaining Mass</div>
                    <div className="mt-0.5 text-sm font-bold text-[#172033]">
                      {currentSnapshot.remainingMassG} g
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#E4EEFD] bg-white p-2.5">
                    <div className="font-sans text-[11px] text-[#5B6B86]">Recovered Mass</div>
                    <div className="mt-0.5 text-sm font-bold text-[#059669]">
                      {currentSnapshot.recoveredMassG} g
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#E4EEFD] bg-white p-2.5">
                    <div className="font-sans text-[11px] text-[#5B6B86]">Dissolved / Effluent</div>
                    <div className="mt-0.5 text-sm font-bold text-[#D97706]">
                      {currentSnapshot.dissolvedOrVolatileMassG} g
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#E4EEFD] bg-white p-2.5">
                    <div className="font-sans text-[11px] text-[#5B6B86]">Cumulative Energy</div>
                    <div className="mt-0.5 text-sm font-bold text-[#172033]">
                      {currentSnapshot.cumulativeEnergyKJ} kJ
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#E4EEFD] bg-white p-2.5">
                    <div className="font-sans text-[11px] text-[#5B6B86]">Structural Integrity</div>
                    <div className="mt-0.5 text-sm font-bold text-[#1E3A9A]">
                      {currentSnapshot.structuralIntegrityPct}%
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#E4EEFD] bg-white p-2.5">
                    <div className="font-sans text-[11px] text-[#5B6B86]">Mass Uncertainty</div>
                    <div className="mt-0.5 text-sm font-bold text-[#5B6B86]">
                      ±{currentSnapshot.uncertaintyMassG} g
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Kinetic Trajectory + Monte Carlo 4-Distribution Uncertainty */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="pz-card min-w-0 p-5 lg:col-span-6">
              <h3 className="font-display text-base font-bold text-[#172033]">
                Termination Kinetic Trajectory & 95% Prior Band
              </h3>
              <p className="text-xs text-[#5B6B86]">
                First-order Arrhenius mass decay m(t) with recovered fraction over 90 min window.
              </p>
              <div className="mt-4 h-64 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={activeSimulation.kineticCurve}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E4EEFD" />
                    <XAxis dataKey="timeMin" unit="m" tick={{ fill: '#5B6B86', fontSize: 11 }} />
                    <YAxis unit=" g" tick={{ fill: '#5B6B86', fontSize: 11 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="ciUpperG"
                      name="Upper 95% Bound (g)"
                      stroke="none"
                      fill="#DBEAFE"
                    />
                    <Line
                      type="monotone"
                      dataKey="remainingMassG"
                      name="Remaining Solid (g)"
                      stroke="#1E3A9A"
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
              <div className="pz-card min-w-0 p-5 lg:col-span-6">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-[#172033]">
                    Monte Carlo Percentile Summary (N={mc.iterations})
                  </h3>
                  <span className="font-mono text-[11px] text-[#5B6B86]">Seed {mc.seed}</span>
                </div>
                <p className="mt-0.5 text-xs text-[#D97706]">
                  Assumed computational priors ({mc.distributionAssumptions[0]}).
                </p>

                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono tabular-nums">
                    <thead className="border-b border-[#D8E6FB] text-[#5B6B86] font-sans">
                      <tr>
                        <th className="py-2 pr-2 font-semibold">Output Metric</th>
                        <th className="py-2 px-2 text-right font-semibold">Mean</th>
                        <th className="py-2 px-2 text-right font-semibold">SD</th>
                        <th className="py-2 px-2 text-right font-semibold">p5</th>
                        <th className="py-2 px-2 text-right font-semibold">p50</th>
                        <th className="py-2 pl-2 text-right font-semibold">p95</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4EEFD]">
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
                          <td className="py-2 px-2 text-right text-[#5B6B86]">{row.s.stdDev}</td>
                          <td className="py-2 px-2 text-right">{row.s.p5}</td>
                          <td className="py-2 px-2 text-right font-semibold text-[#1E3A9A]">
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
                { title: 'Residual Mass (g)', data: mc.residualHistogram, color: '#1E3A9A' },
                { title: 'Recovery Efficiency (%)', data: mc.recoveryHistogram, color: '#059669' },
                { title: 'Transformation t95 (min)', data: mc.timeHistogram, color: '#4C9AFF' },
                { title: 'Energy Demand (kJ)', data: mc.energyHistogram, color: '#F59E0B' },
              ].map((hist) => (
                <div key={hist.title} className="pz-card p-4">
                  <div className="text-xs font-bold text-[#172033]">{hist.title}</div>
                  <div className="mt-2 h-36 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={hist.data}>
                        <XAxis dataKey="binLabel" tick={{ fill: '#5B6B86', fontSize: 9 }} />
                        <YAxis hide />
                        <Tooltip />
                        <Bar dataKey="count" name="Trials" fill={hist.color} radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="rounded-2xl border border-dashed border-[#D8E6FB] bg-white p-8 text-center">
          <p className="font-display text-base font-bold text-[#172033]">
            Ready to Execute Lifecycle & Monte Carlo Simulation
          </p>
          <p className="mt-1 text-xs text-[#5B6B86]">
            Active Material: {activeMaterial.name} · Seed {seed} · N={iterations} trials
          </p>
          <button
            type="button"
            disabled={!canRun || running}
            onClick={handleRunSimulation}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#1E3A9A] px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#172E7D] disabled:bg-slate-300"
          >
            <Play className="h-3.5 w-3.5" />
            Execute Lifecycle Simulation
          </button>
        </div>
      )}

      {/* Simulation Comparison Workspace */}
      {simulations.length > 0 && comparison && (
        <div className="pz-card p-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4EEFD] pb-3">
            <div>
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-[#172033]">
                <GitCompare className="h-4 w-4 text-[#1E3A9A]" />
                Simulation Comparison Workspace ({simulations.length} stored run
                {simulations.length === 1 ? '' : 's'})
              </h2>
              <p className="text-xs text-[#5B6B86]">
                Side-by-side input parameter diff, model/dataset version audit, and deterministic output deltas.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {simulations.length === 1 && canRun && (
                <button
                  type="button"
                  disabled={running}
                  onClick={handleRunComparisonVariant}
                  className="rounded-xl border border-[#1E3A9A] bg-[#EEF4FF] px-3 py-1.5 font-semibold text-[#1E3A9A] hover:bg-[#DCE8FF] disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  + Run +15 °C Variant to Compare
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([JSON.stringify(comparison, null, 2)], {
                    type: 'application/json',
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `simulation-comparison-${Date.now()}.json`;
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  URL.revokeObjectURL(url);
                }}
                className="flex items-center gap-1 rounded-xl border border-[#D8E6FB] bg-white px-2.5 py-1.5 font-semibold text-[#172033] hover:border-[#1E3A9A]"
              >
                <Download className="h-3.5 w-3.5" /> Export JSON
              </button>
              <button
                type="button"
                onClick={() => {
                  const md = [
                    `# PACKAGE-ZERO Simulation Comparison Report`,
                    ``,
                    `- **Run A:** ${comparison.runA.id} (${comparison.runA.materialName}, ${comparison.runA.terminationPathway}, ${comparison.runA.terminationTempC} °C)`,
                    `- **Run B:** ${comparison.runB.id} (${comparison.runB.materialName}, ${comparison.runB.terminationPathway}, ${comparison.runB.terminationTempC} °C)`,
                    ``,
                    `## Output Deltas (Run B - Run A)`,
                    ...comparison.outputDeltas.map(
                      (d) =>
                        `- **${d.label}:** ${d.a} ${d.unit} -> ${d.b} ${d.unit} (Delta: ${d.diff > 0 ? `+${d.diff}` : d.diff} ${d.unit}${d.pct !== null ? `, ${d.pct}%` : ''})`
                    ),
                    ``,
                    `## Causal Parameter Attribution`,
                    ...comparison.causalNotes.map((n) => `- ${n}`),
                  ].join('\n');
                  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `simulation-comparison-${Date.now()}.md`;
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  URL.revokeObjectURL(url);
                }}
                className="flex items-center gap-1 rounded-xl border border-[#D8E6FB] bg-white px-2.5 py-1.5 font-semibold text-[#172033] hover:border-[#1E3A9A]"
              >
                <Download className="h-3.5 w-3.5" /> Export MD
              </button>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-medium text-[#5B6B86]">Baseline Run A</label>
              <select
                value={runAId}
                onChange={(e) => setRunAId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D8E6FB] bg-white px-2.5 py-1.5 font-mono text-xs text-[#172033] focus:border-[#1E3A9A] focus:outline-none"
              >
                {simulations.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id} · {s.materialName} · {s.terminationTempC}°C ({s.terminationPathway})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#5B6B86]">Comparison Run B</label>
              <select
                value={runBId}
                onChange={(e) => setRunBId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D8E6FB] bg-white px-2.5 py-1.5 font-mono text-xs text-[#172033] focus:border-[#1E3A9A] focus:outline-none"
              >
                {simulations.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id} · {s.materialName} · {s.terminationTempC}°C ({s.terminationPathway})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {comparison.versionMismatch && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[#D97706]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <strong>Model/Dataset Version Mismatch:</strong> Run A ({comparison.runA.modelVersion} /{' '}
                {comparison.runA.datasetVersion}) and Run B ({comparison.runB.modelVersion} /{' '}
                {comparison.runB.datasetVersion}) were produced under different engine or parameter versions.
              </span>
            </div>
          )}

          <div className="mt-4 grid gap-5 lg:grid-cols-2">
            <div className="overflow-x-auto">
              <div className="mb-1.5 font-semibold text-[#172033]">Input Configuration Diff</div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#D8E6FB] text-[#5B6B86]">
                  <tr>
                    <th className="py-1.5 pr-2 font-semibold">Parameter</th>
                    <th className="py-1.5 px-2 font-semibold">Run A</th>
                    <th className="py-1.5 pl-2 font-semibold">Run B</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4EEFD]">
                  {comparison.inputDiffs.map((row) => (
                    <tr key={row.label} className={row.changed ? 'bg-amber-50/50' : ''}>
                      <td className="py-1.5 pr-2 font-medium text-[#172033]">{row.label}</td>
                      <td className="py-1.5 px-2 font-mono text-[11px] text-[#5B6B86]">{row.valA}</td>
                      <td
                        className={`py-1.5 pl-2 font-mono text-[11px] ${
                          row.changed ? 'font-semibold text-[#D97706]' : 'text-[#5B6B86]'
                        }`}
                      >
                        {row.valB}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="overflow-x-auto">
              <div className="mb-1.5 font-semibold text-[#172033]">Output Deltas (Run B − Run A)</div>
              <table className="w-full text-left text-xs font-mono tabular-nums">
                <thead className="border-b border-[#D8E6FB] font-sans text-[#5B6B86]">
                  <tr>
                    <th className="py-1.5 pr-2 font-semibold">Metric</th>
                    <th className="py-1.5 px-2 text-right font-semibold">Run A</th>
                    <th className="py-1.5 px-2 text-right font-semibold">Run B</th>
                    <th className="py-1.5 pl-2 text-right font-semibold">Delta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4EEFD]">
                  {comparison.outputDeltas.map((d) => (
                    <tr key={d.label}>
                      <td className="py-1.5 pr-2 font-sans font-medium text-[#172033]">{d.label}</td>
                      <td className="py-1.5 px-2 text-right text-[#5B6B86]">
                        {d.a} {d.unit}
                      </td>
                      <td className="py-1.5 px-2 text-right text-[#172033]">
                        {d.b} {d.unit}
                      </td>
                      <td
                        className={`py-1.5 pl-2 text-right font-semibold ${
                          d.diff === 0
                            ? 'text-[#5B6B86]'
                            : d.diff > 0
                              ? 'text-[#1E3A9A]'
                              : 'text-[#059669]'
                        }`}
                      >
                        {d.diff > 0 ? `+${d.diff}` : d.diff} {d.unit}
                        {d.pct !== null ? ` (${d.pct > 0 ? `+${d.pct}` : d.pct}%)` : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] p-3">
            <div className="font-semibold text-[#172033]">Causal Parameter Attribution</div>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-[#5B6B86]">
              {comparison.causalNotes.map((note, idx) => (
                <li key={idx}>{note}</li>
              ))}
            </ul>
          </div>

          {simulations.length >= 2 && (
            <div className="mt-5 grid gap-5 border-t border-[#E4EEFD] pt-4 lg:grid-cols-12">
              <div className="min-w-0 lg:col-span-6">
                <div className="font-semibold text-[#172033]">
                  Monte Carlo Residual Distribution Across Recent Runs (p5 / p50 / p95)
                </div>
                <div className="mt-2 h-52 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={simulations.slice(0, 6).map((s) => ({
                        run: s.id.slice(-6),
                        p5: s.monteCarlo.residualMassStats.p5,
                        p50: s.monteCarlo.residualMassStats.p50,
                        p95: s.monteCarlo.residualMassStats.p95,
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E4EEFD" />
                      <XAxis dataKey="run" tick={{ fill: '#5B6B86', fontSize: 10 }} />
                      <YAxis unit=" g" tick={{ fill: '#5B6B86', fontSize: 10 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar dataKey="p5" name="p5 (g)" fill="#4C9AFF" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="p50" name="p50 Median (g)" fill="#1E3A9A" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="p95" name="p95 (g)" fill="#F59E0B" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="overflow-x-auto lg:col-span-6">
                <div className="font-semibold text-[#172033]">
                  Multi-Run Comparison Matrix (Up to 6 Runs)
                </div>
                <table className="mt-2 w-full text-left font-mono text-[11px] tabular-nums">
                  <thead className="border-b border-[#D8E6FB] font-sans text-[#5B6B86]">
                    <tr>
                      <th className="py-1.5 pr-2">Run ID</th>
                      <th className="py-1.5 px-2">Temp</th>
                      <th className="py-1.5 px-2 text-right">Residual</th>
                      <th className="py-1.5 px-2 text-right">Recovered</th>
                      <th className="py-1.5 pl-2 text-right">Energy</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4EEFD]">
                    {simulations.slice(0, 6).map((s) => (
                      <tr key={s.id}>
                        <td className="py-1.5 pr-2 text-[#1E3A9A]">{s.id.slice(-8)}</td>
                        <td className="py-1.5 px-2">{s.terminationTempC} °C</td>
                        <td className="py-1.5 px-2 text-right">{s.summary.finalRemainingMassG} g</td>
                        <td className="py-1.5 px-2 text-right text-[#059669]">
                          {s.summary.finalRecoveredMassG} g
                        </td>
                        <td className="py-1.5 pl-2 text-right">{s.summary.totalEnergyKJ} kJ</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Sensitivity Analysis Section */}
      <div className="pz-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4EEFD] pb-3">
          <div>
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-[#172033]">
              <Sliders className="h-4 w-4 text-[#1E3A9A]" />
              One-at-a-Time (±20%) Sensitivity Analysis
            </h2>
            <p className="text-xs text-[#5B6B86]">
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
            className="rounded-xl border border-[#D8E6FB] bg-white px-3 py-1.5 text-xs font-medium text-[#172033] focus:border-[#1E3A9A] focus:outline-none"
          >
            <option value="residualMassG">Target: Final Residual Mass (g)</option>
            <option value="protectionPeakG">Target: Impact Peak Deceleration (G)</option>
            <option value="transformationTimeMin">Target: Transformation t95 (min)</option>
            <option value="energyConsumptionKJ">Target: Total Energy Demand (kJ)</option>
            <option value="recoveryEfficiencyPct">Target: Recovery Efficiency (%)</option>
          </select>
        </div>

        {sensLoading && (
          <div className="py-6 text-center text-xs text-[#5B6B86]">
            Computing ±20% parameter perturbations...
          </div>
        )}

        {sensitivity && !sensLoading && (
          <div className="mt-4 space-y-3">
            <div className="font-mono text-xs text-[#5B6B86]">
              Baseline Output:{' '}
              <strong className="text-[#172033]">
                {sensitivity.baselineValue} {sensitivity.targetUnits}
              </strong>
            </div>
            {sensitivity.rankedParameters.map((param) => (
              <div
                key={param.parameterKey}
                className="rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#172033]">
                    {param.parameter} ({param.baselineValue})
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-[#1E3A9A] tabular-nums">
                    Swing: {param.swingMagnitude} {sensitivity.targetUnits} ({param.normalizedSensitivityPct}%)
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#DCE8FF]">
                  <div
                    className="h-full rounded-full bg-[#1E3A9A]"
                    style={{ width: `${Math.max(3, param.normalizedSensitivityPct)}%` }}
                  />
                </div>
                <div className="mt-1.5 flex flex-wrap justify-between gap-2 text-[11px] text-[#5B6B86]">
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
