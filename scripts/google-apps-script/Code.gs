/**
 * Scripten Studio — Hardened Order Logger, Branded HTML Mailer & Authoritative Invoice PDF
 * Security & Deploy Setup in Google Apps Script:
 * 1) Project Settings -> Script Properties -> Add:
 *    - GAS_SHARED_SECRET = <strong random secret matching Cloudflare Pages env GAS_SHARED_SECRET>
 *    - MAKE_WEBHOOK_URL  = <optional Make.com Custom Webhook URL to auto-send client confirmation + PDF directly from scripten@outlook.be>
 * 2) Deploy -> Manage deployments -> Edit active Web App -> Version: "New version" -> Deploy
 *    (Execute as "Me" | Who has access: "Anyone" — keeps your exact /exec URL intact!)
 * 3) Note: On first save/deploy after switching from MailApp to GmailApp, authorize Gmail send scope once.
 */
const STUDIO_NOTIFICATION_EMAIL = 'scripten@outlook.be';
const SEND_CLIENT_RECEIPT_EMAIL = false;
const ORDERS_SHEET_NAME = 'Orders';
const MAX_DAILY_CLIENT_RECEIPTS = 42; // Protects 100/day consumer GmailApp quota
const SITE_ORIGIN_URL = 'https://scripten.pages.dev';
const LOGO_HOSTED_URL = SITE_ORIGIN_URL + '/brand/scripten-s-mark-sm.png';

function sanitizeSheetCell_(val, maxLen) {
  const s = String(val == null ? '' : val)
    .replace(/\0/g, '')
    .trim()
    .slice(0, maxLen || 1000);
  // Prefix leading space rather than bare apostrophe so Google Sheets CSV exports stay inert in Excel
  return /^[=+\-@\t\r]/.test(s) ? ' ' + s : s;
}

function escapeHtml_(val) {
  return String(val == null ? '' : val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatPreWrapHtml_(text) {
  return escapeHtml_(text).replace(/\r\n|\r|\n/g, '<br>');
}

function isValidSingleEmail_(email) {
  const clean = String(email || '').trim();
  if (!clean || clean.length > 160 || /[?&=,#\s;<>()[\]\\]/.test(clean) || /\.\./.test(clean)) {
    return false;
  }
  return /^[A-Za-z0-9.!$%'*+/^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(clean);
}

function isValidHttpUrl_(raw) {
  const clean = String(raw || '').trim();
  return /^https?:\/\/[^\s"'<>]+$/i.test(clean);
}

function isValidPngDataUrl_(raw) {
  const clean = String(raw || '').trim();
  return /^data:image\/png;base64,[A-Za-z0-9+/=]{16,85000}$/.test(clean);
}

function checkRateLimit_() {
  const cache = CacheService.getScriptCache();
  const minuteBucket = Math.floor(Date.now() / 60000);
  const key = 'req_min_' + minuteBucket;
  const count = Number(cache.get(key) || '0') + 1;
  if (count > 20) return false;
  cache.put(key, String(count), 120);
  return true;
}

function canSendClientReceiptToday_() {
  try {
    const cache = CacheService.getScriptCache();
    const dayKey = 'client_receipts_' + new Date().toISOString().slice(0, 10);
    const sentToday = Number(cache.get(dayKey) || '0');
    if (sentToday >= MAX_DAILY_CLIENT_RECEIPTS) return false;
    // Apps Script CacheService max TTL is 21,600 seconds (6 hours)
    cache.put(dayKey, String(sentToday + 1), 21600);
    return true;
  } catch (ignoreCapErr) {
    return true;
  }
}

function getLogoDataUri_() {
  try {
    const cache = CacheService.getScriptCache();
    const cached = cache.get('scripten_logo_datauri_v1');
    if (cached && cached.indexOf('data:image/png;base64,') === 0) return cached;
    const res = UrlFetchApp.fetch(LOGO_HOSTED_URL, { muteHttpExceptions: true });
    if (res.getResponseCode() === 200) {
      const bytes = res.getContent();
      if (bytes && bytes.length < 48000) {
        const uri = 'data:image/png;base64,' + Utilities.base64Encode(bytes);
        cache.put('scripten_logo_datauri_v1', uri, 21600);
        return uri;
      }
    }
  } catch (ignoreLogoErr) {
    // Fallback monogram renders gracefully if fetch skips
  }
  return '';
}

function formatUsd_(amount) {
  const n = Number(amount || 0);
  return Number.isFinite(n) ? '$' + n.toFixed(2) : '$0.00';
}

function getOrCreateOrdersSheet_() {
  let ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    const props = PropertiesService.getScriptProperties();
    const savedId = props.getProperty('ORDERS_SPREADSHEET_ID');
    if (savedId) {
      try {
        ss = SpreadsheetApp.openById(savedId);
      } catch (ignore) {
        ss = null;
      }
    }
    if (!ss) {
      ss = SpreadsheetApp.create('Scripten Orders');
      props.setProperty('ORDERS_SPREADSHEET_ID', ss.getId());
    }
  }
  let sheet = ss.getSheetByName(ORDERS_SHEET_NAME);
  if (!sheet) {
    const first = ss.getSheets()[0];
    if (first && first.getLastRow() === 0 && first.getName() === 'Sheet1') {
      first.setName(ORDERS_SHEET_NAME);
      sheet = first;
    } else {
      sheet = ss.insertSheet(ORDERS_SHEET_NAME);
    }
    sheet.appendRow([
      'Logged At',
      'Invoice ID',
      'Issue Date',
      'Studio Total (USD)',
      'Client Name',
      'Client Email',
      'Company',
      'VAT / Tax ID',
      'Project Title',
      'Category',
      'Audience Scale',
      'Words',
      'Tracks',
      'Turnaround',
      'Target Delivery',
      'Status',
      'Full Brief & Script',
    ]);
    sheet.getRange(1, 1, 1, 17).setFontWeight('bold');
  }
  return sheet;
}

function buildLineItemRowsHtml_(lineItems, darkHeaderText, isDarkTheme) {
  return (lineItems || [])
    .map(function (item, idx) {
      if (isDarkTheme) {
        const bgDark = idx % 2 === 1 ? '#0c090b' : '#080608';
        const rightCellDark = item.includedTag
          ? '<span style="color:#34d399;font-weight:700;font-size:10px;letter-spacing:0.7px;white-space:nowrap;">' +
            escapeHtml_(item.includedTag) +
            '</span>'
          : '<span style="color:#f4f1ee;font-weight:700;font-size:12px;white-space:nowrap;">' +
            formatUsd_(item.amountUsd) +
            '</span>';
        return (
          '<tr bgcolor="' +
          bgDark +
          '" style="background-color:' +
          bgDark +
          ';">' +
          '<td bgcolor="' +
          bgDark +
          '" style="background-color:' +
          bgDark +
          ';padding:10px 12px;border-bottom:1px solid #1f171a;vertical-align:top;">' +
          '<div style="color:#f4f1ee;font-weight:600;font-size:12px;line-height:1.35;">' +
          escapeHtml_(item.label) +
          '</div>' +
          '<div style="color:#9e9494;font-size:10.5px;line-height:1.4;margin-top:2px;">' +
          escapeHtml_(item.detail) +
          '</div>' +
          '</td>' +
          '<td bgcolor="' +
          bgDark +
          '" style="background-color:' +
          bgDark +
          ';padding:10px 12px;border-bottom:1px solid #1f171a;text-align:right;vertical-align:top;">' +
          rightCellDark +
          '</td>' +
          '</tr>'
        );
      }

      const bg = idx % 2 === 1 ? '#fafafc' : '#ffffff';
      const rightCell = item.includedTag
        ? '<span style="color:#0f7a3e;font-weight:700;font-size:10px;letter-spacing:0.6px;white-space:nowrap;">' +
          escapeHtml_(item.includedTag) +
          '</span>'
        : '<span style="color:#141418;font-weight:700;font-size:11.5px;white-space:nowrap;">' +
          formatUsd_(item.amountUsd) +
          '</span>';
      return (
        '<tr style="background-color:' +
        bg +
        ';">' +
        '<td style="padding:8px 10px;border-bottom:1px solid #e6e6ec;vertical-align:top;">' +
        '<div style="color:' +
        (darkHeaderText || '#141418') +
        ';font-weight:600;font-size:11.5px;line-height:1.3;">' +
        escapeHtml_(item.label) +
        '</div>' +
        '<div style="color:#666670;font-size:10px;line-height:1.35;margin-top:2px;">' +
        escapeHtml_(item.detail) +
        '</div>' +
        '</td>' +
        '<td style="padding:8px 10px;border-bottom:1px solid #e6e6ec;text-align:right;vertical-align:top;">' +
        rightCell +
        '</td>' +
        '</tr>'
      );
    })
    .join('');
}

/**
 * Generates an authoritative Studio Invoice PDF matching the site visual PDF
 * strictly from Cloudflare-validated server data, forcing exact print colors.
 */
function buildServerStatementPdf_(params) {
  const logoUri = getLogoDataUri_();
  const logoHtml = logoUri
    ? '<img src="' +
      logoUri +
      '" alt="S" width="32" height="50" style="display:block;width:32px;height:50px;object-fit:contain;" />'
    : '<div style="width:32px;height:46px;line-height:46px;text-align:center;font-size:28px;font-weight:800;color:#e61919;border:1px solid #e61919;">S</div>';

  const sigHtml = isValidPngDataUrl_(params.signatureDataUrl)
    ? '<img src="' +
      params.signatureDataUrl +
      '" alt="Client Signature" style="max-height:38px;max-width:190px;display:block;" />'
    : '<span style="font-style:italic;font-size:12px;color:#4a4a55;">/s/ ' +
      escapeHtml_(params.clientName) +
      '</span>';

  const rowsHtml = buildLineItemRowsHtml_(params.lineItems);
  const notesSectionHtml = params.pronunciationNotes
    ? '<div style="margin-top:4px;font-size:10px;color:#4a4a55;word-break:break-word;overflow-wrap:anywhere;"><strong>Pronunciation &amp; Direction:</strong> ' +
      escapeHtml_(params.pronunciationNotes) +
      '</div>'
    : '';
  const refSectionHtml = isValidHttpUrl_(params.referenceUrl)
    ? '<div style="margin-top:4px;font-size:10px;color:#4a4a55;word-break:break-word;overflow-wrap:anywhere;"><strong>Reference URL:</strong> ' +
      escapeHtml_(params.referenceUrl) +
      '</div>'
    : '';
  const rawScript = String(params.scriptText || '');
  const cleanScript = rawScript.slice(0, 35000);
  const scriptTruncatedNote =
    rawScript.length > 35000
      ? '\n\n[Excerpt truncated cleanly at 35,000 characters for PDF print stability — full script preserved on the booking.]'
      : '';
  const scriptBlockHtml = cleanScript
    ? '<div style="margin-top:6px;padding-top:6px;border-top:1px solid #e4e4ea;font-size:9.8px;line-height:1.45;color:#1e1e24;word-break:break-word;overflow-wrap:anywhere;">' +
      formatPreWrapHtml_(cleanScript + scriptTruncatedNote) +
      '</div>'
    : '<div style="margin-top:6px;font-size:10px;color:#666670;">Final script to be shared via email or Contra workspace.</div>';

  const html =
    '<!doctype html><html><head><meta charset="utf-8"><style>' +
    '@page{size:A4 portrait;margin:12mm 0 12mm 0;}' +
    '@page :first{margin-top:0;}' +
    '*{box-sizing:border-box;-webkit-print-color-adjust:exact !important;print-color-adjust:exact !important;}' +
    'body{margin:0;padding:0;font-family:Helvetica,Arial,sans-serif;color:#18181c;background-color:#ffffff;font-size:10.5px;}' +
    'tr, .avoid-break{page-break-inside:avoid;break-inside:avoid;}' +
    '</style></head><body>' +
    // Top full-bleed Obsidian Banner matching invoicePdf.ts
    '<table width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;border-collapse:collapse;background-color:#09090c;border-top:3px solid #c41414;border-bottom:3px solid #c41414;">' +
    '<tr style="background-color:#09090c;">' +
    '<td style="background-color:#09090c;border:0;padding:18px 28px;vertical-align:middle;width:58%;">' +
    '<table cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;background-color:#09090c;"><tr>' +
    '<td style="background-color:#09090c;border:0;padding-right:12px;vertical-align:middle;">' +
    logoHtml +
    '</td>' +
    '<td style="background-color:#09090c;border:0;vertical-align:middle;">' +
    '<div style="color:#f7f6f5;font-size:15px;font-weight:700;letter-spacing:0.6px;">VELLEX &middot; SCRIPTEN STUDIO</div>' +
    '<div style="color:#b8b4b8;font-size:8.8px;margin-top:4px;">scripten@outlook.be &nbsp;&middot;&nbsp; contra.com/scripten</div>' +
    '</td>' +
    '</tr></table>' +
    '</td>' +
    '<td style="background-color:#09090c;border:0;padding:18px 28px;vertical-align:middle;text-align:right;width:42%;">' +
    '<div style="color:#ffffff;font-size:16px;font-weight:700;letter-spacing:0.5px;">STUDIO INVOICE</div>' +
    '<div style="color:#ff5454;font-size:9.2px;font-weight:700;margin-top:3px;">REF: ' +
    escapeHtml_(params.invoiceId) +
    '</div>' +
    '<div style="color:#ccccd2;font-size:8.2px;margin-top:2px;">ISSUED: ' +
    escapeHtml_(params.issueDate) +
    ' &middot; QUOTE VALID 14 DAYS &middot; USD</div>' +
    '<div style="display:inline-block;margin-top:6px;padding:3px 8px;background-color:#260709;border:1px solid #c41414;color:#ff6e6e;font-size:7.6px;font-weight:700;letter-spacing:0.8px;">ORDER CONFIRMED &middot; PAY VIA CONTRA LINK</div>' +
    '</td>' +
    '</tr>' +
    '</table>' +
    // Main Document Body
    '<div style="padding:18px 28px 22px 28px;">' +
    // 2-Column Client & Session Cards
    '<table width="100%" cellspacing="0" cellpadding="0" style="width:100%;table-layout:fixed;border-collapse:collapse;margin-bottom:14px;" class="avoid-break">' +
    '<tr>' +
    '<td style="width:48.5%;background-color:#f8f8fa;border-left:3px solid #c41414;padding:10px 12px;vertical-align:top;word-break:break-word;overflow-wrap:anywhere;">' +
    '<div style="color:#c41414;font-size:8.2px;font-weight:700;letter-spacing:0.9px;margin-bottom:5px;">CLIENT DETAILS</div>' +
    '<div style="font-size:11px;font-weight:700;color:#141418;word-break:break-word;overflow-wrap:anywhere;">' +
    escapeHtml_(params.clientName) +
    '</div>' +
    '<div style="font-size:9.5px;color:#4a4a55;margin-top:2px;word-break:break-word;overflow-wrap:anywhere;">' +
    (params.company ? 'Company: ' + escapeHtml_(params.company) : 'Independent / Individual Client') +
    '</div>' +
    '<div style="font-size:9.5px;color:#4a4a55;margin-top:2px;word-break:break-word;overflow-wrap:anywhere;">Billing Email: ' +
    escapeHtml_(params.clientEmail) +
    '</div>' +
    '<div style="font-size:9.5px;color:#4a4a55;margin-top:2px;word-break:break-word;overflow-wrap:anywhere;">' +
    (params.vatOrTaxId
      ? 'VAT / Tax ID: ' + escapeHtml_(params.vatOrTaxId)
      : 'Settlement: Contra Escrow Checkout') +
    '</div>' +
    '</td>' +
    '<td style="width:3%;"></td>' +
    '<td style="width:48.5%;background-color:#f8f8fa;border-left:3px solid #c41414;padding:10px 12px;vertical-align:top;word-break:break-word;overflow-wrap:anywhere;">' +
    '<div style="color:#c41414;font-size:8.2px;font-weight:700;letter-spacing:0.9px;margin-bottom:5px;">SESSION SPECIFICATION</div>' +
    '<div style="font-size:11px;font-weight:700;color:#141418;word-break:break-word;overflow-wrap:anywhere;">' +
    escapeHtml_(params.projectTitle) +
    '</div>' +
    '<div style="font-size:9.5px;color:#4a4a55;margin-top:2px;">' +
    escapeHtml_(params.category) +
    ' &middot; Up to ' +
    Number(params.billedWords || 0) +
    ' words' +
    (Number(params.tracks || 1) > 1 ? ' (' + Number(params.tracks) + ' cuts)' : '') +
    '</div>' +
    '<div style="font-size:9.5px;color:#4a4a55;margin-top:2px;">Accent &amp; Tone: Rounded Deep English &middot; ' +
    escapeHtml_(params.tone) +
    '</div>' +
    '<div style="font-size:9.5px;color:#4a4a55;margin-top:2px;">' +
    escapeHtml_(params.format) +
    '</div>' +
    '<div style="font-size:9.8px;font-weight:700;color:#c41414;margin-top:4px;">Due: ' +
    escapeHtml_(params.deliveryDate) +
    ' (' +
    escapeHtml_(params.turnaround) +
    ')</div>' +
    '</td>' +
    '</tr>' +
    '</table>' +
    // Itemized Table
    '<table width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;border:1px solid #e4e4ec;margin-bottom:12px;">' +
    '<thead>' +
    '<tr style="background-color:#09090c;color:#ffffff;">' +
    '<th style="padding:7px 10px;text-align:left;font-size:8.5px;font-weight:700;letter-spacing:0.8px;">ITEM / LICENSING DESCRIPTION</th>' +
    '<th style="padding:7px 10px;text-align:right;font-size:8.5px;font-weight:700;letter-spacing:0.8px;">AMOUNT (USD)</th>' +
    '</tr>' +
    '</thead>' +
    '<tbody>' +
    rowsHtml +
    '</tbody>' +
    '</table>' +
    // Studio Net Total Bar + Checkout Fee Note
    '<table width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;margin-bottom:10px;" class="avoid-break">' +
    '<tr style="background-color:#09090c;">' +
    '<td style="padding:11px 14px;vertical-align:middle;">' +
    '<div style="color:#ffffff;font-size:9.5px;font-weight:700;letter-spacing:1px;">STUDIO NET TOTAL</div>' +
    '<div style="color:#a8a4a6;font-size:8.5px;margin-top:2px;">Payable to Vellex &middot; Scripten Studio (100% net rate)</div>' +
    '</td>' +
    '<td style="padding:11px 14px;text-align:right;vertical-align:middle;">' +
    '<span style="color:#34d399;font-size:17px;font-weight:700;letter-spacing:0.3px;">' +
    formatUsd_(params.totalUsd) +
    ' USD</span>' +
    '</td>' +
    '</tr>' +
    '<tr>' +
    '<td colspan="2" style="padding:6px 12px;background-color:#fafafc;border:1px solid #e4e4ec;color:#4a4a55;font-size:8.6px;">' +
    'Standard processor &amp; Contra checkout fees (Card / SEPA / ACH) calculate automatically at payment.' +
    '</td>' +
    '</tr>' +
    '</table>' +
    // Settlement Workflow Strip
    '<div class="avoid-break" style="background-color:#fdf4f4;border:1px solid #c41414;padding:8px 12px;margin-bottom:12px;word-break:break-word;overflow-wrap:anywhere;">' +
    '<div style="color:#c41414;font-size:8.2px;font-weight:700;letter-spacing:0.8px;margin-bottom:3px;">SETTLEMENT &amp; CONTRA ESCROW WORKFLOW</div>' +
    '<div style="font-size:8.8px;color:#2b1b1b;line-height:1.45;">' +
    '1. Brief &amp; timing confirmed under Ref <strong>' +
    escapeHtml_(params.invoiceId) +
    '</strong>.<br>' +
    '2. Secure Contra checkout link sent to <strong>' +
    escapeHtml_(params.clientEmail) +
    '</strong> (Card, SEPA, or ACH).<br>' +
    '3. Contra issues your official Paid receipt automatically upon checkout.' +
    '</div>' +
    '</div>' +
    // Rights Policy + Script Box
    '<div style="background-color:#f8f8fa;border-left:2.5px solid #09090c;padding:9px 12px;margin-bottom:14px;">' +
    '<div style="color:#141418;font-size:8.4px;font-weight:700;letter-spacing:0.8px;margin-bottom:4px;">BRIEF &amp; SCRIPT METRICS (' +
    Number(params.scriptWordCount || 0) +
    ' WORDS &middot; EST. ' +
    escapeHtml_(params.estDurationLabel || '00:00') +
    ')</div>' +
    notesSectionHtml +
    refSectionHtml +
    scriptBlockHtml +
    '</div>' +
    // Legal Clauses + Dual Monochrome Signatures locked together against mid-row breaks
    '<div class="avoid-break">' +
    '<div style="border-top:1px solid #e4e4ec;padding-top:8px;margin-bottom:14px;font-size:8.2px;color:#585862;line-height:1.42;">' +
    '<strong style="color:#141418;">TERMS &amp; PICKUP POLICY:</strong> Non-refundable once studio recording begins &middot; ' +
    'Includes 2 complimentary pickup rounds within 7 days on original brief &middot; Post-booking script rewrites bill at standard word-count rates &middot; ' +
    'Commercial/Broadcast rights activate upon cleared Contra payment &middot; Client handles any local VAT/withholding obligations &middot; ' +
    'Strictly excluded from AI cloning, synthetic TTS models, or dataset training.' +
    '</div>' +
    '<table width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;margin-top:6px;">' +
    '<tr>' +
    '<td style="width:47%;vertical-align:bottom;">' +
    '<div style="height:40px;padding-bottom:4px;">' +
    sigHtml +
    '</div>' +
    '<div style="border-top:1px solid #141418;padding-top:4px;font-size:8px;font-weight:700;letter-spacing:0.6px;color:#141418;">CLIENT ACCEPTANCE &middot; ' +
    escapeHtml_(String(params.clientName || 'CLIENT').toUpperCase()) +
    '</div>' +
    '</td>' +
    '<td style="width:6%;"></td>' +
    '<td style="width:47%;vertical-align:bottom;text-align:right;">' +
    '<div style="height:40px;padding-bottom:4px;">' +
    '<div style="color:#c41414;font-size:8.8px;font-weight:700;letter-spacing:0.7px;">STUDIO ACCEPTANCE: PENDING REVIEW</div>' +
    '<div style="color:#666670;font-size:8px;margin-top:2px;">Valid upon brief approval &amp; Contra escrow checkout</div>' +
    '</div>' +
    '<div style="border-top:1px solid #141418;padding-top:4px;font-size:8px;font-weight:700;letter-spacing:0.6px;color:#141418;">AUTHORIZED STUDIO SIGNATORY &middot; VELLEX / SCRIPTEN</div>' +
    '</td>' +
    '</tr>' +
    '</table>' +
    '</div>' +
    '</div>' +
    '</body></html>';

  const safeName =
    'Scripten-Studio-Invoice-' + String(params.invoiceId).replace(/[^A-Za-z0-9_-]/g, '') + '.pdf';
  return Utilities.newBlob(html, 'text/html', safeName).getAs('application/pdf').setName(safeName);
}

/**
 * Full-bleed dark Obsidian & Crimson HTML confirmation email matching site identity.
 */
function buildClientEmailHtml_(params) {
  const rowsHtml = buildLineItemRowsHtml_(params.lineItems, null, true);
  return (
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="color-scheme" content="dark light"><meta name="supported-color-schemes" content="dark light">' +
    '<style>a[x-apple-data-detectors],.ii a[href]{color:inherit !important;text-decoration:none !important;}</style>' +
    '</head><body bgcolor="#050506" style="margin:0;padding:0;background-color:#050506;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif;color:#f4f1ee;">' +
    '<table width="100%" bgcolor="#050506" cellspacing="0" cellpadding="0" style="width:100%;background-color:#050506;padding:28px 12px;">' +
    '<tr><td align="center" bgcolor="#050506" style="background-color:#050506;">' +
    '<table width="620" bgcolor="#0a0708" cellspacing="0" cellpadding="0" style="max-width:620px;width:100%;background-color:#0a0708;border:1px solid #3a1216;border-top:3px solid #e61919;border-collapse:collapse;">' +
    // Masthead
    '<tr bgcolor="#060506" style="background-color:#060506;border-bottom:1px solid #2b1316;">' +
    '<td style="padding:18px 24px;">' +
    '<table width="100%" cellspacing="0" cellpadding="0"><tr>' +
    '<td style="vertical-align:middle;">' +
    '<table cellspacing="0" cellpadding="0"><tr>' +
    '<td style="padding-right:12px;vertical-align:middle;">' +
    '<img src="' +
    LOGO_HOSTED_URL +
    '" alt="Vellex" width="28" height="44" style="display:block;border:0;" />' +
    '</td>' +
    '<td bgcolor="#060506" style="background-color:#060506;vertical-align:middle;">' +
    '<div style="color:#f4f1ee;font-size:14.5px;font-weight:700;letter-spacing:0.6px;">VELLEX &middot; SCRIPTEN STUDIO</div>' +
    '<div style="color:#a89e9e;font-size:10px;font-weight:500;letter-spacing:0.4px;margin-top:2px;">' +
    '<a href="mailto:' +
    STUDIO_NOTIFICATION_EMAIL +
    '" style="color:#b8aeac !important;text-decoration:none;">' +
    STUDIO_NOTIFICATION_EMAIL +
    '</a> &nbsp;&middot;&nbsp; <a href="https://contra.com/scripten" style="color:#ff5454 !important;text-decoration:none;">contra.com/scripten</a></div>' +
    '</td>' +
    '</tr></table>' +
    '</td>' +
    '<td bgcolor="#060506" style="background-color:#060506;text-align:right;vertical-align:middle;">' +
    '<span style="display:inline-block;padding:4px 9px;background-color:#1c0507;border:1px solid #c41414;color:#ff6b6b;font-size:10px;font-weight:700;letter-spacing:0.9px;white-space:nowrap;">' +
    escapeHtml_(params.invoiceId) +
    '</span>' +
    '</td>' +
    '</tr></table>' +
    '</td>' +
    '</tr>' +
    // Editorial Welcome Hero matching Website Section Header
    '<tr><td bgcolor="#0a0708" style="background-color:#0a0708;padding:24px 24px 18px 24px;">' +
    '<div style="color:#ff4d4d;font-size:10.5px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;">Order Received</div>' +
    '<h1 style="margin:6px 0 8px 0;font-size:20px;line-height:1.25;color:#f4f1ee;font-weight:700;">Brief received for <span style="color:#ff4d4d;">' +
    escapeHtml_(params.projectTitle) +
    '</span>.</h1>' +
    '<p style="margin:0;font-size:13.5px;line-height:1.6;color:#b8aeac;">Hi ' +
    escapeHtml_(params.clientName) +
    ', thank you for booking Vellex &middot; Scripten Studio. We have received your order &amp; script details and will email your secure Contra checkout link shortly.</p>' +
    '</td></tr>' +
    // Dark Session Summary Total Card
    '<tr><td bgcolor="#0a0708" style="background-color:#0a0708;padding:0 24px 16px 24px;">' +
    '<table width="100%" bgcolor="#050506" cellspacing="0" cellpadding="0" style="background-color:#050506;border:1px solid #3a1216;border-collapse:collapse;">' +
    '<tr>' +
    '<td bgcolor="#050506" style="background-color:#050506;padding:15px 18px;vertical-align:middle;">' +
    '<div style="color:#a89e9e;font-size:10px;font-weight:700;letter-spacing:1.2px;">STUDIO NET TOTAL</div>' +
    '<div style="color:#34d399;font-size:26px;font-weight:700;margin-top:2px;">' +
    formatUsd_(params.totalUsd) +
    ' <span style="font-size:13px;font-weight:600;color:#6ee7b7;">USD</span></div>' +
    '</td>' +
    '<td bgcolor="#050506" style="background-color:#050506;padding:15px 18px;text-align:right;vertical-align:middle;">' +
    '<div style="color:#a89e9e;font-size:10px;font-weight:700;letter-spacing:1px;">TARGET DELIVERY</div>' +
    '<div style="color:#f4f1ee;font-size:14.5px;font-weight:600;margin-top:3px;">' +
    escapeHtml_(params.deliveryDate) +
    '</div>' +
    '<div style="color:#ff4d4d;font-size:11px;font-weight:600;margin-top:2px;">' +
    escapeHtml_(params.turnaround) +
    '</div>' +
    '</td>' +
    '</tr>' +
    '</table>' +
    '</td></tr>' +
    // Dark Session Summary Deliverables (Site Sidebar Vibe)
    '<tr><td bgcolor="#0a0708" style="background-color:#0a0708;padding:0 24px 18px 24px;">' +
    '<table width="100%" bgcolor="#080608" cellspacing="0" cellpadding="0" style="background-color:#080608;border:1px solid #24191b;border-collapse:collapse;">' +
    '<tr><th bgcolor="#12090b" style="background-color:#12090b;padding:8px 12px;text-align:left;color:#ff4d4d;font-size:10px;letter-spacing:1px;border-bottom:1px solid #2e1518;">SESSION SUMMARY</th><th bgcolor="#12090b" style="background-color:#12090b;padding:8px 12px;text-align:right;color:#a89e9e;font-size:10px;letter-spacing:1px;border-bottom:1px solid #2e1518;">RATE</th></tr>' +
    rowsHtml +
    '</table>' +
    '</td></tr>' +
    // Website Confirmation Modal 01 / 02 / 03 Dark Cards
    '<tr><td bgcolor="#0a0708" style="background-color:#0a0708;padding:0 24px 20px 24px;">' +
    '<div style="color:#a89e9e;font-size:10px;font-weight:700;letter-spacing:1.2px;margin-bottom:8px;">NEXT STEPS</div>' +
    '<table width="100%" bgcolor="#0a0708" cellspacing="0" cellpadding="0" style="width:100%;background-color:#0a0708;border-collapse:collapse;">' +
    '<tr><td bgcolor="#0d0b0d" style="background-color:#0d0b0d;border:1px solid #242126;padding:11px 14px;">' +
    '<div style="color:#34d399;font-size:11.5px;font-weight:700;">01 &nbsp;&middot;&nbsp; Script &amp; Timing Check</div>' +
    '<div style="color:#b8aeac;font-size:12px;line-height:1.45;margin-top:3px;">We verify your script cues &amp; availability for ' +
    escapeHtml_(params.deliveryDate) +
    '.</div>' +
    '</td></tr>' +
    '<tr><td height="8" bgcolor="#0a0708" style="background-color:#0a0708;height:8px;line-height:8px;font-size:1px;">&nbsp;</td></tr>' +
    '<tr><td bgcolor="#160608" style="background-color:#160608;border:1px solid #5c181d;padding:11px 14px;">' +
    '<div style="color:#ff5454;font-size:11.5px;font-weight:700;">02 &nbsp;&middot;&nbsp; Contra Checkout Link</div>' +
    '<div style="color:#dfd7d5;font-size:12px;line-height:1.45;margin-top:3px;">We will email your secure Contra payment link ASAP from <a href="mailto:' +
    STUDIO_NOTIFICATION_EMAIL +
    '" style="color:#ffffff !important;font-weight:700;text-decoration:none;">' +
    STUDIO_NOTIFICATION_EMAIL +
    '</a> (Card, SEPA, or ACH). Contra issues your official Paid receipt automatically.</div>' +
    '</td></tr>' +
    '<tr><td height="8" bgcolor="#0a0708" style="background-color:#0a0708;height:8px;line-height:8px;font-size:1px;">&nbsp;</td></tr>' +
    '<tr><td bgcolor="#0d0b0d" style="background-color:#0d0b0d;border:1px solid #242126;padding:11px 14px;">' +
    '<div style="color:#f4f1ee;font-size:11.5px;font-weight:700;">03 &nbsp;&middot;&nbsp; Pure Studio Delivery</div>' +
    '<div style="color:#b8aeac;font-size:12px;line-height:1.45;margin-top:3px;">48kHz / 24-bit WAV + 320kbps MP3 delivered cleanly (2 free pickup rounds included).</div>' +
    '</td></tr>' +
    '</table>' +
    '</td></tr>' +
    // Domain-aligned Crimson CTA + Dark Obsidian Footer
    '<tr><td bgcolor="#0a0708" align="center" style="background-color:#0a0708;padding:0 24px 24px 24px;text-align:center;">' +
    '<table cellspacing="0" cellpadding="0" border="0" bgcolor="#c41414" style="margin:0 auto;background-color:#c41414;border-collapse:collapse;"><tr>' +
    '<td bgcolor="#c41414" align="center" style="background-color:#c41414;padding:12px 26px;border:1px solid #e61919;border-radius:2px;">' +
    '<a href="' +
    SITE_ORIGIN_URL +
    '/#order" style="display:inline-block;color:#ffffff !important;text-decoration:none;font-size:11.5px;font-weight:700;letter-spacing:1.2px;">VISIT SCRIPTEN STUDIO</a>' +
    '</td></tr></table>' +
    '</td></tr>' +
    '<tr bgcolor="#050506" style="background-color:#050506;border-top:1px solid #241517;"><td bgcolor="#050506" style="background-color:#050506;padding:16px 24px;text-align:center;color:#8a8080;font-size:11px;line-height:1.6;">' +
    'Vellex &middot; Scripten Studio &nbsp;&middot;&nbsp; <a href="' +
    SITE_ORIGIN_URL +
    '" style="color:#f4f1ee !important;text-decoration:none;">scripten.pages.dev</a><br>' +
    'Direct Desk: <a href="mailto:' +
    STUDIO_NOTIFICATION_EMAIL +
    '" style="color:#ff4d4d !important;text-decoration:none;">' +
    STUDIO_NOTIFICATION_EMAIL +
    '</a> &nbsp;&middot;&nbsp; <a href="https://contra.com/scripten" style="color:#a89e9e !important;text-decoration:none;">contra.com/scripten</a>' +
    '</td></tr>' +
    '</table>' +
    '</td></tr></table></body></html>'
  );
}

function buildReplyStudioUrl_(params) {
  const items = Array.isArray(params.lineItems)
    ? params.lineItems.slice(0, 8).map(function (it) {
        return [
          String(it.label || '').slice(0, 68),
          String(it.detail || '').slice(0, 84),
          Number(it.amountUsd || 0),
          String(it.includedTag || '').slice(0, 20),
        ];
      })
    : [];
  const compact = {
    id: String(params.invoiceId || '').slice(0, 36),
    n: String(params.clientName || 'Client').slice(0, 60),
    e: String(params.clientEmail || '').slice(0, 100),
    t: String(params.projectTitle || 'Voiceover Session').slice(0, 80),
    fmt: String(params.format || '').slice(0, 50),
    lic: String(params.licensing || '').slice(0, 60),
    w: Number(params.billedWords || 0),
    due: String(params.deliveryDate || '').slice(0, 20),
    ta: String(params.turnaround || '').slice(0, 32),
    tot: Number(params.totalUsd || 0),
    items: items,
  };
  const b64 = Utilities.base64EncodeWebSafe(
    Utilities.newBlob(JSON.stringify(compact), 'application/json').getBytes()
  ).replace(/=+$/, '');
  return SITE_ORIGIN_URL + '/reply/#' + b64;
}

function buildReadyReplyMailto_(params) {
  const safeProj = String(params.projectTitle || 'Voiceover Session').slice(0, 60);
  const safeId = String(params.invoiceId || '').slice(0, 36);
  const subject = 'Session Confirmed & Contra Checkout — ' + safeProj + ' (' + safeId + ')';
  const safeClient = String(params.clientName || 'there').slice(0, 50);
  const safeFormat = String(params.format || '48kHz / 24-bit WAV + 320kbps MP3').slice(0, 50);
  const safeEmail = String(params.clientEmail || '').trim().replace(/[?&=,#\s;<>()[\]\\]/g, '');
  const bodyLines = [
    'Hi ' + safeClient + ',',
    '',
    'Thank you for confirming your voiceover brief for "' + safeProj + '" (Ref: ' + safeId + ').',
    '',
    'Your recording slot is locked for delivery on ' +
      String(params.deliveryDate || '').slice(0, 20) +
      ' (' +
      String(params.turnaround || '').slice(0, 32) +
      ').',
    '',
    'Studio Net Total: ' + formatUsd_(params.totalUsd) + ' USD',
    'Contra Checkout Link: [PASTE CONTRA LINK HERE]',
    '',
    'Once completed on Contra, production starts immediately in ' + safeFormat + ' (2 free pickup rounds included).',
    '',
    'Best regards,',
    'Vellex — Scripten Studio',
    STUDIO_NOTIFICATION_EMAIL + ' | ' + SITE_ORIGIN_URL,
  ];
  const fullMailto =
    'mailto:' +
    safeEmail +
    '?subject=' +
    encodeURIComponent(subject) +
    '&body=' +
    encodeURIComponent(bodyLines.join('\r\n'));
  if (fullMailto.length <= 1850) {
    return fullMailto;
  }
  const shortBody = [
    'Hi ' + safeClient + ',',
    '',
    'Your slot for "' + safeProj + '" (' + safeId + ') is locked — Total: ' + formatUsd_(params.totalUsd) + ' USD.',
    'Contra Checkout Link: [PASTE CONTRA LINK HERE]',
    '',
    'Vellex — Scripten Studio (' + STUDIO_NOTIFICATION_EMAIL + ')',
  ].join('\r\n');
  return (
    'mailto:' +
    safeEmail +
    '?subject=' +
    encodeURIComponent(subject) +
    '&body=' +
    encodeURIComponent(shortBody)
  );
}

/**
 * Clean executive dark Obsidian notification email for Studio Owner (zero raw JSON / white boxes).
 */
function buildStudioNotificationHtml_(params) {
  const rowsHtml = buildLineItemRowsHtml_(params.lineItems, null, true);
  const replyStudioUrl = buildReplyStudioUrl_(params);
  const readyMailtoHref = buildReadyReplyMailto_(params);
  const refBadge = isValidHttpUrl_(params.referenceUrl)
    ? '<a href="' +
      escapeHtml_(params.referenceUrl) +
      '" style="color:#ff6b6b !important;text-decoration:underline;word-break:break-word;overflow-wrap:anywhere;">' +
      escapeHtml_(params.referenceUrl) +
      '</a>'
    : '<span style="color:#8f8889;">None provided</span>';

  return (
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="color-scheme" content="dark light"><meta name="supported-color-schemes" content="dark light">' +
    '<style>a[x-apple-data-detectors],.ii a[href]{color:inherit !important;text-decoration:none !important;}</style>' +
    '</head><body bgcolor="#050506" style="margin:0;padding:0;background-color:#050506;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif;color:#f4f1ee;">' +
    '<table width="100%" bgcolor="#050506" cellspacing="0" cellpadding="0" style="width:100%;background-color:#050506;padding:24px 12px;">' +
    '<tr><td align="center" bgcolor="#050506" style="background-color:#050506;">' +
    '<table width="640" bgcolor="#0a0708" cellspacing="0" cellpadding="0" style="max-width:640px;width:100%;background-color:#0a0708;border:1px solid #3a1216;border-top:3px solid #e61919;border-collapse:collapse;">' +
    // Masthead
    '<tr><td bgcolor="#060506" style="background-color:#060506;padding:18px 24px;border-bottom:1px solid #2b1316;">' +
    '<table width="100%" bgcolor="#060506" cellspacing="0" cellpadding="0" style="width:100%;background-color:#060506;border-collapse:collapse;"><tr>' +
    '<td bgcolor="#060506" style="background-color:#060506;vertical-align:middle;">' +
    '<table bgcolor="#060506" cellspacing="0" cellpadding="0" style="background-color:#060506;border-collapse:collapse;"><tr>' +
    '<td bgcolor="#060506" style="background-color:#060506;padding-right:12px;"><img src="' +
    LOGO_HOSTED_URL +
    '" alt="S" width="26" height="40" style="display:block;border:0;" /></td>' +
    '<td bgcolor="#060506" style="background-color:#060506;"><div style="color:#f4f1ee;font-size:14px;font-weight:700;letter-spacing:0.6px;">NEW VOICE ORDER &middot; ' +
    escapeHtml_(params.invoiceId) +
    '</div><div style="color:#a89e9e;font-size:11px;margin-top:2px;">' +
    escapeHtml_(params.projectTitle) +
    '</div></td>' +
    '</tr></table></td>' +
    '<td bgcolor="#060506" style="background-color:#060506;text-align:right;vertical-align:middle;">' +
    '<div style="color:#34d399;font-size:22px;font-weight:700;">' +
    formatUsd_(params.totalUsd) +
    ' USD</div>' +
    '<div style="color:#ff4d4d;font-size:11px;font-weight:600;">Due ' +
    escapeHtml_(params.deliveryDate) +
    ' &middot; ' +
    escapeHtml_(params.turnaround) +
    '</div>' +
    '</td>' +
    '</tr></table>' +
    '</td></tr>' +
    // Copy-Ready Contra Quick Facts Card
    '<tr><td bgcolor="#0a0708" style="background-color:#0a0708;padding:20px 24px 14px 24px;">' +
    '<div style="color:#ff4d4d;font-size:10px;font-weight:700;letter-spacing:1.2px;margin-bottom:8px;">CONTRA &amp; CLIENT BRIEF SUMMARY</div>' +
    '<table width="100%" bgcolor="#050506" cellspacing="0" cellpadding="0" style="width:100%;background-color:#050506;border:1px solid #26191b;border-collapse:collapse;font-size:12.5px;">' +
    '<tr><td bgcolor="#050506" style="background-color:#050506;padding:8px 12px;border-bottom:1px solid #1e1618;color:#a89e9e;width:32%;">Client</td><td bgcolor="#050506" style="background-color:#050506;padding:8px 12px;border-bottom:1px solid #1e1618;color:#ffffff;font-weight:600;word-break:break-word;overflow-wrap:anywhere;">' +
    escapeHtml_(params.clientName) +
    (params.company ? ' (' + escapeHtml_(params.company) + ')' : ' (Independent)') +
    '</td></tr>' +
    '<tr><td bgcolor="#050506" style="background-color:#050506;padding:8px 12px;border-bottom:1px solid #1e1618;color:#a89e9e;">Email</td><td bgcolor="#050506" style="background-color:#050506;padding:8px 12px;border-bottom:1px solid #1e1618;word-break:break-word;overflow-wrap:anywhere;"><a href="mailto:' +
    escapeHtml_(params.clientEmail) +
    '" style="color:#34d399 !important;text-decoration:none;font-weight:600;">' +
    escapeHtml_(params.clientEmail) +
    '</a></td></tr>' +
    '<tr><td bgcolor="#050506" style="background-color:#050506;padding:8px 12px;border-bottom:1px solid #1e1618;color:#a89e9e;">Category &amp; Tier</td><td bgcolor="#050506" style="background-color:#050506;padding:8px 12px;border-bottom:1px solid #1e1618;color:#f4f1ee;">' +
    escapeHtml_(params.category) +
    (params.audienceSize && params.audienceSize !== 'Standard' ? ' — ' + escapeHtml_(params.audienceSize) : '') +
    '</td></tr>' +
    '<tr><td bgcolor="#050506" style="background-color:#050506;padding:8px 12px;border-bottom:1px solid #1e1618;color:#a89e9e;">Vocal &amp; Format</td><td bgcolor="#050506" style="background-color:#050506;padding:8px 12px;border-bottom:1px solid #1e1618;color:#f4f1ee;">' +
    escapeHtml_(params.tone) +
    ' &middot; ' +
    escapeHtml_(params.format) +
    '</td></tr>' +
    '<tr><td bgcolor="#050506" style="background-color:#050506;padding:8px 12px;border-bottom:1px solid #1e1618;color:#a89e9e;">Volume &amp; Rights</td><td bgcolor="#050506" style="background-color:#050506;padding:8px 12px;border-bottom:1px solid #1e1618;color:#f4f1ee;">' +
    Number(params.billedWords || 0) +
    ' words &middot; ' +
    Number(params.tracks || 1) +
    ' cut(s) &middot; ' +
    escapeHtml_(params.licensing) +
    '</td></tr>' +
    '<tr><td bgcolor="#050506" style="background-color:#050506;padding:8px 12px;color:#a89e9e;">Reference Link</td><td bgcolor="#050506" style="background-color:#050506;padding:8px 12px;word-break:break-word;overflow-wrap:anywhere;">' +
    refBadge +
    '</td></tr>' +
    '</table>' +
    '</td></tr>' +
    // Dark Line Items Card matching site palette
    '<tr><td bgcolor="#0a0708" style="background-color:#0a0708;padding:0 24px 16px 24px;">' +
    '<table width="100%" bgcolor="#080608" cellspacing="0" cellpadding="0" style="width:100%;background-color:#080608;border:1px solid #24191b;border-collapse:collapse;">' +
    '<tr><th bgcolor="#12090b" style="background-color:#12090b;padding:8px 12px;text-align:left;color:#ff4d4d;font-size:10px;letter-spacing:1px;border-bottom:1px solid #2e1518;">BILLABLE ITEM</th><th bgcolor="#12090b" style="background-color:#12090b;padding:8px 12px;text-align:right;color:#a89e9e;font-size:10px;letter-spacing:1px;border-bottom:1px solid #2e1518;">NET USD</th></tr>' +
    rowsHtml +
    '</table>' +
    '</td></tr>' +
    // Bulletproof Table-Cell Action Buttons (padding on td for Classic Outlook desktop compatibility)
    '<tr><td bgcolor="#0a0708" style="background-color:#0a0708;padding:0 24px 18px 24px;">' +
    '<table width="100%" bgcolor="#0a0708" cellspacing="0" cellpadding="0" style="width:100%;background-color:#0a0708;border-collapse:collapse;"><tr>' +
    '<td width="49%" bgcolor="#c41414" style="width:49%;background-color:#c41414;padding:11px 10px;border:1px solid #e61919;border-radius:2px;text-align:center;"><a href="https://contra.com" style="display:block;color:#ffffff !important;text-align:center;text-decoration:none;font-size:11px;font-weight:700;letter-spacing:0.8px;">1. CREATE CONTRA INVOICE (' +
    formatUsd_(params.totalUsd) +
    ')</a></td>' +
    '<td width="2%" bgcolor="#0a0708" style="width:2%;background-color:#0a0708;"></td>' +
    '<td width="49%" bgcolor="#0d231b" style="width:49%;background-color:#0d231b;padding:11px 10px;border:1px solid #34d399;border-radius:2px;text-align:center;"><a href="' +
    escapeHtml_(replyStudioUrl) +
    '" style="display:block;color:#34d399 !important;text-align:center;text-decoration:none;font-size:11px;font-weight:700;letter-spacing:0.8px;">2. WEBSITE REPLY CARD (COPY)</a></td>' +
    '</tr></table>' +
    '<table width="100%" bgcolor="#0a0708" cellspacing="0" cellpadding="0" style="width:100%;background-color:#0a0708;margin-top:8px;border-collapse:collapse;"><tr>' +
    '<td bgcolor="#120d0e" style="background-color:#120d0e;padding:10px 12px;border:1px solid #3c262a;border-radius:2px;text-align:center;"><a href="' +
    escapeHtml_(readyMailtoHref) +
    '" style="display:block;color:#f4f1ee !important;text-align:center;text-decoration:none;font-size:11px;font-weight:700;letter-spacing:0.9px;">OR: AUTO-FILL PLAIN REPLY TO ' +
    escapeHtml_(String(params.clientName || 'CLIENT').toUpperCase()) +
    '</a></td>' +
    '</tr></table>' +
    '</td></tr>' +
    // Booth Script Panel (explicit <br> newlines for Outlook Word parity)
    '<tr><td bgcolor="#0a0708" style="background-color:#0a0708;padding:0 24px 22px 24px;">' +
    '<table width="100%" bgcolor="#050506" cellspacing="0" cellpadding="0" style="width:100%;background-color:#050506;border-left:3px solid #34d399;border-collapse:collapse;"><tr>' +
    '<td bgcolor="#050506" style="background-color:#050506;padding:12px 14px;word-break:break-word;overflow-wrap:anywhere;">' +
    '<div style="color:#34d399;font-size:10px;font-weight:700;letter-spacing:1px;margin-bottom:6px;">RECORDING SCRIPT (' +
    Number(params.scriptWordCount || 0) +
    ' WORDS &middot; EST. ' +
    escapeHtml_(params.estDurationLabel || '00:00') +
    ')</div>' +
    (params.pronunciationNotes
      ? '<div style="color:#ffd480;font-size:11.5px;margin-bottom:8px;word-break:break-word;overflow-wrap:anywhere;"><strong>Notes:</strong> ' +
        escapeHtml_(params.pronunciationNotes) +
        '</div>'
      : '') +
    '<div style="color:#e6e2e0;font-size:12.5px;line-height:1.6;word-break:break-word;overflow-wrap:anywhere;">' +
    formatPreWrapHtml_(String(params.scriptText || 'No script provided — check notes or follow up via email.').slice(0, 35000)) +
    '</div>' +
    '</td></tr></table>' +
    '</td></tr>' +
    '</table>' +
    '</td></tr></table></body></html>'
  );
}

function sendBrandedEmail_(toEmail, subject, plainText, htmlBody, options) {
  const sendOpts = {
    htmlBody: htmlBody,
    replyTo: options.replyTo || STUDIO_NOTIFICATION_EMAIL,
    name: options.name || 'Vellex · Scripten Studio',
    attachments: options.attachments || [],
  };
  try {
    GmailApp.sendEmail(toEmail, subject, plainText, sendOpts);
    return true;
  } catch (gmailErr) {
    MailApp.sendEmail({
      to: toEmail,
      replyTo: sendOpts.replyTo,
      name: sendOpts.name,
      subject: subject,
      body: plainText,
      htmlBody: htmlBody,
      attachments: sendOpts.attachments,
    });
    return true;
  }
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function updateOrderStatus_(sheet, expectedRowIdx, invoiceId, statusText) {
  try {
    const cleanExpected = sanitizeSheetCell_(invoiceId, 40).trim();
    const rawExpected = String(invoiceId || '').trim();
    const lastRow = sheet.getLastRow();
    let verifiedRow = 0;
    if (expectedRowIdx >= 2 && expectedRowIdx <= lastRow) {
      const colVal = String(sheet.getRange(expectedRowIdx, 2).getValue() || '').trim();
      if (colVal === cleanExpected || colVal === rawExpected) {
        verifiedRow = expectedRowIdx;
      }
    }
    if (!verifiedRow && lastRow >= 2) {
      const startRow = Math.max(2, lastRow - 40);
      const colVals = sheet.getRange(startRow, 2, lastRow - startRow + 1, 1).getValues();
      for (let i = colVals.length - 1; i >= 0; i--) {
        const cellVal = String(colVals[i][0] || '').trim();
        if (cellVal === cleanExpected || cellVal === rawExpected) {
          verifiedRow = startRow + i;
          break;
        }
      }
    }
    if (verifiedRow) {
      sheet.getRange(verifiedRow, 16).setValue(statusText);
    }
  } catch (ignoreStatusErr) {
    // Ignore secondary status update errors
  }
}

function doPost(e) {
  try {
    if (!checkRateLimit_()) {
      return jsonOut_({ ok: false, error: 'rate_limit_exceeded' });
    }

    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    if (raw.length > 750000) {
      return jsonOut_({ ok: false, error: 'payload_too_large' });
    }

    const data = JSON.parse(raw);
    const props = PropertiesService.getScriptProperties();
    const expectedSecret = String(props.getProperty('GAS_SHARED_SECRET') || '').trim();
    // Fail-closed strictly: never allow unauthenticated POSTs even if Script Property is cleared
    if (!expectedSecret || typeof data.secret !== 'string' || data.secret !== expectedSecret) {
      return jsonOut_({ ok: false, error: 'unauthorized' });
    }

    const client = data.client || {};
    const project = data.project || {};
    const clientEmail = String(client.email || '').trim();
    if (!isValidSingleEmail_(clientEmail)) {
      return jsonOut_({ ok: false, error: 'invalid_email' });
    }

    const totalUsd = Number(data.studioTotalUsd);
    if (!Number.isFinite(totalUsd) || totalUsd < 120 || totalUsd > 100000) {
      return jsonOut_({ ok: false, error: 'invalid_total' });
    }

    const lineItems = Array.isArray(data.lineItems) ? data.lineItems : [];
    if (lineItems.length > 0) {
      let itemSum = 0;
      for (var li = 0; li < lineItems.length; li++) {
        var amt = Number(lineItems[li] && lineItems[li].amountUsd ? lineItems[li].amountUsd : 0);
        if (!Number.isFinite(amt) || amt < 0 || amt > 100000) {
          return jsonOut_({ ok: false, error: 'invalid_total' });
        }
        itemSum += amt;
      }
      if (Math.abs(itemSum - totalUsd) > 1) {
        return jsonOut_({ ok: false, error: 'invalid_total' });
      }
    }

    const invoiceIdClean = String(data.invoiceId || '').trim().slice(0, 40);
    if (!invoiceIdClean) {
      return jsonOut_({ ok: false, error: 'invalid_invoice_id' });
    }
    const nonceClean = String(data.challengeNonce || '').trim().slice(0, 80);
    const nonceKey = nonceClean ? 'used_nonce_' + nonceClean.replace(/[^A-Za-z0-9_-]/g, '_') : '';
    const invKey = 'used_inv_' + invoiceIdClean.replace(/[^A-Za-z0-9_-]/g, '_');

    const rawBilledWords = Number(project.billedWords);
    const safeBilledWords = Number.isFinite(rawBilledWords)
      ? Math.max(0, Math.min(25000, Math.round(rawBilledWords)))
      : 0;
    const rawScriptWords = Number(project.scriptWordCount);
    const safeScriptWords = Number.isFinite(rawScriptWords)
      ? Math.max(0, Math.min(25000, Math.round(rawScriptWords)))
      : safeBilledWords;
    const rawTracks = Number(project.tracks);
    const safeTracks = Number.isFinite(rawTracks)
      ? Math.max(1, Math.min(20, Math.round(rawTracks)))
      : 1;

    const cleanProjectTitle = String(project.title || 'Project').replace(/[\r\n]/g, ' ').slice(0, 140);
    const cleanClientName = String(client.name || 'Client').replace(/[\r\n]/g, ' ').slice(0, 100);
    const cleanIssueDate = String(data.issueDate || new Date().toISOString().slice(0, 10)).slice(0, 40);

    const orderView = {
      invoiceId: invoiceIdClean,
      issueDate: cleanIssueDate,
      totalUsd: totalUsd,
      clientName: cleanClientName,
      clientEmail: clientEmail,
      company: String(client.company || '').trim(),
      vatOrTaxId: String(client.vatOrTaxId || '').trim(),
      signatureDataUrl: String(client.signatureDataUrl || '').trim(),
      projectTitle: cleanProjectTitle,
      category: String(project.category || '').trim(),
      audienceSize: String(project.audienceSize || 'Standard').trim(),
      tone: String(project.tone || 'Rounded Deep English').trim(),
      format: String(project.format || '48kHz / 24-Bit WAV + MP3').trim().slice(0, 70),
      licensing: String(project.licensing || 'Standard Included').trim().slice(0, 90),
      billedWords: safeBilledWords,
      scriptWordCount: safeScriptWords,
      estDurationLabel: String(project.estDurationLabel || '00:00').trim().slice(0, 20),
      tracks: safeTracks,
      deliveryDate: String(project.deliveryDate || '').trim().slice(0, 24),
      turnaround: String(project.turnaround || '').trim().slice(0, 40),
      pronunciationNotes: String(project.pronunciationNotes || '').trim(),
      referenceUrl: String(project.referenceUrl || '').trim(),
      scriptText: String(project.scriptText || '').trim(),
      lineItems: lineItems,
    };

    let sheet;
    let targetRowIdx = 0;
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(8000)) {
      return jsonOut_({ ok: false, error: 'server_busy' });
    }
    try {
      const reqCache = CacheService.getScriptCache();
      if (invKey && reqCache.get(invKey)) {
        // Idempotent retry: same invoice was already committed; let client Retry Sync recover cleanly
        return jsonOut_({ ok: true, invoiceId: invoiceIdClean, deduplicated: true });
      }
      if (nonceKey && reqCache.get(nonceKey)) {
        return jsonOut_({ ok: false, error: 'duplicate_submission' });
      }

      sheet = getOrCreateOrdersSheet_();
      const lastRow = sheet.getLastRow();
      if (lastRow > 1) {
        const checkStart = Math.max(2, lastRow - 120);
        const recentIds = sheet.getRange(checkStart, 2, lastRow - checkStart + 1, 1).getValues();
        for (var rIdx = 0; rIdx < recentIds.length; rIdx++) {
          if (String(recentIds[rIdx][0] || '').trim() === invoiceIdClean) {
            if (invKey) reqCache.put(invKey, '1', 21600);
            return jsonOut_({ ok: true, invoiceId: invoiceIdClean, deduplicated: true });
          }
        }
      }

      targetRowIdx = lastRow + 1;
      sheet.appendRow([
        new Date().toISOString(),
        sanitizeSheetCell_(invoiceIdClean, 40),
        sanitizeSheetCell_(cleanIssueDate, 40),
        totalUsd,
        sanitizeSheetCell_(cleanClientName, 120),
        sanitizeSheetCell_(clientEmail, 160),
        sanitizeSheetCell_(orderView.company, 140),
        sanitizeSheetCell_(orderView.vatOrTaxId, 64),
        sanitizeSheetCell_(cleanProjectTitle, 140),
        sanitizeSheetCell_(orderView.category, 80),
        sanitizeSheetCell_(orderView.audienceSize, 120),
        orderView.billedWords,
        orderView.tracks,
        sanitizeSheetCell_(orderView.turnaround, 60),
        sanitizeSheetCell_(orderView.deliveryDate, 24),
        'CONFIRMED ORDER · AWAITING CONTRA LINK',
        sanitizeSheetCell_(data.briefText || '', 45000),
      ]);

      // Burn dedup markers strictly after Sheet persistence succeeds
      if (nonceKey) reqCache.put(nonceKey, '1', 21600);
      if (invKey) reqCache.put(invKey, '1', 21600);
    } finally {
      lock.releaseLock();
    }

    const attachments = [];
    try {
      attachments.push(buildServerStatementPdf_(orderView));
    } catch (primaryPdfErr) {
      try {
        const safeName =
          'Scripten-Studio-Invoice-' + invoiceIdClean.replace(/[^A-Za-z0-9_-]/g, '') + '.pdf';
        const minHtml =
          '<html><body style="font-family:Helvetica,Arial,sans-serif;padding:24px;"><h2>Vellex &middot; Scripten Studio Invoice</h2><p>Ref: ' +
          escapeHtml_(invoiceIdClean) +
          '</p><p>Client: ' +
          escapeHtml_(cleanClientName) +
          ' (' +
          escapeHtml_(clientEmail) +
          ')</p><p>Project: ' +
          escapeHtml_(cleanProjectTitle) +
          '</p><p>Studio Net Total: ' +
          formatUsd_(totalUsd) +
          ' USD</p><p>Due: ' +
          escapeHtml_(orderView.deliveryDate) +
          '</p></body></html>';
        attachments.push(Utilities.newBlob(minHtml, 'text/html', safeName).getAs('application/pdf').setName(safeName));
      } catch (ignoreFallbackPdfErr) {
        // Proceed cleanly without corrupt empty attachment
      }
    }

    const studioSubject =
      'New Order · ' + invoiceIdClean + ' (' + formatUsd_(totalUsd) + ' USD) — ' + cleanProjectTitle;
    const studioPlain = [
      'New Voiceover Commission — ' + invoiceIdClean,
      'Project: ' + cleanProjectTitle,
      'Client: ' + cleanClientName + ' <' + clientEmail + '>',
      'Company: ' + (orderView.company || 'Independent Client'),
      'Studio Net Total: ' + formatUsd_(totalUsd) + ' USD',
      'Delivery Due: ' + orderView.deliveryDate + ' (' + orderView.turnaround + ')',
      '',
      String(data.briefText || '').slice(0, 45000),
    ].join('\n');

    let studioMailFailed = false;
    try {
      sendBrandedEmail_(
        STUDIO_NOTIFICATION_EMAIL,
        studioSubject,
        studioPlain,
        buildStudioNotificationHtml_(orderView),
        {
          replyTo: clientEmail,
          name: 'Scripten Studio Orders',
          attachments: attachments,
        }
      );
    } catch (studioMailErr) {
      studioMailFailed = true;
      updateOrderStatus_(sheet, targetRowIdx, invoiceIdClean, 'LOGGED · STUDIO EMAIL ERROR');
    }

    const clientSubject =
      'Order Received: ' + cleanProjectTitle + ' (' + invoiceIdClean + ') — Vellex · Scripten Studio';
    const clientPlain = [
      'Hi ' + cleanClientName + ',',
      '',
      'Thank you for confirming your voiceover brief with Vellex · Scripten Studio (' + invoiceIdClean + ').',
      'Project: ' + cleanProjectTitle,
      'Studio Net Total: ' + formatUsd_(totalUsd) + ' USD',
      'Target Delivery: ' + orderView.deliveryDate + ' (' + orderView.turnaround + ')',
      '',
      'We have received your booking & script details and are reviewing booth availability now — we will email your secure Contra checkout link shortly from ' +
        STUDIO_NOTIFICATION_EMAIL +
        '.',
      '',
      'Vellex · Scripten Studio',
      STUDIO_NOTIFICATION_EMAIL + ' | ' + SITE_ORIGIN_URL,
    ].join('\n');
    const clientHtml = buildClientEmailHtml_(orderView);

    let outlookWebhookDispatched = false;
    const makeWebhookUrl = String(props.getProperty('MAKE_WEBHOOK_URL') || '').trim();
    if (/^https:\/\/[a-z0-9.-]+\//i.test(makeWebhookUrl)) {
      const statusSuffix = studioMailFailed ? ' (STUDIO EMAIL ERROR)' : '';
      try {
        const pdfBlob = attachments.length > 0 ? attachments[0] : null;
        const makePayload = {
          to: clientEmail,
          clientName: cleanClientName,
          invoiceId: invoiceIdClean,
          projectTitle: cleanProjectTitle,
          totalUsd: totalUsd,
          deliveryDate: orderView.deliveryDate,
          turnaround: orderView.turnaround,
          subject: clientSubject,
          htmlBody: clientHtml,
          textBody: clientPlain,
          pdfFileName: pdfBlob
            ? pdfBlob.getName()
            : 'Scripten-Studio-Invoice-' + invoiceIdClean.replace(/[^A-Za-z0-9_-]/g, '') + '.pdf',
          pdfBase64: pdfBlob ? Utilities.base64Encode(pdfBlob.getBytes()) : '',
        };
        const makeRes = UrlFetchApp.fetch(makeWebhookUrl, {
          method: 'post',
          contentType: 'application/json',
          payload: JSON.stringify(makePayload),
          muteHttpExceptions: true,
        });
        const makeCode = makeRes.getResponseCode();
        if (makeCode >= 200 && makeCode < 300) {
          outlookWebhookDispatched = true;
          updateOrderStatus_(
            sheet,
            targetRowIdx,
            invoiceIdClean,
            'CONFIRMED ORDER · OUTLOOK AUTO-RECEIPT SENT' + statusSuffix
          );
        } else {
          updateOrderStatus_(
            sheet,
            targetRowIdx,
            invoiceIdClean,
            'CONFIRMED ORDER · OUTLOOK WEBHOOK HTTP ' + makeCode + statusSuffix
          );
        }
      } catch (makeErr) {
        updateOrderStatus_(
          sheet,
          targetRowIdx,
          invoiceIdClean,
          'CONFIRMED ORDER · OUTLOOK WEBHOOK FAILED' + statusSuffix
        );
      }
    }

    if (!outlookWebhookDispatched && SEND_CLIENT_RECEIPT_EMAIL) {
      try {
        if (MailApp.getRemainingDailyQuota() > 20 && canSendClientReceiptToday_()) {
          sendBrandedEmail_(
            clientEmail,
            clientSubject,
            clientPlain,
            clientHtml,
            {
              replyTo: STUDIO_NOTIFICATION_EMAIL,
              name: 'Vellex · Scripten Studio',
              attachments: attachments,
            }
          );
        }
      } catch (ignoreClientEmailErr) {
        // Never allow client receipt failures to roll back a confirmed order
      }
    }

    return jsonOut_({ ok: true, invoiceId: invoiceIdClean });
  } catch (err) {
    return jsonOut_({ ok: false, error: 'server_error' });
  }
}
