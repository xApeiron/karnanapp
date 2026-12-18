import {
  PDFDocument,
  PDFFont,
  PDFImage,
  rgb,
  StandardFonts,
} from 'pdf-lib';
import type {
  ApplicatorProfile,
  Invoice,
  SessionMaterialUsage,
  StudioSettings,
  TattooSession,
} from '../types/models';
import {
  DEFAULT_APPLICATORS,
  DEFAULT_BOJA_DATA_PROTECTION_FOOTER,
} from './templates';
import { formatCurrency, formatDateEs } from './crypto';

export interface TraceabilityRow {
  sessionId: string;
  dateOnly: string;
  clientFullName: string;
  clientPhone: string;
  clientDocument: string;
  bodyArea: string;
  applicatorName: string;
  applicatorSignatureDataUrl?: string;
  inks: SessionMaterialUsage[];
  needles: SessionMaterialUsage[];
}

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
      code === 10 ||
      (code >= 32 && code <= 126) ||
      (code >= 160 && code <= 255) ||
      code === 0x20ac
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

function dottedOrValue(value: string | undefined, dots = 42): string {
  const clean = cleanPdfText(value).trim();
  return clean || '.'.repeat(dots);
}

function healthAnswerText(
  flag: boolean | undefined,
  detail: string | undefined
): string {
  if (!flag) return 'No';
  const cleanDetail = cleanPdfText(detail).trim();
  return cleanDetail ? `Sí (${cleanDetail})` : 'Sí';
}

/**
 * Replica exacta en 1 página A4 del documento oficial de Karnana Tattoo:
 * DECRETO 71/2017, 13 DE JUNIO DEL BOJA — Consentimiento para someterse a Técnicas de Tattoo
 */
export async function generateConsentPdf(
  session: TattooSession,
  _materialsUsed: SessionMaterialUsage[],
  settings: StudioSettings
): Promise<Blob> {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const marginX = 36;
  const contentWidth = pageWidth - marginX * 2;
  const halfWidth = contentWidth / 2;

  const page = pdfDoc.addPage([pageWidth, pageHeight]);

  const black = rgb(0.08, 0.08, 0.09);
  const darkGray = rgb(0.24, 0.24, 0.27);
  const borderGray = rgb(0.32, 0.32, 0.35);
  const headerFill = rgb(0.93, 0.93, 0.94);

  let y = pageHeight - 34;

  // 1. Top Title (Centered + Underlined)
  const mainTitle = 'Consentimiento para someterse a Técnicas de Tattoo';
  const mainTitleW = fontBold.widthOfTextAtSize(mainTitle, 11);
  const mainTitleX = (pageWidth - mainTitleW) / 2;
  page.drawText(mainTitle, {
    x: mainTitleX,
    y,
    size: 11,
    font: fontBold,
    color: black,
  });
  page.drawLine({
    start: { x: mainTitleX, y: y - 2 },
    end: { x: mainTitleX + mainTitleW, y: y - 2 },
    thickness: 0.9,
    color: black,
  });

  y -= 20;
  page.drawText('DECRETO 71/2017, 13 DE JUNIO DEL BOJA', {
    x: marginX,
    y,
    size: 9.2,
    font: fontBold,
    color: black,
  });
  y -= 12;
  page.drawText(
    'Documento de Consentimiento Expreso para someterse a Técnicas de Decoración Corporal - Tattoo',
    {
      x: marginX,
      y,
      size: 8.4,
      font,
      color: darkGray,
    }
  );

  // 2. Box 1: DATOS DE IDENTIFICACION DEL ESTABLECIMIENTO
  y -= 10;
  const box1H = 42;
  page.drawRectangle({
    x: marginX,
    y: y - box1H,
    width: contentWidth,
    height: box1H,
    color: headerFill,
    borderColor: borderGray,
    borderWidth: 0.8,
  });
  page.drawText('DATOS DE IDENTIFICACION DEL ESTABLECIMIENTO:', {
    x: marginX + 6,
    y: y - 11,
    size: 7.8,
    font: fontBold,
    color: black,
  });
  page.drawText(
    cleanPdfText(
      `Nombre del establecimiento: ${settings.studioName || 'Karnana Tattoo'}`
    ),
    {
      x: marginX + 6,
      y: y - 23,
      size: 7.8,
      font,
      color: black,
    }
  );
  const estLine2 = [
    `Dirección: ${settings.fiscalAddress || 'C/ Trebujena 14b Cádiz Chipiona 11550.'}`,
    settings.phone ? `Teléfono: ${settings.phone}` : '',
    settings.email ? `Correo electrónico: ${settings.email}` : '',
  ]
    .filter(Boolean)
    .join('    ');
  page.drawText(cleanPdfText(estLine2).slice(0, 112), {
    x: marginX + 6,
    y: y - 35,
    size: 7.6,
    font,
    color: black,
  });
  y -= box1H;

  // 3. Box 2: DATOS DEL APLICADOR DE LA TÉCNICA (2 columns with checkboxes)
  const appHeaderH = 16;
  page.drawRectangle({
    x: marginX,
    y: y - appHeaderH,
    width: contentWidth,
    height: appHeaderH,
    color: rgb(0.89, 0.89, 0.91),
    borderColor: borderGray,
    borderWidth: 0.8,
  });
  const appTitle = 'DATOS DEL APLICADOR DE LA TÉCNICA';
  page.drawText(appTitle, {
    x: (pageWidth - fontBold.widthOfTextAtSize(appTitle, 8.5)) / 2,
    y: y - 11.5,
    size: 8.5,
    font: fontBold,
    color: black,
  });
  y -= appHeaderH;

  const rawApps: ApplicatorProfile[] =
    settings.applicators && settings.applicators.length > 0
      ? settings.applicators
      : DEFAULT_APPLICATORS;

  // Display up to 2 columns matching official Karnana Tattoo sheet
  let displayApps = rawApps.slice(0, 2);
  if (
    session.applicatorId &&
    !displayApps.some((a) => a.id === session.applicatorId)
  ) {
    const found = rawApps.find((a) => a.id === session.applicatorId);
    if (found) displayApps = [found, rawApps[0]].slice(0, 2);
  }

  const appBodyH = 60;
  displayApps.forEach((app, idx) => {
    const colX = marginX + idx * halfWidth;
    const colW = displayApps.length === 1 ? contentWidth : halfWidth;

    page.drawRectangle({
      x: colX,
      y: y - appBodyH,
      width: colW,
      height: appBodyH,
      borderColor: borderGray,
      borderWidth: 0.8,
    });

    const isChecked =
      (session.applicatorId && session.applicatorId === app.id) ||
      (!session.applicatorId &&
        (session.applicatorName === app.fullName || idx === 0));

    // Checkbox square
    const cbX = colX + 6;
    const cbY = y - 13;
    page.drawRectangle({
      x: cbX,
      y: cbY,
      width: 8.5,
      height: 8.5,
      borderColor: black,
      borderWidth: 0.9,
      color: isChecked ? rgb(0.2, 0.2, 0.22) : rgb(1, 1, 1),
    });
    if (isChecked) {
      page.drawText('X', {
        x: cbX + 1.5,
        y: cbY + 1.2,
        size: 7,
        font: fontBold,
        color: rgb(1, 1, 1),
      });
    }

    const lines = [
      `Num. autorización sanitaria: ${app.sanitaryAuthNumber || '-'}`,
      `Nombre y apellidos del aplicador/a: ${app.fullName || '-'}`,
      `Dirección: ${app.address || '-'}`,
      `Teléfono: ${app.phone || '-'}`,
    ];
    let ly = y - 22;
    for (const l of lines) {
      page.drawText(cleanPdfText(l).slice(0, 56), {
        x: colX + 6,
        y: ly,
        size: 7.4,
        font,
        color: black,
      });
      ly -= 10;
    }
  });
  y -= appBodyH;

  // Helper to draw split User/Guardian + Medical History boxes (Boxes 3 & 4)
  const drawPersonAndMedicalBox = (
    leftTitleLine1: string,
    leftTitleLine2: string,
    personRows: [string, string][],
    medicalRows: [string, string][]
  ) => {
    const hdrH = 22;
    const bodyH = 104;

    // Left header
    page.drawRectangle({
      x: marginX,
      y: y - hdrH,
      width: halfWidth,
      height: hdrH,
      color: headerFill,
      borderColor: borderGray,
      borderWidth: 0.8,
    });
    page.drawText(leftTitleLine1, {
      x: marginX + 6,
      y: leftTitleLine2 ? y - 9.5 : y - 13.5,
      size: 7.4,
      font: fontBold,
      color: black,
    });
    if (leftTitleLine2) {
      page.drawText(leftTitleLine2, {
        x: marginX + 6,
        y: y - 18.5,
        size: 7.2,
        font: fontBold,
        color: black,
      });
    }

    // Right header
    page.drawRectangle({
      x: marginX + halfWidth,
      y: y - hdrH,
      width: halfWidth,
      height: hdrH,
      color: headerFill,
      borderColor: borderGray,
      borderWidth: 0.8,
    });
    const mh1 = 'ANTES DE REALIZAR EL TATUAJE, DANOS DETALLE DE TU';
    const mh2 = 'HISTORIAL MÉDICO';
    page.drawText(mh1, {
      x:
        marginX +
        halfWidth +
        (halfWidth - fontBold.widthOfTextAtSize(mh1, 7.1)) / 2,
      y: y - 9.5,
      size: 7.1,
      font: fontBold,
      color: black,
    });
    page.drawText(mh2, {
      x:
        marginX +
        halfWidth +
        (halfWidth - fontBold.widthOfTextAtSize(mh2, 7.3)) / 2,
      y: y - 18.5,
      size: 7.3,
      font: fontBold,
      color: black,
    });

    y -= hdrH;

    // Left body
    page.drawRectangle({
      x: marginX,
      y: y - bodyH,
      width: halfWidth,
      height: bodyH,
      borderColor: borderGray,
      borderWidth: 0.8,
    });
    let ly = y - 12;
    for (const [label, val] of personRows) {
      page.drawText(cleanPdfText(`${label}: ${val}`).slice(0, 56), {
        x: marginX + 6,
        y: ly,
        size: 7.6,
        font,
        color: black,
      });
      ly -= 11.8;
    }

    // Right body
    page.drawRectangle({
      x: marginX + halfWidth,
      y: y - bodyH,
      width: halfWidth,
      height: bodyH,
      borderColor: borderGray,
      borderWidth: 0.8,
    });
    let ry = y - 12;
    for (const [label, val] of medicalRows) {
      page.drawText(cleanPdfText(`${label}: ${val}`).slice(0, 56), {
        x: marginX + halfWidth + 6,
        y: ry,
        size: 7.6,
        font,
        color: black,
      });
      ry -= 11.8;
    }

    y -= bodyH;
  };

  // 4. Box 3: Persona Usuaria + Historial Médico
  const c = session.clientSnapshot;
  const nameParts = c.fullName.trim().split(' ');
  const userFirstName = c.firstName || nameParts[0] || '';
  const userLastName =
    c.lastName || nameParts.slice(1).join(' ') || '';

  const h = session.healthAnswers;
  const userMedicalRows: [string, string][] = [
    ['Tensión alta', healthAnswerText(h.highBloodPressure, h.highBloodPressureDetail)],
    ['Problemas cardíacos', healthAnswerText(h.heartProblems, h.heartProblemsDetail)],
    ['Epilepsia', healthAnswerText(h.epilepsy, h.epilepsyDetail)],
    ['Alergias', healthAnswerText(h.allergies, h.allergiesDetail)],
    ['VHS', healthAnswerText(h.vhs, h.vhsDetail)],
    ['Hepatitis', healthAnswerText(h.hepatitis, h.hepatitisDetail)],
    [
      'Enfermedades de la piel',
      healthAnswerText(h.skinConditions, h.skinConditionsDetail),
    ],
  ];
  if (h.additionalNotes?.trim()) {
    userMedicalRows.push(['Obs', cleanPdfText(h.additionalNotes)]);
  }

  drawPersonAndMedicalBox(
    'DATOS IDENTIFICATIVOS DE LA PERSONA USUARIA',
    '',
    [
      ['Nombre', dottedOrValue(userFirstName, 36)],
      ['Apellidos', dottedOrValue(userLastName, 34)],
      [
        'Fecha de nacimiento',
        c.birthDate ? formatDateEs(c.birthDate) : dottedOrValue('', 26),
      ],
      ['DNI', dottedOrValue(c.documentNumber, 38)],
      ['Dirección', dottedOrValue(c.fiscalAddress, 33)],
      ['Teléfono', dottedOrValue(c.phone, 34)],
      ['Correo electrónico', dottedOrValue(c.email, 26)],
      ['Población', dottedOrValue(c.city, 33)],
    ],
    userMedicalRows
  );

  // 5. Box 4: Representante Legal (autorización a menores) + Historial Médico
  const g = session.isMinor ? session.guardianData : undefined;
  const gParts = (g?.fullName || '').trim().split(' ');
  const gFirst = g ? g.firstName || gParts[0] || '' : '';
  const gLast = g ? g.lastName || gParts.slice(1).join(' ') || '' : '';

  drawPersonAndMedicalBox(
    'DATOS IDENTIFICATIVOS DEL REPRESENTANTE LEGAL',
    '(autorización a menores)',
    [
      ['Nombre', dottedOrValue(gFirst, 36)],
      ['Apellidos', dottedOrValue(gLast, 34)],
      [
        'Fecha de nacimiento',
        g?.birthDate ? formatDateEs(g.birthDate) : dottedOrValue('', 26),
      ],
      ['DNI', dottedOrValue(g?.documentNumber, 38)],
      ['Dirección', dottedOrValue(g?.address, 33)],
      ['Teléfono', dottedOrValue(g?.phone, 34)],
      ['Correo electrónico', dottedOrValue(g?.email, 26)],
      ['Población', dottedOrValue(g?.city, 33)],
    ],
    [
      ['Tensión alta', dottedOrValue('', 32)],
      ['Problemas cardíacos', dottedOrValue('', 25)],
      ['Epilepsia', dottedOrValue('', 35)],
      ['Alergias', dottedOrValue('', 36)],
      ['VHS', dottedOrValue('', 39)],
      ['Hepatitis', dottedOrValue('', 35)],
      ['Enfermedades de la piel (indica cuál)', dottedOrValue('', 12)],
    ]
  );

  // 6. Box 5: DENOMINACIÓN GENERICA DE LA TECNICA CORRESPONDIENTE QUE SE VA A APLICAR
  const box5H = 70;
  page.drawRectangle({
    x: marginX,
    y: y - box5H,
    width: contentWidth,
    height: box5H,
    color: headerFill,
    borderColor: borderGray,
    borderWidth: 0.8,
  });
  page.drawText(
    'DENOMINACIÓN GENERICA DE LA TECNICA CORRESPONDIENTE QUE SE VA A APLICAR',
    {
      x: marginX + 6,
      y: y - 11,
      size: 7.6,
      font: fontBold,
      color: black,
    }
  );
  page.drawText(
    'Este documento es suscrito para que la persona usuaria, o quien represente a la misma, preste su consentimiento para ser',
    {
      x: marginX + 6,
      y: y - 21,
      size: 7.3,
      font,
      color: black,
    }
  );
  page.drawText(
    'sometida a la siguiente técnica de decoración corporal: Tattoo',
    {
      x: marginX + 6,
      y: y - 30,
      size: 7.3,
      font,
      color: black,
    }
  );
  page.drawText('APLICACION', {
    x: marginX + 6,
    y: y - 40,
    size: 7.5,
    font: fontBold,
    color: black,
  });
  page.drawText('Técnica: Tattoo', {
    x: marginX + 6,
    y: y - 49,
    size: 7.5,
    font: fontBold,
    color: black,
  });
  page.drawText(
    cleanPdfText(
      `Localización anatómica: ${session.bodyArea || '..........................................'}`
    ),
    {
      x: marginX + 6,
      y: y - 58,
      size: 7.5,
      font,
      color: black,
    }
  );
  page.drawText(
    'Tintas: Pigmentos autorizados por la Agencia Española de Medicamentos y Productos Sanitarios.',
    {
      x: marginX + 6,
      y: y - 66.5,
      size: 7.3,
      font,
      color: black,
    }
  );
  y -= box5H + 6;

  // 7. Box 6: CONSENTIMIENTO INFORMADO, LUGAR, FECHA Y FIRMA
  const box6H = 148;
  page.drawRectangle({
    x: marginX,
    y: y - box6H,
    width: contentWidth,
    height: box6H,
    color: headerFill,
    borderColor: borderGray,
    borderWidth: 0.8,
  });
  page.drawText('CONSENTIMIENTO INFORMADO, LUGAR, FECHA Y FIRMA', {
    x: marginX + 6,
    y: y - 11,
    size: 7.8,
    font: fontBold,
    color: black,
  });

  const decl1 = cleanPdfText(
    `Yo, D/DÑA ${c.fullName} manifiesto que he sido informado/a sobre la técnica de decoración corporal denominada Tattoo, estando conforme con la aplicación de la técnica a realizar.`
  );
  const decl2 =
    'Manifiesto que he comprendido la información recibida y que he aclarado mis dudas. Por ello, he tomado libremente la decisión de AUTORIZAR LA APLICACION DE LA CITADA TECNICA.';

  let dy = y - 21;
  for (const line of wrapText(decl1, font, 7.3, contentWidth - 12)) {
    page.drawText(line, { x: marginX + 6, y: dy, size: 7.3, font, color: black });
    dy -= 9.5;
  }
  for (const line of wrapText(decl2, font, 7.3, contentWidth - 12)) {
    page.drawText(line, { x: marginX + 6, y: dy, size: 7.3, font, color: black });
    dy -= 9.5;
  }

  // Signatures layout matching official BOJA box
  const sigLabelY = y - 64;
  page.drawText('Firma de el/la persona', {
    x: marginX + 6,
    y: sigLabelY,
    size: 7.5,
    font,
    color: black,
  });

  const clientSig = await embedDataUrlImage(
    pdfDoc,
    session.clientSignatureDataUrl
  );
  if (clientSig) {
    const dims = clientSig.scaleToFit(140, 38);
    page.drawImage(clientSig, {
      x: marginX + 100,
      y: sigLabelY - dims.height + 10,
      width: dims.width,
      height: dims.height,
    });
  }

  page.drawText('Firma Representante legal', {
    x: marginX + 6,
    y: sigLabelY - 38,
    size: 7.5,
    font,
    color: black,
  });

  if (session.isMinor && session.guardianSignatureDataUrl) {
    const guardSig = await embedDataUrlImage(
      pdfDoc,
      session.guardianSignatureDataUrl
    );
    if (guardSig) {
      const dims = guardSig.scaleToFit(135, 34);
      page.drawImage(guardSig, {
        x: marginX + 110,
        y: sigLabelY - 38 - dims.height + 12,
        width: dims.width,
        height: dims.height,
      });
    }
  }

  page.drawText('Aplicador/a de la persona usuaria', {
    x: marginX + halfWidth + 40,
    y: sigLabelY,
    size: 7.5,
    font,
    color: black,
  });
  page.drawText('técnica de decoración personal', {
    x: marginX + halfWidth + 48,
    y: sigLabelY - 9,
    size: 7.5,
    font,
    color: black,
  });

  const artistSig = await embedDataUrlImage(
    pdfDoc,
    session.artistSignatureDataUrl || settings.artistSignatureDataUrl
  );
  if (artistSig) {
    const dims = artistSig.scaleToFit(145, 44);
    page.drawImage(artistSig, {
      x: marginX + halfWidth + 46,
      y: sigLabelY - 12 - dims.height,
      width: dims.width,
      height: dims.height,
    });
  }

  page.drawText(
    cleanPdfText(`Lugar: ${settings.studioName || 'Karnana Tattoo'}`),
    {
      x: marginX + 6,
      y: y - box6H + 17,
      size: 7.6,
      font,
      color: black,
    }
  );
  page.drawText(`Fecha: ${formatDateEs(session.dateOnly)}`, {
    x: marginX + 6,
    y: y - box6H + 6,
    size: 7.6,
    font,
    color: black,
  });

  page.drawText(
    cleanPdfText(
      `Derechos de imagen RRSS/portfolio: ${
        session.acceptedImageRights ? 'AUTORIZADO' : 'NO AUTORIZADO'
      }`
    ),
    {
      x: marginX + halfWidth + 40,
      y: y - box6H + 6,
      size: 6.8,
      font,
      color: darkGray,
    }
  );

  y -= box6H + 5;

  // 8. Box 7: PROTECCIÓN DE DATOS
  const box7H = 52;
  page.drawRectangle({
    x: marginX,
    y: y - box7H,
    width: contentWidth,
    height: box7H,
    color: headerFill,
    borderColor: borderGray,
    borderWidth: 0.8,
  });
  page.drawText('PROTECCIÓN DE DATOS', {
    x: marginX + 6,
    y: y - 10,
    size: 7.5,
    font: fontBold,
    color: black,
  });

  let py = y - 19;
  for (const line of wrapText(
    DEFAULT_BOJA_DATA_PROTECTION_FOOTER,
    font,
    6.2,
    contentWidth - 12
  )) {
    if (py < y - box7H + 4) break;
    page.drawText(line, {
      x: marginX + 6,
      y: py,
      size: 6.2,
      font,
      color: black,
    });
    py -= 7.6;
  }

  // Subtle integrity hash line at bottom margin
  const signedDate = new Date(session.signedAt).toLocaleString('es-ES');
  page.drawText(
    cleanPdfText(
      `Ref: ${session.id.slice(0, 8).toUpperCase()} · Firmado digitalmente el ${signedDate} · SHA-256: ${session.consentHash.slice(
        0,
        28
      )}...`
    ),
    {
      x: marginX,
      y: 18,
      size: 6.2,
      font,
      color: darkGray,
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
      (invoice.issuerSnapshot.studioName || 'KARNANA TATTOO').toUpperCase()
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
    x:
      pageWidth -
      marginX -
      fontBold.widthOfTextAtSize(cleanPdfText(numText), 11),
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
        `Factura rectificativa de la factura Nº ${
          invoice.rectifiesFullNumber || '-'
        }`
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

  const colWidth = (contentWidth - 16) / 2;
  const boxHeight = 104;

  const drawPartyBox = (x: number, heading: string, lines: string[]) => {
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
    [cli.fiscalAddress, cli.city].filter(Boolean).join(' · '),
    [cli.phone, cli.email].filter(Boolean).join(' · '),
  ]);

  y -= boxHeight + 28;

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
  drawTotalRow(`IVA (${invoice.vatRate}%):`, formatCurrency(invoice.vatAmount));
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
  page.drawText(cleanPdfText(`Método de pago: ${invoice.paymentMethod}`), {
    x: marginX,
    y,
    size: 9,
    font: fontBold,
    color: colorDark,
  });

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
    cleanPdfText((settings.studioName || 'KARNANA TATTOO').toUpperCase()),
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
      `Usuaria: ${session.clientSnapshot.fullName} · Fecha: ${formatDateEs(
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

  const lines = wrapText(settings.aftercareTemplate, font, 10, contentWidth);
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
        `Contacto: ${[settings.phone, settings.email]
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

/**
 * Replica exacta del documento oficial "10. TRAZABILIDAD — Documento de trazabilidad"
 * Columnas:
 * 1. Fecha
 * 2. Nombre y apellido De la persona usuaria (con teléfono y DNI)
 * 3. Actividad TATUAJE
 * 4. Nombre del aplicador (con firma incrustada)
 * 5. Marca comercial. Lote y color del pigmento
 * 6. Agujas con denominación comercial y lote
 */
export async function generateSanitaryBookPdf(
  rows: TraceabilityRow[],
  settings: StudioSettings,
  fromDate: string,
  toDate: string
): Promise<Blob> {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  // Landscape A4 matching Karnana Tattoo's binder sheet
  const pageWidth = 841.89;
  const pageHeight = 595.28;
  const marginX = 34;
  const contentWidth = pageWidth - marginX * 2; // 773.89

  const colDefs = [
    { width: 72, lines: ['Fecha'] },
    {
      width: 148,
      lines: ['Nombre y apellido', 'De la persona', 'usuaria'],
    },
    { width: 68, lines: ['Actividad', 'TATUAJE'] },
    { width: 130, lines: ['Nombre del', 'aplicador'] },
    {
      width: 173,
      lines: ['Marca comercial.', 'Lote y color del', 'pigmento'],
    },
    {
      width: 182.89,
      lines: ['Agujas con', 'denominación', 'comercial y lote'],
    },
  ];

  const borderCol = rgb(0.62, 0.62, 0.65);
  const headerBg = rgb(0.32, 0.32, 0.34);
  const altRowBg = rgb(0.95, 0.95, 0.96);
  const textDark = rgb(0.1, 0.1, 0.12);

  // Cache embedded signatures by dataUrl to avoid re-embedding per row
  const sigCache = new Map<string, PDFImage | null>();
  const getSigImage = async (dataUrl?: string) => {
    if (!dataUrl) return null;
    if (sigCache.has(dataUrl)) return sigCache.get(dataUrl) ?? null;
    const img = await embedDataUrlImage(pdfDoc, dataUrl);
    sigCache.set(dataUrl, img);
    return img;
  };

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - 34;

  const drawPageHeader = () => {
    const topTitle = '10. TRAZABILIDAD';
    page.drawText(topTitle, {
      x: (pageWidth - fontBold.widthOfTextAtSize(topTitle, 13)) / 2,
      y,
      size: 13,
      font: fontBold,
      color: textDark,
    });
    y -= 20;

    page.drawText('Documento de trazabilidad', {
      x: marginX,
      y,
      size: 10.5,
      font: fontBold,
      color: textDark,
    });

    const metaRight = cleanPdfText(
      `${settings.studioName || 'Karnana Tattoo'} · Periodo: ${formatDateEs(
        fromDate
      )} a ${formatDateEs(toDate)}`
    );
    page.drawText(metaRight, {
      x: pageWidth - marginX - font.widthOfTextAtSize(metaRight, 8.2),
      y,
      size: 8.2,
      font,
      color: rgb(0.38, 0.38, 0.42),
    });
    y -= 10;

    // Dark 6-column table header
    const hdrH = 44;
    page.drawRectangle({
      x: marginX,
      y: y - hdrH,
      width: contentWidth,
      height: hdrH,
      color: headerBg,
      borderColor: borderCol,
      borderWidth: 0.8,
    });

    let cx = marginX;
    for (const col of colDefs) {
      page.drawRectangle({
        x: cx,
        y: y - hdrH,
        width: col.width,
        height: hdrH,
        borderColor: borderCol,
        borderWidth: 0.6,
      });

      const lineCount = col.lines.length;
      const startY =
        y - (hdrH - lineCount * 10) / 2 - 8;
      col.lines.forEach((hl, li) => {
        const tw = fontBold.widthOfTextAtSize(hl, 8.5);
        page.drawText(hl, {
          x: cx + (col.width - tw) / 2,
          y: startY - li * 10.5,
          size: 8.5,
          font: fontBold,
          color: rgb(1, 1, 1),
        });
      });

      cx += col.width;
    }

    y -= hdrH;
  };

  drawPageHeader();

  if (rows.length === 0) {
    page.drawRectangle({
      x: marginX,
      y: y - 36,
      width: contentWidth,
      height: 36,
      borderColor: borderCol,
      borderWidth: 0.7,
    });
    page.drawText(
      'No existen sesiones registradas en el rango de fechas seleccionado.',
      {
        x: marginX + 12,
        y: y - 21,
        size: 9,
        font,
        color: rgb(0.4, 0.4, 0.44),
      }
    );
  } else {
    for (let idx = 0; idx < rows.length; idx++) {
      const row = rows[idx];

      const userTextLines = [
        row.clientFullName,
        row.clientPhone || row.clientDocument,
        row.clientPhone && row.clientDocument ? row.clientDocument : '',
      ].filter(Boolean);

      const inkRaw =
        row.inks.length > 0
          ? row.inks
              .map(
                (i) =>
                  `${i.snapshotBrand} ${i.snapshotModelOrColor}\nLot ${
                    i.snapshotBatchNumber
                  } (${formatDateEs(i.snapshotExpiresAt)})`
              )
              .join('\n')
          : '-';

      const needleRaw =
        row.needles.length > 0
          ? row.needles
              .map(
                (n) =>
                  `${n.snapshotBrand} ${n.snapshotModelOrColor}\n${formatDateEs(
                    n.snapshotExpiresAt
                  )} Lot ${n.snapshotBatchNumber}`
              )
              .join('\n')
          : '-';

      const col2Wrapped = wrapText(
        userTextLines.join('\n'),
        font,
        8,
        colDefs[1].width - 10
      );
      const col5Wrapped = wrapText(inkRaw, font, 7.6, colDefs[4].width - 10);
      const col6Wrapped = wrapText(needleRaw, font, 7.6, colDefs[5].width - 10);

      const maxLines = Math.max(
        col2Wrapped.length,
        col5Wrapped.length,
        col6Wrapped.length,
        3
      );
      const rowH = Math.max(46, maxLines * 10 + 12);

      if (y - rowH < 32) {
        page = pdfDoc.addPage([pageWidth, pageHeight]);
        y = pageHeight - 34;
        drawPageHeader();
      }

      // Row background
      page.drawRectangle({
        x: marginX,
        y: y - rowH,
        width: contentWidth,
        height: rowH,
        color: idx % 2 === 1 ? altRowBg : rgb(1, 1, 1),
        borderColor: borderCol,
        borderWidth: 0.6,
      });

      // Vertical cell borders
      let cx = marginX;
      for (const col of colDefs) {
        page.drawRectangle({
          x: cx,
          y: y - rowH,
          width: col.width,
          height: rowH,
          borderColor: borderCol,
          borderWidth: 0.6,
        });
        cx += col.width;
      }

      // Col 1: Fecha
      let cellX = marginX;
      page.drawText(formatDateEs(row.dateOnly).replace(/\//g, '-'), {
        x: cellX + 6,
        y: y - 15,
        size: 8.2,
        font,
        color: textDark,
      });
      cellX += colDefs[0].width;

      // Col 2: Nombre y apellido De la persona usuaria + Teléfono
      col2Wrapped.forEach((line, li) => {
        page.drawText(line, {
          x: cellX + 5,
          y: y - 13 - li * 10,
          size: 8,
          font: li === 0 ? fontBold : font,
          color: textDark,
        });
      });
      cellX += colDefs[1].width;

      // Col 3: Actividad TATUAJE (X)
      const mark = 'X';
      page.drawText(mark, {
        x:
          cellX +
          (colDefs[2].width - fontBold.widthOfTextAtSize(mark, 11)) / 2,
        y: y - rowH / 2 - 4,
        size: 11,
        font: fontBold,
        color: textDark,
      });
      cellX += colDefs[2].width;

      // Col 4: Nombre del aplicador + Firma incrustada
      const appName = cleanPdfText(
        row.applicatorName || settings.legalName || 'Carmen Sánchez Valdés'
      );
      for (const [li, wl] of wrapText(
        appName,
        font,
        7.5,
        colDefs[3].width - 10
      )
        .slice(0, 2)
        .entries()) {
        page.drawText(wl, {
          x: cellX + 5,
          y: y - 12 - li * 9,
          size: 7.5,
          font,
          color: textDark,
        });
      }

      const sigImg = await getSigImage(
        row.applicatorSignatureDataUrl || settings.artistSignatureDataUrl
      );
      if (sigImg) {
        const dims = sigImg.scaleToFit(colDefs[3].width - 18, 22);
        page.drawImage(sigImg, {
          x: cellX + (colDefs[3].width - dims.width) / 2,
          y: y - rowH + 4,
          width: dims.width,
          height: dims.height,
        });
      }
      cellX += colDefs[3].width;

      // Col 5: Marca comercial. Lote y color del pigmento
      col5Wrapped.forEach((line, li) => {
        page.drawText(line, {
          x: cellX + 5,
          y: y - 13 - li * 9.6,
          size: 7.6,
          font,
          color: textDark,
        });
      });
      cellX += colDefs[4].width;

      // Col 6: Agujas con denominación comercial y lote
      col6Wrapped.forEach((line, li) => {
        page.drawText(line, {
          x: cellX + 5,
          y: y - 13 - li * 9.6,
          size: 7.6,
          font,
          color: textDark,
        });
      });

      y -= rowH;
    }
  }

  const pdfBytes = await pdfDoc.save();
  return new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}
