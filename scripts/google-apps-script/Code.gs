/**
 * Scripten Studio — Hardened Order Logger & Authoritative Statement Mailer (Google Apps Script)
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

function escapeHtml_(val) {
  return String(val == null ? '' : val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isValidSingleEmail_(email) {
  const clean = String(email || '').trim();
  if (!clean || clean.length > 160 || /[\s,;<>()[\]\\]/.test(clean)) return false;
  return /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(clean);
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

/**
 * Generates an authoritative Studio Invoice PDF strictly from Cloudflare-validated
 * server data — zero client-uploaded PDF bytes are ever accepted or stamped.
 */
function buildServerStatementPdf_(params) {
  const rowsHtml = (params.lineItems || [])
    .map(function (item) {
      const priceCell = item.includedTag
        ? '<span style="color:#0f7a3e;font-weight:700;font-size:10px;">' +
          escapeHtml_(item.includedTag) +
          '</span>'
        : '$' + Number(item.amountUsd || 0);
      return (
        '<tr>' +
        '<td style="padding:7px 8px;border-bottom:1px solid #e5e5ea;"><strong>' +
        escapeHtml_(item.label) +
        '</strong><br><span style="color:#666;font-size:10px;">' +
        escapeHtml_(item.detail) +
        '</span></td>' +
        '<td style="padding:7px 8px;border-bottom:1px solid #e5e5ea;text-align:right;white-space:nowrap;font-weight:700;">' +
        priceCell +
        '</td>' +
        '</tr>'
      );
    })
    .join('');

  const html =
    '<!doctype html><html><head><meta charset="utf-8"><style>' +
    'body{font-family:Helvetica,Arial,sans-serif;color:#16161a;font-size:11.5px;margin:28px;}' +
    '.hdr{background:#09090c;color:#f7f6f5;padding:18px 22px;border-bottom:3px solid #c41414;}' +
    '.box{background:#f7f7f9;border-left:3px solid #c41414;padding:10px 14px;margin:14px 0;}' +
    'table{width:100%;border-collapse:collapse;margin-top:10px;}' +
    '.tot{background:#fdf2f2;border:1px solid #c41414;padding:12px 14px;margin-top:14px;font-size:14px;font-weight:700;}' +
    '.pre{white-space:pre-wrap;font-family:Helvetica,Arial,sans-serif;font-size:10.5px;background:#fafafa;border:1px solid #e5e5ea;padding:12px;margin-top:14px;}' +
    '</style></head><body>' +
    '<div class="hdr">' +
    '<div style="font-size:15px;font-weight:700;letter-spacing:1px;">VELLEX &middot; SCRIPTEN STUDIO</div>' +
    '<div style="color:#ff5e5e;font-size:10px;margin-top:4px;">STUDIO INVOICE &middot; ORDER CONFIRMED &middot; REF: ' +
    escapeHtml_(params.invoiceId) +
    ' &middot; ISSUED: ' +
    escapeHtml_(params.issueDate) +
    '</div></div>' +
    '<div class="box">' +
    '<div><strong>Client:</strong> ' +
    escapeHtml_(params.clientName) +
    ' &lt;' +
    escapeHtml_(params.clientEmail) +
    '&gt;' +
    (params.company ? ' &middot; ' + escapeHtml_(params.company) : '') +
    '</div>' +
    '<div><strong>Project:</strong> ' +
    escapeHtml_(params.projectTitle) +
    ' &middot; <strong>Due:</strong> ' +
    escapeHtml_(params.deliveryDate) +
    ' (' +
    escapeHtml_(params.turnaround) +
    ')</div></div>' +
    (rowsHtml
      ? '<table><thead><tr style="background:#09090c;color:#fff;"><th style="padding:7px 8px;text-align:left;font-size:10px;">ITEM / LICENSING</th><th style="padding:7px 8px;text-align:right;font-size:10px;">USD</th></tr></thead><tbody>' +
        rowsHtml +
        '</tbody></table>'
      : '') +
    '<div class="tot">Studio Net Total: $' +
    Number(params.totalUsd || 0) +
    ' USD <span style="font-size:10.5px;font-weight:400;color:#555;">(Order Confirmed · Contra Checkout Link Follows · Processing fees calculated at checkout)</span></div>' +
    '<div class="pre">' +
    escapeHtml_(String(params.briefText || '').slice(0, 20000)) +
    '</div></body></html>';

  const safeName = 'Scripten-Studio-Invoice-' + String(params.invoiceId).replace(/[^A-Za-z0-9_-]/g, '') + '.pdf';
  return Utilities.newBlob(html, 'text/html', safeName).getAs('application/pdf').setName(safeName);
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
    if (raw.length > 650000) {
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

    const invoiceIdClean = String(data.invoiceId || '').trim().slice(0, 40);
    const nonceClean = String(data.challengeNonce || '').trim().slice(0, 80);
    const nonceKey = nonceClean ? 'used_nonce_' + nonceClean.replace(/[^A-Za-z0-9_-]/g, '_') : '';
    const invKey = invoiceIdClean ? 'used_inv_' + invoiceIdClean.replace(/[^A-Za-z0-9_-]/g, '_') : '';

    const lock = LockService.getScriptLock();
    if (!lock.tryLock(8000)) {
      return jsonOut_({ ok: false, error: 'server_busy' });
    }
    try {
      const reqCache = CacheService.getScriptCache();
      if ((nonceKey && reqCache.get(nonceKey)) || (invKey && reqCache.get(invKey))) {
        return jsonOut_({ ok: false, error: 'duplicate_submission' });
      }
      if (nonceKey) reqCache.put(nonceKey, '1', 21600);
      if (invKey) reqCache.put(invKey, '1', 21600);

      const totalUsd = Number(data.studioTotalUsd || 0);
      if (!Number.isFinite(totalUsd) || totalUsd < 0 || totalUsd > 100000) {
        return jsonOut_({ ok: false, error: 'invalid_total' });
      }

      const cleanProjectTitle = String(project.title || 'Project').replace(/[\r\n]/g, ' ').slice(0, 120);
      const cleanClientName = String(client.name || 'Client').replace(/[\r\n]/g, ' ').slice(0, 100);
      const cleanIssueDate = String(data.issueDate || new Date().toISOString().slice(0, 10)).slice(0, 40);

      const sheet = getOrCreateOrdersSheet_();
      const targetRowIdx = sheet.getLastRow() + 1;
      sheet.appendRow([
        new Date().toISOString(),
        sanitizeSheetCell_(invoiceIdClean, 40),
        sanitizeSheetCell_(cleanIssueDate, 40),
        totalUsd,
        sanitizeSheetCell_(cleanClientName, 120),
        sanitizeSheetCell_(clientEmail, 160),
        sanitizeSheetCell_(client.company || '', 140),
        sanitizeSheetCell_(client.vatOrTaxId || '', 64),
        sanitizeSheetCell_(cleanProjectTitle, 140),
        sanitizeSheetCell_(project.category || '', 80),
        sanitizeSheetCell_(project.audienceSize || '', 120),
        Number(project.billedWords || 0),
        Number(project.tracks || 1),
        sanitizeSheetCell_(project.turnaround || '', 60),
        sanitizeSheetCell_(project.deliveryDate || '', 24),
        'CONFIRMED ORDER · AWAITING CONTRA LINK',
        sanitizeSheetCell_(data.briefText || '', 45000),
      ]);

      const attachments = [];
      try {
        attachments.push(
          buildServerStatementPdf_({
            invoiceId: invoiceIdClean,
            issueDate: cleanIssueDate,
            totalUsd: totalUsd,
            clientName: cleanClientName,
            clientEmail: clientEmail,
            company: String(client.company || '').trim(),
            projectTitle: cleanProjectTitle,
            deliveryDate: String(project.deliveryDate || '').trim(),
            turnaround: String(project.turnaround || '').trim(),
            lineItems: Array.isArray(data.lineItems) ? data.lineItems : [],
            briefText: String(data.briefText || ''),
          })
        );
      } catch (ignorePdfErr) {
        // Proceed with text email even if PDF renderer skips
      }

      const subject =
        '[NEW VOICE ORDER] ' +
        invoiceIdClean +
        ' · $' +
        totalUsd +
        ' — ' +
        cleanProjectTitle;

      const contraDispatchPayload = {
        invoiceId: invoiceIdClean,
        clientName: cleanClientName,
        clientEmail: clientEmail,
        company: String(client.company || '').trim(),
        projectTitle: cleanProjectTitle,
        dueDate: String(project.deliveryDate || '').trim(),
        studioNetTotalUsd: totalUsd,
        lineItems: (Array.isArray(data.lineItems) ? data.lineItems : []).map(function (it) {
          return {
            label: String(it.label || ''),
            amountUsd: Number(it.amountUsd || 0),
          };
        }),
      };

      const studioBody = [
        'New voiceover commission received from Scripten Studio Order Builder.',
        '',
        'Invoice Ref: ' + invoiceIdClean,
        'Studio Net Total: $' + totalUsd + ' USD',
        'Client: ' + cleanClientName + ' <' + clientEmail + '>',
        'Company: ' + (client.company || 'Independent Client'),
        'Target Delivery: ' + (project.deliveryDate || '') + ' (' + (project.turnaround || '') + ')',
        '',
        'NEXT ACTION:',
        '1. Review brief & confirm availability.',
        '2. Create Contra Invoice or Project (custom PDF option) for exact net $' + totalUsd + ' USD.',
        '3. Reply directly to ' + clientEmail + ' or dispatch via Contra MCP.',
        '',
        '--- [CONTRA_MCP_DISPATCH] ---',
        JSON.stringify(contraDispatchPayload),
        '',
        '--- FULL BRIEF ---',
        String(data.briefText || '').slice(0, 45000),
      ].join('\n');

      try {
        MailApp.sendEmail({
          to: STUDIO_NOTIFICATION_EMAIL,
          replyTo: clientEmail,
          subject: subject,
          body: studioBody,
          attachments: attachments,
        });
      } catch (studioMailErr) {
        try {
          sheet.getRange(targetRowIdx, 16).setValue('LOGGED · STUDIO EMAIL QUOTA EXCEEDED');
        } catch (ignoreCellErr) {
          // Ignore secondary status update errors
        }
      }

      if (
        SEND_CLIENT_RECEIPT_EMAIL &&
        MailApp.getRemainingDailyQuota() > 20 &&
        canSendClientReceiptToday_()
      ) {
        try {
          const clientBody = [
            'Hi ' + cleanClientName + ',',
            '',
            'Thank you for submitting your voiceover brief with Vellex / Scripten Studio (' + invoiceIdClean + ').',
            '',
            'Project: ' + cleanProjectTitle,
            'Studio Net Total: $' + totalUsd + ' USD',
            'Target Delivery: ' + (project.deliveryDate || ''),
            '',
            'Your signed Studio Invoice PDF is attached. Once we confirm studio availability, we will send your secure Contra checkout link directly to this email address.',
            '',
            'Best regards,',
            'Vellex · Scripten Studio',
            'https://contra.com/scripten',
          ].join('\n');

          MailApp.sendEmail({
            to: clientEmail,
            replyTo: STUDIO_NOTIFICATION_EMAIL,
            name: 'Scripten Studio',
            subject: 'Order Confirmed · Studio Invoice ' + invoiceIdClean + ' — Vellex / Scripten Studio',
            body: clientBody,
            attachments: attachments,
          });
        } catch (ignoreClientEmailErr) {
          // Never allow client receipt failures to roll back a confirmed order
        }
      }

      return jsonOut_({ ok: true, invoiceId: invoiceIdClean });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return jsonOut_({ ok: false, error: 'server_error' });
  }
}
