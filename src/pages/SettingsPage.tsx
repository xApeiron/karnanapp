import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  CloudUpload,
  FileText,
  FolderInput,
  ImagePlus,
  Lock,
  Plus,
  Receipt,
  RotateCcw,
  Save,
  Store,
  Trash2,
  Users,
} from 'lucide-react';
import { db, ensureStudioSettings } from '../db/database';
import type { ApplicatorProfile, StudioSettings } from '../types/models';
import {
  createAndShareFullBackup,
  resizeImageFileToDataUrl,
  restoreBackupFromFile,
} from '../lib/backup';
import { sha256Hex } from '../lib/crypto';
import {
  DEFAULT_AFTERCARE_TEMPLATE,
  DEFAULT_APPLICATORS,
  DEFAULT_CONSENT_TEMPLATE,
} from '../lib/templates';
import { SignaturePad } from '../components/SignaturePad';

export function SettingsPage() {
  const [form, setForm] = useState<StudioSettings | null>(null);
  const [newPin, setNewPin] = useState('');
  const [savedBanner, setSavedBanner] = useState('');
  const [errorBanner, setErrorBanner] = useState('');
  const [busyBackup, setBusyBackup] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void ensureStudioSettings().then(setForm);
  }, []);

  if (!form) {
    return (
      <div className="py-12 text-center text-sm text-zinc-400">
        Cargando ajustes...
      </div>
    );
  }

  const showToast = (msg: string) => {
    setSavedBanner(msg);
    setErrorBanner('');
    setTimeout(() => setSavedBanner(''), 3500);
  };

  const updateApplicator = (
    idx: number,
    patch: Partial<ApplicatorProfile>
  ) => {
    const list = [...(form.applicators || DEFAULT_APPLICATORS)];
    list[idx] = { ...list[idx], ...patch };
    setForm({ ...form, applicators: list });
  };

  const addApplicator = () => {
    const list = [...(form.applicators || [])];
    list.push({
      id: crypto.randomUUID(),
      fullName: '',
      sanitaryAuthNumber: '',
      address: 'C/ Trebujena 14b',
      phone: '',
    });
    setForm({ ...form, applicators: list });
  };

  const removeApplicator = (idx: number) => {
    const list = [...(form.applicators || [])];
    if (list.length <= 1) return;
    const removed = list[idx];
    list.splice(idx, 1);
    const nextDefault =
      form.defaultApplicatorId === removed.id
        ? list[0].id
        : form.defaultApplicatorId;
    setForm({
      ...form,
      applicators: list,
      defaultApplicatorId: nextDefault,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      let updatedPinHash = form.pinHash;
      if (newPin.trim()) {
        if (!/^\d{4}$/.test(newPin.trim())) {
          setErrorBanner('El PIN debe tener exactamente 4 números.');
          return;
        }
        updatedPinHash = await sha256Hex(newPin.trim());
      }

      const nextSettings: StudioSettings = {
        ...form,
        pinHash: updatedPinHash,
        nextInvoiceNumber: Math.max(1, Number(form.nextInvoiceNumber) || 1),
        nextRectificativeNumber: Math.max(
          1,
          Number(form.nextRectificativeNumber) || 1
        ),
        defaultVatRate: Number(form.defaultVatRate) || 0,
        irpfRate: Number(form.irpfRate) || 0,
        updatedAt: new Date().toISOString(),
      };

      await db.settings.put(nextSettings);
      setForm(nextSettings);
      setNewPin('');
      showToast('Ajustes del establecimiento guardados.');
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'No se pudieron guardar los ajustes.'
      );
    }
  };

  const handleBackupNow = async () => {
    setBusyBackup(true);
    setErrorBanner('');
    try {
      await createAndShareFullBackup();
      const refreshed = await ensureStudioSettings();
      setForm(refreshed);
      showToast('Copia de seguridad generada. Guárdala en Archivos (iCloud Drive).');
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Error al generar la copia.'
      );
    } finally {
      setBusyBackup(false);
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const confirmed = window.confirm(
      '¿Restaurar esta copia de seguridad? Se reemplazarán los datos actuales del dispositivo por los de la copia seleccionada.'
    );
    if (!confirmed) return;

    setBusyBackup(true);
    setErrorBanner('');
    try {
      const stats = await restoreBackupFromFile(file);
      const refreshed = await ensureStudioSettings();
      setForm(refreshed);
      showToast(
        `Copia restaurada: ${stats.clients} clientes, ${stats.sessions} sesiones y ${stats.invoices} facturas.`
      );
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Error al restaurar la copia.'
      );
    } finally {
      setBusyBackup(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 320);
      setForm((prev) => (prev ? { ...prev, logoDataUrl: dataUrl } : prev));
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'No se pudo cargar el logotipo.'
      );
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-5 pb-8">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-zinc-100">Ajustes del Estudio</h2>
          <p className="text-xs text-zinc-400">
            Configuración oficial Decreto 71/2017 BOJA, datos fiscales y copias en iCloud.
          </p>
        </div>
        <Link
          to="/"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-semibold text-zinc-100 hover:bg-zinc-700"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-amber-400" />
          Inicio
        </Link>
      </div>

      {savedBanner && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs font-medium text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{savedBanner}</span>
        </div>
      )}

      {errorBanner && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs font-medium text-rose-300">
          {errorBanner}
        </div>
      )}

      {/* iCloud / Local Backup Card */}
      <section className="space-y-3 rounded-3xl border border-amber-500/30 bg-zinc-900/90 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-amber-300">
              <CloudUpload className="h-4 w-4" />
              Copia de Seguridad (iCloud Drive)
            </h3>
            <p className="mt-0.5 text-xs text-zinc-400">
              {form.lastBackupAt
                ? `Última copia: ${new Date(form.lastBackupAt).toLocaleString('es-ES')}`
                : 'Aún no has guardado ninguna copia en Archivos / iCloud Drive.'}
            </p>
          </div>
          {form.unsavedSessionsCount > 0 && (
            <span className="shrink-0 rounded-full bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-300">
              {form.unsavedSessionsCount} sin copia
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={busyBackup}
            onClick={() => void handleBackupNow()}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-amber-500 px-4 py-3 text-xs font-bold text-zinc-950 active:scale-[0.99] disabled:opacity-50"
          >
            <CloudUpload className="h-4 w-4" />
            Guardar copia en iCloud / Archivos
          </button>

          <button
            type="button"
            disabled={busyBackup}
            onClick={() => restoreInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-zinc-700 bg-zinc-800 px-4 py-3 text-xs font-semibold text-zinc-200 active:scale-[0.99] disabled:opacity-50"
          >
            <FolderInput className="h-4 w-4" />
            Restaurar copia (.zip / .json)
          </button>
          <input
            ref={restoreInputRef}
            type="file"
            accept=".zip,.json,application/zip,application/json"
            onChange={(e) => void handleRestoreFile(e)}
            className="hidden"
          />
        </div>
      </section>

      {/* Establishment & Fiscal Details */}
      <section className="space-y-3.5 rounded-3xl border border-zinc-800 bg-zinc-900/70 p-4">
        <h3 className="flex items-center gap-2 text-sm font-bold text-zinc-100">
          <Store className="h-4 w-4 text-amber-400" />
          Datos del Establecimiento y Facturación
        </h3>

        <div className="flex items-center gap-3">
          {form.logoDataUrl ? (
            <img
              src={form.logoDataUrl}
              alt="Logo estudio"
              className="h-16 w-16 rounded-2xl border border-zinc-700 object-cover"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-dashed border-zinc-700 bg-zinc-800/60 text-xs text-zinc-500">
              Sin logo
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-medium text-zinc-200"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              Subir logo para Facturas
            </button>
            {form.logoDataUrl && (
              <button
                type="button"
                onClick={() => setForm({ ...form, logoDataUrl: undefined })}
                className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 px-2.5 py-2 text-xs text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Quitar
              </button>
            )}
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleLogoUpload(e)}
              className="hidden"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Nombre del establecimiento (BOJA)
            </label>
            <input
              type="text"
              value={form.studioName}
              onChange={(e) => setForm({ ...form, studioName: e.target.value })}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Nombre fiscal titular (para Factura) *
            </label>
            <input
              type="text"
              value={form.legalName}
              onChange={(e) => setForm({ ...form, legalName: e.target.value })}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              NIF / DNI fiscal (para Factura) *
            </label>
            <input
              type="text"
              value={form.taxId}
              onChange={(e) =>
                setForm({ ...form, taxId: e.target.value.toUpperCase() })
              }
              placeholder="12345678Z"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 uppercase text-zinc-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Teléfono del establecimiento
            </label>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Dirección del establecimiento / fiscal *
            </label>
            <input
              type="text"
              value={form.fiscalAddress}
              onChange={(e) =>
                setForm({ ...form, fiscalAddress: e.target.value })
              }
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Correo electrónico del establecimiento
            </label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100"
            />
          </div>
        </div>

        <div className="pt-2">
          <SignaturePad
            label="Tu firma profesional (Aplicadora)"
            sublabel="Sale firmada automáticamente en el Consentimiento BOJA y en el Documento 10. Trazabilidad"
            value={form.artistSignatureDataUrl}
            onChange={(dataUrl) =>
              setForm((prev) =>
                prev
                  ? { ...prev, artistSignatureDataUrl: dataUrl || undefined }
                  : prev
              )
            }
            height={145}
          />
        </div>
      </section>

      {/* Applicators of the Technique (BOJA Box 2) */}
      <section className="space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900/70 p-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-zinc-100">
              <Users className="h-4 w-4 text-amber-400" />
              Aplicadores de la Técnica (Documento BOJA)
            </h3>
            <p className="text-[11px] text-zinc-400">
              Salen en las casillas superiores del consentimiento oficial (marca quién es la aplicadora principal en este móvil).
            </p>
          </div>
          <button
            type="button"
            onClick={addApplicator}
            className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 text-xs font-semibold text-amber-300"
          >
            <Plus className="h-3.5 w-3.5" />
            Añadir
          </button>
        </div>

        <div className="space-y-3">
          {(form.applicators || DEFAULT_APPLICATORS).map((app, idx) => {
            const isDefault = form.defaultApplicatorId === app.id;
            return (
              <div
                key={app.id}
                className={`space-y-2.5 rounded-2xl border p-3 ${
                  isDefault
                    ? 'border-amber-500/45 bg-amber-500/10'
                    : 'border-zinc-800 bg-zinc-950/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-zinc-100">
                    <input
                      type="radio"
                      name="defaultApplicator"
                      checked={isDefault}
                      onChange={() =>
                        setForm({ ...form, defaultApplicatorId: app.id })
                      }
                      className="h-4 w-4 accent-amber-500"
                    />
                    Aplicadora por defecto en este iPhone
                  </label>
                  {(form.applicators?.length ?? 0) > 1 && (
                    <button
                      type="button"
                      onClick={() => removeApplicator(idx)}
                      className="text-xs text-rose-400"
                    >
                      Quitar
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    placeholder="Nombre y apellidos aplicador/a"
                    value={app.fullName}
                    onChange={(e) =>
                      updateApplicator(idx, { fullName: e.target.value })
                    }
                    className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
                  />
                  <input
                    type="text"
                    placeholder="Nº autorización sanitaria (ej. 4100101822)"
                    value={app.sanitaryAuthNumber}
                    onChange={(e) =>
                      updateApplicator(idx, {
                        sanitaryAuthNumber: e.target.value,
                      })
                    }
                    className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
                  />
                  <input
                    type="text"
                    placeholder="Dirección (ej. C/ Trebujena 14b)"
                    value={app.address}
                    onChange={(e) =>
                      updateApplicator(idx, { address: e.target.value })
                    }
                    className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
                  />
                  <input
                    type="text"
                    placeholder="Teléfono aplicador/a"
                    value={app.phone}
                    onChange={(e) =>
                      updateApplicator(idx, { phone: e.target.value })
                    }
                    className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Invoicing Config */}
      <section className="space-y-3.5 rounded-3xl border border-zinc-800 bg-zinc-900/70 p-4">
        <h3 className="flex items-center gap-2 text-sm font-bold text-zinc-100">
          <Receipt className="h-4 w-4 text-amber-400" />
          Numeración e Impuestos de Facturas
        </h3>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Serie Facturas
            </label>
            <input
              type="text"
              value={form.invoiceSeries}
              onChange={(e) =>
                setForm({ ...form, invoiceSeries: e.target.value.toUpperCase() })
              }
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 uppercase text-zinc-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Próximo Nº
            </label>
            <input
              type="number"
              min={1}
              value={form.nextInvoiceNumber}
              onChange={(e) =>
                setForm({
                  ...form,
                  nextInvoiceNumber: Math.max(1, Number(e.target.value) || 1),
                })
              }
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              IVA (%)
            </label>
            <input
              type="number"
              step="0.1"
              min={0}
              value={form.defaultVatRate}
              onChange={(e) =>
                setForm({ ...form, defaultVatRate: Number(e.target.value) || 0 })
              }
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              IRPF (%)
            </label>
            <input
              type="number"
              step="0.1"
              min={0}
              value={form.irpfRate}
              onChange={(e) =>
                setForm({ ...form, irpfRate: Number(e.target.value) || 0 })
              }
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100"
            />
          </div>
        </div>

        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/70 p-3">
          <div>
            <p className="text-xs font-semibold text-zinc-200">
              Mis precios al cliente ya incluyen el IVA
            </p>
            <p className="text-[11px] text-zinc-400">
              Si cobras 150 €, la factura desglosará sola Base 123,97 € + 21% IVA (26,03 €) = 150,00 €
            </p>
          </div>
          <input
            type="checkbox"
            checked={form.pricesIncludeVat}
            onChange={(e) =>
              setForm({ ...form, pricesIncludeVat: e.target.checked })
            }
            className="h-5 w-5 accent-amber-500"
          />
        </label>
      </section>

      {/* PIN Lock */}
      <section className="space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900/70 p-4">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold text-zinc-100">
            <Lock className="h-4 w-4 text-amber-400" />
            PIN de Bloqueo al Pasar el iPhone al Cliente
          </h3>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              form.pinHash
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'bg-zinc-800 text-zinc-400'
            }`}
          >
            {form.pinHash ? 'PIN Activo' : 'Sin PIN'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={newPin}
            onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
            placeholder={form.pinHash ? 'Nuevo PIN (4 dígitos)' : 'Ej. 2580'}
            className="w-48 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100"
          />
          {form.pinHash && (
            <button
              type="button"
              onClick={() => setForm({ ...form, pinHash: undefined })}
              className="rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2.5 text-xs font-medium text-rose-300"
            >
              Quitar PIN
            </button>
          )}
        </div>
      </section>

      {/* Templates */}
      <section className="space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900/70 p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-zinc-100">
            <FileText className="h-4 w-4 text-amber-400" />
            Texto de Lectura en Pantalla y Hoja de Cuidados
          </h3>
          <button
            type="button"
            onClick={() =>
              setForm({
                ...form,
                consentTemplate: DEFAULT_CONSENT_TEMPLATE,
                aftercareTemplate: DEFAULT_AFTERCARE_TEMPLATE,
              })
            }
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2.5 py-1 text-[11px] text-zinc-300"
          >
            <RotateCcw className="h-3 w-3" />
            Restaurar texto BOJA
          </button>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-400">
            Texto mostrado al cliente antes de firmar
          </label>
          <textarea
            rows={6}
            value={form.consentTemplate}
            onChange={(e) =>
              setForm({ ...form, consentTemplate: e.target.value })
            }
            className="w-full rounded-2xl border border-zinc-800 bg-zinc-950 p-3 text-xs leading-relaxed text-zinc-200"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-400">
            Hoja de Cuidados del Tatuaje (Aftercare PDF)
          </label>
          <textarea
            rows={5}
            value={form.aftercareTemplate}
            onChange={(e) =>
              setForm({ ...form, aftercareTemplate: e.target.value })
            }
            className="w-full rounded-2xl border border-zinc-800 bg-zinc-950 p-3 text-xs leading-relaxed text-zinc-200"
          />
        </div>
      </section>

      <button
        type="submit"
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 py-4 text-sm font-bold text-zinc-950 shadow-lg shadow-amber-500/15 active:scale-[0.99]"
      >
        <Save className="h-4 w-4" />
        Guardar todos los ajustes
      </button>
    </form>
  );
}
