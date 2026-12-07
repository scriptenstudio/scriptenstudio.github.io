(function () {
  'use strict';

  var STUDIO_EMAIL = 'scripten@outlook.be';
  var CONTRA_PROFILE = 'https://contra.com/scripten';
  var PUBLIC_ORIGIN =
    window.location.origin && window.location.origin.indexOf('https://') === 0
      ? window.location.origin
      : 'https://scripten.pages.dev';

  var DEFAULT_ORDER = {
    id: 'INV-SCR-SAMPLE',
    n: 'Valued Client',
    e: 'client@example.com',
    t: 'Voiceover Session',
    fmt: '48kHz / 24-Bit WAV + 320kbps MP3',
    lic: 'Standard Commercial Usage',
    w: 150,
    due: '2026-12-15',
    ta: '48h Standard',
    tot: 120,
    items: [
      [
        'Ads & Commercials (Base up to 150 words)',
        'Isolated Neutral English voiceover · 48kHz / 24-bit WAV + 320kbps MP3',
        120,
        '',
      ],
      [
        'Pickup & Pronunciation Guarantee',
        '2 complimentary pickup rounds within 7 days (tone, pacing, pronunciation)',
        0,
        'INCLUDED FREE',
      ],
    ],
  };

  function escapeHtml(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatUsd(val) {
    var num = Number(val);
    return '$' + (Number.isFinite(num) && num >= 0 ? num : 0).toFixed(2);
  }

  function safeStr(raw, fallback, maxLen) {
    if (typeof raw !== 'string') return fallback;
    var cleaned = raw.replace(/[\0\r\n]/g, ' ').trim();
    if (!cleaned) return fallback;
    return cleaned.slice(0, maxLen);
  }

  function safeNum(raw, fallback, maxVal) {
    var num = typeof raw === 'number' || typeof raw === 'string' ? Number(raw) : NaN;
    if (!Number.isFinite(num) || num < 0 || num > maxVal) return fallback;
    return num;
  }

  function sanitizeSingleEmail(raw) {
    if (typeof raw !== 'string') return '';
    var s = raw.trim();
    if (!s || s.length > 160 || /[?&=,#\s;<>()[\]\\]/.test(s) || /\.\./.test(s)) return '';
    return /^[A-Za-z0-9.!$%'*+/^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(s) ? s : '';
  }

  function parseSafeOrder(decoded) {
    if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) {
      return null;
    }
    var emailClean = sanitizeSingleEmail(decoded.e) || DEFAULT_ORDER.e;
    var itemsOut = [];
    if (Array.isArray(decoded.items)) {
      var list = decoded.items.slice(0, 12);
      for (var i = 0; i < list.length; i++) {
        var row = list[i];
        if (!Array.isArray(row)) continue;
        var label = safeStr(row[0], '', 100);
        if (!label) continue;
        itemsOut.push([
          label,
          safeStr(row[1], '', 140),
          safeNum(row[2], 0, 100000),
          safeStr(row[3], '', 24),
        ]);
      }
    }
    if (itemsOut.length === 0) {
      itemsOut = DEFAULT_ORDER.items.slice();
    }

    return {
      id: safeStr(decoded.id, DEFAULT_ORDER.id, 40),
      n: safeStr(decoded.n, DEFAULT_ORDER.n, 80),
      e: emailClean,
      t: safeStr(decoded.t, DEFAULT_ORDER.t, 100),
      fmt: safeStr(decoded.fmt, DEFAULT_ORDER.fmt, 70),
      lic: safeStr(decoded.lic, DEFAULT_ORDER.lic, 90),
      w: Math.round(safeNum(decoded.w, DEFAULT_ORDER.w, 100000)),
      due: safeStr(decoded.due, DEFAULT_ORDER.due, 24),
      ta: safeStr(decoded.ta, DEFAULT_ORDER.ta, 40),
      tot: safeNum(decoded.tot, DEFAULT_ORDER.tot, 100000),
      items: itemsOut,
    };
  }

  function cloneDefaultOrder() {
    return {
      id: DEFAULT_ORDER.id,
      n: DEFAULT_ORDER.n,
      e: DEFAULT_ORDER.e,
      t: DEFAULT_ORDER.t,
      fmt: DEFAULT_ORDER.fmt,
      lic: DEFAULT_ORDER.lic,
      w: DEFAULT_ORDER.w,
      due: DEFAULT_ORDER.due,
      ta: DEFAULT_ORDER.ta,
      tot: DEFAULT_ORDER.tot,
      items: DEFAULT_ORDER.items.map(function (r) {
        return r.slice();
      }),
    };
  }

  function decodePayload() {
    var rawToken = '';
    var hasToken = false;
    if (window.location.hash && window.location.hash.length > 1) {
      rawToken = window.location.hash.slice(1).trim();
      hasToken = true;
    } else if (window.location.search) {
      var params = new URLSearchParams(window.location.search);
      var q = (params.get('d') || '').trim();
      if (q) {
        rawToken = q;
        hasToken = true;
      }
    }

    if (!hasToken) {
      return {
        order: cloneDefaultOrder(),
        warning:
          'Preview mode: No order payload in URL. Open this page from a [New Order] email link or edit fields below before sending.',
      };
    }

    try {
      var b64 = rawToken.replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4 !== 0) b64 += '=';
      var bin = atob(b64);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      var decoded = JSON.parse(new TextDecoder().decode(bytes));
      var validated = parseSafeOrder(decoded);
      if (!validated) {
        return {
          order: cloneDefaultOrder(),
          warning:
            'Warning: The order link payload was corrupted or incomplete — verify Client Email, Invoice Ref, and Net Total below before sending!',
        };
      }
      return { order: validated, warning: '' };
    } catch (_err) {
      return {
        order: cloneDefaultOrder(),
        warning:
          'Warning: Could not decode the order link payload (truncated URL?) — verify Client Email and Net Total below before sending!',
      };
    }
  }

  function sanitizeContraUrl(raw) {
    var s = String(raw || '').trim();
    if (!s) return { valid: true, url: '' };
    try {
      var parsed = new URL(s);
      var host = parsed.hostname.toLowerCase();
      var isContraHost = host === 'contra.com' || host.endsWith('.contra.com');
      if (parsed.protocol !== 'https:' || !isContraHost) {
        return { valid: false, url: '' };
      }
      return { valid: true, url: parsed.toString() };
    } catch (_err) {
      return { valid: false, url: '' };
    }
  }

  // RoosterJS / Outlook Web Compose forces dark text on pasted blocks in Light Theme;
  // therefore the pasted card uses a paste-safe High-Contrast Studio Statement theme
  // (Crisp #FFFFFF paper + #111115 ink + #C41414 Crimson accents matching the signed PDF),
  // where red CTA cells (#C41414 + #FFFFFF <a>) and dark ink on white paper are 100% immune
  // to black-on-black text collapse across Outlook Web, Gmail, and Apple Mail.
  function buildLineItemRows(items) {
    var rows = Array.isArray(items) ? items : [];
    return rows
      .map(function (row, idx) {
        var label = Array.isArray(row) ? row[0] : row && row.label;
        var detail = Array.isArray(row) ? row[1] : row && row.detail;
        var amountUsd = Array.isArray(row) ? row[2] : row && row.amountUsd;
        var includedTag = Array.isArray(row) ? row[3] : row && row.includedTag;
        var bg = idx % 2 === 1 ? '#fafafc' : '#ffffff';
        var rightHtml = includedTag
          ? '<span style="color:#047857;font-weight:700;font-size:10.5px;letter-spacing:0.6px;white-space:nowrap;">' +
            escapeHtml(includedTag) +
            '</span>'
          : '<span style="color:#111115;font-weight:700;font-size:12px;white-space:nowrap;">' +
            formatUsd(amountUsd) +
            '</span>';

        return (
          '<tr bgcolor="' +
          bg +
          '" style="background-color:' +
          bg +
          ';">' +
          '<td bgcolor="' +
          bg +
          '" style="background-color:' +
          bg +
          ';color:#111115;padding:10px 12px;border-bottom:1px solid #e6e6ec;vertical-align:top;word-break:break-word;overflow-wrap:anywhere;">' +
          '<div style="color:#111115;font-weight:600;font-size:12px;line-height:1.35;">' +
          escapeHtml(label) +
          '</div>' +
          '<div style="color:#52525b;font-size:10.5px;line-height:1.4;margin-top:2px;">' +
          escapeHtml(detail) +
          '</div>' +
          '</td>' +
          '<td bgcolor="' +
          bg +
          '" style="background-color:' +
          bg +
          ';color:#111115;padding:10px 12px;border-bottom:1px solid #e6e6ec;text-align:right;vertical-align:top;">' +
          rightHtml +
          '</td>' +
          '</tr>'
        );
      })
      .join('');
  }

  function buildEmailHtml(state, logoUrl) {
    var order = state.order;
    var contraCheck = sanitizeContraUrl(state.contraUrl);
    var ctaUrl = contraCheck.url || CONTRA_PROFILE;
    var hasCustomContra = Boolean(contraCheck.url);
    var isFollowup = state.mode === 'followup';
    var note = String(state.note || '').trim();

    var badgeText = isFollowup ? 'BRIEF FOLLOW-UP' : 'SESSION CONFIRMED';
    var heroHeadline = isFollowup
      ? 'Quick note on <span style="color:#c41414;">' + escapeHtml(order.t) + '</span>.'
      : 'Booth slot locked for <span style="color:#c41414;">' + escapeHtml(order.t) + '</span>.';
    var heroCopy = isFollowup
      ? 'Hi ' +
        escapeHtml(order.n) +
        ', thank you for sending over your brief (' +
        escapeHtml(order.id) +
        '). ' +
        (note
          ? 'Before I roll in the booth, please confirm the note below so your master files hit the exact mark.'
          : 'Before I roll in the booth, please confirm your pronunciation notes and brief timing so your master files hit the exact mark.')
      : 'Hi ' +
        escapeHtml(order.n) +
        ', I have reviewed your script &amp; scheduling cues — your recording slot is locked for target delivery on <strong style="color:#111115;">' +
        escapeHtml(order.due) +
        '</strong> (' +
        escapeHtml(order.ta) +
        ').' +
        (hasCustomContra
          ? ' Complete escrow checkout via the red button below and production starts immediately.'
          : ' Your itemized studio confirmation is ready below.');

    var noteHtml = note
      ? '<tr><td bgcolor="#ffffff" style="background-color:#ffffff;padding:0 24px 16px 24px;">' +
        '<table width="100%" bgcolor="#fef2f2" cellspacing="0" cellpadding="0" border="0" style="width:100%;background-color:#fef2f2;border-left:3px solid #c41414;border-collapse:collapse;">' +
        '<tr><td bgcolor="#fef2f2" style="background-color:#fef2f2;padding:12px 14px;color:#111115;word-break:break-word;overflow-wrap:anywhere;">' +
        '<div style="color:#c41414;font-size:10px;font-weight:700;letter-spacing:1.1px;text-transform:uppercase;">STUDIO NOTE</div>' +
        '<div style="color:#111115;font-size:13px;line-height:1.55;margin-top:4px;white-space:pre-wrap;">' +
        escapeHtml(note) +
        '</div>' +
        '</td></tr></table></td></tr>'
      : '';

    var ctaLabel = isFollowup
      ? hasCustomContra
        ? 'CONTRA CHECKOUT LINK (' + formatUsd(order.tot) + ' USD)'
        : 'VIEW STUDIO PROFILE ON CONTRA'
      : hasCustomContra
        ? 'COMPLETE BOOKING ON CONTRA (' + formatUsd(order.tot) + ' USD)'
        : 'VIEW CONTRA STUDIO PROFILE';

    var step2Copy = isFollowup && !hasCustomContra
      ? 'Please reply directly to this email with your confirmation or notes, and we will follow up with your Contra payment link.'
      : hasCustomContra
        ? 'Your direct Contra escrow link is ready in the red checkout button above (Card, SEPA, or ACH). Contra issues your official Paid receipt automatically.'
        : 'Use the red checkout button above to access our Contra studio desk (Card, SEPA, or ACH) or reply here with any final brief notes.';

    var spacerRow =
      '<tr><td height="8" bgcolor="#ffffff" style="background-color:#ffffff;height:8px;line-height:8px;font-size:1px;">&nbsp;</td></tr>';

    return (
      '<style>a[x-apple-data-detectors],.ii a[href]{color:inherit !important;text-decoration:none !important;}</style>' +
      '<table width="100%" bgcolor="#ededf1" cellspacing="0" cellpadding="0" border="0" style="width:100%;background-color:#ededf1;border-collapse:collapse;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif;color:#111115;">' +
      '<tr>' +
      '<td align="center" bgcolor="#ededf1" style="background-color:#ededf1;padding:24px 12px;">' +
      '<table width="620" bgcolor="#ffffff" cellspacing="0" cellpadding="0" border="0" style="max-width:620px;width:100%;background-color:#ffffff;border:1px solid #d4d4dc;border-top:4px solid #c41414;border-collapse:collapse;">' +
      // Studio Statement Masthead (Paste-Safe High Contrast)
      '<tr>' +
      '<td bgcolor="#ffffff" style="background-color:#ffffff;padding:18px 24px;border-bottom:2px solid #e4e4ec;color:#111115;">' +
      '<table width="100%" bgcolor="#ffffff" cellspacing="0" cellpadding="0" border="0" style="width:100%;background-color:#ffffff;border-collapse:collapse;"><tr>' +
      '<td bgcolor="#ffffff" style="background-color:#ffffff;vertical-align:middle;">' +
      '<table bgcolor="#ffffff" cellspacing="0" cellpadding="0" border="0" style="background-color:#ffffff;border-collapse:collapse;"><tr>' +
      '<td bgcolor="#ffffff" style="background-color:#ffffff;padding-right:12px;vertical-align:middle;">' +
      '<img src="' +
      escapeHtml(logoUrl) +
      '" alt="Vellex" width="28" height="44" style="display:block;border:0;" />' +
      '</td>' +
      '<td bgcolor="#ffffff" style="background-color:#ffffff;vertical-align:middle;color:#111115;">' +
      '<div style="color:#111115;font-size:14.5px;font-weight:700;letter-spacing:0.6px;">VELLEX &middot; SCRIPTEN STUDIO</div>' +
      '<div style="color:#71717a;font-size:9.5px;font-weight:600;letter-spacing:0.4px;margin-top:2px;">' +
      '<span style="display:inline-block;white-space:nowrap;"><a href="mailto:' +
      STUDIO_EMAIL +
      '" style="color:#52525b !important;text-decoration:none;">' +
      STUDIO_EMAIL +
      '</a> &middot;</span> <span style="display:inline-block;white-space:nowrap;"><a href="' +
      CONTRA_PROFILE +
      '" style="color:#c41414 !important;text-decoration:none;">contra.com/scripten</a></span></div>' +
      '</td>' +
      '</tr></table>' +
      '</td>' +
      '<td bgcolor="#ffffff" style="background-color:#ffffff;text-align:right;vertical-align:middle;padding-left:8px;">' +
      '<table cellspacing="0" cellpadding="0" border="0" align="right" bgcolor="#c41414" style="background-color:#c41414;border-collapse:collapse;"><tr>' +
      '<td bgcolor="#c41414" style="background-color:#c41414;padding:4px 9px;border-radius:2px;">' +
      '<a href="' +
      escapeHtml(ctaUrl) +
      '" style="color:#ffffff !important;text-decoration:none;font-size:10px;font-weight:700;letter-spacing:0.8px;white-space:nowrap;">' +
      escapeHtml(order.id) +
      '</a>' +
      '</td></tr></table>' +
      '</td>' +
      '</tr></table>' +
      '</td>' +
      '</tr>' +
      // Hero Welcome
      '<tr>' +
      '<td bgcolor="#ffffff" style="background-color:#ffffff;padding:24px 24px 16px 24px;color:#111115;word-break:break-word;overflow-wrap:anywhere;">' +
      '<div style="color:#c41414;font-size:10.5px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;">' +
      badgeText +
      '</div>' +
      '<div style="margin:6px 0 8px 0;font-size:21px;line-height:1.24;color:#111115;font-weight:700;">' +
      heroHeadline +
      '</div>' +
      '<div style="margin:0;font-size:13.5px;line-height:1.6;color:#3f3f46;">' +
      heroCopy +
      '</div>' +
      '</td>' +
      '</tr>' +
      noteHtml +
      // Total Box
      '<tr>' +
      '<td bgcolor="#ffffff" style="background-color:#ffffff;padding:0 24px 16px 24px;">' +
      '<table width="100%" bgcolor="#f5f5f7" cellspacing="0" cellpadding="0" border="0" style="width:100%;background-color:#f5f5f7;border:1px solid #d4d4dc;border-collapse:collapse;">' +
      '<tr>' +
      '<td bgcolor="#f5f5f7" style="background-color:#f5f5f7;padding:15px 18px;vertical-align:middle;color:#111115;">' +
      '<div style="color:#52525b;font-size:10px;font-weight:700;letter-spacing:1.2px;">STUDIO NET TOTAL</div>' +
      '<div style="color:#047857;font-size:25px;font-weight:700;margin-top:2px;">' +
      formatUsd(order.tot) +
      ' <span style="font-size:13px;font-weight:600;color:#059669;">USD</span></div>' +
      '</td>' +
      '<td bgcolor="#f5f5f7" style="background-color:#f5f5f7;padding:15px 18px;text-align:right;vertical-align:middle;color:#111115;">' +
      '<div style="color:#52525b;font-size:10px;font-weight:700;letter-spacing:1px;">TARGET DELIVERY</div>' +
      '<div style="color:#111115;font-size:14.5px;font-weight:700;margin-top:3px;">' +
      escapeHtml(order.due) +
      '</div>' +
      '<div style="color:#c41414;font-size:11px;font-weight:600;margin-top:2px;">' +
      escapeHtml(order.ta) +
      '</div>' +
      '</td>' +
      '</tr>' +
      '</table>' +
      '</td>' +
      '</tr>' +
      // Bulletproof Table-Cell Crimson CTA Button
      '<tr>' +
      '<td bgcolor="#ffffff" align="center" style="background-color:#ffffff;padding:2px 24px 20px 24px;text-align:center;">' +
      '<table cellspacing="0" cellpadding="0" border="0" bgcolor="#c41414" style="margin:0 auto;background-color:#c41414;border-collapse:collapse;">' +
      '<tr>' +
      '<td align="center" bgcolor="#c41414" style="background-color:#c41414;padding:13px 28px;border:1px solid #991b1b;border-radius:2px;">' +
      '<a href="' +
      escapeHtml(ctaUrl) +
      '" style="display:inline-block;color:#ffffff !important;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif;text-decoration:none;font-size:12px;font-weight:700;letter-spacing:1.1px;">' +
      ctaLabel +
      '</a>' +
      '</td>' +
      '</tr>' +
      '</table>' +
      '</td>' +
      '</tr>' +
      // Session Line Items Table (matching signed PDF clean invoice table)
      '<tr>' +
      '<td bgcolor="#ffffff" style="background-color:#ffffff;padding:0 24px 18px 24px;">' +
      '<table width="100%" bgcolor="#ffffff" cellspacing="0" cellpadding="0" border="0" style="width:100%;background-color:#ffffff;border:1px solid #dcdce2;border-collapse:collapse;">' +
      '<tr>' +
      '<th bgcolor="#f2f2f5" style="background-color:#f2f2f5;padding:9px 12px;text-align:left;color:#c41414;font-size:10px;font-weight:700;letter-spacing:1px;border-bottom:1px solid #dcdce2;">SESSION SUMMARY</th>' +
      '<th bgcolor="#f2f2f5" style="background-color:#f2f2f5;padding:9px 12px;text-align:right;color:#52525b;font-size:10px;font-weight:700;letter-spacing:1px;border-bottom:1px solid #dcdce2;">RATE</th>' +
      '</tr>' +
      buildLineItemRows(order.items) +
      '</table>' +
      '</td>' +
      '</tr>' +
      // 01 / 02 / 03 Clean Step Cards
      '<tr>' +
      '<td bgcolor="#ffffff" style="background-color:#ffffff;padding:0 24px 20px 24px;color:#111115;">' +
      '<div style="color:#52525b;font-size:10px;font-weight:700;letter-spacing:1.2px;margin-bottom:8px;">NEXT STEPS</div>' +
      '<table width="100%" bgcolor="#ffffff" cellspacing="0" cellpadding="0" border="0" style="width:100%;background-color:#ffffff;border-collapse:collapse;">' +
      '<tr><td bgcolor="#f8f8fa" style="background-color:#f8f8fa;border:1px solid #e4e4ec;padding:11px 14px;color:#111115;word-break:break-word;overflow-wrap:anywhere;">' +
      '<div style="color:#047857;font-size:11.5px;font-weight:700;">01 &nbsp;&middot;&nbsp; Scope &amp; Scheduling Confirmed</div>' +
      '<div style="color:#3f3f46;font-size:12px;line-height:1.45;margin-top:3px;">Your ' +
      Number(order.w || 0) +
      '-word brief (' +
      escapeHtml(order.lic) +
      ') is scheduled cleanly for ' +
      escapeHtml(order.due) +
      '.</div>' +
      '</td></tr>' +
      spacerRow +
      '<tr><td bgcolor="#fef2f2" style="background-color:#fef2f2;border:1px solid #fecaca;border-left:3px solid #c41414;padding:11px 14px;color:#111115;word-break:break-word;overflow-wrap:anywhere;">' +
      '<div style="color:#c41414;font-size:11.5px;font-weight:700;">02 &nbsp;&middot;&nbsp; Contra Escrow Settlement</div>' +
      '<div style="color:#27272a;font-size:12px;line-height:1.45;margin-top:3px;">' +
      step2Copy +
      '</div>' +
      '</td></tr>' +
      spacerRow +
      '<tr><td bgcolor="#f8f8fa" style="background-color:#f8f8fa;border:1px solid #e4e4ec;padding:11px 14px;color:#111115;word-break:break-word;overflow-wrap:anywhere;">' +
      '<div style="color:#111115;font-size:11.5px;font-weight:700;">03 &nbsp;&middot;&nbsp; Isolated Studio Delivery</div>' +
      '<div style="color:#3f3f46;font-size:12px;line-height:1.45;margin-top:3px;">Delivered in ' +
      escapeHtml(order.fmt) +
      ' with 2 complimentary pickup rounds included.</div>' +
      '</td></tr>' +
      '</table>' +
      '</td>' +
      '</tr>' +
      // Studio Footer
      '<tr>' +
      '<td bgcolor="#f4f4f6" style="background-color:#f4f4f6;border-top:1px solid #e4e4ec;padding:16px 24px;text-align:center;color:#52525b;font-size:11px;line-height:1.55;">' +
      'Vellex &middot; Scripten Studio &nbsp;&middot;&nbsp; <a href="mailto:' +
      STUDIO_EMAIL +
      '" style="color:#c41414 !important;font-weight:600;text-decoration:none;">' +
      STUDIO_EMAIL +
      '</a><br>' +
      '<a href="' +
      escapeHtml(PUBLIC_ORIGIN) +
      '" style="color:#111115 !important;font-weight:600;text-decoration:none;">' +
      escapeHtml(PUBLIC_ORIGIN.replace(/^https?:\/\//, '')) +
      '</a> &nbsp;&middot;&nbsp; <a href="' +
      CONTRA_PROFILE +
      '" style="color:#52525b !important;font-weight:600;text-decoration:none;">contra.com/scripten</a>' +
      '</td>' +
      '</tr>' +
      '</table>' +
      '</td>' +
      '</tr>' +
      '</table>'
    );
  }

  function buildClipboardHtml(state) {
    var hostedLogo = PUBLIC_ORIGIN + '/brand/scripten-s-mark-sm.png';
    return (
      '<p style="margin:0 0 8px 0;font-size:1px;line-height:1px;"><br></p>' +
      buildEmailHtml(state, hostedLogo) +
      '<p style="margin:8px 0 0 0;font-size:1px;line-height:1px;"><br></p>'
    );
  }

  function buildSubject(state) {
    var order = state.order;
    if (state.mode === 'followup') {
      return 'Quick Question Before Recording — ' + order.t + ' (' + order.id + ')';
    }
    return 'Session Confirmed & Contra Checkout — ' + order.t + ' (' + order.id + ')';
  }

  function buildPlainText(state) {
    var order = state.order;
    var contraCheck = sanitizeContraUrl(state.contraUrl);
    var isFollowup = state.mode === 'followup';
    var note = String(state.note || '').trim();
    var lines = [
      'Hi ' + order.n + ',',
      '',
      isFollowup
        ? 'Thank you for confirming your voiceover brief for "' + order.t + '" (' + order.id + ').'
        : 'Thank you for confirming your voiceover brief for "' + order.t + '" (' + order.id + '). I have reviewed your script and locked your studio slot for delivery on ' + order.due + ' (' + order.ta + ').',
    ];
    if (note) {
      lines.push('', note);
    }
    lines.push('', 'Studio Net Total: ' + formatUsd(order.tot) + ' USD');
    if (contraCheck.url) {
      lines.push('Contra Checkout Link: ' + contraCheck.url);
    } else if (!isFollowup) {
      lines.push('Contra Studio Profile: ' + CONTRA_PROFILE);
    }
    lines.push(
      '',
      isFollowup && !contraCheck.url
        ? 'Please reply directly to confirm so we can move into studio production.'
        : 'Once payment clears on Contra, production starts immediately in ' + order.fmt + ' (2 complimentary pickup rounds included).',
      '',
      'Best regards,',
      'Vellex — Scripten Studio',
      STUDIO_EMAIL + ' | ' + PUBLIC_ORIGIN
    );
    return lines.join('\n');
  }

  function copyCardToClipboard(state, onSuccess, onError) {
    var htmlPayload = buildClipboardHtml(state);
    var plainPayload = buildPlainText(state);

    function execFallbackSelection() {
      var hostDiv = document.createElement('div');
      hostDiv.setAttribute('aria-hidden', 'true');
      hostDiv.style.position = 'fixed';
      hostDiv.style.left = '-9999px';
      hostDiv.style.top = '0';
      hostDiv.style.backgroundColor = '#ffffff';
      hostDiv.style.color = '#111115';
      hostDiv.style.lineHeight = '1.5';
      hostDiv.innerHTML = htmlPayload;
      document.body.appendChild(hostDiv);

      var selection = window.getSelection();
      var range = document.createRange();
      range.selectNodeContents(hostDiv);
      selection.removeAllRanges();
      selection.addRange(range);
      var ok = false;
      try {
        ok = document.execCommand('copy');
      } catch (_err) {
        ok = false;
      }
      selection.removeAllRanges();
      document.body.removeChild(hostDiv);
      if (ok) {
        onSuccess();
      } else {
        onError();
      }
    }

    if (navigator.clipboard && typeof window.ClipboardItem === 'function') {
      var item = new window.ClipboardItem({
        'text/html': new Blob([htmlPayload], { type: 'text/html' }),
        'text/plain': new Blob([plainPayload], { type: 'text/plain' }),
      });
      navigator.clipboard.write([item]).then(onSuccess).catch(execFallbackSelection);
    } else {
      execFallbackSelection();
    }
  }

  function init() {
    var state = {
      order: cloneDefaultOrder(),
      mode: 'checkout',
      contraUrl: '',
      note: '',
    };

    var pillRef = document.getElementById('pill-ref');
    var pillTotal = document.getElementById('pill-total');
    var hashWarning = document.getElementById('hash-warning');
    var previewTo = document.getElementById('preview-to');
    var previewSubject = document.getElementById('preview-subject');
    var previewRoot = document.getElementById('card-preview-root');
    var contraInput = document.getElementById('contra-url-input');
    var contraHint = document.getElementById('contra-hint');
    var noteInput = document.getElementById('studio-note-input');
    var copyComposeBtn = document.getElementById('copy-and-compose-btn');
    var copyRichBtn = document.getElementById('copy-rich-btn');
    var mailtoBtn = document.getElementById('mailto-fallback-btn');
    var statusBox = document.getElementById('copy-status');
    var modeCheckoutBtn = document.getElementById('mode-checkout');
    var modeFollowupBtn = document.getElementById('mode-followup');
    var ovId = document.getElementById('ov-id');
    var ovTotal = document.getElementById('ov-total');
    var ovName = document.getElementById('ov-name');
    var ovEmail = document.getElementById('ov-email');
    var ovProject = document.getElementById('ov-project');
    var ovDue = document.getElementById('ov-due');

    function syncFromUrl() {
      var latest = decodePayload();
      state.order = latest.order;
      if (latest.warning) {
        hashWarning.textContent = latest.warning;
        hashWarning.classList.add('visible');
      } else {
        hashWarning.textContent = '';
        hashWarning.classList.remove('visible');
      }
      ovId.value = state.order.id;
      ovTotal.value = String(state.order.tot);
      ovName.value = state.order.n;
      ovEmail.value = state.order.e;
      ovProject.value = state.order.t;
      ovDue.value = state.order.due;

      try {
        var savedRaw = window.sessionStorage.getItem('scripten_reply_draft_' + state.order.id);
        if (savedRaw) {
          var saved = JSON.parse(savedRaw);
          if (saved && typeof saved === 'object') {
            if (typeof saved.contraUrl === 'string' && !state.contraUrl) {
              state.contraUrl = saved.contraUrl;
              contraInput.value = saved.contraUrl;
            }
            if (typeof saved.note === 'string' && !state.note) {
              state.note = saved.note;
              noteInput.value = saved.note;
            }
            if (saved.mode === 'followup' && state.mode !== 'followup') {
              state.mode = 'followup';
              modeFollowupBtn.classList.add('active');
              modeFollowupBtn.setAttribute('aria-selected', 'true');
              modeCheckoutBtn.classList.remove('active');
              modeCheckoutBtn.setAttribute('aria-selected', 'false');
            }
          }
        }
      } catch (_ignoreDraftErr) {}
    }

    function persistDraftState() {
      try {
        window.sessionStorage.setItem(
          'scripten_reply_draft_' + state.order.id,
          JSON.stringify({
            contraUrl: state.contraUrl,
            note: state.note,
            mode: state.mode,
          })
        );
      } catch (_ignoreSaveErr) {}
    }

    syncFromUrl();

    function showStatus(msg, isError) {
      statusBox.textContent = msg;
      statusBox.classList.toggle('error', Boolean(isError));
      statusBox.classList.add('visible');
    }

    function getSafeTargetEmail() {
      return sanitizeSingleEmail(state.order.e);
    }

    function validateBeforeCopy() {
      var check = sanitizeContraUrl(state.contraUrl);
      if (state.contraUrl.trim() && !check.valid) {
        showStatus(
          'Invalid Contra URL — enter a full https://contra.com/... link (or clear the field) before copying.',
          true
        );
        contraInput.focus();
        return false;
      }
      if (!getSafeTargetEmail()) {
        showStatus('Client Email is invalid — fix it under Edit Order / Scope Details first.', true);
        ovEmail.focus();
        return false;
      }
      return true;
    }

    function render() {
      var subject = buildSubject(state);
      var plain = buildPlainText(state);
      var previewHtml = buildEmailHtml(state, '/brand/scripten-s-mark-sm.png');
      var targetEmail = getSafeTargetEmail();

      pillRef.textContent = state.order.id;
      pillTotal.textContent = formatUsd(state.order.tot) + ' USD';
      previewTo.textContent = targetEmail || 'INVALID EMAIL (check Edit Order)';
      previewSubject.textContent = subject;
      previewRoot.innerHTML = previewHtml;

      var mailtoHref = targetEmail
        ? 'mailto:' +
          targetEmail +
          '?subject=' +
          encodeURIComponent(subject) +
          '&body=' +
          encodeURIComponent(plain)
        : '#';
      mailtoBtn.setAttribute('href', mailtoHref);

      var check = sanitizeContraUrl(state.contraUrl);
      if (state.contraUrl.trim() && !check.valid) {
        contraHint.textContent = 'Enter a valid https://contra.com/... link (must start with https://contra.com).';
        contraHint.classList.add('error');
      } else {
        contraHint.textContent = check.url
          ? 'Red CTA button points directly to your Contra checkout link.'
          : 'Paste a valid https://contra.com/... URL to link the red button inside the card. Leave blank to link contra.com/scripten.';
        contraHint.classList.remove('error');
      }
    }

    modeCheckoutBtn.addEventListener('click', function () {
      state.mode = 'checkout';
      modeCheckoutBtn.classList.add('active');
      modeCheckoutBtn.setAttribute('aria-selected', 'true');
      modeFollowupBtn.classList.remove('active');
      modeFollowupBtn.setAttribute('aria-selected', 'false');
      persistDraftState();
      render();
    });

    modeFollowupBtn.addEventListener('click', function () {
      state.mode = 'followup';
      modeFollowupBtn.classList.add('active');
      modeFollowupBtn.setAttribute('aria-selected', 'true');
      modeCheckoutBtn.classList.remove('active');
      modeCheckoutBtn.setAttribute('aria-selected', 'false');
      persistDraftState();
      render();
    });

    contraInput.addEventListener('input', function () {
      state.contraUrl = contraInput.value;
      persistDraftState();
      render();
    });

    noteInput.addEventListener('input', function () {
      state.note = noteInput.value;
      persistDraftState();
      render();
    });

    ovId.addEventListener('input', function () {
      state.order.id = ovId.value.replace(/[\0\r\n]/g, ' ').slice(0, 40) || DEFAULT_ORDER.id;
      render();
    });
    ovId.addEventListener('blur', function () {
      var clean = safeStr(ovId.value, DEFAULT_ORDER.id, 40);
      ovId.value = clean;
      state.order.id = clean;
      render();
    });
    ovTotal.addEventListener('input', function () {
      state.order.tot = safeNum(ovTotal.value, 0, 100000);
      render();
    });
    ovName.addEventListener('input', function () {
      state.order.n = ovName.value.replace(/[\0\r\n]/g, ' ').slice(0, 80) || DEFAULT_ORDER.n;
      render();
    });
    ovName.addEventListener('blur', function () {
      var clean = safeStr(ovName.value, DEFAULT_ORDER.n, 80);
      ovName.value = clean;
      state.order.n = clean;
      render();
    });
    ovEmail.addEventListener('input', function () {
      state.order.e = ovEmail.value;
      render();
    });
    ovProject.addEventListener('input', function () {
      state.order.t = ovProject.value.replace(/[\0\r\n]/g, ' ').slice(0, 100) || DEFAULT_ORDER.t;
      render();
    });
    ovProject.addEventListener('blur', function () {
      var clean = safeStr(ovProject.value, DEFAULT_ORDER.t, 100);
      ovProject.value = clean;
      state.order.t = clean;
      render();
    });
    ovDue.addEventListener('input', function () {
      state.order.due = ovDue.value.replace(/[\0\r\n]/g, ' ').slice(0, 24) || DEFAULT_ORDER.due;
      render();
    });
    ovDue.addEventListener('blur', function () {
      var clean = safeStr(ovDue.value, DEFAULT_ORDER.due, 24);
      ovDue.value = clean;
      state.order.due = clean;
      render();
    });

    mailtoBtn.addEventListener('click', function (e) {
      if (!validateBeforeCopy()) {
        e.preventDefault();
      }
    });

    copyComposeBtn.addEventListener('click', function () {
      if (!validateBeforeCopy()) return;
      var targetEmail = getSafeTargetEmail();
      var subject = buildSubject(state);
      var mailtoDraftUrl = 'mailto:' + targetEmail + '?subject=' + encodeURIComponent(subject);
      copyCardToClipboard(
        state,
        function () {
          persistDraftState();
          copyComposeBtn.classList.add('copied');
          copyComposeBtn.textContent = 'Copied! Opening Email Draft — Press Ctrl+V';
          showStatus(
            'Card copied! When Outlook opens: press Ctrl+V in the email box (if old text is inside, press Ctrl+A then Backspace first, then Ctrl+V).'
          );
          window.location.href = mailtoDraftUrl;
          window.setTimeout(function () {
            copyComposeBtn.classList.remove('copied');
            copyComposeBtn.textContent = '2. Copy Card & Open Email Draft';
          }, 3400);
        },
        function () {
          showStatus('Clipboard permission blocked — select the preview card and press Ctrl+C.', true);
        }
      );
    });

    copyRichBtn.addEventListener('click', function () {
      if (!validateBeforeCopy()) return;
      copyCardToClipboard(
        state,
        function () {
          copyRichBtn.textContent = 'Copied Card!';
          showStatus(
            'Card copied! Press Ctrl+V inside your Outlook email body (Subject: ' +
              buildSubject(state) +
              ').'
          );
          window.setTimeout(function () {
            copyRichBtn.textContent = 'Copy Card Only';
          }, 3400);
        },
        function () {
          showStatus('Clipboard permission blocked — select the preview card and press Ctrl+C.', true);
        }
      );
    });

    window.addEventListener('hashchange', function () {
      state.contraUrl = '';
      state.note = '';
      contraInput.value = '';
      noteInput.value = '';
      syncFromUrl();
      render();
    });

    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
