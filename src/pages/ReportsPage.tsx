import { jsPDF } from 'jspdf';
import { Download, FileCode2, FileSpreadsheet, FileText, Lock } from 'lucide-react';
import { useState } from 'react';
import { useWorkspace } from '../context/WorkspaceContext';
import { DATASET_VERSION } from '../shared/modelRegistry';

export function ReportsPage() {
  const {
    can,
    apiFetch,
    actorName,
    activeRoles,
    workspaceMode,
    packageConfig,
    activeMaterial,
    formation,
    protection,
    models,
    activeSimulation,
    simulations,
    activeVerification,
    verifications,
    experiments,
    localAuditLogs,
    appendAuditLog,
  } = useWorkspace();

  const canExport = can('report:export');
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const authorizeExport = async (format: string) => {
    const res = await apiFetch<{ authorized: boolean; auditEntry: any }>(
      '/api/reports/authorize-export',
      {
        method: 'POST',
        body: JSON.stringify({
          format,
          title: `PACKAGE-ZERO-${packageConfig.name}`,
        }),
      }
    );
    if (res.auditEntry) appendAuditLog(res.auditEntry);
  };

  const triggerDownload = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = async () => {
    if (!canExport) return;
    setError(null);
    try {
      await authorizeExport('PDF');
      const doc = new jsPDF({ unit: 'pt', format: 'a4' });
      let y = 48;
      const writeLine = (text: string, size = 10, bold = false) => {
        if (y > 760) {
          doc.addPage();
          y = 48;
        }
        doc.setFont('helvetica', bold ? 'bold' : 'normal');
        doc.setFontSize(size);
        const lines = doc.splitTextToSize(text, 500);
        doc.text(lines, 48, y);
        y += lines.length * (size + 4) + 4;
      };

      writeLine('PACKAGE-ZERO — Technical Research & Reproducibility Report', 14, true);
      writeLine(
        `Generated: ${new Date().toISOString()} | Author: ${actorName} (${activeRoles.join(', ')}) | Mode: ${workspaceMode}`,
        9
      );
      writeLine('1. Active Material & Package Configuration', 11, true);
      writeLine(
        `Package: ${packageConfig.name} | Material: ${activeMaterial.name} (${activeMaterial.dataOrigin})`
      );
      if (formation) {
        writeLine(
          `Envelope: ${formation.outerLengthMm}x${formation.outerWidthMm}x${formation.outerHeightMm} mm | Total Mass: ${formation.totalPackageMassG} g | Energy: ${formation.formationEnergyKJ} kJ`
        );
      }
      if (protection) {
        writeLine('2. Protection Mechanics Summary (Reduced-Order Estimate)', 11, true);
        writeLine(
          `Status: ${protection.overallStatus} | Peak G: ${protection.estimatedPeakG} G | Buckling SF: ${protection.compressionSafetyFactor}x | Lid Deflection: ${protection.eulerBeamMaxDeflectionMm} mm`
        );
      }
      if (activeSimulation) {
        writeLine('3. Lifecycle & Monte Carlo Simulation', 11, true);
        writeLine(
          `Run ${activeSimulation.id} | Seed: ${activeSimulation.seed} | N=${activeSimulation.iterations} | Mean Residual: ${activeSimulation.monteCarlo.residualMassStats.mean} g (p5=${activeSimulation.monteCarlo.residualMassStats.p5}, p95=${activeSimulation.monteCarlo.residualMassStats.p95})`
        );
      }
      if (activeVerification) {
        writeLine('4. Mass-Balance & Analytical Verification', 11, true);
        writeLine(
          `Run ${activeVerification.input.runId} (${activeVerification.input.dataOrigin}) | Status: ${activeVerification.status}`
        );
        writeLine(
          `Initial: ${activeVerification.input.initialMassG} g | Recovered: ${activeVerification.input.recoveredMassG} g | Residual: ${activeVerification.input.measuredResidualMassG} g | Unaccounted: ${activeVerification.unaccountedMassG} g (${activeVerification.massDiscrepancyPct}%)`
        );
        writeLine(`Analytical Interpretation: ${activeVerification.analyticalInterpretation}`);
      }
      writeLine('5. Epistemic Integrity Disclaimer', 11, true);
      writeLine(
        'Absolute zero physical, chemical, informational, and energetic footprint is modeled strictly as a theoretical boundary. Reduced-order protection estimates do not substitute for 3D FEA or empirical laboratory testing.'
      );

      doc.save(`package-zero-report-${Date.now()}.pdf`);
      setExportStatus('Exported structured PDF technical report.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF export failed.');
    }
  };

  const handleExportCsv = async () => {
    if (!canExport) return;
    setError(null);
    try {
      await authorizeExport('CSV');
      const rows: string[][] = [
        ['Section', 'Item', 'Value', 'Units', 'Provenance'],
        ['Configuration', 'Package Name', packageConfig.name, '-', 'WORKSPACE'],
        ['Material', 'Candidate', activeMaterial.name, '-', activeMaterial.dataOrigin],
      ];
      if (formation) {
        rows.push([
          'Formation',
          'Total Package Mass',
          String(formation.totalPackageMassG),
          'g',
          formation.modelId,
        ]);
        formation.components.forEach((c) => {
          rows.push(['Component', c.component, String(c.massG), 'g', `${c.massSharePct}%`]);
        });
      }
      if (protection) {
        rows.push([
          'Protection',
          'Estimated Peak Deceleration',
          String(protection.estimatedPeakG),
          'G',
          protection.modelId,
        ]);
        rows.push([
          'Protection',
          'Euler-Bernoulli Lid Deflection',
          String(protection.eulerBeamMaxDeflectionMm),
          'mm',
          protection.modelId,
        ]);
      }
      if (activeVerification) {
        rows.push([
          'Verification',
          activeVerification.input.runId,
          activeVerification.status,
          `${activeVerification.massDiscrepancyPct}%`,
          activeVerification.input.dataOrigin,
        ]);
      }
      const csv = rows
        .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
        .join('\n');
      triggerDownload(`package-zero-metrics-${Date.now()}.csv`, csv, 'text/csv;charset=utf-8;');
      setExportStatus('Exported CSV metrics ledger.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV export failed.');
    }
  };

  const handleExportReproducibilityJson = async () => {
    if (!canExport) return;
    setError(null);
    try {
      await authorizeExport('JSON_BUNDLE');
      const bundle = {
        bundleType: 'PACKAGE-ZERO-REPRODUCIBILITY-ARTIFACT',
        exportedAt: new Date().toISOString(),
        exportedBy: { actorName, roles: activeRoles },
        workspaceMode,
        datasetVersion: DATASET_VERSION,
        registeredModels: models,
        packageConfiguration: packageConfig,
        activeMaterial,
        formationSnapshot: formation,
        protectionSnapshot: protection,
        simulations,
        verifications,
        experiments,
        localAuditLogs,
      };
      triggerDownload(
        `package-zero-reproducibility-${Date.now()}.json`,
        JSON.stringify(bundle, null, 2),
        'application/json'
      );
      setExportStatus('Exported complete JSON reproducibility bundle (seeds, versions, and provenance).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'JSON bundle export failed.');
    }
  };

  const sections = [
    {
      num: '01',
      title: 'Executive Research Summary',
      body: `Active study evaluates "${packageConfig.name}" using ${activeMaterial.name} (${activeMaterial.dataOrigin}). Workspace operates in ${workspaceMode.replace(/_/g, ' ')} mode.`,
    },
    {
      num: '02',
      title: 'Hypothesis & Core Research Question',
      body: 'Investigating whether protective packaging can form around cargo on demand, maintain structural/thermal stability through transit, undergo controlled separation or depolymerization, and close its mass balance within calibrated LOD/LOQ thresholds.',
    },
    {
      num: '03',
      title: 'Material Formulation & Literature Provenance',
      body: `${activeMaterial.name} (${activeMaterial.chemicalNotation}) · Density ${activeMaterial.densityGPerCm3} g/cm³ · Modulus ${activeMaterial.youngsModulusMPa ?? 'Unknown/N/A'} MPa · Provenance: ${activeMaterial.dataProvenance}`,
    },
    {
      num: '04',
      title: 'Package Geometry & Component Mass Accounting',
      body: formation
        ? `Outer dimensions ${formation.outerLengthMm} × ${formation.outerWidthMm} × ${formation.outerHeightMm} mm · Surface area ${formation.surfaceAreaCm2} cm² · Total mass ${formation.totalPackageMassG} g (±${formation.uncertaintyMassG} g) · Formation energy ${formation.formationEnergyKJ} kJ.`
        : 'Pending Formation Engine calculation.',
    },
    {
      num: '05',
      title: 'Protection Mechanics & Sub-Model Outputs',
      body: protection
        ? `Status: ${protection.overallStatus} · Impact ${protection.estimatedPeakG} G (limit ${protection.thresholds.maxPeakG} G) · Buckling SF ${protection.compressionSafetyFactor}x · Euler-Bernoulli lid deflection ${protection.eulerBeamMaxDeflectionMm} mm · Thermal lag ${protection.thermalLagHours} h.`
        : 'Pending Protection Engine evaluation.',
    },
    {
      num: '06',
      title: 'Environmental Boundary Conditions',
      body: `Ambient ${packageConfig.ambientTempC} °C · ${packageConfig.relativeHumidityPct}% RH · Transit ${packageConfig.transitDurationHours} h · Aqueous pH ${packageConfig.aqueousPh ?? 7.0} · Oxygen ${packageConfig.oxygenAvailability ?? 'AMBIENT_AEROBIC'}.`,
    },
    {
      num: '07',
      title: 'Lifecycle Simulation & Monte Carlo Uncertainty',
      body: activeSimulation
        ? `Run ${activeSimulation.id} (seed=${activeSimulation.seed}, N=${activeSimulation.iterations}): Residual mean ${activeSimulation.monteCarlo.residualMassStats.mean} g (p5=${activeSimulation.monteCarlo.residualMassStats.p5}, p95=${activeSimulation.monteCarlo.residualMassStats.p95} g).`
        : 'No lifecycle simulation executed in this workspace yet.',
    },
    {
      num: '08',
      title: 'Controlled Zeroing Pathway Considerations',
      body: `Supported pathways for ${activeMaterial.id}: ${activeMaterial.supportedPathways.join(', ')}. Known byproducts: ${activeMaterial.knownByproducts.join('; ')}.`,
    },
    {
      num: '09',
      title: 'Mass-Balance & Analytical Verification Assay',
      body: activeVerification
        ? `${activeVerification.input.runId} (${activeVerification.input.dataOrigin}): Status ${activeVerification.status} · Initial ${activeVerification.input.initialMassG} g = Recovered ${activeVerification.input.recoveredMassG} g + Residual ${activeVerification.input.measuredResidualMassG} g + Unaccounted ${activeVerification.unaccountedMassG} g (${activeVerification.massDiscrepancyPct}% discrepancy). ${activeVerification.analyticalInterpretation}`
        : 'No verification record present.',
    },
    {
      num: '10',
      title: 'Experimental Protocol & Measurement Ledger',
      body: `${experiments.length} protocol(s) stored, totaling ${experiments.reduce((s, e) => s + e.measurements.length, 0)} measurement record(s).`,
    },
    {
      num: '11',
      title: 'Epistemic Classification & Theoretical Limits',
      body: 'Absolute zero residual mass, zero chemical footprint, and zero energy penalty violate thermodynamic and analytical detection limits and are never claimed as achieved.',
    },
    {
      num: '12',
      title: 'Key Model Assumptions & Limitations',
      body: activeMaterial.limitations,
    },
    {
      num: '13',
      title: 'Governance & Persistence Notice',
      body: 'Single-browser localStorage persistence paired with server-side HMAC session validation and audit trail recording. localStorage is browser-editable and not enterprise tamper-proof storage.',
    },
    {
      num: '14',
      title: 'Reproducibility Manifest',
      body: `Dataset ${DATASET_VERSION} · Models: ${models.map((m) => `${m.modelId}@${m.version}`).join(', ')} · Active Seed: ${activeSimulation?.seed ?? 'N/A'}.`,
    },
  ];

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172033]">
            Research Reports & Reproducibility Workspace
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            14-section structured scientific report with PDF, CSV, and full JSON reproducibility
            bundle export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!canExport && (
            <span className="flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-[#D97706]">
              <Lock className="h-3.5 w-3.5" /> Export disabled for current role
            </span>
          )}
          <button
            type="button"
            disabled={!canExport}
            onClick={handleExportPdf}
            className="flex items-center gap-1.5 rounded bg-[#0891B2] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0E7490] disabled:bg-slate-300 whitespace-nowrap shrink-0"
          >
            <FileText className="h-3.5 w-3.5" />
            Export PDF
          </button>
          <button
            type="button"
            disabled={!canExport}
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 rounded border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#172033] hover:border-[#0891B2] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            disabled={!canExport}
            onClick={handleExportReproducibilityJson}
            className="flex items-center gap-1.5 rounded border border-[#2563EB] bg-blue-50 px-3 py-2 text-xs font-semibold text-[#2563EB] hover:bg-blue-100 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <FileCode2 className="h-3.5 w-3.5" />
            JSON Reproducibility Bundle
          </button>
        </div>
      </div>

      {exportStatus && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-[#059669]">
          <Download className="h-4 w-4" />
          {exportStatus}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-[#DC2626]">
          {error}
        </div>
      )}

      {/* 14-Section Technical Report Preview */}
      <div className="grid gap-4 md:grid-cols-2">
        {sections.map((sec) => (
          <div key={sec.num} className="rounded-lg border border-[#E2E8F0] bg-white p-4 text-xs">
            <div className="font-mono text-[11px] font-bold text-[#0891B2]">
              SECTION {sec.num}
            </div>
            <h2 className="mt-1 font-display text-sm font-bold text-[#172033]">{sec.title}</h2>
            <p className="mt-1.5 leading-relaxed text-[#64748B]">{sec.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
