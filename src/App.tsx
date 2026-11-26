/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { WorkspaceLayout } from './components/WorkspaceLayout';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { DashboardPage } from './pages/DashboardPage';
import { DesignerPage } from './pages/DesignerPage';
import { ExperimentsPage } from './pages/ExperimentsPage';
import { LandingPage } from './pages/LandingPage';
import { MaterialsPage } from './pages/MaterialsPage';
import { ProtectionPage } from './pages/ProtectionPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { SimulatorPage } from './pages/SimulatorPage';
import { VerificationPage } from './pages/VerificationPage';
import { ZeroingPage } from './pages/ZeroingPage';

function AppRouter() {
  const { route } = useWorkspace();

  if (route === '/') {
    return <LandingPage />;
  }

  return (
    <WorkspaceLayout>
      {route === '/dashboard' && <DashboardPage />}
      {route === '/designer' && <DesignerPage />}
      {route === '/materials' && <MaterialsPage />}
      {route === '/simulator' && <SimulatorPage />}
      {route === '/protection' && <ProtectionPage />}
      {route === '/zeroing' && <ZeroingPage />}
      {route === '/verification' && <VerificationPage />}
      {route === '/experiments' && <ExperimentsPage />}
      {route === '/reports' && <ReportsPage />}
      {route === '/settings' && <SettingsPage />}
    </WorkspaceLayout>
  );
}

export default function App() {
  return (
    <WorkspaceProvider>
      <AppRouter />
    </WorkspaceProvider>
  );
}
