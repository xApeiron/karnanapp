import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, ImageUp, X } from 'lucide-react';
import type { ClientQrPayload } from '../types/models';
import { decodeClientQrPayload } from '../lib/qrPayload';

interface QrScannerModalProps {
  onDetected: (payload: ClientQrPayload) => void;
  onClose: () => void;
}

export function QrScannerModal({ onDetected, onClose }: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState('');
  const [cameraReady, setCameraReady] = useState(false);

  useEffect(() => {
    let active = true;
    let rafId = 0;
    let stream: MediaStream | null = null;

    const startCamera = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          video.setAttribute('playsinline', 'true');
          await video.play();
          setCameraReady(true);
          scanFrame();
        }
      } catch {
        if (active) {
          setError(
            'No se pudo acceder a la cámara. Revisa permisos en Safari o usa "Leer desde foto".'
          );
        }
      }
    };

    const scanFrame = () => {
      if (!active) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
        const width = video.videoWidth;
        const height = video.videoHeight;
        if (width && height) {
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, width, height);
            const imageData = ctx.getImageData(0, 0, width, height);
            const code = jsQR(imageData.data, imageData.width, imageData.height);
            if (code?.data) {
              try {
                const payload = decodeClientQrPayload(code.data);
                active = false;
                stream?.getTracks().forEach((t) => t.stop());
                onDetected(payload);
                return;
              } catch (err) {
                setError(
                  err instanceof Error ? err.message : 'QR no válido'
                );
              }
            }
          }
        }
      }
      rafId = requestAnimationFrame(scanFrame);
    };

    void startCamera();

    return () => {
      active = false;
      cancelAnimationFrame(rafId);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onDetected]);

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, img.width, img.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);
        if (!code?.data) {
          setError('No se detectó ningún código QR en la imagen seleccionada.');
          return;
        }
        try {
          const payload = decodeClientQrPayload(code.data);
          onDetected(payload);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'QR no válido.');
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-md">
      <div className="w-full max-w-sm space-y-4 rounded-3xl border border-zinc-800 bg-zinc-900 p-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold text-zinc-100">
            <Camera className="h-4 w-4 text-amber-400" />
            Escanear QR del Cliente
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-zinc-400 hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="relative aspect-square overflow-hidden rounded-2xl border border-zinc-700 bg-black">
          <video
            ref={videoRef}
            className="h-full w-full object-cover"
            muted
            playsInline
          />
          <canvas ref={canvasRef} className="hidden" />
          <div className="pointer-events-none absolute inset-8 rounded-2xl border-2 border-amber-400/70 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
          {!cameraReady && !error && (
            <div className="absolute inset-0 flex items-center justify-center text-xs text-zinc-400">
              Abriendo cámara...
            </div>
          )}
        </div>

        {error && (
          <p className="rounded-xl bg-rose-500/15 p-2.5 text-xs text-rose-300">
            {error}
          </p>
        )}

        <p className="text-center text-xs text-zinc-400">
          Apunta al código QR que aparece en el móvil del cliente tras rellenar sus datos.
        </p>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-zinc-700 bg-zinc-800 py-2.5 text-xs font-semibold text-zinc-200"
        >
          <ImageUp className="h-4 w-4" />
          Leer QR desde foto / captura
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleImageFile}
          className="hidden"
        />
      </div>
    </div>
  );
}
