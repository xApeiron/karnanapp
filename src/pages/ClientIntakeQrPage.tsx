import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowLeft, Check, Copy, QrCode, ShieldCheck } from 'lucide-react';
import type {
  ClientQrPayload,
  DocumentType,
  GuardianData,
  HealthQuestionnaire,
} from '../types/models';
import { EMPTY_HEALTH_QUESTIONNAIRE } from '../lib/templates';
import { calculateAge } from '../lib/crypto';
import { encodeClientQrPayload } from '../lib/qrPayload';
import { HealthFormSection } from '../components/HealthFormSection';

export function ClientIntakeQrPage() {
  const [fullName, setFullName] = useState('');
  const [documentType, setDocumentType] = useState<DocumentType>('DNI');
  const [documentNumber, setDocumentNumber] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [fiscalAddress, setFiscalAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [health, setHealth] = useState<HealthQuestionnaire>(
    EMPTY_HEALTH_QUESTIONNAIRE
  );
  const [guardian, setGuardian] = useState<GuardianData>({
    fullName: '',
    documentType: 'DNI',
    documentNumber: '',
    relationship: 'Madre',
  });
  const [acceptedImageRights, setAcceptedImageRights] = useState(true);
  const [qrValue, setQrValue] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [error, setError] = useState('');

  const age = calculateAge(birthDate);
  const isMinor = age !== null && age < 18;

  const handleGenerateQr = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !documentNumber.trim() || !birthDate || !fiscalAddress.trim()) {
      setError('Por favor, rellena nombre completo, documento, fecha de nacimiento y dirección.');
      return;
    }
    if (isMinor && (!guardian.fullName.trim() || !guardian.documentNumber.trim())) {
      setError('Al ser menor de 18 años, indica también los datos del padre, madre o tutor/a legal.');
      return;
    }

    const payload: ClientQrPayload = {
      v: 1,
      fn: fullName.trim(),
      dt: documentType,
      dn: documentNumber.trim().toUpperCase(),
      bd: birthDate,
      ad: fiscalAddress.trim(),
      ph: phone.trim(),
      em: email.trim(),
      gd: isMinor ? guardian : undefined,
      ha: health,
      im: acceptedImageRights,
    };

    setError('');
    setQrValue(encodeClientQrPayload(payload));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (qrValue) {
    const handleCopyQrLink = async () => {
      try {
        await navigator.clipboard.writeText(qrValue);
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2500);
      } catch {
        // Ignore clipboard errors
      }
    };

    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center space-y-5 p-6 text-center">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
          <ShieldCheck className="h-4 w-4" />
          100% Privado · Sin guardar datos en servidores
        </div>

        <h1 className="text-xl font-bold text-zinc-100">
          ¡Listo, {fullName.split(' ')[0]}!
        </h1>
        <p className="text-xs text-zinc-400">
          Muestra este código QR a la tatuadora (puede escanearlo desde el botón <strong>"Escanear QR cliente"</strong> de su app o directamente con la cámara del móvil).
        </p>

        <div className="rounded-3xl bg-white p-5 shadow-2xl">
          <QRCodeSVG value={qrValue} size={250} level="L" />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyQrLink()}
            className="inline-flex items-center gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs font-semibold text-amber-300"
          >
            {copiedLink ? (
              <>
                <Check className="h-4 w-4 text-emerald-400" />
                Enlace copiado
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Copiar enlace para enviar por WhatsApp
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setQrValue('')}
            className="inline-flex items-center gap-2 rounded-2xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-xs font-semibold text-zinc-300"
          >
            <ArrowLeft className="h-4 w-4" />
            Editar algún dato
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleGenerateQr}
      className="mx-auto max-w-lg space-y-5 px-4 py-6 pb-12"
    >
      <div className="space-y-1">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          Formulario Previo de Consentimiento
        </span>
        <h1 className="text-xl font-bold text-zinc-100">
          Ficha de Cliente y Salud
        </h1>
        <p className="text-xs text-zinc-400">
          Tus datos no se suben a ningún servidor: al terminar se generará un código QR en tu pantalla para la tatuadora.
        </p>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-medium text-rose-300">
          {error}
        </div>
      )}

      <section className="space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900/80 p-4">
        <h2 className="text-sm font-bold text-zinc-100">1. Datos Personales</h2>

        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-400">
            Nombre y apellidos *
          </label>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Nombre y dos apellidos"
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100"
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Tipo Doc.
            </label>
            <select
              value={documentType}
              onChange={(e) => setDocumentType(e.target.value as DocumentType)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-2.5 py-2.5 text-zinc-100"
            >
              <option value="DNI">DNI</option>
              <option value="NIE">NIE</option>
              <option value="PASAPORTE">Pasaporte</option>
            </select>
          </div>
          <div className="col-span-2">
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Número de documento *
            </label>
            <input
              type="text"
              required
              value={documentNumber}
              onChange={(e) => setDocumentNumber(e.target.value.toUpperCase())}
              placeholder="12345678A"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 uppercase text-zinc-100"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-400">
            Fecha de nacimiento *
          </label>
          <input
            type="date"
            required
            value={birthDate}
            onChange={(e) => setBirthDate(e.target.value)}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100"
          />
        </div>

        {isMinor && (
          <div className="space-y-2.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3">
            <p className="text-xs font-bold text-amber-300">
              Menor de 18 años ({age} años) — Datos del Tutor/a Legal
            </p>
            <input
              type="text"
              placeholder="Nombre completo del padre/madre/tutor *"
              value={guardian.fullName}
              onChange={(e) =>
                setGuardian({ ...guardian, fullName: e.target.value })
              }
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="DNI/NIE del tutor *"
                value={guardian.documentNumber}
                onChange={(e) =>
                  setGuardian({
                    ...guardian,
                    documentNumber: e.target.value.toUpperCase(),
                  })
                }
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 uppercase text-zinc-100"
              />
              <select
                value={guardian.relationship}
                onChange={(e) =>
                  setGuardian({
                    ...guardian,
                    relationship: e.target.value as GuardianData['relationship'],
                  })
                }
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-zinc-100"
              >
                <option value="Madre">Madre</option>
                <option value="Padre">Padre</option>
                <option value="Tutor/a legal">Tutor/a legal</option>
              </select>
            </div>
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-400">
            Dirección completa (para tu factura) *
          </label>
          <input
            type="text"
            required
            value={fiscalAddress}
            onChange={(e) => setFiscalAddress(e.target.value)}
            placeholder="Calle, número, CP y ciudad"
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Teléfono
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="600 000 000"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tu@email.com"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100"
            />
          </div>
        </div>
      </section>

      <section className="space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900/80 p-4">
        <h2 className="text-sm font-bold text-zinc-100">
          2. Cuestionario Sanitario
        </h2>
        <HealthFormSection value={health} onChange={setHealth} />
      </section>

      <label className="flex items-start gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/80 p-3.5">
        <input
          type="checkbox"
          checked={acceptedImageRights}
          onChange={(e) => setAcceptedImageRights(e.target.checked)}
          className="mt-0.5 h-5 w-5 accent-amber-500"
        />
        <span className="text-xs text-zinc-300">
          Autorizo (opcional) que se puedan tomar fotos/vídeo del tatuaje para redes sociales y portfolio del estudio.
        </span>
      </label>

      <button
        type="submit"
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 py-4 text-sm font-bold text-zinc-950 shadow-lg"
      >
        <QrCode className="h-5 w-5" />
        Generar mi código QR para la tatuadora
      </button>
    </form>
  );
}
