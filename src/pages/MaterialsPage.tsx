import {
  Activity,
  AlertTriangle,
  ArrowUpDown,
  BookOpen,
  Check,
  Download,
  FlaskConical,
  GitCompare,
  Plus,
  Save,
  Search,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useWorkspace } from '../context/WorkspaceContext';
import type {
  DataOrigin,
  EpistemicCategory,
  MaterialCandidate,
  MaterialIntelligenceResult,
  ModelValidationResponse,
} from '../shared/types';

type MaterialTab = 'catalogue' | 'compare' | 'models' | 'validation';
type SortKey = 'name' | 'densityGPerCm3' | 'youngsModulusMPa' | 'formationEnergyJPerG';

interface ValidationRowInput {
  label: string;
  referenceValue: string;
  predictedValue: string;
}

const DEFAULT_SYNTHETIC_VALIDATION_ROWS: ValidationRowInput[] = [
  { label: 't=0 min', referenceValue: '120.0', predictedValue: '120.0' },
  { label: 't=15 min', referenceValue: '72.4', predictedValue: '74.3' },
  { label: 't=30 min', referenceValue: '44.1', predictedValue: '46.0' },
  { label: 't=45 min', referenceValue: '27.8', predictedValue: '28.5' },
  { label: 't=60 min', referenceValue: '16.5', predictedValue: '17.6' },
];

export function MaterialsPage() {
  const {
    can,
    apiFetch,
    sessionReady,
    materials,
    addCustomMaterial,
    models,
    parameters,
    packageConfig,
    setPackageConfig,
    validationRecords,
    addValidationRecord,
    navigate,
  } = useWorkspace();

  const [tab, setTab] = useState<MaterialTab>('catalogue');
  const [search, setSearch] = useState('');
  const [epistemicFilter, setEpistemicFilter] = useState<string>('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('densityGPerCm3');
  const [sortAsc, setSortAsc] = useState(true);
  const [selectedId, setSelectedId] = useState<string>(packageConfig.materialId);
  const [compareIds, setCompareIds] = useState<string[]>(['mat-pva-mcc', 'mat-cppa-da', 'mat-alginate-ca']);
  const [showAddForm, setShowAddForm] = useState(false);

  const [newName, setNewName] = useState('');
  const [newClass, setNewClass] = useState('');
  const [newDensity, setNewDensity] = useState('1.22');
  const [newModulus, setNewModulus] = useState('1900');
  const [newEnergy, setNewEnergy] = useState('310');
  const [newRate, setNewRate] = useState('0.035');
  const [newProvenance, setNewProvenance] = useState('');

  // Engine 3 Material Intelligence state
  const [intelResult, setIntelResult] = useState<MaterialIntelligenceResult | null>(null);
  const [intelLoading, setIntelLoading] = useState(false);

  // Model Validation Lab state
  const [valDatasetName, setValDatasetName] = useState('Synthetic Arrhenius Decay Benchmark');
  const [valDatasetVersion, setValDatasetVersion] = useState('PZ-VAL-2026.11');
  const [valModelId, setValModelId] = useState('PZ-KIN-ARRHENIUS-2.0');
  const [valOrigin, setValOrigin] = useState<DataOrigin>('SYNTHETIC_DEMO');
  const [valUnits, setValUnits] = useState('g');
  const [valIndependentVar, setValIndependentVar] = useState('Time (min)');
  const [valDependentVar, setValDependentVar] = useState('Remaining Mass (g)');
  const [valMaxRmse, setValMaxRmse] = useState('3.0');
  const [valMinR2, setValMinR2] = useState('0.95');
  const [valRows, setValRows] = useState<ValidationRowInput[]>(DEFAULT_SYNTHETIC_VALIDATION_ROWS);
  const [valResult, setValResult] = useState<ModelValidationResponse | null>(null);
  const [valError, setValError] = useState<string | null>(null);
  const [valLoading, setValLoading] = useState(false);
  const [valSavedNotice, setValSavedNotice] = useState<string | null>(null);

  const canCost = can('cost:view');
  const canConfigure = can('design:configure');
  const canWriteMaterial = can('materials:write');

  const filteredMaterials = useMemo(() => {
    const q = search.trim().toLowerCase();
    return materials
      .filter((m) => {
        if (epistemicFilter !== 'ALL' && m.epistemicCategory !== epistemicFilter) return false;
        if (!q) return true;
        return (
          m.name.toLowerCase().includes(q) ||
          m.polymerClass.toLowerCase().includes(q) ||
          m.chemicalNotation.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const av = a[sortKey];
        const bv = b[sortKey];
        if (sortKey === 'name') {
          return sortAsc
            ? String(av).localeCompare(String(bv))
            : String(bv).localeCompare(String(av));
        }
        const na = typeof av === 'number' ? av : Number.POSITIVE_INFINITY;
        const nb = typeof bv === 'number' ? bv : Number.POSITIVE_INFINITY;
        return sortAsc ? na - nb : nb - na;
      });
  }, [materials, search, epistemicFilter, sortKey, sortAsc]);

  const selectedMaterial =
    materials.find((m) => m.id === selectedId) || filteredMaterials[0] || materials[0];

  useEffect(() => {
    if (!sessionReady || !selectedMaterial) return;
    let cancelled = false;
    setIntelLoading(true);
    const customMats = materials.filter((m) => m.id.startsWith('mat-custom-'));
    apiFetch<{ intelligence: MaterialIntelligenceResult }>('/api/engines/material-intelligence', {
      method: 'POST',
      body: JSON.stringify({
        materialId: selectedMaterial.id,
        config: packageConfig,
        customMaterials: customMats.length > 0 ? customMats : undefined,
      }),
    })
      .then((res) => {
        if (!cancelled) setIntelResult(res.intelligence);
      })
      .catch(() => {
        if (!cancelled) setIntelResult(null);
      })
      .finally(() => {
        if (!cancelled) setIntelLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionReady, selectedMaterial?.id, packageConfig, materials, apiFetch]);

  const comparedMaterials = materials.filter((m) => compareIds.includes(m.id));

  const comparisonChartData = comparedMaterials.map((m) => ({
    name: m.id.replace('mat-', '').toUpperCase(),
    formationEnergyJPerG: m.formationEnergyJPerG,
    densityScaled: Math.round(m.densityGPerCm3 * 100),
  }));

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const toggleCompareId = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((x) => x !== id)
          : prev
        : prev.length < 4
          ? [...prev, id]
          : prev
    );
  };

  const handleAddCandidate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWriteMaterial || !newName.trim()) return;
    const custom: MaterialCandidate = {
      id: `mat-custom-${Date.now().toString(36)}`,
      name: newName.trim(),
      polymerClass: newClass.trim() || 'User-Defined Candidate Polymer',
      chemicalNotation: 'User-entered formulation',
      epistemicCategory: 'EXPERIMENTAL_HYPOTHESIS',
      dataOrigin: 'ENGINEERING_ESTIMATE',
      confidenceLevel: 'PRELIMINARY',
      dataProvenance: newProvenance.trim() || 'User-submitted workspace candidate.',
      references: [],
      densityGPerCm3: Math.max(0.2, Number(newDensity) || 1.2),
      youngsModulusMPa: Number(newModulus) > 0 ? Number(newModulus) : null,
      yieldStrengthMPa: null,
      elongationAtBreakPct: null,
      glassTransitionC: null,
      ceilingTempC: null,
      thermalConductivityWPerMK: 0.2,
      moistureSensitivity: 'MODERATE',
      wvtrGPerM2Day: null,
      formationEnergyJPerG: Math.max(50, Number(newEnergy) || 300),
      baselineRateKPerMin: Math.max(0.005, Number(newRate) || 0.03),
      activationEnergyKJPerMol: 45,
      arrheniusPreFactorPerMin: null,
      triggerConditions: 'User-specified termination conditions',
      supportedPathways: ['REVERSIBLE_DISASSEMBLY', 'MATERIAL_RECOVERY'],
      knownByproducts: ['Pending analytical characterization'],
      estimatedCostUSDPerKg: null,
      colorHex: '#2563EB',
      roughness: 0.35,
      metalness: 0.04,
      opacity: 0.9,
      limitations: 'Custom workspace entry; unverified against peer-reviewed literature.',
    };
    addCustomMaterial(custom);
    setSelectedId(custom.id);
    setShowAddForm(false);
    setNewName('');
    setNewClass('');
    setNewProvenance('');
  };

  const fmtVal = (val: number | null | undefined, unit = '') =>
    val === null || val === undefined ? 'Unknown / N/A' : `${val}${unit ? ` ${unit}` : ''}`;

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D8E6FB] pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172033]">
            Material Intelligence & Scientific Model Registry
          </h1>
          <p className="mt-1 text-sm text-[#5B6B86]">
            Literature-grounded polymer/electronic entries, side-by-side property trade-offs, and
            explicit computational model documentation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#D8E6FB] bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setTab('catalogue')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'catalogue'
                ? 'bg-[#1E3A9A] text-white'
                : 'text-[#5B6B86] hover:text-[#172033]'
            }`}
          >
            <FlaskConical className="h-3.5 w-3.5" />
            Catalogue ({materials.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('compare')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'compare'
                ? 'bg-[#1E3A9A] text-white'
                : 'text-[#5B6B86] hover:text-[#172033]'
            }`}
          >
            <GitCompare className="h-3.5 w-3.5" />
            Comparison Lab
          </button>
          <button
            type="button"
            onClick={() => setTab('models')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'models'
                ? 'bg-[#1E3A9A] text-white'
                : 'text-[#5B6B86] hover:text-[#172033]'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Models & Provenance ({models.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('validation')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'validation'
                ? 'bg-[#1E3A9A] text-white'
                : 'text-[#5B6B86] hover:text-[#172033]'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            Model Validation Lab
          </button>
        </div>
      </div>

      {/* TAB 1: MATERIAL CATALOGUE */}
      {tab === 'catalogue' && (
        <div className="space-y-5">
          {/* Filter Bar */}
          <div className="pz-card flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-[240px]">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#8A99B2]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search polymer, notation, class..."
                  className="w-full rounded-xl border border-[#D8E6FB] bg-[#F2F7FF] py-1.5 pr-3 pl-8 text-xs text-[#172033] focus:border-[#1E3A9A] focus:bg-white focus:outline-none"
                />
              </div>

              <select
                value={epistemicFilter}
                onChange={(e) => setEpistemicFilter(e.target.value)}
                className="rounded-xl border border-[#D8E6FB] bg-white px-2.5 py-1.5 text-xs text-[#172033] focus:border-[#1E3A9A] focus:outline-none"
              >
                <option value="ALL">All Epistemic Categories</option>
                {(
                  [
                    'ESTABLISHED_SCIENCE',
                    'EMERGING_TECHNOLOGY',
                    'EXPERIMENTAL_HYPOTHESIS',
                  ] as EpistemicCategory[]
                ).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>

            {canWriteMaterial && (
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="flex items-center gap-1.5 rounded-xl border border-[#1E3A9A] px-3.5 py-1.5 text-xs font-semibold text-[#1E3A9A] hover:bg-[#EEF4FF] whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Custom Candidate
              </button>
            )}
          </div>

          {showAddForm && canWriteMaterial && (
            <form
              onSubmit={handleAddCandidate}
              className="pz-card grid gap-3 p-4 text-xs sm:grid-cols-3"
            >
              <input
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Candidate name (e.g., Starch-Glycerol Film)"
                className="rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 focus:border-[#1E3A9A] focus:outline-none"
              />
              <input
                value={newClass}
                onChange={(e) => setNewClass(e.target.value)}
                placeholder="Polymer class"
                className="rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 focus:border-[#1E3A9A] focus:outline-none"
              />
              <input
                value={newProvenance}
                onChange={(e) => setNewProvenance(e.target.value)}
                placeholder="Literature / lab provenance note"
                className="rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 focus:border-[#1E3A9A] focus:outline-none"
              />
              <input
                type="number"
                step="0.01"
                value={newDensity}
                onChange={(e) => setNewDensity(e.target.value)}
                placeholder="Density g/cm³"
                className="rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
              />
              <input
                type="number"
                value={newModulus}
                onChange={(e) => setNewModulus(e.target.value)}
                placeholder="Young's Modulus MPa"
                className="rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
              />
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  value={newEnergy}
                  onChange={(e) => setNewEnergy(e.target.value)}
                  placeholder="Form. Energy J/g"
                  className="w-full rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[#1E3A9A] px-3.5 py-1.5 font-semibold text-white hover:bg-[#172E7D] whitespace-nowrap shrink-0"
                >
                  Save
                </button>
              </div>
            </form>
          )}

          {/* Master Table + Detail Inspector */}
          <div className="grid gap-6 xl:grid-cols-12">
            <div className="pz-card overflow-hidden xl:col-span-7">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#D8E6FB] bg-[#F2F7FF] text-[#5B6B86]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">
                        <button
                          type="button"
                          onClick={() => toggleSort('name')}
                          className="flex items-center gap-1 hover:text-[#172033]"
                        >
                          Material <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                      <th className="px-3 py-3 text-right font-semibold">
                        <button
                          type="button"
                          onClick={() => toggleSort('densityGPerCm3')}
                          className="inline-flex items-center gap-1 hover:text-[#172033]"
                        >
                          ρ (g/cm³) <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                      <th className="px-3 py-3 text-right font-semibold">
                        <button
                          type="button"
                          onClick={() => toggleSort('youngsModulusMPa')}
                          className="inline-flex items-center gap-1 hover:text-[#172033]"
                        >
                          E (MPa) <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                      <th className="px-3 py-3 text-right font-semibold">
                        <button
                          type="button"
                          onClick={() => toggleSort('formationEnergyJPerG')}
                          className="inline-flex items-center gap-1 hover:text-[#172033]"
                        >
                          ΔH (J/g) <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                      {canCost && <th className="px-3 py-3 text-right font-semibold">Cost ($/kg)</th>}
                      <th className="px-3 py-3 font-semibold">Origin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4EEFD]">
                    {filteredMaterials.map((m) => {
                      const isSel = selectedMaterial?.id === m.id;
                      const isActive = packageConfig.materialId === m.id;
                      return (
                        <tr
                          key={m.id}
                          onClick={() => setSelectedId(m.id)}
                          className={`cursor-pointer transition-colors ${
                            isSel ? 'bg-[#EEF4FF]' : 'hover:bg-[#F2F7FF]'
                          }`}
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-xs border border-[#D8E6FB]"
                                style={{ backgroundColor: m.colorHex }}
                              />
                              <span className="font-semibold text-[#172033]">{m.name}</span>
                              {isActive && (
                                <span className="font-mono text-[10px] font-semibold text-[#1E3A9A]">
                                  [ACTIVE]
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#5B6B86]">{m.polymerClass}</div>
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">
                            {m.densityGPerCm3}
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums text-[#172033]">
                            {m.youngsModulusMPa === null ? '—' : m.youngsModulusMPa}
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">
                            {m.formationEnergyJPerG}
                          </td>
                          {canCost && (
                            <td className="px-3 py-3 text-right font-mono tabular-nums">
                              {m.estimatedCostUSDPerKg === null
                                ? 'Unknown'
                                : `$${m.estimatedCostUSDPerKg.toFixed(2)}`}
                            </td>
                          )}
                          <td className="px-3 py-3 font-mono text-[10px] text-[#5B6B86]">
                            {m.dataOrigin.replace(/_/g, ' ')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Selected Material Detail Card */}
            {selectedMaterial && (
              <div className="pz-card space-y-4 p-5 xl:col-span-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4EEFD] pb-3">
                  <div>
                    <div className="font-mono text-[11px] font-semibold text-[#1E3A9A]">
                      {selectedMaterial.epistemicCategory.replace(/_/g, ' ')} ·{' '}
                      {selectedMaterial.dataOrigin.replace(/_/g, ' ')}
                    </div>
                    <h2 className="mt-1 font-display text-lg font-bold text-[#172033]">
                      {selectedMaterial.name}
                    </h2>
                    <div className="mt-0.5 font-mono text-xs text-[#5B6B86]">
                      {selectedMaterial.chemicalNotation}
                    </div>
                  </div>
                  {canConfigure && (
                    <button
                      type="button"
                      onClick={() => {
                        setPackageConfig((prev) => ({
                          ...prev,
                          materialId: selectedMaterial.id,
                        }));
                        navigate('/designer');
                      }}
                      className="flex items-center gap-1 rounded-xl bg-[#1E3A9A] px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#172E7D] whitespace-nowrap shrink-0"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Use in Designer
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] p-2.5">
                    <div className="text-[#5B6B86]">Young&apos;s Modulus / Yield</div>
                    <div className="mt-0.5 font-mono font-semibold text-[#172033]">
                      {fmtVal(selectedMaterial.youngsModulusMPa, 'MPa')} ·{' '}
                      {fmtVal(selectedMaterial.yieldStrengthMPa, 'MPa')}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] p-2.5">
                    <div className="text-[#5B6B86]">Tg / Ceiling Temp</div>
                    <div className="mt-0.5 font-mono font-semibold text-[#172033]">
                      {fmtVal(selectedMaterial.glassTransitionC, '°C')} /{' '}
                      {fmtVal(selectedMaterial.ceilingTempC, '°C')}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] p-2.5">
                    <div className="text-[#5B6B86]">Arrhenius Ea / Baseline k</div>
                    <div className="mt-0.5 font-mono font-semibold text-[#172033]">
                      {fmtVal(selectedMaterial.activationEnergyKJPerMol, 'kJ/mol')} ·{' '}
                      {selectedMaterial.baselineRateKPerMin} min⁻¹
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] p-2.5">
                    <div className="text-[#5B6B86]">WVTR / Moisture</div>
                    <div className="mt-0.5 font-mono font-semibold text-[#172033]">
                      {fmtVal(selectedMaterial.wvtrGPerM2Day, 'g/m²·d')} ({selectedMaterial.moistureSensitivity})
                    </div>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <div>
                    <span className="font-semibold text-[#172033]">Trigger Conditions: </span>
                    <span className="text-[#5B6B86]">{selectedMaterial.triggerConditions}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-[#172033]">Known Byproducts: </span>
                    <span className="text-[#5B6B86]">
                      {selectedMaterial.knownByproducts.join('; ')}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-[#D97706]">Limitations: </span>
                    <span className="text-[#5B6B86]">{selectedMaterial.limitations}</span>
                  </div>
                </div>

                <div className="border-t border-[#E4EEFD] pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#172033]">
                      Literature Citations & Provenance
                    </span>
                    {selectedMaterial.requiresVerification && (
                      <span className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#D97706]">
                        COMPOSITE / KINETIC VERIFICATION NEEDED
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#5B6B86]">{selectedMaterial.dataProvenance}</p>
                  {selectedMaterial.pureComponentBaselineNote && (
                    <p className="mt-1.5 rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] p-2.5 text-[11px] text-[#172033]">
                      <strong>Pure Baseline vs. Estimate:</strong> {selectedMaterial.pureComponentBaselineNote}
                    </p>
                  )}
                  {selectedMaterial.unverifiedProperties && selectedMaterial.unverifiedProperties.length > 0 && (
                    <div className="mt-1.5 text-[11px] text-[#D97706]">
                      <strong>Unverified fields:</strong> {selectedMaterial.unverifiedProperties.join('; ')}
                    </div>
                  )}
                  {selectedMaterial.references.length > 0 && (
                    <div className="mt-2 space-y-2">
                      {selectedMaterial.references.map((ref, i) => (
                        <div
                          key={i}
                          className={`rounded-xl border p-2.5 text-[11px] ${
                            ref.verificationStatus === 'SCOPE_MISMATCH_FLAGGED'
                              ? 'border-amber-300 bg-amber-50/70'
                              : 'border-[#E4EEFD] bg-[#F2F7FF]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <span className="font-semibold text-[#172033]">{ref.title}</span>
                            <span
                              className={`font-mono text-[10px] font-semibold ${
                                ref.verificationStatus === 'SCOPE_MISMATCH_FLAGGED'
                                  ? 'text-[#D97706]'
                                  : 'text-[#5B6B86]'
                              }`}
                            >
                              {ref.verificationStatus.replace(/_/g, ' ')}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[#5B6B86]">
                            {ref.authors} · {ref.venue} ({ref.year})
                          </div>
                          <div className="mt-0.5 text-[#5B6B86]">
                            <strong className="text-[#172033]">Studied:</strong> {ref.materialsStudied}
                          </div>
                          <div className="mt-0.5 text-[#5B6B86]">
                            <strong className="text-[#172033]">Conditions:</strong> {ref.experimentalConditions}
                          </div>
                          <div className="mt-0.5 font-mono text-[10px] text-[#1E3A9A]">
                            Supports: {ref.supportedProperties}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Engine 3: Material Intelligence & Compatibility Panel */}
                <div className="border-t border-[#E4EEFD] pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#172033]">
                      Engine 3: Material Intelligence & Compatibility
                    </span>
                    {intelResult && (
                      <span className="font-mono text-[10px] text-[#5B6B86]">
                        {intelResult.modelId} v{intelResult.modelVersion}
                      </span>
                    )}
                  </div>
                  {intelLoading ? (
                    <div className="mt-2 text-[11px] text-[#5B6B86]">
                      Evaluating chemical & environmental compatibility...
                    </div>
                  ) : intelResult ? (
                    <div className="mt-2 space-y-2.5 text-[11px]">
                      <div className="rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] p-2.5">
                        <div className="font-semibold text-[#172033]">
                          Structural Role & Barrier Assessment
                        </div>
                        <p className="mt-0.5 text-[#5B6B86]">
                          {intelResult.lifecycleStateAssessment.structuralRoleSuitability}
                        </p>
                        <p className="mt-1 text-[#5B6B86]">
                          {intelResult.lifecycleStateAssessment.barrierSynergyNote}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] p-2.5">
                        <div className="flex items-center justify-between font-semibold text-[#172033]">
                          <span>Modeled RUL Proxy (Non-Empirical)</span>
                          <span className="font-mono text-[#1E3A9A]">
                            ~{intelResult.modeledRulEstimate.estimatedHours} h
                          </span>
                        </div>
                        <div className="mt-0.5 text-[#5B6B86]">
                          Limiting factor: {intelResult.modeledRulEstimate.limitingFactor} ·{' '}
                          {intelResult.modeledRulEstimate.confidenceLabel.replace(/_/g, ' ')}
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        {intelResult.compatibilityChecks.map((chk) => (
                          <div
                            key={chk.checkName}
                            className="rounded-xl border border-[#E4EEFD] bg-white px-2.5 py-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#172033]">{chk.checkName}</span>
                              <span
                                className={`font-mono text-[10px] font-bold ${
                                  chk.status === 'COMPATIBLE'
                                    ? 'text-[#059669]'
                                    : chk.status === 'INCOMPATIBLE'
                                      ? 'text-[#DC2626]'
                                      : 'text-[#D97706]'
                                }`}
                              >
                                {chk.status}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[#5B6B86]">{chk.detail}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MATERIAL COMPARISON LAB */}
      {tab === 'compare' && (
        <div className="space-y-5">
          <div className="pz-card p-4">
            <div className="text-xs font-bold text-[#172033]">
              Select 1 to 4 Materials to Compare Side-by-Side (No Synthetic Composite Ranking)
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {materials.map((m) => {
                const active = compareIds.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleCompareId(m.id)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-[#1E3A9A] bg-[#EEF4FF] font-semibold text-[#1E3A9A]'
                        : 'border-[#E4EEFD] bg-[#F2F7FF] text-[#5B6B86] hover:text-[#172033]'
                    }`}
                  >
                    {m.name.split(' (')[0]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pz-card overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D8E6FB] bg-[#F2F7FF] text-[#5B6B86]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Property</th>
                  {comparedMaterials.map((m) => (
                    <th key={m.id} className="px-4 py-3 font-semibold text-[#172033]">
                      {m.name.split(' (')[0]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4EEFD] font-mono tabular-nums">
                <tr>
                  <td className="px-4 py-2.5 font-sans font-medium text-[#5B6B86]">Epistemic Class</td>
                  {comparedMaterials.map((m) => (
                    <td key={m.id} className="px-4 py-2.5 text-[11px]">
                      {m.epistemicCategory.replace(/_/g, ' ')}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans font-medium text-[#5B6B86]">Density (g/cm³)</td>
                  {comparedMaterials.map((m) => (
                    <td key={m.id} className="px-4 py-2.5">{m.densityGPerCm3}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans font-medium text-[#5B6B86]">Young&apos;s Modulus (MPa)</td>
                  {comparedMaterials.map((m) => (
                    <td key={m.id} className="px-4 py-2.5">{fmtVal(m.youngsModulusMPa)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans font-medium text-[#5B6B86]">Yield Strength (MPa)</td>
                  {comparedMaterials.map((m) => (
                    <td key={m.id} className="px-4 py-2.5">{fmtVal(m.yieldStrengthMPa)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans font-medium text-[#5B6B86]">Glass Transition Tg (°C)</td>
                  {comparedMaterials.map((m) => (
                    <td key={m.id} className="px-4 py-2.5">{fmtVal(m.glassTransitionC)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans font-medium text-[#5B6B86]">Formation Energy (J/g)</td>
                  {comparedMaterials.map((m) => (
                    <td key={m.id} className="px-4 py-2.5">{m.formationEnergyJPerG}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans font-medium text-[#5B6B86]">Activation Energy Ea (kJ/mol)</td>
                  {comparedMaterials.map((m) => (
                    <td key={m.id} className="px-4 py-2.5">{fmtVal(m.activationEnergyKJPerMol)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans font-medium text-[#5B6B86]">WVTR (g/m²·day)</td>
                  {comparedMaterials.map((m) => (
                    <td key={m.id} className="px-4 py-2.5">{fmtVal(m.wvtrGPerM2Day)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans font-medium text-[#5B6B86]">Key Limitation</td>
                  {comparedMaterials.map((m) => (
                    <td key={m.id} className="px-4 py-2.5 font-sans text-[11px] text-[#5B6B86]">
                      {m.limitations}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

          <div className="pz-card p-5">
            <h3 className="font-display text-sm font-bold text-[#172033]">
              Formation Enthalpy (J/g) & Scaled Density Comparison
            </h3>
            <div className="mt-3 h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={comparisonChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4EEFD" />
                  <XAxis dataKey="name" tick={{ fill: '#5B6B86', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#5B6B86', fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="formationEnergyJPerG" name="Formation Energy (J/g)" fill="#1E3A9A" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="densityScaled" name="Density × 100 (g/cm³)" fill="#4C9AFF" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SCIENTIFIC MODEL REGISTRY & PARAMETER PROVENANCE */}
      {tab === 'models' && (
        <div className="space-y-6">
          <div className="grid gap-4 lg:grid-cols-2">
            {models.map((mod) => (
              <div key={mod.modelId} className="pz-card p-5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[#1E3A9A]">
                    {mod.modelId} (v{mod.version})
                  </span>
                  <span
                    className={`font-mono text-[11px] font-semibold ${
                      mod.validationStatus === 'EXPERIMENTALLY_VALIDATED' ||
                      mod.validationStatus === 'MATHEMATICALLY_TESTED'
                        ? 'text-[#059669]'
                        : mod.validationStatus === 'LITERATURE_SUPPORTED'
                          ? 'text-[#1E3A9A]'
                          : 'text-[#D97706]'
                    }`}
                  >
                    {mod.validationStatus.replace(/_/g, ' ')}
                  </span>
                </div>
                <h3 className="mt-1.5 font-display text-base font-bold text-[#172033]">
                  {mod.modelName}
                </h3>

                <div className="mt-3 overflow-x-auto rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] p-2.5 font-mono text-[11px] text-[#172033]">
                  {mod.equation}
                </div>

                <div className="mt-3 space-y-1.5 text-[#5B6B86]">
                  <div>
                    <strong className="text-[#172033]">Inputs:</strong> {mod.inputUnits}
                  </div>
                  <div>
                    <strong className="text-[#172033]">Outputs:</strong> {mod.outputUnits}
                  </div>
                  <div>
                    <strong className="text-[#172033]">Validity Domain:</strong> {mod.validityRange}
                  </div>
                  <div>
                    <strong className="text-[#172033]">Evidence Provenance:</strong>{' '}
                    {mod.evidenceProvenance}
                  </div>
                  {mod.requiredParameters?.length > 0 && (
                    <div>
                      <strong className="text-[#172033]">Required Parameters:</strong>{' '}
                      <span className="font-mono text-[11px]">{mod.requiredParameters.join(', ')}</span>
                    </div>
                  )}
                </div>

                <div className="mt-3 grid gap-3 border-t border-[#E4EEFD] pt-3 sm:grid-cols-2">
                  <div>
                    <div className="font-semibold text-[#172033]">Assumptions</div>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-[#5B6B86]">
                      {mod.assumptions.map((a, i) => (
                        <li key={i}>{a}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="font-semibold text-[#D97706]">Limitations</div>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-[#5B6B86]">
                      {mod.limitations.map((l, i) => (
                        <li key={i}>{l}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Centralized Parameter Provenance Registry */}
          <div className="pz-card p-5">
            <div className="border-b border-[#E4EEFD] pb-3">
              <h2 className="font-display text-base font-bold text-[#172033]">
                Engine Parameter Provenance Ledger ({parameters.length} Constants & Priors)
              </h2>
              <p className="mt-0.5 text-xs text-[#5B6B86]">
                Every assumed engineering constant, kinetic multiplier, and Monte Carlo prior is
                tagged explicitly by sourceType so estimates are never mistaken for lab measurements.
              </p>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#D8E6FB] bg-[#F2F7FF] text-[#5B6B86]">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Parameter (Symbol)</th>
                    <th className="px-3 py-2 text-right font-semibold">Value</th>
                    <th className="px-3 py-2 font-semibold">Source Type</th>
                    <th className="px-3 py-2 font-semibold">Uncertainty & Assumptions</th>
                    <th className="px-3 py-2 font-semibold">Models</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4EEFD]">
                  {parameters.map((param) => (
                    <tr key={param.id}>
                      <td className="px-3 py-2.5 align-top">
                        <div className="font-semibold text-[#172033]">{param.name}</div>
                        <div className="font-mono text-[10px] text-[#1E3A9A]">
                          {param.symbol} · {param.unit} · v{param.modelVersion} ({param.lastReviewedDate})
                        </div>
                        {param.description && (
                          <div className="mt-0.5 text-[11px] text-[#5B6B86]">{param.description}</div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right align-top font-mono font-semibold tabular-nums text-[#172033]">
                        {param.value === null ? 'UNKNOWN' : param.value}
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        <span
                          className={`inline-block rounded-lg border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                            param.sourceType === 'EXPERIMENTALLY_MEASURED'
                              ? 'border-emerald-200 bg-emerald-50 text-[#059669]'
                              : param.sourceType === 'LITERATURE_DERIVED'
                                ? 'border-blue-200 bg-[#EEF4FF] text-[#1E3A9A]'
                                : 'border-amber-200 bg-amber-50 text-[#D97706]'
                          }`}
                        >
                          {param.sourceType}
                        </span>
                        <div className="mt-1 font-mono text-[10px] text-[#5B6B86]">
                          {param.evidenceMaturity.replace(/_/g, ' ')}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 align-top text-[11px] text-[#5B6B86]">
                        <div className="text-[#172033]">{param.uncertainty}</div>
                        <div>{param.assumptions}</div>
                        <div className="mt-0.5 text-[10px] text-[#8A99B2]">
                          Conditions: {param.applicabilityConditions} · Ref: {param.sourceReference}
                          {param.urlOrDoi ? ` (${param.urlOrDoi})` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 align-top font-mono text-[10px] text-[#5B6B86]">
                        {param.appliesToModelIds.join(', ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: MODEL VALIDATION LABORATORY */}
      {tab === 'validation' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-[#172033]">
            <div className="flex items-center gap-1.5 font-mono font-bold text-[#D97706]">
              <AlertTriangle className="h-3.5 w-3.5" />
              EVIDENCE BOUNDARY: NO FABRICATED EXPERIMENTAL DATASETS
            </div>
            <p className="mt-1 text-[#5B6B86]">
              Compare model predictions against your own laboratory measurements or published values.
              The pre-loaded rows are explicitly tagged <code className="text-[#172033]">SYNTHETIC_DEMO</code> for
              demonstration only.
            </p>
          </div>

          <div className="grid gap-6 xl:grid-cols-12">
            {/* Validation Dataset Input */}
            <div className="pz-card space-y-4 p-5 text-xs xl:col-span-5">
              <div className="flex items-center justify-between border-b border-[#E4EEFD] pb-2.5">
                <h2 className="font-display text-sm font-bold text-[#172033] uppercase">
                  Reference vs. Predicted Dataset
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setValRows(DEFAULT_SYNTHETIC_VALIDATION_ROWS);
                    setValOrigin('SYNTHETIC_DEMO');
                  }}
                  className="text-[11px] font-semibold text-[#1E3A9A] hover:underline"
                >
                  Reset Synthetic Demo
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-medium text-[#5B6B86]">Dataset Name</label>
                  <input
                    value={valDatasetName}
                    onChange={(e) => setValDatasetName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 focus:border-[#1E3A9A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#5B6B86]">Data Origin Tag</label>
                  <select
                    value={valOrigin}
                    onChange={(e) => setValOrigin(e.target.value as DataOrigin)}
                    className="mt-1 w-full rounded-xl border border-[#D8E6FB] bg-white px-2.5 py-1.5 focus:border-[#1E3A9A] focus:outline-none"
                  >
                    <option value="SYNTHETIC_DEMO">SYNTHETIC DEMO</option>
                    <option value="PUBLISHED_EXPERIMENTAL">PUBLISHED EXPERIMENTAL</option>
                    <option value="MEASURED_LAB">MEASURED LAB</option>
                    <option value="CALCULATED_SIMULATION">CALCULATED SIMULATION</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#5B6B86]">Dataset Version</label>
                  <input
                    value={valDatasetVersion}
                    onChange={(e) => setValDatasetVersion(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#5B6B86]">Units</label>
                  <input
                    value={valUnits}
                    onChange={(e) => setValUnits(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#5B6B86]">Independent Variable</label>
                  <input
                    value={valIndependentVar}
                    onChange={(e) => setValIndependentVar(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 focus:border-[#1E3A9A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#5B6B86]">Dependent Variable</label>
                  <input
                    value={valDependentVar}
                    onChange={(e) => setValDependentVar(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 focus:border-[#1E3A9A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#5B6B86]">Max RMSE Threshold</label>
                  <input
                    type="number"
                    step="0.1"
                    value={valMaxRmse}
                    onChange={(e) => setValMaxRmse(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#5B6B86]">Min R² Threshold</label>
                  <input
                    type="number"
                    step="0.01"
                    max="1"
                    value={valMinR2}
                    onChange={(e) => setValMinR2(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-[#5B6B86]">Target Model</label>
                  <select
                    value={valModelId}
                    onChange={(e) => setValModelId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D8E6FB] bg-white px-2.5 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
                  >
                    {models.map((m) => (
                      <option key={m.modelId} value={m.modelId}>
                        {m.modelId} — {m.modelName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#172033]">Comparison Points</span>
                  <button
                    type="button"
                    onClick={() =>
                      setValRows((prev) => [
                        ...prev,
                        { label: `Pt ${prev.length + 1}`, referenceValue: '10.0', predictedValue: '10.5' },
                      ])
                    }
                    className="rounded-lg border border-[#D8E6FB] px-2.5 py-1 text-[11px] font-semibold text-[#1E3A9A] hover:bg-[#EEF4FF]"
                  >
                    + Add Row
                  </button>
                </div>
                <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
                  {valRows.map((row, idx) => (
                    <div key={idx} className="grid grid-cols-12 items-center gap-1.5">
                      <input
                        value={row.label}
                        onChange={(e) =>
                          setValRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, label: e.target.value } : r))
                          )
                        }
                        placeholder="Label"
                        className="col-span-4 rounded-xl border border-[#D8E6FB] px-2 py-1 focus:border-[#1E3A9A] focus:outline-none"
                      />
                      <input
                        type="number"
                        step="0.01"
                        value={row.referenceValue}
                        onChange={(e) =>
                          setValRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, referenceValue: e.target.value } : r
                            )
                          )
                        }
                        placeholder="Actual"
                        className="col-span-3 rounded-xl border border-[#D8E6FB] px-2 py-1 font-mono focus:border-[#1E3A9A] focus:outline-none"
                      />
                      <input
                        type="number"
                        step="0.01"
                        value={row.predictedValue}
                        onChange={(e) =>
                          setValRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, predictedValue: e.target.value } : r
                            )
                          )
                        }
                        placeholder="Predicted"
                        className="col-span-3 rounded-xl border border-[#D8E6FB] px-2 py-1 font-mono focus:border-[#1E3A9A] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={valRows.length <= 1}
                        onClick={() =>
                          setValRows((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="col-span-2 rounded-xl border border-[#D8E6FB] py-1 text-[11px] text-[#DC2626] hover:bg-red-50 disabled:opacity-40"
                      >
                        Del
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {valError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[#DC2626]">
                  {valError}
                </div>
              )}

              <button
                type="button"
                disabled={valLoading}
                onClick={async () => {
                  setValLoading(true);
                  setValError(null);
                  setValSavedNotice(null);
                  try {
                    const criteria: { maxRmse?: number; minR2?: number } = {};
                    if (valMaxRmse.trim() && Number.isFinite(Number(valMaxRmse))) {
                      criteria.maxRmse = Number(valMaxRmse);
                    }
                    if (valMinR2.trim() && Number.isFinite(Number(valMinR2))) {
                      criteria.minR2 = Number(valMinR2);
                    }
                    const data = await apiFetch<{ validation: ModelValidationResponse }>(
                      '/api/engines/validate-model',
                      {
                        method: 'POST',
                        body: JSON.stringify({
                          request: {
                            datasetName: valDatasetName,
                            datasetVersion: valDatasetVersion,
                            modelId: valModelId,
                            dataOrigin: valOrigin,
                            units: valUnits,
                            independentVariable: valIndependentVar,
                            dependentVariable: valDependentVar,
                            validationCriteria:
                              Object.keys(criteria).length > 0 ? criteria : undefined,
                            points: valRows.map((r) => ({
                              label: r.label,
                              referenceValue: Number(r.referenceValue),
                              predictedValue: Number(r.predictedValue),
                            })),
                          },
                        }),
                      }
                    );
                    setValResult(data.validation);
                  } catch (err) {
                    setValError(err instanceof Error ? err.message : 'Validation computation failed.');
                  } finally {
                    setValLoading(false);
                  }
                }}
                className="w-full rounded-xl bg-[#1E3A9A] py-2.5 font-semibold text-white shadow-sm hover:bg-[#172E7D] disabled:bg-slate-300"
              >
                {valLoading ? 'Computing Validation Metrics...' : 'Compute Error Metrics & Residuals'}
              </button>
            </div>

            {/* Validation Metrics + Actual vs Predicted + Residual Charts */}
            <div className="space-y-5 xl:col-span-7">
              {valResult ? (
                <>
                  <div className="pz-card flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
                    <div>
                      <div className="font-mono text-[11px] font-semibold text-[#5B6B86]">
                        {valResult.modelId}@{valResult.modelVersion} · {valResult.datasetName} (
                        {valResult.datasetVersion}) · {valResult.independentVariable} →{' '}
                        {valResult.dependentVariable}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-lg border px-2 py-0.5 font-mono text-[11px] font-bold ${
                            valResult.validationOutcome === 'CRITERIA_MET_LITERATURE_OR_LAB'
                              ? 'border-emerald-200 bg-emerald-50 text-[#059669]'
                              : valResult.validationOutcome === 'CRITERIA_FAILED'
                                ? 'border-red-200 bg-red-50 text-[#DC2626]'
                                : 'border-amber-200 bg-amber-50 text-[#D97706]'
                          }`}
                        >
                          {valResult.validationOutcome}
                        </span>
                        <span className="font-mono text-[11px] text-[#5B6B86]">
                          Origin: {valResult.dataOrigin}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          addValidationRecord(valResult);
                          setValSavedNotice('Saved validation run to workspace persistence.');
                        }}
                        className="flex items-center gap-1 rounded-xl bg-[#1E3A9A] px-3 py-1.5 font-semibold text-white hover:bg-[#172E7D]"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Save Run
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const blob = new Blob([JSON.stringify(valResult, null, 2)], {
                            type: 'application/json',
                          });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `validation-${valResult.modelId}-${Date.now()}.json`;
                          document.body.appendChild(a);
                          a.click();
                          document.body.removeChild(a);
                          URL.revokeObjectURL(url);
                        }}
                        className="flex items-center gap-1 rounded-xl border border-[#D8E6FB] bg-white px-2.5 py-1.5 font-semibold text-[#172033] hover:border-[#1E3A9A]"
                      >
                        <Download className="h-3.5 w-3.5" /> JSON
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const csvRows = [
                            ['Point', 'Reference', 'Predicted', 'Residual', 'AbsError', 'PctError'],
                            ...valResult.points.map((pt) => [
                              pt.label,
                              String(pt.referenceValue),
                              String(pt.predictedValue),
                              String(pt.residual),
                              String(pt.absError),
                              pt.pctError === null ? 'N/A' : String(pt.pctError),
                            ]),
                          ];
                          const csv = csvRows
                            .map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(','))
                            .join('\n');
                          const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `validation-${valResult.modelId}-${Date.now()}.csv`;
                          document.body.appendChild(a);
                          a.click();
                          document.body.removeChild(a);
                          URL.revokeObjectURL(url);
                        }}
                        className="flex items-center gap-1 rounded-xl border border-[#D8E6FB] bg-white px-2.5 py-1.5 font-semibold text-[#172033] hover:border-[#1E3A9A]"
                      >
                        <Download className="h-3.5 w-3.5" /> CSV
                      </button>
                    </div>
                  </div>

                  {valSavedNotice && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-[#059669]">
                      {valSavedNotice}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                    <div className="pz-card p-3.5">
                      <div className="text-[11px] text-[#5B6B86]">MAE ({valResult.units})</div>
                      <div className="mt-1 font-mono text-lg font-bold text-[#172033] tabular-nums">
                        {valResult.metrics.mae}
                      </div>
                    </div>
                    <div className="pz-card p-3.5">
                      <div className="text-[11px] text-[#5B6B86]">RMSE ({valResult.units})</div>
                      <div className="mt-1 font-mono text-lg font-bold text-[#1E3A9A] tabular-nums">
                        {valResult.metrics.rmse}
                      </div>
                    </div>
                    <div className="pz-card p-3.5">
                      <div className="text-[11px] text-[#5B6B86]">Bias ({valResult.units})</div>
                      <div className="mt-1 font-mono text-lg font-bold text-[#D97706] tabular-nums">
                        {valResult.metrics.bias}
                      </div>
                    </div>
                    <div className="pz-card p-3.5">
                      <div className="text-[11px] text-[#5B6B86]">MAPE</div>
                      <div className="mt-1 font-mono text-lg font-bold text-[#4C9AFF] tabular-nums">
                        {valResult.metrics.mapePct === null ? 'N/A' : `${valResult.metrics.mapePct}%`}
                      </div>
                    </div>
                    <div className="pz-card p-3.5">
                      <div className="text-[11px] text-[#5B6B86]">R² (N={valResult.metrics.sampleCount})</div>
                      <div className="mt-1 font-mono text-lg font-bold text-[#059669] tabular-nums">
                        {valResult.metrics.r2 === null ? 'Omitted' : valResult.metrics.r2}
                      </div>
                    </div>
                  </div>

                  {/* Residual Distribution Summary */}
                  <div className="pz-card grid grid-cols-2 gap-3 p-3.5 font-mono text-[11px] tabular-nums sm:grid-cols-5">
                    <div>
                      <span className="block font-sans text-[10px] text-[#5B6B86]">Min Residual</span>
                      <span className="font-semibold text-[#172033]">
                        {valResult.metrics.minResidual ?? '—'} {valResult.units}
                      </span>
                    </div>
                    <div>
                      <span className="block font-sans text-[10px] text-[#5B6B86]">Median Residual</span>
                      <span className="font-semibold text-[#172033]">
                        {valResult.metrics.medianResidual ?? '—'} {valResult.units}
                      </span>
                    </div>
                    <div>
                      <span className="block font-sans text-[10px] text-[#5B6B86]">Max Residual</span>
                      <span className="font-semibold text-[#172033]">
                        {valResult.metrics.maxResidual ?? '—'} {valResult.units}
                      </span>
                    </div>
                    <div>
                      <span className="block font-sans text-[10px] text-[#5B6B86]">Residual SD</span>
                      <span className="font-semibold text-[#172033]">
                        {valResult.metrics.stdDevResidual ?? '—'} {valResult.units}
                      </span>
                    </div>
                    <div>
                      <span className="block font-sans text-[10px] text-[#5B6B86]">Mean 95% CI</span>
                      <span className="font-semibold text-[#1E3A9A]">
                        {valResult.metrics.meanResidualCi95
                          ? `[${valResult.metrics.meanResidualCi95[0]}, ${valResult.metrics.meanResidualCi95[1]}]`
                          : 'N < 3'}
                      </span>
                    </div>
                  </div>

                  <div className="grid gap-4 lg:grid-cols-2">
                    <div className="pz-card p-4">
                      <div className="text-xs font-bold text-[#172033]">
                        Actual vs. Predicted ({valResult.units})
                      </div>
                      <div className="mt-2 h-52 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <ScatterChart>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E4EEFD" />
                            <XAxis
                              type="number"
                              dataKey="referenceValue"
                              name="Reference"
                              tick={{ fill: '#5B6B86', fontSize: 10 }}
                            />
                            <YAxis
                              type="number"
                              dataKey="predictedValue"
                              name="Predicted"
                              tick={{ fill: '#5B6B86', fontSize: 10 }}
                            />
                            <Tooltip cursor={{ strokeDasharray: '3 3' }} />
                            <Scatter name="Points" data={valResult.points} fill="#1E3A9A" />
                          </ScatterChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="pz-card p-4">
                      <div className="text-xs font-bold text-[#172033]">
                        Residual Plot (Predicted − Reference)
                      </div>
                      <div className="mt-2 h-52 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={valResult.points}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E4EEFD" />
                            <XAxis dataKey="label" tick={{ fill: '#5B6B86', fontSize: 10 }} />
                            <YAxis tick={{ fill: '#5B6B86', fontSize: 10 }} />
                            <Tooltip />
                            <ReferenceLine y={0} stroke="#5B6B86" strokeDasharray="3 3" />
                            <Line
                              type="monotone"
                              dataKey="residual"
                              name={`Residual (${valResult.units})`}
                              stroke="#F59E0B"
                              strokeWidth={2}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>

                  <div className="pz-card p-4 text-xs">
                    <div className="font-bold text-[#172033]">Point-Level Residuals & Notes</div>
                    <div className="mt-2 overflow-x-auto">
                      <table className="w-full text-left font-mono text-[11px] tabular-nums">
                        <thead className="border-b border-[#D8E6FB] font-sans text-[#5B6B86]">
                          <tr>
                            <th className="py-1.5 pr-2">Point</th>
                            <th className="py-1.5 px-2 text-right">Reference</th>
                            <th className="py-1.5 px-2 text-right">Predicted</th>
                            <th className="py-1.5 px-2 text-right">Residual</th>
                            <th className="py-1.5 pl-2 text-right">% Error</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E4EEFD]">
                          {valResult.points.map((pt) => (
                            <tr key={pt.label}>
                              <td className="py-1.5 pr-2 font-sans text-[#172033]">{pt.label}</td>
                              <td className="py-1.5 px-2 text-right">{pt.referenceValue}</td>
                              <td className="py-1.5 px-2 text-right font-semibold text-[#1E3A9A]">
                                {pt.predictedValue}
                              </td>
                              <td className="py-1.5 px-2 text-right text-[#D97706]">{pt.residual}</td>
                              <td className="py-1.5 pl-2 text-right">
                                {pt.pctError === null ? 'N/A' : `${pt.pctError}%`}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <ul className="mt-3 list-disc space-y-1 pl-4 text-[#5B6B86]">
                      {valResult.interpretationNotes.map((n, i) => (
                        <li key={i}>{n}</li>
                      ))}
                    </ul>
                    <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-[#5B6B86]">
                      <strong className="text-[#B45309]">Epistemic Disclaimer:</strong>{' '}
                      {valResult.epistemicDisclaimer}
                    </div>
                  </div>
                </>
              ) : (
                <div className="rounded-2xl border border-dashed border-[#D8E6FB] bg-white p-8 text-center text-xs text-[#5B6B86]">
                  Configure a dataset on the left and click <strong>Compute Error Metrics & Residuals</strong>{' '}
                  to inspect MAE, RMSE, Bias, MAPE, guarded R², residual CI, and scatter diagnostics.
                </div>
              )}

              {validationRecords.length > 0 && (
                <div className="pz-card p-4 text-xs">
                  <div className="font-display text-sm font-bold text-[#172033]">
                    Saved Workspace Validation Runs ({validationRecords.length})
                  </div>
                  <div className="mt-2 divide-y divide-[#E4EEFD]">
                    {validationRecords.map((rec, i) => (
                      <button
                        key={rec.id || `${rec.modelId}-${i}`}
                        type="button"
                        onClick={() => setValResult(rec)}
                        className="flex w-full items-center justify-between gap-2 py-2 text-left hover:bg-[#F2F7FF] px-2 rounded-lg"
                      >
                        <div>
                          <span className="font-semibold text-[#172033]">{rec.datasetName}</span>{' '}
                          <span className="font-mono text-[10px] text-[#5B6B86]">
                            ({rec.modelId} · {rec.dataOrigin})
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-[#1E3A9A]">
                          RMSE {rec.metrics.rmse} · {rec.validationOutcome}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
