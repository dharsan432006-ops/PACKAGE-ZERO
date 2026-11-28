import { AlertTriangle, CheckCircle2, Lock, Scale } from 'lucide-react';
import React, { useState } from 'react';
import { useWorkspace } from '../context/WorkspaceContext';
import { SYNTHETIC_DEMO_VERIFICATION_INPUT } from '../shared/seedData';
import type {
  DataOrigin,
  MassUnit,
  SampleBasis,
  VerificationInput,
  VerificationResult,
} from '../shared/types';

export function VerificationPage() {
  const { can, apiFetch, materials, verifications, activeVerification, addVerification } =
    useWorkspace();

  const canSubmit = can('verification:submit');

  const [form, setForm] = useState<VerificationInput>(
    activeVerification?.input || SYNTHETIC_DEMO_VERIFICATION_INPUT
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(activeVerification?.id || null);

  const displayedResult =
    verifications.find((v) => v.id === selectedId) || activeVerification || null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      const data = await apiFetch<{ verification: VerificationResult }>(
        '/api/engines/verification',
        {
          method: 'POST',
          body: JSON.stringify(form),
        }
      );
      addVerification(data.verification);
      setSelectedId(data.verification.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const loadSyntheticDemo = () => {
    setForm({ ...SYNTHETIC_DEMO_VERIFICATION_INPUT });
  };

  const loadBelowLodPreset = () => {
    setForm({
      runId: 'DEMO-CLEAN-BELOW-LOD',
      materialId: 'mat-alginate-ca',
      dataOrigin: 'SYNTHETIC_DEMO',
      initialMassG: 120.0,
      recoveredMassG: 119.52,
      measuredResidualMassG: 0.04,
      balanceUncertaintyG: 0.05,
      analyticalLodMgPerKg: 500,
      analyticalLoqMgPerKg: 1500,
      acceptanceTolerancePct: 1.0,
      gcmsPerformed: true,
      ftirPerformed: true,
      electronicTracesDetected: false,
      informationReadbackCleared: true,
      energyConsumedKJ: 54.0,
      environmentalReleaseConfirmed: true,
      operatorNotes:
        'Synthetic comparison scenario demonstrating mass closure within 1.0% tolerance and residual below 500 ppm LOD.',
    });
  };

  const statusColors: Record<string, string> = {
    VERIFIED_WITHIN_DETECTION_LIMITS: 'border-emerald-200 bg-emerald-50 text-[#059669]',
    FAILED_MASS_BALANCE: 'border-red-200 bg-red-50 text-[#DC2626]',
    NOT_VERIFIED: 'border-red-200 bg-red-50 text-[#DC2626]',
    INCONCLUSIVE: 'border-amber-200 bg-amber-50 text-[#D97706]',
    INSUFFICIENT_EVIDENCE: 'border-amber-200 bg-amber-50 text-[#D97706]',
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#D8E6FB] pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172033]">
            Zero-Trace Mass-Balance & Analytical Verification Lab
          </h1>
          <p className="mt-1 text-sm text-[#5B6B86]">
            Enforces m₀ = m_recovered + m_residual + m_unaccounted, NIST RSS uncertainty
            propagation, and calibrated LOD/LOQ classification.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadSyntheticDemo}
            className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-[#D97706] hover:bg-amber-100 whitespace-nowrap shrink-0"
          >
            Load Synthetic 120 g Failure Demo
          </button>
          <button
            type="button"
            onClick={loadBelowLodPreset}
            className="rounded-xl border border-[#D8E6FB] bg-white px-3.5 py-2 text-xs font-semibold text-[#1E3A9A] hover:border-[#1E3A9A] hover:bg-[#EEF4FF] whitespace-nowrap shrink-0"
          >
            Load Below-LOD Preset
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-[#DC2626]">
          {error}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Left: Input Assay Form */}
        <form
          onSubmit={handleSubmit}
          className="pz-card space-y-4 p-5 text-xs xl:col-span-5"
        >
          <div className="flex items-center justify-between border-b border-[#E4EEFD] pb-2.5">
            <h2 className="font-display text-sm font-bold text-[#172033] uppercase">
              Gravimetric & Spectroscopic Assay Input
            </h2>
            {!canSubmit && (
              <span className="flex items-center gap-1 text-[#D97706]">
                <Lock className="h-3.5 w-3.5" /> Read-only
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#5B6B86]">Run / Sample ID</label>
              <input
                required
                value={form.runId}
                onChange={(e) => setForm({ ...form, runId: e.target.value })}
                className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-medium text-[#5B6B86]">Data Origin Tag</label>
              <select
                value={form.dataOrigin}
                onChange={(e) => setForm({ ...form, dataOrigin: e.target.value as DataOrigin })}
                className="mt-1 w-full rounded-xl border border-[#D8E6FB] bg-white px-2.5 py-1.5 focus:border-[#1E3A9A] focus:outline-none"
              >
                <option value="SYNTHETIC_DEMO">SYNTHETIC DEMO</option>
                <option value="MEASURED_LAB">MEASURED LAB</option>
                <option value="CALCULATED_SIMULATION">CALCULATED SIMULATION</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-medium text-[#5B6B86]">Material Evaluated</label>
            <select
              value={form.materialId}
              onChange={(e) => setForm({ ...form, materialId: e.target.value })}
              className="mt-1 w-full rounded-xl border border-[#D8E6FB] bg-white px-2.5 py-1.5 focus:border-[#1E3A9A] focus:outline-none"
            >
              {materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-[#5B6B86]">Mass Unit</label>
              <select
                value={form.massUnit || 'g'}
                onChange={(e) => setForm({ ...form, massUnit: e.target.value as MassUnit })}
                className="mt-1 w-full rounded-xl border border-[#D8E6FB] bg-white px-2 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
              >
                <option value="g">g (grams)</option>
                <option value="kg">kg (kilograms)</option>
                <option value="mg">mg (milligrams)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5B6B86]">Initial Basis</label>
              <select
                value={form.sampleBasis || 'DRY_BASIS'}
                onChange={(e) =>
                  setForm({ ...form, sampleBasis: e.target.value as SampleBasis })
                }
                className="mt-1 w-full rounded-xl border border-[#D8E6FB] bg-white px-2 py-1.5 text-[11px] focus:border-[#1E3A9A] focus:outline-none"
              >
                <option value="DRY_BASIS">Dry Basis</option>
                <option value="AS_RECEIVED">As Received</option>
                <option value="OVEN_DRIED">Oven Dried</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5B6B86]">Recovered Basis</label>
              <select
                value={form.recoveredSampleBasis || form.sampleBasis || 'DRY_BASIS'}
                onChange={(e) =>
                  setForm({ ...form, recoveredSampleBasis: e.target.value as SampleBasis })
                }
                className="mt-1 w-full rounded-xl border border-[#D8E6FB] bg-white px-2 py-1.5 text-[11px] focus:border-[#1E3A9A] focus:outline-none"
              >
                <option value="DRY_BASIS">Dry Basis</option>
                <option value="AS_RECEIVED">As Received</option>
                <option value="OVEN_DRIED">Oven Dried</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block font-medium text-[#5B6B86]">
                Initial m₀ ({form.massUnit || 'g'})
              </label>
              <input
                type="number"
                step="0.001"
                min="0.001"
                value={form.initialMassG}
                onChange={(e) => setForm({ ...form, initialMassG: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-medium text-[#5B6B86]">
                Recovered ({form.massUnit || 'g'})
              </label>
              <input
                type="number"
                step="0.001"
                min="0"
                value={form.recoveredMassG}
                onChange={(e) => setForm({ ...form, recoveredMassG: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-medium text-[#5B6B86]">
                Residual ({form.massUnit || 'g'})
              </label>
              <input
                type="number"
                step="0.001"
                min="0"
                value={form.measuredResidualMassG}
                onChange={(e) =>
                  setForm({ ...form, measuredResidualMassG: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            <div>
              <label className="block text-[11px] font-medium text-[#5B6B86]">
                Balance σ ({form.massUnit || 'g'})
              </label>
              <input
                type="number"
                step="0.001"
                min="0.001"
                value={form.balanceUncertaintyG}
                onChange={(e) =>
                  setForm({ ...form, balanceUncertaintyG: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5B6B86]">Sampling σ (g)</label>
              <input
                type="number"
                step="0.001"
                min="0"
                value={form.samplingUncertaintyG ?? ''}
                placeholder="0.12"
                onChange={(e) =>
                  setForm({
                    ...form,
                    samplingUncertaintyG:
                      e.target.value === '' ? undefined : Number(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5B6B86]">LOD (ppm)</label>
              <input
                type="number"
                step="1"
                min="1"
                value={form.analyticalLodMgPerKg}
                onChange={(e) =>
                  setForm({ ...form, analyticalLodMgPerKg: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5B6B86]">LOQ (ppm)</label>
              <input
                type="number"
                step="1"
                min="1"
                value={form.analyticalLoqMgPerKg}
                onChange={(e) =>
                  setForm({ ...form, analyticalLoqMgPerKg: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5B6B86]">Tol. (%)</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                max="100"
                value={form.acceptanceTolerancePct}
                onChange={(e) =>
                  setForm({ ...form, acceptanceTolerancePct: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-xl border border-[#D8E6FB] px-2 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 border-t border-[#E4EEFD] pt-3">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.gcmsPerformed}
                onChange={(e) => setForm({ ...form, gcmsPerformed: e.target.checked })}
                className="accent-[#1E3A9A]"
              />
              GC-MS Volatile Assay Done
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.ftirPerformed}
                onChange={(e) => setForm({ ...form, ftirPerformed: e.target.checked })}
                className="accent-[#1E3A9A]"
              />
              FTIR-ATR Assay Done
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.environmentalReleaseConfirmed}
                onChange={(e) =>
                  setForm({ ...form, environmentalReleaseConfirmed: e.target.checked })
                }
                className="accent-[#1E3A9A]"
              />
              Containment / Release Checked
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.informationReadbackCleared}
                onChange={(e) =>
                  setForm({ ...form, informationReadbackCleared: e.target.checked })
                }
                className="accent-[#1E3A9A]"
              />
              Data Readback Cleared
            </label>
            <label className="col-span-2 flex items-center gap-2 text-[#D97706]">
              <input
                type="checkbox"
                checked={form.electronicTracesDetected}
                onChange={(e) => setForm({ ...form, electronicTracesDetected: e.target.checked })}
                className="accent-[#DC2626]"
              />
              Persistent electronic/metallic conductor traces detected
            </label>
          </div>

          <div>
            <label className="block font-medium text-[#5B6B86]">Operator Assay Notes</label>
            <textarea
              rows={2}
              value={form.operatorNotes}
              onChange={(e) => setForm({ ...form, operatorNotes: e.target.value })}
              className="mt-1 w-full rounded-xl border border-[#D8E6FB] p-2.5 text-xs focus:border-[#1E3A9A] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={!canSubmit || submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1E3A9A] py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#172E7D] disabled:bg-slate-300"
          >
            <Scale className="h-4 w-4" />
            {submitting ? 'Computing Mass Balance...' : 'Evaluate & Record Verification Assay'}
          </button>
        </form>

        {/* Right: Verification Result & Step-by-Step Math */}
        <div className="space-y-5 xl:col-span-7">
          {displayedResult ? (
            <div className="pz-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4EEFD] pb-4">
                <div>
                  <div className="font-mono text-[11px] font-semibold text-[#5B6B86]">
                    {displayedResult.input.runId} · {displayedResult.input.dataOrigin} ·{' '}
                    {displayedResult.modelVersion} · Basis:{' '}
                    {displayedResult.sampleBasis || 'DRY_BASIS'} · Normalized:{' '}
                    {displayedResult.normalizedUnits || 'g'}
                  </div>
                  <h2 className="mt-1 font-display text-lg font-bold text-[#172033]">
                    Mass-Balance Conservation & LOD Evaluation
                  </h2>
                </div>
                <div
                  className={`rounded-xl border px-3 py-1.5 font-mono text-xs font-bold ${
                    statusColors[displayedResult.status] || 'border-[#D8E6FB]'
                  }`}
                >
                  {displayedResult.status}
                </div>
              </div>

              {/* Mass Partition Bar */}
              <div className="mt-4">
                <div className="flex justify-between text-xs text-[#5B6B86] font-mono tabular-nums">
                  <span>Initial: {displayedResult.input.initialMassG} g</span>
                  <span>
                    Recovered: {displayedResult.input.recoveredMassG} g · Residual:{' '}
                    {displayedResult.input.measuredResidualMassG} g · Unaccounted:{' '}
                    {displayedResult.unaccountedMassG} g ({displayedResult.massDiscrepancyPct}%)
                  </span>
                </div>
                <div className="mt-2 flex h-4 w-full overflow-hidden rounded-full border border-[#D8E6FB] bg-[#F2F7FF]">
                  <div
                    className="bg-[#059669]"
                    style={{
                      width: `${Math.min(
                        100,
                        (displayedResult.input.recoveredMassG /
                          Math.max(0.01, displayedResult.input.initialMassG)) *
                          100
                      )}%`,
                    }}
                    title="Recovered Mass"
                  />
                  <div
                    className="bg-[#F59E0B]"
                    style={{
                      width: `${Math.min(
                        100,
                        (displayedResult.input.measuredResidualMassG /
                          Math.max(0.01, displayedResult.input.initialMassG)) *
                          100
                      )}%`,
                    }}
                    title="Measured Residual"
                  />
                  <div
                    className="bg-[#DC2626]"
                    style={{
                      width: `${Math.min(
                        100,
                        (Math.max(0, displayedResult.unaccountedMassG) /
                          Math.max(0.01, displayedResult.input.initialMassG)) *
                          100
                      )}%`,
                    }}
                    title="Unaccounted Mass"
                  />
                </div>
              </div>

              {/* Quantitative Metrics */}
              <div className="mt-4 grid grid-cols-2 gap-3 text-xs font-mono tabular-nums sm:grid-cols-4">
                <div className="rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] p-2.5">
                  <div className="font-sans text-[11px] text-[#5B6B86]">Unaccounted Mass</div>
                  <div className="mt-0.5 text-sm font-bold text-[#172033]">
                    {displayedResult.unaccountedMassG} g
                  </div>
                </div>
                <div className="rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] p-2.5">
                  <div className="font-sans text-[11px] text-[#5B6B86]">Discrepancy</div>
                  <div
                    className={`mt-0.5 text-sm font-bold ${
                      displayedResult.massDiscrepancyPct >
                      displayedResult.input.acceptanceTolerancePct
                        ? 'text-[#DC2626]'
                        : 'text-[#059669]'
                    }`}
                  >
                    {displayedResult.massDiscrepancyPct}% (lim{' '}
                    {displayedResult.input.acceptanceTolerancePct}%)
                  </div>
                </div>
                <div className="rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] p-2.5">
                  <div className="font-sans text-[11px] text-[#5B6B86]">Combined σ (95% CI)</div>
                  <div className="mt-0.5 text-sm font-bold text-[#172033]">
                    ±{displayedResult.propagatedUncertaintyG} g
                  </div>
                </div>
                <div className="rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] p-2.5">
                  <div className="font-sans text-[11px] text-[#5B6B86]">Residual Conc.</div>
                  <div className="mt-0.5 text-sm font-bold text-[#1E3A9A]">
                    {displayedResult.residualPpm} ppm
                  </div>
                </div>
              </div>

              {/* 4-Component Uncertainty Breakdown */}
              {displayedResult.uncertaintyBreakdown && (
                <div className="mt-3 rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#172033]">
                      Separated Quadrature Uncertainty Budget (NIST RSS)
                    </span>
                    <span className="font-mono text-[11px] text-[#5B6B86] tabular-nums">
                      95% CI: [{displayedResult.confidenceInterval95G[0]},{' '}
                      {displayedResult.confidenceInterval95G[1]}] g
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums sm:grid-cols-5">
                    <div className="rounded-xl border border-[#E4EEFD] bg-white px-2.5 py-1.5">
                      <div className="font-sans text-[10px] text-[#5B6B86]">Instrument</div>
                      <div className="font-semibold text-[#172033]">
                        ±{displayedResult.uncertaintyBreakdown.instrumentUncertaintyG} g
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#E4EEFD] bg-white px-2.5 py-1.5">
                      <div className="font-sans text-[10px] text-[#5B6B86]">Sampling</div>
                      <div className="font-semibold text-[#172033]">
                        ±{displayedResult.uncertaintyBreakdown.samplingUncertaintyG} g
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#E4EEFD] bg-white px-2.5 py-1.5">
                      <div className="font-sans text-[10px] text-[#5B6B86]">Model</div>
                      <div className="font-semibold text-[#172033]">
                        ±{displayedResult.uncertaintyBreakdown.modelUncertaintyG} g
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#E4EEFD] bg-white px-2.5 py-1.5">
                      <div className="font-sans text-[10px] text-[#5B6B86]">Parameter</div>
                      <div className="font-semibold text-[#172033]">
                        ±{displayedResult.uncertaintyBreakdown.parameterUncertaintyG} g
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#1E3A9A]/30 bg-[#EEF4FF] px-2.5 py-1.5">
                      <div className="font-sans text-[10px] text-[#1E3A9A]">Combined σ</div>
                      <div className="font-bold text-[#1E3A9A]">
                        ±{displayedResult.uncertaintyBreakdown.combinedUncertaintyG} g
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Analytical LOD/LOQ Interpretation */}
              <div className="mt-4 rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] p-3 text-xs">
                <div className="font-semibold text-[#172033]">
                  Analytical Limit Interpretation (LOD {displayedResult.input.analyticalLodMgPerKg}{' '}
                  ppm / LOQ {displayedResult.input.analyticalLoqMgPerKg} ppm)
                </div>
                <p className="mt-1 text-[#172033]">{displayedResult.analyticalInterpretation}</p>
              </div>

              {/* Rationale & Calculation Steps */}
              <div className="mt-4 grid gap-4 md:grid-cols-2 text-xs">
                <div>
                  <div className="font-semibold text-[#172033]">Status Rationale</div>
                  <ul className="mt-1.5 space-y-1.5 text-[#5B6B86]">
                    {displayedResult.statusRationale.map((r, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        {displayedResult.status === 'VERIFIED_WITHIN_DETECTION_LIMITS' ? (
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#059669]" />
                        ) : (
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D97706]" />
                        )}
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>
                  {displayedResult.missingEvidenceFlags.length > 0 && (
                    <div className="mt-3 text-[#D97706]">
                      <strong>Missing Evidence:</strong>{' '}
                      {displayedResult.missingEvidenceFlags.join('; ')}
                    </div>
                  )}
                </div>

                <div>
                  <div className="font-semibold text-[#172033]">Explicit Calculation Steps</div>
                  <div className="mt-1.5 space-y-1 rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] p-2.5 font-mono text-[11px] text-[#172033]">
                    {displayedResult.calculationSteps.map((step, i) => (
                      <div key={i}>{step}</div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Uncertainty Methodology & Methodological Limitations */}
              {(displayedResult.uncertaintyMethodology ||
                (displayedResult.limitations && displayedResult.limitations.length > 0)) && (
                <div className="mt-4 grid gap-4 border-t border-[#E4EEFD] pt-3 md:grid-cols-2 text-xs">
                  {displayedResult.uncertaintyMethodology && (
                    <div>
                      <div className="font-semibold text-[#172033]">Uncertainty Methodology</div>
                      <p className="mt-1 text-[#5B6B86]">
                        {displayedResult.uncertaintyMethodology}
                      </p>
                    </div>
                  )}
                  {displayedResult.limitations && displayedResult.limitations.length > 0 && (
                    <div>
                      <div className="font-semibold text-[#D97706]">Methodological Limitations</div>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-[#5B6B86]">
                        {displayedResult.limitations.map((lim, i) => (
                          <li key={i}>{lim}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[#D8E6FB] bg-white p-8 text-center text-xs text-[#5B6B86]">
              No verification assay selected. Submit the form on the left or load the Synthetic 120 g
              Failure Demo.
            </div>
          )}

          {/* Verification Ledger */}
          <div className="pz-card p-5">
            <h3 className="font-display text-sm font-bold text-[#172033] uppercase">
              Stored Verification Ledger ({verifications.length})
            </h3>
            {verifications.length === 0 ? (
              <div className="mt-3 text-xs text-[#5B6B86]">No verification records stored yet.</div>
            ) : (
              <div className="mt-3 divide-y divide-[#E4EEFD] text-xs">
                {verifications.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedId(v.id)}
                    className={`flex w-full flex-wrap items-center justify-between gap-2 rounded-xl py-2.5 text-left transition-colors ${
                      displayedResult?.id === v.id ? 'bg-[#EEF4FF] px-3' : 'hover:bg-[#F2F7FF] px-3'
                    }`}
                  >
                    <div>
                      <span className="font-mono font-semibold text-[#172033]">
                        {v.input.runId}
                      </span>{' '}
                      <span className="text-[#5B6B86]">· {v.input.dataOrigin}</span>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
                      <span>{v.massDiscrepancyPct}% discr.</span>
                      <span className="font-semibold text-[#1E3A9A]">{v.status}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
