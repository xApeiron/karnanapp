import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { HomePage } from './pages/HomePage';
import { NewSessionPage } from './pages/NewSessionPage';
import { MaterialsPage } from './pages/MaterialsPage';
import { ArchivePage } from './pages/ArchivePage';
import { SettingsPage } from './pages/SettingsPage';
import { ClientIntakeQrPage } from './pages/ClientIntakeQrPage';

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/nueva-sesion" element={<NewSessionPage />} />
          <Route path="/material" element={<MaterialsPage />} />
          <Route path="/archivo" element={<ArchivePage />} />
          <Route path="/ajustes" element={<SettingsPage />} />
          <Route path="/cliente" element={<ClientIntakeQrPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
