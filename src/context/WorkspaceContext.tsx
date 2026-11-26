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
  localAuditLogs: AuditLogEntry[];
}

export const WORKSPACE_SCHEMA_VERSION = '2.0.0';
const STORAGE_KEY = 'package_zero_workspace_v2';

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

function loadInitialState(): PersistedWorkspaceState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return buildInitialState('SYNTHETIC_DEMO');
    const parsed = JSON.parse(raw) as Partial<PersistedWorkspaceState>;
    const mode: WorkspaceMode =
      parsed.workspaceMode === 'CLEAN_USER' ? 'CLEAN_USER' : 'SYNTHETIC_DEMO';
    const base = buildInitialState(mode);
    return {
      ...base,
      ...parsed,
      schemaVersion: WORKSPACE_SCHEMA_VERSION,
      workspaceMode: mode,
      activeRoles:
        Array.isArray(parsed.activeRoles) && parsed.activeRoles.length > 0
          ? parsed.activeRoles
          : base.activeRoles,
      experiments: Array.isArray(parsed.experiments) ? parsed.experiments : base.experiments,
      simulations: Array.isArray(parsed.simulations) ? parsed.simulations : base.simulations,
      verifications: Array.isArray(parsed.verifications) ? parsed.verifications : base.verifications,
      customMaterials: Array.isArray(parsed.customMaterials) ? parsed.customMaterials : [],
      localAuditLogs: Array.isArray(parsed.localAuditLogs)
        ? parsed.localAuditLogs
        : base.localAuditLogs,
    };
  } catch {
    return buildInitialState('SYNTHETIC_DEMO');
  }
}

interface WorkspaceContextValue {
  route: AppRoute;
  navigate: (nextRoute: AppRoute) => void;
  workspaceMode: WorkspaceMode;
  switchWorkspaceMode: (mode: WorkspaceMode) => void;
  activeRoles: UserRole[];
  actorName: string;
  setActiveRoles: (roles: UserRole[]) => void;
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
  const [state, setState] = useState<PersistedWorkspaceState>(loadInitialState);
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
  const issueSession = useCallback(async (actorName: string, roles: UserRole[]) => {
    const res = await fetch('/api/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actorName, roles }),
    });
    if (!res.ok) {
      throw new Error('Failed to issue server demonstration session token.');
    }
    const data = (await res.json()) as { token: string };
    tokenRef.current = data.token;
    setSessionToken(data.token);
    return data.token;
  }, []);

  useEffect(() => {
    let cancelled = false;
    issueSession(state.actorName, state.activeRoles).catch(() => {
      if (!cancelled) {
        tokenRef.current = null;
        setSessionToken(null);
      }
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
    ]
  );

  useEffect(() => {
    if (assistantOpen && sessionToken) {
      refreshAssistant();
    }
  }, [assistantOpen, sessionToken, refreshAssistant]);

  const setActiveRoles = useCallback((roles: UserRole[]) => {
    const safeRoles: UserRole[] = roles.length > 0 ? roles : ['RESEARCHER'];
    setState((prev) => ({
      ...prev,
      activeRoles: safeRoles,
      disclosureLevel:
        safeRoles.includes('ADMIN') && prev.disclosureLevel === 'STANDARD'
          ? 'ADMINISTRATOR'
          : prev.disclosureLevel,
    }));
  }, []);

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
      const mode: WorkspaceMode =
        candidate.workspaceMode === 'CLEAN_USER' ? 'CLEAN_USER' : 'SYNTHETIC_DEMO';
      const base = buildInitialState(mode);
      setState({
        ...base,
        ...candidate,
        schemaVersion: WORKSPACE_SCHEMA_VERSION,
        workspaceMode: mode,
        activeRoles:
          Array.isArray(candidate.activeRoles) && candidate.activeRoles.length > 0
            ? candidate.activeRoles
            : base.activeRoles,
        experiments: Array.isArray(candidate.experiments) ? candidate.experiments : [],
        simulations: Array.isArray(candidate.simulations) ? candidate.simulations : [],
        verifications: Array.isArray(candidate.verifications) ? candidate.verifications : [],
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
