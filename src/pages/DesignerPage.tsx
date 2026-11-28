import { CheckCircle2, Download, Eye, EyeOff, Layers, Lock, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import {
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import {
  DEFAULT_VISIBLE_PARTS,
  PackageViewport3D,
  type ViewportComponentKey,
} from '../components/PackageViewport3D';
import { useWorkspace } from '../context/WorkspaceContext';
import type {
  CargoCategory,
  OptimizationCandidate,
  OptimizationResponse,
  TerminationPathwayId,
} from '../shared/types';

const COMPONENT_META: Array<{
  key: ViewportComponentKey;
  label: string;
  matchName: string;
  optionalFlag?: 'includeMoistureBarrier' | 'includeTransientSensor' | 'includeThermalBuffer';
}> = [
  { key: 'shell', label: 'Outer Structural Shell', matchName: 'Outer Structural Shell' },
  { key: 'lid', label: 'Removable Upper Lid Cap', matchName: 'Outer Structural Shell' },
  { key: 'lattice', label: 'Cellular Cushion Lattice', matchName: 'Cellular Cushion Lattice' },
  { key: 'cargo', label: 'Protected Cargo Payload', matchName: '' },
  {
    key: 'barrier',
    label: 'Hydrophobic Barrier Film',
    matchName: 'Hydrophobic Barrier Film (45 µm)',
    optionalFlag: 'includeMoistureBarrier',
  },
  {
    key: 'sensor',
    label: 'Mg/SiO2 Transient Sensor',
    matchName: 'Transient Mg/SiO2 Sensor Trace',
    optionalFlag: 'includeTransientSensor',
  },
  {
    key: 'thermal',
    label: 'n-Eicosane PCM Thermal Pad',
    matchName: 'n-Eicosane PCM Thermal Pad',
    optionalFlag: 'includeThermalBuffer',
  },
];

export function DesignerPage() {
  const {
    can,
    apiFetch,
    materials,
    packageConfig,
    setPackageConfig,
    activeMaterial,
    formation,
    protection,
    designError,
    disclosureLevel,
    optimizationRuns,
    addOptimizationRun,
    navigate,
  } = useWorkspace();

  const [activeTab, setActiveTab] = useState<'CAD' | 'OPTIMIZATION'>('CAD');
  const [visibleParts, setVisibleParts] = useState<Record<ViewportComponentKey, boolean>>(
    DEFAULT_VISIBLE_PARTS
  );
  const [selectedPart, setSelectedPart] = useState<ViewportComponentKey | null>('shell');

  // Pareto Optimization Sweep state
  const [optPathway, setOptPathway] = useState<TerminationPathwayId>('REVERSIBLE_DISASSEMBLY');
  const [optTempC, setOptTempC] = useState(65);
  const [wallMinMm, setWallMinMm] = useState(2.5);
  const [wallMaxMm, setWallMaxMm] = useState(9.0);
  const [infillMin, setInfillMin] = useState(0.16);
  const [infillMax, setInfillMax] = useState(0.5);
  const [maxPeakGOverride, setMaxPeakGOverride] = useState<string>('');
  const [minSfOverride, setMinSfOverride] = useState<string>('');
  const [selectedMatIds, setSelectedMatIds] = useState<string[]>(() =>
    materials.filter((m) => m.youngsModulusMPa !== null).map((m) => m.id)
  );
  const [optResult, setOptResult] = useState<OptimizationResponse | null>(null);
  const [optLoading, setOptLoading] = useState(false);
  const [optError, setOptError] = useState<string | null>(null);
  const [yMetric, setYMetric] = useState<'totalEnergyKJ' | 'finalRemainingMassG'>('totalEnergyKJ');

  const canConfigure = can('design:configure');
  const canOptimize = can('simulation:run');

  const updateField = <K extends keyof typeof packageConfig>(
    key: K,
    value: (typeof packageConfig)[K]
  ) => {
    if (!canConfigure) return;
    setPackageConfig((prev) => ({ ...prev, [key]: value }));
  };

  const togglePartVisibility = (key: ViewportComponentKey) => {
    setVisibleParts((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const cargoCategories: Array<{ value: CargoCategory; label: string }> = [
    { value: 'FRAGILE_ELECTRONICS', label: 'Fragile Electronics' },
    { value: 'GLASS_OPTICS', label: 'Glass Optics' },
    { value: 'TEMPERATURE_SENSITIVE', label: 'Temperature-Sensitive' },
    { value: 'MEDICAL_SUPPLIES', label: 'Medical Supplies' },
    { value: 'GENERAL_CONSUMER', label: 'General Consumer' },
  ];

  const selectedMeta = COMPONENT_META.find((c) => c.key === selectedPart) || null;
  const selectedBreakdown =
    selectedMeta && formation
      ? formation.components.find((comp) => comp.component === selectedMeta.matchName)
      : null;

  const toggleOptMaterial = (id: string) => {
    setSelectedMatIds((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((x) => x !== id) : prev) : [...prev, id]
    );
  };

  const handleRunOptimization = async () => {
    if (!canOptimize) return;
    setOptLoading(true);
    setOptError(null);
    try {
      const customMats = materials.filter((m) => m.id.startsWith('mat-custom-'));
      const data = await apiFetch<{ optimization: OptimizationResponse }>('/api/engines/optimize', {
        method: 'POST',
        body: JSON.stringify({
          request: {
            config: packageConfig,
            pathwayId: optPathway,
            terminationTempC: optTempC,
            materialIds: selectedMatIds,
            wallMinMm,
            wallMaxMm,
            wallSteps: 4,
            infillMin,
            infillMax,
            infillSteps: 4,
            maxPeakGOverride: maxPeakGOverride.trim() ? Number(maxPeakGOverride) : undefined,
            minCompressionSfOverride: minSfOverride.trim() ? Number(minSfOverride) : undefined,
          },
          customMaterials: customMats.length > 0 ? customMats : undefined,
        }),
      });
      setOptResult(data.optimization);
      addOptimizationRun(data.optimization);
    } catch (err) {
      setOptError(err instanceof Error ? err.message : 'Multi-parameter optimization failed.');
    } finally {
      setOptLoading(false);
    }
  };

  const handleApplyCandidate = (cand: OptimizationCandidate) => {
    if (!canConfigure) return;
    setPackageConfig((prev) => ({
      ...prev,
      materialId: cand.materialId,
      wallThicknessMm: cand.wallThicknessMm,
      infillFraction: cand.infillFraction,
    }));
    setActiveTab('CAD');
  };

  return (
    <div className="mx-auto max-w-[1480px] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D8E6FB] pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172033]">
            3D Parametric Package Designer
          </h1>
          <p className="mt-1 text-sm text-[#5B6B86]">
            Real-time Formation & Protection engine feedback coupled with an interactive Three.js
            structural assembly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-[#D8E6FB] bg-[#F2F7FF] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('CAD')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'CAD'
                  ? 'bg-[#1E3A9A] text-white shadow-xs'
                  : 'text-[#5B6B86] hover:text-[#172033]'
              }`}
            >
              3D Parametric CAD
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('OPTIMIZATION')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'OPTIMIZATION'
                  ? 'bg-[#1E3A9A] text-white shadow-xs'
                  : 'text-[#5B6B86] hover:text-[#172033]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Pareto Optimization Sweep
            </button>
          </div>
          {!canConfigure && (
            <div className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-[#D97706]">
              <Lock className="h-3.5 w-3.5" />
              Read-Only Mode (Role lacks design:configure)
            </div>
          )}
          <button
            type="button"
            onClick={() => navigate('/simulator')}
            className="rounded-xl border border-[#D8E6FB] bg-white px-3.5 py-2 text-xs font-semibold text-[#1E3A9A] transition-colors hover:border-[#1E3A9A] hover:bg-[#EEF4FF] whitespace-nowrap shrink-0"
          >
            Simulate Lifecycle →
          </button>
        </div>
      </div>

      {designError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-[#DC2626]">
          Validation Error: {designError}
        </div>
      )}

      {activeTab === 'OPTIMIZATION' ? (
        <div className="space-y-5">
          <div className="rounded-2xl bg-[#1E3A9A] px-5 py-4 text-xs text-white shadow-[0_14px_30px_-14px_rgba(30,58,154,0.45)]">
            <strong className="font-semibold text-[#FDE047]">
              Non-Dominated Pareto Frontier Exploration:
            </strong>{' '}
            <span className="text-[#DBEAFE]">
              Sweeps material candidates, shell wall thickness, and cellular infill over active
              payload protection constraints. There is intentionally{' '}
              <strong className="text-white">no single scalar &ldquo;overall winner&rdquo;</strong> —
              researchers evaluate trade-offs across mass, energy demand, solid residual, and
              feedstock recovery.
            </span>
          </div>

          {optError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-[#DC2626]">
              {optError}
            </div>
          )}

          <div className="pz-card grid gap-5 p-5 text-xs lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              <div className="font-display text-sm font-bold text-[#172033]">
                Candidate Materials Included in Sweep
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {materials
                  .filter((m) => m.youngsModulusMPa !== null)
                  .map((m) => (
                    <label
                      key={m.id}
                      className="flex items-center gap-2 rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] px-2.5 py-1.5"
                    >
                      <input
                        type="checkbox"
                        checked={selectedMatIds.includes(m.id)}
                        onChange={() => toggleOptMaterial(m.id)}
                        className="accent-[#1E3A9A]"
                      />
                      <span className="truncate font-medium text-[#172033]">{m.name}</span>
                    </label>
                  ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:col-span-7">
              <div>
                <label className="block font-medium text-[#5B6B86]">Termination Pathway</label>
                <select
                  value={optPathway}
                  onChange={(e) => setOptPathway(e.target.value as TerminationPathwayId)}
                  className="mt-1 w-full rounded-xl border border-[#D8E6FB] bg-white px-2.5 py-1.5 focus:border-[#1E3A9A] focus:outline-none"
                >
                  <option value="REVERSIBLE_DISASSEMBLY">Reversible Disassembly</option>
                  <option value="CONTROLLED_DEPOLYMERIZATION">Controlled Depolymerization</option>
                  <option value="CHEMICAL_NEUTRALIZATION">Aqueous Ion Chelation</option>
                  <option value="MATERIAL_RECOVERY">Closed-Loop Material Recovery</option>
                  <option value="TRANSIENT_ELECTRONIC_DEACTIVATION">Transient Electronics Hydrolysis</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#5B6B86]">Termination Temp (°C)</label>
                <input
                  type="number"
                  min={15}
                  max={160}
                  value={optTempC}
                  onChange={(e) => setOptTempC(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-medium text-[#5B6B86]">Wall Range (mm)</label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="number"
                    min={1.5}
                    max={15}
                    step={0.5}
                    value={wallMinMm}
                    onChange={(e) => setWallMinMm(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#D8E6FB] px-2 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
                  />
                  <span className="text-[#5B6B86]">to</span>
                  <input
                    type="number"
                    min={2}
                    max={16}
                    step={0.5}
                    value={wallMaxMm}
                    onChange={(e) => setWallMaxMm(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#D8E6FB] px-2 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-[#5B6B86]">Infill Range (0.10–0.75)</label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="number"
                    min={0.1}
                    max={0.7}
                    step={0.02}
                    value={infillMin}
                    onChange={(e) => setInfillMin(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#D8E6FB] px-2 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
                  />
                  <span className="text-[#5B6B86]">to</span>
                  <input
                    type="number"
                    min={0.12}
                    max={0.75}
                    step={0.02}
                    value={infillMax}
                    onChange={(e) => setInfillMax(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#D8E6FB] px-2 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-[#5B6B86]">
                  Max Peak G Override (opt)
                </label>
                <input
                  type="number"
                  min={5}
                  max={250}
                  value={maxPeakGOverride}
                  onChange={(e) => setMaxPeakGOverride(e.target.value)}
                  placeholder={`Default (${protection?.thresholds.maxPeakG ?? 50} G)`}
                  className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
                />
              </div>

              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <label className="block font-medium text-[#5B6B86]">Min Buckling SF (opt)</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    step={0.25}
                    value={minSfOverride}
                    onChange={(e) => setMinSfOverride(e.target.value)}
                    placeholder={`Default (${protection?.thresholds.minCompressionSafetyFactor ?? 2.0}x)`}
                    className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  disabled={!canOptimize || optLoading}
                  onClick={handleRunOptimization}
                  className="rounded-xl bg-[#1E3A9A] px-4 py-2 font-semibold text-white shadow-sm transition-colors hover:bg-[#172E7D] disabled:bg-slate-300 whitespace-nowrap shrink-0"
                >
                  {optLoading ? 'Sweeping...' : 'Run Pareto Sweep'}
                </button>
              </div>
            </div>
          </div>

          {optResult && (
            <>
              <div className="grid gap-4 sm:grid-cols-3 text-xs">
                <div className="pz-card p-4">
                  <div className="text-[#5B6B86]">Design Points Evaluated</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-[#172033] tabular-nums">
                    {optResult.evaluatedCount}
                  </div>
                </div>
                <div className="pz-card p-4">
                  <div className="text-[#5B6B86]">Constraint-Feasible Designs</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-[#059669] tabular-nums">
                    {optResult.feasibleCount}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-[#5B6B86]">
                    Peak ≤ {optResult.constraints.maxPeakG} G · SF ≥{' '}
                    {optResult.constraints.minCompressionSafetyFactor}x
                  </div>
                </div>
                <div className="pz-card p-4">
                  <div className="text-[#5B6B86]">Pareto-Optimal Frontier Size</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-[#1E3A9A] tabular-nums">
                    {optResult.paretoCount}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#5B6B86]">
                    Non-dominated across mass, energy, residual & recovery
                  </div>
                </div>
              </div>

              <div className="pz-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#172033]">
                      Multi-Objective Trade-Off Scatter (Package Mass vs.{' '}
                      {yMetric === 'totalEnergyKJ' ? 'Lifecycle Energy' : 'Residual Mass'})
                    </h2>
                    <p className="text-xs text-[#5B6B86]">
                      Royal cobalt points mark the exact non-dominated Pareto frontier; sky-blue
                      points are feasible dominated candidates; pale points fail constraints.
                    </p>
                  </div>
                  <select
                    value={yMetric}
                    onChange={(e) =>
                      setYMetric(e.target.value as 'totalEnergyKJ' | 'finalRemainingMassG')
                    }
                    className="rounded-xl border border-[#D8E6FB] bg-white px-2.5 py-1.5 text-xs focus:border-[#1E3A9A] focus:outline-none"
                  >
                    <option value="totalEnergyKJ">Y-Axis: Total Energy (kJ)</option>
                    <option value="finalRemainingMassG">Y-Axis: Solid Residual (g)</option>
                  </select>
                </div>

                <div className="mt-4 h-72 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart margin={{ top: 10, right: 20, bottom: 10, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E4EEFD" />
                      <XAxis
                        type="number"
                        dataKey="totalPackageMassG"
                        name="Package Mass"
                        unit=" g"
                        tick={{ fill: '#5B6B86', fontSize: 11 }}
                      />
                      <YAxis
                        type="number"
                        dataKey={yMetric}
                        name={yMetric === 'totalEnergyKJ' ? 'Energy' : 'Residual Mass'}
                        unit={yMetric === 'totalEnergyKJ' ? ' kJ' : ' g'}
                        tick={{ fill: '#5B6B86', fontSize: 11 }}
                      />
                      <ZAxis range={[45, 75]} />
                      <Tooltip cursor={{ strokeDasharray: '3 3' }} />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Scatter
                        name="Infeasible"
                        data={optResult.candidates.filter((c) => !c.feasible)}
                        fill="#CBD8F5"
                      />
                      <Scatter
                        name="Feasible (Dominated)"
                        data={optResult.candidates.filter((c) => c.feasible && !c.paretoOptimal)}
                        fill="#4C9AFF"
                      />
                      <Scatter
                        name="Pareto Optimal"
                        data={optResult.paretoFrontier}
                        fill="#1E3A9A"
                      />
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="pz-card p-5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#172033]">
                      Pareto-Optimal Candidate Configurations ({optResult.paretoFrontier.length})
                    </h2>
                    <div className="mt-0.5 font-mono text-[11px] text-[#5B6B86]">
                      Model {optResult.modelVersion} · Dataset {optResult.datasetVersion} · Minimize:{' '}
                      {optResult.objectiveDirections?.minimize.join(', ')} · Maximize:{' '}
                      {optResult.objectiveDirections?.maximize.join(', ')}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {optimizationRuns.length > 1 && (
                      <select
                        value={optResult.id || ''}
                        onChange={(e) => {
                          const found = optimizationRuns.find((r) => r.id === e.target.value);
                          if (found) setOptResult(found);
                        }}
                        className="rounded-xl border border-[#D8E6FB] bg-white px-2.5 py-1.5 font-mono text-[11px]"
                      >
                        {optimizationRuns.map((run, idx) => (
                          <option key={run.id || idx} value={run.id || ''}>
                            Sweep #{optimizationRuns.length - idx} ({run.constraints.pathwayId} ·{' '}
                            {run.paretoCount} Pareto)
                          </option>
                        ))}
                      </select>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const rows = [
                          [
                            'Material',
                            'WallMm',
                            'Infill',
                            'MassG',
                            'UncertaintyMassG',
                            'PeakG',
                            'BucklingSF',
                            'EnergyKJ',
                            'ResidualG',
                            'RecoveryPct',
                            'ParetoOptimal',
                          ],
                          ...optResult.paretoFrontier.map((c) => [
                            c.materialName,
                            String(c.wallThicknessMm),
                            String(c.infillFraction),
                            String(c.totalPackageMassG),
                            String(c.uncertaintyMassG),
                            String(c.estimatedPeakG),
                            String(c.compressionSafetyFactor),
                            String(c.totalEnergyKJ),
                            String(c.finalRemainingMassG),
                            String(c.recoveryEfficiencyPct),
                            String(c.paretoOptimal),
                          ]),
                        ];
                        const csv = rows
                          .map((r) => r.map((x) => `"${x.replace(/"/g, '""')}"`).join(','))
                          .join('\n');
                        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `pareto-candidates-${Date.now()}.csv`;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                      }}
                      className="flex items-center gap-1 rounded-xl border border-[#D8E6FB] bg-white px-2.5 py-1.5 font-semibold text-[#172033] hover:border-[#1E3A9A]"
                    >
                      <Download className="h-3.5 w-3.5" /> CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const blob = new Blob([JSON.stringify(optResult, null, 2)], {
                          type: 'application/json',
                        });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `pareto-sweep-${Date.now()}.json`;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                      }}
                      className="flex items-center gap-1 rounded-xl border border-[#D8E6FB] bg-white px-2.5 py-1.5 font-semibold text-[#172033] hover:border-[#1E3A9A]"
                    >
                      <Download className="h-3.5 w-3.5" /> JSON
                    </button>
                  </div>
                </div>
                {optResult.uncertaintyDisclosure && (
                  <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-[#5B6B86]">
                    <strong className="text-[#B45309]">Uncertainty Disclosure:</strong>{' '}
                    {optResult.uncertaintyDisclosure}
                  </div>
                )}
                {optResult.paretoFrontier.length === 0 ? (
                  <div className="mt-3 rounded border border-amber-200 bg-amber-50 p-3 text-[#D97706]">
                    No candidates met all protection constraints under the current bounds. Widen
                    wall thickness, increase infill, or relax protection thresholds.
                  </div>
                ) : (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left font-mono tabular-nums">
                      <thead className="border-b border-[#D8E6FB] font-sans text-[#5B6B86]">
                        <tr>
                          <th className="py-2 pr-3 font-semibold">Material</th>
                          <th className="py-2 px-2 text-right font-semibold">Wall (mm)</th>
                          <th className="py-2 px-2 text-right font-semibold">Infill</th>
                          <th className="py-2 px-2 text-right font-semibold">Mass (g)</th>
                          <th className="py-2 px-2 text-right font-semibold">±σ Mass</th>
                          <th className="py-2 px-2 text-right font-semibold">Peak G</th>
                          <th className="py-2 px-2 text-right font-semibold">SF</th>
                          <th className="py-2 px-2 text-right font-semibold">Energy (kJ)</th>
                          <th className="py-2 px-2 text-right font-semibold">Residual (g)</th>
                          <th className="py-2 px-2 text-right font-semibold">Recovery</th>
                          <th className="py-2 pl-3 text-right font-sans font-semibold">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E4EEFD]">
                        {optResult.paretoFrontier.map((c) => (
                          <tr key={c.id} className="hover:bg-[#F2F7FF]">
                            <td className="py-2 pr-3 font-sans font-semibold text-[#172033]">
                              <span className="inline-flex items-center gap-1">
                                <CheckCircle2 className="h-3.5 w-3.5 text-[#1E3A9A]" />
                                {c.materialName}
                              </span>
                            </td>
                            <td className="py-2 px-2 text-right">{c.wallThicknessMm}</td>
                            <td className="py-2 px-2 text-right">
                              {Math.round(c.infillFraction * 100)}%
                            </td>
                            <td className="py-2 px-2 text-right font-semibold">
                              {c.totalPackageMassG}
                            </td>
                            <td className="py-2 px-2 text-right text-[#5B6B86]">
                              ±{c.uncertaintyMassG}
                            </td>
                            <td className="py-2 px-2 text-right">{c.estimatedPeakG}</td>
                            <td className="py-2 px-2 text-right">{c.compressionSafetyFactor}x</td>
                            <td className="py-2 px-2 text-right">{c.totalEnergyKJ}</td>
                            <td className="py-2 px-2 text-right text-[#D97706]">
                              {c.finalRemainingMassG}
                            </td>
                            <td className="py-2 px-2 text-right text-[#059669]">
                              {c.recoveryEfficiencyPct}%
                            </td>
                            <td className="py-2 pl-3 text-right font-sans">
                              <button
                                type="button"
                                disabled={!canConfigure}
                                onClick={() => handleApplyCandidate(c)}
                                className="rounded-lg border border-[#1E3A9A] px-2.5 py-1 text-[11px] font-semibold text-[#1E3A9A] hover:bg-[#EEF4FF] disabled:opacity-40 whitespace-nowrap"
                              >
                                Apply to CAD
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      ) : (
        <>
          {/* 3-Column CAD Workspace: Component Tree | Large 3D Viewport | Properties Inspector */}
          <div className="grid gap-5 xl:grid-cols-12">
        {/* Left Panel: Component Tree */}
        <div className="space-y-4 xl:col-span-3">
          <div className="pz-card p-4">
            <div className="flex items-center justify-between border-b border-[#E4EEFD] pb-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#172033] uppercase">
                <Layers className="h-3.5 w-3.5 text-[#1E3A9A]" />
                Component Tree
              </div>
              <button
                type="button"
                onClick={() => setVisibleParts(DEFAULT_VISIBLE_PARTS)}
                className="text-[11px] font-semibold text-[#1E3A9A] hover:underline"
              >
                Show All
              </button>
            </div>

            <div className="mt-3 space-y-1.5">
              {COMPONENT_META.map((comp) => {
                const enabled = comp.optionalFlag ? packageConfig[comp.optionalFlag] : true;
                const isSelected = selectedPart === comp.key;
                const isVisible = visibleParts[comp.key];
                const breakdown = formation?.components.find((c) => c.component === comp.matchName);

                return (
                  <div
                    key={comp.key}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs transition-colors ${
                      !enabled
                        ? 'border-[#E4EEFD] bg-[#F2F7FF] opacity-50'
                        : isSelected
                          ? 'border-[#1E3A9A] bg-[#EEF4FF]'
                          : 'border-[#E4EEFD] bg-white hover:border-[#B6CEF5]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedPart(comp.key)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate font-semibold text-[#172033]">{comp.label}</div>
                      <div className="font-mono text-[10px] text-[#64748B] tabular-nums">
                        {comp.key === 'cargo'
                          ? `${packageConfig.cargoMassG} g payload`
                          : !enabled
                            ? 'Disabled in stack'
                            : breakdown
                              ? `${breakdown.massG} g · ${breakdown.massSharePct}%`
                              : 'Active structural layer'}
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={!enabled}
                      onClick={() => togglePartVisibility(comp.key)}
                      aria-label={`Toggle ${comp.label} visibility`}
                      className="rounded-lg p-1 text-[#5B6B86] hover:bg-[#EEF4FF] hover:text-[#172033] disabled:opacity-40"
                    >
                      {isVisible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                );
              })}
            </div>

            {selectedMeta && (
              <div className="mt-4 rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] p-3 text-xs">
                <div className="font-semibold text-[#172033]">Selected: {selectedMeta.label}</div>
                {selectedPart === 'cargo' ? (
                  <div className="mt-1 font-mono text-[11px] text-[#5B6B86] tabular-nums">
                    Envelope: {packageConfig.cargoLengthMm} × {packageConfig.cargoWidthMm} ×{' '}
                    {packageConfig.cargoHeightMm} mm ({packageConfig.cargoMassG} g)
                  </div>
                ) : selectedBreakdown ? (
                  <div className="mt-1 font-mono text-[11px] text-[#5B6B86] tabular-nums">
                    Mass: {selectedBreakdown.massG} g · Volume: {selectedBreakdown.volumeCm3} cm³ (
                    {selectedBreakdown.massSharePct}%)
                  </div>
                ) : (
                  <div className="mt-1 text-[11px] text-[#5B6B86]">
                    Click any mesh in the 3D scene to inspect or isolate layers.
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Protection Quick Summary */}
          {protection && (
            <div className="pz-card p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#172033] uppercase">Protection Readiness</span>
                <span
                  className={`font-mono font-semibold ${
                    protection.overallStatus === 'PASS_WITHIN_APPROXIMATION'
                      ? 'text-[#059669]'
                      : protection.overallStatus === 'MARGINAL_RISK'
                        ? 'text-[#D97706]'
                        : 'text-[#DC2626]'
                  }`}
                >
                  {protection.overallStatus.replace(/_/g, ' ')}
                </span>
              </div>
              <div className="mt-3 space-y-1.5 font-mono tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[#5B6B86]">Impact Peak</span>
                  <span className={protection.impactPass ? 'text-[#059669]' : 'text-[#DC2626]'}>
                    {protection.estimatedPeakG} G / {protection.thresholds.maxPeakG} G
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5B6B86]">Compression SF</span>
                  <span className={protection.compressionPass ? 'text-[#059669]' : 'text-[#DC2626]'}>
                    {protection.compressionSafetyFactor}x / min{' '}
                    {protection.thresholds.minCompressionSafetyFactor}x
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5B6B86]">Lid Deflection</span>
                  <span className="text-[#172033]">{protection.eulerBeamMaxDeflectionMm} mm</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5B6B86]">Thermal Lag τ</span>
                  <span className="text-[#172033]">{protection.thermalLagHours} h</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5B6B86]">Moisture Ingress</span>
                  <span className={protection.moisturePass ? 'text-[#059669]' : 'text-[#DC2626]'}>
                    {protection.moistureIngressPct}%
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Center Panel: 3D Viewport */}
        <div className="h-[520px] lg:h-[580px] xl:sticky xl:top-18 xl:col-span-6">
          <PackageViewport3D
            config={packageConfig}
            material={activeMaterial}
            protection={protection}
            visibleParts={visibleParts}
            selectedPart={selectedPart}
            onSelectPart={setSelectedPart}
          />
        </div>

        {/* Right Panel: Properties Inspector */}
        <div className="space-y-4 xl:col-span-3">
          <div className="pz-card p-4">
            <h2 className="border-b border-[#E4EEFD] pb-2.5 text-xs font-bold text-[#172033] uppercase">
              Material & Geometry Parameters
            </h2>

            <div className="mt-3 space-y-3.5 text-xs">
              <div>
                <label className="block font-medium text-[#5B6B86]">Primary Polymer Matrix</label>
                <select
                  disabled={!canConfigure}
                  value={packageConfig.materialId}
                  onChange={(e) => updateField('materialId', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D8E6FB] bg-white px-2.5 py-2 text-xs font-medium text-[#172033] focus:border-[#1E3A9A] focus:outline-none disabled:bg-[#F2F7FF]"
                >
                  {materials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} (ρ {m.densityGPerCm3} g/cm³)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-[#5B6B86]">Cargo Protection Profile</label>
                <select
                  disabled={!canConfigure}
                  value={packageConfig.cargoCategory}
                  onChange={(e) => updateField('cargoCategory', e.target.value as CargoCategory)}
                  className="mt-1 w-full rounded-xl border border-[#D8E6FB] bg-white px-2.5 py-2 text-xs font-medium text-[#172033] focus:border-[#1E3A9A] focus:outline-none disabled:bg-[#F2F7FF]"
                >
                  {cargoCategories.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-[#5B6B86]">
                    Length (mm)
                  </label>
                  <input
                    type="number"
                    min={30}
                    max={400}
                    disabled={!canConfigure}
                    value={packageConfig.cargoLengthMm}
                    onChange={(e) => updateField('cargoLengthMm', Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2 py-1.5 font-mono text-xs text-[#172033] focus:border-[#1E3A9A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#5B6B86]">Width (mm)</label>
                  <input
                    type="number"
                    min={30}
                    max={400}
                    disabled={!canConfigure}
                    value={packageConfig.cargoWidthMm}
                    onChange={(e) => updateField('cargoWidthMm', Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2 py-1.5 font-mono text-xs text-[#172033] focus:border-[#1E3A9A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#5B6B86]">
                    Height (mm)
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={300}
                    disabled={!canConfigure}
                    value={packageConfig.cargoHeightMm}
                    onChange={(e) => updateField('cargoHeightMm', Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2 py-1.5 font-mono text-xs text-[#172033] focus:border-[#1E3A9A] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between">
                  <span className="font-medium text-[#5B6B86]">Shell Wall Thickness</span>
                  <span className="font-mono font-semibold text-[#1E3A9A] tabular-nums">
                    {packageConfig.wallThicknessMm.toFixed(1)} mm
                  </span>
                </div>
                <input
                  type="range"
                  min={1.5}
                  max={16}
                  step={0.5}
                  disabled={!canConfigure}
                  value={packageConfig.wallThicknessMm}
                  onChange={(e) => updateField('wallThicknessMm', Number(e.target.value))}
                  className="lab-slider mt-1.5 w-full"
                />
              </div>

              <div>
                <div className="flex justify-between">
                  <span className="font-medium text-[#5B6B86]">Cellular Lattice Infill</span>
                  <span className="font-mono font-semibold text-[#1E3A9A] tabular-nums">
                    {Math.round(packageConfig.infillFraction * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={0.75}
                  step={0.02}
                  disabled={!canConfigure}
                  value={packageConfig.infillFraction}
                  onChange={(e) => updateField('infillFraction', Number(e.target.value))}
                  className="lab-slider mt-1.5 w-full"
                />
              </div>

              {/* Optional Functional Stack Toggles */}
              <div className="space-y-2 border-t border-[#E4EEFD] pt-3">
                <div className="font-semibold text-[#172033]">Functional Layer Stack</div>
                <label className="flex items-center justify-between gap-2 rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] px-3 py-2">
                  <span>45 µm Hydrophobic Wax Barrier</span>
                  <input
                    type="checkbox"
                    disabled={!canConfigure}
                    checked={packageConfig.includeMoistureBarrier}
                    onChange={(e) => updateField('includeMoistureBarrier', e.target.checked)}
                    className="accent-[#1E3A9A]"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] px-3 py-2">
                  <span>Transient Mg/SiO2 Sensor Trace</span>
                  <input
                    type="checkbox"
                    disabled={!canConfigure}
                    checked={packageConfig.includeTransientSensor}
                    onChange={(e) => updateField('includeTransientSensor', e.target.checked)}
                    className="accent-[#1E3A9A]"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] px-3 py-2">
                  <span>n-Eicosane PCM Thermal Buffer</span>
                  <input
                    type="checkbox"
                    disabled={!canConfigure}
                    checked={packageConfig.includeThermalBuffer}
                    onChange={(e) => updateField('includeThermalBuffer', e.target.checked)}
                    className="accent-[#1E3A9A]"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Transit Hazards & Environmental Boundary */}
          <div className="pz-card p-4">
            <h2 className="border-b border-[#E4EEFD] pb-2.5 text-xs font-bold text-[#172033] uppercase">
              Transit Hazards & Environmental Boundary
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-[#5B6B86]">
                  Drop Height (cm)
                </label>
                <input
                  type="number"
                  min={10}
                  max={250}
                  disabled={!canConfigure}
                  value={packageConfig.dropHeightCm}
                  onChange={(e) => updateField('dropHeightCm', Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2 py-1.5 font-mono text-xs text-[#172033] focus:border-[#1E3A9A] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#5B6B86]">
                  Stack Load (N)
                </label>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  disabled={!canConfigure}
                  value={packageConfig.compressionLoadN}
                  onChange={(e) => updateField('compressionLoadN', Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2 py-1.5 font-mono text-xs text-[#172033] focus:border-[#1E3A9A] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#5B6B86]">
                  Ambient Temp (°C)
                </label>
                <input
                  type="number"
                  min={-20}
                  max={85}
                  disabled={!canConfigure}
                  value={packageConfig.ambientTempC}
                  onChange={(e) => updateField('ambientTempC', Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2 py-1.5 font-mono text-xs text-[#172033] focus:border-[#1E3A9A] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#5B6B86]">
                  Humidity (% RH)
                </label>
                <input
                  type="number"
                  min={5}
                  max={100}
                  disabled={!canConfigure}
                  value={packageConfig.relativeHumidityPct}
                  onChange={(e) => updateField('relativeHumidityPct', Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2 py-1.5 font-mono text-xs text-[#172033] focus:border-[#1E3A9A] focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Inspection Panel: Component-Level Mass & Formation Accounting */}
      {formation && (
        <div className="pz-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4EEFD] pb-3">
            <div>
              <h2 className="font-display text-base font-bold text-[#172033]">
                Formation Engine Component Accounting ({formation.modelId})
              </h2>
              <p className="text-xs text-[#5B6B86]">
                Outer Envelope: {formation.outerLengthMm} × {formation.outerWidthMm} ×{' '}
                {formation.outerHeightMm} mm · Surface Area: {formation.surfaceAreaCm2} cm² (
                {formation.surfaceAreaM2} m²)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 font-mono text-xs tabular-nums">
              <span>
                Total Mass:{' '}
                <strong className="text-[#1E3A9A]">{formation.totalPackageMassG} g</strong> (±
                {formation.uncertaintyMassG} g)
              </span>
              <span>
                Formation Energy:{' '}
                <strong className="text-[#172033]">{formation.formationEnergyKJ} kJ</strong>
              </span>
              <span>
                Est. Cycle:{' '}
                <strong className="text-[#172033]">{formation.estimatedFormationMinutes} min</strong>
              </span>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#D8E6FB] text-[#5B6B86]">
                  <th className="py-2 pr-4 font-semibold">Component</th>
                  <th className="py-2 pr-4 font-semibold text-right">Volume (cm³)</th>
                  <th className="py-2 pr-4 font-semibold text-right">Mass (g)</th>
                  <th className="py-2 pr-4 font-semibold text-right">Mass (kg)</th>
                  <th className="py-2 font-semibold text-right">Share (%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4EEFD] font-mono tabular-nums">
                {formation.components.map((comp) => (
                  <tr key={comp.component}>
                    <td className="py-2 pr-4 font-sans font-medium text-[#172033]">
                      {comp.component}
                    </td>
                    <td className="py-2 pr-4 text-right text-[#5B6B86]">{comp.volumeCm3}</td>
                    <td className="py-2 pr-4 text-right font-semibold text-[#172033]">
                      {comp.massG}
                    </td>
                    <td className="py-2 pr-4 text-right text-[#5B6B86]">{comp.massKg}</td>
                    <td className="py-2 text-right font-semibold text-[#1E3A9A]">
                      {comp.massSharePct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {disclosureLevel !== 'STANDARD' && (
            <div className="mt-4 grid gap-3 border-t border-[#E4EEFD] pt-3 text-xs md:grid-cols-2">
              <div>
                <div className="font-semibold text-[#172033]">Intermediate Equations & SI Values</div>
                <div className="mt-1 space-y-1 font-mono text-[11px] text-[#5B6B86]">
                  {Object.entries(formation.intermediateValues).map(([k, v]) => (
                    <div key={k}>
                      <span className="text-[#172033]">{k}:</span> {v}
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <div className="font-semibold text-[#172033]">Formation Assumptions</div>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-[#5B6B86]">
                  {formation.assumptions.map((a, idx) => (
                    <li key={idx}>{a}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}
        </>
      )}
    </div>
  );
}
