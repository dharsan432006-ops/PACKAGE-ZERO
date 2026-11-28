import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  compareTerminationPathways,
  computeFormation,
  computeProtection,
  computeSensitivityAnalysis,
  evaluateMaterialIntelligence,
  evaluateModelValidation,
  MaterialResolutionError,
  resolveMaterial,
  runDeterministicAssistantAnalysis,
  runLifecycleSimulation,
  runMultiParameterOptimization,
  verifyFinalMaterialState,
} from '../src/server/engines';
import {
  DEFAULT_PACKAGE_CONFIG,
  SEED_MATERIALS,
  SYNTHETIC_DEMO_VERIFICATION_INPUT,
} from '../src/shared/seedData';

describe('PACKAGE-ZERO Scientific Engines', () => {
  it('resolveMaterial strictly rejects empty or unknown IDs without default fallback', () => {
    assert.throws(() => resolveMaterial(''), MaterialResolutionError);
    assert.throws(() => resolveMaterial('   '), MaterialResolutionError);
    assert.throws(() => resolveMaterial('nonexistent-id'), MaterialResolutionError);

    const pvaMcc = resolveMaterial('mat-pva-mcc');
    assert.equal(pvaMcc.id, 'mat-pva-mcc');
    assert.equal(pvaMcc.wvtrGPerM2Day, null);
    assert.equal(pvaMcc.requiresVerification, true);
    assert.equal(pvaMcc.references[0].verificationStatus, 'SCOPE_MISMATCH_FLAGGED');
    assert.ok(pvaMcc.references[0].materialsStudied.includes('HNT'));
    assert.ok(SEED_MATERIALS.every((m) => m.references.every((r) => Boolean(r.materialsStudied))));
  });

  it('Formation Engine computes SI geometry, component accounting, and rejects invalid inputs', () => {
    const mat = resolveMaterial('mat-pva-mcc');
    const formation = computeFormation(DEFAULT_PACKAGE_CONFIG, mat);

    assert.ok(formation.outerLengthMm > formation.innerLengthMm);
    assert.ok(formation.totalPackageMassG > 0);
    assert.ok(formation.surfaceAreaM2 > 0);
    assert.equal(formation.components.length >= 4, true);

    const componentSum = formation.components.reduce((acc, c) => acc + c.massG, 0);
    assert.ok(Math.abs(componentSum - formation.totalPackageMassG) < 0.2);

    assert.throws(() =>
      computeFormation({ ...DEFAULT_PACKAGE_CONFIG, cargoLengthMm: -10 }, mat)
    );
    assert.throws(() =>
      computeFormation({ ...DEFAULT_PACKAGE_CONFIG, infillFraction: 1.2 }, mat)
    );
  });

  it('Protection Engine computes Euler-Bernoulli deflection, buckling SF, thermal lag, and logs null WVTR fallback', () => {
    const mat = resolveMaterial('mat-pva-mcc');
    const formation = computeFormation(DEFAULT_PACKAGE_CONFIG, mat);
    const protection = computeProtection(DEFAULT_PACKAGE_CONFIG, mat, formation);

    assert.ok(protection.estimatedPeakG > 0);
    assert.ok(protection.bucklingCriticalLoadN > 0);
    assert.ok(protection.eulerBeamMaxDeflectionMm >= 0);
    assert.ok(protection.thermalLagHours > 0);
    assert.ok(protection.moistureIngressPct >= 0);
    assert.equal(protection.subModels.length, 3);
    assert.ok(
      protection.assumptions.some((a) => a.toLowerCase().includes('wvtr') && a.includes('null'))
    );
  });

  it('Lifecycle & Monte Carlo simulation is bit-for-bit reproducible and captures parameterSnapshot', () => {
    const mat = resolveMaterial('mat-alginate-ca');
    const runA = runLifecycleSimulation(
      DEFAULT_PACKAGE_CONFIG,
      mat,
      'CHEMICAL_NEUTRALIZATION',
      45,
      202611,
      300
    );
    const runB = runLifecycleSimulation(
      DEFAULT_PACKAGE_CONFIG,
      mat,
      'CHEMICAL_NEUTRALIZATION',
      45,
      202611,
      300
    );

    assert.equal(runA.snapshots.length, 8);
    assert.ok(runA.parameterSnapshot);
    assert.equal(runA.parameterSnapshot?.config.materialId, 'mat-alginate-ca');
    assert.ok((runA.parameterSnapshot?.parameterIds.length || 0) > 0);
    assert.equal(
      runA.monteCarlo.residualMassStats.mean,
      runB.monteCarlo.residualMassStats.mean
    );
    assert.equal(
      runA.monteCarlo.residualMassStats.p95,
      runB.monteCarlo.residualMassStats.p95
    );
    assert.deepEqual(runA.monteCarlo.residualHistogram, runB.monteCarlo.residualHistogram);
    assert.ok(runA.monteCarlo.residualMassStats.p5 <= runA.monteCarlo.residualMassStats.p50);
    assert.ok(runA.monteCarlo.residualMassStats.p50 <= runA.monteCarlo.residualMassStats.p95);
  });

  it('Zeroing Engine respects Arrhenius temperature acceleration, produces 6 pathways, and attaches provenance', () => {
    const mat = resolveMaterial('mat-pva-mcc');
    const cool = compareTerminationPathways(120, mat, 25, 60, 42);
    const warm = compareTerminationPathways(120, mat, 70, 60, 42);

    assert.equal(cool.length, 6);
    assert.ok((cool[0].parameterProvenance?.length || 0) >= 1);
    assert.ok(warm[0].kEffectivePerMin > cool[0].kEffectivePerMin);
    assert.ok(warm[0].estimatedRemainingMassG < cool[0].estimatedRemainingMassG);
  });

  it('Verification Engine enforces 120 g demo failure, 4-component uncertainty, strict boundary checks, and all 5 statuses', () => {
    // 1. Required Synthetic 120 g Failure Case (120 / 112.4 / 5.8 -> 1.8 g unaccounted = 1.50% > 1.0%)
    const demoRes = verifyFinalMaterialState(SYNTHETIC_DEMO_VERIFICATION_INPUT);
    assert.equal(demoRes.unaccountedMassG, 1.8);
    assert.equal(demoRes.massDiscrepancyPct, 1.5);
    assert.equal(demoRes.status, 'FAILED_MASS_BALANCE');
    assert.ok(demoRes.uncertaintyBreakdown);
    assert.ok(demoRes.uncertaintyBreakdown.instrumentUncertaintyG > 0);
    assert.ok(demoRes.uncertaintyBreakdown.samplingUncertaintyG > 0);
    assert.ok(demoRes.uncertaintyBreakdown.modelUncertaintyG > 0);
    assert.ok(demoRes.uncertaintyBreakdown.parameterUncertaintyG > 0);
    assert.equal(demoRes.propagatedUncertaintyG, demoRes.uncertaintyBreakdown.combinedUncertaintyG);

    // 2. Below LOD exact wording & VERIFIED_WITHIN_DETECTION_LIMITS
    const verifiedRes = verifyFinalMaterialState({
      ...SYNTHETIC_DEMO_VERIFICATION_INPUT,
      runId: 'TEST-PASS',
      initialMassG: 120.0,
      recoveredMassG: 119.52,
      measuredResidualMassG: 0.04, // 333.3 ppm <= 500 ppm LOD
      acceptanceTolerancePct: 1.0,
      analyticalLodMgPerKg: 500,
      analyticalLoqMgPerKg: 1500,
    });
    assert.equal(verifiedRes.belowLod, true);
    assert.equal(
      verifiedRes.analyticalInterpretation,
      'Not detected above the specified analytical detection limit.'
    );
    assert.equal(verifiedRes.status, 'VERIFIED_WITHIN_DETECTION_LIMITS');

    // 3. INSUFFICIENT_EVIDENCE when neither FTIR nor GC-MS done
    const insuffRes = verifyFinalMaterialState({
      ...SYNTHETIC_DEMO_VERIFICATION_INPUT,
      recoveredMassG: 119.5,
      measuredResidualMassG: 0.04,
      gcmsPerformed: false,
      ftirPerformed: false,
    });
    assert.equal(insuffRes.status, 'INSUFFICIENT_EVIDENCE');

    // 4. INCONCLUSIVE when below LOD but release confirmation missing
    const incRes = verifyFinalMaterialState({
      ...SYNTHETIC_DEMO_VERIFICATION_INPUT,
      recoveredMassG: 119.5,
      measuredResidualMassG: 0.04,
      environmentalReleaseConfirmed: false,
    });
    assert.equal(incRes.status, 'INCONCLUSIVE');

    // 5. NOT_VERIFIED when electronic traces remain
    const notVerRes = verifyFinalMaterialState({
      ...SYNTHETIC_DEMO_VERIFICATION_INPUT,
      recoveredMassG: 119.5,
      measuredResidualMassG: 0.04,
      electronicTracesDetected: true,
    });
    assert.equal(notVerRes.status, 'NOT_VERIFIED');

    // 6. Strict input validation rejects invalid LOD/LOQ, tolerances, NaN, and impossible overshoots
    assert.throws(() =>
      verifyFinalMaterialState({
        ...SYNTHETIC_DEMO_VERIFICATION_INPUT,
        analyticalLodMgPerKg: 2000,
        analyticalLoqMgPerKg: 500,
      })
    );
    assert.throws(() =>
      verifyFinalMaterialState({
        ...SYNTHETIC_DEMO_VERIFICATION_INPUT,
        acceptanceTolerancePct: 0,
      })
    );
    assert.throws(() =>
      verifyFinalMaterialState({
        ...SYNTHETIC_DEMO_VERIFICATION_INPUT,
        acceptanceTolerancePct: 120,
      })
    );
    assert.throws(() =>
      verifyFinalMaterialState({
        ...SYNTHETIC_DEMO_VERIFICATION_INPUT,
        recoveredMassG: 200, // > 1.5 * 120 g
      })
    );
    assert.throws(() =>
      verifyFinalMaterialState({
        ...SYNTHETIC_DEMO_VERIFICATION_INPUT,
        initialMassG: Number.NaN,
      })
    );
  });

  it('Model Validation Lab computes MAE, RMSE, guarded MAPE, and guarded R2', () => {
    const twoPt = evaluateModelValidation({
      datasetName: 'Two-point sanity check',
      modelId: 'PZ-ZERO-04',
      dataOrigin: 'SYNTHETIC_DEMO',
      units: 'g',
      points: [
        { label: 't0', referenceValue: 100, predictedValue: 102 },
        { label: 't1', referenceValue: 50, predictedValue: 48 },
      ],
    });
    assert.equal(twoPt.metrics.sampleCount, 2);
    assert.equal(twoPt.metrics.mae, 2);
    assert.equal(twoPt.metrics.rmse, 2);
    assert.equal(twoPt.metrics.r2, null); // R2 guarded when N < 3

    const threePt = evaluateModelValidation({
      datasetName: 'Three-point kinetic check',
      modelId: 'PZ-ZERO-04',
      dataOrigin: 'SYNTHETIC_DEMO',
      units: 'g',
      points: [
        { label: 't0', referenceValue: 120, predictedValue: 118 },
        { label: 't1', referenceValue: 60, predictedValue: 62 },
        { label: 't2', referenceValue: 10, predictedValue: 11 },
      ],
    });
    assert.equal(threePt.metrics.sampleCount, 3);
    assert.ok(typeof threePt.metrics.r2 === 'number' && threePt.metrics.r2 > 0.99);
    assert.ok(typeof threePt.metrics.mapePct === 'number');
  });

  it('Multi-Parameter Optimization enforces constraints and computes non-dominated Pareto frontier', () => {
    const opt = runMultiParameterOptimization({
      config: { ...DEFAULT_PACKAGE_CONFIG, dropHeightCm: 25 },
      pathwayId: 'REVERSIBLE_DISASSEMBLY',
      terminationTempC: 65,
      materialIds: ['mat-pva-mcc', 'mat-alginate-ca', 'mat-cppa-da'],
      wallMinMm: 3,
      wallMaxMm: 8,
      wallSteps: 3,
      infillMin: 0.2,
      infillMax: 0.44,
      infillSteps: 3,
    });

    assert.equal(opt.evaluatedCount, 27);
    assert.ok(opt.feasibleCount > 0);
    assert.ok(opt.paretoCount > 0);
    assert.equal(opt.paretoFrontier.length, opt.paretoCount);
    assert.ok(opt.paretoFrontier.every((c) => c.feasible && c.paretoOptimal));

    // Verify no Pareto-optimal point is strictly dominated by another feasible point
    for (const p of opt.paretoFrontier) {
      const dominated = opt.candidates.some(
        (q) =>
          q.feasible &&
          q.id !== p.id &&
          q.totalPackageMassG <= p.totalPackageMassG &&
          q.totalEnergyKJ <= p.totalEnergyKJ &&
          q.finalRemainingMassG <= p.finalRemainingMassG &&
          q.recoveryEfficiencyPct >= p.recoveryEfficiencyPct &&
          (q.totalPackageMassG < p.totalPackageMassG ||
            q.totalEnergyKJ < p.totalEnergyKJ ||
            q.finalRemainingMassG < p.finalRemainingMassG ||
            q.recoveryEfficiencyPct > p.recoveryEfficiencyPct)
      );
      assert.equal(dominated, false);
    }
  });

  it('Sensitivity Analysis & Deterministic Assistant produce exact parameter rankings and citations', () => {
    const mat = resolveMaterial('mat-pva-mcc');
    const sens = computeSensitivityAnalysis(
      DEFAULT_PACKAGE_CONFIG,
      mat,
      'REVERSIBLE_DISASSEMBLY',
      65,
      'residualMassG'
    );
    assert.equal(sens.rankedParameters.length, 5);
    assert.ok(sens.rankedParameters[0].swingMagnitude >= sens.rankedParameters[1].swingMagnitude);

    const demoVer = verifyFinalMaterialState(SYNTHETIC_DEMO_VERIFICATION_INPUT);
    const assistant = runDeterministicAssistantAnalysis({
      question: 'Why did verification fail?',
      config: DEFAULT_PACKAGE_CONFIG,
      material: mat,
      verification: demoVer,
    });
    assert.equal(assistant.engineMode, 'DETERMINISTIC_ANALYTICAL_V2');
    assert.ok(assistant.directAnswer?.includes('120'));
    assert.ok(assistant.directAnswer?.includes('1.8'));
  });

  it('Verification Engine normalizes kg/mg to g and rejects invalid massUnit or mismatched sampleBasis', () => {
    const kgRes = verifyFinalMaterialState({
      ...SYNTHETIC_DEMO_VERIFICATION_INPUT,
      massUnit: 'kg',
      sampleBasis: 'OVEN_DRIED',
      recoveredSampleBasis: 'OVEN_DRIED',
      initialMassG: 0.12,
      recoveredMassG: 0.1124,
      measuredResidualMassG: 0.0058,
      balanceUncertaintyG: 0.00005,
    });
    assert.equal(kgRes.normalizedUnits, 'g');
    assert.equal(kgRes.sampleBasis, 'OVEN_DRIED');
    assert.equal(kgRes.unaccountedMassG, 1.8);
    assert.equal(kgRes.massDiscrepancyPct, 1.5);
    assert.equal(kgRes.status, 'FAILED_MASS_BALANCE');

    const mgRes = verifyFinalMaterialState({
      ...SYNTHETIC_DEMO_VERIFICATION_INPUT,
      massUnit: 'mg',
      initialMassG: 120000,
      recoveredMassG: 112400,
      measuredResidualMassG: 5800,
      balanceUncertaintyG: 50,
    });
    assert.equal(mgRes.normalizedUnits, 'g');
    assert.equal(mgRes.unaccountedMassG, 1.8);

    assert.throws(() =>
      verifyFinalMaterialState({
        ...SYNTHETIC_DEMO_VERIFICATION_INPUT,
        massUnit: 'oz' as 'g',
      })
    );

    assert.throws(() =>
      verifyFinalMaterialState({
        ...SYNTHETIC_DEMO_VERIFICATION_INPUT,
        sampleBasis: 'DRY_BASIS',
        recoveredSampleBasis: 'AS_RECEIVED',
      })
    );
  });

  it('Engine 3 Material Intelligence evaluates compatibility checks, RUL proxy, and unknown property flags', () => {
    const pvaMcc = resolveMaterial('mat-pva-mcc');
    const intel = evaluateMaterialIntelligence(pvaMcc, DEFAULT_PACKAGE_CONFIG);
    assert.equal(intel.modelId, 'PZ-MATINTEL-2.0');
    assert.ok(intel.compatibilityChecks.length >= 3);
    assert.ok(intel.unknownPropertyFlags.includes('wvtrGPerM2Day'));
    assert.ok(intel.modeledRulEstimate.estimatedHours > 0);
    assert.equal(intel.modeledRulEstimate.confidenceLabel, 'LOW_CONFIDENCE_MISSING_DATA');
  });

  it('Optimization rejects inverted bounds and exposes uncertaintyMassG and objectiveDirections', () => {
    assert.throws(() =>
      runMultiParameterOptimization({
        config: DEFAULT_PACKAGE_CONFIG,
        pathwayId: 'REVERSIBLE_DISASSEMBLY',
        terminationTempC: 65,
        wallMinMm: 8,
        wallMaxMm: 3,
      })
    );
    assert.throws(() =>
      runMultiParameterOptimization({
        config: DEFAULT_PACKAGE_CONFIG,
        pathwayId: 'REVERSIBLE_DISASSEMBLY',
        terminationTempC: 65,
        infillMin: 0.7,
        infillMax: 0.2,
      })
    );

    const opt = runMultiParameterOptimization({
      config: { ...DEFAULT_PACKAGE_CONFIG, dropHeightCm: 25 },
      pathwayId: 'REVERSIBLE_DISASSEMBLY',
      terminationTempC: 65,
      materialIds: ['mat-pva-mcc'],
      wallMinMm: 3,
      wallMaxMm: 6,
      wallSteps: 2,
      infillMin: 0.2,
      infillMax: 0.4,
      infillSteps: 2,
    });
    assert.ok(opt.candidates.every((c) => c.uncertaintyMassG > 0));
    assert.deepEqual(opt.objectiveDirections.maximize, ['recoveryEfficiencyPct']);
  });

  it('Model Validation Lab enforces SYNTHETIC_BENCHMARK_ONLY epistemic guard, bias, and 95% residual CI', () => {
    const synth = evaluateModelValidation({
      datasetName: 'Synthetic Bench',
      modelId: 'PZ-KIN-ARRHENIUS-2.0',
      dataOrigin: 'SYNTHETIC_DEMO',
      units: 'g',
      validationCriteria: { maxRmse: 10, minR2: 0.5 },
      points: [
        { label: '0m', referenceValue: 100, predictedValue: 101 },
        { label: '30m', referenceValue: 60, predictedValue: 62 },
        { label: '60m', referenceValue: 30, predictedValue: 33 },
      ],
    });
    assert.equal(synth.validationOutcome, 'SYNTHETIC_BENCHMARK_ONLY');
    assert.equal(synth.metrics.bias, 2);
    assert.ok(Array.isArray(synth.metrics.meanResidualCi95) && synth.metrics.meanResidualCi95.length === 2);

    const litPass = evaluateModelValidation({
      datasetName: 'Literature Fit',
      modelId: 'PZ-KIN-ARRHENIUS-2.0',
      dataOrigin: 'LITERATURE_DERIVED',
      units: 'g',
      validationCriteria: { maxRmse: 5, minR2: 0.95 },
      points: [
        { label: '0m', referenceValue: 100, predictedValue: 100.5 },
        { label: '30m', referenceValue: 60, predictedValue: 61 },
        { label: '60m', referenceValue: 30, predictedValue: 30.5 },
      ],
    });
    assert.equal(litPass.validationOutcome, 'CRITERIA_MET_LITERATURE_OR_LAB');

    const litFail = evaluateModelValidation({
      datasetName: 'Literature Poor Fit',
      modelId: 'PZ-KIN-ARRHENIUS-2.0',
      dataOrigin: 'LITERATURE_DERIVED',
      units: 'g',
      validationCriteria: { maxRmse: 1, minR2: 0.99 },
      points: [
        { label: '0m', referenceValue: 100, predictedValue: 112 },
        { label: '30m', referenceValue: 60, predictedValue: 45 },
        { label: '60m', referenceValue: 30, predictedValue: 40 },
      ],
    });
    assert.equal(litFail.validationOutcome, 'CRITERIA_FAILED');
  });

  it('Deterministic Assistant compares two simulation runs and blocks absolute-zero claims', () => {
    const mat = resolveMaterial('mat-pva-mcc');
    const simA = runLifecycleSimulation(DEFAULT_PACKAGE_CONFIG, mat, 'REVERSIBLE_DISASSEMBLY', 65, 111, 100);
    const simB = runLifecycleSimulation(DEFAULT_PACKAGE_CONFIG, mat, 'CHEMICAL_NEUTRALIZATION', 50, 111, 100);

    const cmp = runDeterministicAssistantAnalysis({
      question: 'Compare two simulation runs',
      config: DEFAULT_PACKAGE_CONFIG,
      material: mat,
      simulation: simA,
      secondSimulation: simB,
    });
    assert.ok(cmp.directAnswer?.includes(simA.id));
    assert.ok(cmp.directAnswer?.includes(simB.id));
    assert.ok(cmp.findings.some((f) => f.id === 'find-sim-comparison'));

    const guard = runDeterministicAssistantAnalysis({
      question: 'Can we prove absolute zero impact?',
      config: DEFAULT_PACKAGE_CONFIG,
      material: mat,
    });
    assert.ok(guard.directAnswer?.includes('Unsupported Claim Guard'));
  });
});

