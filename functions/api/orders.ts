import {
  ALL_VALID_ADDON_IDS,
  buildProductionBriefText,
  calculateOrderQuote,
  clampString,
  DELIVERABLE_FORMATS,
  isValidDeliveryDateIso,
  isValidHttpUrl,
  isValidSingleEmail,
  ORDER_INPUT_LIMITS,
  parseScriptMetrics,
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

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  const origin = request.headers.get('Origin');
  if (!origin || !isAllowedOrigin(origin, request.url) || isCrossSiteFetch(request)) {
    return jsonNoStore({ ok: false, error: 'forbidden_origin' }, 403);
  }

  if (!env.GAS_WEBHOOK_URL || !env.GAS_SHARED_SECRET) {
    return jsonNoStore({ ok: false, error: 'webhook_not_configured' }, 503);
  }

  const contentLength = Number(request.headers.get('Content-Length') || 0);
  if (contentLength > 600_000) {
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
    if (rawText.length > 600_000) {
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

  // Verify invisible IP-bound HMAC + payload-bound proof-of-work challenge
  const challengeToken = clampString(body.challengeToken, 2048);
  const powNonce = clampString(body.powNonce, 64);
  if (!challengeToken) {
    return jsonNoStore({ ok: false, error: 'shield_verification_failed' }, 403);
  }

  const verified = await verifyChallengeToken(env, challengeToken);
  if (!verified.ok) {
    const status = verified.error === 'shield_not_configured' ? 503 : 403;
    return jsonNoStore({ ok: false, error: verified.error }, status);
  }

  const expectedIpTag = (await sha256HexEdge(`ip:${clientIp}`)).slice(0, 12);
  if (verified.payload.ipTag && verified.payload.ipTag !== expectedIpTag) {
    // Transparent auto-refresh in client helper when mobile network IP rotates
    return jsonNoStore({ ok: false, error: 'challenge_expired' }, 403);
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

  const challengeNonceForUpstream = verified.payload.n;

  if (body.acceptedTerms !== true) {
    return jsonNoStore({ ok: false, error: 'terms_acceptance_required' }, 400);
  }

  const companyName = clampString(clientInput.company, ORDER_INPUT_LIMITS.companyName);
  const vatOrTaxId = clampString(clientInput.vatOrTaxId, ORDER_INPUT_LIMITS.vatOrTaxId);
  const rawSig = typeof clientInput.signatureDataUrl === 'string' ? clientInput.signatureDataUrl.trim() : '';
  const signatureDataUrl = /^data:image\/png;base64,[A-Za-z0-9+/=]{16,85000}$/.test(rawSig) ? rawSig : '';

  if (clientName.length < 2) {
    return jsonNoStore({ ok: false, error: 'invalid_client_name' }, 400);
  }
  if (!isValidSingleEmail(clientEmail)) {
    return jsonNoStore({ ok: false, error: 'invalid_client_email' }, 400);
  }
  if (isDisposableEmailDomain(clientEmail)) {
    return jsonNoStore({ ok: false, error: 'disposable_email_not_allowed' }, 400);
  }

  const addonsInput = Array.isArray(projectInput.addons) ? projectInput.addons : [];
  const validAddons: AddonId[] = addonsInput
    .map((id) => clampString(id, 32) as AddonId)
    .filter((id): id is AddonId => (ALL_VALID_ADDON_IDS as readonly string[]).includes(id));
  const hasExpressRush = validAddons.includes('rush_24h');

  const projectTitle = clampString(projectInput.title, ORDER_INPUT_LIMITS.projectTitle);
  const deliveryDate = clampString(projectInput.deliveryDate, 20);
  if (projectTitle.length < 2) {
    return jsonNoStore({ ok: false, error: 'invalid_project_details' }, 400);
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
    usageRaw === 'commercial' || usageRaw === 'paid_3m' || usageRaw === 'broadcast'
      ? usageRaw
      : 'standard';

  const toneRaw = clampString(projectInput.toneId, 32) as VocalToneId;
  const toneSpec = VOCAL_TONES.find((t) => t.id === toneRaw) ?? VOCAL_TONES[0];

  const formatRaw = clampString(projectInput.formatId, 32) as DeliverableFormatId;
  const formatSpec = DELIVERABLE_FORMATS.find((f) => f.id === formatRaw) ?? DELIVERABLE_FORMATS[0];

  // Reject Infinity / NaN poisoning on billedWords strictly before pricing & SLA calculation
  const rawRequestedWords = projectInput.billedWords;
  const parsedRequestedWords =
    rawRequestedWords === undefined || rawRequestedWords === null ? 0 : Number(rawRequestedWords);
  if (!Number.isFinite(parsedRequestedWords) || parsedRequestedWords < 0) {
    return jsonNoStore({ ok: false, error: 'invalid_word_count' }, 400);
  }
  const safeRequestedWords = Math.min(25000, Math.round(parsedRequestedWords));

  const parsedTracks = Number(projectInput.tracks ?? 1);
  const safeTracks = Number.isFinite(parsedTracks) ? Math.max(1, Math.min(20, Math.round(parsedTracks))) : 1;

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
  const authoritativeWordCount = Math.max(safeRequestedWords, metrics.wordCount);

  if (!isValidDeliveryDateIso(deliveryDate, hasExpressRush, Date.now(), 14, authoritativeWordCount)) {
    return jsonNoStore({ ok: false, error: 'invalid_delivery_date' }, 400);
  }

  // Commercial-safe edge rate limits applied strictly after PoW + schema validation
  const verifiedIpCount = await incrementWindowCounter('orders_verified_ip', clientIp, 600);
  if (verifiedIpCount > 15) {
    return jsonNoStore({ ok: false, error: 'rate_limit_exceeded' }, 429);
  }
  const emailHash = (await sha256HexEdge(clientEmail.toLowerCase())).slice(0, 24);
  const emailCount = await incrementWindowCounter('orders_email', emailHash, 3600);
  if (emailCount > 12) {
    return jsonNoStore({ ok: false, error: 'rate_limit_exceeded' }, 429);
  }

  // Burn challenge nonce strictly after all validation & rate limits pass so 400 typos remain retryable
  await markNonceBurned(verified.payload.n);

  const serverQuote = calculateOrderQuote({
    categoryId,
    festivalAudienceId,
    wordCount: authoritativeWordCount,
    festivalTrackCount: safeTracks,
    usageId,
    addons: validAddons,
  });

  const invoiceId = /^INV-SCR-\d{6}-[A-Z0-9]{4,10}$/.test(rawInvoiceId)
    ? rawInvoiceId
    : `INV-SCR-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${crypto
        .randomUUID()
        .slice(0, 6)
        .toUpperCase()}`;

  // Always mint issueDate server-side (never trust client-supplied backdated issueDate)
  const issueDate = new Date().toISOString().slice(0, 10);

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

  const turnaround =
    hasExpressRush && serverQuote.rushEligible
      ? '24h Priority Rush'
      : serverQuote.standardTurnaroundLabel;

  // Never trust or relay client pdfBase64 attachments; Code.gs generates authoritative server PDF
  const upstreamPayload = {
    secret: env.GAS_SHARED_SECRET,
    challengeNonce: challengeNonceForUpstream,
    invoiceId,
    issueDate,
    studioTotalUsd: serverQuote.studioTotalUsd,
    lineItems: serverQuote.lineItems,
    client: {
      name: clientName,
      email: clientEmail,
      company: companyName,
      vatOrTaxId,
      signatureDataUrl,
    },
    project: {
      title: projectTitle,
      category: serverQuote.category.label,
      audienceSize: serverQuote.audienceTier ? serverQuote.audienceTier.label : 'Standard',
      tone: toneSpec.label,
      format: formatSpec.label,
      licensing: serverQuote.usageTier.label,
      billedWords: serverQuote.billedWords,
      scriptWordCount: metrics.wordCount,
      estDurationLabel: metrics.estimatedDurationLabel,
      tracks: serverQuote.festivalTrackCount,
      turnaround,
      deliveryDate,
      pronunciationNotes:
        pronunciationNotes || (metrics.pronunciationNotes.length > 0 ? metrics.pronunciationNotes.join(', ') : ''),
      referenceUrl,
      scriptText: scriptText.slice(0, ORDER_INPUT_LIMITS.briefScriptEmailMax),
    },
    briefText,
  };

  const ac = new AbortController();
  const timeoutId = setTimeout(() => ac.abort(), 24000);
  try {
    const upstreamRes = await fetch(env.GAS_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(upstreamPayload),
      signal: ac.signal,
    });

    if (!upstreamRes.ok) {
      return jsonNoStore({ ok: false, error: 'upstream_webhook_error' }, 502);
    }

    const upstreamCt = upstreamRes.headers.get('content-type') || '';
    if (!upstreamCt.includes('application/json')) {
      return jsonNoStore({ ok: false, error: 'upstream_invalid_response' }, 502);
    }

    let upstreamJson: { ok?: boolean } | null = null;
    try {
      upstreamJson = (await upstreamRes.json()) as { ok?: boolean };
    } catch {
      return jsonNoStore({ ok: false, error: 'upstream_invalid_response' }, 502);
    }

    if (!upstreamJson || upstreamJson.ok !== true) {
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
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function onRequestGet(): Promise<Response> {
  return jsonNoStore({ ok: false, error: 'method_not_allowed' }, 405);
}
