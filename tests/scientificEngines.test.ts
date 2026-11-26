import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  compareTerminationPathways,
  computeFormation,
  computeProtection,
  computeSensitivityAnalysis,
  resolveMaterial,
  runDeterministicAssistantAnalysis,
  runLifecycleSimulation,
  verifyFinalMaterialState,
} from '../src/server/engines';
import {
  DEFAULT_PACKAGE_CONFIG,
  SYNTHETIC_DEMO_VERIFICATION_INPUT,
} from '../src/shared/seedData';

describe('PACKAGE-ZERO Scientific Engines', () => {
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

  it('Protection Engine computes Euler-Bernoulli deflection, buckling SF, thermal lag, and WVTR', () => {
    const mat = resolveMaterial('mat-pva-mcc');
    const formation = computeFormation(DEFAULT_PACKAGE_CONFIG, mat);
    const protection = computeProtection(DEFAULT_PACKAGE_CONFIG, mat, formation);

    assert.ok(protection.estimatedPeakG > 0);
    assert.ok(protection.bucklingCriticalLoadN > 0);
    assert.ok(protection.eulerBeamMaxDeflectionMm >= 0);
    assert.ok(protection.thermalLagHours > 0);
    assert.ok(protection.moistureIngressPct >= 0);
    assert.equal(protection.subModels.length, 3);
  });

  it('Lifecycle & Monte Carlo simulation is bit-for-bit reproducible for identical seed', () => {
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

  it('Zeroing Engine respects Arrhenius temperature acceleration and produces 6 pathways', () => {
    const mat = resolveMaterial('mat-pva-mcc');
    const cool = compareTerminationPathways(120, mat, 25, 60, 42);
    const warm = compareTerminationPathways(120, mat, 70, 60, 42);

    assert.equal(cool.length, 6);
    assert.ok(warm[0].kEffectivePerMin > cool[0].kEffectivePerMin);
    assert.ok(warm[0].estimatedRemainingMassG < cool[0].estimatedRemainingMassG);
  });

  it('Verification Engine enforces 120 g Synthetic Demo failure & all 5 verification statuses', () => {
    // 1. Required Synthetic 120 g Failure Case (120 / 112.4 / 5.8 -> 1.8 g unaccounted = 1.50% > 1.0%)
    const demoRes = verifyFinalMaterialState(SYNTHETIC_DEMO_VERIFICATION_INPUT);
    assert.equal(demoRes.unaccountedMassG, 1.8);
    assert.equal(demoRes.massDiscrepancyPct, 1.5);
    assert.equal(demoRes.status, 'FAILED_MASS_BALANCE');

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
});
