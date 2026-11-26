import { AlertTriangle, FlaskConical, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useWorkspace } from '../context/WorkspaceContext';
import type { MaterialCandidate, TerminationPathwayResult } from '../shared/types';

export function ZeroingPage() {
  const { apiFetch, activeMaterial, materials, formation, packageConfig } = useWorkspace();

  const [materialId, setMaterialId] = useState(activeMaterial.id);
  const [initialMassG, setInitialMassG] = useState<number>(formation?.totalPackageMassG || 120);
  const [terminationTempC, setTerminationTempC] = useState(60);
  const [durationMin, setDurationMin] = useState(60);
  const [aqueousPh, setAqueousPh] = useState(packageConfig.aqueousPh ?? 7.0);
  const [oxygenAvailability, setOxygenAvailability] = useState<
    'AMBIENT_AEROBIC' | 'REDUCED_OXYGEN' | 'SEALED_CHAMBER'
  >(packageConfig.oxygenAvailability ?? 'AMBIENT_AEROBIC');
  const [soilExposureActive, setSoilExposureActive] = useState(
    packageConfig.soilExposureActive ?? false
  );

  const [evaluatedMaterial, setEvaluatedMaterial] = useState<MaterialCandidate>(activeMaterial);
  const [pathways, setPathways] = useState<TerminationPathwayResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (formation?.totalPackageMassG) {
      setInitialMassG(formation.totalPackageMassG);
    }
  }, [formation?.totalPackageMassG]);

  const evaluatePathways = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{
        material: MaterialCandidate;
        pathways: TerminationPathwayResult[];
      }>('/api/engines/zeroing', {
        method: 'POST',
        body: JSON.stringify({
          initialMassG,
          materialId,
          terminationTempC,
          durationMin,
          seed: 42026,
          envBoundary: {
            aqueousPh,
            oxygenAvailability,
            soilExposureActive,
          },
        }),
      });
      setEvaluatedMaterial(data.material);
      setPathways(data.pathways);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to evaluate termination pathways.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    evaluatePathways();
  }, [materialId, terminationTempC, durationMin, aqueousPh, oxygenAvailability, soilExposureActive]);

  const chartData = pathways.map((p) => ({
    name: p.label.split(' ')[0] + ' ' + (p.label.split(' ')[1] || ''),
    recoveredG: p.estimatedRecoveredMassG,
    remainingG: p.estimatedRemainingMassG,
    effluentG: p.estimatedDissolvedOrEffluentG,
  }));

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172033]">
            Controlled Zeroing & Transformation Pathway Comparator
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Theoretical Arrhenius kinetic comparison across physical disassembly, depolymerization,
            chemical neutralization, recovery, electronic deactivation, and data erasure.
          </p>
        </div>

        <button
          type="button"
          onClick={evaluatePathways}
          disabled={loading}
          className="flex items-center gap-1.5 rounded bg-[#0891B2] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0E7490] whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Recompute Pathways
        </button>
      </div>

      {/* Theoretical Scope Notice */}
      <div className="rounded-lg border border-cyan-200 bg-cyan-50/60 px-4 py-3 text-xs text-[#172033]">
        <strong className="font-semibold text-[#0891B2]">Computational Modeling Only:</strong>{' '}
        This module compares modeled transformation kinetics, mass partitioning, and containment
        requirements. It does not provide operational chemical-processing recipes or hazardous
        handling instructions.
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-[#DC2626]">
          {error}
        </div>
      )}

      {/* Boundary & Parameter Controls */}
      <div className="grid gap-4 rounded-lg border border-[#E2E8F0] bg-white p-4 text-xs sm:grid-cols-2 lg:grid-cols-6">
        <div className="lg:col-span-2">
          <label className="block font-medium text-[#64748B]">Polymer Candidate</label>
          <select
            value={materialId}
            onChange={(e) => setMaterialId(e.target.value)}
            className="mt-1 w-full rounded border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs"
          >
            {materials.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-medium text-[#64748B]">Initial Mass m₀ (g)</label>
          <input
            type="number"
            min={1}
            max={50000}
            value={initialMassG}
            onChange={(e) => setInitialMassG(Number(e.target.value))}
            className="mt-1 w-full rounded border border-[#E2E8F0] px-2.5 py-1.5 font-mono"
          />
        </div>

        <div>
          <label className="block font-medium text-[#64748B]">Process Temp (°C)</label>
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
          <label className="block font-medium text-[#64748B]">Window (min)</label>
          <input
            type="number"
            min={5}
            max={480}
            value={durationMin}
            onChange={(e) => setDurationMin(Number(e.target.value))}
            className="mt-1 w-full rounded border border-[#E2E8F0] px-2.5 py-1.5 font-mono"
          />
        </div>

        <div>
          <label className="block font-medium text-[#64748B]">pH / Oxygen Boundary</label>
          <div className="mt-1 flex items-center gap-1.5">
            <input
              type="number"
              min={2}
              max={12}
              step={0.5}
              value={aqueousPh}
              onChange={(e) => setAqueousPh(Number(e.target.value))}
              className="w-14 rounded border border-[#E2E8F0] px-2 py-1.5 font-mono"
            />
            <select
              value={oxygenAvailability}
              onChange={(e) =>
                setOxygenAvailability(
                  e.target.value as 'AMBIENT_AEROBIC' | 'REDUCED_OXYGEN' | 'SEALED_CHAMBER'
                )
              }
              className="min-w-0 flex-1 rounded border border-[#E2E8F0] bg-white px-2 py-1.5 text-[11px]"
            >
              <option value="AMBIENT_AEROBIC">Aerobic</option>
              <option value="REDUCED_OXYGEN">Low O₂</option>
              <option value="SEALED_CHAMBER">Sealed</option>
            </select>
          </div>
          <label className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#64748B]">
            <input
              type="checkbox"
              checked={soilExposureActive}
              onChange={(e) => setSoilExposureActive(e.target.checked)}
              className="accent-[#0891B2]"
            />
            Simulate soil microbial exposure
          </label>
        </div>
      </div>

      {/* Mass Partitioning Chart */}
      {pathways.length > 0 && (
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
          <h2 className="font-display text-base font-bold text-[#172033]">
            Mass Partitioning Across Modeled Pathways ({evaluatedMaterial.name})
          </h2>
          <p className="text-xs text-[#64748B]">
            Recovered feedstock + remaining solid + dissolved/effluent fraction = initial mass (
            {initialMassG} g).
          </p>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 10 }} />
                <YAxis unit=" g" tick={{ fill: '#64748B', fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="recoveredG" name="Recovered Mass (g)" stackId="a" fill="#059669" />
                <Bar dataKey="effluentG" name="Dissolved / Effluent (g)" stackId="a" fill="#0891B2" />
                <Bar dataKey="remainingG" name="Remaining Solid (g)" stackId="a" fill="#D97706" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Pathway Cards */}
      <div className="grid gap-4 lg:grid-cols-2">
        {pathways.map((p) => (
          <div key={p.pathwayId} className="rounded-lg border border-[#E2E8F0] bg-white p-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-4 w-4 text-[#0891B2]" />
                <span className="font-mono text-[11px] font-semibold text-[#0891B2]">
                  {p.classification.replace(/_/g, ' ')}
                </span>
              </div>
              <span
                className={`font-mono text-[11px] font-semibold ${
                  p.feasibleForMaterial ? 'text-[#059669]' : 'text-[#94A3B8]'
                }`}
              >
                {p.feasibleForMaterial ? 'SUPPORTED BY MATERIAL' : 'NOT PRIMARY MECHANISM'}
              </span>
            </div>

            <h3 className="mt-1.5 font-display text-base font-bold text-[#172033]">{p.label}</h3>
            <p className="mt-1 text-[#64748B]">{p.mechanismSummary}</p>

            <div className="mt-3 grid grid-cols-3 gap-2 font-mono tabular-nums">
              <div className="rounded border border-[#E2E8F0] bg-[#F7F9FC] p-2">
                <div className="font-sans text-[10px] text-[#64748B]">Recovered</div>
                <div className="font-bold text-[#059669]">
                  {p.estimatedRecoveredMassG} g ({p.recoveryEfficiencyPct}%)
                </div>
              </div>
              <div className="rounded border border-[#E2E8F0] bg-[#F7F9FC] p-2">
                <div className="font-sans text-[10px] text-[#64748B]">Solid Residual</div>
                <div className="font-bold text-[#D97706]">
                  {p.estimatedRemainingMassG} g (±{p.uncertainty95PctG})
                </div>
              </div>
              <div className="rounded border border-[#E2E8F0] bg-[#F7F9FC] p-2">
                <div className="font-sans text-[10px] text-[#64748B]">Dissolved / Effluent</div>
                <div className="font-bold text-[#172033]">{p.estimatedDissolvedOrEffluentG} g</div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2.5 font-mono text-[11px] text-[#64748B] tabular-nums">
              <span>k_eff = {p.kEffectivePerMin} min⁻¹</span>
              <span>t95 = {p.processingTimeMin} min</span>
              <span>Energy = {p.energyConsumptionKJ} kJ</span>
            </div>

            <div
              className={`mt-2.5 flex items-start gap-2 rounded border p-2.5 text-[11px] ${
                p.releaseRiskLevel === 'REQUIRES_CONTAINMENT'
                  ? 'border-red-200 bg-red-50 text-[#DC2626]'
                  : p.releaseRiskLevel === 'MODERATE'
                    ? 'border-amber-200 bg-amber-50 text-[#D97706]'
                    : 'border-emerald-200 bg-emerald-50 text-[#059669]'
              }`}
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                <strong>{p.releaseRiskLevel.replace(/_/g, ' ')}:</strong>{' '}
                {p.environmentalReleaseNotes}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
