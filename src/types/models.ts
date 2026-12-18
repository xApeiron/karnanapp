export type DocumentType = 'DNI' | 'NIE' | 'PASAPORTE';

export type MaterialCategory = 'needle' | 'ink';

export type PaymentMethod = 'Efectivo' | 'Bizum' | 'Tarjeta' | 'Transferencia';

export type InvoiceType = 'standard' | 'rectificative';

export interface ApplicatorProfile {
  id: string;
  fullName: string;
  sanitaryAuthNumber: string;
  address: string;
  phone: string;
  signatureDataUrl?: string;
}

export interface StudioSettings {
  id: 'main';
  studioName: string;
  legalName: string;
  taxId: string;
  fiscalAddress: string;
  phone: string;
  email: string;
  sanitaryLicense: string;
  applicators: ApplicatorProfile[];
  defaultApplicatorId: string;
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
  firstName?: string;
  lastName?: string;
  fullName: string;
  documentType: DocumentType;
  documentNumber: string;
  birthDate: string; // YYYY-MM-DD
  fiscalAddress: string;
  city?: string; // Población (BOJA Decreto 71/2017)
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

// Historial médico oficial Decreto 71/2017 (13 de junio del BOJA)
export interface HealthQuestionnaire {
  highBloodPressure: boolean; // Tensión alta
  highBloodPressureDetail: string;
  heartProblems: boolean; // Problemas cardíacos
  heartProblemsDetail: string;
  epilepsy: boolean; // Epilepsia
  epilepsyDetail: string;
  allergies: boolean; // Alergias
  allergiesDetail: string;
  vhs: boolean; // VHS / VIH
  vhsDetail: string;
  hepatitis: boolean; // Hepatitis
  hepatitisDetail: string;
  skinConditions: boolean; // Enfermedades de la piel (indica cuál)
  skinConditionsDetail: string;
  additionalNotes: string;
}

export interface GuardianData {
  firstName?: string;
  lastName?: string;
  fullName: string;
  birthDate?: string;
  documentType: DocumentType;
  documentNumber: string;
  address?: string;
  city?: string;
  phone?: string;
  email?: string;
  relationship: 'Padre' | 'Madre' | 'Tutor/a legal';
}

export interface ClientSnapshot {
  firstName?: string;
  lastName?: string;
  fullName: string;
  documentType: DocumentType;
  documentNumber: string;
  birthDate?: string;
  fiscalAddress: string;
  city?: string;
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
  applicatorId?: string;
  applicatorName?: string;
  applicatorAuthNumber?: string;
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
  clientPhone?: string;
  applicatorName?: string;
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
  v: 2;
  f1: string; // firstName
  f2: string; // lastName
  fn: string; // fullName
  dt: DocumentType;
  dn: string; // documentNumber
  bd: string; // birthDate
  ad: string; // fiscalAddress
  ct: string; // city (Población)
  ph: string; // phone
  em: string; // email
  gd?: GuardianData;
  ha: HealthQuestionnaire;
  im: boolean; // acceptedImageRights preference
}
