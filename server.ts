import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { SCIENTIFIC_MODEL_REGISTRY } from './src/shared/modelRegistry';
import {
  ENGINE_PARAMETER_PROVENANCE,
  getAllParameterProvenance,
  PATHWAY_PARAMETER_PROVENANCE,
} from './src/shared/parameterProvenance';
import { hasPermission } from './src/shared/rbac';
import {
  compareTerminationPathways,
  computeFormation,
  computeProtection,
  computeSensitivityAnalysis,
  ENGINE_VERSION,
  evaluateMaterialIntelligence,
  evaluateModelValidation,
  resolveMaterial,
  runDeterministicAssistantAnalysis,
  runLifecycleSimulation,
  runMultiParameterOptimization,
  verifyFinalMaterialState,
} from './src/server/engines';
import {
  canAuthorizeAdminSession,
  exportServerAuditJson,
  getRequestIdentity,
  getServerAuditPage,
  issueDemoSessionToken,
  recordServerAudit,
  requireAuth,
  requirePermission,
  validateRolesStrict,
} from './src/server/rbacMiddleware';
import type {
  ExperimentProtocol,
  LifecycleSimulationRun,
  MaterialCandidate,
  ModelValidationRequest,
  OptimizationRequest,
  PackageConfiguration,
  SensitivityAnalysisResponse,
  TerminationPathwayId,
  VerificationInput,
} from './src/shared/types';

export function createApp() {
  const app = express();

  // Configurable CORS guard for /api/*
  const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.use('/api', (req, res, next) => {
    const origin = req.header('origin');
    if (origin) {
      const host = req.header('host');
      const isSameOrigin =
        host !== undefined &&
        (origin === `http://${host}` || origin === `https://${host}`);
      if (isSameOrigin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      }
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // In-memory sliding-window rate limiter for /api/*
  const rateWindowMs = 60_000;
  const maxRequestsPerWindow = Math.max(100, Number(process.env.RATE_LIMIT_MAX || 600));
  const rateBuckets = new Map<string, { count: number; resetAt: number }>();

  app.use('/api', (req, res, next) => {
    const key = req.ip || 'local';
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + rateWindowMs });
      next();
      return;
    }
    bucket.count += 1;
    if (bucket.count > maxRequestsPerWindow) {
      res.status(429).json({
        error: 'Too Many Requests',
        message: 'API rate limit exceeded. Please retry after the current 60s window resets.',
      });
      return;
    }
    next();
  });

  // Structured request logging for /api/*
  app.use('/api', (req, res, next) => {
    const started = Date.now();
    res.on('finish', () => {
      if (process.env.NODE_ENV === 'test' || process.env.SILENCE_API_LOGS === 'true') return;
      console.log(
        JSON.stringify({
          type: 'api_request',
          timestamp: new Date().toISOString(),
          method: req.method,
          path: req.originalUrl,
          status: res.statusCode,
          durationMs: Date.now() - started,
        })
      );
    });
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'nominal',
      service: 'package-zero-compute',
      engineVersion: ENGINE_VERSION,
      computeMode: 'deterministic-typescript',
      authMode: 'DEMO_MODE_NOT_PRODUCTION_AUTH',
      timestamp: new Date().toISOString(),
    });
  });

  // Simulated single-browser demo authentication issuing HMAC-signed bearer token
  app.post('/api/auth/session', (req, res) => {
    const { actorName, roles, adminDemoCode } = req.body as {
      actorName?: string;
      roles?: unknown;
      adminDemoCode?: unknown;
    };
    const requestedRoles = roles === undefined ? ['RESEARCHER'] : roles;
    const check = validateRolesStrict(requestedRoles);
    const cleanActor = String(actorName || 'Workspace Researcher').replace(/[<>]/g, '').slice(0, 80);

    if (!check.valid) {
      recordServerAudit(
        {
          actorName: cleanActor,
          actorRoles: [],
          action: 'DEMO_SESSION_REJECTED',
          resource: 'auth-session',
          outcome: 'DENIED',
          details: `Rejected invalid or empty role selection: ${check.invalidRoles.join(', ')}.`,
        },
        req
      );
      res.status(400).json({
        error: 'Invalid Role Selection',
        message: `Unsupported role(s): ${check.invalidRoles.join(', ')}. Valid roles: RESEARCHER, ENGINEER, LAB_OPERATOR, SUPERVISOR, INDUSTRIAL_ANALYST, ADMIN.`,
      });
      return;
    }

    if (check.roles.includes('ADMIN') && !canAuthorizeAdminSession(req, adminDemoCode)) {
      recordServerAudit(
        {
          actorName: cleanActor,
          actorRoles: [],
          action: 'ADMIN_ESCALATION_DENIED',
          resource: 'auth-session',
          outcome: 'DENIED',
          details:
            'Denied unauthenticated self-elevation to ADMIN role without valid server adminDemoCode or existing ADMIN session.',
        },
        req
      );
      res.status(403).json({
        error: 'Admin Elevation Forbidden',
        message:
          'Self-service session creation cannot claim ADMIN without a valid server adminDemoCode (PZ_ADMIN_DEMO_CODE) or an active ADMIN bearer token.',
        authMode: 'DEMO_MODE_NOT_PRODUCTION_AUTH',
      });
      return;
    }

    const token = issueDemoSessionToken(cleanActor, check.roles);

    recordServerAudit(
      {
        actorName: cleanActor,
        actorRoles: check.roles,
        action: 'DEMO_SESSION_ISSUED',
        resource: 'auth-session',
        outcome: 'ALLOWED',
        details: `Issued server-signed demo session token for [${check.roles.join(', ')}].`,
        newValue: { roles: check.roles },
      },
      req
    );

    res.json({
      token,
      actorName: cleanActor,
      roles: check.roles,
      simulatedAuth: true,
      authMode: 'DEMO_MODE_NOT_PRODUCTION_AUTH',
      note: 'Single-browser demonstration authentication backed by server-side HMAC signature verification. Production deployment requires external IdP/OIDC + persistent database.',
    });
  });

  app.get('/api/models', (_req, res) => {
    res.json({ models: SCIENTIFIC_MODEL_REGISTRY });
  });

  app.get('/api/parameters', (_req, res) => {
    res.json({
      engineParameters: ENGINE_PARAMETER_PROVENANCE,
      pathwayParameters: PATHWAY_PARAMETER_PROVENANCE,
      allParameters: getAllParameterProvenance(),
    });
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

  // Engine 3: Material Intelligence evaluation
  app.post(
    '/api/engines/material-intelligence',
    requirePermission('materials:read', 'material-intelligence'),
    (req, res) => {
      try {
        const { materialId, config, customMaterials } = req.body as {
          materialId?: string;
          config?: PackageConfiguration;
          customMaterials?: MaterialCandidate[];
        };
        const targetId = materialId || config?.materialId || '';
        const material = resolveMaterial(targetId, customMaterials);
        const intelligence = evaluateMaterialIntelligence(material, config);
        res.json({ material, intelligence });
      } catch (err) {
        res.status(400).json({
          error: 'Material Intelligence Error',
          message: err instanceof Error ? err.message : 'Invalid material intelligence request.',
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
        const tempVal = terminationTempC === undefined ? 65 : Number(terminationTempC);
        const seedVal = seed === undefined ? 202611 : Number(seed);
        const iterVal = iterations === undefined ? 400 : Number(iterations);

        const simulation = runLifecycleSimulation(
          config,
          material,
          pathwayId,
          tempVal,
          seedVal,
          iterVal
        );

        recordServerAudit(
          {
            actorName: identity.actorName,
            actorRoles: identity.roles,
            action: 'SIMULATION_EXECUTED',
            resource: simulation.id,
            outcome: 'ALLOWED',
            details: `Executed lifecycle simulation for ${material.name} via ${pathwayId} (seed=${simulation.seed}, N=${simulation.iterations}).`,
            newValue: {
              materialId: material.id,
              pathwayId,
              seed: simulation.seed,
              iterations: simulation.iterations,
              finalRemainingMassG: simulation.summary.finalRemainingMassG,
            },
          },
          req
        );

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
          terminationTempC === undefined ? 60 : Number(terminationTempC),
          Number(durationMin),
          seed === undefined ? 42026 : Number(seed),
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
          terminationTempC === undefined ? 65 : Number(terminationTempC),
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

  // Model Validation Laboratory endpoint
  app.post(
    '/api/engines/validate-model',
    requirePermission('simulation:view', 'model-validation-lab'),
    (req, res) => {
      try {
        const { request, customMaterials } = req.body as {
          request: ModelValidationRequest;
          customMaterials?: MaterialCandidate[];
        };
        const validation = evaluateModelValidation(request, customMaterials);
        res.json({ validation });
      } catch (err) {
        res.status(400).json({
          error: 'Model Validation Error',
          message: err instanceof Error ? err.message : 'Unable to evaluate validation dataset.',
        });
      }
    }
  );

  // Multi-Parameter Optimization Pareto Sweep endpoint
  app.post(
    '/api/engines/optimize',
    requirePermission('simulation:run', 'design-optimization'),
    (req, res) => {
      try {
        const { request, customMaterials } = req.body as {
          request: OptimizationRequest;
          customMaterials?: MaterialCandidate[];
        };
        const optimization = runMultiParameterOptimization(request, customMaterials);
        res.json({ optimization });
      } catch (err) {
        res.status(400).json({
          error: 'Optimization Error',
          message: err instanceof Error ? err.message : 'Unable to run multi-parameter sweep.',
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

        recordServerAudit(
          {
            actorName: identity.actorName,
            actorRoles: identity.roles,
            action: 'VERIFICATION_SUBMITTED',
            resource: verification.id,
            outcome: 'ALLOWED',
            details: `Verified ${verification.input.runId}: ${verification.status} (discrepancy ${verification.massDiscrepancyPct}%).`,
            newValue: {
              runId: verification.input.runId,
              status: verification.status,
              massDiscrepancyPct: verification.massDiscrepancyPct,
            },
          },
          req
        );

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
      const {
        question,
        config,
        materialId,
        customMaterials,
        protection,
        verification,
        simulation,
        secondSimulation,
      } = req.body as {
        question?: string;
        config?: PackageConfiguration;
        materialId?: string;
        customMaterials?: MaterialCandidate[];
        protection?: ReturnType<typeof computeProtection>;
        verification?: ReturnType<typeof verifyFinalMaterialState>;
        simulation?: LifecycleSimulationRun;
        secondSimulation?: LifecycleSimulationRun;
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
        secondSimulation,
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
      recordServerAudit(
        {
          actorName: identity.actorName,
          actorRoles: identity.roles,
          action: `EXPERIMENT_${actionType}`,
          resource: experiment?.id || 'experiment',
          outcome: 'DENIED',
          details: `Denied '${actionType}' for verified roles [${identity.roles.join(', ')}].`,
        },
        req
      );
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
      recordServerAudit(
        {
          actorName: identity.actorName,
          actorRoles: identity.roles,
          action: 'EXPERIMENT_EDIT_APPROVED',
          resource: experiment.id,
          outcome: 'DENIED',
          details: 'Attempted to modify an approved protocol without Supervisor/Admin authority.',
          previousValue: { status: experiment.status },
        },
        req
      );
      res.status(403).json({
        error: 'Protocol Locked',
        message: 'Approved protocols require SUPERVISOR or ADMIN review before modification.',
      });
      return;
    }

    const auditEntry = recordServerAudit(
      {
        actorName: identity.actorName,
        actorRoles: identity.roles,
        action: `EXPERIMENT_${actionType}`,
        resource: experiment?.id || 'new-experiment',
        outcome: 'ALLOWED',
        details: `Authorized '${actionType}' on '${experiment?.title || 'protocol'}'.`,
        previousValue: experiment ? { status: experiment.status } : undefined,
      },
      req
    );

    res.json({ authorized: true, auditEntry });
  });

  app.post(
    '/api/reports/authorize-export',
    requirePermission('report:export', 'research-reports'),
    (req, res) => {
      const identity = getRequestIdentity(req)!;
      const { format, title } = req.body as { format?: string; title?: string };
      const auditEntry = recordServerAudit(
        {
          actorName: identity.actorName,
          actorRoles: identity.roles,
          action: `REPORT_EXPORT_${String(format || 'CSV').toUpperCase()}`,
          resource: String(title || 'technical-report'),
          outcome: 'ALLOWED',
          details: `Authorized ${format || 'CSV'} technical report export.`,
        },
        req
      );
      res.json({ authorized: true, auditEntry });
    }
  );

  app.get('/api/audit', requirePermission('audit:read', 'audit-logs'), (req, res) => {
    const pageRaw = Number(req.query.page ?? 1);
    const limitRaw = Number(req.query.limit ?? 50);
    const pageData = getServerAuditPage(
      Number.isFinite(pageRaw) ? pageRaw : 1,
      Number.isFinite(limitRaw) ? limitRaw : 50
    );
    res.json(pageData);
  });

  app.get('/api/audit/export', requirePermission('audit:read', 'audit-logs-export'), (req, res) => {
    const identity = getRequestIdentity(req)!;
    recordServerAudit(
      {
        actorName: identity.actorName,
        actorRoles: identity.roles,
        action: 'AUDIT_LOG_EXPORTED',
        resource: 'audit-logs',
        outcome: 'ALLOWED',
        details: 'Exported JSON snapshot of backend append-oriented audit log.',
      },
      req
    );
    res
      .type('application/json')
      .setHeader('Content-Disposition', 'attachment; filename="package-zero-audit-log.json"')
      .send(exportServerAuditJson());
  });

  // Sanitized Express error handler for malformed JSON / unhandled API errors
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({
        error: 'Malformed JSON',
        message: 'Request body must be valid JSON.',
      });
      return;
    }
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'An unexpected server error occurred while processing the request.',
    });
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
