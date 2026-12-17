import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  CopyPlus,
  Droplets,
  Pencil,
  Plus,
  Syringe,
  Trash2,
  X,
} from 'lucide-react';
import { db } from '../db/database';
import type { MaterialCategory, SanitaryMaterial } from '../types/models';
import { daysUntilDate, formatDateEs } from '../lib/crypto';

const NEEDLE_PRESETS = ['03RL', '05RL', '07RL', '09RL', '07RS', '09RM', '11RM', '15RM'];
const INK_PRESETS = ['Triple Black', 'Black', 'Lining Black', 'White', 'Greywash', 'Red'];
const BRAND_PRESETS: Record<MaterialCategory, string[]> = {
  needle: ['Kwadron', 'Cheyenne', 'Mast Pro', 'Bishop DaVinci', 'EZ Revolution'],
  ink: ['Dynamic', 'World Famous Limitless', 'Eternal Ink', 'Panthera', 'Kuro Sumi'],
};

export function MaterialsPage() {
  const [activeTab, setActiveTab] = useState<MaterialCategory>('needle');
  const [showArchived, setShowArchived] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [category, setCategory] = useState<MaterialCategory>('needle');
  const [brand, setBrand] = useState('');
  const [modelOrColor, setModelOrColor] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [sanitaryRegCode, setSanitaryRegCode] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [error, setError] = useState('');

  const allMaterials = useLiveQuery(
    () => db.materials.orderBy('expiresAt').toArray(),
    []
  );

  const filtered = (allMaterials ?? []).filter(
    (m) =>
      m.category === activeTab && (showArchived ? true : m.isActive)
  );

  const openNewForm = (cat: MaterialCategory) => {
    setEditingId(null);
    setCategory(cat);
    setBrand('');
    setModelOrColor('');
    setBatchNumber('');
    setSanitaryRegCode('');
    setExpiresAt('');
    setError('');
    setShowForm(true);
  };

  const handleEditMaterial = (mat: SanitaryMaterial) => {
    setEditingId(mat.id);
    setCategory(mat.category);
    setBrand(mat.brand);
    setModelOrColor(mat.modelOrColor);
    setBatchNumber(mat.batchNumber);
    setSanitaryRegCode(mat.sanitaryRegCode);
    setExpiresAt(mat.expiresAt);
    setError('');
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDuplicateNewBatch = (mat: SanitaryMaterial) => {
    setEditingId(null);
    setCategory(mat.category);
    setBrand(mat.brand);
    setModelOrColor(mat.modelOrColor);
    setSanitaryRegCode(mat.sanitaryRegCode);
    setBatchNumber('');
    setExpiresAt('');
    setError('');
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brand.trim() || !modelOrColor.trim() || !batchNumber.trim() || !expiresAt) {
      setError('Completa marca, calibre/color, número de lote y fecha de caducidad.');
      return;
    }

    if (editingId) {
      await db.materials.update(editingId, {
        category,
        brand: brand.trim(),
        modelOrColor: modelOrColor.trim(),
        batchNumber: batchNumber.trim().toUpperCase(),
        sanitaryRegCode: sanitaryRegCode.trim(),
        expiresAt,
      });
    } else {
      const record: SanitaryMaterial = {
        id: crypto.randomUUID(),
        category,
        brand: brand.trim(),
        modelOrColor: modelOrColor.trim(),
        batchNumber: batchNumber.trim().toUpperCase(),
        sanitaryRegCode: sanitaryRegCode.trim(),
        expiresAt,
        isActive: true,
        createdAt: new Date().toISOString(),
      };
      await db.materials.add(record);
    }

    setEditingId(null);
    setActiveTab(category);
    setShowForm(false);
  };

  const toggleActive = async (mat: SanitaryMaterial) => {
    await db.materials.update(mat.id, { isActive: !mat.isActive });
  };

  const handleDeleteMaterial = async (mat: SanitaryMaterial) => {
    const usedCount = await db.sessionMaterials
      .where('materialId')
      .equals(mat.id)
      .count();

    const message =
      usedCount > 0
        ? `¿Eliminar "${mat.brand} ${mat.modelOrColor}" (Lote ${mat.batchNumber}) de tu lista de Material? (Las ${usedCount} sesiones ya cerradas conservarán su registro sanitario intacto).`
        : `¿Eliminar el lote ${mat.batchNumber} (${mat.brand} ${mat.modelOrColor})?`;

    if (window.confirm(message)) {
      await db.materials.delete(mat.id);
      if (editingId === mat.id) {
        setEditingId(null);
        setShowForm(false);
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-zinc-100">Material Sanitario</h2>
          <p className="text-xs text-zinc-400">
            Registra tus cajas de agujas y botes de tinta una vez; luego selecciónalos en 1 toque.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openNewForm(activeTab)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl bg-amber-500 px-3.5 py-2.5 text-xs font-bold text-zinc-950 shadow-md active:scale-95"
        >
          <Plus className="h-4 w-4" />
          Nuevo lote
        </button>
      </div>

      {/* New Batch Form */}
      {showForm && (
        <form
          onSubmit={(e) => void handleSaveMaterial(e)}
          className="space-y-3.5 rounded-3xl border border-amber-500/40 bg-zinc-900 p-4 shadow-xl"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-amber-300">
              {editingId ? 'Editar lote sanitario' : 'Registrar nuevo lote sanitario'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setShowForm(false);
              }}
              className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {error && (
            <p className="rounded-xl bg-rose-500/15 p-2.5 text-xs font-medium text-rose-300">
              {error}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setCategory('needle')}
              className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold ${
                category === 'needle'
                  ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                  : 'border-zinc-800 bg-zinc-950 text-zinc-400'
              }`}
            >
              <Syringe className="h-4 w-4" />
              Aguja / Cartucho
            </button>
            <button
              type="button"
              onClick={() => setCategory('ink')}
              className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold ${
                category === 'ink'
                  ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                  : 'border-zinc-800 bg-zinc-950 text-zinc-400'
              }`}
            >
              <Droplets className="h-4 w-4" />
              Tinta / Pigmento
            </button>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Marca *
            </label>
            <input
              type="text"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder={category === 'needle' ? 'Ej. Kwadron' : 'Ej. Dynamic'}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100 focus:border-amber-500 focus:outline-none"
            />
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {BRAND_PRESETS[category].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setBrand(preset)}
                  className="rounded-lg border border-zinc-800 bg-zinc-800/70 px-2 py-0.5 text-[11px] text-zinc-300 active:bg-zinc-700"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              {category === 'needle' ? 'Calibre / Configuración *' : 'Color / Nombre pigmento *'}
            </label>
            <input
              type="text"
              value={modelOrColor}
              onChange={(e) => setModelOrColor(e.target.value)}
              placeholder={
                category === 'needle' ? 'Ej. 03RL 0.30mm' : 'Ej. Triple Black'
              }
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100 focus:border-amber-500 focus:outline-none"
            />
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {(category === 'needle' ? NEEDLE_PRESETS : INK_PRESETS).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setModelOrColor(preset)}
                  className="rounded-lg border border-zinc-800 bg-zinc-800/70 px-2 py-0.5 text-[11px] text-zinc-300 active:bg-zinc-700"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Nº de Lote (LOT) *
              </label>
              <input
                type="text"
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value.toUpperCase())}
                placeholder="Ej. LOT2026-884A"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 uppercase text-zinc-100 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Fecha de Caducidad *
              </label>
              <input
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100 focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Nº Registro AEMPS / Homologación REACH (opcional)
            </label>
            <input
              type="text"
              value={sanitaryRegCode}
              onChange={(e) => setSanitaryRegCode(e.target.value)}
              placeholder="Ej. REACH Compliant / Reg. AEMPS"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-2xl bg-amber-500 py-3 text-xs font-bold text-zinc-950 active:scale-[0.99]"
          >
            {editingId ? 'Guardar cambios del lote' : 'Guardar lote en inventario'}
          </button>
        </form>
      )}

      {/* Category Switcher */}
      <div className="flex items-center justify-between gap-2">
        <div className="grid flex-1 grid-cols-2 rounded-2xl border border-zinc-800 bg-zinc-900 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('needle')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
              activeTab === 'needle'
                ? 'bg-zinc-800 text-amber-300 shadow'
                : 'text-zinc-400'
            }`}
          >
            <Syringe className="h-3.5 w-3.5" />
            Agujas ({(allMaterials ?? []).filter((m) => m.category === 'needle' && m.isActive).length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ink')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
              activeTab === 'ink'
                ? 'bg-zinc-800 text-amber-300 shadow'
                : 'text-zinc-400'
            }`}
          >
            <Droplets className="h-3.5 w-3.5" />
            Tintas ({(allMaterials ?? []).filter((m) => m.category === 'ink' && m.isActive).length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowArchived((v) => !v)}
          className={`rounded-2xl border px-3 py-2.5 text-[11px] font-medium ${
            showArchived
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
              : 'border-zinc-800 bg-zinc-900 text-zinc-400'
          }`}
        >
          {showArchived ? 'Ocultar agotados' : 'Ver agotados'}
        </button>
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-zinc-800 bg-zinc-900/40 p-8 text-center">
          <p className="text-sm font-semibold text-zinc-300">
            No hay {activeTab === 'needle' ? 'agujas o cartuchos' : 'tintas'} activos
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Pulsa "Nuevo lote" para añadir la caja o bote que tienes abierto en cabina.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((mat) => {
            const daysLeft = daysUntilDate(mat.expiresAt);
            const isExpired = daysLeft < 0;
            const isExpiringSoon = daysLeft >= 0 && daysLeft <= 30;

            return (
              <div
                key={mat.id}
                className={`rounded-2xl border p-3.5 transition ${
                  !mat.isActive
                    ? 'border-zinc-800/60 bg-zinc-900/30 opacity-60'
                    : isExpired
                    ? 'border-rose-500/40 bg-rose-950/20'
                    : isExpiringSoon
                    ? 'border-amber-500/40 bg-amber-950/15'
                    : 'border-zinc-800 bg-zinc-900/80'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold text-zinc-100">
                        {mat.brand} · {mat.modelOrColor}
                      </span>
                      {!mat.isActive && (
                        <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold text-zinc-400">
                          AGOTADO
                        </span>
                      )}
                    </div>
                    <p className="mt-1 font-mono text-xs text-amber-300">
                      LOTE: {mat.batchNumber}
                    </p>
                    {mat.sanitaryRegCode && (
                      <p className="text-[11px] text-zinc-400">
                        Reg: {mat.sanitaryRegCode}
                      </p>
                    )}
                  </div>

                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      isExpired
                        ? 'bg-rose-500/20 text-rose-300'
                        : isExpiringSoon
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {(isExpired || isExpiringSoon) && (
                      <AlertTriangle className="h-3 w-3" />
                    )}
                    {isExpired
                      ? `Caducado (${formatDateEs(mat.expiresAt)})`
                      : isExpiringSoon
                      ? `Caduca en ${daysLeft}d`
                      : `Cad: ${formatDateEs(mat.expiresAt)}`}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-zinc-800/80 pt-2.5">
                  <button
                    type="button"
                    onClick={() => handleEditMaterial(mat)}
                    className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-800/80 px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 active:scale-95"
                  >
                    <Pencil className="h-3.5 w-3.5 text-sky-400" />
                    Editar
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDuplicateNewBatch(mat)}
                    className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-800/80 px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 active:scale-95"
                  >
                    <CopyPlus className="h-3.5 w-3.5 text-amber-400" />
                    Nueva caja igual
                  </button>

                  <button
                    type="button"
                    onClick={() => void toggleActive(mat)}
                    className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-medium text-zinc-300 active:scale-95"
                  >
                    {mat.isActive ? (
                      <>
                        <Archive className="h-3.5 w-3.5" />
                        Agotado
                      </>
                    ) : (
                      <>
                        <ArchiveRestore className="h-3.5 w-3.5 text-emerald-400" />
                        Reactivar
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDeleteMaterial(mat)}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20 active:scale-95"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Borrar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
