/**
 * Scripten Agency — Autonomous Order Logger & Signed PDF Mailer (Google Apps Script)
 * Deploy as Web App: Execute as "Me" | Who has access: "Anyone"
 * Then copy the /exec Web App URL into VITE_ORDER_WEBHOOK_URL (.env / Cloudflare / GitHub Variables).
 */
const STUDIO_NOTIFICATION_EMAIL = 'scriptenagency@gmail.com';
const SEND_CLIENT_RECEIPT_EMAIL = true;
const ORDERS_SHEET_NAME = 'Orders';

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
      ss = SpreadsheetApp.create('Scripten Agency Orders');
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

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const data = JSON.parse(raw);

    const sheet = getOrCreateOrdersSheet_();

    const client = data.client || {};
    const project = data.project || {};

    sheet.appendRow([
      new Date().toISOString(),
      data.invoiceId || '',
      data.issueDate || '',
      Number(data.studioTotalUsd || 0),
      client.name || '',
      client.email || '',
      client.company || '',
      client.vatOrTaxId || '',
      project.title || '',
      project.category || '',
      project.audienceSize || '',
      Number(project.billedWords || 0),
      Number(project.tracks || 1),
      project.turnaround || '',
      project.deliveryDate || '',
      'AWAITING PAYMENT · SEND CONTRA LINK',
      data.briefText || '',
    ]);

    const attachments = [];
    if (data.pdfBase64 && data.fileName) {
      const pdfBytes = Utilities.base64Decode(data.pdfBase64);
      const pdfBlob = Utilities.newBlob(pdfBytes, 'application/pdf', data.fileName);
      attachments.push(pdfBlob);
    }

    const subject =
      '[NEW VOICE ORDER] ' +
      (data.invoiceId || 'INV') +
      ' · $' +
      (data.studioTotalUsd || 0) +
      ' — ' +
      (project.title || 'Project');

    const studioBody = [
      'New signed voiceover commission received from Scripten Agency Order Builder.',
      '',
      'Invoice Ref: ' + (data.invoiceId || ''),
      'Studio Net Total: $' + (data.studioTotalUsd || 0) + ' USD',
      'Client: ' + (client.name || '') + ' <' + (client.email || '') + '>',
      'Company: ' + (client.company || 'Individual'),
      'Delivery Deadline: ' + (project.deliveryDate || '') + ' (' + (project.turnaround || '') + ')',
      '',
      'NEXT ACTION:',
      '1. Generate Contra payment link / custom contract for $' + (data.studioTotalUsd || 0) + ' USD.',
      '2. Reply directly to ' + (client.email || '') + ' with the payment link.',
      '',
      '--- FULL BRIEF ---',
      data.briefText || '',
    ].join('\n');

    MailApp.sendEmail({
      to: STUDIO_NOTIFICATION_EMAIL,
      replyTo: client.email || STUDIO_NOTIFICATION_EMAIL,
      subject: subject,
      body: studioBody,
      attachments: attachments,
    });

    if (SEND_CLIENT_RECEIPT_EMAIL && client.email) {
      const clientBody = [
        'Hi ' + (client.name || 'there') + ',',
        '',
        'Thank you for booking with Scripten Agency. Your signed order (' + (data.invoiceId || '') + ') is confirmed in our queue.',
        '',
        'Project: ' + (project.title || ''),
        'Studio Net Total: $' + (data.studioTotalUsd || 0) + ' USD',
        'Target Delivery: ' + (project.deliveryDate || ''),
        '',
        'Your signed studio PDF invoice is attached. We will send your secure Contra payment link directly to this email address shortly (approx. $25-$40 Contra buyer fee applies at checkout).',
        '',
        'Best regards,',
        'Scripten Agency — Vellex Voice Over Agency',
        'https://contra.com/scripten',
      ].join('\n');

      MailApp.sendEmail({
        to: client.email,
        replyTo: STUDIO_NOTIFICATION_EMAIL,
        name: 'Scripten Agency',
        subject: 'Order Received · ' + (data.invoiceId || '') + ' — Scripten Agency',
        body: clientBody,
        attachments: attachments,
      });
    }

    return ContentService.createTextOutput(
      JSON.stringify({ ok: true, invoiceId: data.invoiceId || null })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}
