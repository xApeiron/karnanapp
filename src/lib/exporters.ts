import JSZip from 'jszip';
import type {
  Invoice,
  SessionMaterialUsage,
  StudioSettings,
} from '../types/models';
import { formatDateEs } from './crypto';
import { shareOrDownloadBlob } from './backup';
import {
  generateInvoicePdf,
  generateSanitaryBookPdf,
} from './pdfGenerator';

function escapeCsvCell(val: string | number | undefined | null): string {
  const str = String(val ?? '').replace(/\r?\n/g, ' ').trim();
  if (str.includes(';') || str.includes('"')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatDecimalEs(num: number): string {
  return num.toFixed(2).replace('.', ',');
}

export function buildInvoicesCsv(invoices: Invoice[]): string {
  const headers = [
    'Numero_Factura',
    'Tipo',
    'Rectifica_A',
    'Fecha_Expedicion',
    'Cliente_Nombre',
    'Tipo_Doc',
    'Cliente_NIF',
    'Cliente_Direccion',
    'Concepto',
    'Base_Imponible_EUR',
    'IVA_Porcentaje',
    'Cuota_IVA_EUR',
    'IRPF_Porcentaje',
    'Cuota_IRPF_EUR',
    'Total_Factura_EUR',
    'Senal_Previa_EUR',
    'Metodo_Pago',
    'Huella_SHA256',
  ];

  const rows = invoices.map((inv) =>
    [
      inv.fullNumber,
      inv.invoiceType === 'rectificative' ? 'Rectificativa' : 'Ordinaria',
      inv.rectifiesFullNumber || '',
      formatDateEs(inv.issueDate),
      inv.clientSnapshot.fullName,
      inv.clientSnapshot.documentType,
      inv.clientSnapshot.documentNumber,
      inv.clientSnapshot.fiscalAddress,
      inv.concept,
      formatDecimalEs(inv.baseAmount),
      formatDecimalEs(inv.vatRate),
      formatDecimalEs(inv.vatAmount),
      formatDecimalEs(inv.irpfRate),
      formatDecimalEs(inv.irpfAmount),
      formatDecimalEs(inv.totalAmount),
      formatDecimalEs(inv.depositDeducted),
      inv.paymentMethod,
      inv.recordHash,
    ]
      .map(escapeCsvCell)
      .join(';')
  );

  // Prepend UTF-8 BOM so Spanish Microsoft Excel reads accents and € cleanly
  return `\uFEFF${[headers.join(';'), ...rows].join('\r\n')}`;
}

export async function exportGestoriaZip(
  invoices: Invoice[],
  periodLabel: string,
  logoDataUrl?: string
): Promise<void> {
  const zip = new JSZip();
  const csvContent = buildInvoicesCsv(invoices);
  zip.file(`resumen-facturas-${periodLabel}.csv`, csvContent);

  const pdfFolder = zip.folder('facturas-pdf');
  for (const inv of invoices) {
    const pdfBlob = await generateInvoicePdf(inv, logoDataUrl);
    const arrayBuffer = await pdfBlob.arrayBuffer();
    pdfFolder?.file(`factura-${inv.fullNumber}.pdf`, arrayBuffer);
  }

  const zipBlob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
  });

  await shareOrDownloadBlob(
    zipBlob,
    `gestoria-facturas-${periodLabel}.zip`,
    `Facturas Gestoría ${periodLabel}`
  );
}

export async function exportSanitaryRegistryCsv(
  entries: SessionMaterialUsage[],
  fromDate: string,
  toDate: string
): Promise<void> {
  const headers = [
    'Fecha',
    'Cliente',
    'Documento',
    'Zona_Tatuada',
    'Categoria',
    'Marca',
    'Calibre_O_Color',
    'Numero_Lote',
    'Fecha_Caducidad',
    'Registro_Sanitario_REACH',
  ];

  const rows = entries.map((e) =>
    [
      formatDateEs(e.dateOnly),
      e.clientFullName,
      e.clientDocument,
      e.bodyArea,
      e.snapshotCategory === 'needle' ? 'Aguja / Cartucho' : 'Tinta / Pigmento',
      e.snapshotBrand,
      e.snapshotModelOrColor,
      e.snapshotBatchNumber,
      formatDateEs(e.snapshotExpiresAt),
      e.snapshotSanitaryRegCode || '',
    ]
      .map(escapeCsvCell)
      .join(';')
  );

  const csv = `\uFEFF${[headers.join(';'), ...rows].join('\r\n')}`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  await shareOrDownloadBlob(
    blob,
    `libro-sanitario-${fromDate}-a-${toDate}.csv`,
    'Libro Registro Sanitario (CSV)'
  );
}

export async function exportSanitaryRegistryPdf(
  entries: SessionMaterialUsage[],
  settings: StudioSettings,
  fromDate: string,
  toDate: string
): Promise<void> {
  const pdfBlob = await generateSanitaryBookPdf(
    entries,
    settings,
    fromDate,
    toDate
  );
  await shareOrDownloadBlob(
    pdfBlob,
    `libro-sanitario-${fromDate}-a-${toDate}.pdf`,
    'Libro Oficial de Registro Sanitario'
  );
}
