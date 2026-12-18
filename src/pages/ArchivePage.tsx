import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Camera,
  CameraOff,
  Download,
  FileSignature,
  FileSpreadsheet,
  FolderArchive,
  HeartHandshake,
  Receipt,
  RotateCcw,
  Search,
  Share2,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  buildDefaultSettings,
  createRectificativeInvoice,
  db,
} from '../db/database';
import type {
  Invoice,
  SessionMaterialUsage,
  TattooSession,
} from '../types/models';
import {
  formatCurrency,
  formatDateEs,
  roundCurrency,
  todayIsoDate,
} from '../lib/crypto';
import { shareOrDownloadBlob } from '../lib/backup';
import {
  generateAftercarePdf,
  generateConsentPdf,
  generateInvoicePdf,
  type TraceabilityRow,
} from '../lib/pdfGenerator';
import {
  exportGestoriaZip,
  exportSanitaryRegistryCsv,
  exportSanitaryRegistryPdf,
} from '../lib/exporters';

type ArchiveTab = 'sesiones' | 'facturas' | 'sanidad';
type QuarterFilter = 'ALL' | '1T' | '2T' | '3T' | '4T';

export function ArchivePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as ArchiveTab) || 'sesiones';
  const [tab, setTab] = useState<ArchiveTab>(
    ['sesiones', 'facturas', 'sanidad'].includes(initialTab)
      ? initialTab
      : 'sesiones'
  );

  const settings = useLiveQuery(() => db.settings.get('main'), []);
  const sessions = useLiveQuery(
    () => db.sessions.orderBy('performedAt').reverse().toArray(),
    []
  );
  const invoices = useLiveQuery(
    () => db.invoices.orderBy('createdAt').reverse().toArray(),
    []
  );
  const allUsages = useLiveQuery(
    () => db.sessionMaterials.orderBy('dateOnly').reverse().toArray(),
    []
  );

  // Filters
  const [query, setQuery] = useState('');
  const [currentYear] = useState(() => new Date().getFullYear());
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [quarter, setQuarter] = useState<QuarterFilter>('ALL');

  const [sanitaryFrom, setSanitaryFrom] = useState(
    () => `${new Date().getFullYear()}-01-01`
  );
  const [sanitaryTo, setSanitaryTo] = useState(() => todayIsoDate());

  // Rectificative modal state
  const [rectifyTarget, setRectifyTarget] = useState<Invoice | null>(null);
  const [rectifyMode, setRectifyMode] = useState<
    'full_cancellation' | 'custom_difference'
  >('full_cancellation');
  const [rectifyReason, setRectifyReason] = useState('');
  const [rectifyDiff, setRectifyDiff] = useState('');
  const [rectifyClientName, setRectifyClientName] = useState('');
  const [rectifyClientDoc, setRectifyClientDoc] = useState('');
  const [rectifyClientAddr, setRectifyClientAddr] = useState('');
  const [busyExport, setBusyExport] = useState(false);
  const [feedback, setFeedback] = useState('');

  const switchTab = (next: ArchiveTab) => {
    setTab(next);
    setSearchParams({ tab: next });
  };

  // Group materials by sessionId
  const usagesMap = useMemo(() => {
    const map = new Map<string, SessionMaterialUsage[]>();
    for (const u of allUsages ?? []) {
      const arr = map.get(u.sessionId) ?? [];
      arr.push(u);
      map.set(u.sessionId, arr);
    }
    return map;
  }, [allUsages]);

  // Filtered Sessions
  const filteredSessions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (sessions ?? []).filter((s) => {
      if (!q) return true;
      return (
        s.clientSnapshot.fullName.toLowerCase().includes(q) ||
        s.clientSnapshot.documentNumber.toLowerCase().includes(q) ||
        s.bodyArea.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q)
      );
    });
  }, [sessions, query]);

  // Filtered Invoices by Year + Quarter + Query
  const filteredInvoices = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (invoices ?? []).filter((inv) => {
      const [yStr, mStr] = inv.issueDate.split('-');
      const y = Number(yStr);
      const m = Number(mStr);
      if (y !== selectedYear) return false;
      if (quarter === '1T' && !(m >= 1 && m <= 3)) return false;
      if (quarter === '2T' && !(m >= 4 && m <= 6)) return false;
      if (quarter === '3T' && !(m >= 7 && m <= 9)) return false;
      if (quarter === '4T' && !(m >= 10 && m <= 12)) return false;

      if (!q) return true;
      return (
        inv.fullNumber.toLowerCase().includes(q) ||
        inv.clientSnapshot.fullName.toLowerCase().includes(q) ||
        inv.clientSnapshot.documentNumber.toLowerCase().includes(q) ||
        inv.concept.toLowerCase().includes(q)
      );
    });
  }, [invoices, selectedYear, quarter, query]);

  const invoiceTotals = useMemo(() => {
    let base = 0;
    let vat = 0;
    let total = 0;
    for (const inv of filteredInvoices) {
      base += inv.baseAmount;
      vat += inv.vatAmount;
      total += inv.totalAmount;
    }
    return {
      base: roundCurrency(base),
      vat: roundCurrency(vat),
      total: roundCurrency(total),
    };
  }, [filteredInvoices]);

  // Build 10. TRAZABILIDAD rows (1 row per tattoo session, grouping pigmentos & agujas)
  const filteredTraceabilityRows = useMemo<TraceabilityRow[]>(() => {
    const q = query.trim().toLowerCase();
    const rows: TraceabilityRow[] = [];

    for (const s of sessions ?? []) {
      if (sanitaryFrom && s.dateOnly < sanitaryFrom) continue;
      if (sanitaryTo && s.dateOnly > sanitaryTo) continue;

      const mats = usagesMap.get(s.id) ?? [];
      const inks = mats.filter((m) => m.snapshotCategory === 'ink');
      const needles = mats.filter((m) => m.snapshotCategory === 'needle');
      const applicatorName =
        s.applicatorName || settings?.legalName || 'Carmen Sánchez Valdés';

      if (q) {
        const hay = [
          s.clientSnapshot.fullName,
          s.clientSnapshot.documentNumber,
          s.clientSnapshot.phone,
          applicatorName,
          ...mats.map(
            (m) =>
              `${m.snapshotBrand} ${m.snapshotModelOrColor} ${m.snapshotBatchNumber}`
          ),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) continue;
      }

      rows.push({
        sessionId: s.id,
        dateOnly: s.dateOnly,
        clientFullName: s.clientSnapshot.fullName,
        clientPhone: s.clientSnapshot.phone,
        clientDocument: `${s.clientSnapshot.documentType} ${s.clientSnapshot.documentNumber}`,
        bodyArea: s.bodyArea,
        applicatorName,
        applicatorSignatureDataUrl:
          s.artistSignatureDataUrl || settings?.artistSignatureDataUrl,
        inks,
        needles,
      });
    }

    return rows;
  }, [sessions, usagesMap, sanitaryFrom, sanitaryTo, query, settings]);

  const handleShareSessionConsent = async (s: TattooSession) => {
    const mats = usagesMap.get(s.id) ?? [];
    const snap = settings ?? buildDefaultSettings();
    const blob = await generateConsentPdf(s, mats, snap);
    await shareOrDownloadBlob(
      blob,
      `consentimiento-boja-${s.dateOnly}-${s.clientSnapshot.documentNumber}.pdf`,
      `Consentimiento ${s.clientSnapshot.fullName}`
    );
  };

  const handleShareSessionAftercare = async (s: TattooSession) => {
    const snap = settings ?? buildDefaultSettings();
    const blob = await generateAftercarePdf(s, snap);
    await shareOrDownloadBlob(
      blob,
      `cuidados-${s.clientSnapshot.documentNumber}.pdf`,
      'Guía de Cuidados'
    );
  };

  const handleShareInvoice = async (inv: Invoice) => {
    const blob = await generateInvoicePdf(inv, settings?.logoDataUrl);
    await shareOrDownloadBlob(
      blob,
      `factura-${inv.fullNumber}.pdf`,
      `Factura ${inv.fullNumber}`
    );
  };

  const handleExportQuarterZip = async () => {
    if (filteredInvoices.length === 0) return;
    setBusyExport(true);
    try {
      const chronInvoices = [...filteredInvoices].reverse();
      await exportGestoriaZip(
        chronInvoices,
        `${selectedYear}-${quarter}`,
        settings?.logoDataUrl
      );
    } finally {
      setBusyExport(false);
    }
  };

  const openRectifyModal = (inv: Invoice) => {
    setRectifyTarget(inv);
    setRectifyMode('full_cancellation');
    setRectifyReason('');
    setRectifyDiff(String(-Math.abs(inv.totalAmount)));
    setRectifyClientName(inv.clientSnapshot.fullName);
    setRectifyClientDoc(inv.clientSnapshot.documentNumber);
    setRectifyClientAddr(inv.clientSnapshot.fiscalAddress);
  };

  const handleConfirmRectificative = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rectifyTarget) return;
    try {
      const created = await createRectificativeInvoice({
        originalInvoiceId: rectifyTarget.id,
        reason: rectifyReason,
        mode: rectifyMode,
        differenceAmount: Number(rectifyDiff.replace(',', '.')) || 0,
        correctedClientSnapshot: {
          ...rectifyTarget.clientSnapshot,
          fullName:
            rectifyClientName.trim() || rectifyTarget.clientSnapshot.fullName,
          documentNumber:
            rectifyClientDoc.trim().toUpperCase() ||
            rectifyTarget.clientSnapshot.documentNumber,
          fiscalAddress:
            rectifyClientAddr.trim() ||
            rectifyTarget.clientSnapshot.fiscalAddress,
        },
      });
      setRectifyTarget(null);
      setFeedback(
        `Factura rectificativa ${created.fullNumber} emitida correctamente.`
      );
      setTimeout(() => setFeedback(''), 4000);
    } catch (err) {
      window.alert(
        err instanceof Error
          ? err.message
          : 'No se pudo emitir la rectificativa.'
      );
    }
  };

  const availableYears = useMemo(() => {
    const years = new Set<number>([currentYear]);
    for (const inv of invoices ?? []) {
      const y = Number(inv.issueDate.slice(0, 4));
      if (y) years.add(y);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [invoices, currentYear]);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-zinc-100">
          Archivo, Facturas y 10. Trazabilidad
        </h2>
        <p className="text-xs text-zinc-400">
          Consentimientos Decreto 71/2017 BOJA, facturación trimestral y hoja oficial 10. Trazabilidad.
        </p>
      </div>

      {/* Sub-navigation */}
      <div className="grid grid-cols-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-1">
        <button
          type="button"
          onClick={() => switchTab('sesiones')}
          className={`rounded-xl py-2 text-xs font-semibold transition ${
            tab === 'sesiones'
              ? 'bg-zinc-800 text-amber-300 shadow'
              : 'text-zinc-400'
          }`}
        >
          Sesiones ({sessions?.length ?? 0})
        </button>
        <button
          type="button"
          onClick={() => switchTab('facturas')}
          className={`rounded-xl py-2 text-xs font-semibold transition ${
            tab === 'facturas'
              ? 'bg-zinc-800 text-amber-300 shadow'
              : 'text-zinc-400'
          }`}
        >
          Facturas ({invoices?.length ?? 0})
        </button>
        <button
          type="button"
          onClick={() => switchTab('sanidad')}
          className={`rounded-xl py-2 text-xs font-semibold transition ${
            tab === 'sanidad'
              ? 'bg-zinc-800 text-amber-300 shadow'
              : 'text-zinc-400'
          }`}
        >
          Trazabilidad ({sessions?.length ?? 0})
        </button>
      </div>

      {feedback && (
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-300">
          {feedback}
        </div>
      )}

      {/* Universal Search Input */}
      <div className="relative">
        <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-zinc-500" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            tab === 'sanidad'
              ? 'Buscar por usuaria, teléfono, DNI, nº de lote o marca...'
              : 'Buscar por nombre de cliente, DNI o número...'
          }
          className="w-full rounded-2xl border border-zinc-800 bg-zinc-900/90 py-2.5 pr-4 pl-10 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
        />
      </div>

      {/* TAB 1: SESIONES Y CONSENTIMIENTOS BOJA */}
      {tab === 'sesiones' && (
        <div className="space-y-2.5">
          {filteredSessions.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-zinc-800 bg-zinc-900/40 p-8 text-center text-xs text-zinc-500">
              No hay sesiones registradas que coincidan con la búsqueda.
            </div>
          ) : (
            filteredSessions.map((s) => {
              const linkedInvoice = (invoices ?? []).find(
                (i) => i.id === s.invoiceId
              );
              const matCount = (usagesMap.get(s.id) ?? []).length;

              return (
                <div
                  key={s.id}
                  className="space-y-2.5 rounded-2xl border border-zinc-800 bg-zinc-900/80 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-zinc-100">
                          {s.clientSnapshot.fullName}
                        </span>
                        <span className="font-mono text-xs text-zinc-400">
                          ({s.clientSnapshot.documentNumber})
                        </span>
                        {s.isMinor && (
                          <span className="rounded-md bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                            MENOR
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-zinc-400">
                        {formatDateEs(s.dateOnly)} · {s.bodyArea} ·{' '}
                        {s.applicatorName || 'Carmen'} · {matCount} material(es)
                      </p>
                      {s.privateNotes && (
                        <p className="mt-1 text-[11px] italic text-zinc-400">
                          Nota: {s.privateNotes}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col items-end gap-1">
                      <span className="rounded-xl bg-zinc-800 px-2.5 py-1 text-xs font-bold text-amber-300">
                        {formatCurrency(s.totalAmount)}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                          s.acceptedImageRights
                            ? 'text-emerald-400'
                            : 'text-zinc-500'
                        }`}
                      >
                        {s.acceptedImageRights ? (
                          <>
                            <Camera className="h-3 w-3" /> RRSS: Sí
                          </>
                        ) : (
                          <>
                            <CameraOff className="h-3 w-3" /> RRSS: No
                          </>
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 border-t border-zinc-800/80 pt-2.5">
                    <button
                      type="button"
                      onClick={() => void handleShareSessionConsent(s)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-100 active:scale-95"
                    >
                      <FileSignature className="h-3.5 w-3.5 text-amber-400" />
                      Consentimiento BOJA
                    </button>

                    {linkedInvoice && (
                      <button
                        type="button"
                        onClick={() => void handleShareInvoice(linkedInvoice)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 active:scale-95"
                      >
                        <Receipt className="h-3.5 w-3.5" />
                        {linkedInvoice.fullNumber}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleShareSessionAftercare(s)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-300 active:scale-95"
                    >
                      <HeartHandshake className="h-3.5 w-3.5 text-emerald-400" />
                      Cuidados
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: FACTURAS Y GESTORÍA */}
      {tab === 'facturas' && (
        <div className="space-y-3.5">
          <div className="space-y-3 rounded-3xl border border-amber-500/30 bg-zinc-900/90 p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-bold text-amber-300">
                <FolderArchive className="h-4 w-4" />
                Exportar Trimestre para Gestoría
              </h3>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs font-bold text-zinc-200"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {(['ALL', '1T', '2T', '3T', '4T'] as QuarterFilter[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setQuarter(q)}
                  className={`rounded-xl border py-1.5 text-xs font-bold ${
                    quarter === q
                      ? 'border-amber-500 bg-amber-500 text-zinc-950'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                  }`}
                >
                  {q === 'ALL' ? 'Año' : q}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-2xl border border-zinc-800 bg-zinc-950/80 p-2.5 text-center text-xs">
              <div>
                <p className="text-[10px] text-zinc-500">Base Imponible</p>
                <p className="font-bold text-zinc-200">
                  {formatCurrency(invoiceTotals.base)}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-zinc-500">IVA Repercutido</p>
                <p className="font-bold text-zinc-200">
                  {formatCurrency(invoiceTotals.vat)}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-zinc-500">Total Facturado</p>
                <p className="font-bold text-amber-300">
                  {formatCurrency(invoiceTotals.total)}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={busyExport || filteredInvoices.length === 0}
              onClick={() => void handleExportQuarterZip()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 py-3 text-xs font-bold text-zinc-950 active:scale-[0.99] disabled:opacity-40"
            >
              <Download className="h-4 w-4" />
              Descargar ZIP Gestoría ({filteredInvoices.length} PDFs + Excel CSV)
            </button>
          </div>

          {filteredInvoices.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-zinc-800 bg-zinc-900/40 p-8 text-center text-xs text-zinc-500">
              No hay facturas emitidas en este periodo.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredInvoices.map((inv) => {
                const isRect = inv.invoiceType === 'rectificative';
                return (
                  <div
                    key={inv.id}
                    className={`space-y-2.5 rounded-2xl border p-3.5 ${
                      isRect
                        ? 'border-rose-500/35 bg-rose-950/15'
                        : 'border-zinc-800 bg-zinc-900/80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-sm font-bold text-zinc-100">
                            {inv.fullNumber}
                          </span>
                          {isRect ? (
                            <span className="rounded-md bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                              RECTIFICA A {inv.rectifiesFullNumber}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md bg-zinc-800 px-2 py-0.5 text-[10px] text-zinc-400">
                              <ShieldCheck className="h-3 w-3 text-emerald-400" />
                              Inmutable
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs font-medium text-zinc-200">
                          {inv.clientSnapshot.fullName} ({inv.clientSnapshot.documentNumber})
                        </p>
                        <p className="text-[11px] text-zinc-400">
                          {formatDateEs(inv.issueDate)} · {inv.paymentMethod} · {inv.concept}
                        </p>
                      </div>

                      <span
                        className={`shrink-0 rounded-xl px-2.5 py-1 text-xs font-bold ${
                          isRect
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-zinc-800 text-amber-300'
                        }`}
                      >
                        {formatCurrency(inv.totalAmount)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between border-t border-zinc-800/80 pt-2.5">
                      <span className="font-mono text-[10px] text-zinc-500">
                        SHA-256: {inv.recordHash.slice(0, 14)}...
                      </span>
                      <div className="flex gap-2">
                        {!isRect && (
                          <button
                            type="button"
                            onClick={() => openRectifyModal(inv)}
                            className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-medium text-zinc-300"
                          >
                            <RotateCcw className="h-3 w-3 text-rose-400" />
                            Rectificar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleShareInvoice(inv)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-100"
                        >
                          <Share2 className="h-3.5 w-3.5 text-amber-400" />
                          PDF
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: 10. TRAZABILIDAD (OFICIAL SANIDAD) */}
      {tab === 'sanidad' && (
        <div className="space-y-3.5">
          <div className="space-y-3 rounded-3xl border border-emerald-500/30 bg-zinc-900/90 p-4">
            <div>
              <h3 className="text-sm font-bold text-emerald-300">
                10. TRAZABILIDAD — Documento de trazabilidad
              </h3>
              <p className="text-[11px] text-zinc-400">
                Genera la tabla oficial con las 6 columnas de Sanidad (Fecha, Usuaria + Teléfono, Actividad Tatuaje, Aplicador con firma, Pigmentos y Agujas).
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Desde fecha
                </label>
                <input
                  type="date"
                  value={sanitaryFrom}
                  onChange={(e) => setSanitaryFrom(e.target.value)}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Hasta fecha
                </label>
                <input
                  type="date"
                  value={sanitaryTo}
                  onChange={(e) => setSanitaryTo(e.target.value)}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  void exportSanitaryRegistryPdf(
                    [...filteredTraceabilityRows].reverse(),
                    settings ?? buildDefaultSettings(),
                    sanitaryFrom,
                    sanitaryTo
                  )
                }
                className="flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-500 py-3 text-xs font-bold text-zinc-950 active:scale-95"
              >
                <Download className="h-4 w-4" />
                Descargar 10. Trazabilidad PDF
              </button>

              <button
                type="button"
                onClick={() =>
                  void exportSanitaryRegistryCsv(
                    [...filteredTraceabilityRows].reverse(),
                    sanitaryFrom,
                    sanitaryTo
                  )
                }
                className="flex items-center justify-center gap-1.5 rounded-2xl border border-zinc-700 bg-zinc-800 py-3 text-xs font-semibold text-zinc-100 active:scale-95"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
                Exportar Excel CSV
              </button>
            </div>
          </div>

          {filteredTraceabilityRows.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-zinc-800 bg-zinc-900/40 p-8 text-center text-xs text-zinc-500">
              No hay sesiones registradas en esas fechas.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredTraceabilityRows.map((row) => (
                <div
                  key={row.sessionId}
                  className="space-y-2 rounded-2xl border border-zinc-800 bg-zinc-900/80 p-3.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2 border-b border-zinc-800/80 pb-2">
                    <div>
                      <span className="font-bold text-zinc-100">
                        {row.clientFullName}
                      </span>
                      <p className="text-[11px] text-zinc-400">
                        {row.clientPhone ? `Tel: ${row.clientPhone} · ` : ''}
                        {row.clientDocument}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="font-mono text-xs font-bold text-amber-300">
                        {formatDateEs(row.dateOnly)}
                      </span>
                      <p className="text-[11px] text-zinc-400">
                        Aplicadora: {row.applicatorName}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="rounded-xl bg-zinc-950/70 p-2.5">
                      <p className="text-[10px] font-bold uppercase text-sky-400">
                        Pigmentos (Marca, Lote y Color)
                      </p>
                      {row.inks.length === 0 ? (
                        <p className="mt-0.5 text-[11px] text-zinc-500">—</p>
                      ) : (
                        row.inks.map((i) => (
                          <p key={i.id} className="mt-0.5 text-[11px] text-zinc-200">
                            <strong>{i.snapshotBrand}</strong> · {i.snapshotModelOrColor}{' '}
                            <span className="font-mono text-amber-300">
                              Lot {i.snapshotBatchNumber}
                            </span>
                          </p>
                        ))
                      )}
                    </div>

                    <div className="rounded-xl bg-zinc-950/70 p-2.5">
                      <p className="text-[10px] font-bold uppercase text-amber-400">
                        Agujas (Denominación y Lote)
                      </p>
                      {row.needles.length === 0 ? (
                        <p className="mt-0.5 text-[11px] text-zinc-500">—</p>
                      ) : (
                        row.needles.map((n) => (
                          <p key={n.id} className="mt-0.5 text-[11px] text-zinc-200">
                            <strong>{n.snapshotBrand}</strong> {n.snapshotModelOrColor} ·{' '}
                            {formatDateEs(n.snapshotExpiresAt)}{' '}
                            <span className="font-mono text-amber-300">
                              Lot {n.snapshotBatchNumber}
                            </span>
                          </p>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Rectificative Invoice Modal */}
      {rectifyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md">
          <form
            onSubmit={(e) => void handleConfirmRectificative(e)}
            className="w-full max-w-md space-y-3.5 rounded-3xl border border-zinc-800 bg-zinc-900 p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-rose-300">
                Emitir Factura Rectificativa de {rectifyTarget.fullNumber}
              </h3>
              <button
                type="button"
                onClick={() => setRectifyTarget(null)}
                className="rounded-lg p-1 text-zinc-400"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-xs text-zinc-400">
              Las facturas emitidas no se borran por normativa antifraude. Esta acción crea una factura rectificativa correlativa vinculada a {rectifyTarget.fullNumber}.
            </p>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRectifyMode('full_cancellation')}
                className={`rounded-xl border py-2 text-xs font-bold ${
                  rectifyMode === 'full_cancellation'
                    ? 'border-rose-500 bg-rose-500/15 text-rose-300'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                }`}
              >
                Anulación total (-{formatCurrency(rectifyTarget.totalAmount)})
              </button>
              <button
                type="button"
                onClick={() => setRectifyMode('custom_difference')}
                className={`rounded-xl border py-2 text-xs font-bold ${
                  rectifyMode === 'custom_difference'
                    ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                }`}
              >
                Diferencia / Datos
              </button>
            </div>

            {rectifyMode === 'custom_difference' && (
              <div className="space-y-2 rounded-2xl border border-zinc-800 bg-zinc-950 p-3">
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-400">
                    Diferencia de importe (€, usa negativo para devolver o 0 si solo corriges NIF/dirección)
                  </label>
                  <input
                    type="text"
                    value={rectifyDiff}
                    onChange={(e) => setRectifyDiff(e.target.value)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                  />
                </div>
                <input
                  type="text"
                  value={rectifyClientName}
                  onChange={(e) => setRectifyClientName(e.target.value)}
                  placeholder="Nombre fiscal corregido"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                />
                <input
                  type="text"
                  value={rectifyClientDoc}
                  onChange={(e) =>
                    setRectifyClientDoc(e.target.value.toUpperCase())
                  }
                  placeholder="NIF/DNI corregido"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 uppercase text-xs text-zinc-100"
                />
                <input
                  type="text"
                  value={rectifyClientAddr}
                  onChange={(e) => setRectifyClientAddr(e.target.value)}
                  placeholder="Dirección fiscal corregida"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Motivo de la rectificación (obligatorio) *
              </label>
              <input
                type="text"
                required
                value={rectifyReason}
                onChange={(e) => setRectifyReason(e.target.value)}
                placeholder="Ej. Error en importe cobrado / Corrección de DNI"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-xs text-zinc-100"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-2xl bg-rose-500 py-3 text-xs font-bold text-white"
            >
              Emitir Factura Rectificativa
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
