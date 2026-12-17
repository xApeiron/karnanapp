import { QRCodeSVG } from 'qrcode.react';
import { Copy, Check, QrCode, X } from 'lucide-react';
import { useState } from 'react';

interface WaitingRoomQrModalProps {
  studioName: string;
  onClose: () => void;
}

export function WaitingRoomQrModal({
  studioName,
  onClose,
}: WaitingRoomQrModalProps) {
  const [copied, setCopied] = useState(false);
  const intakeUrl = new URL('#/cliente', window.location.href).href;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(intakeUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md">
      <div className="w-full max-w-sm space-y-4 rounded-3xl border border-zinc-800 bg-zinc-900 p-5 text-center shadow-2xl">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
            <QrCode className="h-4 w-4" />
            QR Sala de Espera
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1 text-zinc-400 hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div>
          <h3 className="text-base font-bold text-zinc-100">{studioName}</h3>
          <p className="mt-1 text-xs text-zinc-400">
            El cliente escanea este QR con su móvil, rellena sus datos y al terminar te muestra su QR para cargarlo en 1 segundo.
          </p>
        </div>

        <div className="mx-auto inline-block rounded-3xl bg-white p-4 shadow-xl">
          <QRCodeSVG value={intakeUrl} size={210} level="M" />
        </div>

        <p className="truncate rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-[11px] text-zinc-400">
          {intakeUrl}
        </p>

        <button
          type="button"
          onClick={() => void handleCopy()}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-zinc-700 bg-zinc-800 py-2.5 text-xs font-semibold text-zinc-100 active:scale-95"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-emerald-400" />
              Enlace copiado
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" />
              Copiar enlace para WhatsApp
            </>
          )}
        </button>
      </div>
    </div>
  );
}
