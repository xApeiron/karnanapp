import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Droplets,
  FileSignature,
  HeartHandshake,
  History,
  Lock,
  Plus,
  QrCode,
  Receipt,
  Search,
  Share2,
  Syringe,
  UserCheck,
} from 'lucide-react';
import {
  completeTattooSession,
  db,
  type CompleteSessionResult,
} from '../db/database';
import type {
  Client,
  ClientQrPayload,
  DocumentType,
  GuardianData,
  HealthQuestionnaire,
  MaterialCategory,
  PaymentMethod,
} from '../types/models';
import {
  DEFAULT_APPLICATORS,
  EMPTY_HEALTH_QUESTIONNAIRE,
} from '../lib/templates';
import {
  calculateAge,
  calculateInvoiceBreakdown,
  daysUntilDate,
  formatCurrency,
  formatDateEs,
} from '../lib/crypto';
import { shareOrDownloadBlob } from '../lib/backup';
import {
  generateAftercarePdf,
  generateConsentPdf,
  generateInvoicePdf,
} from '../lib/pdfGenerator';
import { HealthFormSection } from '../components/HealthFormSection';
import { SignaturePad } from '../components/SignaturePad';
import { QrScannerModal } from '../components/QrScannerModal';
import { PinUnlockModal } from '../components/PinUnlockModal';
import { decodeClientQrPayload } from '../lib/qrPayload';

const BODY_AREA_CHIPS = [
  'Antebrazo',
  'Brazo',
  'Hombro',
  'Espalda',
  'Costillas',
  'Pecho',
  'Muslo',
  'Tobillo / Gemelo',
  'Mano / Muñeca',
];

const PAYMENT_METHODS: PaymentMethod[] = [
  'Efectivo',
  'Bizum',
  'Tarjeta',
  'Transferencia',
];

function parseInitialQr(qrParam: string | null): ClientQrPayload | null {
  if (!qrParam) return null;
  try {
    return decodeClientQrPayload(`qr=${qrParam}`);
  } catch {
    return null;
  }
}

export function NewSessionPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [initialQr] = useState(() => parseInitialQr(searchParams.get('qr')));

  const settings = useLiveQuery(() => db.settings.get('main'), []);
  const clients = useLiveQuery(() => db.clients.orderBy('fullName').toArray(), []);
  const materials = useLiveQuery(
    () => db.materials.orderBy('expiresAt').toArray(),
    []
  );

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [qrLoadedNotice, setQrLoadedNotice] = useState(() =>
    initialQr ? `Ficha de ${initialQr.fn} cargada desde el código QR.` : ''
  );
  const [showScanner, setShowScanner] = useState(false);
  const [showClientSearch, setShowClientSearch] = useState(false);
  const [clientQuery, setClientQuery] = useState('');
  const [pinAction, setPinAction] = useState<'toStep3' | 'backToStep1' | null>(
    null
  );

  // Applicator selector (BOJA Box 2)
  const [selectedApplicatorId, setSelectedApplicatorId] = useState<string>('');

  // Step 1: Client & Health (BOJA fields)
  const [firstName, setFirstName] = useState(() => initialQr?.f1 ?? '');
  const [lastName, setLastName] = useState(() => initialQr?.f2 ?? '');
  const [documentType, setDocumentType] = useState<DocumentType>(
    () => initialQr?.dt ?? 'DNI'
  );
  const [documentNumber, setDocumentNumber] = useState(
    () => initialQr?.dn ?? ''
  );
  const [birthDate, setBirthDate] = useState(() => initialQr?.bd ?? '');
  const [fiscalAddress, setFiscalAddress] = useState(() => initialQr?.ad ?? '');
  const [city, setCity] = useState(() => initialQr?.ct ?? '');
  const [phone, setPhone] = useState(() => initialQr?.ph ?? '');
  const [email, setEmail] = useState(() => initialQr?.em ?? '');
  const [guardian, setGuardian] = useState<GuardianData>(
    () =>
      initialQr?.gd ?? {
        firstName: '',
        lastName: '',
        fullName: '',
        birthDate: '',
        documentType: 'DNI',
        documentNumber: '',
        address: '',
        city: '',
        phone: '',
        email: '',
        relationship: 'Madre',
      }
  );
  const [health, setHealth] = useState<HealthQuestionnaire>(
    () => initialQr?.ha ?? EMPTY_HEALTH_QUESTIONNAIRE
  );

  // Step 2: Signatures & Consents
  const [acceptedConsent, setAcceptedConsent] = useState(false);
  const [acceptedImageRights, setAcceptedImageRights] = useState(
    () => initialQr?.im ?? true
  );
  const [clientSignature, setClientSignature] = useState('');
  const [guardianSignature, setGuardianSignature] = useState('');
  const [signedAt, setSignedAt] = useState('');

  // Step 3: Technical, Sanitary Materials & Billing
  const [bodyArea, setBodyArea] = useState('');
  const [description, setDescription] = useState('');
  const [selectedMaterialIds, setSelectedMaterialIds] = useState<string[]>([]);
  const [generateInvoice, setGenerateInvoice] = useState(true);
  const [enteredAmount, setEnteredAmount] = useState('');
  const [depositAmount, setDepositAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Bizum');
  const [privateNotes, setPrivateNotes] = useState('');

  // Inline quick-add material inside Step 3
  const [showQuickMat, setShowQuickMat] = useState(false);
  const [qmCat, setQmCat] = useState<MaterialCategory>('needle');
  const [qmBrand, setQmBrand] = useState('');
  const [qmModel, setQmModel] = useState('');
  const [qmBatch, setQmBatch] = useState('');
  const [qmExpires, setQmExpires] = useState('');

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [completedResult, setCompletedResult] =
    useState<CompleteSessionResult | null>(null);

  const applicators = settings?.applicators?.length
    ? settings.applicators
    : DEFAULT_APPLICATORS;
  const activeApplicatorId =
    selectedApplicatorId ||
    settings?.defaultApplicatorId ||
    applicators[0]?.id ||
    'carmen';

  const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
  const guardianFullName =
    `${guardian.firstName?.trim() || ''} ${guardian.lastName?.trim() || ''}`.trim() ||
    guardian.fullName.trim();

  const age = calculateAge(birthDate);
  const isMinor = age !== null && age < 18;

  const activeValidMaterials = (materials ?? []).filter(
    (m) => m.isActive && daysUntilDate(m.expiresAt) >= 0
  );
  const needleMaterials = activeValidMaterials.filter(
    (m) => m.category === 'needle'
  );
  const inkMaterials = activeValidMaterials.filter((m) => m.category === 'ink');

  const handleLoadExistingClient = (c: Client) => {
    const parts = c.fullName.split(' ');
    setFirstName(c.firstName || parts[0] || '');
    setLastName(c.lastName || parts.slice(1).join(' ') || '');
    setDocumentType(c.documentType);
    setDocumentNumber(c.documentNumber);
    setBirthDate(c.birthDate);
    setFiscalAddress(c.fiscalAddress);
    setCity(c.city || '');
    setPhone(c.phone);
    setEmail(c.email);
    setShowClientSearch(false);
    setClientQuery('');
  };

  const handleQrDetected = (payload: ClientQrPayload) => {
    setFirstName(payload.f1);
    setLastName(payload.f2);
    setDocumentType(payload.dt);
    setDocumentNumber(payload.dn);
    setBirthDate(payload.bd);
    setFiscalAddress(payload.ad);
    setCity(payload.ct);
    setPhone(payload.ph);
    setEmail(payload.em);
    if (payload.gd) setGuardian(payload.gd);
    setHealth(payload.ha);
    setAcceptedImageRights(payload.im);
    setShowScanner(false);
    setQrLoadedNotice(`Ficha de ${payload.fn} cargada desde el código QR.`);
    if (searchParams.has('qr')) {
      setSearchParams({}, { replace: true });
    }
  };

  const handleRepeatLastMaterials = async () => {
    const lastSession = await db.sessions
      .orderBy('performedAt')
      .reverse()
      .first();
    if (!lastSession) {
      setError('Aún no hay sesiones anteriores para repetir materiales.');
      return;
    }
    const usages = await db.sessionMaterials
      .where('sessionId')
      .equals(lastSession.id)
      .toArray();
    const validIds = new Set(activeValidMaterials.map((m) => m.id));
    const repeatable = usages
      .map((u) => u.materialId)
      .filter((id) => validIds.has(id));

    if (repeatable.length === 0) {
      setError(
        'Los lotes de la última sesión ya no están activos o han caducado.'
      );
      return;
    }
    setError('');
    setSelectedMaterialIds(Array.from(new Set(repeatable)));
  };

  const goToClientSignatureStep = () => {
    if (
      !firstName.trim() ||
      !lastName.trim() ||
      !documentNumber.trim() ||
      !birthDate ||
      !fiscalAddress.trim()
    ) {
      setError(
        'Completa nombre, apellidos, DNI, fecha de nacimiento y dirección antes de pasar a la firma.'
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (isMinor && (!guardianFullName || !guardian.documentNumber.trim())) {
      setError(
        'Para menores de 18 años debes indicar nombre, apellidos y DNI del representante legal.'
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (searchParams.has('qr')) {
      setSearchParams({}, { replace: true });
    }
    setError('');
    setStep(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleClientConfirmSignature = () => {
    if (!acceptedConsent) {
      setError(
        'Es obligatorio marcar la casilla de aceptación del consentimiento informado.'
      );
      return;
    }
    if (!clientSignature) {
      setError('Falta la firma de la persona usuaria.');
      return;
    }
    if (isMinor && !guardianSignature) {
      setError('Falta la firma obligatoria del representante legal.');
      return;
    }
    setError('');
    setSignedAt(new Date().toISOString());
    setPinAction('toStep3');
  };

  const toggleMaterial = (id: string) => {
    setSelectedMaterialIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleQuickAddMaterial = async () => {
    if (!qmBrand.trim() || !qmModel.trim() || !qmBatch.trim() || !qmExpires) {
      return;
    }
    const id = crypto.randomUUID();
    await db.materials.add({
      id,
      category: qmCat,
      brand: qmBrand.trim(),
      modelOrColor: qmModel.trim(),
      batchNumber: qmBatch.trim().toUpperCase(),
      sanitaryRegCode: '',
      expiresAt: qmExpires,
      isActive: true,
      createdAt: new Date().toISOString(),
    });
    setSelectedMaterialIds((prev) => [...prev, id]);
    setQmBatch('');
    setShowQuickMat(false);
  };

  const handleFinalizeSession = async () => {
    if (!bodyArea.trim()) {
      setError('Indica la localización anatómica tatuada.');
      return;
    }
    const numericPrice = Number(enteredAmount.replace(',', '.')) || 0;
    const numericDeposit = Number(depositAmount.replace(',', '.')) || 0;

    if (generateInvoice && numericPrice <= 0) {
      setError(
        'Introduce un importe mayor que 0 € para generar la factura (o desmarca emitir factura).'
      );
      return;
    }

    setSaving(true);
    setError('');
    try {
      const result = await completeTattooSession({
        applicatorId: activeApplicatorId,
        client: {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          fullName,
          documentType,
          documentNumber,
          birthDate,
          fiscalAddress,
          city: city.trim(),
          phone,
          email,
        },
        isMinor,
        guardianData: isMinor
          ? {
              ...guardian,
              fullName: guardianFullName,
            }
          : undefined,
        healthAnswers: health,
        acceptedConsent,
        acceptedImageRights,
        clientSignatureDataUrl: clientSignature,
        guardianSignatureDataUrl: isMinor ? guardianSignature : undefined,
        signedAt: signedAt || new Date().toISOString(),
        bodyArea,
        description: description.trim() || `Tatuaje en ${bodyArea.trim()}`,
        selectedMaterialIds,
        enteredAmount: numericPrice,
        depositAmount: numericDeposit,
        paymentMethod,
        privateNotes,
        generateInvoice,
      });

      setCompletedResult(result);
      setStep(4);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Error al guardar la sesión.'
      );
    } finally {
      setSaving(false);
    }
  };

  const resetForNewSession = () => {
    setStep(1);
    setFirstName('');
    setLastName('');
    setDocumentNumber('');
    setBirthDate('');
    setFiscalAddress('');
    setCity('');
    setPhone('');
    setEmail('');
    setHealth(EMPTY_HEALTH_QUESTIONNAIRE);
    setAcceptedConsent(false);
    setAcceptedImageRights(true);
    setClientSignature('');
    setGuardianSignature('');
    setSignedAt('');
    setBodyArea('');
    setDescription('');
    setSelectedMaterialIds([]);
    setEnteredAmount('');
    setDepositAmount('');
    setPrivateNotes('');
    setCompletedResult(null);
    setQrLoadedNotice('');
    setError('');
  };

  // STEP 2: LOCKED FULL-SCREEN CLIENT SIGNATURE OVERLAY
  if (step === 2) {
    return (
      <div className="fixed inset-0 z-40 overflow-y-auto bg-zinc-950 px-4 py-6 pb-16 text-zinc-100">
        <div className="mx-auto max-w-xl space-y-4">
          <div className="flex items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-900/90 px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <FileSignature className="h-4 w-4 text-amber-400" />
              <span className="text-xs font-bold text-zinc-100">
                Consentimiento Decreto 71/2017 BOJA
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPinAction('backToStep1')}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[11px] text-zinc-300"
            >
              <Lock className="h-3 w-3 text-amber-400" />
              Tatuadora
            </button>
          </div>

          {error && (
            <div className="rounded-2xl border border-rose-500/40 bg-rose-500/15 p-3 text-xs font-medium text-rose-300">
              {error}
            </div>
          )}

          {/* Client summary card */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3.5 text-xs">
            <p className="font-bold text-zinc-100">
              Yo, D/DÑA {fullName} ({documentType} {documentNumber})
            </p>
            <p className="mt-0.5 text-zinc-400">
              Nacimiento: {formatDateEs(birthDate)} · Dir: {fiscalAddress}
              {city ? ` (${city})` : ''}
            </p>
            {isMinor && (
              <p className="mt-1 font-semibold text-amber-300">
                Representante legal ({guardian.relationship}): {guardianFullName} ({guardian.documentNumber})
              </p>
            )}
          </div>

          {/* Scrollable Legal Clauses */}
          <div className="space-y-2 rounded-3xl border border-zinc-800 bg-zinc-900/80 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400">
              Consentimiento para Técnicas de Tattoo — {settings?.studioName || 'Karnana Tattoo'}
            </h3>
            <div className="max-h-60 overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-950 p-3 text-xs leading-relaxed whitespace-pre-line text-zinc-300">
              {settings?.consentTemplate}
            </div>
          </div>

          {/* Checkboxes */}
          <div className="space-y-2.5">
            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5">
              <input
                type="checkbox"
                checked={acceptedConsent}
                onChange={(e) => setAcceptedConsent(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-amber-500"
              />
              <span className="text-xs font-semibold text-zinc-100">
                Manifiesto que he comprendido la información recibida, que mi historial médico es veraz y AUTORIZO LA APLICACIÓN DE LA CITADA TÉCNICA (Tattoo). (Obligatorio)
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/80 p-3.5">
              <input
                type="checkbox"
                checked={acceptedImageRights}
                onChange={(e) => setAcceptedImageRights(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-amber-500"
              />
              <span className="text-xs text-zinc-300">
                Autorizo de forma opcional que el establecimiento pueda fotografiar/grabar el tatuaje para redes sociales o portfolio.
              </span>
            </label>
          </div>

          {/* Client Signature */}
          <div className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-4">
            <SignaturePad
              label={`Firma de el/la persona (${fullName})`}
              value={clientSignature}
              onChange={setClientSignature}
            />
          </div>

          {/* Guardian Signature if minor */}
          {isMinor && (
            <div className="rounded-3xl border border-amber-500/40 bg-zinc-900/80 p-4">
              <SignaturePad
                label={`Firma Representante legal (${guardianFullName})`}
                sublabel="Obligatoria para autorización a menores"
                value={guardianSignature}
                onChange={setGuardianSignature}
              />
            </div>
          )}

          <button
            type="button"
            onClick={handleClientConfirmSignature}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 py-4 text-sm font-bold text-zinc-950 shadow-lg"
          >
            <Check className="h-5 w-5" />
            Confirmar Firma y Devolver a la Tatuadora
          </button>
        </div>

        {pinAction && (
          <PinUnlockModal
            expectedPinHash={settings?.pinHash}
            onCancel={() => setPinAction(null)}
            onUnlocked={() => {
              const target = pinAction;
              setPinAction(null);
              setStep(target === 'toStep3' ? 3 : 1);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}
      </div>
    );
  }

  // STEP 4: COMPLETED SESSION SHARE SCREEN
  if (step === 4 && completedResult) {
    const { session, invoice, materialsUsed, settings: snapSettings } =
      completedResult;
    const safeClientSlug = session.clientSnapshot.fullName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    const handleShareConsent = async () => {
      const blob = await generateConsentPdf(session, materialsUsed, snapSettings);
      await shareOrDownloadBlob(
        blob,
        `consentimiento-boja-${session.dateOnly}-${safeClientSlug}.pdf`,
        `Consentimiento ${session.clientSnapshot.fullName}`
      );
    };

    const handleShareInvoice = async () => {
      if (!invoice) return;
      const blob = await generateInvoicePdf(invoice, snapSettings.logoDataUrl);
      await shareOrDownloadBlob(
        blob,
        `factura-${invoice.fullNumber}-${safeClientSlug}.pdf`,
        `Factura ${invoice.fullNumber}`
      );
    };

    const handleShareAftercare = async () => {
      const blob = await generateAftercarePdf(session, snapSettings);
      await shareOrDownloadBlob(
        blob,
        `cuidados-tatuaje-${safeClientSlug}.pdf`,
        'Guía de Cuidados del Tatuaje'
      );
    };

    return (
      <div className="space-y-4 py-2">
        <div className="rounded-3xl border border-emerald-500/40 bg-emerald-500/10 p-5 text-center">
          <CheckCircle2 className="mx-auto h-11 w-11 text-emerald-400" />
          <h2 className="mt-2 text-lg font-bold text-zinc-100">
            ¡Sesión registrada en Trazabilidad y Facturación!
          </h2>
          <p className="mt-1 text-xs text-zinc-300">
            Usuaria: <strong>{session.clientSnapshot.fullName}</strong> ·
            Aplicadora: <strong>{session.applicatorName}</strong> ·{' '}
            {materialsUsed.length} material(es) anotados en{' '}
            <strong>10. TRAZABILIDAD</strong>
            {invoice ? ` · Factura ${invoice.fullNumber}` : ''}
          </p>
        </div>

        <div className="space-y-2.5 rounded-3xl border border-zinc-800 bg-zinc-900/80 p-4">
          <p className="text-xs font-bold text-zinc-300">
            Descargar / Compartir por WhatsApp / Guardar en Archivos:
          </p>

          <button
            type="button"
            onClick={() => void handleShareConsent()}
            className="flex w-full items-center justify-between rounded-2xl border border-zinc-700 bg-zinc-800 px-4 py-3.5 text-left text-xs font-bold text-zinc-100 active:scale-[0.99]"
          >
            <span className="flex items-center gap-2.5">
              <FileSignature className="h-4 w-4 text-amber-400" />
              Documento Consentimiento Oficial BOJA (PDF)
            </span>
            <Share2 className="h-4 w-4 text-zinc-400" />
          </button>

          {invoice && (
            <button
              type="button"
              onClick={() => void handleShareInvoice()}
              className="flex w-full items-center justify-between rounded-2xl bg-amber-500 px-4 py-3.5 text-left text-xs font-bold text-zinc-950 active:scale-[0.99]"
            >
              <span className="flex items-center gap-2.5">
                <Receipt className="h-4 w-4" />
                Factura {invoice.fullNumber} ({formatCurrency(invoice.totalAmount)})
              </span>
              <Share2 className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleShareAftercare()}
            className="flex w-full items-center justify-between rounded-2xl border border-zinc-700 bg-zinc-800 px-4 py-3.5 text-left text-xs font-bold text-zinc-100 active:scale-[0.99]"
          >
            <span className="flex items-center gap-2.5">
              <HeartHandshake className="h-4 w-4 text-emerald-400" />
              Guía de Cuidados Karnana Tattoo (PDF)
            </span>
            <Share2 className="h-4 w-4 text-zinc-400" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-2">
          <button
            type="button"
            onClick={resetForNewSession}
            className="rounded-2xl border border-zinc-700 bg-zinc-900 py-3 text-xs font-semibold text-zinc-200"
          >
            + Otra sesión
          </button>
          <Link
            to="/archivo?tab=sanidad"
            className="flex items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900/60 py-3 text-xs font-semibold text-amber-400"
          >
            Ver 10. Trazabilidad
          </Link>
        </div>
      </div>
    );
  }

  // Breakdown preview for Step 3
  const previewPrice = Number(enteredAmount.replace(',', '.')) || 0;
  const previewDeposit = Number(depositAmount.replace(',', '.')) || 0;
  const breakdown = calculateInvoiceBreakdown(
    previewPrice,
    settings?.defaultVatRate ?? 21,
    settings?.irpfRate ?? 0,
    settings?.pricesIncludeVat ?? true
  );
  const dueToday = Math.max(0, breakdown.totalAmount - previewDeposit);

  const matchingClients = (clients ?? []).filter((c) => {
    const q = clientQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      c.fullName.toLowerCase().includes(q) ||
      c.documentNumber.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      {/* Stepper indicator */}
      <div className="flex items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-900/80 px-3.5 py-2.5 text-xs">
        <span className={step === 1 ? 'font-bold text-amber-400' : 'text-zinc-400'}>
          1. Cliente y Salud
        </span>
        <span className="text-zinc-600">→</span>
        <span className="text-zinc-400">2. Firma</span>
        <span className="text-zinc-600">→</span>
        <span className={step === 3 ? 'font-bold text-amber-400' : 'text-zinc-400'}>
          3. Trazabilidad y Factura
        </span>
      </div>

      {qrLoadedNotice && (
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/15 p-3 text-xs font-semibold text-emerald-300">
          ✓ {qrLoadedNotice}
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/15 p-3 text-xs font-medium text-rose-300">
          {error}
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          {/* Fast load bar: Scan QR or Pick Returning Client */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setShowScanner(true)}
              className="flex items-center justify-center gap-1.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 py-3 text-xs font-bold text-amber-300 active:scale-95"
            >
              <QrCode className="h-4 w-4" />
              Escanear QR cliente
            </button>

            <button
              type="button"
              onClick={() => setShowClientSearch((v) => !v)}
              className="flex items-center justify-center gap-1.5 rounded-2xl border border-zinc-700 bg-zinc-900 py-3 text-xs font-semibold text-zinc-200 active:scale-95"
            >
              <UserCheck className="h-4 w-4 text-emerald-400" />
              Cliente habitual
            </button>
          </div>

          {showClientSearch && (
            <div className="space-y-2 rounded-2xl border border-zinc-700 bg-zinc-900 p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-zinc-500" />
                <input
                  type="text"
                  value={clientQuery}
                  onChange={(e) => setClientQuery(e.target.value)}
                  placeholder="Buscar por nombre o DNI..."
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2 pr-3 pl-9 text-xs text-zinc-100"
                />
              </div>
              <div className="max-h-44 space-y-1 overflow-y-auto">
                {matchingClients.length === 0 ? (
                  <p className="py-2 text-center text-xs text-zinc-500">
                    Sin clientes guardados con ese criterio.
                  </p>
                ) : (
                  matchingClients.slice(0, 8).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleLoadExistingClient(c)}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs hover:bg-zinc-800"
                    >
                      <span className="font-semibold text-zinc-100">
                        {c.fullName}
                      </span>
                      <span className="font-mono text-zinc-400">
                        {c.documentNumber}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Applicator Selection (BOJA Box 2) */}
          {applicators.length > 1 && (
            <section className="space-y-2 rounded-3xl border border-zinc-800 bg-zinc-900/75 p-3.5">
              <p className="text-xs font-bold text-zinc-300">
                Aplicador/a de la técnica (casilla BOJA):
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {applicators.map((app) => {
                  const active = activeApplicatorId === app.id;
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => setSelectedApplicatorId(app.id)}
                      className={`flex items-center justify-between rounded-2xl border px-3 py-2 text-left text-xs transition ${
                        active
                          ? 'border-amber-500 bg-amber-500/15 text-zinc-100'
                          : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold">{app.fullName}</p>
                        <p className="text-[10px] text-zinc-400">
                          Aut. sanitaria: {app.sanitaryAuthNumber}
                        </p>
                      </div>
                      {active && <Check className="h-4 w-4 shrink-0 text-amber-400" />}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Client identification */}
          <section className="space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900/75 p-4">
            <h3 className="text-sm font-bold text-zinc-100">
              Datos Identificativos de la Persona Usuaria
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">
                  Nombre *
                </label>
                <input
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="Nombre"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">
                  Apellidos *
                </label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Dos apellidos"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">
                  Tipo
                </label>
                <select
                  value={documentType}
                  onChange={(e) =>
                    setDocumentType(e.target.value as DocumentType)
                  }
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-2.5 py-2.5 text-zinc-100"
                >
                  <option value="DNI">DNI</option>
                  <option value="NIE">NIE</option>
                  <option value="PASAPORTE">Pasaporte</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-medium text-zinc-400">
                  DNI / Documento *
                </label>
                <input
                  type="text"
                  value={documentNumber}
                  onChange={(e) =>
                    setDocumentNumber(e.target.value.toUpperCase())
                  }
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
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100"
              />
            </div>

            {isMinor && (
              <div className="space-y-2.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3">
                <p className="text-xs font-bold text-amber-300">
                  Representante Legal (autorización a menores — {age} años)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={guardian.firstName ?? ''}
                    onChange={(e) =>
                      setGuardian({ ...guardian, firstName: e.target.value })
                    }
                    placeholder="Nombre representante *"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
                  />
                  <input
                    type="text"
                    value={guardian.lastName ?? ''}
                    onChange={(e) =>
                      setGuardian({ ...guardian, lastName: e.target.value })
                    }
                    placeholder="Apellidos representante *"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={guardian.documentNumber}
                    onChange={(e) =>
                      setGuardian({
                        ...guardian,
                        documentNumber: e.target.value.toUpperCase(),
                      })
                    }
                    placeholder="DNI representante *"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 uppercase text-zinc-100"
                  />
                  <select
                    value={guardian.relationship}
                    onChange={(e) =>
                      setGuardian({
                        ...guardian,
                        relationship: e.target
                          .value as GuardianData['relationship'],
                      })
                    }
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-zinc-100"
                  >
                    <option value="Madre">Madre</option>
                    <option value="Padre">Padre</option>
                    <option value="Tutor/a legal">Tutor/a legal</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-0.5 block text-[10px] text-zinc-400">
                      Fecha nac. representante
                    </label>
                    <input
                      type="date"
                      value={guardian.birthDate ?? ''}
                      onChange={(e) =>
                        setGuardian({ ...guardian, birthDate: e.target.value })
                      }
                      className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[10px] text-zinc-400">
                      Teléfono representante
                    </label>
                    <input
                      type="tel"
                      placeholder="Teléfono"
                      value={guardian.phone ?? ''}
                      onChange={(e) =>
                        setGuardian({ ...guardian, phone: e.target.value })
                      }
                      className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-zinc-100"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Dirección representante"
                    value={guardian.address ?? ''}
                    onChange={(e) =>
                      setGuardian({ ...guardian, address: e.target.value })
                    }
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
                  />
                  <input
                    type="text"
                    placeholder="Población"
                    value={guardian.city ?? ''}
                    onChange={(e) =>
                      setGuardian({ ...guardian, city: e.target.value })
                    }
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-zinc-400">
                  Dirección *
                </label>
                <input
                  type="text"
                  value={fiscalAddress}
                  onChange={(e) => setFiscalAddress(e.target.value)}
                  placeholder="Calle, número, piso..."
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">
                  Población
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Ej. Chipiona"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100"
                />
              </div>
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
                  Correo electrónico
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="cliente@email.com"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100"
                />
              </div>
            </div>
          </section>

          {/* Health Questionnaire */}
          <section className="space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900/75 p-4">
            <h3 className="text-sm font-bold text-zinc-100">
              Antes de realizar el tatuaje, danos detalle de tu Historial Médico
            </h3>
            <HealthFormSection value={health} onChange={setHealth} />
          </section>

          <button
            type="button"
            onClick={goToClientSignatureStep}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 py-4 text-sm font-bold text-zinc-950 shadow-lg active:scale-[0.99]"
          >
            <span>Pasar a Lectura y Firma del Cliente</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs">
            <span className="font-semibold text-emerald-300">
              ✓ Firmado por {fullName}
            </span>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-1 text-zinc-300 underline"
            >
              <ArrowLeft className="h-3 w-3" />
              Ver firma
            </button>
          </div>

          {/* Tattoo Area & Concept */}
          <section className="space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900/75 p-4">
            <h3 className="text-sm font-bold text-zinc-100">
              Aplicación de la Técnica (BOJA)
            </h3>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Localización anatómica *
              </label>
              <input
                type="text"
                value={bodyArea}
                onChange={(e) => setBodyArea(e.target.value)}
                placeholder="Ej. Antebrazo interior izquierdo"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100"
              />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {BODY_AREA_CHIPS.map((area) => (
                  <button
                    key={area}
                    type="button"
                    onClick={() => setBodyArea(area)}
                    className="rounded-lg border border-zinc-800 bg-zinc-800/80 px-2.5 py-1 text-[11px] text-zinc-300 active:bg-zinc-700"
                  >
                    {area}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Concepto para Factura (opcional)
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  bodyArea
                    ? `Realización de tatuaje en ${bodyArea.toLowerCase()}`
                    : 'Ej. Realización de tatuaje artístico'
                }
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100"
              />
            </div>
          </section>

          {/* Sanitary Registry Selection: Needles & Inks (10. TRAZABILIDAD) */}
          <section className="space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900/75 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-zinc-100">
                  10. Trazabilidad (Pigmentos y Agujas)
                </h3>
                <p className="text-[11px] text-zinc-400">
                  Selecciona tintas y agujas empleadas ({selectedMaterialIds.length} seleccionados)
                </p>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleRepeatLastMaterials()}
                  className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 text-[11px] font-medium text-zinc-200"
                  title="Repetir los mismos lotes de la sesión anterior"
                >
                  <History className="h-3.5 w-3.5 text-emerald-400" />
                  Repetir anterior
                </button>
                <button
                  type="button"
                  onClick={() => setShowQuickMat((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 text-[11px] font-semibold text-amber-300"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Lote rápido
                </button>
              </div>
            </div>

            {showQuickMat && (
              <div className="space-y-2.5 rounded-2xl border border-amber-500/40 bg-zinc-950 p-3">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setQmCat('needle')}
                    className={`rounded-lg py-1.5 text-xs font-bold ${
                      qmCat === 'needle'
                        ? 'bg-amber-500 text-zinc-950'
                        : 'bg-zinc-800 text-zinc-300'
                    }`}
                  >
                    Aguja
                  </button>
                  <button
                    type="button"
                    onClick={() => setQmCat('ink')}
                    className={`rounded-lg py-1.5 text-xs font-bold ${
                      qmCat === 'ink'
                        ? 'bg-amber-500 text-zinc-950'
                        : 'bg-zinc-800 text-zinc-300'
                    }`}
                  >
                    Pigmento / Tinta
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder={
                      qmCat === 'ink'
                        ? 'Marca (ej. Dynamic)'
                        : 'Marca (ej. Kwadron)'
                    }
                    value={qmBrand}
                    onChange={(e) => setQmBrand(e.target.value)}
                    className="rounded-xl border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-100"
                  />
                  <input
                    type="text"
                    placeholder={
                      qmCat === 'ink'
                        ? 'Color (ej. Black)'
                        : 'Calibre (ej. 30/03RL)'
                    }
                    value={qmModel}
                    onChange={(e) => setQmModel(e.target.value)}
                    className="rounded-xl border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-100"
                  />
                  <input
                    type="text"
                    placeholder="Nº LOTE (ej. UB603065)"
                    value={qmBatch}
                    onChange={(e) => setQmBatch(e.target.value.toUpperCase())}
                    className="rounded-xl border border-zinc-800 bg-zinc-900 px-2.5 py-2 uppercase text-xs text-zinc-100"
                  />
                  <input
                    type="date"
                    value={qmExpires}
                    onChange={(e) => setQmExpires(e.target.value)}
                    className="rounded-xl border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-100"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleQuickAddMaterial()}
                  className="w-full rounded-xl bg-amber-500 py-2 text-xs font-bold text-zinc-950"
                >
                  Añadir y marcar en esta sesión
                </button>
              </div>
            )}

            {/* Inks */}
            <div className="space-y-1.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
                <Droplets className="h-3.5 w-3.5 text-sky-400" />
                Pigmentos / Tintas vigentes
              </p>
              {inkMaterials.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  No tienes tintas activas. Usa "+ Lote rápido".
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {inkMaterials.map((m) => {
                    const selected = selectedMaterialIds.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleMaterial(m.id)}
                        className={`flex items-center justify-between rounded-2xl border px-3 py-2.5 text-left transition ${
                          selected
                            ? 'border-amber-400 bg-amber-500/15 text-zinc-100'
                            : 'border-zinc-800 bg-zinc-950/70 text-zinc-300'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold">
                            {m.brand} · {m.modelOrColor}
                          </p>
                          <p className="font-mono text-[10px] text-zinc-400">
                            Lot {m.batchNumber} · Cad {formatDateEs(m.expiresAt)}
                          </p>
                        </div>
                        {selected && (
                          <Check className="h-4 w-4 shrink-0 text-amber-400" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Needles */}
            <div className="space-y-1.5 pt-1">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
                <Syringe className="h-3.5 w-3.5 text-amber-400" />
                Agujas vigentes
              </p>
              {needleMaterials.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  No tienes cajas de agujas activas. Usa "+ Lote rápido".
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {needleMaterials.map((m) => {
                    const selected = selectedMaterialIds.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleMaterial(m.id)}
                        className={`flex items-center justify-between rounded-2xl border px-3 py-2.5 text-left transition ${
                          selected
                            ? 'border-amber-400 bg-amber-500/15 text-zinc-100'
                            : 'border-zinc-800 bg-zinc-950/70 text-zinc-300'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold">
                            {m.brand} · {m.modelOrColor}
                          </p>
                          <p className="font-mono text-[10px] text-zinc-400">
                            Lot {m.batchNumber} · Cad {formatDateEs(m.expiresAt)}
                          </p>
                        </div>
                        {selected && (
                          <Check className="h-4 w-4 shrink-0 text-amber-400" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Price, Deposit & Invoice */}
          <section className="space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900/75 p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-zinc-100">
                Cobro y Factura Automática
              </h3>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-amber-300">
                <input
                  type="checkbox"
                  checked={generateInvoice}
                  onChange={(e) => setGenerateInvoice(e.target.checked)}
                  className="h-4 w-4 accent-amber-500"
                />
                Generar factura
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">
                  Precio total tatuaje (€) *
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={enteredAmount}
                  onChange={(e) => setEnteredAmount(e.target.value)}
                  placeholder="Ej. 150"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 font-bold text-zinc-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">
                  Señal previa pagada (€)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  placeholder="Ej. 30"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                Método de pago
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {PAYMENT_METHODS.map((pm) => (
                  <button
                    key={pm}
                    type="button"
                    onClick={() => setPaymentMethod(pm)}
                    className={`rounded-xl border py-2 text-xs font-semibold ${
                      paymentMethod === pm
                        ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                    }`}
                  >
                    {pm}
                  </button>
                ))}
              </div>
            </div>

            {previewPrice > 0 && (
              <div className="space-y-1 rounded-2xl border border-zinc-800 bg-zinc-950/80 p-3 text-xs">
                <div className="flex justify-between text-zinc-400">
                  <span>Base imponible:</span>
                  <span>{formatCurrency(breakdown.baseAmount)}</span>
                </div>
                <div className="flex justify-between text-zinc-400">
                  <span>IVA ({settings?.defaultVatRate ?? 21}%):</span>
                  <span>{formatCurrency(breakdown.vatAmount)}</span>
                </div>
                <div className="flex justify-between border-t border-zinc-800 pt-1 font-bold text-zinc-100">
                  <span>Total factura:</span>
                  <span className="text-amber-300">
                    {formatCurrency(breakdown.totalAmount)}
                  </span>
                </div>
                {previewDeposit > 0 && (
                  <div className="flex justify-between text-emerald-300">
                    <span>A cobrar hoy (descontando señal):</span>
                    <span className="font-bold">{formatCurrency(dueToday)}</span>
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Notas técnicas privadas (solo las ves tú)
              </label>
              <input
                type="text"
                value={privateNotes}
                onChange={(e) => setPrivateNotes(e.target.value)}
                placeholder="Ej. Máquina 7.2V, piel sensible..."
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200"
              />
            </div>
          </section>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleFinalizeSession()}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 py-4 text-sm font-bold text-zinc-950 shadow-lg shadow-amber-500/20 active:scale-[0.99] disabled:opacity-50"
          >
            <CheckCircle2 className="h-5 w-5" />
            {saving
              ? 'Guardando y generando documentos...'
              : 'Cerrar Sesión y Generar Consentimiento BOJA + Factura'}
          </button>
        </div>
      )}

      {showScanner && (
        <QrScannerModal
          onDetected={handleQrDetected}
          onClose={() => setShowScanner(false)}
        />
      )}
    </div>
  );
}
