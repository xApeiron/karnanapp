import { useEffect, useRef, useState } from 'react';
import SignaturePadLib from 'signature_pad';
import { Eraser } from 'lucide-react';

interface SignaturePadProps {
  label: string;
  sublabel?: string;
  value?: string;
  onChange: (dataUrl: string) => void;
  height?: number;
}

export function SignaturePad({
  label,
  sublabel,
  value,
  onChange,
  height = 190,
}: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const padRef = useRef<SignaturePadLib | null>(null);
  const lastWidthRef = useRef<number>(0);
  const [isEmpty, setIsEmpty] = useState(!value);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const pad = new SignaturePadLib(canvas, {
      minWidth: 1.1,
      maxWidth: 2.6,
      penColor: '#111827',
      backgroundColor: 'rgba(255,255,255,0)',
    });

    const resizeCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || Math.abs(rect.width - lastWidthRef.current) < 4) {
        return;
      }
      lastWidthRef.current = rect.width;
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      canvas.width = rect.width * ratio;
      canvas.height = height * ratio;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(ratio, ratio);
      }
      pad.clear();
      if (value) {
        void pad.fromDataURL(value, {
          width: rect.width,
          height,
        });
        setIsEmpty(false);
      } else {
        setIsEmpty(true);
      }
    };

    const handleEndStroke = () => {
      if (!pad.isEmpty()) {
        setIsEmpty(false);
        onChange(pad.toDataURL('image/png'));
      }
    };

    pad.addEventListener('endStroke', handleEndStroke);
    padRef.current = pad;
    resizeCanvas();

    window.addEventListener('resize', resizeCanvas);
    return () => {
      pad.removeEventListener('endStroke', handleEndStroke);
      pad.off();
      window.removeEventListener('resize', resizeCanvas);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [height]);

  const handleClear = () => {
    padRef.current?.clear();
    setIsEmpty(true);
    onChange('');
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-zinc-100">{label}</p>
          {sublabel && <p className="text-xs text-zinc-400">{sublabel}</p>}
        </div>
        <button
          type="button"
          onClick={handleClear}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800/80 px-2.5 py-1.5 text-xs font-medium text-zinc-300 active:scale-95"
        >
          <Eraser className="h-3.5 w-3.5" />
          Borrar firma
        </button>
      </div>

      <div className="relative overflow-hidden rounded-2xl border-2 border-dashed border-zinc-600 bg-white shadow-inner">
        <canvas
          ref={canvasRef}
          style={{ height: `${height}px`, touchAction: 'none' }}
          className="block w-full cursor-crosshair select-none"
        />
        {isEmpty && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="text-sm font-medium text-zinc-400">
              Firma aquí con el dedo o Apple Pencil
            </span>
          </div>
        )}
        <div className="pointer-events-none absolute right-5 bottom-4 left-5 border-b border-zinc-300" />
      </div>
    </div>
  );
}
