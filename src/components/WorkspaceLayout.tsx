import {
  Activity,
  AlertTriangle,
  Atom,
  Beaker,
  Bell,
  Box,
  ChevronLeft,
  ChevronRight,
  Cpu,
  FileText,
  FlaskConical,
  LayoutDashboard,
  Menu,
  Scale,
  Search,
  Settings,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { type AppRoute, useWorkspace } from '../context/WorkspaceContext';
import { ROLE_METADATA } from '../shared/rbac';
import type { DisclosureLevel, UserRole } from '../shared/types';
import { ResearchAssistantDrawer } from './ResearchAssistantDrawer';

interface NavItem {
  route: AppRoute;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { route: '/dashboard', label: 'Command Center', shortLabel: 'Dashboard', icon: LayoutDashboard },
  { route: '/designer', label: 'Package Designer', shortLabel: 'Designer', icon: Box },
  { route: '/materials', label: 'Materials & Models', shortLabel: 'Materials', icon: Atom },
  { route: '/simulator', label: 'Lifecycle Simulator', shortLabel: 'Simulator', icon: Activity },
  { route: '/protection', label: 'Protection Analysis', shortLabel: 'Protection', icon: ShieldCheck },
  { route: '/zeroing', label: 'Zeroing Protocol', shortLabel: 'Zeroing', icon: FlaskConical },
  { route: '/verification', label: 'Verification Lab', shortLabel: 'Verification', icon: Scale },
  { route: '/experiments', label: 'Experiments', shortLabel: 'Experiments', icon: Beaker },
  { route: '/reports', label: 'Reports & Export', shortLabel: 'Reports', icon: FileText },
  { route: '/settings', label: 'Settings & RBAC', shortLabel: 'Settings', icon: Settings },
];

const QUICK_ROLES: UserRole[] = [
  'RESEARCHER',
  'ENGINEER',
  'LAB_OPERATOR',
  'SUPERVISOR',
  'INDUSTRIAL_ANALYST',
  'ADMIN',
];

export function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const {
    route,
    navigate,
    workspaceMode,
    switchWorkspaceMode,
    activeRoles,
    setActiveRoles,
    roleSwitchError,
    clearRoleSwitchError,
    storageWarning,
    dismissStorageWarning,
    actorName,
    disclosureLevel,
    setDisclosureLevel,
    materials,
    experiments,
    verifications,
    models,
    notifications,
    setAssistantOpen,
    assistantOpen,
  } = useWorkspace();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((n) => n.route === route) || NAV_ITEMS[0];

  const disclosureOptions: Array<{ value: DisclosureLevel; label: string }> = [
    { value: 'STANDARD', label: 'Standard' },
    { value: 'ADVANCED_SCIENTIFIC', label: 'Scientific' },
    { value: 'ADMINISTRATOR', label: 'Admin' },
  ];

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const hits: Array<{ id: string; category: string; title: string; route: AppRoute }> = [];

    materials.forEach((m) => {
      if (
        m.name.toLowerCase().includes(q) ||
        m.polymerClass.toLowerCase().includes(q) ||
        m.chemicalNotation.toLowerCase().includes(q)
      ) {
        hits.push({ id: `mat-${m.id}`, category: 'Material', title: m.name, route: '/materials' });
      }
    });

    models.forEach((mod) => {
      if (mod.modelName.toLowerCase().includes(q) || mod.modelId.toLowerCase().includes(q)) {
        hits.push({
          id: `mod-${mod.modelId}`,
          category: 'Model',
          title: `${mod.modelId} · ${mod.modelName}`,
          route: '/materials',
        });
      }
    });

    experiments.forEach((e) => {
      if (e.title.toLowerCase().includes(q) || e.hypothesis.toLowerCase().includes(q)) {
        hits.push({ id: `exp-${e.id}`, category: 'Experiment', title: e.title, route: '/experiments' });
      }
    });

    verifications.forEach((v) => {
      if (v.input.runId.toLowerCase().includes(q) || v.status.toLowerCase().includes(q)) {
        hits.push({
          id: `ver-${v.id}`,
          category: 'Verification',
          title: `${v.input.runId} (${v.status})`,
          route: '/verification',
        });
      }
    });

    return hits.slice(0, 7);
  }, [searchQuery, materials, models, experiments, verifications]);

  const handleNavClick = (next: AppRoute) => {
    navigate(next);
    setMobileNavOpen(false);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#E6F1FF] text-[#172033]">
      {/* Top Research Workspace Bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[#D8E6FB] bg-white/95 px-3 backdrop-blur-md lg:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open module navigation"
            className="rounded-xl border border-[#D8E6FB] p-1.5 text-[#5B6B86] hover:bg-[#F2F7FF] hover:text-[#1E3A9A] lg:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => navigate('/')}
            className="font-display text-sm font-bold tracking-tight text-[#1E3A9A] transition-colors hover:text-[#2664E8] whitespace-nowrap shrink-0 sm:text-base"
          >
            PACKAGE-ZERO
          </button>

          <span className="hidden text-[#CBD8F5] sm:inline">/</span>
          <span className="hidden truncate text-xs font-medium text-[#5B6B86] sm:inline">
            {currentNav.label}
          </span>

          {/* Workspace Mode Switcher Badge */}
          <button
            type="button"
            onClick={() =>
              switchWorkspaceMode(
                workspaceMode === 'SYNTHETIC_DEMO' ? 'CLEAN_USER' : 'SYNTHETIC_DEMO'
              )
            }
            title="Switch between Synthetic Demonstration Workspace and Clean User Workspace"
            className={`hidden items-center gap-1.5 rounded-lg border px-2 py-0.5 font-mono text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 md:inline-flex ${
              workspaceMode === 'SYNTHETIC_DEMO'
                ? 'border-amber-300 bg-amber-50 text-[#B45309] hover:bg-amber-100'
                : 'border-emerald-300 bg-emerald-50 text-[#059669] hover:bg-emerald-100'
            }`}
          >
            {workspaceMode === 'SYNTHETIC_DEMO' ? 'SYNTHETIC DEMO' : 'CLEAN WORKSPACE'}
          </button>
        </div>

        {/* Global Search Input */}
        <div className="relative hidden max-w-xs flex-1 xl:block">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#8A99B2]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
            placeholder="Search materials, models, experiments..."
            aria-label="Global workspace search"
            className="w-full rounded-xl border border-[#D8E6FB] bg-[#F2F7FF] py-1.5 pr-3 pl-8 text-xs text-[#172033] placeholder-[#8A99B2] focus:border-[#1E3A9A] focus:bg-white focus:outline-none"
          />
          {searchFocused && searchQuery.trim().length > 0 && (
            <div className="absolute top-full right-0 left-0 z-50 mt-1.5 rounded-xl border border-[#D8E6FB] bg-white py-1.5 shadow-[0_18px_36px_-12px_rgba(30,58,154,0.2)]">
              {searchResults.length === 0 ? (
                <div className="px-3 py-2 text-xs text-[#5B6B86]">
                  No matching stored materials, models, or experiments.
                </div>
              ) : (
                searchResults.map((hit) => (
                  <button
                    key={hit.id}
                    type="button"
                    onMouseDown={() => {
                      navigate(hit.route);
                      setSearchQuery('');
                    }}
                    className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-xs hover:bg-[#F2F7FF]"
                  >
                    <span className="truncate font-medium text-[#172033]">{hit.title}</span>
                    <span className="shrink-0 font-mono text-[10px] font-semibold text-[#1E3A9A]">
                      {hit.category}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Progressive Disclosure Control */}
          <div
            role="group"
            aria-label="Information disclosure level"
            className="hidden items-center rounded-xl border border-[#D8E6FB] bg-[#F2F7FF] p-0.5 md:flex"
          >
            {disclosureOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDisclosureLevel(opt.value)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  disclosureLevel === opt.value
                    ? 'bg-white font-semibold text-[#1E3A9A] shadow-xs'
                    : 'text-[#5B6B86] hover:text-[#172033]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Notifications Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v);
                setRoleMenuOpen(false);
              }}
              aria-label="Workspace notifications"
              className="relative flex items-center gap-1 rounded-xl border border-[#D8E6FB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#5B6B86] transition-colors hover:bg-[#F2F7FF] hover:text-[#1E3A9A] whitespace-nowrap shrink-0"
            >
              <Bell className="h-3.5 w-3.5" />
              {notifications.length > 0 && (
                <span className="font-mono text-[11px] font-semibold text-[#D97706] tabular-nums">
                  {notifications.length}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 z-50 mt-2 w-80 max-w-[90vw] rounded-2xl border border-[#D8E6FB] bg-white p-3.5 shadow-[0_20px_42px_-14px_rgba(30,58,154,0.22)]">
                <div className="flex items-center justify-between border-b border-[#E4EEFD] pb-2">
                  <span className="text-xs font-semibold text-[#172033]">
                    Active Workspace Alerts
                  </span>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="text-xs text-[#5B6B86] hover:text-[#172033]"
                  >
                    Close
                  </button>
                </div>
                <div className="mt-2 max-h-64 space-y-2 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="py-4 text-center text-xs text-[#5B6B86]">
                      No unresolved verification failures or pending reviews.
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          navigate(n.targetRoute);
                          setNotifOpen(false);
                        }}
                        className="flex w-full items-start gap-2 rounded-xl border border-[#E4EEFD] bg-[#F2F7FF] p-2.5 text-left transition-colors hover:border-[#1E3A9A]"
                      >
                        <AlertTriangle
                          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                            n.severity === 'CRITICAL' ? 'text-[#DC2626]' : 'text-[#D97706]'
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-semibold text-[#172033]">
                            {n.title}
                          </div>
                          <div className="mt-0.5 line-clamp-2 text-[11px] text-[#5B6B86]">
                            {n.detail}
                          </div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Simulated Role / Profile Quick Switcher */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setRoleMenuOpen((v) => !v);
                setNotifOpen(false);
              }}
              className="flex items-center gap-1.5 rounded-xl border border-[#D8E6FB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#172033] transition-colors hover:bg-[#F2F7FF] whitespace-nowrap shrink-0"
            >
              <UserCheck className="h-3.5 w-3.5 text-[#1E3A9A]" />
              <span className="hidden max-w-[110px] truncate sm:inline">{actorName}</span>
              <span className="font-mono text-[11px] text-[#5B6B86]">
                {activeRoles[0]}
                {activeRoles.length > 1 ? `+${activeRoles.length - 1}` : ''}
              </span>
            </button>

            {roleMenuOpen && (
              <div className="absolute right-0 z-50 mt-2 w-72 rounded-2xl border border-[#D8E6FB] bg-white p-3.5 shadow-[0_20px_42px_-14px_rgba(30,58,154,0.22)]">
                <div className="border-b border-[#E4EEFD] pb-2">
                  <div className="text-xs font-semibold text-[#172033]">
                    Simulated Demo Role Switcher
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#5B6B86]">
                    Server-signed HMAC demo session for RBAC testing.
                  </p>
                </div>
                <div className="mt-2 space-y-1">
                  {QUICK_ROLES.map((r) => {
                    const active = activeRoles.includes(r);
                    const requiresSettingsPasscode = r === 'ADMIN' && !active;
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => {
                          setRoleMenuOpen(false);
                          if (requiresSettingsPasscode) {
                            navigate('/settings');
                          } else {
                            void setActiveRoles([r]);
                          }
                        }}
                        className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs transition-colors ${
                          active
                            ? 'bg-[#EEF4FF] font-semibold text-[#1E3A9A]'
                            : 'text-[#172033] hover:bg-[#F2F7FF]'
                        }`}
                      >
                        <span>{ROLE_METADATA[r].title.split(' / ')[0]}</span>
                        <span className="font-mono text-[10px] text-[#5B6B86]">
                          {requiresSettingsPasscode ? 'ADMIN · CODE' : r}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigate('/settings');
                    setRoleMenuOpen(false);
                  }}
                  className="mt-2 w-full rounded-xl border border-[#D8E6FB] py-1.5 text-center text-xs font-semibold text-[#1E3A9A] hover:bg-[#F2F7FF]"
                >
                  Open Multi-Role & RBAC Matrix
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setAssistantOpen(!assistantOpen)}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              assistantOpen
                ? 'border-[#1E3A9A] bg-[#1E3A9A] text-white'
                : 'border-[#D8E6FB] bg-white text-[#1E3A9A] hover:border-[#1E3A9A] hover:bg-[#F2F7FF]'
            }`}
          >
            <Cpu className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Research Assistant</span>
          </button>
        </div>
      </header>

      <div className="flex min-w-0 flex-1">
        {/* Desktop Collapsible Left Sidebar */}
        <aside
          className={`hidden shrink-0 flex-col justify-between border-r border-[#D8E6FB] bg-white/95 transition-all duration-150 lg:flex ${
            sidebarCollapsed ? 'w-16 p-2' : 'w-60 p-3.5'
          }`}
        >
          <div>
            <nav aria-label="Primary workbench modules" className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = route === item.route;
                return (
                  <button
                    key={item.route}
                    type="button"
                    title={sidebarCollapsed ? item.label : undefined}
                    onClick={() => navigate(item.route)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#1E3A9A] font-semibold text-white shadow-sm'
                        : 'text-[#5B6B86] hover:bg-[#F2F7FF] hover:text-[#1E3A9A]'
                    } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </nav>

            {!sidebarCollapsed && (
              <div className="mt-6 rounded-2xl border border-[#E4EEFD] bg-[#F2F7FF] p-3.5 text-xs text-[#5B6B86]">
                <div className="font-semibold text-[#1E3A9A]">Epistemic Boundary</div>
                <p className="mt-1 leading-relaxed">
                  Literature data, reduced-order estimates, and synthetic demo records are labeled
                  explicitly across every view.
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="mt-4 flex items-center justify-center gap-1.5 rounded-xl border border-[#D8E6FB] py-1.5 text-xs font-medium text-[#5B6B86] hover:bg-[#F2F7FF] hover:text-[#1E3A9A]"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <>
                <ChevronLeft className="h-4 w-4" />
                <span>Collapse Rail</span>
              </>
            )}
          </button>
        </aside>

        {/* Mobile Drawer Overlay */}
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-[#172033]/35"
              onClick={() => setMobileNavOpen(false)}
            />
            <aside className="relative z-10 flex w-64 flex-col border-r border-[#D8E6FB] bg-white p-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-[#E4EEFD] pb-3">
                <span className="font-display text-sm font-bold text-[#1E3A9A]">
                  PACKAGE-ZERO Modules
                </span>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close navigation drawer"
                  className="rounded-lg p-1 text-[#5B6B86] hover:bg-[#F2F7FF]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="mt-3 space-y-1 overflow-y-auto">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = route === item.route;
                  return (
                    <button
                      key={item.route}
                      type="button"
                      onClick={() => handleNavClick(item.route)}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm ${
                        active
                          ? 'bg-[#1E3A9A] font-semibold text-white'
                          : 'text-[#5B6B86] hover:bg-[#F2F7FF] hover:text-[#1E3A9A]'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </aside>
          </div>
        )}

        {/* Main Workspace Content */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Compact Mobile Quick Strip */}
          <div className="flex items-center gap-1 overflow-x-auto border-b border-[#D8E6FB] bg-white/90 px-3 py-2 lg:hidden">
            {NAV_ITEMS.map((item) => {
              const active = route === item.route;
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => navigate(item.route)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                    active ? 'bg-[#1E3A9A] text-white' : 'text-[#5B6B86] hover:text-[#1E3A9A]'
                  }`}
                >
                  {item.shortLabel}
                </button>
              );
            })}
          </div>

          {(storageWarning || roleSwitchError) && (
            <div className="space-y-2 px-4 pt-4 md:px-6">
              {storageWarning && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-[#991B1B]">
                  <span>
                    <strong className="font-mono">STORAGE RECOVERY: </strong>
                    {storageWarning}
                  </span>
                  <button
                    type="button"
                    onClick={dismissStorageWarning}
                    className="rounded-lg border border-red-300 bg-white px-2.5 py-1 font-semibold text-[#991B1B] hover:bg-red-100"
                  >
                    Dismiss
                  </button>
                </div>
              )}
              {roleSwitchError && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-[#B45309]">
                  <span>
                    <strong className="font-mono">ROLE AUTHORIZATION NOTICE: </strong>
                    {roleSwitchError}
                  </span>
                  <button
                    type="button"
                    onClick={clearRoleSwitchError}
                    className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-semibold text-[#B45309] hover:bg-amber-100"
                  >
                    Dismiss
                  </button>
                </div>
              )}
            </div>
          )}

          <main className="min-w-0 flex-1 p-4 md:p-6">{children}</main>
        </div>
      </div>

      <ResearchAssistantDrawer />
    </div>
  );
}
