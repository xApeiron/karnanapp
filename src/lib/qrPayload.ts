import LZString from 'lz-string';
import type { ClientQrPayload } from '../types/models';

const QR_PREFIX = 'INK1:';

export function encodeClientQrPayload(payload: ClientQrPayload): string {
  const json = JSON.stringify(payload);
  const compressed = LZString.compressToEncodedURIComponent(json);
  const targetHash = `#/nueva-sesion?qr=${encodeURIComponent(compressed)}`;

  if (typeof window !== 'undefined' && window.location?.href) {
    const baseWithoutHash = window.location.href.split('#')[0];
    return `${baseWithoutHash}${targetHash}`;
  }

  return `${QR_PREFIX}${compressed}`;
}

export function decodeClientQrPayload(raw: string): ClientQrPayload {
  const trimmed = raw.trim();
  let compressed = '';

  if (trimmed.includes('qr=')) {
    const queryPart = trimmed.split('qr=')[1]?.split('&')[0]?.split('#')[0] ?? '';
    compressed = decodeURIComponent(queryPart).replace(/ /g, '+');
  } else if (trimmed.startsWith(QR_PREFIX)) {
    compressed = trimmed.slice(QR_PREFIX.length).replace(/ /g, '+');
  } else {
    compressed = trimmed.replace(/ /g, '+');
  }

  const json = LZString.decompressFromEncodedURIComponent(compressed);
  if (!json) {
    throw new Error(
      'Este código QR no contiene una ficha válida de cliente de KarnanApp.'
    );
  }

  const parsed = JSON.parse(json) as ClientQrPayload;
  if (parsed.v !== 1 || !parsed.fn || !parsed.dn) {
    throw new Error('Los datos del código QR están incompletos.');
  }
  return parsed;
}
