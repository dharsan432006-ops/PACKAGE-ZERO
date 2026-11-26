import { Eye, EyeOff, Layers, Lock } from 'lucide-react';
import { useState } from 'react';
import {
  DEFAULT_VISIBLE_PARTS,
  PackageViewport3D,
  type ViewportComponentKey,
} from '../components/PackageViewport3D';
import { useWorkspace } from '../context/WorkspaceContext';
import type { CargoCategory } from '../shared/types';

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
    materials,
    packageConfig,
    setPackageConfig,
    activeMaterial,
    formation,
    protection,
    designError,
    disclosureLevel,
    navigate,
  } = useWorkspace();

  const [visibleParts, setVisibleParts] = useState<Record<ViewportComponentKey, boolean>>(
    DEFAULT_VISIBLE_PARTS
  );
  const [selectedPart, setSelectedPart] = useState<ViewportComponentKey | null>('shell');

  const canConfigure = can('design:configure');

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

  return (
    <div className="mx-auto max-w-[1480px] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172033]">
            3D Parametric Package Designer
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Real-time Formation & Protection engine feedback coupled with an interactive Three.js
            structural assembly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!canConfigure && (
            <div className="flex items-center gap-1.5 rounded border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-[#D97706]">
              <Lock className="h-3.5 w-3.5" />
              Read-Only Mode (Role lacks design:configure)
            </div>
          )}
          <button
            type="button"
            onClick={() => navigate('/simulator')}
            className="rounded border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#172033] hover:border-[#0891B2] hover:text-[#0891B2] whitespace-nowrap shrink-0"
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

      {/* 3-Column CAD Workspace: Component Tree | Large 3D Viewport | Properties Inspector */}
      <div className="grid gap-5 xl:grid-cols-12">
        {/* Left Panel: Component Tree */}
        <div className="space-y-4 xl:col-span-3">
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#172033] uppercase">
                <Layers className="h-3.5 w-3.5 text-[#0891B2]" />
                Component Tree
              </div>
              <button
                type="button"
                onClick={() => setVisibleParts(DEFAULT_VISIBLE_PARTS)}
                className="text-[11px] font-medium text-[#0891B2] hover:underline"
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
                    className={`flex items-center justify-between gap-2 rounded border px-2.5 py-2 text-xs transition-colors ${
                      !enabled
                        ? 'border-[#E2E8F0] bg-[#F7F9FC] opacity-50'
                        : isSelected
                          ? 'border-[#0891B2] bg-cyan-50/70'
                          : 'border-[#E2E8F0] bg-white hover:border-slate-300'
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
                      className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#172033] disabled:opacity-40"
                    >
                      {isVisible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                );
              })}
            </div>

            {selectedMeta && (
              <div className="mt-4 rounded border border-[#E2E8F0] bg-[#F7F9FC] p-3 text-xs">
                <div className="font-semibold text-[#172033]">Selected: {selectedMeta.label}</div>
                {selectedPart === 'cargo' ? (
                  <div className="mt-1 font-mono text-[11px] text-[#64748B] tabular-nums">
                    Envelope: {packageConfig.cargoLengthMm} × {packageConfig.cargoWidthMm} ×{' '}
                    {packageConfig.cargoHeightMm} mm ({packageConfig.cargoMassG} g)
                  </div>
                ) : selectedBreakdown ? (
                  <div className="mt-1 font-mono text-[11px] text-[#64748B] tabular-nums">
                    Mass: {selectedBreakdown.massG} g · Volume: {selectedBreakdown.volumeCm3} cm³ (
                    {selectedBreakdown.massSharePct}%)
                  </div>
                ) : (
                  <div className="mt-1 text-[11px] text-[#64748B]">
                    Click any mesh in the 3D scene to inspect or isolate layers.
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Protection Quick Summary */}
          {protection && (
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4 text-xs">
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
                  <span className="text-[#64748B]">Impact Peak</span>
                  <span className={protection.impactPass ? 'text-[#059669]' : 'text-[#DC2626]'}>
                    {protection.estimatedPeakG} G / {protection.thresholds.maxPeakG} G
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Compression SF</span>
                  <span className={protection.compressionPass ? 'text-[#059669]' : 'text-[#DC2626]'}>
                    {protection.compressionSafetyFactor}x / min{' '}
                    {protection.thresholds.minCompressionSafetyFactor}x
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Lid Deflection</span>
                  <span className="text-[#172033]">{protection.eulerBeamMaxDeflectionMm} mm</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Thermal Lag τ</span>
                  <span className="text-[#172033]">{protection.thermalLagHours} h</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Moisture Ingress</span>
                  <span className={protection.moisturePass ? 'text-[#059669]' : 'text-[#DC2626]'}>
                    {protection.moistureIngressPct}%
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Center Panel: 3D Viewport */}
        <div className="min-h-[540px] xl:col-span-5">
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
        <div className="space-y-4 xl:col-span-4">
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
            <h2 className="border-b border-[#E2E8F0] pb-2.5 text-xs font-bold text-[#172033] uppercase">
              Material & Geometry Parameters
            </h2>

            <div className="mt-3 space-y-3.5 text-xs">
              <div>
                <label className="block font-medium text-[#64748B]">Primary Polymer Matrix</label>
                <select
                  disabled={!canConfigure}
                  value={packageConfig.materialId}
                  onChange={(e) => updateField('materialId', e.target.value)}
                  className="mt-1 w-full rounded border border-[#E2E8F0] bg-white px-2.5 py-2 text-xs font-medium text-[#172033] focus:border-[#0891B2] focus:outline-none disabled:bg-[#F1F5F9]"
                >
                  {materials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} (ρ {m.densityGPerCm3} g/cm³)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-[#64748B]">Cargo Protection Profile</label>
                <select
                  disabled={!canConfigure}
                  value={packageConfig.cargoCategory}
                  onChange={(e) => updateField('cargoCategory', e.target.value as CargoCategory)}
                  className="mt-1 w-full rounded border border-[#E2E8F0] bg-white px-2.5 py-2 text-xs font-medium text-[#172033] focus:border-[#0891B2] focus:outline-none disabled:bg-[#F1F5F9]"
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
                  <label className="block text-[11px] font-medium text-[#64748B]">
                    Length (mm)
                  </label>
                  <input
                    type="number"
                    min={30}
                    max={400}
                    disabled={!canConfigure}
                    value={packageConfig.cargoLengthMm}
                    onChange={(e) => updateField('cargoLengthMm', Number(e.target.value))}
                    className="mt-1 w-full rounded border border-[#E2E8F0] px-2 py-1.5 font-mono text-xs text-[#172033] focus:border-[#0891B2] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#64748B]">Width (mm)</label>
                  <input
                    type="number"
                    min={30}
                    max={400}
                    disabled={!canConfigure}
                    value={packageConfig.cargoWidthMm}
                    onChange={(e) => updateField('cargoWidthMm', Number(e.target.value))}
                    className="mt-1 w-full rounded border border-[#E2E8F0] px-2 py-1.5 font-mono text-xs text-[#172033] focus:border-[#0891B2] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#64748B]">
                    Height (mm)
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={300}
                    disabled={!canConfigure}
                    value={packageConfig.cargoHeightMm}
                    onChange={(e) => updateField('cargoHeightMm', Number(e.target.value))}
                    className="mt-1 w-full rounded border border-[#E2E8F0] px-2 py-1.5 font-mono text-xs text-[#172033] focus:border-[#0891B2] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between">
                  <span className="font-medium text-[#64748B]">Shell Wall Thickness</span>
                  <span className="font-mono font-semibold text-[#0891B2] tabular-nums">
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
                  <span className="font-medium text-[#64748B]">Cellular Lattice Infill</span>
                  <span className="font-mono font-semibold text-[#0891B2] tabular-nums">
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
              <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
                <div className="font-semibold text-[#172033]">Functional Layer Stack</div>
                <label className="flex items-center justify-between gap-2 rounded border border-[#E2E8F0] bg-[#F7F9FC] px-2.5 py-2">
                  <span>45 µm Hydrophobic Wax Barrier</span>
                  <input
                    type="checkbox"
                    disabled={!canConfigure}
                    checked={packageConfig.includeMoistureBarrier}
                    onChange={(e) => updateField('includeMoistureBarrier', e.target.checked)}
                    className="accent-[#0891B2]"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 rounded border border-[#E2E8F0] bg-[#F7F9FC] px-2.5 py-2">
                  <span>Transient Mg/SiO2 Sensor Trace</span>
                  <input
                    type="checkbox"
                    disabled={!canConfigure}
                    checked={packageConfig.includeTransientSensor}
                    onChange={(e) => updateField('includeTransientSensor', e.target.checked)}
                    className="accent-[#0891B2]"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 rounded border border-[#E2E8F0] bg-[#F7F9FC] px-2.5 py-2">
                  <span>n-Eicosane PCM Thermal Buffer</span>
                  <input
                    type="checkbox"
                    disabled={!canConfigure}
                    checked={packageConfig.includeThermalBuffer}
                    onChange={(e) => updateField('includeThermalBuffer', e.target.checked)}
                    className="accent-[#0891B2]"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Transit Hazards & Environmental Boundary */}
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
            <h2 className="border-b border-[#E2E8F0] pb-2.5 text-xs font-bold text-[#172033] uppercase">
              Transit Hazards & Environmental Boundary
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-[#64748B]">
                  Drop Height (cm)
                </label>
                <input
                  type="number"
                  min={10}
                  max={250}
                  disabled={!canConfigure}
                  value={packageConfig.dropHeightCm}
                  onChange={(e) => updateField('dropHeightCm', Number(e.target.value))}
                  className="mt-1 w-full rounded border border-[#E2E8F0] px-2 py-1.5 font-mono text-xs text-[#172033]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#64748B]">
                  Stack Load (N)
                </label>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  disabled={!canConfigure}
                  value={packageConfig.compressionLoadN}
                  onChange={(e) => updateField('compressionLoadN', Number(e.target.value))}
                  className="mt-1 w-full rounded border border-[#E2E8F0] px-2 py-1.5 font-mono text-xs text-[#172033]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#64748B]">
                  Ambient Temp (°C)
                </label>
                <input
                  type="number"
                  min={-20}
                  max={85}
                  disabled={!canConfigure}
                  value={packageConfig.ambientTempC}
                  onChange={(e) => updateField('ambientTempC', Number(e.target.value))}
                  className="mt-1 w-full rounded border border-[#E2E8F0] px-2 py-1.5 font-mono text-xs text-[#172033]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#64748B]">
                  Humidity (% RH)
                </label>
                <input
                  type="number"
                  min={5}
                  max={100}
                  disabled={!canConfigure}
                  value={packageConfig.relativeHumidityPct}
                  onChange={(e) => updateField('relativeHumidityPct', Number(e.target.value))}
                  className="mt-1 w-full rounded border border-[#E2E8F0] px-2 py-1.5 font-mono text-xs text-[#172033]"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Inspection Panel: Component-Level Mass & Formation Accounting */}
      {formation && (
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-3">
            <div>
              <h2 className="font-display text-base font-bold text-[#172033]">
                Formation Engine Component Accounting ({formation.modelId})
              </h2>
              <p className="text-xs text-[#64748B]">
                Outer Envelope: {formation.outerLengthMm} × {formation.outerWidthMm} ×{' '}
                {formation.outerHeightMm} mm · Surface Area: {formation.surfaceAreaCm2} cm² (
                {formation.surfaceAreaM2} m²)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 font-mono text-xs tabular-nums">
              <span>
                Total Mass:{' '}
                <strong className="text-[#0891B2]">{formation.totalPackageMassG} g</strong> (±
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
                <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                  <th className="py-2 pr-4 font-semibold">Component</th>
                  <th className="py-2 pr-4 font-semibold text-right">Volume (cm³)</th>
                  <th className="py-2 pr-4 font-semibold text-right">Mass (g)</th>
                  <th className="py-2 pr-4 font-semibold text-right">Mass (kg)</th>
                  <th className="py-2 font-semibold text-right">Share (%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] font-mono tabular-nums">
                {formation.components.map((comp) => (
                  <tr key={comp.component}>
                    <td className="py-2 pr-4 font-sans font-medium text-[#172033]">
                      {comp.component}
                    </td>
                    <td className="py-2 pr-4 text-right text-[#64748B]">{comp.volumeCm3}</td>
                    <td className="py-2 pr-4 text-right font-semibold text-[#172033]">
                      {comp.massG}
                    </td>
                    <td className="py-2 pr-4 text-right text-[#64748B]">{comp.massKg}</td>
                    <td className="py-2 text-right text-[#0891B2]">{comp.massSharePct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {disclosureLevel !== 'STANDARD' && (
            <div className="mt-4 grid gap-3 border-t border-[#E2E8F0] pt-3 text-xs md:grid-cols-2">
              <div>
                <div className="font-semibold text-[#172033]">Intermediate Equations & SI Values</div>
                <div className="mt-1 space-y-1 font-mono text-[11px] text-[#64748B]">
                  {Object.entries(formation.intermediateValues).map(([k, v]) => (
                    <div key={k}>
                      <span className="text-[#172033]">{k}:</span> {v}
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <div className="font-semibold text-[#172033]">Formation Assumptions</div>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-[#64748B]">
                  {formation.assumptions.map((a, idx) => (
                    <li key={idx}>{a}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
