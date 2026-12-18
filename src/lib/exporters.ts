import JSZip from 'jszip';
import type { Invoice, StudioSettings } from '../types/models';
import { formatDateEs } from './crypto';
import { shareOrDownloadBlob } from './backup';
import {
  generateInvoicePdf,
  generateSanitaryBookPdf,
  type TraceabilityRow,
} from './pdfGenerator';

function escapeCsvCell(val: string | number | undefined | null): string {
  const str = String(val ?? '').replace(/\r?\n/g, ' | ').trim();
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
      [inv.clientSnapshot.fiscalAddress, inv.clientSnapshot.city]
        .filter(Boolean)
        .join(', '),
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
  rows: TraceabilityRow[],
  fromDate: string,
  toDate: string
): Promise<void> {
  const headers = [
    'Fecha',
    'Nombre_y_Apellido_Usuaria',
    'Telefono_Usuaria',
    'Documento_Usuaria',
    'Actividad_TATUAJE',
    'Nombre_del_Aplicador',
    'Marca_Lote_y_Color_del_Pigmento',
    'Agujas_Denominacion_Comercial_y_Lote',
  ];

  const csvRows = rows.map((r) => {
    const inksStr = r.inks
      .map(
        (i) =>
          `${i.snapshotBrand} ${i.snapshotModelOrColor} Lot ${
            i.snapshotBatchNumber
          } (Cad ${formatDateEs(i.snapshotExpiresAt)})`
      )
      .join(' / ');

    const needlesStr = r.needles
      .map(
        (n) =>
          `${n.snapshotBrand} ${n.snapshotModelOrColor} Cad ${formatDateEs(
            n.snapshotExpiresAt
          )} Lot ${n.snapshotBatchNumber}`
      )
      .join(' / ');

    return [
      formatDateEs(r.dateOnly),
      r.clientFullName,
      r.clientPhone,
      r.clientDocument,
      'X',
      r.applicatorName,
      inksStr || '-',
      needlesStr || '-',
    ]
      .map(escapeCsvCell)
      .join(';');
  });

  const csv = `\uFEFF${[headers.join(';'), ...csvRows].join('\r\n')}`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  await shareOrDownloadBlob(
    blob,
    `10-trazabilidad-${fromDate}-a-${toDate}.csv`,
    '10. Trazabilidad (CSV)'
  );
}

export async function exportSanitaryRegistryPdf(
  rows: TraceabilityRow[],
  settings: StudioSettings,
  fromDate: string,
  toDate: string
): Promise<void> {
  const pdfBlob = await generateSanitaryBookPdf(
    rows,
    settings,
    fromDate,
    toDate
  );
  await shareOrDownloadBlob(
    pdfBlob,
    `10-trazabilidad-${fromDate}-a-${toDate}.pdf`,
    '10. Trazabilidad — Documento oficial'
  );
}
