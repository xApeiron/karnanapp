import {
  PDFDocument,
  PDFFont,
  PDFImage,
  PDFPage,
  rgb,
  StandardFonts,
} from 'pdf-lib';
import type {
  Invoice,
  SessionMaterialUsage,
  StudioSettings,
  TattooSession,
} from '../types/models';
import { formatCurrency, formatDateEs } from './crypto';

export function cleanPdfText(input: string | undefined | null): string {
  if (!input) return '';
  const normalized = input
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\t/g, '  ')
    .replace(/[•·]/g, '-')
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/→/g, '->');

  let out = '';
  for (let i = 0; i < normalized.length; i++) {
    const code = normalized.charCodeAt(i);
    if (
      code === 10 || // \n
      (code >= 32 && code <= 126) || // ASCII
      (code >= 160 && code <= 255) || // Latin-1 Spanish accents, ñ, ¿, ¡
      code === 0x20ac // €
    ) {
      out += normalized[i];
    }
  }
  return out;
}

function wrapText(
  rawText: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const clean = cleanPdfText(rawText);
  const paragraphs = clean.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    const words = para.split(' ');
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        // Break single ultra-long word if needed
        if (font.widthOfTextAtSize(word, fontSize) > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (font.widthOfTextAtSize(chunk + ch, fontSize) <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }

  return lines;
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function embedDataUrlImage(
  pdfDoc: PDFDocument,
  dataUrl?: string
): Promise<PDFImage | null> {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return null;
  try {
    const bytes = dataUrlToUint8Array(dataUrl);
    if (dataUrl.startsWith('data:image/png')) {
      return await pdfDoc.embedPng(bytes);
    }
    if (
      dataUrl.startsWith('data:image/jpeg') ||
      dataUrl.startsWith('data:image/jpg')
    ) {
      return await pdfDoc.embedJpg(bytes);
    }
  } catch {
    // Ignore unsupported image format
  }
  return null;
}

export async function generateConsentPdf(
  session: TattooSession,
  materialsUsed: SessionMaterialUsage[],
  settings: StudioSettings
): Promise<Blob> {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const marginX = 42;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = 52;

  let page: PDFPage = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - 42;

  const colorDark = rgb(0.09, 0.09, 0.11);
  const colorMuted = rgb(0.38, 0.38, 0.42);
  const colorAccent = rgb(0.75, 0.45, 0.04);
  const colorBorder = rgb(0.84, 0.84, 0.87);
  const colorPanel = rgb(0.97, 0.97, 0.98);

  const ensureSpace = (needed: number) => {
    if (y - needed < bottomLimit) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - 42;
    }
  };

  const drawSectionHeader = (title: string) => {
    ensureSpace(34);
    y -= 6;
    page.drawRectangle({
      x: marginX,
      y: y - 18,
      width: contentWidth,
      height: 20,
      color: rgb(0.12, 0.12, 0.14),
    });
    page.drawText(cleanPdfText(title), {
      x: marginX + 8,
      y: y - 13,
      size: 9.5,
      font: fontBold,
      color: rgb(1, 1, 1),
    });
    y -= 26;
  };

  // Top Header
  const logo = await embedDataUrlImage(pdfDoc, settings.logoDataUrl);
  let headerTextX = marginX;
  if (logo) {
    const dims = logo.scaleToFit(46, 46);
    page.drawImage(logo, {
      x: marginX,
      y: y - dims.height + 6,
      width: dims.width,
      height: dims.height,
    });
    headerTextX = marginX + dims.width + 12;
  }

  page.drawText(
    cleanPdfText(
      (settings.studioName || 'ESTUDIO DE TATUAJE').toUpperCase()
    ),
    {
      x: headerTextX,
      y: y - 8,
      size: 13,
      font: fontBold,
      color: colorDark,
    }
  );

  const studioMeta = [
    settings.legalName ? `Titular: ${settings.legalName}` : '',
    settings.taxId ? `NIF: ${settings.taxId}` : '',
    settings.sanitaryLicense ? `Reg. Sanitario: ${settings.sanitaryLicense}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  if (studioMeta) {
    page.drawText(cleanPdfText(studioMeta), {
      x: headerTextX,
      y: y - 22,
      size: 8.5,
      font,
      color: colorMuted,
    });
  }

  if (settings.fiscalAddress) {
    page.drawText(cleanPdfText(settings.fiscalAddress), {
      x: headerTextX,
      y: y - 34,
      size: 8,
      font,
      color: colorMuted,
    });
  }

  page.drawText('CONSENTIMIENTO INFORMADO', {
    x: pageWidth - marginX - 155,
    y: y - 8,
    size: 10.5,
    font: fontBold,
    color: colorAccent,
  });
  page.drawText(`Fecha: ${formatDateEs(session.dateOnly)}`, {
    x: pageWidth - marginX - 155,
    y: y - 22,
    size: 8.5,
    font,
    color: colorDark,
  });
  page.drawText(`Ref: ${session.id.slice(0, 8).toUpperCase()}`, {
    x: pageWidth - marginX - 155,
    y: y - 34,
    size: 8,
    font,
    color: colorMuted,
  });

  y -= 50;
  page.drawLine({
    start: { x: marginX, y },
    end: { x: pageWidth - marginX, y },
    thickness: 1,
    color: colorBorder,
  });
  y -= 10;

  // 1. Client Data
  drawSectionHeader('1. DATOS IDENTIFICATIVOS DEL CLIENTE');
  const c = session.clientSnapshot;
  const clientLines = [
    `Nombre completo: ${c.fullName}     |     Documento: ${c.documentType} ${c.documentNumber}`,
    `Fecha de nacimiento: ${formatDateEs(c.birthDate || '')}     |     Teléfono: ${c.phone || '-'}     |     Email: ${c.email || '-'}`,
    `Dirección: ${c.fiscalAddress || '-'}`,
  ];

  for (const line of clientLines) {
    for (const wrapped of wrapText(line, font, 9, contentWidth - 12)) {
      ensureSpace(14);
      page.drawText(wrapped, {
        x: marginX + 6,
        y,
        size: 9,
        font,
        color: colorDark,
      });
      y -= 13;
    }
  }

  if (session.isMinor && session.guardianData) {
    ensureSpace(38);
    y -= 2;
    page.drawRectangle({
      x: marginX,
      y: y - 28,
      width: contentWidth,
      height: 30,
      color: colorPanel,
      borderColor: colorAccent,
      borderWidth: 0.8,
    });
    page.drawText(
      cleanPdfText(
        `REPRESENTANTE LEGAL (${session.guardianData.relationship}): ${session.guardianData.fullName} — ${session.guardianData.documentType} ${session.guardianData.documentNumber}`
      ),
      {
        x: marginX + 8,
        y: y - 18,
        size: 8.5,
        font: fontBold,
        color: colorDark,
      }
    );
    y -= 36;
  }

  // 2. Health Questionnaire
  drawSectionHeader('2. CUESTIONARIO Y DECLARACIÓN DE SALUD');
  const h = session.healthAnswers;
  const healthItems = [
    `Alergias conocidas (látex, metales, pigmentos, anestésicos): ${
      h.allergies ? `SI (${h.allergiesDetail || 'indicado'})` : 'NO'
    }`,
    `Medicación actual o anticoagulantes: ${
      h.medicationsOrAnticoagulants
        ? `SI (${h.medicationsDetail || 'indicado'})`
        : 'NO'
    }`,
    `Afecciones cutáneas o problemas de cicatrización: ${
      h.skinConditions ? `SI (${h.skinConditionsDetail || 'indicado'})` : 'NO'
    }`,
    `Enfermedades relevantes / crónicas / infecciosas: ${
      h.chronicOrInfectiousConditions
        ? `SI (${h.conditionsDetail || 'indicado'})`
        : 'NO'
    }`,
    `Embarazo o lactancia: ${h.pregnantOrNursing ? 'SI' : 'NO'}   |   Alcohol/drogas últimas 24h: ${
      h.alcoholOrDrugsLast24h ? 'SI' : 'NO'
    }   |   Ha comido recientemente: ${h.hasEatenRecently ? 'SI' : 'NO'}`,
    h.additionalNotes ? `Observaciones adicionales: ${h.additionalNotes}` : '',
  ].filter(Boolean);

  for (const item of healthItems) {
    for (const wrapped of wrapText(`- ${item}`, font, 8.5, contentWidth - 12)) {
      ensureSpace(13);
      page.drawText(wrapped, {
        x: marginX + 6,
        y,
        size: 8.5,
        font,
        color: colorDark,
      });
      y -= 12;
    }
  }

  // 3. Technical & Sanitary Traceability
  drawSectionHeader('3. TRABAJO REALIZADO Y TRAZABILIDAD HIGIÉNICO-SANITARIA');
  const workSummary = `Zona anatómica: ${session.bodyArea || '-'}   |   Trabajo: ${
    session.description || 'Tatuaje'
  }`;
  for (const wrapped of wrapText(workSummary, fontBold, 8.8, contentWidth - 12)) {
    ensureSpace(14);
    page.drawText(wrapped, {
      x: marginX + 6,
      y,
      size: 8.8,
      font: fontBold,
      color: colorDark,
    });
    y -= 13;
  }

  if (materialsUsed.length === 0) {
    ensureSpace(14);
    page.drawText('Sin lotes asociados en este registro.', {
      x: marginX + 6,
      y,
      size: 8.2,
      font,
      color: colorMuted,
    });
    y -= 13;
  } else {
    for (const mat of materialsUsed) {
      const catLabel = mat.snapshotCategory === 'needle' ? 'AGUJA' : 'TINTA';
      const line = `[${catLabel}] ${mat.snapshotBrand} ${mat.snapshotModelOrColor}  |  LOTE: ${
        mat.snapshotBatchNumber
      }  |  Cad: ${formatDateEs(mat.snapshotExpiresAt)}${
        mat.snapshotSanitaryRegCode ? `  |  Reg: ${mat.snapshotSanitaryRegCode}` : ''
      }`;
      for (const wrapped of wrapText(line, font, 8.2, contentWidth - 12)) {
        ensureSpace(12);
        page.drawText(wrapped, {
          x: marginX + 8,
          y,
          size: 8.2,
          font,
          color: colorDark,
        });
        y -= 11.5;
      }
    }
  }

  // 4. Legal Consent Text
  drawSectionHeader('4. CLÁUSULAS DE CONSENTIMIENTO INFORMADO Y RGPD');
  const legalLines = wrapText(
    session.consentTextSnapshot,
    font,
    8,
    contentWidth - 8
  );
  for (const line of legalLines) {
    if (!line) {
      y -= 5;
      continue;
    }
    ensureSpace(11);
    page.drawText(line, {
      x: marginX + 4,
      y,
      size: 8,
      font,
      color: colorDark,
    });
    y -= 10.5;
  }

  // 5. Permissions & Signatures
  drawSectionHeader('5. AUTORIZACIONES EXPRESAS Y FIRMAS');
  ensureSpace(135);

  page.drawText(
    cleanPdfText(
      `[SI] He leído y acepto íntegramente el Consentimiento Informado sanitario.`
    ),
    {
      x: marginX + 6,
      y,
      size: 8.5,
      font: fontBold,
      color: colorDark,
    }
  );
  y -= 13;

  page.drawText(
    cleanPdfText(
      `[${
        session.acceptedImageRights ? 'SI' : 'NO'
      }] Autorizo la toma y difusión de imágenes del tatuaje en redes sociales y portfolio del estudio.`
    ),
    {
      x: marginX + 6,
      y,
      size: 8.5,
      font,
      color: colorDark,
    }
  );
  y -= 18;

  // Signature Boxes
  const boxCount = session.isMinor ? 3 : 2;
  const gap = 12;
  const boxWidth = (contentWidth - gap * (boxCount - 1)) / boxCount;
  const boxHeight = 76;

  const drawSignatureBox = async (
    index: number,
    title: string,
    signerName: string,
    sigDataUrl?: string
  ) => {
    const bx = marginX + index * (boxWidth + gap);
    const by = y - boxHeight;

    page.drawRectangle({
      x: bx,
      y: by,
      width: boxWidth,
      height: boxHeight,
      color: rgb(1, 1, 1),
      borderColor: colorBorder,
      borderWidth: 0.9,
    });

    page.drawText(cleanPdfText(title), {
      x: bx + 6,
      y: by + boxHeight - 12,
      size: 7.5,
      font: fontBold,
      color: colorMuted,
    });

    const sigImg = await embedDataUrlImage(pdfDoc, sigDataUrl);
    if (sigImg) {
      const dims = sigImg.scaleToFit(boxWidth - 16, boxHeight - 28);
      page.drawImage(sigImg, {
        x: bx + (boxWidth - dims.width) / 2,
        y: by + 15,
        width: dims.width,
        height: dims.height,
      });
    }

    page.drawText(cleanPdfText(signerName).slice(0, 34), {
      x: bx + 6,
      y: by + 5,
      size: 7.2,
      font,
      color: colorDark,
    });
  };

  await drawSignatureBox(
    0,
    'FIRMA DEL CLIENTE',
    `${c.fullName} (${c.documentNumber})`,
    session.clientSignatureDataUrl
  );

  if (session.isMinor && session.guardianData) {
    await drawSignatureBox(
      1,
      `FIRMA TUTOR/A (${session.guardianData.relationship.toUpperCase()})`,
      `${session.guardianData.fullName} (${session.guardianData.documentNumber})`,
      session.guardianSignatureDataUrl
    );
    await drawSignatureBox(
      2,
      'PROFESIONAL APLICADORA',
      settings.legalName || settings.studioName,
      session.artistSignatureDataUrl
    );
  } else {
    await drawSignatureBox(
      1,
      'FIRMA PROFESIONAL APLICADORA',
      settings.legalName || settings.studioName,
      session.artistSignatureDataUrl
    );
  }

  y -= boxHeight + 16;

  // Integrity hash footer
  const signedDate = new Date(session.signedAt).toLocaleString('es-ES');
  page.drawText(
    cleanPdfText(
      `Firmado digitalmente en dispositivo local el ${signedDate} · SHA-256: ${session.consentHash.slice(
        0,
        32
      )}...`
    ),
    {
      x: marginX,
      y: Math.max(24, y),
      size: 7,
      font,
      color: colorMuted,
    }
  );

  const pdfBytes = await pdfDoc.save();
  return new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}

export async function generateInvoicePdf(
  invoice: Invoice,
  logoDataUrl?: string
): Promise<Blob> {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const marginX = 46;
  const contentWidth = pageWidth - marginX * 2;
  const page = pdfDoc.addPage([pageWidth, pageHeight]);

  const colorDark = rgb(0.09, 0.09, 0.11);
  const colorMuted = rgb(0.4, 0.4, 0.44);
  const colorBorder = rgb(0.85, 0.85, 0.88);
  const colorAccent =
    invoice.invoiceType === 'rectificative'
      ? rgb(0.75, 0.15, 0.2)
      : rgb(0.75, 0.45, 0.04);

  let y = pageHeight - 50;

  const logo = await embedDataUrlImage(pdfDoc, logoDataUrl);
  let titleX = marginX;
  if (logo) {
    const dims = logo.scaleToFit(52, 52);
    page.drawImage(logo, {
      x: marginX,
      y: y - dims.height + 10,
      width: dims.width,
      height: dims.height,
    });
    titleX = marginX + dims.width + 14;
  }

  page.drawText(
    cleanPdfText(
      (invoice.issuerSnapshot.studioName || 'ESTUDIO DE TATUAJE').toUpperCase()
    ),
    {
      x: titleX,
      y: y - 6,
      size: 14,
      font: fontBold,
      color: colorDark,
    }
  );

  const docTitle =
    invoice.invoiceType === 'rectificative'
      ? 'FACTURA RECTIFICATIVA'
      : 'FACTURA';

  page.drawText(docTitle, {
    x: pageWidth - marginX - fontBold.widthOfTextAtSize(docTitle, 14),
    y: y - 6,
    size: 14,
    font: fontBold,
    color: colorAccent,
  });

  const numText = `Nº: ${invoice.fullNumber}`;
  page.drawText(cleanPdfText(numText), {
    x: pageWidth - marginX - fontBold.widthOfTextAtSize(cleanPdfText(numText), 11),
    y: y - 23,
    size: 11,
    font: fontBold,
    color: colorDark,
  });

  const dateText = `Fecha expedición: ${formatDateEs(invoice.issueDate)}`;
  page.drawText(cleanPdfText(dateText), {
    x: pageWidth - marginX - font.widthOfTextAtSize(cleanPdfText(dateText), 9),
    y: y - 37,
    size: 9,
    font,
    color: colorMuted,
  });

  y -= 62;
  page.drawLine({
    start: { x: marginX, y },
    end: { x: pageWidth - marginX, y },
    thickness: 1,
    color: colorBorder,
  });
  y -= 20;

  if (invoice.invoiceType === 'rectificative') {
    page.drawRectangle({
      x: marginX,
      y: y - 34,
      width: contentWidth,
      height: 38,
      color: rgb(0.99, 0.94, 0.95),
      borderColor: colorAccent,
      borderWidth: 0.8,
    });
    page.drawText(
      cleanPdfText(
        `Factura rectificativa de la factura Nº ${invoice.rectifiesFullNumber || '-'}`
      ),
      {
        x: marginX + 10,
        y: y - 13,
        size: 9,
        font: fontBold,
        color: colorAccent,
      }
    );
    page.drawText(
      cleanPdfText(`Motivo: ${invoice.rectificationReason || '-'}`).slice(0, 95),
      {
        x: marginX + 10,
        y: y - 26,
        size: 8.5,
        font,
        color: colorDark,
      }
    );
    y -= 50;
  }

  // Two columns: EMISOR vs CLIENTE
  const colWidth = (contentWidth - 16) / 2;
  const boxHeight = 104;

  const drawPartyBox = (
    x: number,
    heading: string,
    lines: string[]
  ) => {
    page.drawRectangle({
      x,
      y: y - boxHeight,
      width: colWidth,
      height: boxHeight,
      color: rgb(0.97, 0.97, 0.98),
      borderColor: colorBorder,
      borderWidth: 0.8,
    });
    page.drawText(heading, {
      x: x + 10,
      y: y - 16,
      size: 8,
      font: fontBold,
      color: colorMuted,
    });
    let ly = y - 31;
    for (const raw of lines) {
      if (!raw) continue;
      for (const wrapped of wrapText(raw, font, 8.8, colWidth - 20)) {
        if (ly < y - boxHeight + 8) break;
        page.drawText(wrapped, {
          x: x + 10,
          y: ly,
          size: 8.8,
          font: raw === lines[0] ? fontBold : font,
          color: colorDark,
        });
        ly -= 12.5;
      }
    }
  };

  const iss = invoice.issuerSnapshot;
  drawPartyBox(marginX, 'EMISOR / PROFESIONAL', [
    iss.legalName || iss.studioName,
    iss.taxId ? `NIF: ${iss.taxId}` : '',
    iss.fiscalAddress,
    [iss.phone, iss.email].filter(Boolean).join(' · '),
  ]);

  const cli = invoice.clientSnapshot;
  drawPartyBox(marginX + colWidth + 16, 'CLIENTE', [
    cli.fullName,
    `${cli.documentType}: ${cli.documentNumber}`,
    cli.fiscalAddress,
    [cli.phone, cli.email].filter(Boolean).join(' · '),
  ]);

  y -= boxHeight + 28;

  // Concept Table Header
  page.drawRectangle({
    x: marginX,
    y: y - 22,
    width: contentWidth,
    height: 24,
    color: rgb(0.12, 0.12, 0.14),
  });
  page.drawText('CONCEPTO / DESCRIPCIÓN DEL SERVICIO', {
    x: marginX + 10,
    y: y - 14,
    size: 8.5,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  page.drawText('BASE IMPONIBLE', {
    x: pageWidth - marginX - 95,
    y: y - 14,
    size: 8.5,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  y -= 36;

  const conceptLines = wrapText(invoice.concept, font, 9.5, contentWidth - 120);
  const startConceptY = y;
  for (const cl of conceptLines) {
    page.drawText(cl, {
      x: marginX + 10,
      y,
      size: 9.5,
      font,
      color: colorDark,
    });
    y -= 14;
  }

  const baseStr = cleanPdfText(formatCurrency(invoice.baseAmount));
  page.drawText(baseStr, {
    x: pageWidth - marginX - 10 - fontBold.widthOfTextAtSize(baseStr, 9.5),
    y: startConceptY,
    size: 9.5,
    font: fontBold,
    color: colorDark,
  });

  y -= 10;
  page.drawLine({
    start: { x: marginX, y },
    end: { x: pageWidth - marginX, y },
    thickness: 0.8,
    color: colorBorder,
  });
  y -= 22;

  // Totals box on the right
  const summaryX = pageWidth - marginX - 225;
  const drawTotalRow = (label: string, amount: string, bold = false) => {
    const f = bold ? fontBold : font;
    const sz = bold ? 11 : 9.2;
    page.drawText(cleanPdfText(label), {
      x: summaryX,
      y,
      size: sz,
      font: f,
      color: bold ? colorDark : colorMuted,
    });
    const cleanAmt = cleanPdfText(amount);
    page.drawText(cleanAmt, {
      x: pageWidth - marginX - 10 - f.widthOfTextAtSize(cleanAmt, sz),
      y,
      size: sz,
      font: f,
      color: bold ? colorAccent : colorDark,
    });
    y -= bold ? 20 : 16;
  };

  drawTotalRow('Base imponible:', formatCurrency(invoice.baseAmount));
  drawTotalRow(
    `IVA (${invoice.vatRate}%):`,
    formatCurrency(invoice.vatAmount)
  );
  if (invoice.irpfRate > 0) {
    drawTotalRow(
      `Retención IRPF (-${invoice.irpfRate}%):`,
      `-${formatCurrency(invoice.irpfAmount)}`
    );
  }

  page.drawLine({
    start: { x: summaryX, y: y + 6 },
    end: { x: pageWidth - marginX, y: y + 6 },
    thickness: 1,
    color: colorBorder,
  });
  y -= 6;
  drawTotalRow('TOTAL FACTURA:', formatCurrency(invoice.totalAmount), true);

  if (invoice.depositDeducted > 0) {
    y -= 4;
    drawTotalRow(
      'Señal / Reserva previa descontada:',
      `-${formatCurrency(invoice.depositDeducted)}`
    );
    drawTotalRow(
      'Abonado en el cierre de sesión:',
      formatCurrency(invoice.amountPaidOnSession)
    );
  }

  y -= 14;
  page.drawText(
    cleanPdfText(`Método de pago: ${invoice.paymentMethod}`),
    {
      x: marginX,
      y,
      size: 9,
      font: fontBold,
      color: colorDark,
    }
  );

  // Antifraude / Chained hash footer
  page.drawLine({
    start: { x: marginX, y: 74 },
    end: { x: pageWidth - marginX, y: 74 },
    thickness: 0.7,
    color: colorBorder,
  });
  page.drawText(
    cleanPdfText(
      `Registro inmutable encadenado · Huella SHA-256: ${invoice.recordHash}`
    ),
    {
      x: marginX,
      y: 58,
      size: 6.8,
      font,
      color: colorMuted,
    }
  );
  page.drawText(
    cleanPdfText(
      `Huella registro anterior: ${
        invoice.previousHash === 'GENESIS'
          ? 'GENESIS (Primera factura de la serie)'
          : invoice.previousHash
      }`
    ),
    {
      x: marginX,
      y: 46,
      size: 6.8,
      font,
      color: colorMuted,
    }
  );

  const pdfBytes = await pdfDoc.save();
  return new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}

export async function generateAftercarePdf(
  session: TattooSession,
  settings: StudioSettings
): Promise<Blob> {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const marginX = 48;
  const contentWidth = pageWidth - marginX * 2;

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - 52;

  page.drawText(
    cleanPdfText((settings.studioName || 'ESTUDIO DE TATUAJE').toUpperCase()),
    {
      x: marginX,
      y,
      size: 14,
      font: fontBold,
      color: rgb(0.75, 0.45, 0.04),
    }
  );
  y -= 18;
  page.drawText(
    cleanPdfText(
      `Cliente: ${session.clientSnapshot.fullName} · Fecha: ${formatDateEs(
        session.dateOnly
      )} · Zona: ${session.bodyArea || 'Tatuaje'}`
    ),
    {
      x: marginX,
      y,
      size: 9.5,
      font,
      color: rgb(0.35, 0.35, 0.4),
    }
  );
  y -= 24;

  const lines = wrapText(
    settings.aftercareTemplate,
    font,
    10,
    contentWidth
  );
  for (const line of lines) {
    if (!line) {
      y -= 8;
      continue;
    }
    if (y < 52) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - 52;
    }
    const isHeader = /^[0-9]+\.|^GUÍA/.test(line);
    page.drawText(line, {
      x: marginX,
      y,
      size: isHeader ? 10.5 : 9.8,
      font: isHeader ? fontBold : font,
      color: rgb(0.1, 0.1, 0.12),
    });
    y -= 15;
  }

  if (settings.phone || settings.email) {
    page.drawText(
      cleanPdfText(
        `Contacto estudio: ${[settings.phone, settings.email]
          .filter(Boolean)
          .join(' · ')}`
      ),
      {
        x: marginX,
        y: 36,
        size: 8.5,
        font: fontBold,
        color: rgb(0.35, 0.35, 0.4),
      }
    );
  }

  const pdfBytes = await pdfDoc.save();
  return new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}

export async function generateSanitaryBookPdf(
  entries: SessionMaterialUsage[],
  settings: StudioSettings,
  fromDate: string,
  toDate: string
): Promise<Blob> {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  // Landscape A4 for official sanitary registry inspection table
  const pageWidth = 841.89;
  const pageHeight = 595.28;
  const marginX = 34;
  const contentWidth = pageWidth - marginX * 2;

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - 36;

  const drawPageHeader = () => {
    page.drawText(
      'LIBRO DE REGISTRO HIGIÉNICO-SANITARIO Y TRAZABILIDAD (AGUJAS Y TINTAS)',
      {
        x: marginX,
        y,
        size: 12,
        font: fontBold,
        color: rgb(0.1, 0.1, 0.12),
      }
    );
    y -= 15;
    const sub = [
      `Estudio: ${settings.studioName || '-'}`,
      settings.legalName ? `Titular: ${settings.legalName}` : '',
      settings.taxId ? `NIF: ${settings.taxId}` : '',
      settings.sanitaryLicense ? `Reg. Sanitario: ${settings.sanitaryLicense}` : '',
      `Periodo: ${formatDateEs(fromDate)} a ${formatDateEs(toDate)}`,
    ]
      .filter(Boolean)
      .join('  |  ');

    page.drawText(cleanPdfText(sub), {
      x: marginX,
      y,
      size: 8.5,
      font,
      color: rgb(0.38, 0.38, 0.42),
    });
    y -= 18;

    page.drawRectangle({
      x: marginX,
      y: y - 16,
      width: contentWidth,
      height: 18,
      color: rgb(0.12, 0.12, 0.14),
    });

    const cols = [
      { x: marginX + 6, label: 'FECHA' },
      { x: marginX + 66, label: 'CLIENTE Y DOCUMENTO' },
      { x: marginX + 255, label: 'ZONA' },
      { x: marginX + 355, label: 'TIPO' },
      { x: marginX + 408, label: 'MARCA Y CALIBRE / COLOR' },
      { x: marginX + 575, label: 'Nº LOTE' },
      { x: marginX + 668, label: 'CADUCIDAD' },
      { x: marginX + 732, label: 'REGISTRO' },
    ];

    for (const c of cols) {
      page.drawText(c.label, {
        x: c.x,
        y: y - 11,
        size: 7.5,
        font: fontBold,
        color: rgb(1, 1, 1),
      });
    }
    y -= 26;
  };

  drawPageHeader();

  if (entries.length === 0) {
    page.drawText('No existen registros sanitarios en el rango de fechas seleccionado.', {
      x: marginX + 6,
      y,
      size: 9,
      font,
      color: rgb(0.4, 0.4, 0.44),
    });
  } else {
    entries.forEach((row, idx) => {
      if (y < 42) {
        page = pdfDoc.addPage([pageWidth, pageHeight]);
        y = pageHeight - 36;
        drawPageHeader();
      }

      if (idx % 2 === 1) {
        page.drawRectangle({
          x: marginX,
          y: y - 4,
          width: contentWidth,
          height: 15,
          color: rgb(0.96, 0.96, 0.97),
        });
      }

      const drawCell = (x: number, text: string, maxChars: number) => {
        page.drawText(cleanPdfText(text).slice(0, maxChars), {
          x,
          y,
          size: 7.6,
          font,
          color: rgb(0.1, 0.1, 0.12),
        });
      };

      drawCell(marginX + 6, formatDateEs(row.dateOnly), 10);
      drawCell(
        marginX + 66,
        `${row.clientFullName} (${row.clientDocument})`,
        34
      );
      drawCell(marginX + 255, row.bodyArea || '-', 17);
      drawCell(
        marginX + 355,
        row.snapshotCategory === 'needle' ? 'Aguja' : 'Tinta',
        8
      );
      drawCell(
        marginX + 408,
        `${row.snapshotBrand} ${row.snapshotModelOrColor}`,
        30
      );
      drawCell(marginX + 575, row.snapshotBatchNumber, 16);
      drawCell(marginX + 668, formatDateEs(row.snapshotExpiresAt), 10);
      drawCell(marginX + 732, row.snapshotSanitaryRegCode || '-', 12);

      y -= 15.5;
    });
  }

  const pdfBytes = await pdfDoc.save();
  return new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}
