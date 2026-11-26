import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../server';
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

  it('rejects unauthenticated requests & raw unsigned x-pz-roles headers with 401', async () => {
    const noAuth = await requestJson('/api/engines/design-evaluate', {
      method: 'POST',
      body: { config: DEFAULT_PACKAGE_CONFIG },
    });
    assert.equal(noAuth.status, 401);

    const spoofAttempt = await requestJson('/api/audit', {
      headers: { 'x-pz-roles': 'ADMIN' },
    });
    assert.equal(spoofAttempt.status, 401);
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

    const deniedAudit = await requestJson('/api/audit', {
      token: opSession.token,
    });
    assert.equal(deniedAudit.status, 403);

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

  it('executes complete 10-step connected workflow end-to-end', async () => {
    // 1. Health & Model Registry
    const health = await requestJson('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.computeMode, 'deterministic-typescript');

    const models = await requestJson('/api/models');
    assert.equal(models.status, 200);
    assert.equal(models.data.models.length, 6);

    // 2. Obtain signed Researcher/Supervisor/Operator session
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

    // 6. Sensitivity Analysis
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

    // 7. Submit Verification (Synthetic 120 g failure case)
    const verRes = await requestJson('/api/engines/verification', {
      method: 'POST',
      token,
      body: SYNTHETIC_DEMO_VERIFICATION_INPUT,
    });
    assert.equal(verRes.status, 200);
    assert.equal(verRes.data.verification.status, 'FAILED_MASS_BALANCE');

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

    // 10. Confirm Server Audit Trail recorded actions & earlier 403 denials
    const auditRes = await requestJson('/api/audit', { token });
    assert.equal(auditRes.status, 200);
    assert.ok(auditRes.data.logs.some((l: any) => l.outcome === 'DENIED'));
    assert.ok(auditRes.data.logs.some((l: any) => l.action === 'REPORT_EXPORT_JSON_BUNDLE'));
  });
});
