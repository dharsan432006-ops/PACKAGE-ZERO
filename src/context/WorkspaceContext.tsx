import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { SCIENTIFIC_MODEL_REGISTRY } from '../shared/modelRegistry';
import { getAllParameterProvenance } from '../shared/parameterProvenance';
import { getEffectivePermissions, hasPermission, type Permission } from '../shared/rbac';
import {
  DEFAULT_PACKAGE_CONFIG,
  SEED_EXPERIMENTS,
  SEED_MATERIALS,
  SEED_VERIFICATIONS,
} from '../shared/seedData';
import type {
  AssistantAnalysisResponse,
  AuditLogEntry,
  DisclosureLevel,
  ExperimentProtocol,
  FormationResult,
  LifecycleSimulationRun,
  MaterialCandidate,
  ModelCalculationMetadata,
  ModelValidationResponse,
  OptimizationResponse,
  PackageConfiguration,
  ProtectionResult,
  ScientificParameter,
  UserRole,
  VerificationResult,
} from '../shared/types';

export type AppRoute =
  | '/'
  | '/dashboard'
  | '/designer'
  | '/materials'
  | '/simulator'
  | '/protection'
  | '/zeroing'
  | '/verification'
  | '/experiments'
  | '/reports'
  | '/settings';

export type WorkspaceMode = 'SYNTHETIC_DEMO' | 'CLEAN_USER';

export interface WorkspaceNotification {
  id: string;
  severity: 'CRITICAL' | 'WARNING' | 'INFO';
  title: string;
  detail: string;
  targetRoute: AppRoute;
}

export interface PersistedWorkspaceState {
  schemaVersion: string;
  workspaceMode: WorkspaceMode;
  activeRoles: UserRole[];
  actorName: string;
  disclosureLevel: DisclosureLevel;
  packageConfig: PackageConfiguration;
  customMaterials: MaterialCandidate[];
  experiments: ExperimentProtocol[];
  simulations: LifecycleSimulationRun[];
  verifications: VerificationResult[];
  validationRecords: ModelValidationResponse[];
  optimizationRuns: OptimizationResponse[];
  localAuditLogs: AuditLogEntry[];
}

export const WORKSPACE_SCHEMA_VERSION = '2.0.0';
const STORAGE_KEY = 'package_zero_workspace_v2';
const VALID_USER_ROLES = new Set<UserRole>([
  'RESEARCHER',
  'ENGINEER',
  'LAB_OPERATOR',
  'SUPERVISOR',
  'INDUSTRIAL_ANALYST',
  'ADMIN',
]);

function validateImportedPackageConfig(cfg: unknown): { ok: true; value: PackageConfiguration } | { ok: false; message: string } {
  if (!cfg || typeof cfg !== 'object') {
    return { ok: false, message: 'Invalid workspace backup: packageConfig is missing or malformed.' };
  }
  const c = cfg as Partial<PackageConfiguration>;
  const positiveFields: Array<[keyof PackageConfiguration, string]> = [
    ['cargoLengthMm', 'cargoLengthMm'],
    ['cargoWidthMm', 'cargoWidthMm'],
    ['cargoHeightMm', 'cargoHeightMm'],
    ['cargoMassG', 'cargoMassG'],
    ['wallThicknessMm', 'wallThicknessMm'],
    ['dropHeightCm', 'dropHeightCm'],
  ];
  for (const [k, label] of positiveFields) {
    const v = c[k];
    if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) {
      return { ok: false, message: `Invalid workspace backup: ${label} must be a positive finite number.` };
    }
  }
  if (typeof c.infillFraction !== 'number' || !Number.isFinite(c.infillFraction) || c.infillFraction < 0.05 || c.infillFraction > 0.95) {
    return { ok: false, message: 'Invalid workspace backup: infillFraction must be between 0.05 and 0.95.' };
  }
  if (typeof c.compressionLoadN !== 'number' || !Number.isFinite(c.compressionLoadN) || c.compressionLoadN < 0) {
    return { ok: false, message: 'Invalid workspace backup: compressionLoadN must be non-negative.' };
  }
  if (typeof c.relativeHumidityPct !== 'number' || !Number.isFinite(c.relativeHumidityPct) || c.relativeHumidityPct < 0 || c.relativeHumidityPct > 100) {
    return { ok: false, message: 'Invalid workspace backup: relativeHumidityPct must be between 0 and 100.' };
  }
  if (typeof c.materialId !== 'string' || !c.materialId.trim()) {
    return { ok: false, message: 'Invalid workspace backup: materialId must be a non-empty string.' };
  }
  return {
    ok: true,
    value: {
      ...DEFAULT_PACKAGE_CONFIG,
      ...c,
    },
  };
}

function buildInitialState(mode: WorkspaceMode = 'SYNTHETIC_DEMO'): PersistedWorkspaceState {
  return {
    schemaVersion: WORKSPACE_SCHEMA_VERSION,
    workspaceMode: mode,
    activeRoles: ['RESEARCHER', 'ENGINEER'],
    actorName: 'Dr. A. Mehta',
    disclosureLevel: 'STANDARD',
    packageConfig: DEFAULT_PACKAGE_CONFIG,
    customMaterials: [],
    experiments: mode === 'SYNTHETIC_DEMO' ? SEED_EXPERIMENTS : [],
    simulations: [],
    verifications: mode === 'SYNTHETIC_DEMO' ? SEED_VERIFICATIONS : [],
    validationRecords: [],
    optimizationRuns: [],
    localAuditLogs: [
      {
        id: 'aud-local-01',
        timestamp: '2026-11-26T00:00:00Z',
        actorName: 'Workspace Storage',
        actorRoles: ['RESEARCHER', 'ENGINEER'],
        action: mode === 'SYNTHETIC_DEMO' ? 'SYNTHETIC_DEMO_LOADED' : 'CLEAN_WORKSPACE_INITIALIZED',
        resource: 'browser-local-storage',
        outcome: 'ALLOWED',
        source: 'BROWSER_SESSION_CACHE',
        details:
          mode === 'SYNTHETIC_DEMO'
            ? 'Loaded synthetic demonstration records (120 g failure case & sample protocols).'
            : 'Initialized clean research workspace with literature material catalogue only.',
      },
    ],
  };
}

function loadInitialState(): { initial: PersistedWorkspaceState; warning: string | null } {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { initial: buildInitialState('SYNTHETIC_DEMO'), warning: null };
    const parsed = JSON.parse(raw) as Partial<PersistedWorkspaceState>;
    if (!parsed || typeof parsed !== 'object') {
      return {
        initial: buildInitialState('SYNTHETIC_DEMO'),
        warning: 'Stored localStorage state was malformed and has been recovered to workspace defaults.',
      };
    }
    const mode: WorkspaceMode =
      parsed.workspaceMode === 'CLEAN_USER' ? 'CLEAN_USER' : 'SYNTHETIC_DEMO';
    const base = buildInitialState(mode);
    const validRoles = Array.isArray(parsed.activeRoles)
      ? parsed.activeRoles.filter((r): r is UserRole => VALID_USER_ROLES.has(r as UserRole))
      : [];
    const cfgCheck = parsed.packageConfig
      ? validateImportedPackageConfig(parsed.packageConfig)
      : { ok: true as const, value: base.packageConfig };
    return {
      initial: {
        ...base,
        ...parsed,
        schemaVersion: WORKSPACE_SCHEMA_VERSION,
        workspaceMode: mode,
        packageConfig: cfgCheck.ok ? cfgCheck.value : base.packageConfig,
        activeRoles: validRoles.length > 0 ? validRoles : base.activeRoles,
        experiments: Array.isArray(parsed.experiments) ? parsed.experiments : base.experiments,
        simulations: Array.isArray(parsed.simulations) ? parsed.simulations : base.simulations,
        verifications: Array.isArray(parsed.verifications) ? parsed.verifications : base.verifications,
        validationRecords: Array.isArray(parsed.validationRecords) ? parsed.validationRecords : [],
        optimizationRuns: Array.isArray(parsed.optimizationRuns) ? parsed.optimizationRuns : [],
        customMaterials: Array.isArray(parsed.customMaterials) ? parsed.customMaterials : [],
        localAuditLogs: Array.isArray(parsed.localAuditLogs)
          ? parsed.localAuditLogs
          : base.localAuditLogs,
      },
      warning: cfgCheck.ok
        ? null
        : 'Stored package configuration in localStorage had invalid parameters and was reset to defaults.',
    };
  } catch {
    return {
      initial: buildInitialState('SYNTHETIC_DEMO'),
      warning:
        'Corrupted JSON was detected in browser localStorage. Workspace recovered safely to default state.',
    };
  }
}

interface WorkspaceContextValue {
  route: AppRoute;
  navigate: (nextRoute: AppRoute) => void;
  workspaceMode: WorkspaceMode;
  switchWorkspaceMode: (mode: WorkspaceMode) => void;
  activeRoles: UserRole[];
  actorName: string;
  setActiveRoles: (
    roles: UserRole[],
    adminDemoCode?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  roleSwitchError: string | null;
  clearRoleSwitchError: () => void;
  storageWarning: string | null;
  dismissStorageWarning: () => void;
  setActorName: (name: string) => void;
  sessionReady: boolean;
  disclosureLevel: DisclosureLevel;
  setDisclosureLevel: (level: DisclosureLevel) => void;
  can: (perm: Permission) => boolean;
  effectivePermissions: Set<Permission>;
  materials: MaterialCandidate[];
  addCustomMaterial: (mat: MaterialCandidate) => void;
  models: ModelCalculationMetadata[];
  parameters: ScientificParameter[];
  packageConfig: PackageConfiguration;
  setPackageConfig: React.Dispatch<React.SetStateAction<PackageConfiguration>>;
  activeMaterial: MaterialCandidate;
  formation: FormationResult | null;
  protection: ProtectionResult | null;
  designError: string | null;
  experiments: ExperimentProtocol[];
  setExperiments: React.Dispatch<React.SetStateAction<ExperimentProtocol[]>>;
  simulations: LifecycleSimulationRun[];
  activeSimulation: LifecycleSimulationRun | null;
  addSimulation: (run: LifecycleSimulationRun) => void;
  verifications: VerificationResult[];
  activeVerification: VerificationResult | null;
  addVerification: (ver: VerificationResult) => void;
  validationRecords: ModelValidationResponse[];
  addValidationRecord: (rec: ModelValidationResponse) => void;
  optimizationRuns: OptimizationResponse[];
  addOptimizationRun: (run: OptimizationResponse) => void;
  localAuditLogs: AuditLogEntry[];
  appendAuditLog: (entry: AuditLogEntry) => void;
  notifications: WorkspaceNotification[];
  assistantOpen: boolean;
  setAssistantOpen: (open: boolean) => void;
  assistantData: AssistantAnalysisResponse | null;
  refreshAssistant: (question?: string) => Promise<void>;
  apiFetch: <T>(url: string, options?: RequestInit) => Promise<T>;
  exportWorkspaceBundle: () => string;
  importWorkspaceBundle: (rawJson: string) => { ok: boolean; message: string };
  resetWorkspaceToDefaults: (mode?: WorkspaceMode) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

const VALID_ROUTES = new Set<AppRoute>([
  '/',
  '/dashboard',
  '/designer',
  '/materials',
  '/simulator',
  '/protection',
  '/zeroing',
  '/verification',
  '/experiments',
  '/reports',
  '/settings',
]);

function readRouteFromLocation(): AppRoute {
  const path = window.location.pathname as AppRoute;
  return VALID_ROUTES.has(path) ? path : '/';
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<AppRoute>(readRouteFromLocation);
  const initialBoot = useMemo(() => loadInitialState(), []);
  const [state, setState] = useState<PersistedWorkspaceState>(initialBoot.initial);
  const [storageWarning, setStorageWarning] = useState<string | null>(initialBoot.warning);
  const [roleSwitchError, setRoleSwitchError] = useState<string | null>(null);
  const [formation, setFormation] = useState<FormationResult | null>(null);
  const [protection, setProtection] = useState<ProtectionResult | null>(null);
  const [designError, setDesignError] = useState<string | null>(null);
  const [models, setModels] = useState<ModelCalculationMetadata[]>(SCIENTIFIC_MODEL_REGISTRY);
  const [parameters, setParameters] = useState<ScientificParameter[]>(getAllParameterProvenance);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantData, setAssistantData] = useState<AssistantAnalysisResponse | null>(null);

  // Server-signed HMAC bearer token held strictly in memory (never localStorage)
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const tokenRef = useRef<string | null>(null);

  useEffect(() => {
    const onPopState = () => setRoute(readRouteFromLocation());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextRoute: AppRoute) => {
    if (window.location.pathname !== nextRoute) {
      window.history.pushState({}, '', nextRoute);
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  // Persist versioned workspace data in localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota exceeded
    }
  }, [state]);

  // Issue server-signed session token on mount & whenever simulated demo roles/actor change
  const issueSession = useCallback(
    async (actorName: string, roles: UserRole[], adminDemoCode?: string) => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (tokenRef.current) {
        headers.Authorization = `Bearer ${tokenRef.current}`;
      }
      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          actorName,
          roles,
          ...(adminDemoCode ? { adminDemoCode } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.token) {
        throw new Error(
          data.message || data.error || `Failed to issue demonstration session (${res.status}).`
        );
      }
      tokenRef.current = data.token;
      setSessionToken(data.token);
      return data.token;
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    issueSession(state.actorName, state.activeRoles).catch(async (err) => {
      if (cancelled) return;
      // If persisted localStorage included ADMIN without an active ADMIN bearer token,
      // safely fall back to non-admin roles so the workspace remains operational.
      if (state.activeRoles.includes('ADMIN')) {
        const nonAdmin: UserRole[] = state.activeRoles.filter((r) => r !== 'ADMIN');
        const fallbackRoles: UserRole[] = nonAdmin.length > 0 ? nonAdmin : ['RESEARCHER'];
        setRoleSwitchError(
          err instanceof Error
            ? err.message
            : 'ADMIN role requires re-authentication with the server admin demo code.'
        );
        setState((prev) => ({
          ...prev,
          activeRoles: fallbackRoles,
        }));
        return;
      }
      tokenRef.current = null;
      setSessionToken(null);
    });
    return () => {
      cancelled = true;
    };
  }, [state.actorName, state.activeRoles, issueSession]);

  // Load scientific model registry and parameter provenance once
  useEffect(() => {
    fetch('/api/models')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { models?: ModelCalculationMetadata[] } | null) => {
        if (data?.models && Array.isArray(data.models)) {
          setModels(data.models);
        }
      })
      .catch(() => {
        // Keep bundled registry fallback
      });

    fetch('/api/parameters')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { allParameters?: ScientificParameter[] } | null) => {
        if (data?.allParameters && Array.isArray(data.allParameters)) {
          setParameters(data.allParameters);
        }
      })
      .catch(() => {
        // Keep bundled parameter provenance fallback
      });
  }, []);

  const materials = useMemo(
    () => [...SEED_MATERIALS, ...state.customMaterials],
    [state.customMaterials]
  );

  const activeMaterial = useMemo(
    () => materials.find((m) => m.id === state.packageConfig.materialId) || materials[0],
    [materials, state.packageConfig.materialId]
  );

  const apiFetch = useCallback(
    async <T,>(url: string, options: RequestInit = {}): Promise<T> => {
      let token = tokenRef.current;
      if (!token) {
        token = await issueSession(state.actorName, state.activeRoles);
      }

      const doRequest = async (bearer: string) => {
        const headers = new Headers(options.headers || {});
        headers.set('Content-Type', 'application/json');
        headers.set('Authorization', `Bearer ${bearer}`);
        return fetch(url, { ...options, headers });
      };

      let response = await doRequest(token);
      if (response.status === 401) {
        const refreshed = await issueSession(state.actorName, state.activeRoles);
        response = await doRequest(refreshed);
      }

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message =
          (data as { message?: string; error?: string }).message ||
          (data as { error?: string }).error ||
          `Request failed (${response.status})`;
        throw new Error(message);
      }
      return data as T;
    },
    [state.actorName, state.activeRoles, issueSession]
  );

  // Evaluate formation & protection cleanly via signed session
  useEffect(() => {
    if (!sessionToken) return;
    let cancelled = false;

    const endpoint = hasPermission(state.activeRoles, 'design:configure')
      ? '/api/engines/design-evaluate'
      : '/api/engines/design-preview';

    apiFetch<{ formation: FormationResult; protection: ProtectionResult }>(endpoint, {
      method: 'POST',
      body: JSON.stringify({
        config: state.packageConfig,
        customMaterials: state.customMaterials,
      }),
    })
      .then((data) => {
        if (!cancelled) {
          setFormation(data.formation);
          setProtection(data.protection);
          setDesignError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setDesignError(err instanceof Error ? err.message : 'Design evaluation failed');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [sessionToken, state.packageConfig, state.customMaterials, state.activeRoles, apiFetch]);

  const activeSimulation = state.simulations[0] || null;
  const activeVerification = state.verifications[0] || null;

  const refreshAssistant = useCallback(
    async (question?: string) => {
      try {
        const data = await apiFetch<AssistantAnalysisResponse>('/api/assistant/analyze', {
          method: 'POST',
          body: JSON.stringify({
            question,
            config: state.packageConfig,
            materialId: state.packageConfig.materialId,
            customMaterials: state.customMaterials,
            protection: protection || undefined,
            verification: activeVerification || undefined,
            simulation: activeSimulation || undefined,
            secondSimulation: state.simulations[1] || undefined,
          }),
        });
        setAssistantData(data);
      } catch {
        // Ignore transient offline errors
      }
    },
    [
      apiFetch,
      state.packageConfig,
      state.customMaterials,
      protection,
      activeVerification,
      activeSimulation,
      state.simulations,
    ]
  );

  useEffect(() => {
    if (assistantOpen && sessionToken) {
      refreshAssistant();
    }
  }, [assistantOpen, sessionToken, refreshAssistant]);

  const setActiveRoles = useCallback(
    async (
      roles: UserRole[],
      adminDemoCode?: string
    ): Promise<{ ok: boolean; error?: string }> => {
      const safeRoles: UserRole[] = roles.length > 0 ? roles : ['RESEARCHER'];
      setRoleSwitchError(null);
      try {
        await issueSession(state.actorName, safeRoles, adminDemoCode);
        setState((prev) => ({
          ...prev,
          activeRoles: safeRoles,
          disclosureLevel:
            safeRoles.includes('ADMIN') && prev.disclosureLevel === 'STANDARD'
              ? 'ADMINISTRATOR'
              : prev.disclosureLevel,
        }));
        return { ok: true };
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to switch demonstration roles.';
        setRoleSwitchError(message);
        return { ok: false, error: message };
      }
    },
    [issueSession, state.actorName]
  );

  const clearRoleSwitchError = useCallback(() => setRoleSwitchError(null), []);
  const dismissStorageWarning = useCallback(() => setStorageWarning(null), []);

  const setActorName = useCallback((actorName: string) => {
    setState((prev) => ({ ...prev, actorName }));
  }, []);

  const setDisclosureLevel = useCallback((disclosureLevel: DisclosureLevel) => {
    setState((prev) => ({ ...prev, disclosureLevel }));
  }, []);

  const setPackageConfig: React.Dispatch<React.SetStateAction<PackageConfiguration>> = useCallback(
    (updater) => {
      setState((prev) => ({
        ...prev,
        packageConfig: typeof updater === 'function' ? updater(prev.packageConfig) : updater,
      }));
    },
    []
  );

  const addCustomMaterial = useCallback((mat: MaterialCandidate) => {
    setState((prev) => ({
      ...prev,
      customMaterials: [mat, ...prev.customMaterials],
    }));
  }, []);

  const setExperiments: React.Dispatch<React.SetStateAction<ExperimentProtocol[]>> = useCallback(
    (updater) => {
      setState((prev) => ({
        ...prev,
        experiments: typeof updater === 'function' ? updater(prev.experiments) : updater,
      }));
    },
    []
  );

  const addSimulation = useCallback((run: LifecycleSimulationRun) => {
    setState((prev) => ({
      ...prev,
      simulations: [run, ...prev.simulations].slice(0, 25),
    }));
  }, []);

  const addVerification = useCallback((ver: VerificationResult) => {
    setState((prev) => ({
      ...prev,
      verifications: [ver, ...prev.verifications].slice(0, 40),
    }));
  }, []);

  const addValidationRecord = useCallback((rec: ModelValidationResponse) => {
    setState((prev) => ({
      ...prev,
      validationRecords: [rec, ...prev.validationRecords].slice(0, 30),
    }));
  }, []);

  const addOptimizationRun = useCallback((run: OptimizationResponse) => {
    setState((prev) => ({
      ...prev,
      optimizationRuns: [run, ...prev.optimizationRuns].slice(0, 20),
    }));
  }, []);

  const appendAuditLog = useCallback((entry: AuditLogEntry) => {
    setState((prev) => ({
      ...prev,
      localAuditLogs: [entry, ...prev.localAuditLogs].slice(0, 200),
    }));
  }, []);

  const switchWorkspaceMode = useCallback((mode: WorkspaceMode) => {
    setState((prev) => {
      const base = buildInitialState(mode);
      return {
        ...base,
        activeRoles: prev.activeRoles,
        actorName: prev.actorName,
        disclosureLevel: prev.disclosureLevel,
      };
    });
  }, []);

  const exportWorkspaceBundle = useCallback(() => {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        platform: 'PACKAGE-ZERO',
        schemaVersion: WORKSPACE_SCHEMA_VERSION,
        storageNotice:
          'Single-browser prototype localStorage export. Does not constitute tamper-proof enterprise persistence.',
        state,
      },
      null,
      2
    );
  }, [state]);

  const importWorkspaceBundle = useCallback((rawJson: string): { ok: boolean; message: string } => {
    try {
      const parsed = JSON.parse(rawJson) as {
        schemaVersion?: string;
        state?: Partial<PersistedWorkspaceState>;
      };
      const candidate = parsed.state ?? (parsed as unknown as Partial<PersistedWorkspaceState>);
      if (!candidate || typeof candidate !== 'object' || !candidate.packageConfig) {
        return {
          ok: false,
          message: 'Invalid workspace backup file: missing packageConfig or state structure.',
        };
      }
      const cfgCheck = validateImportedPackageConfig(candidate.packageConfig);
      if (!cfgCheck.ok) {
        return { ok: false, message: cfgCheck.message };
      }
      const arrayChecks: Array<[unknown, string]> = [
        [candidate.experiments, 'experiments'],
        [candidate.simulations, 'simulations'],
        [candidate.verifications, 'verifications'],
        [candidate.customMaterials, 'customMaterials'],
        [candidate.localAuditLogs, 'localAuditLogs'],
      ];
      for (const [val, field] of arrayChecks) {
        if (val !== undefined && !Array.isArray(val)) {
          return {
            ok: false,
            message: `Invalid workspace backup: ${field} must be an array when provided.`,
          };
        }
      }
      const mode: WorkspaceMode =
        candidate.workspaceMode === 'CLEAN_USER' ? 'CLEAN_USER' : 'SYNTHETIC_DEMO';
      const base = buildInitialState(mode);
      const validRoles = Array.isArray(candidate.activeRoles)
        ? candidate.activeRoles.filter((r): r is UserRole => VALID_USER_ROLES.has(r as UserRole))
        : [];
      const importedNonAdmin = validRoles.filter((r) => r !== 'ADMIN');
      setState({
        ...base,
        ...candidate,
        schemaVersion: WORKSPACE_SCHEMA_VERSION,
        workspaceMode: mode,
        packageConfig: cfgCheck.value,
        activeRoles: importedNonAdmin.length > 0 ? importedNonAdmin : base.activeRoles,
        experiments: Array.isArray(candidate.experiments) ? candidate.experiments : [],
        simulations: Array.isArray(candidate.simulations) ? candidate.simulations : [],
        verifications: Array.isArray(candidate.verifications) ? candidate.verifications : [],
        validationRecords: Array.isArray(candidate.validationRecords)
          ? candidate.validationRecords
          : [],
        optimizationRuns: Array.isArray(candidate.optimizationRuns)
          ? candidate.optimizationRuns
          : [],
        customMaterials: Array.isArray(candidate.customMaterials) ? candidate.customMaterials : [],
        localAuditLogs: Array.isArray(candidate.localAuditLogs) ? candidate.localAuditLogs : [],
      });
      return { ok: true, message: 'Workspace backup restored and schema validated.' };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Unable to parse JSON backup.',
      };
    }
  }, []);

  const resetWorkspaceToDefaults = useCallback((mode: WorkspaceMode = 'SYNTHETIC_DEMO') => {
    window.localStorage.removeItem(STORAGE_KEY);
    setStorageWarning(null);
    setRoleSwitchError(null);
    setState(buildInitialState(mode));
  }, []);

  const effectivePermissions = useMemo(
    () => getEffectivePermissions(state.activeRoles),
    [state.activeRoles]
  );

  const can = useCallback(
    (perm: Permission) => effectivePermissions.has(perm),
    [effectivePermissions]
  );

  // Real notifications derived strictly from stored workspace state
  const notifications = useMemo<WorkspaceNotification[]>(() => {
    const items: WorkspaceNotification[] = [];
    state.verifications
      .filter((v) => v.status === 'FAILED_MASS_BALANCE' || v.status === 'NOT_VERIFIED')
      .slice(0, 3)
      .forEach((v) => {
        items.push({
          id: `notif-ver-${v.id}`,
          severity: 'CRITICAL',
          title: `${v.input.runId}: ${v.status.replace(/_/g, ' ')}`,
          detail: `${v.massDiscrepancyPct}% discrepancy (${v.unaccountedMassG} g unaccounted).`,
          targetRoute: '/verification',
        });
      });

    state.experiments
      .filter((e) => e.status === 'PENDING_REVIEW')
      .forEach((e) => {
        items.push({
          id: `notif-exp-${e.id}`,
          severity: 'WARNING',
          title: `Protocol awaiting supervisor review`,
          detail: e.title,
          targetRoute: '/experiments',
        });
      });

    state.experiments.forEach((e) => {
      e.measurements
        .filter((m) => m.anomalyFlagged)
        .slice(0, 2)
        .forEach((m) => {
          items.push({
            id: `notif-anom-${m.id}`,
            severity: 'WARNING',
            title: `Lab anomaly flagged: ${m.sampleCode}`,
            detail: m.anomalyNotes || 'See experiment measurement log.',
            targetRoute: '/experiments',
          });
        });
    });

    if (protection && protection.overallStatus !== 'PASS_WITHIN_APPROXIMATION') {
      items.push({
        id: 'notif-prot',
        severity: protection.overallStatus === 'EXCEEDS_THRESHOLD' ? 'CRITICAL' : 'WARNING',
        title: `Protection status: ${protection.overallStatus.replace(/_/g, ' ')}`,
        detail: `Peak deceleration ${protection.estimatedPeakG} G · SF ${protection.compressionSafetyFactor}x`,
        targetRoute: '/protection',
      });
    }

    return items;
  }, [state.verifications, state.experiments, protection]);

  const value: WorkspaceContextValue = {
    route,
    navigate,
    workspaceMode: state.workspaceMode,
    switchWorkspaceMode,
    activeRoles: state.activeRoles,
    actorName: state.actorName,
    setActiveRoles,
    roleSwitchError,
    clearRoleSwitchError,
    storageWarning,
    dismissStorageWarning,
    setActorName,
    sessionReady: Boolean(sessionToken),
    disclosureLevel: state.disclosureLevel,
    setDisclosureLevel,
    can,
    effectivePermissions,
    materials,
    addCustomMaterial,
    models,
    parameters,
    packageConfig: state.packageConfig,
    setPackageConfig,
    activeMaterial,
    formation,
    protection,
    designError,
    experiments: state.experiments,
    setExperiments,
    simulations: state.simulations,
    activeSimulation,
    addSimulation,
    verifications: state.verifications,
    activeVerification,
    addVerification,
    validationRecords: state.validationRecords,
    addValidationRecord,
    optimizationRuns: state.optimizationRuns,
    addOptimizationRun,
    localAuditLogs: state.localAuditLogs,
    appendAuditLog,
    notifications,
    assistantOpen,
    setAssistantOpen,
    assistantData,
    refreshAssistant,
    apiFetch,
    exportWorkspaceBundle,
    importWorkspaceBundle,
    resetWorkspaceToDefaults,
  };

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
