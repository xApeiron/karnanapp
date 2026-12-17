import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeft,
  FolderArchive,
  Home,
  PackageCheck,
  PlusCircle,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import {
  db,
  ensureStudioSettings,
  requestPersistentStorage,
} from '../db/database';

export function AppShell() {
  const location = useLocation();
  const settings = useLiveQuery(() => db.settings.get('main'), []);
  const [persisted, setPersisted] = useState(false);

  useEffect(() => {
    void ensureStudioSettings();
    void requestPersistentStorage().then(setPersisted);
  }, []);

  // Hide studio navigation on public client QR intake route
  const isClientQrIntake = location.pathname.startsWith('/cliente');
  if (isClientQrIntake) {
    return (
      <div className="min-h-dvh bg-zinc-950 text-zinc-100">
        <Outlet />
      </div>
    );
  }

  const isOnSettings = location.pathname.startsWith('/ajustes');

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col bg-zinc-950 text-zinc-100">
      <header className="pt-safe sticky top-0 z-30 border-b border-zinc-800 bg-zinc-950/95 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2 px-4 py-2.5">
          <Link
            to="/"
            className="flex min-w-0 items-center gap-2.5 rounded-xl transition hover:opacity-90"
            title="Volver a Inicio"
          >
            {settings?.logoDataUrl ? (
              <img
                src={settings.logoDataUrl}
                alt="Logo"
                className="h-9 w-9 shrink-0 rounded-xl border border-zinc-800 object-cover"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-sm font-bold text-amber-400">
                KA
              </div>
            )}
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold tracking-tight text-zinc-100">
                {settings?.studioName || 'Mi Estudio Tattoo'}
              </h1>
              <p className="flex items-center gap-1 text-[11px] text-zinc-400">
                <ShieldCheck className="h-3 w-3 shrink-0 text-emerald-400" />
                <span className="truncate">
                  {persisted ? 'Guardado local protegido' : '100% Local · Offline'}
                </span>
              </p>
            </div>
          </Link>

          {isOnSettings ? (
            <Link
              to="/"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-zinc-950 shadow transition hover:bg-amber-400 active:scale-95"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Volver a Inicio
            </Link>
          ) : (
            <NavLink
              to="/ajustes"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800"
            >
              <Settings className="h-3.5 w-3.5" />
              Ajustes
            </NavLink>
          )}
        </div>
      </header>

      <main className="mb-safe-nav flex-1 px-4 py-4">
        <Outlet />
      </main>

      <nav className="pb-safe fixed right-0 bottom-0 left-0 z-30 border-t border-zinc-700/80 bg-zinc-900/95 shadow-[0_-4px_20px_rgba(0,0,0,0.6)] backdrop-blur-lg">
        <div className="mx-auto grid max-w-2xl grid-cols-4 gap-1 px-2 pt-1.5">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-xs font-semibold transition ${
                isActive
                  ? 'bg-amber-500/15 text-amber-400'
                  : 'text-zinc-300 hover:bg-zinc-800/70'
              }`
            }
          >
            <Home className="h-5 w-5" />
            <span>Inicio</span>
          </NavLink>

          <NavLink
            to="/nueva-sesion"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-xs font-semibold transition ${
                isActive
                  ? 'bg-amber-500/15 text-amber-400'
                  : 'text-zinc-200 hover:bg-zinc-800/70'
              }`
            }
          >
            <PlusCircle className="h-5 w-5 text-amber-400" />
            <span>Nueva Sesión</span>
          </NavLink>

          <NavLink
            to="/material"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-xs font-semibold transition ${
                isActive
                  ? 'bg-amber-500/15 text-amber-400'
                  : 'text-zinc-300 hover:bg-zinc-800/70'
              }`
            }
          >
            <PackageCheck className="h-5 w-5" />
            <span>Material</span>
          </NavLink>

          <NavLink
            to="/archivo"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-xs font-semibold transition ${
                isActive
                  ? 'bg-amber-500/15 text-amber-400'
                  : 'text-zinc-300 hover:bg-zinc-800/70'
              }`
            }
          >
            <FolderArchive className="h-5 w-5" />
            <span>Archivo</span>
          </NavLink>
        </div>
      </nav>
    </div>
  );
}
