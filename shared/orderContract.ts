export type ServiceCategoryId = 'ads' | 'festivals' | 'documentary';

export type FestivalAudienceId =
  | 'club_under_1k'
  | 'stage_1k_3k'
  | 'festival_3k_7k'
  | 'arena_7k_20k';

export type UsageRightsId = 'standard' | 'commercial' | 'paid_3m' | 'broadcast';

export type DeliverableFormatId = 'wav_mp3_both' | 'dry_wav_only';

export type VocalToneId =
  | 'commercial_confident'
  | 'festival_hype'
  | 'documentary_deep'
  | 'dramatic_promo';

export type AddonId =
  | 'rush_24h'
  | 'music_bed_mix'
  | 'sfx_impact_mix'
  | 'music_sound_mix'
  | 'video_sync'
  | 'split_files';

export const RUSH_ELIGIBLE_MAX_WORDS = 2500;
export const FESTIVAL_OVERFLOW_TRACK_PRICE_USD = 25;
export const ALL_VALID_ADDON_IDS: readonly AddonId[] = [
  'rush_24h',
  'music_bed_mix',
  'sfx_impact_mix',
  'music_sound_mix',
  'video_sync',
  'split_files',
];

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
  includedTracks: number;
  includedWords: number;
  extraTrackPriceUsd: number;
  badge: string;
}

export const FESTIVAL_AUDIENCE_TIERS: FestivalAudienceTier[] = [
  {
    id: 'club_under_1k',
    label: 'Up to 1,000 Guests — Club / Intimate Venue',
    sublabel: 'Includes up to 3 artist/stage tracks, 300 words & single-event PA',
    basePriceUsd: 150,
    includedTracks: 3,
    includedWords: 300,
    extraTrackPriceUsd: FESTIVAL_OVERFLOW_TRACK_PRICE_USD,
    badge: '$150',
  },
  {
    id: 'stage_1k_3k',
    label: '1,000 – 3,000 Guests — Regional Event / Stage',
    sublabel: 'Includes up to 3 artist/stage tracks, 300 words & single-event PA',
    basePriceUsd: 300,
    includedTracks: 3,
    includedWords: 300,
    extraTrackPriceUsd: FESTIVAL_OVERFLOW_TRACK_PRICE_USD,
    badge: '$300',
  },
  {
    id: 'festival_3k_7k',
    label: '3,000 – 7,500 Guests — Major Festival (~5k Crowd)',
    sublabel: 'Includes up to 4 artist/stage tracks, 400 words & single-event PA',
    basePriceUsd: 500,
    includedTracks: 4,
    includedWords: 400,
    extraTrackPriceUsd: FESTIVAL_OVERFLOW_TRACK_PRICE_USD,
    badge: '$500',
  },
  {
    id: 'arena_7k_20k',
    label: '7,500 – 20,000+ Guests — Arena / Mega Mainstage',
    sublabel: 'Includes up to 8 artist/stage tracks, 800 words & single-event PA',
    basePriceUsd: 790,
    includedTracks: 8,
    includedWords: 800,
    extraTrackPriceUsd: FESTIVAL_OVERFLOW_TRACK_PRICE_USD,
    badge: '$790',
  },
];

export const SERVICE_CATEGORIES: ServiceCategorySpec[] = [
  {
    id: 'ads',
    label: 'Ads & Commercials',
    sublabel: 'Digital, Radio & TV Spots · Up to 150 words (+$12 per 50w)',
    basePriceUsd: 120,
    baseWords: 150,
    extraWordBlock: 50,
    extraWordPriceUsd: 12,
    defaultTurnaround: '48 hours',
  },
  {
    id: 'festivals',
    label: 'Festivals & Live Events',
    sublabel: 'Openers, DJ Drops & Walkouts · Full lineup cuts & live PA included',
    basePriceUsd: 150,
    baseWords: 150,
    extraWordBlock: 100,
    extraWordPriceUsd: 15,
    defaultTurnaround: '48 hours',
  },
  {
    id: 'documentary',
    label: 'Documentary & Narration',
    sublabel: 'YouTube Docs, Essays & Film · Up to 500 words (+$18/100w · $15 >5k)',
    basePriceUsd: 140,
    baseWords: 500,
    extraWordBlock: 100,
    extraWordPriceUsd: 18,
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

export function getUsageRightsTiersForScope(
  categoryId: ServiceCategoryId,
  festivalAudienceId: FestivalAudienceId
): UsageRightsSpec[] {
  if (categoryId === 'festivals') {
    const isMajorTier =
      festivalAudienceId === 'festival_3k_7k' || festivalAudienceId === 'arena_7k_20k';
    const aftermoviePrice = isMajorTier ? 100 : 60;
    const paidBroadcastPrice = isMajorTier ? 260 : 160;
    return [
      {
        id: 'standard',
        label: 'Single-Event Live Venue PA (Included)',
        sublabel: 'On-site festival/club PA playback for one live event date or weekend',
        priceUsd: 0,
        badge: 'Included',
        contractText: 'Single-event live venue PA system playback only (no paid media buyout).',
      },
      {
        id: 'commercial',
        label: 'Aftermovie & Organic Social Recap',
        sublabel: 'Event aftermovies, lineup recap reels & organic Instagram/YouTube channels',
        priceUsd: aftermoviePrice,
        badge: `+$${aftermoviePrice}`,
        contractText: 'Official festival aftermovies, organic web & non-paid social recaps (perpetual).',
      },
      {
        id: 'broadcast',
        label: 'Paid Ticket Ads & Broadcast Highlights (1 Year)',
        sublabel: 'Paid Meta/TikTok/YouTube ticket campaigns & TV/streamed event broadcast',
        priceUsd: paidBroadcastPrice,
        badge: `+$${paidBroadcastPrice}`,
        contractText: '1-Year Paid Digital Ticket-Sales Ads, Radio & Event Broadcast highlights license.',
      },
    ];
  }

  if (categoryId === 'documentary') {
    return [
      {
        id: 'standard',
        label: 'YouTube, Web Essays & Indie Screenings (Included)',
        sublabel: 'Monetized organic YouTube, educational channels, podcasts & film festivals',
        priceUsd: 0,
        badge: 'Included',
        contractText: 'Organic YouTube (including AdSense monetization), web essays & indie screenings.',
      },
      {
        id: 'commercial',
        label: 'Paid Promo Ads & Brand Documentary Distribution (1 Year)',
        sublabel: 'Sponsored brand docs, commercial corporate portals & paid promo trailers',
        priceUsd: 150,
        badge: '+$150',
        contractText: '1-Year Paid Promo Trailers, Corporate Distribution & Brand-Funded Documentary rights.',
      },
      {
        id: 'broadcast',
        label: 'Streaming Platform (SVOD) & Broadcast TV License',
        sublabel: 'Commercial streaming release, network television & worldwide cable syndication',
        priceUsd: 380,
        badge: '+$380',
        contractText: 'Commercial SVOD Streaming Platform & Broadcast Television documentary license.',
      },
    ];
  }

  return [
    {
      id: 'standard',
      label: 'Internal Pitch & Organic Brand Web (Included)',
      sublabel: 'Internal agency drafts, company websites & organic social (no paid ad boost)',
      priceUsd: 0,
      badge: 'Included',
      contractText: 'Internal evaluation, client presentations & non-paid organic web channels.',
    },
    {
      id: 'paid_3m',
      label: 'Paid Digital Ads — 3 Months (Meta, TikTok & YouTube)',
      sublabel: 'Targeted 90-day paid social & pre-roll campaign testing',
      priceUsd: 90,
      badge: '+$90',
      contractText: '3-Month Paid Digital Social & Online Video Advertising campaign license.',
    },
    {
      id: 'commercial',
      label: 'Paid Digital Ads — 1 Year Buyout',
      sublabel: '12-month paid digital ad spend across Meta, YouTube, TikTok & web',
      priceUsd: 180,
      badge: '+$180',
      contractText: '1-Year Full Paid Digital Advertising & Commercial Online Media license.',
    },
    {
      id: 'broadcast',
      label: 'Regional / National TV & Radio Broadcast (1 Year)',
      sublabel: 'Terrestrial TV, radio networks, cinema spots & full paid digital media',
      priceUsd: 480,
      badge: '+$480',
      contractText: '1-Year Terrestrial TV, Commercial Radio, Cinema & Paid Digital Broadcast buyout.',
    },
  ];
}

export const USAGE_RIGHTS_TIERS: UsageRightsSpec[] = getUsageRightsTiersForScope(
  'ads',
  'festival_3k_7k'
);

export function getUsageRightsForScope(
  categoryId: ServiceCategoryId,
  festivalAudienceId: FestivalAudienceId,
  usageId: UsageRightsId
): UsageRightsSpec {
  const tiers = getUsageRightsTiersForScope(categoryId, festivalAudienceId);
  const exact = tiers.find((t) => t.id === usageId);
  if (exact) return exact;
  if (usageId === 'paid_3m') {
    return tiers.find((t) => t.id === 'commercial') ?? tiers[0];
  }
  return tiers[0];
}

export function normalizeUsageIdForCategory(
  categoryId: ServiceCategoryId,
  usageId: UsageRightsId
): UsageRightsId {
  if (categoryId !== 'ads' && usageId === 'paid_3m') {
    return 'commercial';
  }
  return usageId;
}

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

export interface StudioAddonDisplaySpec {
  id: AddonId;
  label: string;
  detail: string;
  priceUsd: number;
  disabled?: boolean;
  disabledReason?: string;
}

export function isRushEligible(billedWords: number): boolean {
  return billedWords <= RUSH_ELIGIBLE_MAX_WORDS;
}

export function getStandardLeadDays(billedWords: number): number {
  if (billedWords <= 1000) return 2;
  if (billedWords <= 3500) return 3;
  if (billedWords <= 10000) return 5;
  return 7;
}

export function getStandardTurnaroundLabel(billedWords: number): string {
  if (billedWords <= 1000) return '48 hours (Standard)';
  if (billedWords <= 3500) return '72 hours (3 Days Standard)';
  if (billedWords <= 10000) return '5 Business Days';
  return '7+ Days Studio Block';
}

export function getRequiredLeadDays(isExpressRush: boolean, billedWords = 150): number {
  if (isExpressRush && isRushEligible(billedWords)) return 1;
  return getStandardLeadDays(billedWords);
}

export function getStudioAddonsForScope(params: {
  categoryId: ServiceCategoryId;
  billedWords: number;
  festivalTrackCount: number;
  productionSubtotalUsd: number;
}): StudioAddonDisplaySpec[] {
  const { categoryId, billedWords, festivalTrackCount, productionSubtotalUsd } = params;
  const rushEligible = isRushEligible(billedWords);
  const rushPriceUsd = Math.max(45, Math.round(productionSubtotalUsd * 0.3));

  const extraVideoSyncBlocks =
    billedWords > 500 ? Math.ceil((billedWords - 500) / 500) : 0;
  const videoSyncPriceUsd = 45 + extraVideoSyncBlocks * 15;

  const extraMusicBlocks = billedWords > 300 ? Math.ceil((billedWords - 300) / 500) : 0;
  const musicBedPriceUsd = 90 + extraMusicBlocks * 25;

  const extraImpactTracks =
    categoryId === 'festivals' ? Math.max(0, festivalTrackCount - 3) : 0;
  const extraImpactBlocks =
    categoryId !== 'festivals' && billedWords > 300
      ? Math.ceil((billedWords - 300) / 500)
      : 0;
  const sfxImpactPriceUsd =
    190 + extraImpactTracks * 35 + extraImpactBlocks * 35;

  const extraFullDesignBlocks =
    categoryId !== 'festivals' && billedWords > 500
      ? Math.ceil((billedWords - 500) / 500)
      : 0;
  const fullSoundDesignPriceUsd =
    590 + extraImpactTracks * 65 + extraFullDesignBlocks * 45;

  const splitPriceUsd = categoryId === 'ads' ? 40 : 25;
  const splitLabel =
    categoryId === 'ads'
      ? 'A/B Hook & Cutdown Pack (Up to 3 Variations)'
      : 'Cue-Named Split Audio Files (Up to 5 Sections)';
  const splitDetail =
    categoryId === 'ads'
      ? 'Up to 3 distinct opening hooks or CTA cutdown reads delivered as named WAVs'
      : 'Exported as individually named WAV cuts per chapter or script section';

  const items: StudioAddonDisplaySpec[] = [
    {
      id: 'rush_24h',
      label: '24h Priority Rush Delivery (30% · Min $45)',
      detail: rushEligible
        ? 'Priority recording & master export within 24 hours (scripts up to 2,500 words)'
        : 'Only available for scripts up to 2,500 words — longer books use scheduled studio blocks',
      priceUsd: rushPriceUsd,
      disabled: !rushEligible,
      disabledReason: rushEligible ? undefined : 'Max 2,500w',
    },
    ...(categoryId !== 'festivals'
      ? [
          {
            id: 'split_files' as const,
            label: splitLabel,
            detail: splitDetail,
            priceUsd: splitPriceUsd,
          },
        ]
      : []),
    {
      id: 'video_sync',
      label: 'Optional: Time-Synced Voice to Video',
      detail:
        extraVideoSyncBlocks > 0
          ? `Pacing & pauses matched to your picture edit ($45 base + $15/extra 500w at ${billedWords}w)`
          : 'Voice pacing and timed pauses cut to match your picture lock or rough edit (up to 500w)',
      priceUsd: videoSyncPriceUsd,
    },
    {
      id: 'music_bed_mix',
      label: 'Tier 1 Mix: Licensed Music Bed + Vocal Ducking',
      detail:
        extraMusicBlocks > 0
          ? `Curated background bed ducked cleanly behind vocals ($90 base + $25/extra 500w)`
          : 'Curated music track cleanly ducked and leveled behind the voiceover recording',
      priceUsd: musicBedPriceUsd,
    },
    {
      id: 'sfx_impact_mix',
      label: 'Tier 2 Mix: Festival / Promo SFX Impact Mix',
      detail:
        categoryId === 'festivals'
          ? 'Stadium risers, sub-drops, cinematic impacts & music bed (up to 3 tracks, +$35/extra)'
          : 'Cinematic risers, hits, transitions & ducked music bed matching our site promo reels',
      priceUsd: sfxImpactPriceUsd,
    },
    {
      id: 'music_sound_mix',
      label: 'Tier 3 Mix: Full Custom Score & Stereo Sound Design',
      detail:
        categoryId === 'festivals'
          ? 'Bespoke custom scoring, layered atmospheric foley & finished stereo mixdown (up to 3 tracks, +$65/extra)'
          : 'Bespoke custom scoring, layered atmospheric foley & finished stereo theatrical mixdown',
      priceUsd: fullSoundDesignPriceUsd,
    },
  ];

  return items;
}

export const STUDIO_ADDONS: StudioAddonDisplaySpec[] = getStudioAddonsForScope({
  categoryId: 'ads',
  billedWords: 150,
  festivalTrackCount: 1,
  productionSubtotalUsd: 120,
});

export function computeContraBuyerFees(studioTotalUsd: number): {
  platformFeeUsd: number;
  lowFeeUsd: number;
  highFeeUsd: number;
} {
  if (studioTotalUsd <= 0) {
    return { platformFeeUsd: 0, lowFeeUsd: 0, highFeeUsd: 0 };
  }
  const platformFeeUsd = studioTotalUsd >= 500 ? 29 : 15;
  // SEPA (0.5%+$0.30 capped $6) / ACH (0.8% capped $5) low vs international card (4.4%+$0.30) high
  const lowProcessing = Math.min(6, studioTotalUsd * 0.005 + 0.3);
  const highProcessing = studioTotalUsd * 0.044 + 0.3;
  return {
    platformFeeUsd,
    lowFeeUsd: Math.round(platformFeeUsd + lowProcessing),
    highFeeUsd: Math.round(platformFeeUsd + highProcessing),
  };
}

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
  includedWordsAllowance: number;
  extraWordBlocks: number;
  extraWordsUsd: number;
  festivalTrackCount: number;
  extraFestivalTracksUsd: number;
  productionSubtotalUsd: number;
  rushEligible: boolean;
  standardLeadDays: number;
  standardTurnaroundLabel: string;
  availableAddons: StudioAddonDisplaySpec[];
  availableUsageTiers: UsageRightsSpec[];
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

  const trackCount =
    category.id === 'festivals' ? Math.max(1, Math.min(20, Math.round(params.festivalTrackCount || 1))) : 1;
  const includedTracksCap = audienceTier ? audienceTier.includedTracks : 1;
  const overflowTracks = Math.max(0, trackCount - includedTracksCap);
  const extraFestivalTracksUsd =
    audienceTier && overflowTracks > 0 ? overflowTracks * audienceTier.extraTrackPriceUsd : 0;

  const includedWordsAllowance =
    audienceTier ? audienceTier.includedWords : category.baseWords;

  const extraWords = Math.max(0, billedWords - includedWordsAllowance);
  let extraWordBlocks = 0;
  let extraWordsUsd = 0;
  let extraWordsDetail = '';

  if (extraWords > 0) {
    if (category.id === 'documentary') {
      // Smooth 100w blocks: $18/100w up to 5,000w total, then $15/100w above 5,000w
      const firstTierCap = Math.max(0, Math.min(billedWords, 5000) - includedWordsAllowance);
      const secondTierWords = Math.max(0, billedWords - 5000);
      const firstBlocks = firstTierCap > 0 ? Math.ceil(firstTierCap / 100) : 0;
      const secondBlocks = secondTierWords > 0 ? Math.ceil(secondTierWords / 100) : 0;
      extraWordBlocks = firstBlocks + secondBlocks;
      extraWordsUsd = firstBlocks * 18 + secondBlocks * 15;
      extraWordsDetail =
        secondBlocks > 0
          ? `${firstBlocks} × 100w (@$18) + ${secondBlocks} × 100w (@$15 long-form)`
          : `+${firstBlocks} × 100-word block (+$18 per 100 words)`;
    } else {
      extraWordBlocks = Math.ceil(extraWords / category.extraWordBlock);
      extraWordsUsd = extraWordBlocks * category.extraWordPriceUsd;
      extraWordsDetail = `+${extraWordBlocks} × ${category.extraWordBlock}-word block (+$${category.extraWordPriceUsd} per ${category.extraWordBlock} words)`;
    }
  }

  const productionSubtotalUsd = effectiveBasePriceUsd + extraWordsUsd + extraFestivalTracksUsd;
  const rushEligible = isRushEligible(billedWords);
  const standardLeadDays = getStandardLeadDays(billedWords);
  const standardTurnaroundLabel = getStandardTurnaroundLabel(billedWords);

  const availableUsageTiers = getUsageRightsTiersForScope(
    category.id,
    audienceTier ? audienceTier.id : 'stage_1k_3k'
  );
  const usageTier = getUsageRightsForScope(
    category.id,
    audienceTier ? audienceTier.id : 'stage_1k_3k',
    params.usageId
  );

  const availableAddons = getStudioAddonsForScope({
    categoryId: category.id,
    billedWords,
    festivalTrackCount: trackCount,
    productionSubtotalUsd,
  });

  const baseTitle = audienceTier
    ? `Festivals & Live Events — ${audienceTier.label.split('—')[0].trim()}`
    : `${category.label} (Base up to ${category.baseWords} words)`;

  const lineItems: InvoiceLineItem[] = [
    {
      label: baseTitle,
      detail: audienceTier
        ? `Includes up to ${audienceTier.includedTracks} cue-named artist tracks & ${audienceTier.includedWords} words · Live venue PA · Audition WAV + MP3`
        : 'Isolated Neutral English voiceover · 48kHz / 24-bit WAV + 320kbps MP3',
      amountUsd: effectiveBasePriceUsd,
    },
  ];

  if (category.id === 'festivals' && audienceTier) {
    if (overflowTracks > 0) {
      lineItems.push({
        label: `Extended Stage Lineup (+${overflowTracks} tracks beyond ${audienceTier.includedTracks} included)`,
        detail: `${trackCount} total cue-named WAV cuts (+$${audienceTier.extraTrackPriceUsd}/overflow track)`,
        amountUsd: extraFestivalTracksUsd,
      });
    } else if (trackCount > 1) {
      lineItems.push({
        label: `Separate Artist / Stage Tracks (${trackCount} cue-named cuts)`,
        detail: `Up to ${audienceTier.includedTracks} separate WAV cuts included in package`,
        amountUsd: 0,
        includedTag: 'INCLUDED',
      });
    }
  }

  if (extraWordsUsd > 0) {
    lineItems.push({
      label: `Extended Script Volume (Up to ${billedWords} words)`,
      detail: extraWordsDetail,
      amountUsd: extraWordsUsd,
    });
  }

  lineItems.push({
    label: `Rights: ${usageTier.label}`,
    detail: usageTier.contractText,
    amountUsd: usageTier.priceUsd,
    includedTag: usageTier.priceUsd === 0 ? 'INCLUDED' : undefined,
  });

  const rawAddons = Array.from(new Set(params.addons));
  // Enforce mutually exclusive 3-tier audio production ladder (Tier 3 > Tier 2 > Tier 1)
  const exclusiveMixId = rawAddons.includes('music_sound_mix')
    ? 'music_sound_mix'
    : rawAddons.includes('sfx_impact_mix')
      ? 'sfx_impact_mix'
      : rawAddons.includes('music_bed_mix')
        ? 'music_bed_mix'
        : null;

  const dedupedAddons = rawAddons.filter((id) => {
    if (id === 'music_bed_mix' || id === 'sfx_impact_mix' || id === 'music_sound_mix') {
      return id === exclusiveMixId;
    }
    return true;
  });

  const addonsSelected: InvoiceLineItem[] = [];
  for (const id of dedupedAddons) {
    if (category.id === 'festivals' && id === 'split_files') continue;
    if (id === 'rush_24h' && !rushEligible) continue;
    const spec = availableAddons.find((a) => a.id === id);
    if (!spec || spec.disabled) continue;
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
  const contraFees = computeContraBuyerFees(studioTotalUsd);

  return {
    category,
    audienceTier,
    billedWords,
    includedWordsAllowance,
    extraWordBlocks,
    extraWordsUsd,
    festivalTrackCount: trackCount,
    extraFestivalTracksUsd,
    productionSubtotalUsd,
    rushEligible,
    standardLeadDays,
    standardTurnaroundLabel,
    availableAddons,
    availableUsageTiers,
    usageTier,
    addonsSelected,
    lineItems,
    studioTotalUsd,
    contraFeeLowUsd: contraFees.lowFeeUsd,
    contraFeeHighUsd: contraFees.highFeeUsd,
    estTotalWithContraLowUsd: studioTotalUsd + contraFees.lowFeeUsd,
    estTotalWithContraHighUsd: studioTotalUsd + contraFees.highFeeUsd,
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

export function getMinDeliveryDateIso(
  isExpressRush: boolean,
  refNowMs = Date.now(),
  billedWords = 150
): string {
  const daysLead = getRequiredLeadDays(isExpressRush, billedWords);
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
  serverTzAllowanceHours = 0,
  billedWords = 150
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
  const daysLead = getRequiredLeadDays(isExpressRush, billedWords);
  const minDate = new Date(adjustedNow + daysLead * 86_400_000)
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
    `SETTLEMENT: Secure Contra payment link + PDF statement sent to ${params.clientEmail} (est. $${params.quote.contraFeeLowUsd}–$${params.quote.contraFeeHighUsd} Contra platform & card/SEPA fee).`,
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
