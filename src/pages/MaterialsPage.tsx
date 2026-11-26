import { ArrowUpDown, BookOpen, Check, FlaskConical, GitCompare, Plus, Search } from 'lucide-react';
import React, { useMemo, useState } from 'react';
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
import type { EpistemicCategory, MaterialCandidate } from '../shared/types';

type MaterialTab = 'catalogue' | 'compare' | 'models';
type SortKey = 'name' | 'densityGPerCm3' | 'youngsModulusMPa' | 'formationEnergyJPerG';

export function MaterialsPage() {
  const {
    can,
    materials,
    addCustomMaterial,
    models,
    packageConfig,
    setPackageConfig,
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
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172033]">
            Material Intelligence & Scientific Model Registry
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Literature-grounded polymer/electronic entries, side-by-side property trade-offs, and
            explicit computational model documentation.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white p-1">
          <button
            type="button"
            onClick={() => setTab('catalogue')}
            className={`flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'catalogue'
                ? 'bg-[#0891B2] text-white'
                : 'text-[#64748B] hover:text-[#172033]'
            }`}
          >
            <FlaskConical className="h-3.5 w-3.5" />
            Catalogue ({materials.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('compare')}
            className={`flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'compare'
                ? 'bg-[#0891B2] text-white'
                : 'text-[#64748B] hover:text-[#172033]'
            }`}
          >
            <GitCompare className="h-3.5 w-3.5" />
            Comparison Lab
          </button>
          <button
            type="button"
            onClick={() => setTab('models')}
            className={`flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'models'
                ? 'bg-[#0891B2] text-white'
                : 'text-[#64748B] hover:text-[#172033]'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Model Registry ({models.length})
          </button>
        </div>
      </div>

      {/* TAB 1: MATERIAL CATALOGUE */}
      {tab === 'catalogue' && (
        <div className="space-y-5">
          {/* Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-white p-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-[240px]">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search polymer, notation, class..."
                  className="w-full rounded border border-[#E2E8F0] bg-[#F7F9FC] py-1.5 pr-3 pl-8 text-xs text-[#172033] focus:border-[#0891B2] focus:bg-white focus:outline-none"
                />
              </div>

              <select
                value={epistemicFilter}
                onChange={(e) => setEpistemicFilter(e.target.value)}
                className="rounded border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-[#172033]"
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
                className="flex items-center gap-1.5 rounded border border-[#0891B2] px-3 py-1.5 text-xs font-semibold text-[#0891B2] hover:bg-cyan-50 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Custom Candidate
              </button>
            )}
          </div>

          {showAddForm && canWriteMaterial && (
            <form
              onSubmit={handleAddCandidate}
              className="grid gap-3 rounded-lg border border-cyan-200 bg-white p-4 text-xs sm:grid-cols-3"
            >
              <input
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Candidate name (e.g., Starch-Glycerol Film)"
                className="rounded border border-[#E2E8F0] px-2.5 py-1.5"
              />
              <input
                value={newClass}
                onChange={(e) => setNewClass(e.target.value)}
                placeholder="Polymer class"
                className="rounded border border-[#E2E8F0] px-2.5 py-1.5"
              />
              <input
                value={newProvenance}
                onChange={(e) => setNewProvenance(e.target.value)}
                placeholder="Literature / lab provenance note"
                className="rounded border border-[#E2E8F0] px-2.5 py-1.5"
              />
              <input
                type="number"
                step="0.01"
                value={newDensity}
                onChange={(e) => setNewDensity(e.target.value)}
                placeholder="Density g/cm³"
                className="rounded border border-[#E2E8F0] px-2.5 py-1.5 font-mono"
              />
              <input
                type="number"
                value={newModulus}
                onChange={(e) => setNewModulus(e.target.value)}
                placeholder="Young's Modulus MPa"
                className="rounded border border-[#E2E8F0] px-2.5 py-1.5 font-mono"
              />
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  value={newEnergy}
                  onChange={(e) => setNewEnergy(e.target.value)}
                  placeholder="Form. Energy J/g"
                  className="w-full rounded border border-[#E2E8F0] px-2.5 py-1.5 font-mono"
                />
                <button
                  type="submit"
                  className="rounded bg-[#0891B2] px-3 py-1.5 font-semibold text-white whitespace-nowrap shrink-0"
                >
                  Save
                </button>
              </div>
            </form>
          )}

          {/* Master Table + Detail Inspector */}
          <div className="grid gap-6 xl:grid-cols-12">
            <div className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white xl:col-span-7">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E8F0] bg-[#F7F9FC] text-[#64748B]">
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
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredMaterials.map((m) => {
                      const isSel = selectedMaterial?.id === m.id;
                      const isActive = packageConfig.materialId === m.id;
                      return (
                        <tr
                          key={m.id}
                          onClick={() => setSelectedId(m.id)}
                          className={`cursor-pointer transition-colors ${
                            isSel ? 'bg-cyan-50/70' : 'hover:bg-[#F7F9FC]'
                          }`}
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-xs border border-slate-300"
                                style={{ backgroundColor: m.colorHex }}
                              />
                              <span className="font-semibold text-[#172033]">{m.name}</span>
                              {isActive && (
                                <span className="font-mono text-[10px] font-semibold text-[#0891B2]">
                                  [ACTIVE]
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#64748B]">{m.polymerClass}</div>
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
                          <td className="px-3 py-3 font-mono text-[10px] text-[#64748B]">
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
              <div className="space-y-4 rounded-lg border border-[#E2E8F0] bg-white p-5 xl:col-span-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
                  <div>
                    <div className="font-mono text-[11px] font-semibold text-[#0891B2]">
                      {selectedMaterial.epistemicCategory.replace(/_/g, ' ')} ·{' '}
                      {selectedMaterial.dataOrigin.replace(/_/g, ' ')}
                    </div>
                    <h2 className="mt-1 font-display text-lg font-bold text-[#172033]">
                      {selectedMaterial.name}
                    </h2>
                    <div className="mt-0.5 font-mono text-xs text-[#64748B]">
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
                      className="flex items-center gap-1 rounded bg-[#0891B2] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0E7490] whitespace-nowrap shrink-0"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Use in Designer
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded border border-[#E2E8F0] bg-[#F7F9FC] p-2.5">
                    <div className="text-[#64748B]">Young&apos;s Modulus / Yield</div>
                    <div className="mt-0.5 font-mono font-semibold text-[#172033]">
                      {fmtVal(selectedMaterial.youngsModulusMPa, 'MPa')} ·{' '}
                      {fmtVal(selectedMaterial.yieldStrengthMPa, 'MPa')}
                    </div>
                  </div>
                  <div className="rounded border border-[#E2E8F0] bg-[#F7F9FC] p-2.5">
                    <div className="text-[#64748B]">Tg / Ceiling Temp</div>
                    <div className="mt-0.5 font-mono font-semibold text-[#172033]">
                      {fmtVal(selectedMaterial.glassTransitionC, '°C')} /{' '}
                      {fmtVal(selectedMaterial.ceilingTempC, '°C')}
                    </div>
                  </div>
                  <div className="rounded border border-[#E2E8F0] bg-[#F7F9FC] p-2.5">
                    <div className="text-[#64748B]">Arrhenius Ea / Baseline k</div>
                    <div className="mt-0.5 font-mono font-semibold text-[#172033]">
                      {fmtVal(selectedMaterial.activationEnergyKJPerMol, 'kJ/mol')} ·{' '}
                      {selectedMaterial.baselineRateKPerMin} min⁻¹
                    </div>
                  </div>
                  <div className="rounded border border-[#E2E8F0] bg-[#F7F9FC] p-2.5">
                    <div className="text-[#64748B]">WVTR / Moisture</div>
                    <div className="mt-0.5 font-mono font-semibold text-[#172033]">
                      {fmtVal(selectedMaterial.wvtrGPerM2Day, 'g/m²·d')} ({selectedMaterial.moistureSensitivity})
                    </div>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <div>
                    <span className="font-semibold text-[#172033]">Trigger Conditions: </span>
                    <span className="text-[#64748B]">{selectedMaterial.triggerConditions}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-[#172033]">Known Byproducts: </span>
                    <span className="text-[#64748B]">
                      {selectedMaterial.knownByproducts.join('; ')}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-[#D97706]">Limitations: </span>
                    <span className="text-[#64748B]">{selectedMaterial.limitations}</span>
                  </div>
                </div>

                <div className="border-t border-[#E2E8F0] pt-3">
                  <div className="text-xs font-bold text-[#172033]">
                    Literature Citations & Provenance
                  </div>
                  <p className="mt-1 text-xs text-[#64748B]">{selectedMaterial.dataProvenance}</p>
                  {selectedMaterial.references.length > 0 && (
                    <div className="mt-2 space-y-2">
                      {selectedMaterial.references.map((ref, i) => (
                        <div
                          key={i}
                          className="rounded border border-[#E2E8F0] bg-[#F7F9FC] p-2.5 text-[11px]"
                        >
                          <div className="font-semibold text-[#172033]">{ref.title}</div>
                          <div className="mt-0.5 text-[#64748B]">
                            {ref.authors} · {ref.venue} ({ref.year})
                          </div>
                          <div className="mt-0.5 font-mono text-[10px] text-[#0891B2]">
                            Supports: {ref.supportedProperties}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MATERIAL COMPARISON LAB */}
      {tab === 'compare' && (
        <div className="space-y-5">
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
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
                    className={`rounded border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-[#0891B2] bg-cyan-50 font-semibold text-[#0891B2]'
                        : 'border-[#E2E8F0] bg-[#F7F9FC] text-[#64748B] hover:text-[#172033]'
                    }`}
                  >
                    {m.name.split(' (')[0]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E8F0] bg-[#F7F9FC] text-[#64748B]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Property</th>
                  {comparedMaterials.map((m) => (
                    <th key={m.id} className="px-4 py-3 font-semibold text-[#172033]">
                      {m.name.split(' (')[0]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] font-mono tabular-nums">
                <tr>
                  <td className="px-4 py-2.5 font-sans font-medium text-[#64748B]">Epistemic Class</td>
                  {comparedMaterials.map((m) => (
                    <td key={m.id} className="px-4 py-2.5 text-[11px]">
                      {m.epistemicCategory.replace(/_/g, ' ')}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans font-medium text-[#64748B]">Density (g/cm³)</td>
                  {comparedMaterials.map((m) => (
                    <td key={m.id} className="px-4 py-2.5">{m.densityGPerCm3}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans font-medium text-[#64748B]">Young&apos;s Modulus (MPa)</td>
                  {comparedMaterials.map((m) => (
                    <td key={m.id} className="px-4 py-2.5">{fmtVal(m.youngsModulusMPa)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans font-medium text-[#64748B]">Yield Strength (MPa)</td>
                  {comparedMaterials.map((m) => (
                    <td key={m.id} className="px-4 py-2.5">{fmtVal(m.yieldStrengthMPa)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans font-medium text-[#64748B]">Glass Transition Tg (°C)</td>
                  {comparedMaterials.map((m) => (
                    <td key={m.id} className="px-4 py-2.5">{fmtVal(m.glassTransitionC)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans font-medium text-[#64748B]">Formation Energy (J/g)</td>
                  {comparedMaterials.map((m) => (
                    <td key={m.id} className="px-4 py-2.5">{m.formationEnergyJPerG}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans font-medium text-[#64748B]">Activation Energy Ea (kJ/mol)</td>
                  {comparedMaterials.map((m) => (
                    <td key={m.id} className="px-4 py-2.5">{fmtVal(m.activationEnergyKJPerMol)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans font-medium text-[#64748B]">WVTR (g/m²·day)</td>
                  {comparedMaterials.map((m) => (
                    <td key={m.id} className="px-4 py-2.5">{fmtVal(m.wvtrGPerM2Day)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans font-medium text-[#64748B]">Key Limitation</td>
                  {comparedMaterials.map((m) => (
                    <td key={m.id} className="px-4 py-2.5 font-sans text-[11px] text-[#64748B]">
                      {m.limitations}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

          <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
            <h3 className="font-display text-sm font-bold text-[#172033]">
              Formation Enthalpy (J/g) & Scaled Density Comparison
            </h3>
            <div className="mt-3 h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={comparisonChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#64748B', fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="formationEnergyJPerG" name="Formation Energy (J/g)" fill="#0891B2" />
                  <Bar dataKey="densityScaled" name="Density × 100 (g/cm³)" fill="#2563EB" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SCIENTIFIC MODEL REGISTRY */}
      {tab === 'models' && (
        <div className="grid gap-4 lg:grid-cols-2">
          {models.map((mod) => (
            <div key={mod.modelId} className="rounded-lg border border-[#E2E8F0] bg-white p-5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-[#0891B2]">
                  {mod.modelId} (v{mod.version})
                </span>
                <span className="font-mono text-[11px] font-semibold text-[#059669]">
                  {mod.validationStatus.replace(/_/g, ' ')}
                </span>
              </div>
              <h3 className="mt-1.5 font-display text-base font-bold text-[#172033]">
                {mod.modelName}
              </h3>

              <div className="mt-3 rounded border border-[#E2E8F0] bg-[#F7F9FC] p-2.5 font-mono text-[11px] text-[#172033]">
                {mod.equation}
              </div>

              <div className="mt-3 space-y-1.5 text-[#64748B]">
                <div>
                  <strong className="text-[#172033]">Inputs:</strong> {mod.inputUnits}
                </div>
                <div>
                  <strong className="text-[#172033]">Outputs:</strong> {mod.outputUnits}
                </div>
                <div>
                  <strong className="text-[#172033]">Validity Domain:</strong> {mod.validityRange}
                </div>
              </div>

              <div className="mt-3 grid gap-3 border-t border-[#E2E8F0] pt-3 sm:grid-cols-2">
                <div>
                  <div className="font-semibold text-[#172033]">Assumptions</div>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-[#64748B]">
                    {mod.assumptions.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="font-semibold text-[#D97706]">Limitations</div>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-[#64748B]">
                    {mod.limitations.map((l, i) => (
                      <li key={i}>{l}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
