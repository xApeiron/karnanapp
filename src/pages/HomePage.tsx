import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  ArrowRight,
  CloudUpload,
  FileCheck2,
  PackageCheck,
  PlusCircle,
  QrCode,
  Receipt,
  Sparkles,
} from 'lucide-react';
import { db } from '../db/database';
import { createAndShareFullBackup } from '../lib/backup';
import { daysUntilDate, formatCurrency, formatDateEs } from '../lib/crypto';
import { WaitingRoomQrModal } from '../components/WaitingRoomQrModal';

export function HomePage() {
  const [showWaitingQr, setShowWaitingQr] = useState(false);
  const [busyBackup, setBusyBackup] = useState(false);

  const settings = useLiveQuery(() => db.settings.get('main'), []);
  const materials = useLiveQuery(() => db.materials.toArray(), []);
  const recentSessions = useLiveQuery(
    () => db.sessions.orderBy('performedAt').reverse().limit(5).toArray(),
    []
  );
  const totalInvoices = useLiveQuery(() => db.invoices.count(), []);
  const totalClients = useLiveQuery(() => db.clients.count(), []);

  const activeMaterials = (materials ?? []).filter((m) => m.isActive);
  const expiringOrExpired = activeMaterials.filter(
    (m) => daysUntilDate(m.expiresAt) <= 30
  );

  const missingFiscalSetup =
    settings && (!settings.legalName.trim() || !settings.taxId.trim());

  const handleQuickBackup = async () => {
    setBusyBackup(true);
    try {
      await createAndShareFullBackup();
    } finally {
      setBusyBackup(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* First-time setup reminder */}
      {missingFiscalSetup && (
        <Link
          to="/ajustes"
          className="flex items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5"
        >
          <div>
            <p className="text-xs font-bold text-amber-300">
              Completa tus datos fiscales antes de facturar
            </p>
            <p className="text-[11px] text-zinc-300">
              Añade tu nombre, NIF, dirección y firma profesional en Ajustes.
            </p>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-amber-300" />
        </Link>
      )}

      {/* Backup reminder banner */}
      {settings && settings.unsavedSessionsCount > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-sky-500/35 bg-sky-500/10 p-3.5">
          <div>
            <p className="text-xs font-bold text-sky-300">
              {settings.unsavedSessionsCount} sesión(es) sin copia en iCloud
            </p>
            <p className="text-[11px] text-zinc-300">
              Guarda una copia rápida en Archivos (iCloud Drive) para no perder nada.
            </p>
          </div>
          <button
            type="button"
            disabled={busyBackup}
            onClick={() => void handleQuickBackup()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-sky-400 px-3 py-2 text-xs font-bold text-zinc-950 active:scale-95"
          >
            <CloudUpload className="h-3.5 w-3.5" />
            Guardar
          </button>
        </div>
      )}

      {/* Sanitary expiry alerts */}
      {expiringOrExpired.length > 0 && (
        <Link
          to="/material"
          className="block space-y-1 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3.5"
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-300">
              <AlertTriangle className="h-4 w-4" />
              Aviso Sanitario de Caducidad ({expiringOrExpired.length})
            </span>
            <span className="text-[11px] text-rose-200 underline">Revisar</span>
          </div>
          <p className="text-[11px] text-zinc-300">
            {expiringOrExpired
              .slice(0, 2)
              .map(
                (m) =>
                  `${m.brand} ${m.modelOrColor} (Lote ${m.batchNumber}: ${formatDateEs(
                    m.expiresAt
                  )})`
              )
              .join(' · ')}
          </p>
        </Link>
      )}

      {/* Hero Primary CTA */}
      <div className="rounded-3xl border border-zinc-800 bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-950 p-5 shadow-xl">
        <div className="flex items-center gap-2 text-xs font-semibold text-amber-400">
          <Sparkles className="h-4 w-4" />
          <span>Consentimiento + Sanidad + Factura en 1 paso</span>
        </div>
        <h2 className="mt-1 text-lg font-bold text-zinc-100">
          ¿Lista para tatuar?
        </h2>
        <p className="mt-0.5 text-xs text-zinc-400">
          Recoge la firma del cliente, asocia los lotes de agujas/tintas y genera su factura automáticamente.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <Link
            to="/nueva-sesion"
            className="flex items-center justify-center gap-2 rounded-2xl bg-amber-500 py-3.5 text-sm font-bold text-zinc-950 shadow-lg shadow-amber-500/20 active:scale-[0.99]"
          >
            <PlusCircle className="h-5 w-5" />
            Nueva Sesión
          </Link>

          <button
            type="button"
            onClick={() => setShowWaitingQr(true)}
            className="flex items-center justify-center gap-2 rounded-2xl border border-zinc-700 bg-zinc-800/80 py-3.5 text-xs font-semibold text-zinc-100 active:scale-[0.99]"
          >
            <QrCode className="h-4 w-4 text-amber-400" />
            QR Sala de Espera
          </button>
        </div>
      </div>

      {/* Quick Counters */}
      <div className="grid grid-cols-3 gap-2.5">
        <Link
          to="/archivo"
          className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3 text-center"
        >
          <FileCheck2 className="mx-auto h-4 w-4 text-amber-400" />
          <p className="mt-1 text-lg font-bold text-zinc-100">
            {totalClients ?? 0}
          </p>
          <p className="text-[11px] text-zinc-400">Clientes</p>
        </Link>

        <Link
          to="/material"
          className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3 text-center"
        >
          <PackageCheck className="mx-auto h-4 w-4 text-emerald-400" />
          <p className="mt-1 text-lg font-bold text-zinc-100">
            {activeMaterials.length}
          </p>
          <p className="text-[11px] text-zinc-400">Lotes activos</p>
        </Link>

        <Link
          to="/archivo?tab=facturas"
          className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3 text-center"
        >
          <Receipt className="mx-auto h-4 w-4 text-sky-400" />
          <p className="mt-1 text-lg font-bold text-zinc-100">
            {totalInvoices ?? 0}
          </p>
          <p className="text-[11px] text-zinc-400">Facturas</p>
        </Link>
      </div>

      {/* Recent Sessions */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-zinc-200">Últimas sesiones</h3>
          <Link to="/archivo" className="text-xs font-medium text-amber-400">
            Ver todas
          </Link>
        </div>

        {!recentSessions || recentSessions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-6 text-center text-xs text-zinc-500">
            Todavía no hay sesiones registradas. Pulsa "Nueva Sesión" para estrenar la app.
          </div>
        ) : (
          <div className="space-y-2">
            {recentSessions.map((s) => (
              <Link
                key={s.id}
                to={`/archivo?session=${s.id}`}
                className="flex items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3.5 transition hover:border-zinc-700"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-zinc-100">
                    {s.clientSnapshot.fullName}
                  </p>
                  <p className="truncate text-xs text-zinc-400">
                    {formatDateEs(s.dateOnly)} · {s.bodyArea || s.description || 'Tatuaje'}
                  </p>
                </div>
                <span className="shrink-0 rounded-xl bg-zinc-800 px-2.5 py-1 text-xs font-bold text-amber-300">
                  {formatCurrency(s.totalAmount)}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {showWaitingQr && (
        <WaitingRoomQrModal
          studioName={settings?.studioName || 'Estudio de Tatuaje'}
          onClose={() => setShowWaitingQr(false)}
        />
      )}
    </div>
  );
}
