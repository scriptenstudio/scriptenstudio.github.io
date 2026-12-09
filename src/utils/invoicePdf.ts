import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import {
  LEGAL_CLAUSES,
  ORDER_INPUT_LIMITS,
  RIGHTS_POLICY_POINTS,
  type OrderSummaryCalculation,
  type ScriptMetrics,
} from './serviceBriefEngine';

export interface InvoicePdfPayload {
  invoiceId: string;
  issueDate: string;
  clientName: string;
  companyName: string;
  clientEmail: string;
  vatOrTaxId: string;
  clientSignatureDataUrl: string | null;
  isEstimateOnly?: boolean;
  projectTitle: string;
  deliveryDate: string;
  toneLabel: string;
  formatLabel: string;
  scriptText: string;
  pronunciationNotes: string;
  referenceUrl: string;
  quote: OrderSummaryCalculation;
  metrics: ScriptMetrics;
}

const WINANSI_FALLBACK_MAP: Record<string, string> = {
  '\u2010': '-',
  '\u2011': '-',
  '\u2012': '-',
  '\u2013': '-',
  '\u2014': '-',
  '\u2015': '-',
  '\u2018': "'",
  '\u2019': "'",
  '\u201C': '"',
  '\u201D': '"',
  '\u2022': '*',
  '\u2026': '...',
  '\u00A0': ' ',
  '\u00B7': '·',
  '\u20AC': 'EUR ',
  '\u00A3': 'GBP ',
  '\u2248': '~',
  '\u2192': '->',
  '\u0141': 'L',
  '\u0142': 'l',
  '\u015A': 'S',
  '\u015B': 's',
  '\u015E': 'S',
  '\u015F': 's',
  '\u0160': 'S',
  '\u0161': 's',
  '\u0179': 'Z',
  '\u017A': 'z',
  '\u017B': 'Z',
  '\u017C': 'z',
  '\u017D': 'Z',
  '\u017E': 'z',
  '\u0106': 'C',
  '\u0107': 'c',
  '\u010C': 'C',
  '\u010D': 'c',
  '\u0143': 'N',
  '\u0144': 'n',
  '\u0104': 'A',
  '\u0105': 'a',
  '\u0118': 'E',
  '\u0119': 'e',
  '\u011E': 'G',
  '\u011F': 'g',
  '\u0130': 'I',
  '\u0131': 'i',
};

const EMOJI_AND_INVISIBLE_RE =
  /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2B00}-\u{2BFF}\uFE0E\uFE0F\u200D\u20E3]/gu;

function sanitizePdfText(
  input: string,
  unicodeReady: boolean,
  supportedCodePoints?: Set<number> | null
): string {
  let out = (input || '').replace(/\r\n/g, '\n').replace(/\t/g, '  ');
  out = out.replace(EMOJI_AND_INVISIBLE_RE, '');

  if (unicodeReady && supportedCodePoints) {
    let checked = '';
    let inUnsupportedRun = false;
    for (const ch of out) {
      const cp = ch.codePointAt(0) ?? 0;
      if (ch === '\n' || ch === ' ' || supportedCodePoints.has(cp)) {
        checked += ch;
        inUnsupportedRun = false;
      } else if (WINANSI_FALLBACK_MAP[ch]) {
        checked += WINANSI_FALLBACK_MAP[ch];
        inUnsupportedRun = false;
      } else {
        const folded = ch.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
        if (folded && /^[\x20-\x7E]+$/.test(folded)) {
          checked += folded;
          inUnsupportedRun = false;
        } else if (!inUnsupportedRun) {
          checked += '[non-Latin]';
          inUnsupportedRun = true;
        }
      }
    }
    return checked;
  }

  for (const [k, v] of Object.entries(WINANSI_FALLBACK_MAP)) {
    out = out.split(k).join(v);
  }
  return out.replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '');
}

function safeMeasure(font: PDFFont, text: string, size: number): number {
  try {
    return font.widthOfTextAtSize(text, size);
  } catch {
    return font.widthOfTextAtSize(sanitizePdfText(text, false), size);
  }
}

function truncateToWidth(text: string, maxWidth: number, font: PDFFont, size: number): string {
  if (safeMeasure(font, text, size) <= maxWidth) return text;
  const ellipsis = '…';
  let out = '';
  for (const ch of text) {
    const candidate = out + ch + ellipsis;
    if (safeMeasure(font, candidate, size) > maxWidth) break;
    out += ch;
  }
  return out ? `${out}${ellipsis}` : ellipsis;
}

function wrapText(
  text: string,
  maxWidth: number,
  font: PDFFont,
  size: number,
  unicodeReady: boolean,
  supportedCodePoints?: Set<number> | null
): string[] {
  const safe = sanitizePdfText(text, unicodeReady, supportedCodePoints);
  const paragraphs = safe.split('\n');
  const lines: string[] = [];

  for (const p of paragraphs) {
    const trimmed = p.trim();
    if (!trimmed) {
      if (lines.length > 0 && lines[lines.length - 1] !== '') {
        lines.push('');
      }
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';

    for (const w of words) {
      if (safeMeasure(font, w, size) > maxWidth) {
        if (current) {
          lines.push(current);
          current = '';
        }
        let slice = '';
        for (const ch of w) {
          const next = slice + ch;
          if (safeMeasure(font, next, size) > maxWidth && slice) {
            lines.push(slice);
            slice = ch;
          } else {
            slice = next;
          }
        }
        current = slice;
        continue;
      }

      const candidate = current ? `${current} ${w}` : w;
      if (safeMeasure(font, candidate, size) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = w;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function dataUrlToUint8Array(dataUrl: string | null): Uint8Array | null {
  if (!dataUrl || !dataUrl.startsWith('data:image/png;base64,')) return null;
  try {
    const base64 = dataUrl.slice('data:image/png;base64,'.length);
    const bin = atob(base64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      arr[i] = bin.charCodeAt(i);
    }
    return arr;
  } catch {
    return null;
  }
}

const assetByteCache = new Map<string, Promise<Uint8Array | null>>();

function fetchPublicBytes(path: string): Promise<Uint8Array | null> {
  const cached = assetByteCache.get(path);
  if (cached) return cached;
  const loader = (async (): Promise<Uint8Array | null> => {
    try {
      const res = await fetch(path);
      if (!res.ok) {
        assetByteCache.delete(path);
        return null;
      }
      const buf = await res.arrayBuffer();
      return new Uint8Array(buf);
    } catch {
      assetByteCache.delete(path);
      return null;
    }
  })();
  assetByteCache.set(path, loader);
  return loader;
}

export async function generateStudioInvoicePdf(payload: InvoicePdfPayload): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);

  const [regBytes, semiBytes, boldBytes, logoBytes] = await Promise.all([
    fetchPublicBytes('/fonts/PlusJakartaSans-Regular.ttf'),
    fetchPublicBytes('/fonts/PlusJakartaSans-SemiBold.ttf'),
    fetchPublicBytes('/fonts/PlusJakartaSans-Bold.ttf'),
    fetchPublicBytes('/brand/scripten-s-mark-sm.png'),
  ]);

  let fontReg: PDFFont;
  let fontSemi: PDFFont;
  let fontBold: PDFFont;
  let unicodeReady = false;
  let supportedCodePoints: Set<number> | null = null;

  if (regBytes && semiBytes && boldBytes) {
    try {
      fontReg = await doc.embedFont(regBytes, { subset: true });
      fontSemi = await doc.embedFont(semiBytes, { subset: true });
      fontBold = await doc.embedFont(boldBytes, { subset: true });
      unicodeReady = true;
      supportedCodePoints = new Set(fontReg.getCharacterSet());
    } catch {
      fontReg = await doc.embedFont(StandardFonts.Helvetica);
      fontSemi = await doc.embedFont(StandardFonts.HelveticaBold);
      fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
    }
  } else {
    fontReg = await doc.embedFont(StandardFonts.Helvetica);
    fontSemi = await doc.embedFont(StandardFonts.HelveticaBold);
    fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  }

  const cleanStr = (s: string) => sanitizePdfText(s, unicodeReady, supportedCodePoints);

  doc.setTitle(cleanStr(`Scripten Studio Booking Statement - ${payload.invoiceId}`));
  doc.setAuthor('Vellex — Scripten Studio');
  doc.setSubject(cleanStr(payload.projectTitle.slice(0, ORDER_INPUT_LIMITS.projectTitle)));

  const pageSize: [number, number] = [595.28, 841.89]; // A4 Portrait
  const [width, height] = pageSize;
  const MARGIN_X = 38;
  const RIGHT_EDGE = width - MARGIN_X;
  const CONTENT_W = RIGHT_EDGE - MARGIN_X; // 519.28pt
  const BOTTOM_SAFE = 46;

  const colObsidian = rgb(0.032, 0.032, 0.042);
  const colCharcoal = rgb(0.11, 0.11, 0.13);
  const colCrimson = rgb(0.76, 0.09, 0.10);
  const colCrimsonSoft = rgb(0.988, 0.955, 0.955);
  const colCrimsonBright = rgb(0.96, 0.36, 0.36);
  const colTextDark = rgb(0.10, 0.10, 0.12);
  const colMuted = rgb(0.42, 0.43, 0.47);
  const colRule = rgb(0.86, 0.865, 0.895);
  const colSurface = rgb(0.972, 0.973, 0.98);
  const colAltRow = rgb(0.978, 0.979, 0.984);
  const colGreen = rgb(0.06, 0.50, 0.25);
  const colWhite = rgb(0.975, 0.97, 0.965);

  const pages: PDFPage[] = [];
  let page = doc.addPage(pageSize);
  pages.push(page);

  const drawTextSafe = (
    targetPage: PDFPage,
    txt: string,
    opts: { x: number; y: number; size: number; font: PDFFont; color: ReturnType<typeof rgb> }
  ) => {
    try {
      targetPage.drawText(cleanStr(txt), opts);
    } catch {
      targetPage.drawText(sanitizePdfText(txt, false), opts);
    }
  };

  const drawRightOn = (
    targetPage: PDFPage,
    txt: string,
    xRight: number,
    yPos: number,
    size: number,
    font: PDFFont,
    color: ReturnType<typeof rgb>
  ) => {
    const clean = cleanStr(txt);
    const w = safeMeasure(font, clean, size);
    drawTextSafe(targetPage, clean, { x: xRight - w, y: yPos, size, font, color });
  };

  const addContinuationPage = (sectionLabel = 'PRODUCTION BRIEF & TERMS') => {
    page = doc.addPage(pageSize);
    pages.push(page);
    page.drawRectangle({ x: 0, y: height - 42, width, height: 42, color: colObsidian });
    page.drawRectangle({ x: 0, y: height - 44.5, width, height: 2.5, color: colCrimson });
    drawTextSafe(page, `SCRIPTEN STUDIO  ·  ${sectionLabel}`, {
      x: MARGIN_X,
      y: height - 26,
      size: 8.4,
      font: fontBold,
      color: colWhite,
    });
    drawRightOn(
      page,
      `REF: ${payload.invoiceId}   |   DUE: ${payload.deliveryDate}`,
      RIGHT_EDGE,
      height - 26,
      8.0,
      fontSemi,
      colCrimsonBright
    );
    return height - 64;
  };

  let y = height;

  // 1. EDITORIAL OBSIDIAN MASTHEAD BANNER
  const bannerH = 88;
  page.drawRectangle({ x: 0, y: height - bannerH, width, height: bannerH, color: colObsidian });
  page.drawRectangle({ x: 0, y: height - bannerH - 2.5, width, height: 2.5, color: colCrimson });
  page.drawRectangle({ x: 0, y: height - 2, width, height: 2, color: colCrimson });

  if (logoBytes) {
    try {
      const pngImg = await doc.embedPng(logoBytes);
      page.drawImage(pngImg, { x: MARGIN_X, y: height - 71, width: 34, height: 53 });
    } catch {
      drawTextSafe(page, 'S', {
        x: MARGIN_X + 6,
        y: height - 56,
        size: 30,
        font: fontBold,
        color: colCrimson,
      });
    }
  }

  drawTextSafe(page, 'VELLEX · SCRIPTEN STUDIO', {
    x: MARGIN_X + 46,
    y: height - 38,
    size: 14.5,
    font: fontBold,
    color: colWhite,
  });
  drawTextSafe(page, 'scripten@outlook.be   ·   contra.com/scripten', {
    x: MARGIN_X + 46,
    y: height - 55,
    size: 8.0,
    font: fontReg,
    color: rgb(0.75, 0.75, 0.79),
  });

  drawRightOn(
    page,
    payload.isEstimateOnly ? 'QUOTE ESTIMATE' : 'STUDIO INVOICE',
    RIGHT_EDGE,
    height - 34,
    15.2,
    fontBold,
    colWhite
  );
  drawRightOn(page, `REF: ${payload.invoiceId}`, RIGHT_EDGE, height - 48, 8.2, fontBold, colCrimsonBright);
  drawRightOn(
    page,
    `ISSUED: ${payload.issueDate}  ·  QUOTE VALID 14 DAYS  ·  USD`,
    RIGHT_EDGE,
    height - 59,
    7.0,
    fontReg,
    rgb(0.80, 0.80, 0.84)
  );

  const pillLabel = payload.isEstimateOnly
    ? 'UNCONFIRMED QUOTE · ESTIMATE ONLY'
    : 'ORDER CONFIRMED · PAY VIA CONTRA LINK';
  const pillW = safeMeasure(fontBold, pillLabel, 6.2) + 14;
  page.drawRectangle({
    x: RIGHT_EDGE - pillW,
    y: height - 77,
    width: pillW,
    height: 13.5,
    color: rgb(0.22, 0.04, 0.05),
    borderColor: colCrimson,
    borderWidth: 0.65,
  });
  drawRightOn(page, pillLabel, RIGHT_EDGE - 7, height - 72.5, 6.2, fontBold, colCrimsonBright);

  y = height - bannerH - 14;

  // 2. 2-COLUMN CLIENT & COMMISSION SPECIFICATION (Guarded & Clamped!)
  const colGap = 14;
  const cardW = (CONTENT_W - colGap) / 2;
  const leftCardX = MARGIN_X;
  const rightCardX = MARGIN_X + cardW + colGap;

  const safeClient =
    cleanStr(payload.clientName).trim().slice(0, ORDER_INPUT_LIMITS.clientName) ||
    (payload.isEstimateOnly ? 'Prospective Client' : 'Client Account Holder');
  const safeCompany = cleanStr(payload.companyName).trim().slice(0, ORDER_INPUT_LIMITS.companyName);
  const safeVat = cleanStr(payload.vatOrTaxId).trim().slice(0, ORDER_INPUT_LIMITS.vatOrTaxId);
  const safeProject = cleanStr(payload.projectTitle).trim().slice(0, ORDER_INPUT_LIMITS.projectTitle) || 'Voiceover Session';
  const safeEmail =
    cleanStr(payload.clientEmail).trim().slice(0, ORDER_INPUT_LIMITS.clientEmail) ||
    (payload.isEstimateOnly ? 'Pending final booking' : '');

  const leftRows: { text: string; bold?: boolean; color?: ReturnType<typeof rgb> }[] = [
    { text: safeClient, bold: true },
    { text: safeCompany ? `Company: ${safeCompany}` : 'Client Type: Independent / Individual' },
    { text: `Billing Email: ${safeEmail}` },
    { text: safeVat ? `VAT / Tax ID: ${safeVat}` : 'Settlement: Contra Escrow Payment Link' },
  ];

  const isExpress =
    payload.quote.rushEligible &&
    payload.quote.addonsSelected.some((a) => a.label.includes('Priority Rush'));
  const turnaroundShort = isExpress ? '24h Priority Rush' : payload.quote.standardTurnaroundLabel;
  const dueDisplay = payload.deliveryDate.trim() || turnaroundShort;
  const displayBilledWords = Math.max(payload.quote.billedWords, payload.quote.includedWordsAllowance);

  const rightRows: { text: string; bold?: boolean; color?: ReturnType<typeof rgb> }[] = [
    { text: `Project: ${safeProject}`, bold: true },
    {
      text: `Scope: ${payload.quote.category.label}${
        payload.quote.audienceTier
          ? ` (${payload.quote.audienceTier.label.split('—')[0].trim()})`
          : ''
      } · Up to ${displayBilledWords} words${
        payload.quote.category.id === 'festivals'
          ? ` (${payload.quote.festivalTrackCount} tracks)`
          : ''
      }`,
    },
    { text: `Accent & Tone: Rounded Deep English · ${payload.toneLabel}` },
    { text: `Format: ${payload.formatLabel}` },
    { text: `Due: ${dueDisplay}${payload.deliveryDate.trim() ? ` · ${turnaroundShort}` : ''}`, bold: true, color: colCrimson },
  ];

  const buildWrappedCardLines = (rows: typeof leftRows, textWidth: number) => {
    const out: { text: string; bold: boolean; color: ReturnType<typeof rgb> }[] = [];
    for (const r of rows) {
      const f = r.bold ? fontBold : fontReg;
      const wrapped = wrapText(r.text, textWidth, f, 7.6, unicodeReady, supportedCodePoints).slice(0, 6);
      for (const ln of wrapped) {
        if (ln) out.push({ text: ln, bold: Boolean(r.bold), color: r.color ?? colTextDark });
      }
    }
    return out;
  };

  const leftWrapped = buildWrappedCardLines(leftRows, cardW - 22);
  const rightWrapped = buildWrappedCardLines(rightRows, cardW - 22);
  const cardsH = 20 + Math.max(leftWrapped.length, rightWrapped.length) * 10.2 + 8;

  if (y - cardsH < BOTTOM_SAFE + 20) {
    y = addContinuationPage('CLIENT & COMMISSION DETAILS');
  }

  page.drawRectangle({ x: leftCardX, y: y - cardsH, width: cardW, height: cardsH, color: colSurface });
  page.drawRectangle({ x: leftCardX, y: y - cardsH, width: 2.2, height: cardsH, color: colCrimson });
  drawTextSafe(page, 'CLIENT DETAILS', {
    x: leftCardX + 11,
    y: y - 12.5,
    size: 6.9,
    font: fontBold,
    color: colCrimson,
  });
  leftWrapped.forEach((ln, i) => {
    drawTextSafe(page, ln.text, {
      x: leftCardX + 11,
      y: y - 24 - i * 10.2,
      size: 7.6,
      font: ln.bold ? fontBold : fontReg,
      color: ln.color,
    });
  });

  page.drawRectangle({ x: rightCardX, y: y - cardsH, width: cardW, height: cardsH, color: colSurface });
  page.drawRectangle({ x: rightCardX, y: y - cardsH, width: 2.2, height: cardsH, color: colObsidian });
  drawTextSafe(page, 'SESSION SPECIFICATION', {
    x: rightCardX + 11,
    y: y - 12.5,
    size: 6.9,
    font: fontBold,
    color: colCrimson,
  });
  rightWrapped.forEach((ln, i) => {
    drawTextSafe(page, ln.text, {
      x: rightCardX + 11,
      y: y - 24 - i * 10.2,
      size: 7.6,
      font: ln.bold ? fontBold : fontReg,
      color: ln.color,
    });
  });

  y -= cardsH + 10;

  // 3. ITEMIZED LEDGER TABLE
  const drawTableHeader = (topY: number) => {
    page.drawRectangle({ x: MARGIN_X, y: topY - 18, width: CONTENT_W, height: 18, color: colObsidian });
    drawTextSafe(page, 'ITEM / LICENSING DESCRIPTION', {
      x: MARGIN_X + 10,
      y: topY - 12,
      size: 7.1,
      font: fontBold,
      color: colWhite,
    });
    drawRightOn(page, 'AMOUNT (USD)', RIGHT_EDGE - 10, topY - 12, 7.1, fontBold, colWhite);
    return topY - 18;
  };

  if (y - 54 < BOTTOM_SAFE) {
    y = addContinuationPage('ITEMIZED FEE SCHEDULE');
  }
  y = drawTableHeader(y);

  const labelMaxW = CONTENT_W - 106;
  for (let idx = 0; idx < payload.quote.lineItems.length; idx++) {
    const item = payload.quote.lineItems[idx];
    const titleLines = wrapText(item.label, labelMaxW, fontSemi, 7.9, unicodeReady, supportedCodePoints);
    const detailLines = wrapText(item.detail, labelMaxW, fontReg, 6.7, unicodeReady, supportedCodePoints);
    const rowH = Math.max(21, 5.5 + titleLines.length * 9.0 + detailLines.length * 7.5 + 3.5);

    if (y - rowH < BOTTOM_SAFE + 16) {
      y = addContinuationPage('ITEMIZED FEE SCHEDULE');
      y = drawTableHeader(y);
    }

    if (idx % 2 === 1) {
      page.drawRectangle({ x: MARGIN_X, y: y - rowH, width: CONTENT_W, height: rowH, color: colAltRow });
    }
    page.drawLine({
      start: { x: MARGIN_X, y: y - rowH },
      end: { x: RIGHT_EDGE, y: y - rowH },
      thickness: 0.45,
      color: colRule,
    });

    let ty = y - 9.5;
    for (const tl of titleLines) {
      drawTextSafe(page, tl, { x: MARGIN_X + 10, y: ty, size: 7.9, font: fontSemi, color: colTextDark });
      ty -= 9.0;
    }
    for (const dl of detailLines) {
      drawTextSafe(page, dl, { x: MARGIN_X + 10, y: ty, size: 6.7, font: fontReg, color: colMuted });
      ty -= 7.5;
    }

    const amtLabel = item.includedTag ? item.includedTag : `$${item.amountUsd.toFixed(2)}`;
    drawRightOn(
      page,
      amtLabel,
      RIGHT_EDGE - 10,
      y - 11,
      8.1,
      fontBold,
      item.includedTag ? colGreen : colTextDark
    );

    y -= rowH;
  }

  y -= 9;

  // 4. FINANCIAL TOTALS + CONTRA WORKFLOW
  const contraSteps = [
    `1. Studio Confirmation: Brief (${payload.invoiceId}) & script timing confirmed for ${dueDisplay}.`,
    `2. Contra Payment Link: A secure checkout link from scripten@outlook.be is emailed to ${safeEmail} (Card, SEPA, or ACH).`,
    `3. Single-Invoice Settlement: Net Studio Total ($${payload.quote.studioTotalUsd.toFixed(2)} USD) is settled via Contra; checkout fees calculate automatically at payment and Contra issues your official Paid receipt.`,
  ];
  const wrappedContra: string[] = [];
  for (const s of contraSteps) {
    wrappedContra.push(...wrapText(s, CONTENT_W - 22, fontReg, 7.0, unicodeReady, supportedCodePoints));
  }
  const contraBoxH = 18 + wrappedContra.length * 8.8 + 5;

  const wrappedRightsLines: string[] = [];
  for (const pt of RIGHTS_POLICY_POINTS) {
    wrappedRightsLines.push(...wrapText(`• ${pt}`, 230, fontReg, 6.6, unicodeReady, supportedCodePoints));
  }
  const ledgerH = Math.max(58, 22 + wrappedRightsLines.length * 9.0 + 4);

  if (y - (ledgerH + 8 + contraBoxH + 10) < BOTTOM_SAFE) {
    y = addContinuationPage('TOTALS & SETTLEMENT');
  }

  const leftPolicyW = 246;
  const totalBoxX = MARGIN_X + leftPolicyW + 12;
  const totalBoxW = RIGHT_EDGE - totalBoxX;

  page.drawRectangle({ x: MARGIN_X, y: y - ledgerH, width: leftPolicyW, height: ledgerH, color: colSurface });
  page.drawRectangle({ x: MARGIN_X, y: y - ledgerH, width: 2.2, height: ledgerH, color: colRule });
  drawTextSafe(page, 'RIGHTS OWNERSHIP & BILLING POLICY', {
    x: MARGIN_X + 10,
    y: y - 12,
    size: 6.7,
    font: fontBold,
    color: colCrimson,
  });
  wrappedRightsLines.forEach((pb, i) => {
    drawTextSafe(page, pb, {
      x: MARGIN_X + 10,
      y: y - 23 - i * 8.9,
      size: 6.6,
      font: fontReg,
      color: colTextDark,
    });
  });

  // Obsidian Studio Net Total Box
  page.drawRectangle({ x: totalBoxX, y: y - 34, width: totalBoxW, height: 34, color: colObsidian });
  drawTextSafe(page, 'STUDIO NET TOTAL', {
    x: totalBoxX + 11,
    y: y - 14,
    size: 7.8,
    font: fontBold,
    color: colWhite,
  });
  drawTextSafe(page, 'Payable to Vellex · Scripten Studio', {
    x: totalBoxX + 11,
    y: y - 24.5,
    size: 6.3,
    font: fontReg,
    color: rgb(0.75, 0.75, 0.78),
  });
  drawRightOn(
    page,
    `$${payload.quote.studioTotalUsd.toFixed(2)} USD`,
    RIGHT_EDGE - 11,
    y - 20.5,
    12.8,
    fontBold,
    colGreen
  );

  // Slim Neutral Contra Note Strip attached cleanly below Net Total
  page.drawRectangle({
    x: totalBoxX,
    y: y - ledgerH,
    width: totalBoxW,
    height: ledgerH - 34,
    color: colSurface,
    borderColor: colRule,
    borderWidth: 0.65,
  });
  drawTextSafe(
    page,
    'Contra Checkout Fees (Card / SEPA / ACH):',
    {
      x: totalBoxX + 10,
      y: y - 44,
      size: 6.5,
      font: fontSemi,
      color: colCharcoal,
    }
  );
  drawTextSafe(
    page,
    'Calculated automatically by Contra at payment.',
    {
      x: totalBoxX + 10,
      y: y - Math.min(ledgerH - 6, 52),
      size: 6.5,
      font: fontReg,
      color: colMuted,
    }
  );

  y -= ledgerH + 8;

  if (y - contraBoxH < BOTTOM_SAFE) {
    y = addContinuationPage('SETTLEMENT WORKFLOW');
  }
  page.drawRectangle({
    x: MARGIN_X,
    y: y - contraBoxH,
    width: CONTENT_W,
    height: contraBoxH,
    color: colCrimsonSoft,
    borderColor: colCrimson,
    borderWidth: 0.7,
  });
  drawTextSafe(page, 'SETTLEMENT & CONTRA ESCROW WORKFLOW', {
    x: MARGIN_X + 11,
    y: y - 11.5,
    size: 7.0,
    font: fontBold,
    color: colCrimson,
  });
  let cy = y - 21.5;
  for (const cl of wrappedContra) {
    drawTextSafe(page, cl, { x: MARGIN_X + 11, y: cy, size: 7.0, font: fontReg, color: colTextDark });
    cy -= 8.8;
  }

  y -= contraBoxH + 12;

  // 5. SYNCHRONIZED LEGAL CLAUSES & FULL PRODUCTION BRIEF
  const wrappedLegalLines: string[] = [];
  for (const lc of LEGAL_CLAUSES) {
    wrappedLegalLines.push(...wrapText(lc, CONTENT_W - 14, fontReg, 6.8, unicodeReady, supportedCodePoints));
  }

  const briefItems: string[] = [];
  const clippedNotes = payload.pronunciationNotes.trim().slice(0, ORDER_INPUT_LIMITS.pronunciationNotes);
  if (clippedNotes) {
    briefItems.push(`Direction & Pronunciations: ${clippedNotes}`);
  } else if (payload.metrics.pronunciationNotes.length > 0) {
    briefItems.push(`Key Script Terms / Cues: ${payload.metrics.pronunciationNotes.join(', ')}`);
  }
  if (payload.referenceUrl.trim()) {
    briefItems.push(`Reference Link: ${payload.referenceUrl.trim().slice(0, ORDER_INPUT_LIMITS.referenceUrl)}`);
  }
  if (payload.scriptText.trim()) {
    const cleanScript = payload.scriptText.trim().replace(/\r\n/g, '\n');
    const clippedScript = cleanScript.slice(0, ORDER_INPUT_LIMITS.pdfScriptMax);
    briefItems.push(
      `Script (${payload.metrics.wordCount} words · Est. ${payload.metrics.estimatedDurationLabel}):\n${clippedScript}${
        cleanScript.length > ORDER_INPUT_LIMITS.pdfScriptMax ? ' [...]' : ''
      }`
    );
  }
  if (briefItems.length === 0) {
    briefItems.push('Final script to be shared via email or Contra workspace.');
  }

  const wrappedBriefLines: string[] = [];
  for (const b of briefItems) {
    wrappedBriefLines.push(...wrapText(`• ${b}`, CONTENT_W - 14, fontReg, 7.1, unicodeReady, supportedCodePoints));
  }

  if (y < BOTTOM_SAFE + 48) {
    y = addContinuationPage('PRODUCTION POLICY & TERMS');
  }

  drawTextSafe(page, 'PRODUCTION POLICY, PICKUPS & RE-RECORDS', {
    x: MARGIN_X,
    y: y - 2,
    size: 7.0,
    font: fontBold,
    color: colCrimson,
  });
  y -= 12;

  for (const ln of wrappedLegalLines) {
    if (!ln) {
      y -= 4.5;
      continue;
    }
    if (y < BOTTOM_SAFE + 14) {
      y = addContinuationPage('PRODUCTION POLICY (CONTINUED)');
      drawTextSafe(page, 'PRODUCTION POLICY (CONTINUED)', {
        x: MARGIN_X,
        y,
        size: 7.0,
        font: fontBold,
        color: colCrimson,
      });
      y -= 12;
    }
    drawTextSafe(page, ln, { x: MARGIN_X + 4, y, size: 6.8, font: fontReg, color: colTextDark });
    y -= 8.6;
  }

  y -= 8;

  if (y < BOTTOM_SAFE + 42) {
    y = addContinuationPage('PRODUCTION BRIEF & SCRIPT');
  }
  drawTextSafe(page, 'PRODUCTION BRIEF & FULL SCRIPT', {
    x: MARGIN_X,
    y: y - 2,
    size: 7.0,
    font: fontBold,
    color: colCrimson,
  });
  y -= 12;

  for (const ln of wrappedBriefLines) {
    if (!ln) {
      y -= 4.5;
      continue;
    }
    if (y < BOTTOM_SAFE + 14) {
      y = addContinuationPage('PRODUCTION BRIEF & SCRIPT (CONTINUED)');
      drawTextSafe(page, 'PRODUCTION BRIEF (CONTINUED)', {
        x: MARGIN_X,
        y,
        size: 7.0,
        font: fontBold,
        color: colCrimson,
      });
      y -= 12;
    }
    drawTextSafe(page, ln, { x: MARGIN_X + 4, y, size: 7.1, font: fontReg, color: colTextDark });
    y -= 9.0;
  }

  // 6. DUAL AUTHORIZATION SIGNATURES (Proportion-Preserved Client PNG + Monochrome Agency Ink)
  const sigBlockNeeded = 86;
  if (y - sigBlockNeeded < BOTTOM_SAFE) {
    y = addContinuationPage('AUTHORIZED SIGNATURES');
  }

  // Keep signatures bottom-anchored on single-page documents, or cleanly spaced on continuation pages (zero 650pt empty gap)
  const sigTopY = pages.length === 1 ? Math.min(y - 10, 128) : y - 22;
  page.drawLine({
    start: { x: MARGIN_X, y: sigTopY },
    end: { x: RIGHT_EDGE, y: sigTopY },
    thickness: 0.6,
    color: colRule,
  });

  const colHalfW = 215;
  const clientSigX = MARGIN_X;
  const agencySigLeftX = RIGHT_EDGE - colHalfW;
  const sigRuleY = sigTopY - 56;

  const clientPngBytes = payload.isEstimateOnly ? null : dataUrlToUint8Array(payload.clientSignatureDataUrl);
  if (clientPngBytes) {
    try {
      const sigImg = await doc.embedPng(clientPngBytes);
      const dims = sigImg.scaleToFit(170, 48);
      page.drawImage(sigImg, {
        x: clientSigX + 4,
        y: sigRuleY + 4,
        width: dims.width,
        height: dims.height,
      });
    } catch {
      drawTextSafe(page, `/s/ ${truncateToWidth(safeClient, 195, fontBold, 13)}`, {
        x: clientSigX + 4,
        y: sigRuleY + 14,
        size: 13,
        font: fontBold,
        color: colObsidian,
      });
    }
  } else {
    drawTextSafe(
      page,
      payload.isEstimateOnly
        ? 'QUOTE ONLY — SIGNATURE PENDING FINAL BOOKING'
        : `/s/ ${truncateToWidth(safeClient, 195, fontSemi, 9.5)} (Digital Acceptance)`,
      {
        x: clientSigX + 4,
        y: sigRuleY + 14,
        size: payload.isEstimateOnly ? 7.8 : 9.5,
        font: fontSemi,
        color: colMuted,
      }
    );
  }

  page.drawLine({
    start: { x: clientSigX, y: sigRuleY },
    end: { x: clientSigX + colHalfW, y: sigRuleY },
    thickness: 0.75,
    color: colTextDark,
  });

  const clientCaption = truncateToWidth(
    `CLIENT ACCEPTANCE  ·  ${safeClient.toUpperCase()}`,
    colHalfW,
    fontBold,
    6.4
  );
  drawTextSafe(page, clientCaption, {
    x: clientSigX,
    y: sigRuleY - 10,
    size: 6.4,
    font: fontBold,
    color: colTextDark,
  });

  drawTextSafe(page, 'STUDIO ACCEPTANCE: PENDING REVIEW', {
    x: agencySigLeftX + 12,
    y: sigRuleY + 26,
    size: 8.2,
    font: fontBold,
    color: colCrimson,
  });
  drawTextSafe(page, 'Valid upon studio brief approval & Contra escrow settlement.', {
    x: agencySigLeftX + 12,
    y: sigRuleY + 13,
    size: 6.7,
    font: fontReg,
    color: colMuted,
  });

  page.drawLine({
    start: { x: agencySigLeftX, y: sigRuleY },
    end: { x: RIGHT_EDGE, y: sigRuleY },
    thickness: 0.75,
    color: colTextDark,
  });
  drawRightOn(
    page,
    'VELLEX  ·  SCRIPTEN STUDIO',
    RIGHT_EDGE,
    sigRuleY - 10,
    6.4,
    fontBold,
    colTextDark
  );

  // 7. FOOTER ACROSS ALL PAGES
  const publicOrigin = (import.meta.env.VITE_SITE_URL || 'https://scripten.pages.dev').replace(/\/+$/, '');
  const totalPages = pages.length;
  pages.forEach((p, idx) => {
    p.drawLine({
      start: { x: MARGIN_X, y: 34 },
      end: { x: RIGHT_EDGE, y: 34 },
      thickness: 0.5,
      color: colRule,
    });
    drawTextSafe(p, `Vellex · Scripten Studio   ·   scripten@outlook.be   ·   ${publicOrigin}`, {
      x: MARGIN_X,
      y: 22,
      size: 6.7,
      font: fontReg,
      color: colMuted,
    });
    drawRightOn(
      p,
      `Page ${idx + 1} of ${totalPages}`,
      RIGHT_EDGE,
      22,
      6.7,
      fontSemi,
      colMuted
    );
  });

  return doc.save();
}
