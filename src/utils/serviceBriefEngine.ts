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
  | 'music_bed_mix'
  | 'music_sound_mix'
  | 'video_sync'
  | 'split_files'
  | 'rush_24h';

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
    sublabel: 'Club nights, boutique showcases & small indoor stages (100 words base)',
    basePriceUsd: 150,
    badge: '$150 base',
  },
  {
    id: 'stage_1k_3k',
    label: '1,000 – 3,000 Guests — Regional Event / Stage',
    sublabel: 'Mid-size concerts, city festivals & multi-room venues (100 words base)',
    basePriceUsd: 320,
    badge: '$320 base',
  },
  {
    id: 'festival_3k_7k',
    label: '3,000 – 7,500 Guests — Major Festival (~5k Crowd)',
    sublabel: 'Mainstage ceremonies, headline walkouts & PA broadcast (100 words base)',
    basePriceUsd: 520,
    badge: '$520 base',
  },
  {
    id: 'arena_7k_20k',
    label: '7,500 – 20,000+ Guests — Arena / Mega Mainstage',
    sublabel: 'Large outdoor festivals, stadiums & international tours (100 words base)',
    basePriceUsd: 790,
    badge: '$790 base',
  },
];

export const SERVICE_CATEGORIES: ServiceCategorySpec[] = [
  {
    id: 'ads',
    label: 'Ads & Commercials',
    sublabel: 'TV, Radio & Brand Spots · $100 (100 words) + $15 per 100 words',
    basePriceUsd: 100,
    baseWords: 100,
    extraWordBlock: 100,
    extraWordPriceUsd: 15,
    defaultTurnaround: '48 hours',
  },
  {
    id: 'festivals',
    label: 'Festivals & Live Events',
    sublabel: 'Openers, Artist Drops & Recaps · Scaled by Crowd Size ($150–$790)',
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

export const SEPARATE_CUT_PRICE_USD = 0;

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
    label: 'Personal / Non-Paid Internal Use',
    sublabel: 'Private drafts, student/demo use, or internal evaluation',
    priceUsd: 0,
    badge: 'Included',
    contractText: 'Non-commercial personal or internal evaluation usage only.',
  },
  {
    id: 'commercial',
    label: 'Commercial Rights (Web, Organic Social & Live Venue PA)',
    sublabel: 'Company websites, organic YouTube/Social & live venue playback',
    priceUsd: 50,
    badge: '+$50',
    contractText: 'Non-paid business web, organic social media & single-event live venue PA rights.',
  },
  {
    id: 'broadcast',
    label: 'Full Broadcast Rights (Paid Ads, TV, Radio & Streaming)',
    sublabel: 'Paid Meta/TikTok/YouTube Ads, TV, Radio, Cinema & major broadcast',
    priceUsd: 120,
    badge: '+$120',
    contractText: '1-Year Paid Digital Ads, Terrestrial TV/Radio, Streaming & Commercial Broadcast license.',
  },
];

export const VOCAL_TONES: { id: VocalToneId; label: string; sublabel: string }[] = [
  {
    id: 'commercial_confident',
    label: 'Confident & Modern Brand',
    sublabel: 'English · Crisp persuasive authority tailored for high-converting ads',
  },
  {
    id: 'festival_hype',
    label: 'Mainstage Arena Hype',
    sublabel: 'English · High-command live energy for drops, walkouts & openers',
  },
  {
    id: 'documentary_deep',
    label: 'Deep Documentary Storyteller',
    sublabel: 'English · Measured gravitas for YouTube essays & film narration',
  },
  {
    id: 'dramatic_promo',
    label: 'Cinematic Trailer & Promo',
    sublabel: 'English · Heavy chest resonance with deliberate dramatic pauses',
  },
];

export const DELIVERABLE_FORMATS: { id: DeliverableFormatId; label: string; sublabel: string }[] = [
  {
    id: 'wav_mp3_both',
    label: '48kHz / 24-Bit Broadcast WAV + 320kbps MP3',
    sublabel: 'Broadcast-mastered voice WAV stem plus high-bitrate MP3 (Recommended)',
  },
  {
    id: 'dry_wav_only',
    label: 'Unprocessed Dry Studio WAV + Mastered WAV',
    sublabel: 'Raw booth vocal stem for external mixing plus leveled WAV',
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
    detail: 'Same-day / overnight priority booth allocation & accelerated delivery SLA',
    priceUsd: 100,
  },
  {
    id: 'music_bed_mix',
    label: 'Licensed Music Bed + Balanced Vocal Mix',
    detail: 'Curated background soundtrack ducked & mixed cleanly under your voiceover',
    priceUsd: 120,
  },
  {
    id: 'music_sound_mix',
    label: 'Full Bespoke Music, Sound Design & Cinema Master',
    detail: 'Custom-scored bed, cinematic SFX risers/impacts & broadcast final master',
    priceUsd: 650,
  },
  {
    id: 'video_sync',
    label: 'Timed Audio-to-Video Sync',
    detail: 'Voice pacing and timing aligned cleanly to your rough edit video',
    priceUsd: 45,
  },
  {
    id: 'split_files',
    label: 'Individual Cue-Named Split Files',
    detail: 'Separate labeled audio files per section or slide for rapid editing',
    priceUsd: 25,
  },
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

  const billedWords = Math.max(category.baseWords, Math.round(params.wordCount || category.baseWords));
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
        ? `Includes up to ${category.baseWords} words · English 48kHz / 24-bit WAV + MP3`
        : 'English Studio Recording · 48kHz / 24-bit WAV + MP3 master',
      amountUsd: effectiveBasePriceUsd,
    },
  ];

  if (extraWordsUsd > 0) {
    lineItems.push({
      label: `Extended Script Volume (Total up to ${billedWords} words)`,
      detail: `+${extraWordBlocks} × ${category.extraWordBlock}-word block (+$${category.extraWordPriceUsd} per ${category.extraWordBlock} words)`,
      amountUsd: extraWordsUsd,
    });
  }

  if (category.id === 'festivals' && trackCount > 1) {
    lineItems.push({
      label: `Separate Artist / Stage Tracks (${trackCount} tracks)`,
      detail: `Delivered as ${trackCount} separate cue-named stage WAV files at no extra fee`,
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

  const addonsSelected: InvoiceLineItem[] = [];
  for (const id of params.addons) {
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
    `INVOICE REFERENCE: ${params.invoiceId}`,
    `PROJECT: ${params.projectTitle}`,
    `CLIENT: ${params.clientName} (${params.clientEmail})${params.companyName ? ` · ${params.companyName}` : ''}`,
    `REQUIRED DELIVERY DATE: ${params.deliveryDate}`,
    ``,
    `SPECIFICATION:`,
    `• Service: ${params.quote.category.label}${
      params.quote.audienceTier ? ` (${params.quote.audienceTier.label})` : ''
    }`,
    `• Language & Voice Tone: English · ${params.toneLabel}`,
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
    `CONTRA FEE NOTE: We will send your Contra payment link alongside this invoice (~$25–$40 USD Contra platform fee applies at checkout).`,
  ];

  if (params.pronunciationNotes.trim() || params.metrics.pronunciationNotes.length > 0) {
    lines.push(
      '',
      `PRONUNCIATION & DIRECTION NOTES: ${
        params.pronunciationNotes.trim() || params.metrics.pronunciationNotes.join(', ')
      }`
    );
  }
  if (params.referenceUrl.trim()) {
    lines.push(`REFERENCE LINK: ${params.referenceUrl.trim()}`);
  }
  if (params.scriptText.trim()) {
    lines.push('', 'SCRIPT:', params.scriptText.trim().slice(0, 1500));
  }

  return lines.join('\n');
}
