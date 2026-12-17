import { useState } from 'react';
import { Delete, Lock } from 'lucide-react';
import { sha256Hex } from '../lib/crypto';

interface PinUnlockModalProps {
  expectedPinHash?: string;
  title?: string;
  subtitle?: string;
  onUnlocked: () => void;
  onCancel?: () => void;
}

export function PinUnlockModal({
  expectedPinHash,
  title = 'Modo Tatuadora',
  subtitle = 'Introduce tu PIN de 4 dígitos para continuar al cierre de sesión',
  onUnlocked,
  onCancel,
}: PinUnlockModalProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  if (!expectedPinHash) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md">
        <div className="w-full max-w-sm space-y-4 rounded-3xl border border-zinc-800 bg-zinc-900 p-6 text-center shadow-2xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
            <Lock className="h-6 w-6" />
          </div>
          <h3 className="text-lg font-bold text-zinc-100">{title}</h3>
          <p className="text-xs text-zinc-400">
            Devuelve el iPhone a la tatuadora para completar los materiales sanitarios y la factura.
            (Puedes activar un PIN de 4 dígitos en Ajustes).
          </p>
          <div className="flex gap-2 pt-2">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="flex-1 rounded-xl border border-zinc-700 bg-zinc-800 py-3 text-sm font-medium text-zinc-300"
              >
                Volver
              </button>
            )}
            <button
              type="button"
              onClick={onUnlocked}
              className="flex-1 rounded-xl bg-amber-500 py-3 text-sm font-bold text-zinc-950"
            >
              Soy la tatuadora
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleDigit = async (digit: string) => {
    if (pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    setError('');

    if (next.length === 4) {
      const hash = await sha256Hex(next);
      if (hash === expectedPinHash) {
        setPin('');
        onUnlocked();
      } else {
        setError('PIN incorrecto');
        setTimeout(() => setPin(''), 350);
      }
    }
  };

  const handleBackspace = () => {
    setPin((prev) => prev.slice(0, -1));
    setError('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-md">
      <div className="w-full max-w-xs space-y-5 rounded-3xl border border-zinc-800 bg-zinc-900 p-6 text-center shadow-2xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
          <Lock className="h-6 w-6" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-zinc-100">{title}</h3>
          <p className="mt-1 text-xs text-zinc-400">{subtitle}</p>
        </div>

        <div className="flex justify-center gap-3 py-1">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`h-3.5 w-3.5 rounded-full border transition-all ${
                pin.length > idx
                  ? 'scale-110 border-amber-400 bg-amber-400'
                  : 'border-zinc-600 bg-zinc-800'
              }`}
            />
          ))}
        </div>

        {error && <p className="text-xs font-semibold text-rose-400">{error}</p>}

        <div className="grid grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => void handleDigit(d)}
              className="flex h-14 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-800/70 text-xl font-semibold text-zinc-100 active:scale-95 active:bg-zinc-700"
            >
              {d}
            </button>
          ))}
          {onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              className="flex h-14 items-center justify-center rounded-2xl text-xs font-medium text-zinc-400 active:bg-zinc-800"
            >
              Cancelar
            </button>
          ) : (
            <div />
          )}
          <button
            type="button"
            onClick={() => void handleDigit('0')}
            className="flex h-14 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-800/70 text-xl font-semibold text-zinc-100 active:scale-95 active:bg-zinc-700"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            className="flex h-14 items-center justify-center rounded-2xl text-zinc-300 active:bg-zinc-800"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
