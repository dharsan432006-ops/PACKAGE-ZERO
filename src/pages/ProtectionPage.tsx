import { AlertTriangle, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { useMemo } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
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

  // Consistent reduced-order drop-height sweep curve anchored at active engine output
  const dropCurveData = useMemo(() => {
    if (!protection) return [];
    const baseHeight = Math.max(10, packageConfig.dropHeightCm);
    const baseG = protection.estimatedPeakG;
    return [15, 30, 45, 60, 90, 120, 150, 180, 210, 240].map((cm) => {
      const scaledG =
        baseG <= 6.1 && cm <= baseHeight
          ? 6
          : Math.max(6, Math.round(baseG * (cm / baseHeight) * 10) / 10);
      return {
        dropHeightCm: cm,
        estimatedPeakG: scaledG,
        limitG: protection.thresholds.maxPeakG,
      };
    });
  }, [protection, packageConfig.dropHeightCm]);

  // Consistent 1D lumped thermal capacitance transient profile
  const thermalCurveData = useMemo(() => {
    if (!protection) return [];
    const tau = Math.max(0.25, protection.thermalLagHours * 2.5);
    const startTemp = 20;
    return [4, 12, 24, 36, 48, 72, 96, 120, 144, 168].map((hr) => {
      const f = 1 - Math.exp(-hr / tau);
      const internalTemp =
        Math.round((startTemp + (packageConfig.ambientTempC - startTemp) * f) * 10) / 10;
      return {
        hours: hr,
        internalTempC: internalTemp,
        maxLimitC: protection.thresholds.maxInternalTempC,
      };
    });
  }, [protection, packageConfig.ambientTempC]);

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#D8E6FB] pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172033]">
            Adaptive Protection Mechanics & Sub-Models
          </h1>
          <p className="mt-1 text-sm text-[#5B6B86]">
            Reduced-order mechanical shock, Euler-Bernoulli lid deflection, thin-wall buckling,
            thermal capacitance, and moisture permeation analysis for {activeMaterial.name}.
          </p>
        </div>

        {protection && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-xl border border-[#D8E6FB] bg-[#F2F7FF] px-3 py-1.5 font-mono text-[11px] font-semibold text-[#1E3A9A]">
              {protection.epistemicMaturity.replace(/_/g, ' ')}
            </span>
            <div
              className={`rounded-xl border px-3.5 py-1.5 font-mono text-xs font-semibold ${
                protection.overallStatus === 'PASS_WITHIN_APPROXIMATION'
                  ? 'border-emerald-200 bg-emerald-50 text-[#059669]'
                  : protection.overallStatus === 'MARGINAL_RISK'
                    ? 'border-amber-200 bg-amber-50 text-[#B45309]'
                    : 'border-red-200 bg-red-50 text-[#DC2626]'
              }`}
            >
              {protection.overallStatus.replace(/_/g, ' ')}
            </div>
          </div>
        )}
      </div>

      {/* Model Approximation & Incomplete Data Disclaimers */}
      {protection && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-[#172033]">
            <strong className="font-semibold text-[#B45309]">Approximation Scope:</strong>{' '}
            {protection.modelDisclaimer}
          </div>
          {(protection.incompleteDataWarning || protection.unknownPropertyFlags.length > 0) && (
            <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#172033]">
              <strong className="font-semibold text-[#DC2626]">
                Missing / Placeholder Material Properties Detected:
              </strong>{' '}
              {protection.incompleteDataWarning ||
                `Placeholder values applied for: ${protection.unknownPropertyFlags.join(', ')}.`}
            </div>
          )}
        </div>
      )}

      {/* Hazard & Boundary Sliders */}
      <div className="pz-card p-5">
        <div className="flex items-center justify-between border-b border-[#E4EEFD] pb-3">
          <h2 className="font-display text-sm font-bold text-[#172033] uppercase">
            Mechanical & Environmental Boundary Conditions
          </h2>
          {!canConfigure && (
            <span className="flex items-center gap-1 text-xs text-[#D97706]">
              <Lock className="h-3.5 w-3.5" /> Read-only for active role
            </span>
          )}
        </div>

        <div className="mt-4 grid gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <div className="flex justify-between">
              <span className="text-[#5B6B86]">Drop Height</span>
              <span className="font-mono font-semibold text-[#1E3A9A]">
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
              <span className="text-[#5B6B86]">Stack Compression Load</span>
              <span className="font-mono font-semibold text-[#1E3A9A]">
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
              <span className="text-[#5B6B86]">Ambient Temperature</span>
              <span className="font-mono font-semibold text-[#1E3A9A]">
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
              <span className="text-[#5B6B86]">Relative Humidity</span>
              <span className="font-mono font-semibold text-[#1E3A9A]">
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

          <div>
            <div className="flex justify-between">
              <span className="text-[#5B6B86]">Transit Exposure Duration</span>
              <span className="font-mono font-semibold text-[#1E3A9A]">
                {packageConfig.transitDurationHours} h
              </span>
            </div>
            <input
              type="range"
              min={4}
              max={240}
              step={4}
              disabled={!canConfigure}
              value={packageConfig.transitDurationHours}
              onChange={(e) => updateField('transitDurationHours', Number(e.target.value))}
              className="lab-slider mt-2 w-full"
            />
          </div>

          <div>
            <div className="flex justify-between">
              <span className="text-[#5B6B86]">Direct Water Splash Events</span>
              <span className="font-mono font-semibold text-[#1E3A9A]">
                {packageConfig.waterExposureEvents} event(s)
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              step={1}
              disabled={!canConfigure}
              value={packageConfig.waterExposureEvents}
              onChange={(e) => updateField('waterExposureEvents', Number(e.target.value))}
              className="lab-slider mt-2 w-full"
            />
          </div>
        </div>
      </div>

      {/* Primary 6-Card KPI Grid */}
      {protection && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {[
              {
                label: 'Impact Deceleration',
                value: `${protection.estimatedPeakG} G`,
                limit: `Max ${protection.thresholds.maxPeakG} G · CI [${protection.uncertaintyBounds.estimatedPeakGRange[0]}, ${protection.uncertaintyBounds.estimatedPeakGRange[1]}]`,
                pass: protection.impactPass,
              },
              {
                label: 'Buckling Safety Factor',
                value: `${protection.compressionSafetyFactor}x`,
                limit: `Crit ${protection.bucklingCriticalLoadN} N [${protection.uncertaintyBounds.bucklingLoadRangeN[0]}–${protection.uncertaintyBounds.bucklingLoadRangeN[1]}]`,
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
                limit: `Lag τ ${protection.thermalLagHours} h (Lim ${protection.thresholds.maxInternalTempC} °C)`,
                pass: protection.thermalPass,
              },
              {
                label: 'Moisture Ingress',
                value: `${protection.moistureIngressPct}%`,
                limit: `Max ${protection.thresholds.maxMoistureIngressPct}% · CI [${protection.uncertaintyBounds.moistureIngressRangePct[0]}, ${protection.uncertaintyBounds.moistureIngressRangePct[1]}]`,
                pass: protection.moisturePass,
              },
              {
                label: 'Vibration Transmiss.',
                value: `${protection.vibrationTransmissibility}x`,
                limit: `Integrity ${protection.overallStructuralIntegrityPct}%`,
                pass: protection.vibrationTransmissibility <= 1.25,
              },
            ].map((card) => (
              <div key={card.label} className="pz-card p-4">
                <div className="flex items-center justify-between text-xs text-[#5B6B86]">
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
                <div className="mt-1 font-mono text-[10px] leading-snug text-[#5B6B86]">
                  {card.limit}
                </div>
              </div>
            ))}
          </div>

          {/* Parametric Sensitivity Curves */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="pz-card min-w-0 p-5">
              <h3 className="font-display text-base font-bold text-[#172033]">
                Impact Peak Deceleration vs. Drop Height
              </h3>
              <p className="text-xs text-[#5B6B86]">
                Work-energy shock scaling against {packageConfig.cargoCategory.replace(/_/g, ' ')}{' '}
                limit ({protection.thresholds.maxPeakG} G).
              </p>
              <div className="mt-3 h-56 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={dropCurveData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E4EEFD" />
                    <XAxis dataKey="dropHeightCm" unit=" cm" tick={{ fill: '#5B6B86', fontSize: 10 }} />
                    <YAxis unit=" G" tick={{ fill: '#5B6B86', fontSize: 10 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <ReferenceLine
                      y={protection.thresholds.maxPeakG}
                      stroke="#DC2626"
                      strokeDasharray="4 4"
                      label={{ value: 'Max G Limit', fill: '#DC2626', fontSize: 10 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="estimatedPeakG"
                      name="Estimated Peak G"
                      stroke="#1E3A9A"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="pz-card min-w-0 p-5">
              <h3 className="font-display text-base font-bold text-[#172033]">
                1D Lumped Thermal Capacitance Transient Profile
              </h3>
              <p className="text-xs text-[#5B6B86]">
                Internal cargo temperature approach toward {packageConfig.ambientTempC} °C ambient
                (τ = {protection.thermalLagHours} h).
              </p>
              <div className="mt-3 h-56 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={thermalCurveData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E4EEFD" />
                    <XAxis dataKey="hours" unit=" h" tick={{ fill: '#5B6B86', fontSize: 10 }} />
                    <YAxis unit=" °C" tick={{ fill: '#5B6B86', fontSize: 10 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <ReferenceLine
                      y={protection.thresholds.maxInternalTempC}
                      stroke="#F59E0B"
                      strokeDasharray="4 4"
                      label={{ value: 'Max Cargo Temp', fill: '#D97706', fontSize: 10 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="internalTempC"
                      name="Est. Internal Temp (°C)"
                      stroke="#059669"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Sub-Model Equation & Validity Transparency Cards */}
          <div className="grid gap-4 lg:grid-cols-2">
            {protection.subModels.map((sub) => (
              <div key={sub.id} className="pz-card p-5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-[#1E3A9A]">{sub.id}</span>
                  <span className="font-mono text-[11px] text-[#5B6B86]">Units: {sub.units}</span>
                </div>
                <h3 className="mt-1 font-display text-base font-bold text-[#172033]">
                  <ShieldCheck className="mr-1.5 inline h-4 w-4 text-[#1E3A9A]" />
                  {sub.name}
                </h3>

                <div className="mt-3 rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] p-3 font-mono text-[11px] text-[#172033]">
                  {sub.equation}
                </div>

                <div className="mt-3 space-y-1 text-[#5B6B86]">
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
                  <div className="mt-3 grid gap-3 border-t border-[#E4EEFD] pt-3 sm:grid-cols-2">
                    <div>
                      <div className="font-semibold text-[#172033]">Assumptions</div>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-[#5B6B86]">
                        {sub.assumptions.map((a, i) => (
                          <li key={i}>{a}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <div className="font-semibold text-[#D97706]">Limitations</div>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-[#5B6B86]">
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

