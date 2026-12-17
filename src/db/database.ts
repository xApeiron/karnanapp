import Dexie, { type Table } from 'dexie';
import type {
  Client,
  ClientSnapshot,
  GuardianData,
  HealthQuestionnaire,
  Invoice,
  PaymentMethod,
  SanitaryMaterial,
  SessionMaterialUsage,
  StudioSettings,
  TattooSession,
} from '../types/models';
import { DEFAULT_AFTERCARE_TEMPLATE, DEFAULT_CONSENT_TEMPLATE } from '../lib/templates';
import {
  calculateInvoiceBreakdown,
  roundCurrency,
  sha256Hex,
  todayIsoDate,
} from '../lib/crypto';

let allowInvoiceRestoreBypass = false;

export class TattooStudioDB extends Dexie {
  settings!: Table<StudioSettings, string>;
  clients!: Table<Client, string>;
  materials!: Table<SanitaryMaterial, string>;
  sessions!: Table<TattooSession, string>;
  sessionMaterials!: Table<SessionMaterialUsage, string>;
  invoices!: Table<Invoice, string>;

  constructor() {
    super('TattooStudioLocalDB');

    this.version(1).stores({
      settings: 'id',
      clients: 'id, documentNumber, fullName, createdAt',
      materials: 'id, category, isActive, expiresAt, batchNumber',
      sessions: 'id, clientId, dateOnly, performedAt, invoiceId',
      sessionMaterials:
        'id, sessionId, dateOnly, materialId, snapshotCategory, snapshotBatchNumber',
      invoices:
        'id, &fullNumber, sessionId, clientId, issueDate, createdAt, invoiceType, rectifiesInvoiceId',
    });

    // Enforce fiscal immutability on emitted invoices
    this.invoices.hook('deleting', () => {
      if (!allowInvoiceRestoreBypass) {
        throw new Error(
          'Las facturas emitidas son inmutables y no se pueden borrar. Emite una factura rectificativa.'
        );
      }
    });

    this.invoices.hook('updating', () => {
      if (!allowInvoiceRestoreBypass) {
        throw new Error(
          'Las facturas emitidas son inmutables y no se pueden editar. Emite una factura rectificativa.'
        );
      }
    });
  }
}

export const db = new TattooStudioDB();

export function normalizeDocNumber(doc: string): string {
  return doc.trim().toUpperCase().replace(/[\s-]+/g, '');
}

export function buildDefaultSettings(): StudioSettings {
  const year = new Date().getFullYear();
  return {
    id: 'main',
    studioName: 'Mi Estudio Tattoo',
    legalName: '',
    taxId: '',
    fiscalAddress: '',
    phone: '',
    email: '',
    sanitaryLicense: '',
    invoiceSeries: `F${year}`,
    nextInvoiceNumber: 1,
    rectificativeSeries: `R${year}`,
    nextRectificativeNumber: 1,
    defaultVatRate: 21,
    irpfRate: 0,
    pricesIncludeVat: true,
    consentTemplate: DEFAULT_CONSENT_TEMPLATE,
    aftercareTemplate: DEFAULT_AFTERCARE_TEMPLATE,
    unsavedSessionsCount: 0,
    updatedAt: new Date().toISOString(),
  };
}

export async function ensureStudioSettings(): Promise<StudioSettings> {
  const existing = await db.settings.get('main');
  if (existing) return existing;
  const defaults = buildDefaultSettings();
  await db.settings.put(defaults);
  return defaults;
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage && navigator.storage.persist) {
      const alreadyPersisted = await navigator.storage.persisted();
      if (alreadyPersisted) return true;
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore on unsupported browsers
  }
  return false;
}

export interface CompleteSessionInput {
  client: Omit<Client, 'id' | 'createdAt' | 'updatedAt'>;
  isMinor: boolean;
  guardianData?: GuardianData;
  healthAnswers: HealthQuestionnaire;
  acceptedConsent: boolean;
  acceptedImageRights: boolean;
  clientSignatureDataUrl: string;
  guardianSignatureDataUrl?: string;
  signedAt: string;
  bodyArea: string;
  description: string;
  selectedMaterialIds: string[];
  enteredAmount: number;
  depositAmount: number;
  paymentMethod: PaymentMethod;
  privateNotes?: string;
  generateInvoice: boolean;
}

export interface CompleteSessionResult {
  session: TattooSession;
  materialsUsed: SessionMaterialUsage[];
  invoice?: Invoice;
  settings: StudioSettings;
}

export async function completeTattooSession(
  input: CompleteSessionInput
): Promise<CompleteSessionResult> {
  const normalizedDoc = normalizeDocNumber(input.client.documentNumber);
  if (!normalizedDoc) {
    throw new Error('El número de DNI/NIE/Pasaporte del cliente es obligatorio.');
  }
  if (!input.acceptedConsent || !input.clientSignatureDataUrl) {
    throw new Error('El consentimiento informado debe estar aceptado y firmado.');
  }
  if (input.isMinor && (!input.guardianData?.fullName || !input.guardianSignatureDataUrl)) {
    throw new Error('Para menores de 18 años es obligatoria la autorización y firma del tutor legal.');
  }

  return db.transaction(
    'rw',
    [db.settings, db.clients, db.materials, db.sessions, db.sessionMaterials, db.invoices],
    async () => {
      const settings = (await db.settings.get('main')) ?? buildDefaultSettings();
      const nowIso = new Date().toISOString();
      const dateOnly = todayIsoDate();

      // 1. Upsert Client by normalized document number
      const existingClient = await db.clients
        .where('documentNumber')
        .equals(normalizedDoc)
        .first();

      const clientId = existingClient?.id ?? crypto.randomUUID();
      const clientRecord: Client = {
        id: clientId,
        fullName: input.client.fullName.trim(),
        documentType: input.client.documentType,
        documentNumber: normalizedDoc,
        birthDate: input.client.birthDate,
        fiscalAddress: input.client.fiscalAddress.trim(),
        phone: input.client.phone.trim(),
        email: input.client.email.trim(),
        notes: input.client.notes?.trim() || existingClient?.notes || '',
        createdAt: existingClient?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };
      await db.clients.put(clientRecord);

      const clientSnapshot: ClientSnapshot = {
        fullName: clientRecord.fullName,
        documentType: clientRecord.documentType,
        documentNumber: clientRecord.documentNumber,
        birthDate: clientRecord.birthDate,
        fiscalAddress: clientRecord.fiscalAddress,
        phone: clientRecord.phone,
        email: clientRecord.email,
      };

      // 2. Fetch selected sanitary materials
      const rawMaterials = await db.materials.bulkGet(input.selectedMaterialIds);
      const validMaterials = rawMaterials.filter(
        (m): m is SanitaryMaterial => Boolean(m)
      );

      // 3. Compute consent hash (using Dexie.waitFor for WebKit IndexedDB safety)
      const consentPayload = JSON.stringify({
        clientSnapshot,
        isMinor: input.isMinor,
        guardianData: input.guardianData ?? null,
        healthAnswers: input.healthAnswers,
        bodyArea: input.bodyArea.trim(),
        description: input.description.trim(),
        consentTemplate: settings.consentTemplate,
        acceptedConsent: input.acceptedConsent,
        acceptedImageRights: input.acceptedImageRights,
        signedAt: input.signedAt,
      });
      const consentHash = await Dexie.waitFor(sha256Hex(consentPayload));

      const sessionId = crypto.randomUUID();
      let invoiceRecord: Invoice | undefined;

      // 4. Generate immutable sequential invoice if requested
      const breakdown = calculateInvoiceBreakdown(
        input.enteredAmount,
        settings.defaultVatRate,
        settings.irpfRate,
        settings.pricesIncludeVat
      );

      if (input.generateInvoice) {
        const series = settings.invoiceSeries.trim() || `F${new Date().getFullYear()}`;
        const seqNum = settings.nextInvoiceNumber || 1;
        const fullNumber = `${series}-${String(seqNum).padStart(4, '0')}`;

        const allInvoices = await db.invoices.orderBy('createdAt').toArray();
        const lastInvoice = allInvoices[allInvoices.length - 1];
        const previousHash = lastInvoice?.recordHash ?? 'GENESIS';

        const depositDeducted = roundCurrency(
          Math.min(Math.max(0, input.depositAmount || 0), breakdown.totalAmount)
        );
        const amountPaidOnSession = roundCurrency(
          Math.max(0, breakdown.totalAmount - depositDeducted)
        );

        const hashInput = [
          previousHash,
          settings.taxId.trim().toUpperCase(),
          fullNumber,
          dateOnly,
          breakdown.baseAmount.toFixed(2),
          breakdown.vatAmount.toFixed(2),
          breakdown.totalAmount.toFixed(2),
        ].join('|');

        const recordHash = await Dexie.waitFor(sha256Hex(hashInput));

        invoiceRecord = {
          id: crypto.randomUUID(),
          sessionId,
          clientId,
          invoiceType: 'standard',
          series,
          number: seqNum,
          fullNumber,
          issueDate: dateOnly,
          createdAt: nowIso,
          issuerSnapshot: {
            studioName: settings.studioName,
            legalName: settings.legalName,
            taxId: settings.taxId,
            fiscalAddress: settings.fiscalAddress,
            phone: settings.phone,
            email: settings.email,
            sanitaryLicense: settings.sanitaryLicense,
          },
          clientSnapshot,
          concept:
            input.description.trim() ||
            `Servicio de tatuaje (${input.bodyArea.trim() || 'sesión'})`,
          pricesIncludeVat: settings.pricesIncludeVat,
          baseAmount: breakdown.baseAmount,
          vatRate: settings.defaultVatRate,
          vatAmount: breakdown.vatAmount,
          irpfRate: settings.irpfRate,
          irpfAmount: breakdown.irpfAmount,
          totalAmount: breakdown.totalAmount,
          depositDeducted,
          amountPaidOnSession,
          paymentMethod: input.paymentMethod,
          previousHash,
          recordHash,
        };

        await db.invoices.add(invoiceRecord);
        settings.nextInvoiceNumber = seqNum + 1;
      }

      // 5. Save session
      const sessionRecord: TattooSession = {
        id: sessionId,
        clientId,
        performedAt: nowIso,
        dateOnly,
        clientSnapshot,
        isMinor: input.isMinor,
        guardianData: input.isMinor ? input.guardianData : undefined,
        healthAnswers: input.healthAnswers,
        bodyArea: input.bodyArea.trim(),
        description: input.description.trim(),
        consentTextSnapshot: settings.consentTemplate,
        acceptedConsent: input.acceptedConsent,
        acceptedImageRights: input.acceptedImageRights,
        clientSignatureDataUrl: input.clientSignatureDataUrl,
        guardianSignatureDataUrl: input.isMinor
          ? input.guardianSignatureDataUrl
          : undefined,
        artistSignatureDataUrl: settings.artistSignatureDataUrl,
        signedAt: input.signedAt,
        consentHash,
        totalAmount: breakdown.totalAmount,
        depositAmount: roundCurrency(input.depositAmount || 0),
        paymentMethod: input.paymentMethod,
        invoiceId: invoiceRecord?.id,
        privateNotes: input.privateNotes?.trim() || '',
      };

      await db.sessions.add(sessionRecord);

      // 6. Save frozen sanitary material snapshots
      const materialsUsed: SessionMaterialUsage[] = validMaterials.map((mat) => ({
        id: crypto.randomUUID(),
        sessionId,
        dateOnly,
        materialId: mat.id,
        clientFullName: clientRecord.fullName,
        clientDocument: `${clientRecord.documentType} ${clientRecord.documentNumber}`,
        bodyArea: sessionRecord.bodyArea,
        snapshotCategory: mat.category,
        snapshotBrand: mat.brand,
        snapshotModelOrColor: mat.modelOrColor,
        snapshotBatchNumber: mat.batchNumber,
        snapshotSanitaryRegCode: mat.sanitaryRegCode,
        snapshotExpiresAt: mat.expiresAt,
      }));

      if (materialsUsed.length > 0) {
        await db.sessionMaterials.bulkAdd(materialsUsed);
      }

      // 7. Increment unsaved backup counter
      settings.unsavedSessionsCount = (settings.unsavedSessionsCount || 0) + 1;
      settings.updatedAt = nowIso;
      await db.settings.put(settings);

      return {
        session: sessionRecord,
        materialsUsed,
        invoice: invoiceRecord,
        settings,
      };
    }
  );
}

export interface CreateRectificativeInput {
  originalInvoiceId: string;
  reason: string;
  mode: 'full_cancellation' | 'custom_difference';
  differenceAmount?: number; // signed amount (e.g. -50) if mode === 'custom_difference'
  correctedClientSnapshot?: ClientSnapshot;
  paymentMethod?: PaymentMethod;
}

export async function createRectificativeInvoice(
  input: CreateRectificativeInput
): Promise<Invoice> {
  if (!input.reason.trim()) {
    throw new Error('Debes indicar el motivo de la factura rectificativa.');
  }

  return db.transaction('rw', [db.settings, db.invoices], async () => {
    const settings = (await db.settings.get('main')) ?? buildDefaultSettings();
    const original = await db.invoices.get(input.originalInvoiceId);
    if (!original) {
      throw new Error('No se encontró la factura original.');
    }
    if (original.invoiceType === 'rectificative') {
      throw new Error('No se puede rectificar directamente otra factura rectificativa.');
    }

    const nowIso = new Date().toISOString();
    const dateOnly = todayIsoDate();
    const series =
      settings.rectificativeSeries?.trim() || `R${new Date().getFullYear()}`;
    const seqNum = settings.nextRectificativeNumber || 1;
    const fullNumber = `${series}-${String(seqNum).padStart(4, '0')}`;

    let baseAmount: number;
    let vatAmount: number;
    let irpfAmount: number;
    let totalAmount: number;

    if (input.mode === 'full_cancellation') {
      baseAmount = roundCurrency(-Math.abs(original.baseAmount));
      vatAmount = roundCurrency(-Math.abs(original.vatAmount));
      irpfAmount = roundCurrency(-Math.abs(original.irpfAmount));
      totalAmount = roundCurrency(-Math.abs(original.totalAmount));
    } else {
      const diff = Number(input.differenceAmount ?? 0);
      const breakdown = calculateInvoiceBreakdown(
        diff,
        original.vatRate,
        original.irpfRate,
        original.pricesIncludeVat
      );
      baseAmount = breakdown.baseAmount;
      vatAmount = breakdown.vatAmount;
      irpfAmount = breakdown.irpfAmount;
      totalAmount = breakdown.totalAmount;
    }

    const allInvoices = await db.invoices.orderBy('createdAt').toArray();
    const lastInvoice = allInvoices[allInvoices.length - 1];
    const previousHash = lastInvoice?.recordHash ?? 'GENESIS';

    const hashInput = [
      previousHash,
      settings.taxId.trim().toUpperCase(),
      fullNumber,
      dateOnly,
      baseAmount.toFixed(2),
      vatAmount.toFixed(2),
      totalAmount.toFixed(2),
    ].join('|');

    const recordHash = await Dexie.waitFor(sha256Hex(hashInput));

    const rectificative: Invoice = {
      id: crypto.randomUUID(),
      sessionId: original.sessionId,
      clientId: original.clientId,
      invoiceType: 'rectificative',
      rectifiesInvoiceId: original.id,
      rectifiesFullNumber: original.fullNumber,
      rectificationReason: input.reason.trim(),
      series,
      number: seqNum,
      fullNumber,
      issueDate: dateOnly,
      createdAt: nowIso,
      issuerSnapshot: {
        studioName: settings.studioName || original.issuerSnapshot.studioName,
        legalName: settings.legalName || original.issuerSnapshot.legalName,
        taxId: settings.taxId || original.issuerSnapshot.taxId,
        fiscalAddress:
          settings.fiscalAddress || original.issuerSnapshot.fiscalAddress,
        phone: settings.phone || original.issuerSnapshot.phone,
        email: settings.email || original.issuerSnapshot.email,
        sanitaryLicense: settings.sanitaryLicense,
      },
      clientSnapshot: input.correctedClientSnapshot ?? original.clientSnapshot,
      concept: `RECTIFICATIVA de ${original.fullNumber}: ${original.concept}`,
      pricesIncludeVat: original.pricesIncludeVat,
      baseAmount,
      vatRate: original.vatRate,
      vatAmount,
      irpfRate: original.irpfRate,
      irpfAmount,
      totalAmount,
      depositDeducted: 0,
      amountPaidOnSession: totalAmount,
      paymentMethod: input.paymentMethod ?? original.paymentMethod,
      notes: `Motivo rectificación: ${input.reason.trim()}`,
      previousHash,
      recordHash,
    };

    await db.invoices.add(rectificative);
    settings.nextRectificativeNumber = seqNum + 1;
    settings.unsavedSessionsCount = (settings.unsavedSessionsCount || 0) + 1;
    settings.updatedAt = nowIso;
    await db.settings.put(settings);

    return rectificative;
  });
}

export interface FullBackupPayload {
  backupVersion: 1;
  exportedAt: string;
  settings: StudioSettings[];
  clients: Client[];
  materials: SanitaryMaterial[];
  sessions: TattooSession[];
  sessionMaterials: SessionMaterialUsage[];
  invoices: Invoice[];
}

export async function exportFullBackupPayload(): Promise<FullBackupPayload> {
  const [settings, clients, materials, sessions, sessionMaterials, invoices] =
    await Promise.all([
      db.settings.toArray(),
      db.clients.toArray(),
      db.materials.toArray(),
      db.sessions.toArray(),
      db.sessionMaterials.toArray(),
      db.invoices.toArray(),
    ]);

  return {
    backupVersion: 1,
    exportedAt: new Date().toISOString(),
    settings,
    clients,
    materials,
    sessions,
    sessionMaterials,
    invoices,
  };
}

export async function markBackupCompleted(): Promise<void> {
  const settings = await ensureStudioSettings();
  await db.settings.put({
    ...settings,
    lastBackupAt: new Date().toISOString(),
    unsavedSessionsCount: 0,
    updatedAt: new Date().toISOString(),
  });
}

export async function restoreFullBackupPayload(
  payload: FullBackupPayload
): Promise<void> {
  if (
    !payload ||
    payload.backupVersion !== 1 ||
    !Array.isArray(payload.clients) ||
    !Array.isArray(payload.sessions) ||
    !Array.isArray(payload.invoices)
  ) {
    throw new Error('El archivo seleccionado no es una copia de seguridad válida.');
  }

  allowInvoiceRestoreBypass = true;
  try {
    await db.transaction(
      'rw',
      [
        db.settings,
        db.clients,
        db.materials,
        db.sessions,
        db.sessionMaterials,
        db.invoices,
      ],
      async () => {
        await Promise.all([
          db.settings.clear(),
          db.clients.clear(),
          db.materials.clear(),
          db.sessions.clear(),
          db.sessionMaterials.clear(),
          db.invoices.clear(),
        ]);

        if (payload.settings?.length) {
          const restoredSettings = payload.settings.map((s) => ({
            ...s,
            unsavedSessionsCount: 0,
            lastBackupAt: new Date().toISOString(),
          }));
          await db.settings.bulkPut(restoredSettings);
        } else {
          await db.settings.put(buildDefaultSettings());
        }

        if (payload.clients.length) await db.clients.bulkPut(payload.clients);
        if (payload.materials?.length) await db.materials.bulkPut(payload.materials);
        if (payload.sessions.length) await db.sessions.bulkPut(payload.sessions);
        if (payload.sessionMaterials?.length) {
          await db.sessionMaterials.bulkPut(payload.sessionMaterials);
        }
        if (payload.invoices.length) await db.invoices.bulkPut(payload.invoices);
      }
    );
  } finally {
    allowInvoiceRestoreBypass = false;
  }
}
