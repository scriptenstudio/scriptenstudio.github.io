/**
 * Scripten Studio — Hardened Order Logger & Signed PDF Mailer (Google Apps Script)
 * Security Setup in Google Apps Script:
 * 1) Project Settings -> Script Properties -> Add:
 *    - GAS_SHARED_SECRET = <strong random secret matching Cloudflare Pages env GAS_SHARED_SECRET>
 * 2) Deploy -> New deployment -> Web App: Execute as "Me" | Who has access: "Anyone"
 * 3) Put the Web App /exec URL into Cloudflare Pages Env Var: GAS_WEBHOOK_URL
 */
const STUDIO_NOTIFICATION_EMAIL = 'scriptenagency@gmail.com';
const SEND_CLIENT_RECEIPT_EMAIL = true;
const ORDERS_SHEET_NAME = 'Orders';
const MAX_DAILY_CLIENT_RECEIPTS = 42; // Protects 100/day consumer MailApp quota

function sanitizeSheetCell_(val, maxLen) {
  const s = String(val == null ? '' : val)
    .replace(/\0/g, '')
    .trim()
    .slice(0, maxLen || 1000);
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

function isValidSingleEmail_(email) {
  const clean = String(email || '').trim();
  if (!clean || clean.length > 160 || /[\s,;<>()[\]\\]/.test(clean)) return false;
  return /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(clean);
}

function sanitizePdfFilename_(name, invoiceId) {
  const clean = String(name || '').replace(/[^A-Za-z0-9._-]/g, '_');
  if (/^[A-Za-z0-9._-]{4,96}\.pdf$/i.test(clean)) return clean;
  return (String(invoiceId || 'INV-SCR').replace(/[^A-Za-z0-9_-]/g, '') || 'INV-SCR') + '.pdf';
}

function isValidPdfBytes_(bytes) {
  if (!bytes || bytes.length < 10 || bytes.length > 1600000) return false;
  // ASCII signature for "%PDF-"
  return bytes[0] === 37 && bytes[1] === 80 && bytes[2] === 68 && bytes[3] === 70 && bytes[4] === 45;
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
  const cache = CacheService.getScriptCache();
  const dayKey = 'client_receipts_' + new Date().toISOString().slice(0, 10);
  const sentToday = Number(cache.get(dayKey) || '0');
  if (sentToday >= MAX_DAILY_CLIENT_RECEIPTS) return false;
  cache.put(dayKey, String(sentToday + 1), 86400);
  return true;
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
      'Delivery Date',
      'Payment Status',
      'Production Brief',
    ]);
    sheet.getRange(1, 1, 1, 17).setFontWeight('bold');
  }
  return sheet;
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function doPost(e) {
  try {
    if (!checkRateLimit_()) {
      return jsonOut_({ ok: false, error: 'rate_limit_exceeded' });
    }

    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    if (raw.length > 2400000) {
      return jsonOut_({ ok: false, error: 'payload_too_large' });
    }

    const data = JSON.parse(raw);
    const props = PropertiesService.getScriptProperties();
    const expectedSecret = props.getProperty('GAS_SHARED_SECRET');
    if (expectedSecret && data.secret !== expectedSecret) {
      return jsonOut_({ ok: false, error: 'unauthorized' });
    }

    const client = data.client || {};
    const project = data.project || {};
    const clientEmail = String(client.email || '').trim();
    if (!isValidSingleEmail_(clientEmail)) {
      return jsonOut_({ ok: false, error: 'invalid_email' });
    }

    const invoiceId = sanitizeSheetCell_(data.invoiceId || '', 40);
    const nonceRaw = sanitizeSheetCell_(data.challengeNonce || invoiceId, 80);
    const dedupKey = 'used_req_' + nonceRaw.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80);
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(8000)) {
      return jsonOut_({ ok: false, error: 'server_busy' });
    }
    try {
      const reqCache = CacheService.getScriptCache();
      if (nonceRaw && reqCache.get(dedupKey)) {
        return jsonOut_({ ok: false, error: 'duplicate_submission' });
      }
      if (nonceRaw) {
        reqCache.put(dedupKey, '1', 21600);
      }

      const totalUsd = Number(data.studioTotalUsd || 0);
      if (!Number.isFinite(totalUsd) || totalUsd < 0 || totalUsd > 100000) {
        return jsonOut_({ ok: false, error: 'invalid_total' });
      }

      const attachments = [];
      if (data.pdfBase64) {
        const pdfBytes = Utilities.base64Decode(String(data.pdfBase64));
        if (!isValidPdfBytes_(pdfBytes)) {
          return jsonOut_({ ok: false, error: 'invalid_pdf_attachment' });
        }
        const safeName = sanitizePdfFilename_(data.fileName, invoiceId);
        attachments.push(Utilities.newBlob(pdfBytes, 'application/pdf', safeName));
      }

      const sheet = getOrCreateOrdersSheet_();
      sheet.appendRow([
        new Date().toISOString(),
        invoiceId,
        sanitizeSheetCell_(data.issueDate || '', 40),
        totalUsd,
        sanitizeSheetCell_(client.name || '', 120),
        sanitizeSheetCell_(clientEmail, 160),
        sanitizeSheetCell_(client.company || '', 140),
        sanitizeSheetCell_(client.vatOrTaxId || '', 64),
        sanitizeSheetCell_(project.title || '', 140),
        sanitizeSheetCell_(project.category || '', 80),
        sanitizeSheetCell_(project.audienceSize || '', 120),
        Number(project.billedWords || 0),
        Number(project.tracks || 1),
        sanitizeSheetCell_(project.turnaround || '', 60),
        sanitizeSheetCell_(project.deliveryDate || '', 24),
        'AWAITING PAYMENT · SEND CONTRA LINK',
        sanitizeSheetCell_(data.briefText || '', 45000),
      ]);

      const cleanProjectTitle = String(project.title || 'Project').replace(/[\r\n]/g, ' ').slice(0, 120);
      const cleanClientName = String(client.name || 'Client').replace(/[\r\n]/g, ' ').slice(0, 100);

      const subject =
        '[NEW VOICE ORDER] ' +
        invoiceId +
        ' · $' +
        totalUsd +
        ' — ' +
        cleanProjectTitle;

      const studioBody = [
        'New signed voiceover commission received from Scripten Studio Order Builder.',
        '',
        'Invoice Ref: ' + invoiceId,
        'Studio Net Total: $' + totalUsd + ' USD',
        'Client: ' + cleanClientName + ' <' + clientEmail + '>',
        'Company: ' + (client.company || 'Independent Client'),
        'Target Delivery: ' + (project.deliveryDate || '') + ' (' + (project.turnaround || '') + ')',
        '',
        'NEXT ACTION:',
        '1. Generate Contra payment link / custom offer for $' + totalUsd + ' USD.',
        '2. Reply directly to ' + clientEmail + ' with the payment link.',
        '',
        '--- FULL BRIEF ---',
        String(data.briefText || '').slice(0, 45000),
      ].join('\n');

      MailApp.sendEmail({
        to: STUDIO_NOTIFICATION_EMAIL,
        replyTo: clientEmail,
        subject: subject,
        body: studioBody,
        attachments: attachments,
      });

      if (
        SEND_CLIENT_RECEIPT_EMAIL &&
        MailApp.getRemainingDailyQuota() > 20 &&
        canSendClientReceiptToday_()
      ) {
        try {
          const clientBody = [
            'Hi ' + cleanClientName + ',',
            '',
            'Thank you for booking with Vellex / Scripten Studio. Your booking brief (' + invoiceId + ') is logged.',
            '',
            'Project: ' + cleanProjectTitle,
            'Studio Net Total: $' + totalUsd + ' USD',
            'Target Delivery: ' + (project.deliveryDate || ''),
            '',
            'Your signed studio statement PDF is attached. We will send your secure Contra payment link directly to this email address shortly.',
            '',
            'Best regards,',
            'Vellex · Scripten Studio',
            'https://contra.com/scripten',
          ].join('\n');

          MailApp.sendEmail({
            to: clientEmail,
            replyTo: STUDIO_NOTIFICATION_EMAIL,
            name: 'Scripten Studio',
            subject: 'Booking Received · ' + invoiceId + ' — Vellex / Scripten Studio',
            body: clientBody,
            attachments: attachments,
          });
        } catch (ignoreClientEmailErr) {
          // Never allow optional client receipt failures to roll back a confirmed studio order
        }
      }

      return jsonOut_({ ok: true, invoiceId: invoiceId });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return jsonOut_({ ok: false, error: 'server_error' });
  }
}
