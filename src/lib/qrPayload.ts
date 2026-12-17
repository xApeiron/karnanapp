import LZString from 'lz-string';
import type { ClientQrPayload } from '../types/models';

const QR_PREFIX = 'INK1:';

export function encodeClientQrPayload(payload: ClientQrPayload): string {
  const json = JSON.stringify(payload);
  const compressed = LZString.compressToEncodedURIComponent(json);
  return `${QR_PREFIX}${compressed}`;
}

export function decodeClientQrPayload(raw: string): ClientQrPayload {
  const trimmed = raw.trim();
  if (!trimmed.startsWith(QR_PREFIX)) {
    throw new Error('Este código QR no pertenece a un formulario de cliente de InkLog.');
  }
  const compressed = trimmed.slice(QR_PREFIX.length);
  const json = LZString.decompressFromEncodedURIComponent(compressed);
  if (!json) {
    throw new Error('No se pudieron leer los datos comprimidos del código QR.');
  }
  const parsed = JSON.parse(json) as ClientQrPayload;
  if (parsed.v !== 1 || !parsed.fn || !parsed.dn) {
    throw new Error('Los datos del código QR están incompletos.');
  }
  return parsed;
}
