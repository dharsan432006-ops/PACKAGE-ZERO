import { AlertTriangle, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';

export function ProtectionPage() {
  const {
    can,
    packageConfig,
    setPackageConfig,
    activeMaterial,
    protection,
    disclosureLevel,
  } = useWorkspace();

  const canConfigure = can('design:configure');

  const updateField = <K extends keyof typeof packageConfig>(
    key: K,
    value: (typeof packageConfig)[K]
  ) => {
    if (!canConfigure) return;
    setPackageConfig((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172033]">
            Adaptive Protection Mechanics & Sub-Models
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Reduced-order mechanical shock, Euler-Bernoulli lid deflection, thin-wall buckling,
            thermal capacitance, and moisture permeation analysis for {activeMaterial.name}.
          </p>
        </div>

        {protection && (
          <div
            className={`rounded border px-3 py-1.5 font-mono text-xs font-semibold ${
              protection.overallStatus === 'PASS_WITHIN_APPROXIMATION'
                ? 'border-emerald-200 bg-emerald-50 text-[#059669]'
                : protection.overallStatus === 'MARGINAL_RISK'
                  ? 'border-amber-200 bg-amber-50 text-[#D97706]'
                  : 'border-red-200 bg-red-50 text-[#DC2626]'
            }`}
          >
            {protection.overallStatus.replace(/_/g, ' ')}
          </div>
        )}
      </div>

      {/* Model Approximation Disclaimer */}
      {protection && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-[#172033]">
          <strong className="font-semibold text-[#D97706]">Approximation Scope:</strong>{' '}
          {protection.modelDisclaimer}
        </div>
      )}

      {/* Hazard & Boundary Sliders */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
          <h2 className="font-display text-sm font-bold text-[#172033] uppercase">
            Mechanical & Environmental Boundary Conditions
          </h2>
          {!canConfigure && (
            <span className="flex items-center gap-1 text-xs text-[#D97706]">
              <Lock className="h-3.5 w-3.5" /> Read-only for active role
            </span>
          )}
        </div>

        <div className="mt-4 grid gap-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Drop Height</span>
              <span className="font-mono font-semibold text-[#0891B2]">
                {packageConfig.dropHeightCm} cm
              </span>
            </div>
            <input
              type="range"
              min={15}
              max={240}
              step={5}
              disabled={!canConfigure}
              value={packageConfig.dropHeightCm}
              onChange={(e) => updateField('dropHeightCm', Number(e.target.value))}
              className="lab-slider mt-2 w-full"
            />
          </div>

          <div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Stack Compression Load</span>
              <span className="font-mono font-semibold text-[#0891B2]">
                {packageConfig.compressionLoadN} N
              </span>
            </div>
            <input
              type="range"
              min={50}
              max={2500}
              step={25}
              disabled={!canConfigure}
              value={packageConfig.compressionLoadN}
              onChange={(e) => updateField('compressionLoadN', Number(e.target.value))}
              className="lab-slider mt-2 w-full"
            />
          </div>

          <div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Ambient Temperature</span>
              <span className="font-mono font-semibold text-[#0891B2]">
                {packageConfig.ambientTempC} °C
              </span>
            </div>
            <input
              type="range"
              min={-10}
              max={75}
              step={1}
              disabled={!canConfigure}
              value={packageConfig.ambientTempC}
              onChange={(e) => updateField('ambientTempC', Number(e.target.value))}
              className="lab-slider mt-2 w-full"
            />
          </div>

          <div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Relative Humidity</span>
              <span className="font-mono font-semibold text-[#0891B2]">
                {packageConfig.relativeHumidityPct}% RH
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={98}
              step={2}
              disabled={!canConfigure}
              value={packageConfig.relativeHumidityPct}
              onChange={(e) => updateField('relativeHumidityPct', Number(e.target.value))}
              className="lab-slider mt-2 w-full"
            />
          </div>
        </div>
      </div>

      {/* Primary KPI Grid */}
      {protection && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              {
                label: 'Impact Deceleration',
                value: `${protection.estimatedPeakG} G`,
                limit: `Max ${protection.thresholds.maxPeakG} G`,
                pass: protection.impactPass,
              },
              {
                label: 'Buckling Safety Factor',
                value: `${protection.compressionSafetyFactor}x`,
                limit: `Crit ${protection.bucklingCriticalLoadN} N`,
                pass: protection.compressionPass,
              },
              {
                label: 'Euler-Bernoulli Lid δ',
                value: `${protection.eulerBeamMaxDeflectionMm} mm`,
                limit: `Wall ${packageConfig.wallThicknessMm} mm`,
                pass: protection.eulerBeamMaxDeflectionMm < packageConfig.wallThicknessMm * 0.5,
              },
              {
                label: 'Internal Peak Temp',
                value: `${protection.estimatedPeakInternalTempC} °C`,
                limit: `Lag τ ${protection.thermalLagHours} h`,
                pass: protection.thermalPass,
              },
              {
                label: 'Moisture Ingress',
                value: `${protection.moistureIngressPct}%`,
                limit: `Max ${protection.thresholds.maxMoistureIngressPct}%`,
                pass: protection.moisturePass,
              },
            ].map((card) => (
              <div key={card.label} className="rounded-lg border border-[#E2E8F0] bg-white p-4">
                <div className="flex items-center justify-between text-xs text-[#64748B]">
                  <span>{card.label}</span>
                  {card.pass ? (
                    <CheckCircle2 className="h-4 w-4 text-[#059669]" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-[#DC2626]" />
                  )}
                </div>
                <div className="mt-1 font-mono text-xl font-bold text-[#172033] tabular-nums">
                  {card.value}
                </div>
                <div className="mt-1 font-mono text-[11px] text-[#64748B]">{card.limit}</div>
              </div>
            ))}
          </div>

          {/* Sub-Model Equation & Validity Transparency Cards */}
          <div className="grid gap-4 lg:grid-cols-2">
            {protection.subModels.map((sub) => (
              <div key={sub.id} className="rounded-lg border border-[#E2E8F0] bg-white p-5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-[#0891B2]">{sub.id}</span>
                  <span className="font-mono text-[11px] text-[#64748B]">Units: {sub.units}</span>
                </div>
                <h3 className="mt-1 font-display text-base font-bold text-[#172033]">
                  <ShieldCheck className="mr-1.5 inline h-4 w-4 text-[#0891B2]" />
                  {sub.name}
                </h3>

                <div className="mt-3 rounded border border-[#E2E8F0] bg-[#F7F9FC] p-2.5 font-mono text-[11px] text-[#172033]">
                  {sub.equation}
                </div>

                <div className="mt-3 space-y-1 text-[#64748B]">
                  <div>
                    <strong className="text-[#172033]">Inputs:</strong> {sub.inputsSummary}
                  </div>
                  <div>
                    <strong className="text-[#172033]">Output:</strong> {sub.outputSummary}
                  </div>
                  <div>
                    <strong className="text-[#172033]">Validity Domain:</strong> {sub.validityRange}
                  </div>
                </div>

                {disclosureLevel !== 'STANDARD' && (
                  <div className="mt-3 grid gap-3 border-t border-[#E2E8F0] pt-3 sm:grid-cols-2">
                    <div>
                      <div className="font-semibold text-[#172033]">Assumptions</div>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-[#64748B]">
                        {sub.assumptions.map((a, i) => (
                          <li key={i}>{a}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <div className="font-semibold text-[#D97706]">Limitations</div>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-[#64748B]">
                        {sub.limitations.map((l, i) => (
                          <li key={i}>{l}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
