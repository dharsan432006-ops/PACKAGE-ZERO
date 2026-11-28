import { AlertTriangle, CheckCircle2, Copy, Lock, Plus, ShieldCheck } from 'lucide-react';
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
import type { DataOrigin, ExperimentProtocol, LabMeasurement } from '../shared/types';

export function ExperimentsPage() {
  const {
    can,
    apiFetch,
    actorName,
    activeRoles,
    materials,
    experiments,
    setExperiments,
    simulations,
    appendAuditLog,
  } = useWorkspace();

  const canCreate = can('experiment:create');
  const canApprove = can('experiment:approve');
  const canRecord = can('measurement:record');
  const canViewConfidential = can('confidential:view');

  const visibleExperiments = useMemo(
    () => experiments.filter((e) => !e.isConfidential || canViewConfidential),
    [experiments, canViewConfidential]
  );

  const [selectedExpId, setSelectedExpId] = useState<string>(visibleExperiments[0]?.id || '');
  const selectedExp =
    visibleExperiments.find((e) => e.id === selectedExpId) || visibleExperiments[0] || null;

  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [hypothesis, setHypothesis] = useState('');
  const [objective, setObjective] = useState('');
  const [materialId, setMaterialId] = useState(materials[0].id);
  const [attachedSimId, setAttachedSimId] = useState('');
  const [isConfidential, setIsConfidential] = useState(false);

  // Lab measurement form state
  const [sampleCode, setSampleCode] = useState('LAB-01A');
  const [measOrigin, setMeasOrigin] = useState<DataOrigin>('MEASURED_LAB');
  const [tempC, setTempC] = useState('35');
  const [rhPct, setRhPct] = useState('50');
  const [mInit, setMInit] = useState('45.0');
  const [mRec, setMRec] = useState('42.1');
  const [mRes, setMRes] = useState('2.4');
  const [simPredRes, setSimPredRes] = useState('');
  const [instrument, setInstrument] = useState('Analytical Balance ±0.1 mg');
  const [anomalyFlag, setAnomalyFlag] = useState(false);
  const [anomalyNotes, setAnomalyNotes] = useState('');
  const [contraText, setContraText] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const authorizeBackendAction = async (
    actionType: 'CREATE' | 'EDIT_PROTOCOL' | 'APPROVE' | 'RECORD_MEASUREMENT',
    experiment?: ExperimentProtocol
  ) => {
    const res = await apiFetch<{ authorized: boolean; auditEntry: any }>(
      '/api/experiments/authorize-action',
      {
        method: 'POST',
        body: JSON.stringify({ actionType, experiment }),
      }
    );
    if (res.auditEntry) appendAuditLog(res.auditEntry);
  };

  const handleCreateProtocol = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    try {
      const next: ExperimentProtocol = {
        id: `exp-${Date.now().toString(36)}`,
        title: title.trim(),
        hypothesis: hypothesis.trim(),
        objective: objective.trim() || 'Empirical validation of modeled kinetic parameters.',
        materialId,
        epistemicCategory: 'EXPERIMENTAL_HYPOTHESIS',
        dataOrigin: 'MEASURED_LAB',
        independentVariables: ['Temperature (°C)', 'Time (min)'],
        dependentVariables: ['Recovered mass (g)', 'Residual mass (g)'],
        controlConditions: 'Baseline conditioned sample at 23 °C / 50% RH.',
        procedureSteps: ['Condition sample', 'Execute protocol', 'Record analytical balance mass'],
        measurementInstruments: ['Analytical Balance ±0.1 mg', 'FTIR-ATR'],
        expectedOutcomes: 'Mass balance closure within 1.5%.',
        failureCriteria: 'Unaccounted mass > 2.0% or persistent insoluble film.',
        safetyConsiderations: 'Standard PPE and containment hood.',
        attachedSimulationId: attachedSimId || undefined,
        modelVersion: '2.1.0',
        datasetVersion: 'PZ-REF-2026.11',
        provenanceSnapshot: ['param-kin-ea-fallback', 'param-mc-zeroing-cov'],
        limitations: [
          'Experimental hypothesis requires independent gravimetric and spectroscopic replication before claiming kinetic calibration.',
        ],
        status: 'PENDING_REVIEW',
        isConfidential,
        createdBy: `${actorName} (${activeRoles[0]})`,
        updatedAt: new Date().toISOString(),
        measurements: [],
      };
      await authorizeBackendAction('CREATE', next);
      setExperiments((prev) => [next, ...prev]);
      setSelectedExpId(next.id);
      setShowCreate(false);
      setTitle('');
      setHypothesis('');
      setObjective('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to create protocol.');
    }
  };

  const handleSupervisorDecision = async (decision: 'APPROVED' | 'REJECTED') => {
    if (!selectedExp) return;
    setActionError(null);
    try {
      await authorizeBackendAction('APPROVE', selectedExp);
      setExperiments((prev) =>
        prev.map((e) =>
          e.id === selectedExp.id
            ? {
                ...e,
                status: decision,
                approvedBy: `${actorName} (${activeRoles[0]})`,
                updatedAt: new Date().toISOString(),
              }
            : e
        )
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Authorization denied.');
    }
  };

  const handleCloneProtocol = async () => {
    if (!selectedExp || !canCreate) return;
    setActionError(null);
    try {
      const cloned: ExperimentProtocol = {
        ...selectedExp,
        id: `exp-clone-${Date.now().toString(36)}`,
        title: `${selectedExp.title} (Clone)`,
        status: 'PENDING_REVIEW',
        approvedBy: undefined,
        contradictoryEvidence: undefined,
        createdBy: `${actorName} (${activeRoles[0]})`,
        updatedAt: new Date().toISOString(),
        measurements: [],
        modelVersion: selectedExp.modelVersion || '2.1.0',
        datasetVersion: selectedExp.datasetVersion || 'PZ-REF-2026.11',
      };
      await authorizeBackendAction('CREATE', cloned);
      setExperiments((prev) => [cloned, ...prev]);
      setSelectedExpId(cloned.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to clone protocol.');
    }
  };

  const handleRecordMeasurement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExp) return;
    setActionError(null);
    try {
      await authorizeBackendAction('RECORD_MEASUREMENT', selectedExp);
      const meas: LabMeasurement = {
        id: `meas-${Date.now().toString(36)}`,
        recordedAt: new Date().toISOString(),
        recordedBy: `${actorName} (${activeRoles[0]})`,
        sampleCode: sampleCode.trim(),
        dataOrigin: measOrigin,
        ambientTempC: Number(tempC),
        relativeHumidityPct: Number(rhPct),
        initialMassG: Number(mInit),
        recoveredMassG: Number(mRec),
        measuredResidualMassG: Number(mRes),
        simulatedPredictedResidualG: simPredRes ? Number(simPredRes) : undefined,
        instrumentUsed: instrument.trim(),
        anomalyFlagged: anomalyFlag,
        anomalyNotes: anomalyNotes.trim(),
      };
      setExperiments((prev) =>
        prev.map((exp) =>
          exp.id === selectedExp.id
            ? {
                ...exp,
                updatedAt: new Date().toISOString(),
                measurements: [meas, ...exp.measurements],
              }
            : exp
        )
      );
      setAnomalyNotes('');
      setAnomalyFlag(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to record measurement.');
    }
  };

  const handleSaveContradiction = async () => {
    if (!selectedExp || !contraText.trim()) return;
    setActionError(null);
    try {
      await authorizeBackendAction('EDIT_PROTOCOL', selectedExp);
      setExperiments((prev) =>
        prev.map((exp) =>
          exp.id === selectedExp.id
            ? {
                ...exp,
                contradictoryEvidence: contraText.trim(),
                updatedAt: new Date().toISOString(),
              }
            : exp
        )
      );
      setContraText('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to attach contradictory evidence.');
    }
  };

  // Paired Experimental vs Simulated metrics (only when paired predictions exist)
  const pairedStats = useMemo(() => {
    if (!selectedExp) return null;
    const paired = selectedExp.measurements.filter(
      (m) => typeof m.simulatedPredictedResidualG === 'number'
    );
    if (paired.length === 0) return null;
    const absErrs = paired.map((m) =>
      Math.abs(m.measuredResidualMassG - (m.simulatedPredictedResidualG as number))
    );
    const sqErrs = paired.map((m) =>
      Math.pow(m.measuredResidualMassG - (m.simulatedPredictedResidualG as number), 2)
    );
    const mae = absErrs.reduce((a, b) => a + b, 0) / paired.length;
    const rmse = Math.sqrt(sqErrs.reduce((a, b) => a + b, 0) / paired.length);
    return {
      count: paired.length,
      mae: Math.round(mae * 1000) / 1000,
      rmse: Math.round(rmse * 1000) / 1000,
      chartData: paired.map((m) => ({
        sample: m.sampleCode,
        measuredG: m.measuredResidualMassG,
        simulatedG: m.simulatedPredictedResidualG,
      })),
    };
  }, [selectedExp]);

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#D8E6FB] pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172033]">
            Experiments, Hypothesis Manager & Lab Comparison
          </h1>
          <p className="mt-1 text-sm text-[#5B6B86]">
            Design falsifiable protocols, attach simulation predictions, log gravimetric measurements,
            and compare experimental vs. simulated residuals.
          </p>
        </div>

        {canCreate ? (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="flex items-center gap-1.5 rounded-xl bg-[#1E3A9A] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#172E7D] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            New Hypothesis & Protocol
          </button>
        ) : (
          <div className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-[#D97706]">
            <Lock className="h-3.5 w-3.5" /> Protocol creation restricted
          </div>
        )}
      </div>

      {actionError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-[#DC2626]">
          {actionError}
        </div>
      )}

      {showCreate && canCreate && (
        <form
          onSubmit={handleCreateProtocol}
          className="pz-card space-y-3 p-5 text-xs"
        >
          <div className="font-display text-sm font-bold text-[#172033]">
            Author Falsifiable Research Protocol
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Protocol Title"
              className="rounded-xl border border-[#D8E6FB] px-3 py-2 focus:border-[#1E3A9A] focus:outline-none"
            />
            <select
              value={materialId}
              onChange={(e) => setMaterialId(e.target.value)}
              className="rounded-xl border border-[#D8E6FB] bg-white px-3 py-2 focus:border-[#1E3A9A] focus:outline-none"
            >
              {materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <textarea
            required
            rows={2}
            value={hypothesis}
            onChange={(e) => setHypothesis(e.target.value)}
            placeholder="Testable scientific hypothesis (with quantitative failure threshold)..."
            className="w-full rounded-xl border border-[#D8E6FB] p-2.5 focus:border-[#1E3A9A] focus:outline-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4">
              <select
                value={attachedSimId}
                onChange={(e) => setAttachedSimId(e.target.value)}
                className="rounded-xl border border-[#D8E6FB] bg-white px-2.5 py-1.5 focus:border-[#1E3A9A] focus:outline-none"
              >
                <option value="">Attach Simulation Run (optional)</option>
                {simulations.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id} ({s.materialName})
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={isConfidential}
                  onChange={(e) => setIsConfidential(e.target.checked)}
                  className="accent-[#1E3A9A]"
                />
                Confidential Pre-Publication Draft
              </label>
            </div>
            <button
              type="submit"
              className="rounded-xl bg-[#1E3A9A] px-4 py-2 font-semibold text-white shadow-sm hover:bg-[#172E7D]"
            >
              Submit for Review
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Left List */}
        <div className="space-y-3 xl:col-span-4">
          {visibleExperiments.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D8E6FB] bg-white p-6 text-center text-xs text-[#5B6B86]">
              No visible protocols in this workspace.
            </div>
          ) : (
            visibleExperiments.map((exp) => (
              <button
                key={exp.id}
                type="button"
                onClick={() => setSelectedExpId(exp.id)}
                className={`w-full rounded-2xl border p-4 text-left text-xs transition-all ${
                  selectedExp?.id === exp.id
                    ? 'border-[#1E3A9A] bg-[#EEF4FF] shadow-[0_12px_28px_-14px_rgba(30,58,154,0.22)]'
                    : 'border-[#D8E6FB] bg-white shadow-[0_10px_24px_-14px_rgba(30,58,154,0.12)] hover:border-[#93C5FD]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                  <span className="font-semibold text-[#1E3A9A]">{exp.status}</span>
                  <span className="text-[#5B6B86]">{exp.dataOrigin}</span>
                </div>
                <div className="mt-1 font-display text-sm font-bold text-[#172033]">
                  {exp.title}
                </div>
                <div className="mt-1 line-clamp-2 text-[#5B6B86]">{exp.hypothesis}</div>
                <div className="mt-2 font-mono text-[10px] text-[#5B6B86]">
                  {exp.measurements.length} measurement(s) · {exp.createdBy}
                </div>
              </button>
            ))
          )}
        </div>

        {/* Right Inspector */}
        {selectedExp && (
          <div className="space-y-5 xl:col-span-8">
            <div className="pz-card p-5 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4EEFD] pb-3">
                <div>
                  <div className="font-mono text-[11px] font-semibold text-[#1E3A9A]">
                    {selectedExp.id} · {selectedExp.status} · {selectedExp.dataOrigin}
                  </div>
                  <h2 className="mt-1 font-display text-lg font-bold text-[#172033]">
                    {selectedExp.title}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canCreate && (
                    <button
                      type="button"
                      onClick={handleCloneProtocol}
                      className="flex items-center gap-1 rounded-xl border border-[#D8E6FB] bg-white px-3 py-1.5 font-semibold text-[#1E3A9A] hover:border-[#1E3A9A] hover:bg-[#EEF4FF]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Clone Protocol
                    </button>
                  )}
                  {canApprove && selectedExp.status !== 'APPROVED' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleSupervisorDecision('APPROVED')}
                        className="flex items-center gap-1 rounded-xl bg-[#059669] px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Approve Protocol
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSupervisorDecision('REJECTED')}
                        className="rounded-xl border border-red-200 px-3 py-1.5 font-semibold text-[#DC2626] hover:bg-red-50"
                      >
                        Reject
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="mt-3 space-y-2">
                <div>
                  <strong className="text-[#172033]">Hypothesis:</strong>{' '}
                  <span className="text-[#5B6B86]">{selectedExp.hypothesis}</span>
                </div>
                <div>
                  <strong className="text-[#172033]">Failure Criteria:</strong>{' '}
                  <span className="text-[#D97706]">{selectedExp.failureCriteria}</span>
                </div>
                {(selectedExp.modelVersion || selectedExp.datasetVersion) && (
                  <div className="font-mono text-[11px] text-[#5B6B86]">
                    <strong className="font-sans text-[#172033]">Provenance Versions:</strong>{' '}
                    Model {selectedExp.modelVersion || 'N/A'} · Dataset{' '}
                    {selectedExp.datasetVersion || 'N/A'}
                    {selectedExp.provenanceSnapshot && selectedExp.provenanceSnapshot.length > 0
                      ? ` · Params: ${selectedExp.provenanceSnapshot.join(', ')}`
                      : ''}
                  </div>
                )}
                {selectedExp.limitations && selectedExp.limitations.length > 0 && (
                  <div>
                    <strong className="text-[#172033]">Protocol Limitations:</strong>{' '}
                    <span className="text-[#5B6B86]">{selectedExp.limitations.join(' ')}</span>
                  </div>
                )}
                {selectedExp.attachedSimulationId && (
                  <div>
                    <strong className="text-[#172033]">Attached Simulation:</strong>{' '}
                    <span className="font-mono text-[#1E3A9A]">
                      {selectedExp.attachedSimulationId}
                    </span>
                  </div>
                )}
                {selectedExp.contradictoryEvidence && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-[#DC2626]">
                    <strong>Contradictory Evidence Logged:</strong>{' '}
                    {selectedExp.contradictoryEvidence}
                  </div>
                )}
              </div>

              {/* Record Contradictory Evidence */}
              {can('experiment:edit_protocol') && (
                <div className="mt-4 flex items-center gap-2 border-t border-[#E4EEFD] pt-3">
                  <input
                    value={contraText}
                    onChange={(e) => setContraText(e.target.value)}
                    placeholder="Document contradictory evidence or disconfirming observation..."
                    className="min-w-0 flex-1 rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 text-xs focus:border-[#1E3A9A] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveContradiction}
                    className="rounded-xl border border-[#D8E6FB] px-3 py-1.5 font-semibold text-[#1E3A9A] hover:border-[#1E3A9A] hover:bg-[#EEF4FF] whitespace-nowrap shrink-0"
                  >
                    Log Contradiction
                  </button>
                </div>
              )}
            </div>

            {/* Experimental vs Simulated Comparison Chart */}
            {pairedStats && (
              <div className="pz-card min-w-0 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#172033]">
                      Experimental vs. Simulated Residual Comparison
                    </h3>
                    <p className="text-xs text-[#5B6B86]">
                      Paired comparison across {pairedStats.count} recorded sample(s) with
                      simulation prediction.
                    </p>
                  </div>
                  <div className="font-mono text-xs tabular-nums">
                    MAE: <strong className="text-[#1E3A9A]">{pairedStats.mae} g</strong> · RMSE:{' '}
                    <strong className="text-[#4C9AFF]">{pairedStats.rmse} g</strong>
                  </div>
                </div>
                <div className="mt-3 h-52 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={pairedStats.chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E4EEFD" />
                      <XAxis dataKey="sample" tick={{ fill: '#5B6B86', fontSize: 11 }} />
                      <YAxis unit=" g" tick={{ fill: '#5B6B86', fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar dataKey="measuredG" name="Measured Residual (g)" fill="#1E3A9A" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="simulatedG" name="Simulated Residual (g)" fill="#4C9AFF" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Record Measurement Form */}
            {canRecord && (
              <form
                onSubmit={handleRecordMeasurement}
                className="pz-card space-y-3 p-5 text-xs"
              >
                <div className="font-display text-sm font-bold text-[#172033] uppercase">
                  Log Laboratory Measurement
                </div>
                <div className="grid gap-2.5 sm:grid-cols-4">
                  <input
                    required
                    value={sampleCode}
                    onChange={(e) => setSampleCode(e.target.value)}
                    placeholder="Sample code"
                    className="rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
                  />
                  <select
                    value={measOrigin}
                    onChange={(e) => setMeasOrigin(e.target.value as DataOrigin)}
                    className="rounded-xl border border-[#D8E6FB] bg-white px-2.5 py-1.5 focus:border-[#1E3A9A] focus:outline-none"
                  >
                    <option value="MEASURED_LAB">MEASURED LAB</option>
                    <option value="SYNTHETIC_DEMO">SYNTHETIC DEMO</option>
                  </select>
                  <input
                    type="number"
                    step="0.1"
                    value={tempC}
                    onChange={(e) => setTempC(e.target.value)}
                    placeholder="Temp °C"
                    className="rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
                  />
                  <input
                    type="number"
                    step="0.1"
                    value={rhPct}
                    onChange={(e) => setRhPct(e.target.value)}
                    placeholder="% RH"
                    className="rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
                  />
                </div>
                <div className="grid gap-2.5 sm:grid-cols-4">
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={mInit}
                    onChange={(e) => setMInit(e.target.value)}
                    placeholder="Initial (g)"
                    className="rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
                  />
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={mRec}
                    onChange={(e) => setMRec(e.target.value)}
                    placeholder="Recovered (g)"
                    className="rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
                  />
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={mRes}
                    onChange={(e) => setMRes(e.target.value)}
                    placeholder="Measured Residual (g)"
                    className="rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={simPredRes}
                    onChange={(e) => setSimPredRes(e.target.value)}
                    placeholder="Sim. Predicted (g, opt)"
                    className="rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 font-mono focus:border-[#1E3A9A] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    value={instrument}
                    onChange={(e) => setInstrument(e.target.value)}
                    placeholder="Instrument"
                    className="min-w-[200px] flex-1 rounded-xl border border-[#D8E6FB] px-2.5 py-1.5 focus:border-[#1E3A9A] focus:outline-none"
                  />
                  <label className="flex items-center gap-1.5 font-medium text-[#D97706]">
                    <input
                      type="checkbox"
                      checked={anomalyFlag}
                      onChange={(e) => setAnomalyFlag(e.target.checked)}
                      className="accent-[#DC2626]"
                    />
                    Flag Anomaly
                  </label>
                  <button
                    type="submit"
                    className="rounded-xl bg-[#1E3A9A] px-4 py-1.5 font-semibold text-white shadow-sm hover:bg-[#172E7D]"
                  >
                    Record Sample
                  </button>
                </div>
                {anomalyFlag && (
                  <input
                    value={anomalyNotes}
                    onChange={(e) => setAnomalyNotes(e.target.value)}
                    placeholder="Describe observed experimental anomaly..."
                    className="w-full rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1.5"
                  />
                )}
              </form>
            )}

            {/* Recorded Measurements List */}
            <div className="pz-card p-5 text-xs">
              <h3 className="font-display text-sm font-bold text-[#172033] uppercase">
                Recorded Measurements ({selectedExp.measurements.length})
              </h3>
              <div className="mt-3 divide-y divide-[#E4EEFD]">
                {selectedExp.measurements.length === 0 ? (
                  <div className="py-4 text-[#5B6B86]">No measurements logged yet.</div>
                ) : (
                  selectedExp.measurements.map((m) => (
                    <div key={m.id} className="py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-mono font-semibold text-[#172033]">
                          {m.anomalyFlagged ? (
                            <AlertTriangle className="h-3.5 w-3.5 text-[#D97706]" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#059669]" />
                          )}
                          <span>{m.sampleCode}</span>
                          <span className="text-[10px] font-normal text-[#5B6B86]">
                            ({m.dataOrigin})
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-[#5B6B86] tabular-nums">
                          m₀ {m.initialMassG} g · Rec {m.recoveredMassG} g · Res{' '}
                          {m.measuredResidualMassG} g
                          {typeof m.simulatedPredictedResidualG === 'number'
                            ? ` (Sim ${m.simulatedPredictedResidualG} g)`
                            : ''}
                        </div>
                      </div>
                      {m.anomalyNotes && (
                        <div className="mt-1 text-[11px] text-[#5B6B86]">{m.anomalyNotes}</div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
