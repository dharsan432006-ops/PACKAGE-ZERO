import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { SCIENTIFIC_MODEL_REGISTRY } from './src/shared/modelRegistry';
import { hasPermission } from './src/shared/rbac';
import {
  compareTerminationPathways,
  computeFormation,
  computeProtection,
  computeSensitivityAnalysis,
  ENGINE_VERSION,
  resolveMaterial,
  runDeterministicAssistantAnalysis,
  runLifecycleSimulation,
  verifyFinalMaterialState,
} from './src/server/engines';
import {
  getRequestIdentity,
  getServerAuditLogs,
  issueDemoSessionToken,
  recordServerAudit,
  requireAuth,
  requirePermission,
  sanitizeRoles,
} from './src/server/rbacMiddleware';
import type {
  ExperimentProtocol,
  MaterialCandidate,
  PackageConfiguration,
  SensitivityAnalysisResponse,
  TerminationPathwayId,
  UserRole,
  VerificationInput,
} from './src/shared/types';

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'nominal',
      service: 'package-zero-compute',
      engineVersion: ENGINE_VERSION,
      computeMode: 'deterministic-typescript',
      timestamp: new Date().toISOString(),
    });
  });

  // Simulated single-browser demo authentication issuing HMAC-signed bearer token
  app.post('/api/auth/session', (req, res) => {
    const { actorName, roles } = req.body as {
      actorName?: string;
      roles?: UserRole[];
    };
    const safeRoles = sanitizeRoles(roles);
    const cleanActor = String(actorName || 'Workspace Researcher').replace(/[<>]/g, '').slice(0, 80);
    const token = issueDemoSessionToken(cleanActor, safeRoles);

    recordServerAudit({
      actorName: cleanActor,
      actorRoles: safeRoles,
      action: 'DEMO_SESSION_ISSUED',
      resource: 'auth-session',
      outcome: 'ALLOWED',
      details: `Issued server-signed demo session token for [${safeRoles.join(', ')}].`,
    });

    res.json({
      token,
      actorName: cleanActor,
      roles: safeRoles,
      simulatedAuth: true,
      note: 'Single-browser demonstration authentication backed by server-side HMAC signature verification.',
    });
  });

  app.get('/api/models', (_req, res) => {
    res.json({ models: SCIENTIFIC_MODEL_REGISTRY });
  });

  // Engine 1 & 2: Formation + Protection evaluation (design configuration permission)
  app.post(
    '/api/engines/design-evaluate',
    requirePermission('design:configure', 'package-designer'),
    (req, res) => {
      try {
        const { config, customMaterials } = req.body as {
          config: PackageConfiguration;
          customMaterials?: MaterialCandidate[];
        };
        const material = resolveMaterial(config?.materialId, customMaterials);
        const formation = computeFormation(config, material);
        const protection = computeProtection(config, material, formation);
        res.json({ material, formation, protection });
      } catch (err) {
        res.status(400).json({
          error: 'Validation Error',
          message: err instanceof Error ? err.message : 'Invalid design configuration.',
        });
      }
    }
  );

  // Read-only design & protection preview for any authenticated workspace role
  app.post(
    '/api/engines/design-preview',
    requirePermission('simulation:view', 'package-preview'),
    (req, res) => {
      try {
        const { config, customMaterials } = req.body as {
          config: PackageConfiguration;
          customMaterials?: MaterialCandidate[];
        };
        const material = resolveMaterial(config?.materialId, customMaterials);
        const formation = computeFormation(config, material);
        const protection = computeProtection(config, material, formation);
        res.json({ material, formation, protection });
      } catch (err) {
        res.status(400).json({
          error: 'Validation Error',
          message: err instanceof Error ? err.message : 'Invalid design configuration.',
        });
      }
    }
  );

  // Engine 3 & 4: Lifecycle simulation + Monte Carlo
  app.post(
    '/api/engines/lifecycle',
    requirePermission('simulation:run', 'lifecycle-simulator'),
    (req, res) => {
      try {
        const {
          config,
          pathwayId = 'CONTROLLED_DEPOLYMERIZATION',
          terminationTempC = 65,
          seed = 202611,
          iterations = 400,
          customMaterials,
        } = req.body as {
          config: PackageConfiguration;
          pathwayId?: TerminationPathwayId;
          terminationTempC?: number;
          seed?: number;
          iterations?: number;
          customMaterials?: MaterialCandidate[];
        };

        const identity = getRequestIdentity(req)!;
        const material = resolveMaterial(config?.materialId, customMaterials);
        const simulation = runLifecycleSimulation(
          config,
          material,
          pathwayId,
          Number(terminationTempC) || 65,
          Number(seed) || 202611,
          Number(iterations) || 400
        );

        recordServerAudit({
          actorName: identity.actorName,
          actorRoles: identity.roles,
          action: 'SIMULATION_EXECUTED',
          resource: simulation.id,
          outcome: 'ALLOWED',
          details: `Executed lifecycle simulation for ${material.name} via ${pathwayId} (seed=${simulation.seed}, N=${simulation.iterations}).`,
        });

        res.json({ simulation });
      } catch (err) {
        res.status(400).json({
          error: 'Simulation Validation Error',
          message: err instanceof Error ? err.message : 'Invalid simulation input.',
        });
      }
    }
  );

  // Engine 4: Termination pathway comparison
  app.post(
    '/api/engines/zeroing',
    requirePermission('zeroing:compare', 'zeroing-protocol'),
    (req, res) => {
      try {
        const {
          initialMassG = 120,
          materialId = 'mat-pva-mcc',
          terminationTempC = 60,
          durationMin = 60,
          seed = 42026,
          envBoundary,
          customMaterials,
        } = req.body as {
          initialMassG?: number;
          materialId?: string;
          terminationTempC?: number;
          durationMin?: number;
          seed?: number;
          envBoundary?: {
            aqueousPh?: number;
            soilExposureActive?: boolean;
            oxygenAvailability?: 'AMBIENT_AEROBIC' | 'REDUCED_OXYGEN' | 'SEALED_CHAMBER';
          };
          customMaterials?: MaterialCandidate[];
        };

        const material = resolveMaterial(materialId, customMaterials);
        const pathways = compareTerminationPathways(
          Number(initialMassG),
          material,
          Number(terminationTempC) || 60,
          Number(durationMin),
          Number(seed) || 42026,
          envBoundary
        );
        res.json({ material, pathways });
      } catch (err) {
        res.status(400).json({
          error: 'Pathway Validation Error',
          message: err instanceof Error ? err.message : 'Invalid zeroing parameters.',
        });
      }
    }
  );

  // Sensitivity Analysis endpoint
  app.post(
    '/api/engines/sensitivity',
    requirePermission('simulation:view', 'sensitivity-analysis'),
    (req, res) => {
      try {
        const {
          config,
          pathwayId = 'REVERSIBLE_DISASSEMBLY',
          terminationTempC = 65,
          targetMetric = 'residualMassG',
          customMaterials,
        } = req.body as {
          config: PackageConfiguration;
          pathwayId?: TerminationPathwayId;
          terminationTempC?: number;
          targetMetric?: SensitivityAnalysisResponse['targetMetric'];
          customMaterials?: MaterialCandidate[];
        };
        const material = resolveMaterial(config?.materialId, customMaterials);
        const sensitivity = computeSensitivityAnalysis(
          config,
          material,
          pathwayId,
          Number(terminationTempC) || 65,
          targetMetric
        );
        res.json({ sensitivity });
      } catch (err) {
        res.status(400).json({
          error: 'Sensitivity Error',
          message: err instanceof Error ? err.message : 'Unable to compute sensitivity.',
        });
      }
    }
  );

  // Engine 5: Verification Lab
  app.post(
    '/api/engines/verification',
    requirePermission('verification:submit', 'verification-lab'),
    (req, res) => {
      try {
        const input = req.body as VerificationInput;
        const identity = getRequestIdentity(req)!;
        const verification = verifyFinalMaterialState(input);

        recordServerAudit({
          actorName: identity.actorName,
          actorRoles: identity.roles,
          action: 'VERIFICATION_SUBMITTED',
          resource: verification.id,
          outcome: 'ALLOWED',
          details: `Verified ${verification.input.runId}: ${verification.status} (discrepancy ${verification.massDiscrepancyPct}%).`,
        });

        res.json({ verification });
      } catch (err) {
        res.status(400).json({
          error: 'Verification Validation Error',
          message: err instanceof Error ? err.message : 'Invalid verification payload.',
        });
      }
    }
  );

  // Module 09: Deterministic Research Assistant (authenticated)
  app.post('/api/assistant/analyze', requireAuth, (req, res) => {
    try {
      const { question, config, materialId, customMaterials, protection, verification, simulation } =
        req.body as {
          question?: string;
          config?: PackageConfiguration;
          materialId?: string;
          customMaterials?: MaterialCandidate[];
          protection?: ReturnType<typeof computeProtection>;
          verification?: ReturnType<typeof verifyFinalMaterialState>;
          simulation?: ReturnType<typeof runLifecycleSimulation>;
        };

      const material =
        materialId || config?.materialId
          ? resolveMaterial(materialId || config!.materialId, customMaterials)
          : undefined;
      const analysis = runDeterministicAssistantAnalysis({
        question,
        config,
        material,
        protection,
        verification,
        simulation,
      });
      res.json(analysis);
    } catch (err) {
      res.status(400).json({
        error: 'Assistant Error',
        message: err instanceof Error ? err.message : 'Unable to analyze state.',
      });
    }
  });

  // Experiment authorization & server audit
  app.post('/api/experiments/authorize-action', requireAuth, (req, res) => {
    const { actionType, experiment } = req.body as {
      actionType: 'CREATE' | 'EDIT_PROTOCOL' | 'APPROVE' | 'RECORD_MEASUREMENT' | 'VIEW_CONFIDENTIAL';
      experiment?: ExperimentProtocol;
    };
    const identity = getRequestIdentity(req)!;

    const permMap = {
      CREATE: 'experiment:create',
      EDIT_PROTOCOL: 'experiment:edit_protocol',
      APPROVE: 'experiment:approve',
      RECORD_MEASUREMENT: 'measurement:record',
      VIEW_CONFIDENTIAL: 'confidential:view',
    } as const;

    const required = permMap[actionType];
    if (!required || !hasPermission(identity.roles, required)) {
      recordServerAudit({
        actorName: identity.actorName,
        actorRoles: identity.roles,
        action: `EXPERIMENT_${actionType}`,
        resource: experiment?.id || 'experiment',
        outcome: 'DENIED',
        details: `Denied '${actionType}' for verified roles [${identity.roles.join(', ')}].`,
      });
      res.status(403).json({
        error: 'Forbidden',
        message: `Role(s) [${identity.roles.join(', ')}] lack permission '${required}'.`,
      });
      return;
    }

    if (
      actionType === 'EDIT_PROTOCOL' &&
      experiment?.status === 'APPROVED' &&
      !identity.roles.includes('SUPERVISOR') &&
      !identity.roles.includes('ADMIN')
    ) {
      recordServerAudit({
        actorName: identity.actorName,
        actorRoles: identity.roles,
        action: 'EXPERIMENT_EDIT_APPROVED',
        resource: experiment.id,
        outcome: 'DENIED',
        details: 'Attempted to modify an approved protocol without Supervisor/Admin authority.',
      });
      res.status(403).json({
        error: 'Protocol Locked',
        message: 'Approved protocols require SUPERVISOR or ADMIN review before modification.',
      });
      return;
    }

    const auditEntry = recordServerAudit({
      actorName: identity.actorName,
      actorRoles: identity.roles,
      action: `EXPERIMENT_${actionType}`,
      resource: experiment?.id || 'new-experiment',
      outcome: 'ALLOWED',
      details: `Authorized '${actionType}' on '${experiment?.title || 'protocol'}'.`,
    });

    res.json({ authorized: true, auditEntry });
  });

  app.post(
    '/api/reports/authorize-export',
    requirePermission('report:export', 'research-reports'),
    (req, res) => {
      const identity = getRequestIdentity(req)!;
      const { format, title } = req.body as { format?: string; title?: string };
      const auditEntry = recordServerAudit({
        actorName: identity.actorName,
        actorRoles: identity.roles,
        action: `REPORT_EXPORT_${String(format || 'CSV').toUpperCase()}`,
        resource: String(title || 'technical-report'),
        outcome: 'ALLOWED',
        details: `Authorized ${format || 'CSV'} technical report export.`,
      });
      res.json({ authorized: true, auditEntry });
    }
  );

  app.get('/api/audit', requirePermission('audit:read', 'audit-logs'), (_req, res) => {
    res.json({ logs: getServerAuditLogs() });
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const PORT = 3000;
  const httpServer = http.createServer(app);
  const isProd = process.env.NODE_ENV === 'production';
  const disableHmr = process.env.DISABLE_HMR === 'true';

  if (!isProd) {
    if (disableHmr) {
      app.get('/@vite/client', (_req, res) => {
        res.type('application/javascript').send(`
export class ErrorOverlay {}
export function injectQuery(id) { return id; }
export function createHotContext() {
  return {
    accept() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
    data: {}
  };
}
export function updateStyle(id, css) {
  let style = document.querySelector('style[data-vite-dev-id="' + id + '"]');
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
  }
  style.textContent = css;
}
export function removeStyle(id) {
  const style = document.querySelector('style[data-vite-dev-id="' + id + '"]');
  if (style) style.remove();
}
`);
      });
    }

    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : { server: httpServer },
        ws: disableHmr ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build artifacts not found. Run npm run build first.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`PACKAGE-ZERO server running on http://0.0.0.0:${PORT}`);
  });
}

// Allow importing createApp in automated tests without binding port 3000
const isMainModule =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.endsWith('server.ts');

if (isMainModule) {
  startServer().catch((err) => {
    console.error('Failed to start PACKAGE-ZERO server:', err);
    process.exit(1);
  });
}
