import {
  buildProductionBriefText,
  calculateOrderQuote,
  clampString,
  DELIVERABLE_FORMATS,
  isValidHttpUrl,
  isValidSingleEmail,
  ORDER_INPUT_LIMITS,
  parseScriptMetrics,
  sanitizeSheetCell,
  VOCAL_TONES,
  type AddonId,
  type DeliverableFormatId,
  type FestivalAudienceId,
  type ServiceCategoryId,
  type UsageRightsId,
  type VocalToneId,
} from '../../shared/orderContract';
import {
  incrementWindowCounter,
  isAllowedOrigin,
  isCrossSiteFetch,
  isNonceBurned,
  jsonNoStore,
  markNonceBurned,
  sha256HexEdge,
  verifyChallengeToken,
  type ShieldSecretEnv,
} from '../../shared/edgeShieldCrypto';
import {
  buildPowChallengeInput,
  hasLeadingZeroBits,
  isDisposableEmailDomain,
} from '../../shared/silentShieldContract';

interface PagesEnv extends ShieldSecretEnv {
  GAS_WEBHOOK_URL?: string;
}

interface PagesContext {
  request: Request;
  env: PagesEnv;
}

function isValidPdfBase64(b64: string): boolean {
  if (!b64 || b64.length > 1_750_000) return false;
  if (!/^[A-Za-z0-9+/=]+$/.test(b64)) return false;
  try {
    const head = atob(b64.slice(0, 16));
    return head.startsWith('%PDF-');
  } catch {
    return false;
  }
}

async function verifyLegacyTurnstile(
  secret: string | undefined,
  token: string,
  ip: string
): Promise<boolean> {
  if (!secret || !token) return false;
  try {
    const body = new URLSearchParams({ secret, response: token, remoteip: ip });
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
    });
    if (!res.ok) return false;
    const outcome = (await res.json()) as { success?: boolean };
    return Boolean(outcome.success);
  } catch {
    return false;
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  const origin = request.headers.get('Origin');
  if (!isAllowedOrigin(origin) || isCrossSiteFetch(request)) {
    return jsonNoStore({ ok: false, error: 'forbidden_origin' }, 403);
  }

  const contentLength = Number(request.headers.get('Content-Length') || 0);
  if (contentLength > 2_500_000) {
    return jsonNoStore({ ok: false, error: 'payload_too_large' }, 413);
  }

  const clientIp = request.headers.get('CF-Connecting-IP') || '0.0.0.0';
  const rawBurst = await incrementWindowCounter('orders_raw_ip', clientIp, 600);
  if (rawBurst > 30) {
    return jsonNoStore({ ok: false, error: 'rate_limit_exceeded' }, 429);
  }

  let body: Record<string, unknown>;
  try {
    const rawText = await request.text();
    if (rawText.length > 2_500_000) {
      return jsonNoStore({ ok: false, error: 'payload_too_large' }, 413);
    }
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonNoStore({ ok: false, error: 'invalid_json' }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return jsonNoStore({ ok: false, error: 'invalid_json' }, 400);
  }

  // Invisible offscreen honeypot trap (empty for real humans, populated by form-scraping bots)
  const studioRefToken = clampString(body.studioRefToken, 120);
  if (studioRefToken) {
    return jsonNoStore({ ok: false, error: 'shield_verification_failed' }, 403);
  }

  const clientInput = (body.client && typeof body.client === 'object'
    ? body.client
    : {}) as Record<string, unknown>;
  const projectInput = (body.project && typeof body.project === 'object'
    ? body.project
    : {}) as Record<string, unknown>;

  const clientName = clampString(clientInput.name, ORDER_INPUT_LIMITS.clientName);
  const clientEmail = clampString(clientInput.email, ORDER_INPUT_LIMITS.clientEmail);
  const rawInvoiceId = clampString(body.invoiceId, 40).toUpperCase();

  // Verify invisible HMAC-signed proof-of-work shield (or active legacy Turnstile token during rollout)
  const challengeToken = clampString(body.challengeToken, 2048);
  const powNonce = clampString(body.powNonce, 64);
  const legacyTurnstileToken = clampString(body.turnstileToken, 2048);

  let challengeNonceForUpstream = '';

  if (challengeToken) {
    const verified = await verifyChallengeToken(env, challengeToken);
    if (!verified.ok) {
      const status = verified.error === 'shield_not_configured' ? 503 : 403;
      return jsonNoStore({ ok: false, error: verified.error }, status);
    }

    if (await isNonceBurned(verified.payload.n)) {
      return jsonNoStore({ ok: false, error: 'challenge_replay' }, 403);
    }

    if (!powNonce || !rawInvoiceId || !clientEmail) {
      return jsonNoStore({ ok: false, error: 'challenge_pow_invalid' }, 403);
    }

    const powDigest = await sha256HexEdge(
      buildPowChallengeInput(challengeToken, rawInvoiceId, clientEmail, powNonce)
    );
    if (!hasLeadingZeroBits(powDigest, verified.payload.d)) {
      return jsonNoStore({ ok: false, error: 'challenge_pow_invalid' }, 403);
    }

    challengeNonceForUpstream = verified.payload.n;
    await markNonceBurned(verified.payload.n);
  } else if (legacyTurnstileToken && env.TURNSTILE_SECRET_KEY) {
    const legacyOk = await verifyLegacyTurnstile(
      env.TURNSTILE_SECRET_KEY,
      legacyTurnstileToken,
      clientIp
    );
    if (!legacyOk) {
      return jsonNoStore({ ok: false, error: 'shield_verification_failed' }, 403);
    }
  } else {
    return jsonNoStore({ ok: false, error: 'shield_verification_failed' }, 403);
  }

  if (body.acceptedTerms !== true) {
    return jsonNoStore({ ok: false, error: 'terms_acceptance_required' }, 400);
  }

  const companyName = clampString(clientInput.company, ORDER_INPUT_LIMITS.companyName);
  const vatOrTaxId = clampString(clientInput.vatOrTaxId, ORDER_INPUT_LIMITS.vatOrTaxId);

  if (clientName.length < 2) {
    return jsonNoStore({ ok: false, error: 'invalid_client_name' }, 400);
  }
  if (!isValidSingleEmail(clientEmail)) {
    return jsonNoStore({ ok: false, error: 'invalid_client_email' }, 400);
  }
  if (isDisposableEmailDomain(clientEmail)) {
    return jsonNoStore({ ok: false, error: 'disposable_email_not_allowed' }, 400);
  }

  const projectTitle = clampString(projectInput.title, ORDER_INPUT_LIMITS.projectTitle);
  const deliveryDate = clampString(projectInput.deliveryDate, 20);
  if (projectTitle.length < 2 || !/^\d{4}-\d{2}-\d{2}$/.test(deliveryDate)) {
    return jsonNoStore({ ok: false, error: 'invalid_project_details' }, 400);
  }

  // Commercial-safe edge rate limits applied after challenge verification
  const verifiedIpCount = await incrementWindowCounter('orders_verified_ip', clientIp, 600);
  if (verifiedIpCount > 15) {
    return jsonNoStore({ ok: false, error: 'rate_limit_exceeded' }, 429);
  }
  const emailHash = (await sha256HexEdge(clientEmail.toLowerCase())).slice(0, 24);
  const emailCount = await incrementWindowCounter('orders_email', emailHash, 3600);
  if (emailCount > 12) {
    return jsonNoStore({ ok: false, error: 'rate_limit_exceeded' }, 429);
  }

  const categoryIdRaw = clampString(projectInput.categoryId, 24);
  const categoryId: ServiceCategoryId =
    categoryIdRaw === 'festivals' || categoryIdRaw === 'documentary' ? categoryIdRaw : 'ads';

  const audienceRaw = clampString(projectInput.festivalAudienceId, 32);
  const festivalAudienceId: FestivalAudienceId =
    audienceRaw === 'club_under_1k' ||
    audienceRaw === 'stage_1k_3k' ||
    audienceRaw === 'festival_3k_7k' ||
    audienceRaw === 'arena_7k_20k'
      ? audienceRaw
      : 'stage_1k_3k';

  const usageRaw = clampString(projectInput.usageId, 24);
  const usageId: UsageRightsId =
    usageRaw === 'standard' || usageRaw === 'broadcast' ? usageRaw : 'commercial';

  const toneRaw = clampString(projectInput.toneId, 32) as VocalToneId;
  const toneSpec = VOCAL_TONES.find((t) => t.id === toneRaw) ?? VOCAL_TONES[0];

  const formatRaw = clampString(projectInput.formatId, 32) as DeliverableFormatId;
  const formatSpec = DELIVERABLE_FORMATS.find((f) => f.id === formatRaw) ?? DELIVERABLE_FORMATS[0];

  const addonsInput = Array.isArray(projectInput.addons) ? projectInput.addons : [];
  const validAddons: AddonId[] = addonsInput
    .map((id) => clampString(id, 32) as AddonId)
    .filter((id) =>
      ['rush_24h', 'music_bed_mix', 'music_sound_mix', 'video_sync', 'split_files'].includes(id)
    );

  const requestedWordCount = Number(projectInput.billedWords ?? 0);
  const requestedTracks = Number(projectInput.tracks ?? 1);
  const scriptText = clampString(projectInput.scriptText, ORDER_INPUT_LIMITS.scriptText);
  const pronunciationNotes = clampString(
    projectInput.pronunciationNotes,
    ORDER_INPUT_LIMITS.pronunciationNotes
  );
  const referenceUrl = clampString(projectInput.referenceUrl, ORDER_INPUT_LIMITS.referenceUrl);

  if (!isValidHttpUrl(referenceUrl)) {
    return jsonNoStore({ ok: false, error: 'invalid_reference_url' }, 400);
  }

  const metrics = parseScriptMetrics(scriptText, categoryId);
  const authoritativeWordCount = Math.max(requestedWordCount || 0, metrics.wordCount);
  const serverQuote = calculateOrderQuote({
    categoryId,
    festivalAudienceId,
    wordCount: authoritativeWordCount,
    festivalTrackCount: requestedTracks,
    usageId,
    addons: validAddons,
  });

  const invoiceId = /^INV-SCR-\d{6}-[A-Z0-9]{4,10}$/.test(rawInvoiceId)
    ? rawInvoiceId
    : `INV-SCR-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${crypto
        .randomUUID()
        .slice(0, 6)
        .toUpperCase()}`;

  const issueDate = clampString(body.issueDate, 40) || new Date().toISOString().slice(0, 10);

  const pdfBase64 = typeof body.pdfBase64 === 'string' ? body.pdfBase64.trim() : '';
  let fileName = clampString(body.fileName, 100).replace(/[^A-Za-z0-9._-]/g, '_');
  if (!/^INV-SCR-[A-Z0-9_-]+\.pdf$/i.test(fileName)) {
    fileName = `${invoiceId}.pdf`;
  }
  if (pdfBase64) {
    if (!isValidPdfBase64(pdfBase64)) {
      return jsonNoStore({ ok: false, error: 'invalid_pdf_attachment' }, 400);
    }
  } else {
    fileName = '';
  }

  const briefText = buildProductionBriefText({
    invoiceId,
    projectTitle,
    clientName,
    clientEmail,
    companyName,
    deliveryDate,
    toneLabel: toneSpec.label,
    formatLabel: formatSpec.label,
    quote: serverQuote,
    metrics,
    scriptText,
    pronunciationNotes,
    referenceUrl,
  });

  const turnaround = serverQuote.addonsSelected.some((a) => a.label.includes('Express Priority'))
    ? '12–24 hours Express'
    : serverQuote.category.defaultTurnaround;

  const upstreamPayload = {
    secret: env.GAS_SHARED_SECRET || undefined,
    challengeNonce: challengeNonceForUpstream || undefined,
    invoiceId: sanitizeSheetCell(invoiceId, 40),
    issueDate: sanitizeSheetCell(issueDate, 40),
    studioTotalUsd: serverQuote.studioTotalUsd,
    contraEstimateUsd: `${serverQuote.estTotalWithContraLowUsd}-${serverQuote.estTotalWithContraHighUsd}`,
    client: {
      name: sanitizeSheetCell(clientName, ORDER_INPUT_LIMITS.clientName),
      email: clientEmail,
      company: sanitizeSheetCell(companyName, ORDER_INPUT_LIMITS.companyName),
      vatOrTaxId: sanitizeSheetCell(vatOrTaxId, ORDER_INPUT_LIMITS.vatOrTaxId),
    },
    project: {
      title: sanitizeSheetCell(projectTitle, ORDER_INPUT_LIMITS.projectTitle),
      category: sanitizeSheetCell(serverQuote.category.label, 80),
      audienceSize: sanitizeSheetCell(
        serverQuote.audienceTier ? serverQuote.audienceTier.label : 'Standard',
        120
      ),
      billedWords: serverQuote.billedWords,
      tracks: serverQuote.festivalTrackCount,
      turnaround,
      deliveryDate,
    },
    briefText: sanitizeSheetCell(briefText, 45000),
    fileName,
    pdfBase64: pdfBase64 || undefined,
  };

  const targetUrl = env.GAS_WEBHOOK_URL;
  if (!targetUrl) {
    return jsonNoStore({ ok: false, error: 'webhook_not_configured' }, 503);
  }
  try {
    const upstreamRes = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(upstreamPayload),
    });

    if (!upstreamRes.ok) {
      return jsonNoStore({ ok: false, error: 'upstream_webhook_error' }, 502);
    }

    let upstreamJson: { ok?: boolean } | null = null;
    try {
      upstreamJson = (await upstreamRes.json()) as { ok?: boolean };
    } catch {
      upstreamJson = null;
    }

    if (upstreamJson && upstreamJson.ok === false) {
      return jsonNoStore({ ok: false, error: 'upstream_rejected' }, 502);
    }

    return jsonNoStore({
      ok: true,
      invoiceId,
      studioTotalUsd: serverQuote.studioTotalUsd,
      billedWords: serverQuote.billedWords,
    });
  } catch {
    return jsonNoStore({ ok: false, error: 'upstream_network_error' }, 502);
  }
}

export async function onRequestGet(): Promise<Response> {
  return jsonNoStore({ ok: false, error: 'method_not_allowed' }, 405);
}
