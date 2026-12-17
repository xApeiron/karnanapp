import JSZip from 'jszip';
import {
  exportFullBackupPayload,
  markBackupCompleted,
  restoreFullBackupPayload,
  type FullBackupPayload,
} from '../db/database';
import { todayIsoDate } from './crypto';

export async function shareOrDownloadBlob(
  blob: Blob,
  filename: string,
  title?: string
): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], filename, { type: blob.type });

  // Prefer native iOS Share Sheet on mobile devices when sharing files is supported
  const isTouchDevice =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0);

  if (
    isTouchDevice &&
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        files: [file],
        title: title || filename,
      });
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'shared';
      }
      // Fallback to direct download if share fails
    }
  }

  downloadBlobDirectly(blob, filename);
  return 'downloaded';
}

export function downloadBlobDirectly(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function createAndShareFullBackup(): Promise<void> {
  const payload = await exportFullBackupPayload();
  const dateStr = todayIsoDate();
  const zip = new JSZip();

  zip.file(
    `inklog-backup-${dateStr}.json`,
    JSON.stringify(payload, null, 2)
  );
  zip.file(
    'LEEME.txt',
    [
      'COPIA DE SEGURIDAD COMPLETA — INKLOG ESTUDIO TATTOO',
      `Fecha de exportación: ${new Date().toLocaleString('es-ES')}`,
      `Clientes: ${payload.clients.length}`,
      `Sesiones / Consentimientos: ${payload.sessions.length}`,
      `Facturas: ${payload.invoices.length}`,
      `Lotes sanitarios (Agujas y Tintas): ${payload.materials.length}`,
      '',
      'Guarda este archivo .zip en tu carpeta de iCloud Drive (Archivos).',
      'Si cambias de iPhone, abre Ajustes -> Restaurar copia en la app y selecciona este archivo.',
    ].join('\n')
  );

  const zipBlob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
  });

  await markBackupCompleted();
  await shareOrDownloadBlob(
    zipBlob,
    `copia-estudio-tattoo-${dateStr}.zip`,
    'Copia de seguridad Estudio Tattoo'
  );
}

export async function restoreBackupFromFile(file: File): Promise<{
  clients: number;
  sessions: number;
  invoices: number;
}> {
  let jsonText = '';

  if (file.name.toLowerCase().endsWith('.zip')) {
    const zip = await JSZip.loadAsync(file);
    const jsonEntry = Object.values(zip.files).find(
      (entry) => !entry.dir && entry.name.toLowerCase().endsWith('.json')
    );
    if (!jsonEntry) {
      throw new Error('El archivo ZIP no contiene ningún archivo .json de copia de seguridad.');
    }
    jsonText = await jsonEntry.async('string');
  } else {
    jsonText = await file.text();
  }

  const parsed = JSON.parse(jsonText) as FullBackupPayload;
  await restoreFullBackupPayload(parsed);

  return {
    clients: parsed.clients.length,
    sessions: parsed.sessions.length,
    invoices: parsed.invoices.length,
  };
}

export async function resizeImageFileToDataUrl(
  file: File,
  maxDimension = 320
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagen no soportado.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.round(img.width * scale);
        const height = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo procesar la imagen.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/png', 0.9));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
