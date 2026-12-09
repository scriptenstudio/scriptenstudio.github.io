import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  FileText,
  History,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildProductionBriefText,
  calculateOrderQuote,
  DELIVERABLE_FORMATS,
  FESTIVAL_AUDIENCE_TIERS,
  getMinDeliveryDateIso,
  isRushEligible,
  isValidDeliveryDateIso,
  isValidHttpUrl,
  isValidSingleEmail,
  LEGAL_CLAUSES,
  normalizeUsageIdForCategory,
  ORDER_INPUT_LIMITS,
  parseScriptMetrics,
  RIGHTS_POLICY_POINTS,
  SERVICE_CATEGORIES,
  VOCAL_TONES,
  type AddonId,
  type DeliverableFormatId,
  type FestivalAudienceId,
  type ServiceCategoryId,
  type UsageRightsId,
  type VocalToneId,
} from '../utils/serviceBriefEngine';
import {
  clearSavedOrderHistory,
  findOrdersByEmail,
  saveOrderToRegistry,
  type StoredClientOrder,
} from '../utils/orderRegistry';
import { trapTabInsideContainer } from '../utils/focusTrap';
import { acquireStageInert } from '../utils/modalInert';
import { SignatureCanvas } from './SignatureCanvas';
import { StudioSelect, type StudioSelectOption } from './StudioSelect';
import { isDisposableEmailDomain } from '../../shared/silentShieldContract';
import {
  clearSilentChallengeCache,
  solveSilentShield,
  warmSilentChallenge,
  type SolvedSilentShield,
} from '../utils/silentShield';

type WorkflowStepIndex = 0 | 1 | 2 | 3 | 4;

const WORKFLOW_STEPS: { idx: WorkflowStepIndex; label: string }[] = [
  { idx: 0, label: 'Scope' },
  { idx: 1, label: 'Script' },
  { idx: 2, label: 'Rights' },
  { idx: 3, label: 'Client' },
  { idx: 4, label: 'Confirm' },
];

function buildFestivalCutOptions(
  includedTracks: number,
  overflowPriceUsd: number
): StudioSelectOption<string>[] {
  return [
    {
      value: '1',
      label: 'Single Continuous Track',
      sublabel: `One opener, DJ drop, trailer, or promo read (up to ${includedTracks} tracks included in tier)`,
      badge: 'Included',
    },
    ...Array.from({ length: 19 }, (_, i) => {
      const count = i + 2;
      const overflowCount = Math.max(0, count - includedTracks);
      const overflowCost = overflowCount * overflowPriceUsd;
      return {
        value: String(count),
        label: `${count} Separate Stage Tracks`,
        sublabel:
          overflowCost > 0
            ? `${includedTracks} tracks included · +${overflowCount} overflow (+$${overflowPriceUsd}/extra cut)`
            : `Cue-named separate WAV files (within ${includedTracks} included cuts)`,
        badge: overflowCost > 0 ? `+$${overflowCost}` : 'Included',
      };
    }),
  ];
}

function generateInvoiceRef(): string {
  const d = new Date();
  const y = d.getFullYear().toString().slice(-2);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  let suffix = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(3);
    crypto.getRandomValues(buf);
    suffix = Array.from(buf, (b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
  } else {
    suffix = String(Math.floor(100000 + Math.random() * 900000));
  }
  return `INV-SCR-${y}${m}${day}-${suffix}`;
}

function formatIssueDate(): string {
  return new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

type OrderDispatchStatus = 'syncing' | 'confirmed' | 'fallback';

function formatOrderSyncError(code: string | null): string {
  switch (code) {
    case 'disposable_email_not_allowed':
      return 'Disposable or temporary email addresses are not accepted.';
    case 'invalid_delivery_date':
      return 'Target delivery date does not meet standard/express lead times.';
    case 'invalid_word_count':
      return 'Script word count fell outside accepted studio bounds (max 25,000 words).';
    case 'rate_limit_exceeded':
      return 'Submission rate limit reached — please wait a few minutes and retry.';
    case 'shield_verification_failed':
    case 'challenge_pow_invalid':
      return 'Browser security check expired — click Retry Server Sync cleanly.';
    case 'shield_not_configured':
    case 'webhook_not_configured':
      return 'Studio sync endpoint is temporarily unconfigured.';
    case 'upstream_rejected':
    case 'upstream_webhook_error':
    case 'upstream_invalid_response':
      return 'Studio desk dispatch returned an unexpected response.';
    default:
      return 'Could not confirm instant server sync.';
  }
}

/**
 * Sends a booking to the Cloudflare Pages /api/orders endpoint with an invisible
 * payload-bound proof-of-work token and refreshes once transparently on token expiry/replay.
 */
async function dispatchProtectedOrder(
  basePayload: Record<string, unknown>,
  studioRefToken: string,
  preSolvedShield?: SolvedSilentShield | null
): Promise<{ ok: boolean; error?: string }> {
  const invoiceId = String(basePayload.invoiceId || '');
  const clientObj = (basePayload.client && typeof basePayload.client === 'object'
    ? basePayload.client
    : {}) as { email?: string };
  const clientEmail = String(clientObj.email || '');

  let shield = preSolvedShield ?? null;
  if (!shield) {
    shield = await solveSilentShield(invoiceId, clientEmail, true).catch(() => null);
  }

  const sendWithShield = (s: SolvedSilentShield | null) =>
    submitOrderToApi({
      ...basePayload,
      studioRefToken,
      ...(s ? { challengeToken: s.challengeToken, powNonce: s.powNonce } : {}),
    });

  const first = await sendWithShield(shield);
  if (
    !first.ok &&
    (first.error === 'challenge_expired' ||
      first.error === 'challenge_replay' ||
      first.error === 'challenge_invalid')
  ) {
    clearSilentChallengeCache();
    const freshShield = await solveSilentShield(invoiceId, clientEmail, true).catch(() => null);
    if (freshShield) {
      return sendWithShield(freshShield);
    }
  }
  return first;
}

/**
 * Same-origin Cloudflare Pages API bridge (/api/orders).
 * Returns verifiable server confirmation instead of opaque `no-cors` fire-and-forget.
 */
async function submitOrderToApi(
  payload: Record<string, unknown>
): Promise<{ ok: boolean; error?: string }> {
  const endpoint = import.meta.env.VITE_ORDER_API_URL || '/api/orders';
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      let errCode = `http_${res.status}`;
      try {
        const j = (await res.json()) as { error?: string };
        if (j?.error) errCode = j.error;
      } catch {
        // Ignore parse failures on non-JSON responses
      }
      return { ok: false, error: errCode };
    }
    const json = (await res.json()) as { ok?: boolean; error?: string };
    return json?.ok ? { ok: true } : { ok: false, error: json?.error || 'rejected' };
  } catch {
    return { ok: false, error: 'network_error' };
  }
}

/** Reusable crisp tall geometric price readout with X-axis aligned dollar symbol in emerald */
function PriceFigure({
  amount,
  sizeClass = 'text-3xl sm:text-4xl',
  colorClass = 'text-emerald-400',
}: {
  amount: number;
  sizeClass?: string;
  colorClass?: string;
}) {
  return (
    <span
      className={`inline-flex items-center font-sans font-bold tracking-tight tabular-nums leading-none ${colorClass} ${sizeClass}`}
    >
      <span className="leading-none">$</span>
      <span className="leading-none">{amount}</span>
    </span>
  );
}

export function ServiceOrderStudio() {
  // Unlocked by default for immediate SEO visibility & instant quoting; Previous Orders expands inline
  const [returningMode, setReturningMode] = useState(false);
  const [lookupEmail, setLookupEmail] = useState('');
  const [lookupAttempted, setLookupAttempted] = useState(false);
  const [foundHistory, setFoundHistory] = useState<StoredClientOrder[]>([]);
  const [loadedFromInvoiceRef, setLoadedFromInvoiceRef] = useState<string | null>(null);
  const shieldWarmedRef = useRef(false);

  const [activeStep, setActiveStep] = useState<WorkflowStepIndex>(0);
  const [visitedSteps, setVisitedSteps] = useState<Set<WorkflowStepIndex>>(() => new Set([0]));

  // Step 1: Scope & Format
  const [categoryId, setCategoryId] = useState<ServiceCategoryId>('ads');
  const [festivalAudienceId, setFestivalAudienceId] =
    useState<FestivalAudienceId>('festival_3k_7k');
  const [toneId, setToneId] = useState<VocalToneId>('commercial_confident');
  const [formatId, setFormatId] = useState<DeliverableFormatId>('wav_mp3_both');
  const [wordCount, setWordCount] = useState<number>(150);
  const [wordCountInput, setWordCountInput] = useState<string>('150');
  const [festivalTrackCount, setFestivalTrackCount] = useState<number>(1);
  const [projectTitle, setProjectTitle] = useState('');

  // Step 2: Script & Brief
  const [scriptText, setScriptText] = useState('');
  const [pronunciationNotes, setPronunciationNotes] = useState('');
  const [referenceUrl, setReferenceUrl] = useState('');

  // Step 3: Licensing & Extras
  const [usageId, setUsageId] = useState<UsageRightsId>('standard');
  const [addons, setAddons] = useState<AddonId[]>([]);

  // Step 4: Client Details, Mandatory Date & Interactive E-Signature
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [deliveryDate, setDeliveryDate] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [vatOrTaxId, setVatOrTaxId] = useState('');
  const [clientSignatureDataUrl, setClientSignatureDataUrl] = useState<string | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [studioRefToken, setStudioRefToken] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [historyClearedNotice, setHistoryClearedNotice] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [invoiceViewMode, setInvoiceViewMode] = useState<'sheet' | 'pdf'>('sheet');
  const [dispatchStatus, setDispatchStatus] = useState<OrderDispatchStatus>('syncing');
  const [dispatchErrorCode, setDispatchErrorCode] = useState<string | null>(null);
  const dispatchEpochRef = useRef(0);
  const [lastApiPayload, setLastApiPayload] = useState<Record<string, unknown> | null>(null);
  const [generatedInvoice, setGeneratedInvoice] = useState<{
    invoiceId: string;
    issueDate: string;
    pdfUrl: string;
    fileName: string;
    signature: string;
    briefText: string;
    snapshot: {
      clientName: string;
      companyName: string;
      clientEmail: string;
      vatOrTaxId: string;
      clientSignatureDataUrl: string | null;
      projectTitle: string;
      deliveryDate: string;
      toneLabel: string;
      formatLabel: string;
      turnaroundShort: string;
      audienceSummary: string | null;
      scriptWordCount: number;
      estDurationLabel: string;
      scriptExcerpt: string;
      pronunciationNotes: string;
      studioTotalUsd: number;
      contraFeeLowUsd: number;
      contraFeeHighUsd: number;
      estTotalWithContraLowUsd: number;
      estTotalWithContraHighUsd: number;
      billedWords: number;
      festivalTrackCount: number;
      categoryId: ServiceCategoryId;
      categoryLabel: string;
      lineItems: ReturnType<typeof calculateOrderQuote>['lineItems'];
    };
  } | null>(null);

  const cockpitRef = useRef<HTMLDivElement>(null);
  const projectTitleRef = useRef<HTMLInputElement>(null);
  const clientNameRef = useRef<HTMLInputElement>(null);
  const clientEmailRef = useRef<HTMLInputElement>(null);
  const deliveryDateRef = useRef<HTMLInputElement>(null);
  const invoiceDialogCardRef = useRef<HTMLDivElement>(null);
  const invoiceModalCloseRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const triggerShieldWarmOnce = () => {
    if (shieldWarmedRef.current) return;
    shieldWarmedRef.current = true;
    void warmSilentChallenge().catch(() => {
      shieldWarmedRef.current = false;
    });
  };

  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted && shieldWarmedRef.current) {
        void warmSilentChallenge(true).catch(() => {});
      }
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hash === '#order' && window.scrollY < 40) {
      document.getElementById('order')?.scrollIntoView({ behavior: 'auto' });
    }
  }, []);

  useEffect(() => {
    const activeUrl = generatedInvoice?.pdfUrl;
    return () => {
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [generatedInvoice?.pdfUrl]);

  useEffect(() => {
    if (!isInvoiceModalOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const releaseInert = acquireStageInert();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsInvoiceModalOpen(false);
        return;
      }
      trapTabInsideContainer(e, invoiceDialogCardRef.current);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    const rafId = requestAnimationFrame(() => {
      invoiceModalCloseRef.current?.focus();
    });
    return () => {
      cancelAnimationFrame(rafId);
      releaseInert();
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      previousFocusRef.current?.focus?.({ preventScroll: true });
    };
  }, [isInvoiceModalOpen]);

  const metrics = useMemo(() => parseScriptMetrics(scriptText, categoryId), [scriptText, categoryId]);

  const quote = useMemo(
    () =>
      calculateOrderQuote({
        categoryId,
        festivalAudienceId,
        wordCount,
        festivalTrackCount,
        usageId,
        addons,
      }),
    [categoryId, festivalAudienceId, wordCount, festivalTrackCount, usageId, addons]
  );

  const matchedOrdersInClientStep = useMemo(() => {
    if (!isValidSingleEmail(clientEmail)) return [];
    return findOrdersByEmail(clientEmail);
  }, [clientEmail, historyClearedNotice]);

  const selectedTone = VOCAL_TONES.find((t) => t.id === toneId) ?? VOCAL_TONES[0];
  const selectedFormat =
    DELIVERABLE_FORMATS.find((f) => f.id === formatId) ?? DELIVERABLE_FORMATS[0];

  const festivalCutOptions = useMemo(() => {
    const tier =
      FESTIVAL_AUDIENCE_TIERS.find((a) => a.id === festivalAudienceId) ??
      FESTIVAL_AUDIENCE_TIERS[1];
    return buildFestivalCutOptions(tier.includedTracks, tier.extraTrackPriceUsd);
  }, [festivalAudienceId]);

  const syncWordCountValue = (nextVal: number) => {
    setWordCount(nextVal);
    setWordCountInput(String(nextVal));
    if (!isRushEligible(nextVal)) {
      setAddons((prev) => (prev.includes('rush_24h') ? prev.filter((x) => x !== 'rush_24h') : prev));
    }
  };

  const focusLockedCockpit = () => {
    requestAnimationFrame(() => {
      if (!cockpitRef.current) return;
      const top = cockpitRef.current.getBoundingClientRect().top + window.scrollY - 62;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: Math.max(0, top), behavior: reduced ? 'auto' : 'smooth' });
    });
  };

  const goToStep = (next: WorkflowStepIndex) => {
    setVisitedSteps((prev) => {
      const copy = new Set(prev);
      copy.add(activeStep);
      copy.add(next);
      return copy;
    });
    setActiveStep(next);
  };

  const currentOrderSignature = useMemo(
    () =>
      JSON.stringify({
        categoryId,
        festivalAudienceId,
        toneId,
        formatId,
        billedWords: quote.billedWords,
        festivalTrackCount: quote.festivalTrackCount,
        projectTitle: projectTitle.trim(),
        scriptText: scriptText.trim(),
        pronunciationNotes: pronunciationNotes.trim(),
        referenceUrl: referenceUrl.trim(),
        usageId,
        addons: [...addons].sort(),
        clientName: clientName.trim(),
        clientEmail: clientEmail.trim(),
        deliveryDate: deliveryDate.trim(),
        companyName: companyName.trim(),
        vatOrTaxId: vatOrTaxId.trim(),
        clientSignatureDataUrl,
      }),
    [
      categoryId,
      festivalAudienceId,
      toneId,
      formatId,
      quote.billedWords,
      quote.festivalTrackCount,
      projectTitle,
      scriptText,
      pronunciationNotes,
      referenceUrl,
      usageId,
      addons,
      clientName,
      clientEmail,
      deliveryDate,
      companyName,
      vatOrTaxId,
      clientSignatureDataUrl,
    ]
  );

  const isInvoiceStale = Boolean(
    generatedInvoice && generatedInvoice.signature !== currentOrderSignature
  );

  const stepCompleted: Record<WorkflowStepIndex, boolean> = useMemo(() => {
    const emailValid = isValidSingleEmail(clientEmail) && !isDisposableEmailDomain(clientEmail);
    const dateValid = isValidDeliveryDateIso(
      deliveryDate,
      addons.includes('rush_24h'),
      Date.now(),
      0,
      quote.billedWords
    );
    return {
      0: projectTitle.trim().length >= 2,
      1:
        isValidHttpUrl(referenceUrl) &&
        (metrics.wordCount > 0 ||
          pronunciationNotes.trim().length > 0 ||
          (visitedSteps.has(1) && activeStep > 1)),
      2: visitedSteps.has(2) || activeStep > 2,
      3: Boolean(
        clientName.trim().length >= 2 &&
          emailValid &&
          dateValid &&
          clientSignatureDataUrl &&
          acceptedTerms
      ),
      4: Boolean(generatedInvoice && !isInvoiceStale),
    };
  }, [
    projectTitle,
    referenceUrl,
    metrics.wordCount,
    pronunciationNotes,
    visitedSteps,
    activeStep,
    clientName,
    clientEmail,
    deliveryDate,
    addons,
    quote.billedWords,
    clientSignatureDataUrl,
    acceptedTerms,
    generatedInvoice,
    isInvoiceStale,
  ]);

  const handleCategoryChange = (nextCat: ServiceCategoryId) => {
    setCategoryId(nextCat);
    const spec = SERVICE_CATEGORIES.find((c) => c.id === nextCat) ?? SERVICE_CATEGORIES[0];
    const nextAllowance =
      nextCat === 'festivals'
        ? (FESTIVAL_AUDIENCE_TIERS.find((a) => a.id === festivalAudienceId) ?? FESTIVAL_AUDIENCE_TIERS[1])
            .includedWords
        : spec.baseWords;
    syncWordCountValue(Math.max(nextAllowance, metrics.wordCount, wordCount));
    setUsageId((prev) => normalizeUsageIdForCategory(nextCat, prev));
    if (nextCat === 'ads') {
      setToneId('commercial_confident');
      setFestivalTrackCount(1);
    } else if (nextCat === 'festivals') {
      setToneId('festival_hype');
      setAddons((prev) => prev.filter((x) => x !== 'split_files'));
    } else {
      setToneId('documentary_deep');
      setFestivalTrackCount(1);
    }
  };

  const toggleAddon = (id: AddonId) => {
    if (id === 'rush_24h' && !quote.rushEligible) return;
    setAddons((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const applyPreviousOrder = (prev: StoredClientOrder, startStep: WorkflowStepIndex = 0) => {
    setCategoryId(prev.categoryId);
    setFestivalAudienceId(prev.festivalAudienceId ?? 'festival_3k_7k');
    setToneId(prev.toneId);
    setFormatId(prev.formatId);
    syncWordCountValue(prev.wordCount);
    setFestivalTrackCount(prev.festivalTrackCount);
    const cleanTitle = prev.projectTitle.replace(/\s*\(Reorder\)$/i, '').trim();
    const reorderedTitle = `${cleanTitle.slice(0, ORDER_INPUT_LIMITS.projectTitle - 10)} (Reorder)`.slice(
      0,
      ORDER_INPUT_LIMITS.projectTitle
    );
    setProjectTitle(reorderedTitle);
    setScriptText(prev.scriptText);
    setPronunciationNotes(prev.pronunciationNotes);
    setReferenceUrl(prev.referenceUrl);
    setUsageId(prev.usageId);
    setAddons(prev.addons);
    setClientName(prev.clientName);
    setClientEmail(prev.clientEmail);
    setCompanyName(prev.companyName);
    setVatOrTaxId(prev.vatOrTaxId);
    setDeliveryDate('');
    setClientSignatureDataUrl(null);
    setAcceptedTerms(false);
    setLoadedFromInvoiceRef(prev.invoiceId);
    setFormError(null);
    setReturningMode(false);
    setVisitedSteps(new Set([0, 1, 2]));
    setActiveStep(startStep);
    focusLockedCockpit();
  };

  const applyPreviousContactOnly = (prev: StoredClientOrder) => {
    setClientName(prev.clientName);
    setClientEmail(prev.clientEmail);
    setCompanyName(prev.companyName);
    setVatOrTaxId(prev.vatOrTaxId);
    setLoadedFromInvoiceRef(prev.invoiceId);
    setFormError(null);
  };

  const handleClearBrowserHistory = () => {
    clearSavedOrderHistory();
    setFoundHistory([]);
    setMatchedClearFeedback();
  };

  const setMatchedClearFeedback = () => {
    setHistoryClearedNotice(true);
    window.setTimeout(() => setHistoryClearedNotice(false), 2600);
  };

  const handleReturningLookup = () => {
    setLookupAttempted(true);
    setFoundHistory(findOrdersByEmail(lookupEmail));
  };

  const handleContinueAsNewWithEmail = () => {
    if (lookupEmail.trim()) setClientEmail(lookupEmail.trim());
    setLoadedFromInvoiceRef(null);
    setReturningMode(false);
    setVisitedSteps(new Set([0]));
    setActiveStep(0);
    focusLockedCockpit();
  };

  const validateClientStep = (): string | null => {
    if (!clientName.trim() || clientName.trim().length < 2) {
      requestAnimationFrame(() => clientNameRef.current?.focus());
      return 'Please enter your Full Name (at least 2 characters) in Client.';
    }
    if (!isValidSingleEmail(clientEmail)) {
      requestAnimationFrame(() => clientEmailRef.current?.focus());
      return 'Please enter a valid Email address in Client.';
    }
    if (isDisposableEmailDomain(clientEmail)) {
      requestAnimationFrame(() => clientEmailRef.current?.focus());
      return 'Temporary or disposable email addresses are not accepted — please use a studio or personal email.';
    }
    if (!deliveryDate.trim()) {
      requestAnimationFrame(() => deliveryDateRef.current?.focus());
      return 'Target Delivery Date is required — please pick a date.';
    }
    const hasRush = addons.includes('rush_24h') && quote.rushEligible;
    if (!isValidDeliveryDateIso(deliveryDate, hasRush, Date.now(), 0, quote.billedWords)) {
      requestAnimationFrame(() => deliveryDateRef.current?.focus());
      return hasRush
        ? '24h Priority Rush requires a delivery date starting tomorrow or later.'
        : `${quote.standardTurnaroundLabel} requires at least ${quote.standardLeadDays} days lead time — pick a later date${
            quote.rushEligible ? ' or enable 24h Priority Rush in Rights' : ''
          }.`;
    }
    if (!clientSignatureDataUrl) {
      return 'Please draw or type your signature before confirming your order and generating the invoice.';
    }
    if (!acceptedTerms) {
      return 'Please confirm acceptance of the Terms of Service & Privacy Policy.';
    }
    return null;
  };

  const handleRetryDispatch = async () => {
    if (!lastApiPayload) return;
    const epoch = ++dispatchEpochRef.current;
    setDispatchStatus('syncing');
    setDispatchErrorCode(null);
    const res = await dispatchProtectedOrder(lastApiPayload, studioRefToken);
    if (dispatchEpochRef.current !== epoch) return;
    setDispatchStatus(res.ok ? 'confirmed' : 'fallback');
    setDispatchErrorCode(res.ok ? null : res.error || 'sync_unavailable');
  };

  const handleOrderAndInvoice = async () => {
    if (isGenerating) return;
    setFormError(null);

    if (!projectTitle.trim() || projectTitle.trim().length < 2) {
      setActiveStep(0);
      setFormError('Please enter a Project Title in Scope.');
      requestAnimationFrame(() => projectTitleRef.current?.focus());
      return;
    }
    if (!isValidHttpUrl(referenceUrl)) {
      setActiveStep(1);
      setFormError('Reference Link must start with https:// or http:// (or leave blank).');
      return;
    }
    const clientErr = validateClientStep();
    if (clientErr) {
      setActiveStep(3);
      setFormError(clientErr);
      return;
    }

    const safeBilledWords = Math.max(quote.billedWords, metrics.wordCount);
    if (safeBilledWords > wordCount) {
      syncWordCountValue(safeBilledWords);
    }
    const finalQuote =
      safeBilledWords === quote.billedWords
        ? quote
        : calculateOrderQuote({
            categoryId,
            festivalAudienceId,
            wordCount: safeBilledWords,
            festivalTrackCount,
            usageId,
            addons,
          });

    setIsGenerating(true);
    try {
      const invoiceId = generateInvoiceRef();
      const issueDate = formatIssueDate();
      const turnaroundShort =
        addons.includes('rush_24h') && finalQuote.rushEligible
          ? '24h Priority Rush'
          : finalQuote.standardTurnaroundLabel;
      const audienceSummary = finalQuote.audienceTier
        ? finalQuote.audienceTier.label.split('—')[0].trim()
        : null;

      const briefText = buildProductionBriefText({
        invoiceId,
        projectTitle: projectTitle.trim(),
        clientName: clientName.trim(),
        clientEmail: clientEmail.trim(),
        companyName: companyName.trim(),
        deliveryDate: deliveryDate.trim(),
        toneLabel: selectedTone.label,
        formatLabel: selectedFormat.label,
        quote: finalQuote,
        metrics,
        scriptText,
        pronunciationNotes,
        referenceUrl,
      });

      const [{ generateStudioInvoicePdf }, preSolvedShield] = await Promise.all([
        import('../utils/invoicePdf'),
        solveSilentShield(invoiceId, clientEmail).catch(() => null),
      ]);
      const bytes = await generateStudioInvoicePdf({
        invoiceId,
        issueDate,
        clientName: clientName.trim(),
        companyName: companyName.trim(),
        clientEmail: clientEmail.trim(),
        vatOrTaxId: vatOrTaxId.trim(),
        clientSignatureDataUrl,
        projectTitle: projectTitle.trim(),
        deliveryDate: deliveryDate.trim(),
        toneLabel: selectedTone.label,
        formatLabel: selectedFormat.label,
        scriptText,
        pronunciationNotes,
        referenceUrl,
        quote: finalQuote,
        metrics,
      });

      saveOrderToRegistry({
        invoiceId,
        createdAtIso: new Date().toISOString(),
        clientEmailNormalized: clientEmail.trim().toLowerCase(),
        clientName: clientName.trim(),
        clientEmail: clientEmail.trim(),
        companyName: companyName.trim(),
        vatOrTaxId: vatOrTaxId.trim(),
        projectTitle: projectTitle.trim(),
        categoryId,
        festivalAudienceId,
        toneId,
        formatId,
        wordCount: finalQuote.billedWords,
        festivalTrackCount: finalQuote.festivalTrackCount,
        scriptText,
        pronunciationNotes,
        referenceUrl,
        usageId,
        addons,
        studioTotalUsd: finalQuote.studioTotalUsd,
      });

      const fileName = `Scripten-Studio-Invoice-${invoiceId}.pdf`;
      const apiPayload: Record<string, unknown> = {
        invoiceId,
        acceptedTerms: true,
        studioTotalUsd: finalQuote.studioTotalUsd,
        client: {
          name: clientName.trim(),
          email: clientEmail.trim(),
          company: companyName.trim(),
          vatOrTaxId: vatOrTaxId.trim(),
          signatureDataUrl: clientSignatureDataUrl,
        },
        project: {
          title: projectTitle.trim(),
          categoryId,
          festivalAudienceId,
          toneId,
          formatId,
          usageId,
          addons,
          category: finalQuote.category.label,
          audienceSize: audienceSummary,
          deliveryDate: deliveryDate.trim(),
          turnaround: turnaroundShort,
          billedWords: finalQuote.billedWords,
          tracks: finalQuote.festivalTrackCount,
          scriptText: scriptText.trim(),
          pronunciationNotes: pronunciationNotes.trim(),
          referenceUrl: referenceUrl.trim(),
        },
      };

      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
      const pdfUrl = URL.createObjectURL(blob);
      const cleanScript = scriptText.trim().replace(/\s+/g, ' ');

      const epoch = ++dispatchEpochRef.current;
      setLastApiPayload(apiPayload);
      setDispatchStatus('syncing');
      setDispatchErrorCode(null);

      const finalOrderSignature = JSON.stringify({
        categoryId,
        festivalAudienceId,
        toneId,
        formatId,
        billedWords: finalQuote.billedWords,
        festivalTrackCount: finalQuote.festivalTrackCount,
        projectTitle: projectTitle.trim(),
        scriptText: scriptText.trim(),
        pronunciationNotes: pronunciationNotes.trim(),
        referenceUrl: referenceUrl.trim(),
        usageId,
        addons: [...addons].sort(),
        clientName: clientName.trim(),
        clientEmail: clientEmail.trim(),
        deliveryDate: deliveryDate.trim(),
        companyName: companyName.trim(),
        vatOrTaxId: vatOrTaxId.trim(),
        clientSignatureDataUrl,
      });

      setGeneratedInvoice({
        invoiceId,
        issueDate,
        pdfUrl,
        fileName,
        signature: finalOrderSignature,
        briefText,
        snapshot: {
          clientName: clientName.trim(),
          companyName: companyName.trim(),
          clientEmail: clientEmail.trim(),
          vatOrTaxId: vatOrTaxId.trim(),
          clientSignatureDataUrl,
          projectTitle: projectTitle.trim(),
          deliveryDate: deliveryDate.trim(),
          toneLabel: selectedTone.label,
          formatLabel: selectedFormat.label,
          turnaroundShort,
          audienceSummary,
          scriptWordCount: metrics.wordCount,
          estDurationLabel: metrics.estimatedDurationLabel,
          scriptExcerpt: cleanScript.slice(0, 320) + (cleanScript.length > 320 ? ' [...]' : ''),
          pronunciationNotes: pronunciationNotes.trim(),
          studioTotalUsd: finalQuote.studioTotalUsd,
          contraFeeLowUsd: finalQuote.contraFeeLowUsd,
          contraFeeHighUsd: finalQuote.contraFeeHighUsd,
          estTotalWithContraLowUsd: finalQuote.estTotalWithContraLowUsd,
          estTotalWithContraHighUsd: finalQuote.estTotalWithContraHighUsd,
          billedWords: finalQuote.billedWords,
          festivalTrackCount: finalQuote.festivalTrackCount,
          categoryId,
          categoryLabel: finalQuote.category.label,
          lineItems: finalQuote.lineItems,
        },
      });
      setActiveStep(4);
      setInvoiceViewMode('sheet');
      setIsInvoiceModalOpen(true);

      const a = document.createElement('a');
      a.href = pdfUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      // Verifiable JSON dispatch with silent background PoW shield (zero client disturbance)
      void dispatchProtectedOrder(apiPayload, studioRefToken, preSolvedShield).then((res) => {
        if (dispatchEpochRef.current !== epoch) return;
        setDispatchStatus(res.ok ? 'confirmed' : 'fallback');
        setDispatchErrorCode(res.ok ? null : res.error || 'sync_unavailable');
      });
    } catch {
      setFormError('Could not render PDF in browser — please check inputs and retry.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <section
      id="order"
      aria-labelledby="order-heading"
      className="scroll-mt-14 border-b cinema-rule bg-[#050506] py-8 sm:py-16"
    >
      <div className="mx-auto max-w-[1200px] px-4 sm:px-8">
        {/* Studio Order Header */}
        <div className="border-b cinema-rule pb-3.5 sm:pb-6">
          <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#FF4D4D] sm:text-[11px]">
            04 &nbsp;·&nbsp; STUDIO ORDER &amp; INVOICE PDF
          </p>
          <h2
            id="order-heading"
            className="font-display mt-1 font-medium tracking-tight text-[#F4F1EE]"
            style={{ fontSize: 'clamp(1.65rem, 4.2vw, 3.2rem)', lineHeight: 1.02 }}
          >
            Confirm Your <span className="font-normal italic text-[#FF4D4D]">Order.</span>
          </h2>
          <p className="mt-1.5 hidden max-w-2xl text-sm leading-relaxed text-[#A89E9E] sm:block">
            Set word count, licensing, and target delivery date — confirm your order to download your signed Studio Invoice PDF; our studio emails your Contra payment link directly from scripten@outlook.be.
          </p>
        </div>

        {/* INTERACTIVE SESSION COCKPIT (Always accessible — returning lookup toggles cleanly inline) */}
        <div
          id="order-cockpit"
          ref={cockpitRef}
          onPointerDownCapture={triggerShieldWarmOnce}
          onFocusCapture={triggerShieldWarmOnce}
          className="relative mt-4 sm:mt-6"
        >
          {returningMode && (
            <div className="mb-4 rounded-[2px] border border-[#E61919]/65 bg-[#080405] p-4 shadow-[0_18px_50px_rgba(0,0,0,0.8)] sm:p-5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#FF4D4D]">
                  <History className="h-3.5 w-3.5" />
                  <span>Previous Orders (This Browser)</span>
                </div>
                <button
                  type="button"
                  onClick={() => setReturningMode(false)}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-[2px] border border-white/15 px-2.5 text-[10.5px] uppercase tracking-wider text-[#A89E9E] hover:border-[#E61919] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Close</span>
                </button>
              </div>

              <div className="space-y-3 border-t cinema-rule pt-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleReturningLookup();
                  }}
                >
                  <label
                    htmlFor="returning-email-input"
                    className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#A89E9E]"
                  >
                    Email Used on Previous Order (This Browser)
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      id="returning-email-input"
                      type="email"
                      maxLength={ORDER_INPUT_LIMITS.clientEmail}
                      value={lookupEmail}
                      onChange={(e) => setLookupEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="min-h-[44px] flex-1 rounded-[2px] border border-white/20 bg-[#050506] px-3 text-sm text-[#F4F1EE] placeholder:text-[#6B6262] focus:border-[#E61919] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[2px] border border-[#E61919] bg-[#C41414] px-4 text-xs font-semibold uppercase tracking-[0.14em] text-white hover:bg-[#E61919]"
                    >
                      Find Orders
                    </button>
                  </div>
                </form>

                {lookupAttempted && foundHistory.length > 0 && (
                  <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                    <p className="text-[10.5px] font-semibold uppercase tracking-wider text-emerald-400">
                      {foundHistory.length} Saved Session{foundHistory.length > 1 ? 's' : ''} Found — Select One:
                    </p>
                    {foundHistory.map((ord) => (
                      <button
                        key={ord.invoiceId}
                        type="button"
                        onClick={() => applyPreviousOrder(ord, 0)}
                        className="flex w-full items-center justify-between gap-3 rounded-[2px] border border-white/15 bg-[#050506] p-2.5 text-left transition-colors hover:border-[#E61919] hover:bg-[#190507]"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-semibold text-[#F4F1EE]">
                            {ord.projectTitle}
                          </span>
                          <span className="mt-0.5 block text-[11px] text-[#A89E9E]">
                            {ord.invoiceId} · {ord.wordCount} words
                            {ord.categoryId === 'festivals' ? ` · ${ord.festivalTrackCount} cuts` : ''}
                          </span>
                        </div>
                        <span className="shrink-0 font-sans text-xs font-bold tabular-nums text-[#FF4D4D]">
                          ${ord.studioTotalUsd}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {lookupAttempted && foundHistory.length === 0 && (
                  <div className="rounded-[2px] border border-white/15 bg-[#050506] p-3 text-xs text-[#A89E9E]">
                    <p>No saved orders found under that email in this browser yet.</p>
                    <button
                      type="button"
                      onClick={handleContinueAsNewWithEmail}
                      className="mt-1.5 inline-flex items-center gap-1 font-semibold text-[#FF4D4D] hover:text-white"
                    >
                      <span>Continue with this email &rarr;</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MAIN COCKPIT */}
          <div>
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:mb-3 sm:text-xs">
              <span className="min-w-0 leading-snug text-[#A89E9E]">
                {loadedFromInvoiceRef ? (
                  <>
                    Loaded: <strong className="text-[#FF4D4D]">{loadedFromInvoiceRef}</strong>
                  </>
                ) : historyClearedNotice ? (
                  <span className="text-emerald-400">Local browser order history cleared.</span>
                ) : (
                  'Configure rate & download PDF immediately · summaries save locally.'
                )}
              </span>
              <div className="flex shrink-0 flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleClearBrowserHistory}
                  className="inline-flex min-h-[32px] items-center gap-1 text-[10.5px] font-medium uppercase tracking-wider text-[#A89E9E] hover:text-[#FF4D4D]"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>{historyClearedNotice ? 'History Cleared' : 'Clear Saved History'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLookupAttempted(false);
                    setFoundHistory([]);
                    setReturningMode((prev) => !prev);
                  }}
                  className="inline-flex min-h-[32px] items-center gap-1 text-[10.5px] font-medium uppercase tracking-wider text-[#A89E9E] hover:text-[#FF4D4D]"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Previous Orders</span>
                </button>
              </div>
            </div>

            {/* PC: Interactive Cockpit Left + Sticky Summary Right | Mobile: Natural Flow (No Nested Scroll Trap) */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-10">
              {/* WORKFLOW COCKPIT */}
              <div className="flex flex-col lg:col-span-7 lg:h-[648px]">
                {/* PINNED TOP BAR: 5 Tabs + Emerald ✓ Completion Badges */}
                <div
                  role="tablist"
                  aria-label="Order workflow steps"
                  className="flex shrink-0 items-center justify-between gap-1 rounded-[2px] border border-white/12 bg-[#080506] p-1 sm:p-1.5"
                >
                  {WORKFLOW_STEPS.map((st, idx) => {
                    const isActive = activeStep === st.idx;
                    const done = stepCompleted[st.idx];
                    return (
                      <Fragment key={st.idx}>
                        <button
                          id={`order-step-tab-${st.idx}`}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          aria-controls={`order-step-panel-${st.idx}`}
                          onKeyDown={(e) => {
                            if (e.key === 'ArrowRight') {
                              e.preventDefault();
                              goToStep(((st.idx + 1) % 5) as WorkflowStepIndex);
                            } else if (e.key === 'ArrowLeft') {
                              e.preventDefault();
                              goToStep(((st.idx + 4) % 5) as WorkflowStepIndex);
                            }
                          }}
                          onClick={() => {
                            setFormError(null);
                            goToStep(st.idx);
                          }}
                          className={`flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-0.5 rounded-[2px] px-1 text-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D] sm:gap-1 sm:px-2 ${
                            isActive
                              ? 'bg-[#C41414] text-white shadow-[0_0_12px_rgba(230,25,25,0.3)]'
                              : done
                                ? 'border border-emerald-500/35 bg-emerald-950/20 text-emerald-200 hover:border-emerald-400/60 hover:text-white'
                                : 'text-[#A89E9E] hover:bg-white/[0.04] hover:text-[#F4F1EE]'
                          }`}
                        >
                          {done && (
                            <Check
                              aria-hidden="true"
                              className={`h-2.5 w-2.5 shrink-0 sm:h-3 sm:w-3 ${
                                isActive ? 'text-white' : 'text-emerald-400'
                              }`}
                            />
                          )}
                          <span className="whitespace-nowrap text-[9.5px] font-semibold uppercase tracking-normal sm:text-[11px] sm:tracking-[0.1em]">
                            {st.idx === 4 ? (
                              <>
                                <span className="lg:hidden">Summary</span>
                                <span className="hidden lg:inline">Confirm</span>
                              </>
                            ) : (
                              st.label
                            )}
                          </span>
                        </button>
                        {idx < WORKFLOW_STEPS.length - 1 && (
                          <ChevronRight
                            aria-hidden="true"
                            className="hidden h-3.5 w-3.5 shrink-0 text-[#A89E9E]/50 sm:block"
                          />
                        )}
                      </Fragment>
                    );
                  })}
                </div>

                {formError && (
                  <div
                    role="alert"
                    className="mt-2.5 flex shrink-0 items-start gap-2 rounded-[2px] border border-[#FF4D4D] bg-[#360508] p-2.5 text-xs text-[#FFD4D4]"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FF4D4D]" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* FLEXIBLE MIDDLE CONTAINER */}
                <div
                  id={`order-step-panel-${activeStep}`}
                  role="tabpanel"
                  aria-labelledby={`order-step-tab-${activeStep}`}
                  className="mt-2.5 flex flex-col justify-between rounded-[2px] border border-white/12 bg-[#080506] p-3.5 sm:mt-3 sm:p-5 lg:min-h-0 lg:flex-1"
                >
                  <div className="lg:studio-scroll lg:-mr-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-5">
                    {/* STEP 1: SCOPE */}
                    {activeStep === 0 && (
                      <div className="space-y-3 sm:space-y-3.5">
                        <div className="border-b cinema-rule pb-2">
                          <h3 className="text-xs font-semibold uppercase tracking-[0.15em] text-[#F4F1EE] sm:text-sm">
                            Scope &amp; Voice Setup
                          </h3>
                        </div>

                        <StudioSelect
                          label="Category"
                          required
                          badgeTone="green"
                          value={categoryId}
                          onChange={handleCategoryChange}
                          options={SERVICE_CATEGORIES.map((c) => ({
                            value: c.id,
                            label: c.label,
                            sublabel: c.sublabel,
                            badge: `From $${c.basePriceUsd}`,
                          }))}
                        />

                        {categoryId === 'festivals' && (
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <StudioSelect
                              label="Event Audience Scale"
                              required
                              badgeTone="green"
                              value={festivalAudienceId}
                              onChange={(nextTier) => {
                                setFestivalAudienceId(nextTier);
                                const t = FESTIVAL_AUDIENCE_TIERS.find((a) => a.id === nextTier);
                                if (t) {
                                  syncWordCountValue(Math.max(t.includedWords, metrics.wordCount, wordCount));
                                }
                              }}
                              options={FESTIVAL_AUDIENCE_TIERS.map((a) => ({
                                value: a.id,
                                label: a.label,
                                sublabel: a.sublabel,
                                badge: a.badge,
                              }))}
                            />

                            <StudioSelect
                              label="Artist / Stage Cuts"
                              badgeTone="green"
                              value={String(festivalTrackCount)}
                              onChange={(v) => setFestivalTrackCount(Number(v))}
                              options={festivalCutOptions}
                            />
                          </div>
                        )}

                        <div>
                          <label
                            htmlFor="srv-title"
                            className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#A89E9E]"
                          >
                            Project Title <span className="text-[#FF4D4D]">*</span>
                          </label>
                          <input
                            id="srv-title"
                            ref={projectTitleRef}
                            type="text"
                            maxLength={ORDER_INPUT_LIMITS.projectTitle}
                            value={projectTitle}
                            onChange={(e) => setProjectTitle(e.target.value)}
                            placeholder="e.g. Summer Brand Campaign Spot"
                            className="min-h-[42px] w-full rounded-[2px] border border-white/18 bg-[#050506] px-3 text-sm text-[#F4F1EE] placeholder:text-[#6B6262] focus:border-[#E61919] focus:outline-none sm:min-h-[46px]"
                          />
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <StudioSelect
                            label="Voice Tone"
                            value={toneId}
                            onChange={setToneId}
                            options={VOCAL_TONES.map((t) => ({
                              value: t.id,
                              label: t.label,
                              sublabel: t.sublabel,
                            }))}
                          />

                          <StudioSelect
                            label="Audio Deliverable"
                            value={formatId}
                            onChange={setFormatId}
                            options={DELIVERABLE_FORMATS.map((f) => ({
                              value: f.id,
                              label: f.label,
                              sublabel: f.sublabel,
                            }))}
                          />
                        </div>

                        <div className="rounded-[2px] border border-white/14 bg-[#050506] p-3.5">
                          {(() => {
                            const sliderMin = quote.includedWordsAllowance;
                            const sliderMax = quote.category.id === 'documentary' ? 8500 : Math.max(1500, sliderMin + 700);
                            const sliderVal = Math.min(sliderMax, Math.max(sliderMin, quote.billedWords));
                            const sliderPct =
                              sliderMax > sliderMin
                                ? Math.max(
                                    0,
                                    Math.min(100, ((sliderVal - sliderMin) / (sliderMax - sliderMin)) * 100)
                                  )
                                : 0;
                            const rateSublabel =
                              quote.category.id === 'documentary'
                                ? 'Included tier · +$18 per 100w ($15 >5k)'
                                : quote.category.id === 'festivals'
                                  ? 'Word pool · +$15 per 100w over'
                                  : `Included tier · +$${quote.category.extraWordPriceUsd} per ${quote.category.extraWordBlock}w over`;

                            return (
                              <>
                                <div className="flex items-center justify-between gap-3">
                                  <div className="min-w-0 flex-1">
                                    <span className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#F4F1EE]">
                                      Script Word Count
                                    </span>
                                    <span className="mt-0.5 block text-[11px] leading-snug text-[#A89E9E]">
                                      {rateSublabel}
                                    </span>
                                  </div>

                                  <div className="flex h-12 shrink-0 items-center overflow-hidden rounded-[2px] border border-white/22 bg-[#080506] transition-colors focus-within:border-[#E61919]">
                                    <input
                                      type="number"
                                      min={sliderMin}
                                      max={25000}
                                      value={wordCountInput}
                                      onChange={(e) => {
                                        const raw = e.target.value;
                                        setWordCountInput(raw);
                                        if (raw.trim() !== '') {
                                          const parsed = Number(raw);
                                          if (!Number.isNaN(parsed) && parsed >= 1) {
                                            const clamped = Math.min(25000, Math.round(parsed));
                                            setWordCount(clamped);
                                            if (!isRushEligible(clamped)) {
                                              setAddons((prev) =>
                                                prev.includes('rush_24h')
                                                  ? prev.filter((x) => x !== 'rush_24h')
                                                  : prev
                                              );
                                            }
                                          }
                                        }
                                      }}
                                      onBlur={() => {
                                        const parsed = Number(wordCountInput);
                                        const candidate =
                                          wordCountInput.trim() === '' || Number.isNaN(parsed) || parsed < 1
                                            ? sliderMin
                                            : Math.min(25000, Math.round(parsed));
                                        const clamped = Math.max(
                                          sliderMin,
                                          Math.max(metrics.wordCount, candidate)
                                        );
                                        syncWordCountValue(clamped);
                                      }}
                                      aria-label="Word count value"
                                      className="h-full w-20 bg-transparent px-2 text-center font-sans text-xl font-bold tabular-nums text-[#F4F1EE] focus:outline-none [appearance:textfield] sm:w-24 sm:text-2xl [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                                    />
                                    <span className="flex h-full items-center border-l border-white/15 bg-white/[0.03] px-3 font-sans text-base font-bold tracking-wider text-emerald-400 select-none sm:text-lg">
                                      W
                                    </span>
                                  </div>
                                </div>

                                <div className="mt-3.5 px-0.5">
                                  <input
                                    type="range"
                                    min={sliderMin}
                                    max={sliderMax}
                                    step={quote.category.id === 'documentary' ? 100 : 25}
                                    value={sliderVal}
                                    aria-label="Adjust script word count"
                                    onChange={(e) => syncWordCountValue(Number(e.target.value))}
                                    style={{
                                      background: `linear-gradient(to right, #e61919 0%, #e61919 ${sliderPct}%, rgba(255,255,255,0.14) ${sliderPct}%, rgba(255,255,255,0.14) 100%)`,
                                    }}
                                    className="studio-range-slider"
                                  />
                                </div>
                              </>
                            );
                          })()}
                        </div>
                      </div>
                    )}

                    {/* STEP 2: SCRIPT */}
                    {activeStep === 1 && (
                      <div className="space-y-3 sm:space-y-3.5">
                        <div className="border-b cinema-rule pb-2">
                          <h3 className="text-xs font-semibold uppercase tracking-[0.15em] text-[#F4F1EE] sm:text-sm">
                            Script &amp; Recording Direction
                          </h3>
                        </div>

                        <div>
                          <div className="mb-1.5 flex items-end justify-between gap-2">
                            <label
                              htmlFor="srv-script"
                              className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#A89E9E]"
                            >
                              English Voiceover Script (Optional if still drafting)
                            </label>
                            {metrics.wordCount > 0 && (
                              <div className="flex shrink-0 flex-col items-end rounded-[2px] border border-emerald-500/35 bg-emerald-950/35 px-2.5 py-1 text-right leading-tight">
                                <span className="whitespace-nowrap font-sans text-[10.5px] font-semibold tabular-nums text-emerald-300">
                                  {metrics.wordCount} {metrics.wordCount === 1 ? 'word' : 'words'}
                                </span>
                                <span className="whitespace-nowrap font-sans text-[9.5px] font-medium tabular-nums text-[#A89E9E]">
                                  Est. {metrics.estimatedDurationLabel}
                                </span>
                              </div>
                            )}
                          </div>
                          <textarea
                            id="srv-script"
                            rows={5}
                            maxLength={ORDER_INPUT_LIMITS.scriptText}
                            value={scriptText}
                            onChange={(e) => {
                              const nextText = e.target.value;
                              setScriptText(nextText);
                              const nextCount = parseScriptMetrics(nextText, categoryId).wordCount;
                              if (nextText.trim()) {
                                syncWordCountValue(Math.max(quote.includedWordsAllowance, nextCount));
                              } else {
                                syncWordCountValue(quote.includedWordsAllowance);
                              }
                            }}
                            placeholder="Paste your final English voiceover script or festival lineup here..."
                            className="w-full rounded-[2px] border border-white/18 bg-[#050506] p-3 text-xs leading-relaxed text-[#F4F1EE] placeholder:text-[#6B6262] focus:border-[#E61919] focus:outline-none sm:text-sm"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="srv-notes"
                            className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#A89E9E]"
                          >
                            Pronunciation &amp; Delivery Notes
                          </label>
                          <input
                            id="srv-notes"
                            type="text"
                            maxLength={ORDER_INPUT_LIMITS.pronunciationNotes}
                            value={pronunciationNotes}
                            onChange={(e) => setPronunciationNotes(e.target.value)}
                            placeholder="Name pronunciations, target pacing, pause cues..."
                            className="min-h-[42px] w-full rounded-[2px] border border-white/18 bg-[#050506] px-3 text-sm text-[#F4F1EE] placeholder:text-[#6B6262] focus:border-[#E61919] focus:outline-none sm:min-h-[46px]"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="srv-ref"
                            className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#A89E9E]"
                          >
                            Reference Track URL (Optional)
                          </label>
                          <input
                            id="srv-ref"
                            type="url"
                            maxLength={ORDER_INPUT_LIMITS.referenceUrl}
                            value={referenceUrl}
                            onChange={(e) => setReferenceUrl(e.target.value)}
                            placeholder="https://..."
                            className="min-h-[42px] w-full rounded-[2px] border border-white/18 bg-[#050506] px-3 text-sm text-[#F4F1EE] placeholder:text-[#6B6262] focus:border-[#E61919] focus:outline-none sm:min-h-[46px]"
                          />
                        </div>
                      </div>
                    )}

                    {/* STEP 3: RIGHTS & ADD-ONS */}
                    {activeStep === 2 && (
                      <div className="space-y-3 sm:space-y-3.5">
                        <div className="border-b cinema-rule pb-2">
                          <h3 className="text-xs font-semibold uppercase tracking-[0.15em] text-[#F4F1EE] sm:text-sm">
                            Licensing &amp; Optional Upgrades
                          </h3>
                        </div>

                        <StudioSelect
                          label="Usage & Broadcast License"
                          required
                          badgeTone="white"
                          value={quote.usageTier.id}
                          onChange={setUsageId}
                          options={quote.availableUsageTiers.map((u) => ({
                            value: u.id,
                            label: u.label,
                            sublabel: u.sublabel,
                            badge: u.badge,
                          }))}
                        />

                        <div>
                          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
                            <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#A89E9E]">
                              Optional Production Add-Ons
                            </p>
                            <span className="text-[10px] text-[#A89E9E]">
                              Pure isolated voice only · no music or SFX (Audition-mastered WAV + MP3)
                            </span>
                          </div>
                          <div className="space-y-2">
                            {quote.availableAddons.map((addon) => {
                              const checked = addons.includes(addon.id) && !addon.disabled;
                              return (
                                <label
                                  key={addon.id}
                                  className={`flex min-h-[44px] items-center justify-between gap-2.5 rounded-[2px] border px-3 py-2 transition-colors ${
                                    addon.disabled
                                      ? 'cursor-not-allowed border-white/8 bg-[#050506]/60 opacity-50'
                                      : checked
                                        ? 'cursor-pointer border-[#E61919] bg-[#240406]/55'
                                        : 'cursor-pointer border-white/12 bg-[#050506] hover:border-white/25'
                                  }`}
                                >
                                  <div className="flex items-start gap-2.5">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      disabled={addon.disabled}
                                      onChange={() => toggleAddon(addon.id)}
                                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#E61919] disabled:cursor-not-allowed"
                                    />
                                    <div className="min-w-0">
                                      <span className="block text-xs font-medium text-[#F4F1EE]">
                                        {addon.label}
                                      </span>
                                      <span className="hidden text-[10.5px] text-[#A89E9E] sm:block">
                                        {addon.detail}
                                      </span>
                                    </div>
                                  </div>
                                  <span className="shrink-0 font-sans text-xs font-semibold tabular-nums text-[#F4F1EE]">
                                    {addon.disabledReason ? addon.disabledReason : `+$${addon.priceUsd}`}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* STEP 4: CLIENT INFO & SIGNATURE */}
                    {activeStep === 3 && (
                      <div className="space-y-2.5 sm:space-y-3">
                        <div className="border-b cinema-rule pb-1.5 sm:pb-2">
                          <h3 className="text-xs font-semibold uppercase tracking-[0.15em] text-[#F4F1EE] sm:text-sm">
                            Client Details, Delivery Date &amp; Signature
                          </h3>
                        </div>

                        {matchedOrdersInClientStep.length > 0 && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-emerald-500/40 bg-emerald-950/30 px-2.5 py-2 text-[11px] text-emerald-200">
                            <span className="min-w-0 flex-1 truncate">
                              Browser draft: {matchedOrdersInClientStep[0].projectTitle}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => applyPreviousContactOnly(matchedOrdersInClientStep[0])}
                                className="rounded-[2px] border border-emerald-400/60 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-100 hover:bg-emerald-500/35"
                              >
                                Fill Contact
                              </button>
                              <button
                                type="button"
                                onClick={() => applyPreviousOrder(matchedOrdersInClientStep[0], 3)}
                                className="rounded-[2px] border border-white/25 bg-black/40 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white hover:border-[#E61919]"
                              >
                                Replace Scope
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-2.5">
                          <div>
                            <label
                              htmlFor="srv-name"
                              className="mb-0.5 block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A89E9E] sm:mb-1 sm:text-[10.5px]"
                            >
                              Full Name <span className="text-[#FF4D4D]">*</span>
                            </label>
                            <input
                              id="srv-name"
                              ref={clientNameRef}
                              type="text"
                              required
                              maxLength={ORDER_INPUT_LIMITS.clientName}
                              value={clientName}
                              onChange={(e) => setClientName(e.target.value)}
                              placeholder="e.g. Jordan Taylor"
                              className="min-h-[38px] w-full rounded-[2px] border border-white/18 bg-[#050506] px-2.5 text-sm text-[#F4F1EE] placeholder:text-[#6B6262] focus:border-[#E61919] focus:outline-none sm:min-h-[44px] sm:px-3"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="srv-email"
                              className="mb-0.5 block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A89E9E] sm:mb-1 sm:text-[10.5px]"
                            >
                              Billing &amp; Delivery Email <span className="text-[#FF4D4D]">*</span>
                            </label>
                            <input
                              id="srv-email"
                              ref={clientEmailRef}
                              type="email"
                              required
                              maxLength={ORDER_INPUT_LIMITS.clientEmail}
                              value={clientEmail}
                              onChange={(e) => setClientEmail(e.target.value)}
                              placeholder="name@company.com"
                              className="min-h-[38px] w-full rounded-[2px] border border-white/18 bg-[#050506] px-2.5 text-sm text-[#F4F1EE] placeholder:text-[#6B6262] focus:border-[#E61919] focus:outline-none sm:min-h-[44px] sm:px-3"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="srv-deadline"
                              className="mb-0.5 block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A89E9E] sm:mb-1 sm:text-[10.5px]"
                            >
                              Delivery Date <span className="text-[#FF4D4D]">*</span>
                            </label>
                              <input
                                id="srv-deadline"
                                ref={deliveryDateRef}
                                type="date"
                                required
                                min={getMinDeliveryDateIso(
                                  addons.includes('rush_24h') && quote.rushEligible,
                                  Date.now(),
                                  quote.billedWords
                                )}
                                value={deliveryDate}
                                onChange={(e) => setDeliveryDate(e.target.value)}
                                className="min-h-[38px] w-full rounded-[2px] border border-white/18 bg-[#050506] px-2.5 text-sm text-[#F4F1EE] [color-scheme:dark] focus:border-[#E61919] focus:outline-none sm:min-h-[44px] sm:px-3"
                              />
                              <span className="mt-1 block text-[10px] text-[#A89E9E]">
                                {addons.includes('rush_24h') && quote.rushEligible
                                  ? '24h Priority Rush active (earliest: tomorrow)'
                                  : `${quote.standardTurnaroundLabel} · min ${quote.standardLeadDays}d lead`}
                              </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label
                                htmlFor="srv-company"
                                className="mb-0.5 block truncate text-[10px] font-semibold uppercase tracking-[0.1em] text-[#A89E9E] sm:mb-1 sm:text-[10.5px]"
                              >
                                Company (Opt.)
                              </label>
                              <input
                                id="srv-company"
                                type="text"
                                maxLength={ORDER_INPUT_LIMITS.companyName}
                                value={companyName}
                                onChange={(e) => setCompanyName(e.target.value)}
                                placeholder="Brand / Fest"
                                className="min-h-[38px] w-full rounded-[2px] border border-white/18 bg-[#050506] px-2.5 text-sm text-[#F4F1EE] placeholder:text-[#6B6262] focus:border-[#E61919] focus:outline-none sm:min-h-[44px] sm:px-3"
                              />
                            </div>

                            <div>
                              <label
                                htmlFor="srv-vat"
                                className="mb-0.5 block truncate text-[10px] font-semibold uppercase tracking-[0.1em] text-[#A89E9E] sm:mb-1 sm:text-[10.5px]"
                              >
                                VAT / Tax (Opt.)
                              </label>
                              <input
                                id="srv-vat"
                                type="text"
                                maxLength={ORDER_INPUT_LIMITS.vatOrTaxId}
                                value={vatOrTaxId}
                                onChange={(e) => setVatOrTaxId(e.target.value)}
                                placeholder="Optional ID"
                                className="min-h-[38px] w-full rounded-[2px] border border-white/18 bg-[#050506] px-2.5 text-sm text-[#F4F1EE] placeholder:text-[#6B6262] focus:border-[#E61919] focus:outline-none sm:min-h-[44px] sm:px-3"
                              />
                            </div>
                          </div>
                        </div>

                        <SignatureCanvas
                          signerName={clientName}
                          valueDataUrl={clientSignatureDataUrl}
                          onChange={setClientSignatureDataUrl}
                        />

                        <label className="flex cursor-pointer items-start gap-2.5 rounded-[2px] border border-white/12 bg-[#050506] p-2.5 text-[11px] leading-snug text-[#B8AEAC] hover:border-white/25">
                          <input
                            id="srv-terms"
                            type="checkbox"
                            checked={acceptedTerms}
                            onChange={(e) => setAcceptedTerms(e.target.checked)}
                            className="mt-0.5 h-4 w-4 shrink-0 accent-[#E61919]"
                          />
                          <span>
                            I confirm the session brief and accept the{' '}
                            <a
                              href="/terms/"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-medium text-[#FF4D4D] underline underline-offset-2 hover:text-white"
                            >
                              Terms of Service
                            </a>{' '}
                            &amp;{' '}
                            <a
                              href="/privacy/"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-medium text-[#FF4D4D] underline underline-offset-2 hover:text-white"
                            >
                              Privacy Policy
                            </a>{' '}
                            (confidential script handling, non-refundable once recorded).{' '}
                            <span className="text-[#FF4D4D]">*</span>
                          </span>
                        </label>
                      </div>
                    )}

                    {/* STEP 5: MOBILE = ORDER SUMMARY | DESKTOP = CONFIRM REVIEW */}
                    {activeStep === 4 && (
                      <div className="space-y-3">
                        {/* MOBILE (< lg): Full Order Summary inside Tab 5 */}
                        <div className="space-y-3 lg:hidden">
                          <div className="flex items-center justify-between gap-2 border-b cinema-rule pb-2">
                            <div className="flex min-w-0 flex-1 items-center gap-2">
                              <img
                                src="/brand/scripten-s-mark-sm.png"
                                alt="Scripten S"
                                width={18}
                                height={28}
                                className="h-7 w-auto shrink-0 object-contain"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#FF4D4D]">
                                  SESSION SUMMARY
                                </p>
                                <p className="truncate text-xs font-medium text-[#F4F1EE]">
                                  {projectTitle || 'Title needed'}
                                </p>
                              </div>
                            </div>
                            <span className="shrink-0 rounded-[2px] border border-white/15 px-2 py-0.5 text-[10px] font-medium text-[#A89E9E]">
                              {deliveryDate
                                ? `Due ${deliveryDate}`
                                : addons.includes('rush_24h') && quote.rushEligible
                                  ? '24h Priority'
                                  : quote.standardTurnaroundLabel}
                            </span>
                          </div>

                          <ul className="divide-y divide-white/8 text-xs">
                            {quote.lineItems.map((item, idx) => (
                              <li key={idx} className="flex items-start justify-between gap-2.5 py-2">
                                <span className="min-w-0 flex-1 text-[#F4F1EE]">{item.label}</span>
                                <span
                                  className={`shrink-0 font-sans font-semibold tabular-nums ${
                                    item.includedTag ? 'text-[9.5px] uppercase text-emerald-400' : 'text-[#F4F1EE]'
                                  }`}
                                >
                                  {item.includedTag ? item.includedTag : `$${item.amountUsd}`}
                                </span>
                              </li>
                            ))}
                          </ul>

                          <div className="flex items-center justify-between border-t border-white/15 pt-2.5">
                            <div>
                              <span className="block text-[10px] font-semibold uppercase tracking-[0.15em] text-[#A89E9E]">
                                Studio Net Total ({clientName || 'Client'})
                              </span>
                              <span className="text-[10.5px] text-[#A89E9E]">
                                Up to {Math.max(quote.billedWords, quote.includedWordsAllowance).toLocaleString('en-US')} words
                                {categoryId === 'festivals' ? ` · ${quote.festivalTrackCount} cuts` : ''}
                              </span>
                            </div>
                            <PriceFigure amount={quote.studioTotalUsd} sizeClass="text-3xl" />
                          </div>

                          <div className="rounded-[2px] border border-[#E61919]/40 bg-[#1A0507]/70 px-3 py-2 text-[11px] leading-snug text-[#D8D0CE]">
                            Studio Invoice PDF downloads now; Contra checkout link sent from{' '}
                            <strong className="text-[#F4F1EE]">scripten@outlook.be</strong> to{' '}
                            <strong className="text-[#F4F1EE]">{clientEmail || 'your email'}</strong> (est.{' '}
                            <strong className="text-[#FF4D4D]">
                              ${quote.contraFeeLowUsd}–${quote.contraFeeHighUsd}
                            </strong>{' '}
                            Contra + card/SEPA checkout fee).
                          </div>
                        </div>

                        {/* DESKTOP (lg+): Specs Review */}
                        <div className="hidden space-y-3 lg:block">
                          <div className="border-b cinema-rule pb-2">
                            <h3 className="text-sm font-semibold uppercase tracking-[0.15em] text-[#F4F1EE]">
                              Confirm Specifications &amp; Order Terms
                            </h3>
                          </div>

                          <dl className="divide-y divide-white/10 rounded-[2px] border border-white/12 bg-[#050506] px-4 text-xs">
                            {[
                              ['Project Title', projectTitle || 'Required in Scope'],
                              [
                                'Session Scope',
                                `${quote.category.label}${
                                  quote.audienceTier
                                    ? ` (${quote.audienceTier.label.split('—')[0].trim()})`
                                    : ''
                                } · Up to ${Math.max(quote.billedWords, quote.includedWordsAllowance).toLocaleString('en-US')} words`,
                              ],
                              ...(categoryId === 'festivals'
                                ? [
                                    [
                                      'Festival Cuts',
                                      `${quote.festivalTrackCount} ${
                                        quote.festivalTrackCount === 1
                                          ? 'continuous track'
                                          : 'separate cuts'
                                      }`,
                                    ],
                                  ]
                                : []),
                              ['Accent & Tone', `Rounded Deep English · ${selectedTone.label}`],
                              ['Audio Format', selectedFormat.label],
                              ['Licensing', quote.usageTier.label],
                              [
                                'Client & Billing Email',
                                clientName && clientEmail
                                  ? `${clientName} (${clientEmail})`
                                  : 'Required in Client',
                              ],
                              ['Target Delivery', deliveryDate || 'Required in Client'],
                              [
                                'Signature & Terms',
                                clientSignatureDataUrl && acceptedTerms
                                  ? 'Signed & Terms Accepted ✓'
                                  : 'Required in Client',
                              ],
                            ].map(([k, v]) => (
                              <div key={k} className="flex items-start justify-between gap-3 py-2">
                                <dt className="shrink-0 font-medium uppercase tracking-wider text-[#A89E9E]">{k}</dt>
                                <dd className="min-w-0 break-words text-right text-[#F4F1EE]">{v}</dd>
                              </div>
                            ))}
                          </dl>

                          <div className="flex items-center justify-between rounded-[2px] border border-[#E61919]/45 bg-[#160507] px-4 py-2.5">
                            <div>
                              <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#FF4D4D]">
                                Studio Net Total ({quote.lineItems.length} items)
                              </span>
                              <span className="text-[11px] text-[#A89E9E]">
                                Est. Contra Checkout (+${quote.contraFeeLowUsd}–${quote.contraFeeHighUsd}): $
                                {quote.estTotalWithContraLowUsd}–${quote.estTotalWithContraHighUsd}
                              </span>
                            </div>
                            <PriceFigure amount={quote.studioTotalUsd} sizeClass="text-2xl" />
                          </div>
                        </div>

                        {isInvoiceStale && (
                          <div className="rounded-[2px] border border-amber-500/50 bg-amber-950/35 px-3 py-2 text-[11px] text-amber-200">
                            Order details updated — confirm again to generate a fresh Studio Invoice PDF reflecting your latest changes.
                          </div>
                        )}
                      </div>
                    )}

                    <div
                      aria-hidden="true"
                      className="pointer-events-none fixed left-0 top-0 h-[1px] w-[1px] overflow-hidden opacity-0"
                    >
                      <input
                        id="x_studio_ref_b9"
                        name="x_studio_ref_b9"
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                        data-1p-ignore="true"
                        data-lpignore="true"
                        data-bwignore="true"
                        data-form-type="other"
                        value={studioRefToken}
                        onChange={(e) => setStudioRefToken(e.target.value)}
                      />
                    </div>
                  </div>

                  {/* PINNED BOTTOM NAVIGATION BAR */}
                  <div className="mt-3 flex shrink-0 items-center justify-between gap-2 border-t cinema-rule pt-3">
                    <button
                      type="button"
                      disabled={activeStep === 0}
                      onClick={() => goToStep(Math.max(0, activeStep - 1) as WorkflowStepIndex)}
                      className="inline-flex min-h-[40px] shrink-0 items-center gap-1 whitespace-nowrap rounded-[2px] border border-white/15 px-2.5 text-[11px] font-medium uppercase tracking-wider text-[#A89E9E] transition-colors hover:border-[#E61919] hover:text-white disabled:pointer-events-none disabled:opacity-30 sm:min-h-[42px] sm:px-3.5 sm:text-xs"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>Previous</span>
                    </button>

                    <span className="hidden text-[11px] uppercase tracking-wider text-[#A89E9E] lg:inline">
                      {activeStep === 4
                        ? 'Confirm in Summary Card →'
                        : WORKFLOW_STEPS[activeStep].label}
                    </span>

                    {activeStep < 4 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setFormError(null);
                          if (activeStep === 0 && projectTitle.trim().length < 2) {
                            setFormError('Please enter a Project Title (at least 2 characters) before continuing.');
                            projectTitleRef.current?.focus();
                            return;
                          }
                          if (activeStep === 1 && !isValidHttpUrl(referenceUrl)) {
                            setFormError('Reference URL must start with https:// or http:// (or leave blank).');
                            return;
                          }
                          if (activeStep === 3) {
                            const err = validateClientStep();
                            if (err) {
                              setFormError(err);
                              return;
                            }
                          }
                          goToStep(Math.min(4, activeStep + 1) as WorkflowStepIndex);
                        }}
                        className="inline-flex min-h-[40px] shrink-0 items-center gap-1 whitespace-nowrap rounded-[2px] border border-[#E61919] bg-[#240406] px-3 text-[11px] font-semibold uppercase tracking-wider text-[#F4F1EE] transition-colors hover:bg-[#C41414] hover:text-white sm:min-h-[42px] sm:px-4 sm:text-xs"
                      >
                        <span>Next Step</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isGenerating}
                        onClick={handleOrderAndInvoice}
                        className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[2px] border border-[#E61919] bg-[#C41414] px-3 text-[11px] font-semibold uppercase tracking-wider text-white shadow-[0_0_16px_rgba(230,25,25,0.3)] transition-colors hover:bg-[#E61919] disabled:opacity-60 lg:hidden"
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {isGenerating
                            ? 'Preparing Invoice...'
                            : isInvoiceStale
                              ? 'Update Invoice'
                              : 'Confirm & Get Invoice'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* DESKTOP ONLY: Sticky Right Summary Column */}
              <div id="order-summary-card" className="hidden lg:col-span-5 lg:block">
                <div className="flex flex-col rounded-[2px] border border-[#E61919]/45 bg-[#080405] p-6 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)]">
                  <div className="flex items-center justify-between border-b cinema-rule pb-4">
                    <div className="flex items-center gap-2.5">
                      <img
                        src="/brand/scripten-s-mark-sm.png"
                        alt="Scripten S"
                        width={24}
                        height={38}
                        className="h-9 w-auto object-contain"
                      />
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#FF4D4D]">
                          SESSION SUMMARY
                        </p>
                        <p className="text-sm font-medium text-[#F4F1EE]">Vellex · Scripten Studio</p>
                      </div>
                    </div>
                            <span className="rounded-[2px] border border-white/15 px-2 py-1 text-[10px] uppercase tracking-wider text-[#A89E9E]">
                              {deliveryDate
                                ? `Due ${deliveryDate}`
                                : addons.includes('rush_24h') && quote.rushEligible
                                  ? '24h Priority'
                                  : quote.standardTurnaroundLabel}
                            </span>
                  </div>

                  <ul className="studio-scroll -mr-1.5 mt-3 divide-y divide-white/8 text-xs lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-3.5">
                    {quote.lineItems.map((item, idx) => (
                      <li key={idx} className="flex items-start justify-between gap-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <span className="block font-medium text-[#F4F1EE]">{item.label}</span>
                          <span className="mt-0.5 block text-[11px] leading-snug text-[#A89E9E]">
                            {item.detail}
                          </span>
                        </div>
                        <span
                          className={`shrink-0 font-sans font-semibold tabular-nums ${
                            item.includedTag ? 'text-[10px] uppercase text-emerald-400' : 'text-[#F4F1EE]'
                          }`}
                        >
                          {item.includedTag ? item.includedTag : `$${item.amountUsd}`}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-4 flex items-center justify-between border-t border-white/15 pt-4">
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-[#A89E9E]">
                        Studio Net Total
                      </span>
                      <span className="text-[11px] text-[#A89E9E]">
                        Up to {Math.max(quote.billedWords, quote.includedWordsAllowance).toLocaleString('en-US')} words
                        {categoryId === 'festivals'
                          ? ` · ${quote.festivalTrackCount} ${
                              quote.festivalTrackCount === 1 ? 'track' : 'tracks'
                            }`
                          : ''}
                      </span>
                    </div>
                    <PriceFigure amount={quote.studioTotalUsd} sizeClass="text-4xl" />
                  </div>

                  <div className="mt-4 rounded-[2px] border border-[#E61919]/40 bg-[#1A0507]/70 p-3.5 text-xs leading-relaxed">
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#FF4D4D]">
                      Contra Settlement Note
                    </p>
                    <p className="mt-1.5 text-[#D8D0CE]">
                      Invoice PDF downloads now; Contra link sent from{' '}
                      <span className="text-white">scripten@outlook.be</span> (est.{' '}
                      <strong className="text-[#FF4D4D]">
                        ${quote.contraFeeLowUsd}–${quote.contraFeeHighUsd} USD
                      </strong>{' '}
                      Contra platform &amp; SEPA/card fee · est.{' '}
                      <strong className="text-white">
                        ${quote.estTotalWithContraLowUsd}–${quote.estTotalWithContraHighUsd}
                      </strong>{' '}
                      total).
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={handleOrderAndInvoice}
                    className="mt-5 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[2px] border border-[#E61919] bg-[#C41414] px-5 text-xs font-semibold uppercase tracking-[0.16em] text-white transition-colors hover:bg-[#E61919] disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D]"
                  >
                    <FileText className="h-4 w-4" />
                    <span>
                      {isGenerating
                        ? 'Preparing Invoice...'
                        : isInvoiceStale
                          ? 'Update Order & Invoice'
                          : 'Confirm Order & Get Invoice'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* PERSISTENT STATUS STRIP */}
        {generatedInvoice && (
          <div className="mt-5 flex flex-col justify-between gap-3 rounded-[2px] border border-[#E61919]/60 bg-[#0B0506] px-4 py-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <span
                className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] ${
                  isInvoiceStale || dispatchStatus === 'fallback'
                    ? 'bg-amber-950/90 text-amber-300'
                    : 'bg-emerald-950/90 text-emerald-300'
                }`}
              >
                {isInvoiceStale || dispatchStatus === 'fallback' ? (
                  <AlertCircle className="h-4 w-4" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
              </span>
              <div className="text-xs">
                <p className="font-semibold text-[#F4F1EE]">
                  {isInvoiceStale
                    ? 'Invoice Outdated — '
                    : dispatchStatus === 'confirmed'
                      ? 'Order Confirmed & Invoice Ready: '
                      : dispatchStatus === 'fallback'
                        ? 'Invoice Downloaded (Manual Send Needed): '
                        : 'Submitting Order & Invoice: '}
                  {generatedInvoice.invoiceId} · ${generatedInvoice.snapshot.studioTotalUsd} USD
                </p>
                <p className="text-[#A89E9E]">
                  {isInvoiceStale
                    ? 'Session edited. Click Confirm Order & Get Invoice to refresh.'
                    : dispatchStatus === 'fallback'
                      ? 'Could not reach instant studio sync — please attach downloaded PDF to scripten@outlook.be.'
                      : `Contra checkout link follows from scripten@outlook.be to ${generatedInvoice.snapshot.clientEmail} · Due ${generatedInvoice.snapshot.deliveryDate}`}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsInvoiceModalOpen(true)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[2px] border border-[#E61919] bg-[#C41414] px-3.5 text-[11px] font-semibold uppercase tracking-wider text-white hover:bg-[#E61919]"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Open Order &amp; Invoice</span>
              </button>
              <a
                href={generatedInvoice.pdfUrl}
                download={generatedInvoice.fileName}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[2px] border border-white/20 bg-[#050506] px-3 text-[11px] font-semibold uppercase tracking-wider text-[#F4F1EE] hover:border-[#E61919]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Invoice PDF</span>
              </a>
            </div>
          </div>
        )}

        {/* STUDIO STATEMENT LIGHTBOX MODAL */}
        {generatedInvoice &&
          isInvoiceModalOpen &&
          createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Statement Preview ${generatedInvoice.invoiceId}`}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-md sm:p-6"
              onClick={(e) => {
                if (e.target === e.currentTarget) setIsInvoiceModalOpen(false);
              }}
            >
              <div
                ref={invoiceDialogCardRef}
                className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[2px] border border-[#E61919] bg-[#080405] shadow-[0_30px_100px_rgba(0,0,0,0.95)]"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b cinema-rule bg-[#050506] px-4 py-3 sm:px-6">
                  <div className="flex items-center gap-3">
                    {dispatchStatus === 'confirmed' ? (
                      <span className="inline-flex items-center gap-1.5 rounded-[2px] bg-emerald-950/90 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                        <Check className="h-3 w-3" /> Logged in Studio Queue
                      </span>
                    ) : dispatchStatus === 'fallback' ? (
                      <span className="inline-flex items-center gap-1.5 rounded-[2px] bg-amber-950/90 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-200">
                        <AlertCircle className="h-3 w-3" /> Sync Unavailable · Manual Send
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-[2px] bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#F4F1EE]">
                        Syncing Brief...
                      </span>
                    )}
                    <span className="text-xs font-semibold tracking-wider text-[#F4F1EE]">
                      {generatedInvoice.invoiceId}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="inline-flex rounded-[2px] border border-white/15 bg-[#080405] p-0.5">
                      <button
                        type="button"
                        onClick={() => setInvoiceViewMode('sheet')}
                        className={`px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider transition-colors ${
                          invoiceViewMode === 'sheet'
                            ? 'bg-[#C41414] text-white'
                            : 'text-[#A89E9E] hover:text-white'
                        }`}
                      >
                        Visual Invoice
                      </button>
                      <button
                        type="button"
                        onClick={() => setInvoiceViewMode('pdf')}
                        className={`px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider transition-colors ${
                          invoiceViewMode === 'pdf'
                            ? 'bg-[#C41414] text-white'
                            : 'text-[#A89E9E] hover:text-white'
                        }`}
                      >
                        PDF Reader
                      </button>
                    </div>

                    <button
                      ref={invoiceModalCloseRef}
                      type="button"
                      onClick={() => setIsInvoiceModalOpen(false)}
                      aria-label="Close statement preview"
                      className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[2px] border border-white/15 text-[#A89E9E] transition-colors hover:border-[#E61919] hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="studio-scroll flex-1 overflow-y-auto p-4 sm:p-6">
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    <div className="order-2 lg:order-1 lg:col-span-7">
                      {invoiceViewMode === 'pdf' ? (
                        <div className="space-y-2.5">
                          <div className="rounded-[2px] border border-white/15 bg-[#050506] px-3 py-2 text-[11px] text-[#A89E9E]">
                            If your mobile browser blocks inline PDF previews, tap{' '}
                            <strong className="text-[#F4F1EE]">Download Signed PDF</strong> or switch to{' '}
                            <button
                              type="button"
                              onClick={() => setInvoiceViewMode('sheet')}
                              className="font-semibold text-[#FF4D4D] underline"
                            >
                              Visual Invoice
                            </button>
                            .
                          </div>
                          <div className="overflow-hidden rounded-[2px] border border-white/15 bg-white">
                            <iframe
                              title={`PDF Preview ${generatedInvoice.invoiceId}`}
                              src={generatedInvoice.pdfUrl}
                              className="h-[540px] w-full"
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="overflow-hidden rounded-[2px] border border-white/20 bg-white text-[#1A1A1F] shadow-2xl">
                          <div className="border-b-[2.5px] border-[#C41414] bg-[#09090B] px-5 py-4 text-[#F7F6F5]">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="flex items-center gap-3">
                                <img
                                  src="/brand/scripten-s-mark-sm.png"
                                  alt="Scripten S"
                                  width={32}
                                  height={50}
                                  className="h-11 w-auto object-contain"
                                />
                                <div>
                                  <p className="text-sm font-bold tracking-wider">VELLEX · SCRIPTEN STUDIO</p>
                                  <p className="mt-1 text-[10.5px] text-[#B8B8C0]">
                                    scripten@outlook.be · contra.com/scripten
                                  </p>
                                </div>
                              </div>
                              <div className="text-left sm:text-right">
                                <p className="text-base font-bold tracking-wide text-white">
                                  STUDIO INVOICE
                                </p>
                                <p className="text-[11px] font-bold text-[#FF5E5E]">
                                  REF: {generatedInvoice.invoiceId}
                                </p>
                                <p className="text-[10px] text-[#C8C8D0]">
                                  ISSUED: {generatedInvoice.issueDate} · QUOTE VALID 14 DAYS · USD
                                </p>
                                <span className="mt-1 inline-block border border-[#C41414] bg-[#36070A] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#FF5E5E]">
                                  ORDER CONFIRMED · PAY VIA CONTRA LINK
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="space-y-4 p-5 text-xs">
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <div className="min-w-0 break-words border-l-[2.5px] border-[#C41414] bg-[#F7F7FA] p-3">
                                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#C41414]">
                                  Client Details
                                </p>
                                <p className="mt-1 break-words font-bold text-[#141418]">
                                  {generatedInvoice.snapshot.clientName}
                                </p>
                                <p className="break-words text-[11px] text-[#4A4A55]">
                                  {generatedInvoice.snapshot.companyName
                                    ? `Company: ${generatedInvoice.snapshot.companyName}`
                                    : 'Independent / Individual Client'}
                                </p>
                                <p className="break-all text-[11px] text-[#4A4A55]">
                                  Billing Email: {generatedInvoice.snapshot.clientEmail}
                                </p>
                                {generatedInvoice.snapshot.vatOrTaxId && (
                                  <p className="break-words text-[11px] text-[#4A4A55]">
                                    VAT / Tax ID: {generatedInvoice.snapshot.vatOrTaxId}
                                  </p>
                                )}
                              </div>

                              <div className="min-w-0 break-words border-l-[2.5px] border-[#09090B] bg-[#F7F7FA] p-3">
                                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#C41414]">
                                  Session Specification
                                </p>
                                <p className="mt-1 break-words font-bold text-[#141418]">
                                  {generatedInvoice.snapshot.projectTitle}
                                </p>
                                <p className="break-words text-[11px] text-[#4A4A55]">
                                  {generatedInvoice.snapshot.categoryLabel}
                                  {generatedInvoice.snapshot.audienceSummary
                                    ? ` (${generatedInvoice.snapshot.audienceSummary})`
                                    : ''}{' '}
                                  · Up to {generatedInvoice.snapshot.billedWords} words
                                  {generatedInvoice.snapshot.categoryId === 'festivals'
                                    ? ` (${generatedInvoice.snapshot.festivalTrackCount} cuts)`
                                    : ''}
                                </p>
                                <p className="break-words text-[11px] text-[#4A4A55]">
                                  Accent &amp; Tone: Rounded Deep English · {generatedInvoice.snapshot.toneLabel}
                                </p>
                                <p className="break-words text-[11px] text-[#4A4A55]">
                                  {generatedInvoice.snapshot.formatLabel}
                                </p>
                                <p className="mt-0.5 break-words text-[11px] font-bold text-[#C41414]">
                                  Due: {generatedInvoice.snapshot.deliveryDate} · {generatedInvoice.snapshot.turnaroundShort}
                                </p>
                              </div>
                            </div>

                            <div className="overflow-hidden border border-[#E2E2E8]">
                              <div className="flex items-center justify-between gap-2 bg-[#09090B] px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-white">
                                <span className="min-w-0 flex-1">Item / Licensing Description</span>
                                <span className="shrink-0 whitespace-nowrap text-right">Amount (USD)</span>
                              </div>
                              <ul className="divide-y divide-[#E4E4EA]">
                                {generatedInvoice.snapshot.lineItems.map((it, idx) => (
                                  <li
                                    key={idx}
                                    className={`flex items-start justify-between gap-3 px-3 py-2 ${
                                      idx % 2 === 1 ? 'bg-[#F8F8FA]' : 'bg-white'
                                    }`}
                                  >
                                    <div>
                                      <span className="block text-[11px] font-semibold text-[#1A1A1F]">
                                        {it.label}
                                      </span>
                                      <span className="block text-[10px] text-[#666670]">
                                        {it.detail}
                                      </span>
                                    </div>
                                    <span
                                      className={`shrink-0 font-sans text-[11px] font-bold tabular-nums ${
                                        it.includedTag ? 'text-emerald-700' : 'text-[#1A1A1F]'
                                      }`}
                                    >
                                      {it.includedTag ? it.includedTag : `$${it.amountUsd.toFixed(2)}`}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>

                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between bg-[#09090B] px-4 py-3 text-white">
                                <div>
                                  <span className="block text-[10.5px] font-bold uppercase tracking-wider">
                                    Studio Net Total
                                  </span>
                                  <span className="block text-[9.5px] text-[#A89E9E]">
                                    Payable to Vellex · Scripten Studio (100% net rate)
                                  </span>
                                </div>
                                <span className="font-sans text-xl font-bold tabular-nums text-emerald-400">
                                  ${generatedInvoice.snapshot.studioTotalUsd.toFixed(2)} USD
                                </span>
                              </div>
                              <p className="border border-[#E4E4EA] bg-[#FAFAFC] px-3 py-1.5 text-[10px] leading-snug text-[#4A4A55]">
                                Standard processor &amp; Contra checkout fees (Card / SEPA / ACH) calculate automatically at payment.
                              </p>
                            </div>

                            {/* Script Metrics & Direction Preview synced with PDF */}
                            {(generatedInvoice.snapshot.scriptWordCount > 0 ||
                              generatedInvoice.snapshot.pronunciationNotes) && (
                              <div className="min-w-0 break-words border-l-2 border-[#09090B] bg-[#F7F7FA] p-2.5 text-[10px] leading-snug text-[#2A2A32]">
                                <p className="font-bold uppercase tracking-wider text-[#141418]">
                                  Brief &amp; Script Metrics
                                  {generatedInvoice.snapshot.scriptWordCount > 0
                                    ? ` (${generatedInvoice.snapshot.scriptWordCount} words · Est. ${generatedInvoice.snapshot.estDurationLabel})`
                                    : ''}
                                </p>
                                {generatedInvoice.snapshot.pronunciationNotes && (
                                  <p className="mt-1 break-words">
                                    <strong>Notes:</strong> {generatedInvoice.snapshot.pronunciationNotes}
                                  </p>
                                )}
                                {generatedInvoice.snapshot.scriptExcerpt && (
                                  <p className="mt-1 break-words text-[#4A4A55]">
                                    “{generatedInvoice.snapshot.scriptExcerpt}”
                                  </p>
                                )}
                              </div>
                            )}

                            {/* Synchronized Rights & Legal Terms (1:1 match with invoicePdf.ts) */}
                            <div className="border-l-2 border-[#C41414] bg-[#F7F7FA] p-2.5 text-[9.5px] leading-snug text-[#3A3A44]">
                              <p className="font-bold uppercase tracking-wider text-[#C41414]">
                                Rights Ownership, Billing Policy &amp; Terms
                              </p>
                              {RIGHTS_POLICY_POINTS.map((pt) => (
                                <p key={pt} className="mt-0.5">
                                  • {pt}
                                </p>
                              ))}
                              <div className="mt-1.5 border-t border-[#E4E4EA] pt-1.5">
                                {LEGAL_CLAUSES.map((clause) => (
                                  <p key={clause} className="mt-0.5">
                                    {clause}
                                  </p>
                                ))}
                              </div>
                            </div>

                            {/* Dual Monochrome Signatures */}
                            <div className="grid grid-cols-1 gap-4 border-t border-[#E0E0E6] pt-3 sm:grid-cols-2">
                              <div>
                                <div className="flex h-12 items-end pb-1">
                                  {generatedInvoice.snapshot.clientSignatureDataUrl ? (
                                    <img
                                      src={generatedInvoice.snapshot.clientSignatureDataUrl}
                                      alt={`${generatedInvoice.snapshot.clientName} signature`}
                                      className="max-h-11 w-auto object-contain"
                                    />
                                  ) : (
                                    <span className="text-xs italic text-[#666670]">
                                      /s/ {generatedInvoice.snapshot.clientName}
                                    </span>
                                  )}
                                </div>
                                <div className="border-t border-[#141418] pt-1 text-[8.5px] font-bold uppercase tracking-wider text-[#141418]">
                                  Client Acceptance · {generatedInvoice.snapshot.clientName}
                                </div>
                              </div>

                              <div className="text-left sm:text-right">
                                <div className="flex h-12 flex-col justify-end pb-1">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#C41414]">
                                    STUDIO ACCEPTANCE: PENDING REVIEW
                                  </span>
                                  <span className="text-[9px] text-[#666670]">
                                    Valid upon brief approval &amp; Contra escrow checkout
                                  </span>
                                </div>
                                <div className="border-t border-[#141418] pt-1 text-[8.5px] font-bold uppercase tracking-wider text-[#141418]">
                                  Vellex · Scripten Studio
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* SETTLEMENT CONSOLE (Clean Single-Invoice Order Confirmation Timeline!) */}
                    <div className="order-1 flex flex-col justify-start gap-4 rounded-[2px] border border-white/14 bg-[#050506] p-5 lg:order-2 lg:col-span-5 lg:sticky lg:top-0 lg:self-start">
                      <div className="space-y-4">
                        <div className="border-b cinema-rule pb-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#FF4D4D]">
                              {dispatchStatus === 'confirmed'
                                ? 'Order Confirmed · Desk Notified'
                                : dispatchStatus === 'fallback'
                                  ? 'Manual Send Needed · Invoice Ready'
                                  : 'Syncing Order · Invoice Ready'}
                            </p>
                            <span className="shrink-0 whitespace-nowrap rounded-[2px] border border-white/15 px-2 py-0.5 font-sans text-[10px] font-semibold tabular-nums tracking-wider text-[#D8D0CE]">
                              Due {generatedInvoice.snapshot.deliveryDate}
                            </span>
                          </div>
                          <div className="mt-2 flex items-baseline justify-between gap-2">
                            <span className="text-xs uppercase tracking-wider text-[#A89E9E]">
                              Invoice Total
                            </span>
                            <PriceFigure amount={generatedInvoice.snapshot.studioTotalUsd} sizeClass="text-3xl" />
                          </div>
                          <p className="mt-1 text-[11px] text-[#A89E9E]">
                            Est. Contra Checkout (+${generatedInvoice.snapshot.contraFeeLowUsd}–$
                            {generatedInvoice.snapshot.contraFeeHighUsd} buyer fee):{' '}
                            <strong className="text-[#F4F1EE]">
                              ${generatedInvoice.snapshot.estTotalWithContraLowUsd}–$
                              {generatedInvoice.snapshot.estTotalWithContraHighUsd}
                            </strong>
                          </p>
                        </div>

                        {dispatchStatus === 'fallback' ? (
                          <div className="space-y-2 rounded-[2px] border border-amber-500/45 bg-amber-950/30 p-3 text-xs leading-relaxed text-amber-100">
                            <p>
                              {formatOrderSyncError(dispatchErrorCode)} Your invoice PDF is saved locally — retry sync below or email it directly to{' '}
                              <strong className="text-white">scripten@outlook.be</strong>.
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={handleRetryDispatch}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[2px] border border-amber-400/60 bg-amber-500/20 px-3 text-[11px] font-semibold uppercase tracking-wider text-white hover:bg-amber-500/35"
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>Retry Server Sync</span>
                              </button>
                              <a
                                href={`mailto:scripten@outlook.be?subject=${encodeURIComponent(
                                  `Voice Order ${generatedInvoice.invoiceId} — ${generatedInvoice.snapshot.projectTitle}`
                                )}&body=${encodeURIComponent(
                                  `${generatedInvoice.briefText}\n\n[Note: Please attach downloaded ${generatedInvoice.fileName}]`
                                )}`}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[2px] border border-white/25 bg-black/50 px-3 text-[11px] font-semibold uppercase tracking-wider text-white hover:border-[#FF4D4D]"
                              >
                                <span>Email Brief Directly →</span>
                              </a>
                            </div>
                          </div>
                        ) : (
                          <ol className="space-y-2.5 text-xs">
                            <li className="flex items-start gap-2.5 rounded-[2px] border border-white/10 bg-white/[0.02] p-2.5">
                              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[2px] bg-emerald-950/90 font-sans text-[10px] font-bold text-emerald-300">
                                01
                              </span>
                              <div>
                                <p className="font-semibold text-[#F4F1EE]">
                                  {dispatchStatus === 'confirmed'
                                    ? 'Single Invoice & Scope Locked'
                                    : 'Dispatching Invoice & Scope'}
                                </p>
                                <p className="mt-0.5 text-[11px] leading-snug text-[#A89E9E]">
                                  {dispatchStatus === 'confirmed' ? (
                                    <>
                                      Invoice <strong className="text-[#D8D0CE]">{generatedInvoice.invoiceId}</strong> is archived with our studio; save your downloaded PDF for{' '}
                                      <strong className="text-[#D8D0CE]">{generatedInvoice.snapshot.clientEmail}</strong>.
                                    </>
                                  ) : (
                                    <>
                                      Confirming <strong className="text-[#D8D0CE]">{generatedInvoice.invoiceId}</strong> with our studio desk — your PDF is already saved locally.
                                    </>
                                  )}
                                </p>
                              </div>
                            </li>
                            <li className="flex items-start gap-2.5 rounded-[2px] border border-[#E61919]/35 bg-[#160507]/60 p-2.5">
                              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[2px] bg-[#240406] font-sans text-[10px] font-bold text-[#FF4D4D]">
                                02
                              </span>
                              <div>
                                <p className="font-semibold text-[#F4F1EE]">Contra Escrow Checkout Link</p>
                                <p className="mt-0.5 text-[11px] leading-snug text-[#D8D0CE]">
                                  We review availability &amp; email your Contra link from{' '}
                                  <strong className="text-white">scripten@outlook.be</strong> to pay via card, SEPA, or ACH. Contra issues your official Paid receipt automatically on payment.
                                </p>
                              </div>
                            </li>
                            <li className="flex items-start gap-2.5 rounded-[2px] border border-white/10 bg-white/[0.02] p-2.5">
                              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[2px] bg-white/10 font-sans text-[10px] font-bold text-[#F4F1EE]">
                                03
                              </span>
                              <div>
                                <p className="font-semibold text-[#F4F1EE]">
                                  Master Delivery ({generatedInvoice.snapshot.turnaroundShort})
                                </p>
                                <p className="mt-0.5 text-[11px] leading-snug text-[#A89E9E]">
                                  48kHz / 24-bit WAV + MP3 delivered by {generatedInvoice.snapshot.deliveryDate} (2 pickup rounds included).
                                </p>
                              </div>
                            </li>
                          </ol>
                        )}

                        <div className="space-y-2.5 pt-1">
                          <a
                            href={generatedInvoice.pdfUrl}
                            download={generatedInvoice.fileName}
                            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[2px] border border-[#E61919] bg-[#C41414] px-4 text-xs font-semibold uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#E61919]"
                          >
                            <Download className="h-4 w-4 shrink-0" />
                            <span>Download Invoice PDF</span>
                          </a>

                          <a
                            href="https://contra.com/scripten"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[2px] border border-white/20 bg-[#0A0506] px-4 text-xs font-semibold uppercase tracking-[0.14em] text-[#F4F1EE] transition-colors hover:border-[#FF4D4D] hover:text-[#FF4D4D]"
                          >
                            <span>View Contra Studio Profile</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>

                        <p className="text-[11px] text-[#A89E9E]">
                          Direct studio desk:{' '}
                          <a
                            href="mailto:scripten@outlook.be"
                            className="text-[#FF4D4D] underline underline-offset-2"
                          >
                            scripten@outlook.be
                          </a>
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setIsInvoiceModalOpen(false)}
                        className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-[2px] border border-white/15 text-xs font-medium uppercase tracking-wider text-[#A89E9E] transition-colors hover:border-white/40 hover:text-white"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>Back to Configurator</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>,
            document.body
          )}
      </div>
    </section>
  );
}
