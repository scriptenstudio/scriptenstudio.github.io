export type ServiceCategoryId = 'ads' | 'festivals' | 'documentary';

export type FestivalAudienceId =
  | 'club_under_1k'
  | 'stage_1k_3k'
  | 'festival_3k_7k'
  | 'arena_7k_20k';

export type UsageRightsId = 'standard' | 'commercial' | 'broadcast';

export type DeliverableFormatId = 'wav_mp3_both' | 'dry_wav_only';

export type VocalToneId =
  | 'commercial_confident'
  | 'festival_hype'
  | 'documentary_deep'
  | 'dramatic_promo';

export type AddonId =
  | 'rush_24h'
  | 'music_bed_mix'
  | 'music_sound_mix'
  | 'video_sync'
  | 'split_files';

export const ORDER_INPUT_LIMITS = {
  projectTitle: 140,
  clientName: 100,
  clientEmail: 160,
  companyName: 140,
  vatOrTaxId: 64,
  pronunciationNotes: 600,
  referenceUrl: 300,
  scriptText: 60000,
  briefScriptEmailMax: 35000,
  pdfScriptMax: 45000,
} as const;

export interface ServiceCategorySpec {
  id: ServiceCategoryId;
  label: string;
  sublabel: string;
  basePriceUsd: number;
  baseWords: number;
  extraWordBlock: number;
  extraWordPriceUsd: number;
  defaultTurnaround: string;
}

export interface FestivalAudienceTier {
  id: FestivalAudienceId;
  label: string;
  sublabel: string;
  basePriceUsd: number;
  badge: string;
}

export const FESTIVAL_AUDIENCE_TIERS: FestivalAudienceTier[] = [
  {
    id: 'club_under_1k',
    label: 'Up to 1,000 Guests — Club / Intimate Venue',
    sublabel: 'Club nights & intimate showcases (up to 100 words · single-event PA included)',
    basePriceUsd: 150,
    badge: '$150 base',
  },
  {
    id: 'stage_1k_3k',
    label: '1,000 – 3,000 Guests — Regional Event / Stage',
    sublabel: 'Mid-size concerts & regional stages (up to 100 words · single-event PA included)',
    basePriceUsd: 320,
    badge: '$320 base',
  },
  {
    id: 'festival_3k_7k',
    label: '3,000 – 7,500 Guests — Major Festival (~5k Crowd)',
    sublabel: 'Mainstage openings & headline walkouts (up to 100 words · single-event PA included)',
    basePriceUsd: 520,
    badge: '$520 base',
  },
  {
    id: 'arena_7k_20k',
    label: '7,500 – 20,000+ Guests — Arena / Mega Mainstage',
    sublabel: 'Large outdoor festivals & arena tours (up to 100 words · single-event PA included)',
    basePriceUsd: 790,
    badge: '$790 base',
  },
];

export const SERVICE_CATEGORIES: ServiceCategorySpec[] = [
  {
    id: 'ads',
    label: 'Ads & Commercials',
    sublabel: 'TV, Radio & Digital Spots · $100 (100 words) + $15 per 100 words',
    basePriceUsd: 100,
    baseWords: 100,
    extraWordBlock: 100,
    extraWordPriceUsd: 15,
    defaultTurnaround: '48 hours',
  },
  {
    id: 'festivals',
    label: 'Festivals & Live Events',
    sublabel: 'Openers, DJ Drops & Walkouts · Scaled by Crowd ($150–$790)',
    basePriceUsd: 150,
    baseWords: 100,
    extraWordBlock: 100,
    extraWordPriceUsd: 15,
    defaultTurnaround: '48 hours',
  },
  {
    id: 'documentary',
    label: 'Documentary & Narration',
    sublabel: 'YouTube Docs, Essays & Film · $110 (500 words) + $45 per 500 words',
    basePriceUsd: 110,
    baseWords: 500,
    extraWordBlock: 500,
    extraWordPriceUsd: 45,
    defaultTurnaround: '48 hours',
  },
];

export interface UsageRightsSpec {
  id: UsageRightsId;
  label: string;
  sublabel: string;
  priceUsd: number;
  badge: string;
  contractText: string;
}

export const USAGE_RIGHTS_TIERS: UsageRightsSpec[] = [
  {
    id: 'standard',
    label: 'Internal Draft / Single-Event Live Venue PA (Festivals)',
    sublabel: 'Private pitches, internal agency drafts, or live on-site festival PA playback',
    priceUsd: 0,
    badge: 'Included',
    contractText: 'Non-commercial evaluation or single-event live festival PA playback.',
  },
  {
    id: 'commercial',
    label: 'Commercial Rights (Web, Organic Social & Aftermovies)',
    sublabel: 'Business websites, organic YouTube/Instagram reels & online brand channels',
    priceUsd: 50,
    badge: '+$50',
    contractText: 'Non-paid business websites, organic social media & online festival aftermovies.',
  },
  {
    id: 'broadcast',
    label: 'Paid Ads & Broadcast Rights (Meta/YouTube Ads, TV & Radio)',
    sublabel: 'Paid social campaigns, terrestrial TV/radio & commercial media buys (1 year)',
    priceUsd: 120,
    badge: '+$120',
    contractText: '1-Year Paid Digital Ads, Terrestrial TV/Radio & Commercial Broadcast license.',
  },
];

export const VOCAL_TONES: { id: VocalToneId; label: string; sublabel: string }[] = [
  {
    id: 'commercial_confident',
    label: 'Natural & Confident Commercial Read',
    sublabel: 'Neutral English · Steady, conversational clarity for ads and brand spots',
  },
  {
    id: 'festival_hype',
    label: 'Mainstage Live Event & DJ Hype',
    sublabel: 'Neutral English · Big-room punch for festival openers and artist walkouts',
  },
  {
    id: 'documentary_deep',
    label: 'Low Documentary Storyteller',
    sublabel: 'Neutral English · Calm, unhurried baritone pacing for long-form YouTube & film',
  },
  {
    id: 'dramatic_promo',
    label: 'Trailer & Promo Deep Register',
    sublabel: 'Neutral English · Heavy low-end presence with deliberate dramatic pauses',
  },
];

export const DELIVERABLE_FORMATS: { id: DeliverableFormatId; label: string; sublabel: string }[] = [
  {
    id: 'wav_mp3_both',
    label: '48kHz / 24-Bit Clean Voice WAV + 320kbps MP3',
    sublabel: 'Isolated voice cleaned & leveled in Adobe Audition (matches site reels · Default)',
  },
  {
    id: 'dry_wav_only',
    label: 'Raw Unprocessed Booth WAV + Audition-Clean WAV',
    sublabel: 'Includes untouched dry booth recording alongside clean broadcast-ready WAV',
  },
];

export const STUDIO_ADDONS: {
  id: AddonId;
  label: string;
  detail: string;
  priceUsd: number;
}[] = [
  {
    id: 'rush_24h',
    label: '12–24h Express Priority Delivery',
    detail: 'Same-day or next-morning priority recording & file delivery',
    priceUsd: 100,
  },
  {
    id: 'split_files',
    label: 'Cue-Named Split Audio Files',
    detail: 'Exported as individually named WAV cuts per slide or script section',
    priceUsd: 25,
  },
  {
    id: 'video_sync',
    label: 'Optional: Time-Synced Voice to Video',
    detail: 'Voice pacing and timed pauses cut to match your picture lock or rough edit',
    priceUsd: 45,
  },
  {
    id: 'music_bed_mix',
    label: 'Optional: Background Music Bed + Vocal Mix',
    detail: 'Licensed music track ducked cleanly behind the voiceover recording',
    priceUsd: 120,
  },
  {
    id: 'music_sound_mix',
    label: 'Optional: Full Music, SFX & Stereo Final Mix',
    detail: 'Custom-scored bed, cinematic impacts & finished stereo mixdown',
    priceUsd: 650,
  },
];

export const LEGAL_CLAUSES: string[] = [
  '1. Non-Refundable Recording Work: Bookings are final and non-refundable once studio recording begins or initial audio files are delivered.',
  '2. Included Pickups: Two (2) free pickup rounds are included within 7 days for tone, pacing, or pronunciation adjustments on the original booked script.',
  '3. Script Changes & Re-Records: Post-booking script rewrites or new lines are billed at standard word-count rates. Previously purchased Commercial or Broadcast rights remain valid without being recharged.',
];

export const RIGHTS_POLICY_POINTS: string[] = [
  'Commercial & Broadcast licenses activate upon full cleared payment.',
  'International independent studio booking — client handles any local VAT or withholding obligations.',
  'Strictly human voice performance — excluded from AI voice cloning, TTS synthesis, or dataset training.',
];

export interface ScriptMetrics {
  wordCount: number;
  estimatedDurationLabel: string;
  pronunciationNotes: string[];
}

const CAPS_IGNORE = new Set([
  'I', 'A', 'THE', 'AND', 'OR', 'TO', 'IN', 'ON', 'AT', 'OF', 'FOR', 'WITH', 'BY', 'FROM',
  'ARE', 'YOU', 'WE', 'IS', 'IT', 'US', 'UK', 'EU', 'TV', 'DJ', 'OK', 'FM', 'WAV', 'MP3',
  'LADIES', 'GENTLEMEN', 'MAKE', 'SOME', 'NOISE', 'LIVE', 'RIGHT', 'HERE', 'NOW', 'TONIGHT',
  'STAGE', 'TIME', 'ALL', 'THIS', 'YOUR', 'FEEL', 'INTRO', 'OUTRO', 'CUT',
]);

export function parseScriptMetrics(scriptText: string, categoryId: ServiceCategoryId): ScriptMetrics {
  const cleaned = scriptText.trim();
  const words = cleaned ? cleaned.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;

  const wpm = categoryId === 'festivals' ? 150 : categoryId === 'ads' ? 140 : 148;
  const estSec = wordCount > 0 ? Math.max(5, Math.round((wordCount / wpm) * 60)) : 0;
  const mins = Math.floor(estSec / 60);
  const secs = estSec % 60;
  const estimatedDurationLabel =
    estSec > 0 ? `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}` : '00:00';

  const hints = cleaned.match(/pron(?:ounce|unciation)?[:\s-]+["']?[^"'\n)]+/gi) ?? [];
  const caps = cleaned.match(/\b[A-Z][A-Z0-9-]{2,}\b|[€$£]\d[\d.,]*/g) ?? [];
  const out = new Set<string>();
  for (const raw of [...hints, ...caps]) {
    const t = raw.trim();
    if (!CAPS_IGNORE.has(t.toUpperCase()) && out.size < 6) {
      out.add(t);
    }
  }

  return {
    wordCount,
    estimatedDurationLabel,
    pronunciationNotes: Array.from(out),
  };
}

export interface InvoiceLineItem {
  label: string;
  detail: string;
  amountUsd: number;
  includedTag?: string;
}

export interface OrderSummaryCalculation {
  category: ServiceCategorySpec;
  audienceTier: FestivalAudienceTier | null;
  billedWords: number;
  extraWordBlocks: number;
  extraWordsUsd: number;
  festivalTrackCount: number;
  extraFestivalTracksUsd: number;
  usageTier: UsageRightsSpec;
  addonsSelected: InvoiceLineItem[];
  lineItems: InvoiceLineItem[];
  studioTotalUsd: number;
  contraFeeLowUsd: number;
  contraFeeHighUsd: number;
  estTotalWithContraLowUsd: number;
  estTotalWithContraHighUsd: number;
}

export function calculateOrderQuote(params: {
  categoryId: ServiceCategoryId;
  festivalAudienceId: FestivalAudienceId;
  wordCount: number;
  festivalTrackCount: number;
  usageId: UsageRightsId;
  addons: AddonId[];
}): OrderSummaryCalculation {
  const category = SERVICE_CATEGORIES.find((c) => c.id === params.categoryId) ?? SERVICE_CATEGORIES[0];
  const audienceTier =
    category.id === 'festivals'
      ? FESTIVAL_AUDIENCE_TIERS.find((a) => a.id === params.festivalAudienceId) ??
        FESTIVAL_AUDIENCE_TIERS[1]
      : null;

  const effectiveBasePriceUsd = audienceTier ? audienceTier.basePriceUsd : category.basePriceUsd;

  const rawWords =
    typeof params.wordCount === 'number' && Number.isFinite(params.wordCount)
      ? params.wordCount
      : params.wordCount === Infinity
        ? 25000
        : category.baseWords;
  const clampedWords = Math.min(25000, Math.max(category.baseWords, Math.round(rawWords)));
  const billedWords = clampedWords;
  const extraWords = Math.max(0, billedWords - category.baseWords);
  const extraWordBlocks = extraWords > 0 ? Math.ceil(extraWords / category.extraWordBlock) : 0;
  const extraWordsUsd = extraWordBlocks * category.extraWordPriceUsd;

  const trackCount =
    category.id === 'festivals' ? Math.max(1, Math.min(20, Math.round(params.festivalTrackCount || 1))) : 1;
  const extraFestivalTracksUsd = 0;

  const usageTier = USAGE_RIGHTS_TIERS.find((u) => u.id === params.usageId) ?? USAGE_RIGHTS_TIERS[1];

  const baseTitle = audienceTier
    ? `Festivals & Live Events — ${audienceTier.label.split('—')[0].trim()}`
    : `${category.label} (Base up to ${category.baseWords} words)`;

  const lineItems: InvoiceLineItem[] = [
    {
      label: baseTitle,
      detail: audienceTier
        ? `Includes up to ${category.baseWords} words · Isolated Neutral English voice (Adobe Audition clean WAV + MP3)`
        : 'Isolated Neutral English voiceover · 48kHz / 24-bit WAV + 320kbps MP3',
      amountUsd: effectiveBasePriceUsd,
    },
  ];

  if (extraWordsUsd > 0) {
    lineItems.push({
      label: `Extended Script Volume (Up to ${billedWords} words)`,
      detail: `+${extraWordBlocks} × ${category.extraWordBlock}-word block (+$${category.extraWordPriceUsd} per ${category.extraWordBlock} words)`,
      amountUsd: extraWordsUsd,
    });
  }

  if (category.id === 'festivals' && trackCount > 1) {
    lineItems.push({
      label: `Separate Artist / Stage Tracks (${trackCount} tracks)`,
      detail: `Delivered as ${trackCount} separate cue-named stage WAV files included free`,
      amountUsd: 0,
      includedTag: 'INCLUDED FREE',
    });
  }

  lineItems.push({
    label: `Rights: ${usageTier.label}`,
    detail: usageTier.contractText,
    amountUsd: usageTier.priceUsd,
    includedTag: usageTier.priceUsd === 0 ? 'INCLUDED' : undefined,
  });

  const rawAddons = Array.from(new Set(params.addons));
  const hasFullMix = rawAddons.includes('music_sound_mix');
  const dedupedAddons = hasFullMix
    ? rawAddons.filter((id) => id !== 'music_bed_mix')
    : rawAddons;
  const addonsSelected: InvoiceLineItem[] = [];
  for (const id of dedupedAddons) {
    if (category.id === 'festivals' && id === 'split_files') continue;
    const spec = STUDIO_ADDONS.find((a) => a.id === id);
    if (!spec) continue;
    const item: InvoiceLineItem = {
      label: spec.label,
      detail: spec.detail,
      amountUsd: spec.priceUsd,
    };
    addonsSelected.push(item);
    lineItems.push(item);
  }

  lineItems.push({
    label: 'Pickup & Pronunciation Guarantee',
    detail: '2 complimentary pickup rounds within 7 days (tone, pacing, pronunciation)',
    amountUsd: 0,
    includedTag: 'INCLUDED FREE',
  });

  const studioTotalUsd = lineItems.reduce((sum, li) => sum + li.amountUsd, 0);
  const contraFeeLowUsd = 25;
  const contraFeeHighUsd = 40;

  return {
    category,
    audienceTier,
    billedWords,
    extraWordBlocks,
    extraWordsUsd,
    festivalTrackCount: trackCount,
    extraFestivalTracksUsd,
    usageTier,
    addonsSelected,
    lineItems,
    studioTotalUsd,
    contraFeeLowUsd,
    contraFeeHighUsd,
    estTotalWithContraLowUsd: studioTotalUsd + contraFeeLowUsd,
    estTotalWithContraHighUsd: studioTotalUsd + contraFeeHighUsd,
  };
}

export function isValidSingleEmail(email: string): boolean {
  const clean = email.trim();
  if (!clean || clean.length > ORDER_INPUT_LIMITS.clientEmail) return false;
  if (/[\s,;<>()[\]\\]/.test(clean)) return false;
  return /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(clean);
}

export function isValidHttpUrl(raw: string): boolean {
  const clean = raw.trim();
  if (!clean) return true;
  if (clean.length > ORDER_INPUT_LIMITS.referenceUrl) return false;
  try {
    const parsed = new URL(clean);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/** Prevents Google Sheets / Excel CSV formula execution from untrusted strings */
export function sanitizeSheetCell(input: unknown, maxLen = 1000): string {
  const str = String(input ?? '')
    .replace(/\0/g, '')
    .trim()
    .slice(0, maxLen);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function clampString(input: unknown, maxLen: number): string {
  return String(input ?? '').replace(/\0/g, '').trim().slice(0, maxLen);
}

export function getMinDeliveryDateIso(isExpressRush: boolean, refNowMs = Date.now()): string {
  const daysLead = isExpressRush ? 1 : 2;
  const d = new Date(refNowMs + daysLead * 86_400_000);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function isValidDeliveryDateIso(
  iso: string,
  isExpressRush: boolean,
  refNowMs = Date.now(),
  serverTzAllowanceHours = 0
): boolean {
  const clean = iso.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() + 1 !== m ||
    dt.getUTCDate() !== d
  ) {
    return false;
  }
  const adjustedNow = refNowMs - serverTzAllowanceHours * 3_600_000;
  const minDate = new Date(adjustedNow + (isExpressRush ? 1 : 2) * 86_400_000)
    .toISOString()
    .slice(0, 10);
  return clean >= minDate && clean <= '2035-12-31';
}

export function buildProductionBriefText(params: {
  invoiceId: string;
  projectTitle: string;
  clientName: string;
  clientEmail: string;
  companyName: string;
  deliveryDate: string;
  toneLabel: string;
  formatLabel: string;
  quote: OrderSummaryCalculation;
  metrics: ScriptMetrics;
  scriptText: string;
  pronunciationNotes: string;
  referenceUrl: string;
}): string {
  const lines = [
    `BOOKING REFERENCE: ${params.invoiceId}`,
    `PROJECT: ${params.projectTitle}`,
    `CLIENT: ${params.clientName} (${params.clientEmail})${params.companyName ? ` · ${params.companyName}` : ''}`,
    `TARGET DELIVERY: ${params.deliveryDate}`,
    ``,
    `SPECIFICATION:`,
    `• Service: ${params.quote.category.label}${
      params.quote.audienceTier ? ` (${params.quote.audienceTier.label})` : ''
    }`,
    `• Accent & Tone: Neutral / Transatlantic English · ${params.toneLabel}`,
    `• Scope: Up to ${params.quote.billedWords} words${
      params.quote.category.id === 'festivals'
        ? ` · ${params.quote.festivalTrackCount} audio ${params.quote.festivalTrackCount === 1 ? 'track' : 'tracks'}`
        : ''
    }`,
    `• Deliverable Format: ${params.formatLabel}`,
    `• Licensing Tier: ${params.quote.usageTier.label}`,
    ...(params.quote.addonsSelected.length > 0
      ? params.quote.addonsSelected.map((a) => `• Add-On: ${a.label} (+$${a.amountUsd})`)
      : []),
    ``,
    `STUDIO NET TOTAL: $${params.quote.studioTotalUsd} USD`,
    `SETTLEMENT: Secure Contra payment link + PDF statement sent to ${params.clientEmail} (buyer fee applies at Contra checkout).`,
  ];

  if (params.pronunciationNotes.trim() || params.metrics.pronunciationNotes.length > 0) {
    lines.push(
      '',
      `PRONUNCIATION & DIRECTION NOTES: ${
        params.pronunciationNotes.trim() || params.metrics.pronunciationNotes.join(', ')
      }`
    );
  }
  if (params.referenceUrl.trim() && isValidHttpUrl(params.referenceUrl)) {
    lines.push(`REFERENCE LINK: ${params.referenceUrl.trim()}`);
  }
  if (params.scriptText.trim()) {
    const cleanScript = params.scriptText.trim();
    const maxEmailScript = ORDER_INPUT_LIMITS.briefScriptEmailMax;
    const excerpt =
      cleanScript.length > maxEmailScript
        ? `${cleanScript.slice(0, maxEmailScript)}\n\n[Truncated at ${maxEmailScript} chars for email/sheet cell limits — full brief archived locally.]`
        : cleanScript;
    lines.push('', 'SCRIPT:', excerpt);
  }

  return lines.join('\n');
}
