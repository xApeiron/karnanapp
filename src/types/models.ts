export type DocumentType = 'DNI' | 'NIE' | 'PASAPORTE';

export type MaterialCategory = 'needle' | 'ink';

export type PaymentMethod = 'Efectivo' | 'Bizum' | 'Tarjeta' | 'Transferencia';

export type InvoiceType = 'standard' | 'rectificative';

export interface StudioSettings {
  id: 'main';
  studioName: string;
  legalName: string;
  taxId: string;
  fiscalAddress: string;
  phone: string;
  email: string;
  sanitaryLicense: string;
  logoDataUrl?: string;
  artistSignatureDataUrl?: string;
  invoiceSeries: string;
  nextInvoiceNumber: number;
  rectificativeSeries: string;
  nextRectificativeNumber: number;
  defaultVatRate: number;
  irpfRate: number;
  pricesIncludeVat: boolean;
  pinHash?: string;
  consentTemplate: string;
  aftercareTemplate: string;
  lastBackupAt?: string;
  unsavedSessionsCount: number;
  updatedAt: string;
}

export interface Client {
  id: string;
  fullName: string;
  documentType: DocumentType;
  documentNumber: string;
  birthDate: string; // YYYY-MM-DD
  fiscalAddress: string;
  phone: string;
  email: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SanitaryMaterial {
  id: string;
  category: MaterialCategory;
  brand: string;
  modelOrColor: string;
  batchNumber: string;
  sanitaryRegCode: string;
  openedAt?: string; // YYYY-MM-DD
  expiresAt: string; // YYYY-MM-DD
  isActive: boolean;
  createdAt: string;
}

export interface HealthQuestionnaire {
  allergies: boolean;
  allergiesDetail: string;
  skinConditions: boolean;
  skinConditionsDetail: string;
  medicationsOrAnticoagulants: boolean;
  medicationsDetail: string;
  chronicOrInfectiousConditions: boolean;
  conditionsDetail: string;
  pregnantOrNursing: boolean;
  alcoholOrDrugsLast24h: boolean;
  hasEatenRecently: boolean;
  additionalNotes: string;
}

export interface GuardianData {
  fullName: string;
  documentType: DocumentType;
  documentNumber: string;
  relationship: 'Padre' | 'Madre' | 'Tutor/a legal';
}

export interface ClientSnapshot {
  fullName: string;
  documentType: DocumentType;
  documentNumber: string;
  birthDate?: string;
  fiscalAddress: string;
  phone: string;
  email: string;
}

export interface IssuerSnapshot {
  studioName: string;
  legalName: string;
  taxId: string;
  fiscalAddress: string;
  phone: string;
  email: string;
  sanitaryLicense?: string;
}

export interface TattooSession {
  id: string;
  clientId: string;
  performedAt: string; // ISO string
  dateOnly: string; // YYYY-MM-DD
  clientSnapshot: ClientSnapshot;
  isMinor: boolean;
  guardianData?: GuardianData;
  healthAnswers: HealthQuestionnaire;
  bodyArea: string;
  description: string;
  consentTextSnapshot: string;
  acceptedConsent: boolean;
  acceptedImageRights: boolean;
  clientSignatureDataUrl: string;
  guardianSignatureDataUrl?: string;
  artistSignatureDataUrl?: string;
  signedAt: string;
  consentHash: string;
  totalAmount: number;
  depositAmount: number;
  paymentMethod: PaymentMethod;
  invoiceId?: string;
  privateNotes?: string;
}

export interface SessionMaterialUsage {
  id: string;
  sessionId: string;
  dateOnly: string; // YYYY-MM-DD
  materialId: string;
  clientFullName: string;
  clientDocument: string;
  bodyArea: string;
  snapshotCategory: MaterialCategory;
  snapshotBrand: string;
  snapshotModelOrColor: string;
  snapshotBatchNumber: string;
  snapshotSanitaryRegCode: string;
  snapshotExpiresAt: string;
}

export interface Invoice {
  id: string;
  sessionId?: string;
  clientId: string;
  invoiceType: InvoiceType;
  rectifiesInvoiceId?: string;
  rectifiesFullNumber?: string;
  rectificationReason?: string;
  series: string;
  number: number;
  fullNumber: string;
  issueDate: string; // YYYY-MM-DD
  createdAt: string; // ISO string
  issuerSnapshot: IssuerSnapshot;
  clientSnapshot: ClientSnapshot;
  concept: string;
  pricesIncludeVat: boolean;
  baseAmount: number;
  vatRate: number;
  vatAmount: number;
  irpfRate: number;
  irpfAmount: number;
  totalAmount: number;
  depositDeducted: number;
  amountPaidOnSession: number;
  paymentMethod: PaymentMethod;
  notes?: string;
  previousHash: string;
  recordHash: string;
}

export interface ClientQrPayload {
  v: 1;
  fn: string; // fullName
  dt: DocumentType;
  dn: string; // documentNumber
  bd: string; // birthDate
  ad: string; // fiscalAddress
  ph: string; // phone
  em: string; // email
  gd?: GuardianData;
  ha: HealthQuestionnaire;
  im: boolean; // acceptedImageRights preference
}
