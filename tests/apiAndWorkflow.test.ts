import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../server';
import { issueDemoSessionToken } from '../src/server/rbacMiddleware';
import {
  DEFAULT_PACKAGE_CONFIG,
  SYNTHETIC_DEMO_VERIFICATION_INPUT,
} from '../src/shared/seedData';

let server: http.Server;
let baseUrl = '';

async function requestJson(
  path: string,
  options: { method?: string; token?: string; headers?: Record<string, string>; body?: unknown } = {}
) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

describe('PACKAGE-ZERO API Security, RBAC & End-to-End Workflow', () => {
  before(async () => {
    const app = createApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr !== 'string') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('rejects unauthenticated requests, raw unsigned headers, tampered tokens, and expired tokens with 401', async () => {
    const noAuth = await requestJson('/api/engines/design-evaluate', {
      method: 'POST',
      body: { config: DEFAULT_PACKAGE_CONFIG },
    });
    assert.equal(noAuth.status, 401);

    const spoofAttempt = await requestJson('/api/audit', {
      headers: { 'x-pz-roles': 'ADMIN' },
    });
    assert.equal(spoofAttempt.status, 401);

    const tampered = await requestJson('/api/audit', {
      token: 'eyJhbGciOiJub25lIn0.invalidsig',
    });
    assert.equal(tampered.status, 401);

    const expiredToken = issueDemoSessionToken('Expired Tester', ['ADMIN'], -1000);
    const expiredRes = await requestJson('/api/audit', { token: expiredToken });
    assert.equal(expiredRes.status, 401);
  });

  it('rejects invalid or empty roles in POST /api/auth/session with 400 Bad Request', async () => {
    const invalidRole = await requestJson('/api/auth/session', {
      method: 'POST',
      body: { actorName: 'Spoofer', roles: ['SUPERADMIN'] },
    });
    assert.equal(invalidRole.status, 400);

    const emptyRoles = await requestJson('/api/auth/session', {
      method: 'POST',
      body: { actorName: 'Empty', roles: [] },
    });
    assert.equal(emptyRoles.status, 400);
  });

  it('rejects unknown materialId with 400 instead of silently substituting a default material', async () => {
    const { data: session } = await requestJson('/api/auth/session', {
      method: 'POST',
      body: { actorName: 'Dr. A. Mehta', roles: ['RESEARCHER', 'ENGINEER'] },
    });
    const token = session.token as string;
    const badCfg = { ...DEFAULT_PACKAGE_CONFIG, materialId: 'nonexistent-material-id' };

    const badDesign = await requestJson('/api/engines/design-evaluate', {
      method: 'POST',
      token,
      body: { config: badCfg },
    });
    assert.equal(badDesign.status, 400);

    const badSim = await requestJson('/api/engines/lifecycle', {
      method: 'POST',
      token,
      body: { config: badCfg },
    });
    assert.equal(badSim.status, 400);

    const badZero = await requestJson('/api/engines/zeroing', {
      method: 'POST',
      token,
      body: { initialMassG: 120, materialId: 'nonexistent-material-id' },
    });
    assert.equal(badZero.status, 400);

    const badSens = await requestJson('/api/engines/sensitivity', {
      method: 'POST',
      token,
      body: { config: badCfg },
    });
    assert.equal(badSens.status, 400);

    const badAssist = await requestJson('/api/assistant/analyze', {
      method: 'POST',
      token,
      body: { question: 'Analyze', config: badCfg },
    });
    assert.equal(badAssist.status, 400);
  });

  it('enforces server-side RBAC permissions (403 for unauthorized actions)', async () => {
    const { data: opSession } = await requestJson('/api/auth/session', {
      method: 'POST',
      body: { actorName: 'K. Nair', roles: ['LAB_OPERATOR'] },
    });
    assert.ok(opSession.token);

    const deniedDesign = await requestJson('/api/engines/design-evaluate', {
      method: 'POST',
      token: opSession.token,
      body: { config: DEFAULT_PACKAGE_CONFIG },
    });
    assert.equal(deniedDesign.status, 403);

    const deniedSim = await requestJson('/api/engines/lifecycle', {
      method: 'POST',
      token: opSession.token,
      body: { config: DEFAULT_PACKAGE_CONFIG },
    });
    assert.equal(deniedSim.status, 403);

    const deniedOptimize = await requestJson('/api/engines/optimize', {
      method: 'POST',
      token: opSession.token,
      body: {
        request: {
          config: DEFAULT_PACKAGE_CONFIG,
          pathwayId: 'REVERSIBLE_DISASSEMBLY',
          terminationTempC: 65,
        },
      },
    });
    assert.equal(deniedOptimize.status, 403);

    const deniedAudit = await requestJson('/api/audit', {
      token: opSession.token,
    });
    assert.equal(deniedAudit.status, 403);

    const deniedAuditExport = await requestJson('/api/audit/export', {
      token: opSession.token,
    });
    assert.equal(deniedAuditExport.status, 403);

    const deniedCreateExp = await requestJson('/api/experiments/authorize-action', {
      method: 'POST',
      token: opSession.token,
      body: { actionType: 'CREATE' },
    });
    assert.equal(deniedCreateExp.status, 403);
  });

  it('rejects malformed negative geometry inputs with 400 Bad Request', async () => {
    const { data: engSession } = await requestJson('/api/auth/session', {
      method: 'POST',
      body: { actorName: 'Dr. A. Mehta', roles: ['RESEARCHER', 'ENGINEER'] },
    });

    const badGeom = await requestJson('/api/engines/design-evaluate', {
      method: 'POST',
      token: engSession.token,
      body: { config: { ...DEFAULT_PACKAGE_CONFIG, cargoLengthMm: -50 } },
    });
    assert.equal(badGeom.status, 400);
  });

  it('executes complete connected workflow end-to-end including parameters, validation lab, optimization, and audit export', async () => {
    // 1. Health, Model Registry & Parameter Provenance
    const health = await requestJson('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.computeMode, 'deterministic-typescript');

    const models = await requestJson('/api/models');
    assert.equal(models.status, 200);
    assert.equal(models.data.models.length, 6);

    const paramsRes = await requestJson('/api/parameters');
    assert.equal(paramsRes.status, 200);
    assert.ok(Array.isArray(paramsRes.data.allParameters) && paramsRes.data.allParameters.length >= 12);

    // 2. Obtain signed Researcher/Engineer/Supervisor session
    const session = await requestJson('/api/auth/session', {
      method: 'POST',
      body: { actorName: 'Dr. A. Mehta', roles: ['RESEARCHER', 'ENGINEER', 'SUPERVISOR'] },
    });
    const token = session.data.token as string;
    assert.ok(token);

    // 3. Evaluate Formation + Protection
    const evalRes = await requestJson('/api/engines/design-evaluate', {
      method: 'POST',
      token,
      body: { config: DEFAULT_PACKAGE_CONFIG },
    });
    assert.equal(evalRes.status, 200);
    assert.ok(evalRes.data.formation.totalPackageMassG > 0);
    assert.ok(evalRes.data.protection.eulerBeamMaxDeflectionMm >= 0);

    // 4. Execute Seeded Lifecycle + Monte Carlo Simulation
    const simRes = await requestJson('/api/engines/lifecycle', {
      method: 'POST',
      token,
      body: {
        config: DEFAULT_PACKAGE_CONFIG,
        pathwayId: 'REVERSIBLE_DISASSEMBLY',
        terminationTempC: 65,
        seed: 202611,
        iterations: 250,
      },
    });
    assert.equal(simRes.status, 200);
    assert.equal(simRes.data.simulation.snapshots.length, 8);
    assert.equal(simRes.data.simulation.monteCarlo.iterations, 250);
    assert.ok(simRes.data.simulation.parameterSnapshot);

    // 5. Compare Zeroing Pathways
    const zeroRes = await requestJson('/api/engines/zeroing', {
      method: 'POST',
      token,
      body: {
        initialMassG: evalRes.data.formation.totalPackageMassG,
        materialId: DEFAULT_PACKAGE_CONFIG.materialId,
        terminationTempC: 60,
        durationMin: 60,
      },
    });
    assert.equal(zeroRes.status, 200);
    assert.equal(zeroRes.data.pathways.length, 6);

    // 6. Sensitivity Analysis, Model Validation Lab, & Multi-Parameter Optimization
    const sensRes = await requestJson('/api/engines/sensitivity', {
      method: 'POST',
      token,
      body: {
        config: DEFAULT_PACKAGE_CONFIG,
        pathwayId: 'REVERSIBLE_DISASSEMBLY',
        terminationTempC: 65,
        targetMetric: 'residualMassG',
      },
    });
    assert.equal(sensRes.status, 200);
    assert.equal(sensRes.data.sensitivity.rankedParameters.length, 5);

    const valLabRes = await requestJson('/api/engines/validate-model', {
      method: 'POST',
      token,
      body: {
        request: {
          datasetName: 'API Validation Test',
          modelId: 'PZ-ZERO-04',
          dataOrigin: 'SYNTHETIC_DEMO',
          units: 'g',
          points: [
            { label: '0 min', referenceValue: 120, predictedValue: 120 },
            { label: '30 min', referenceValue: 55, predictedValue: 57 },
            { label: '60 min', referenceValue: 24, predictedValue: 26 },
          ],
        },
      },
    });
    assert.equal(valLabRes.status, 200);
    assert.equal(valLabRes.data.validation.metrics.sampleCount, 3);
    assert.ok(typeof valLabRes.data.validation.metrics.r2 === 'number');

    const optRes = await requestJson('/api/engines/optimize', {
      method: 'POST',
      token,
      body: {
        request: {
          config: { ...DEFAULT_PACKAGE_CONFIG, dropHeightCm: 25 },
          pathwayId: 'REVERSIBLE_DISASSEMBLY',
          terminationTempC: 65,
          materialIds: ['mat-pva-mcc', 'mat-alginate-ca'],
          wallMinMm: 3,
          wallMaxMm: 7,
          wallSteps: 3,
          infillMin: 0.2,
          infillMax: 0.4,
          infillSteps: 2,
        },
      },
    });
    assert.equal(optRes.status, 200);
    assert.equal(optRes.data.optimization.evaluatedCount, 12);
    assert.ok(optRes.data.optimization.paretoCount > 0);

    // 7. Submit Verification (Synthetic 120 g failure case)
    const verRes = await requestJson('/api/engines/verification', {
      method: 'POST',
      token,
      body: SYNTHETIC_DEMO_VERIFICATION_INPUT,
    });
    assert.equal(verRes.status, 200);
    assert.equal(verRes.data.verification.status, 'FAILED_MASS_BALANCE');
    assert.ok(verRes.data.verification.uncertaintyBreakdown);

    // 8. Query Deterministic Research Assistant
    const assistRes = await requestJson('/api/assistant/analyze', {
      method: 'POST',
      token,
      body: {
        question: 'Why did verification fail?',
        config: DEFAULT_PACKAGE_CONFIG,
        protection: evalRes.data.protection,
        verification: verRes.data.verification,
        simulation: simRes.data.simulation,
      },
    });
    assert.equal(assistRes.status, 200);
    assert.ok(assistRes.data.directAnswer.includes('1.5%'));

    // 9. Authorize Report Export
    const expAuth = await requestJson('/api/reports/authorize-export', {
      method: 'POST',
      token,
      body: { format: 'JSON_BUNDLE', title: 'End-to-End Integration Report' },
    });
    assert.equal(expAuth.status, 200);
    assert.equal(expAuth.data.authorized, true);

    // 10. Confirm Server Audit Trail & Audit Export JSON
    const auditRes = await requestJson('/api/audit', { token });
    assert.equal(auditRes.status, 200);
    assert.ok(auditRes.data.logs.some((l: any) => l.outcome === 'DENIED'));
    assert.ok(auditRes.data.logs.some((l: any) => l.action === 'REPORT_EXPORT_JSON_BUNDLE'));

    const exportAuditRes = await requestJson('/api/audit/export', { token });
    assert.equal(exportAuditRes.status, 200);
    assert.equal(exportAuditRes.data.storageMode, 'EPHEMERAL_IN_MEMORY_APPEND_ONLY');
    assert.ok(Array.isArray(exportAuditRes.data.entries) && exportAuditRes.data.entries.length > 0);
  });

  it('evaluates Engine 3 material-intelligence, enforces ADMIN passcode gating, rejects malformed JSON, and paginates /api/audit', async () => {
    const deniedAdmin = await requestJson('/api/auth/session', {
      method: 'POST',
      body: { actorName: 'Unverified Claimant', roles: ['ADMIN'] },
    });
    assert.equal(deniedAdmin.status, 403);

    const prevAdminCode = process.env.PZ_ADMIN_DEMO_CODE;
    process.env.PZ_ADMIN_DEMO_CODE = 'TEST-ADMIN-CODE-2026';
    try {
      const wrongCode = await requestJson('/api/auth/session', {
        method: 'POST',
        body: { actorName: 'Wrong Passcode', roles: ['ADMIN'], adminDemoCode: 'wrong' },
      });
      assert.equal(wrongCode.status, 403);

      const validAdmin = await requestJson('/api/auth/session', {
        method: 'POST',
        body: {
          actorName: 'Authorized Admin',
          roles: ['ADMIN', 'SUPERVISOR'],
          adminDemoCode: 'TEST-ADMIN-CODE-2026',
        },
      });
      assert.equal(validAdmin.status, 200);
      const adminToken = validAdmin.data.token as string;
      assert.ok(adminToken);

      // Existing ADMIN bearer token can re-issue ADMIN session without re-sending code
      const reissueAdmin = await requestJson('/api/auth/session', {
        method: 'POST',
        token: adminToken,
        body: { actorName: 'Authorized Admin', roles: ['ADMIN'] },
      });
      assert.equal(reissueAdmin.status, 200);

      // Engine 3 Material Intelligence
      const intelRes = await requestJson('/api/engines/material-intelligence', {
        method: 'POST',
        token: adminToken,
        body: { materialId: 'mat-pva-mcc', config: DEFAULT_PACKAGE_CONFIG },
      });
      assert.equal(intelRes.status, 200);
      assert.equal(intelRes.data.intelligence.modelId, 'PZ-MATINTEL-2.0');
      assert.ok(Array.isArray(intelRes.data.intelligence.compatibilityChecks));

      // Malformed JSON -> 400
      const malformedRes = await fetch(`${baseUrl}/api/engines/design-evaluate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: '{invalid-json',
      });
      assert.equal(malformedRes.status, 400);

      // Paginated /api/audit
      const pagedAudit = await requestJson('/api/audit?page=1&limit=2', { token: adminToken });
      assert.equal(pagedAudit.status, 200);
      assert.equal(pagedAudit.data.page, 1);
      assert.equal(pagedAudit.data.limit, 2);
      assert.ok(pagedAudit.data.logs.length <= 2);
      assert.ok(pagedAudit.data.total >= 2);
      assert.ok(pagedAudit.data.totalPages >= 1);
    } finally {
      if (prevAdminCode === undefined) {
        delete process.env.PZ_ADMIN_DEMO_CODE;
      } else {
        process.env.PZ_ADMIN_DEMO_CODE = prevAdminCode;
      }
    }
  });
});


