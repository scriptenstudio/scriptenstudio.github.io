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
  Lock,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  buildProductionBriefText,
  calculateOrderQuote,
  DELIVERABLE_FORMATS,
  FESTIVAL_AUDIENCE_TIERS,
  parseScriptMetrics,
  SERVICE_CATEGORIES,
  STUDIO_ADDONS,
  USAGE_RIGHTS_TIERS,
  VOCAL_TONES,
  type AddonId,
  type DeliverableFormatId,
  type FestivalAudienceId,
  type ServiceCategoryId,
  type UsageRightsId,
  type VocalToneId,
} from '../utils/serviceBriefEngine';
import {
  findOrdersByEmail,
  saveOrderToRegistry,
  type StoredClientOrder,
} from '../utils/orderRegistry';
import { VELLEX_INK_PATHS, VELLEX_SIGN_VIEWBOX } from '../utils/vellexSignature';
import { SignatureCanvas } from './SignatureCanvas';
import { StudioSelect, type StudioSelectOption } from './StudioSelect';

type WorkflowStepIndex = 0 | 1 | 2 | 3 | 4;

const WORKFLOW_STEPS: { idx: WorkflowStepIndex; label: string }[] = [
  { idx: 0, label: 'Scope' },
  { idx: 1, label: 'Script' },
  { idx: 2, label: 'Rights' },
  { idx: 3, label: 'Client' },
  { idx: 4, label: 'Confirm' },
];

const FESTIVAL_CUT_OPTIONS: StudioSelectOption<string>[] = [
  {
    value: '1',
    label: 'Single Continuous Master Track',
    sublabel: 'One opener, DJ drop, trailer, or promo read',
    badge: 'Included',
  },
  ...Array.from({ length: 9 }, (_, i) => {
    const count = i + 2;
    return {
      value: String(count),
      label: `${count} Separate Stage Tracks`,
      sublabel: 'Separate cue-named WAV file per artist/stage (No extra fee)',
      badge: 'Included',
    };
  }),
];

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function generateInvoiceRef(): string {
  const d = new Date();
  const y = d.getFullYear().toString().slice(-2);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const rnd = Math.floor(1000 + Math.random() * 9000);
  return `INV-SCR-${y}${m}${day}-${rnd}`;
}

function formatIssueDate(): string {
  return new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

function uint8ToBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

const DEFAULT_ORDER_WEBHOOK_URL =
  'https://script.google.com/macros/s/AKfycbyHtQgtw1slsyvv3FU0TtbSltdef3qBN6gBxvF16M0qeLVaei4QmMvCxFq-bLYkvlMa/exec';

/**
 * Silent webhook bridge wired to Google Apps Script (doPost) endpoint.
 * Reads VITE_ORDER_WEBHOOK_URL override when present, defaulting cleanly to production webhook.
 */
async function dispatchOrderSilently(payload: Record<string, unknown>): Promise<void> {
  const webhookUrl = import.meta.env.VITE_ORDER_WEBHOOK_URL || DEFAULT_ORDER_WEBHOOK_URL;
  if (!webhookUrl) return;
  try {
    await fetch(webhookUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });
  } catch {
    // Non-blocking fallback so invoice PDF generation always completes cleanly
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
  // Gate & Returning Client Lookup State
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [returningMode, setReturningMode] = useState(false);
  const [lookupEmail, setLookupEmail] = useState('');
  const [lookupAttempted, setLookupAttempted] = useState(false);
  const [foundHistory, setFoundHistory] = useState<StoredClientOrder[]>([]);
  const [loadedFromInvoiceRef, setLoadedFromInvoiceRef] = useState<string | null>(null);

  const [activeStep, setActiveStep] = useState<WorkflowStepIndex>(0);
  const [visitedSteps, setVisitedSteps] = useState<Set<WorkflowStepIndex>>(() => new Set([0]));

  // Step 1: Scope & Format
  const [categoryId, setCategoryId] = useState<ServiceCategoryId>('ads');
  const [festivalAudienceId, setFestivalAudienceId] =
    useState<FestivalAudienceId>('festival_3k_7k');
  const [toneId, setToneId] = useState<VocalToneId>('commercial_confident');
  const [formatId, setFormatId] = useState<DeliverableFormatId>('wav_mp3_both');
  const [wordCount, setWordCount] = useState<number>(100);
  const [wordCountInput, setWordCountInput] = useState<string>('100');
  const [festivalTrackCount, setFestivalTrackCount] = useState<number>(1);
  const [projectTitle, setProjectTitle] = useState('');

  // Step 2: Script & Brief
  const [scriptText, setScriptText] = useState('');
  const [pronunciationNotes, setPronunciationNotes] = useState('');
  const [referenceUrl, setReferenceUrl] = useState('');

  // Step 3: Licensing & Extras
  const [usageId, setUsageId] = useState<UsageRightsId>('commercial');
  const [addons, setAddons] = useState<AddonId[]>([]);

  // Step 4: Client Details, Mandatory Date & Interactive E-Signature
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [deliveryDate, setDeliveryDate] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [vatOrTaxId, setVatOrTaxId] = useState('');
  const [clientSignatureDataUrl, setClientSignatureDataUrl] = useState<string | null>(null);

  const [formError, setFormError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [invoiceViewMode, setInvoiceViewMode] = useState<'sheet' | 'pdf'>('sheet');
  const [generatedInvoice, setGeneratedInvoice] = useState<{
    invoiceId: string;
    issueDate: string;
    pdfUrl: string;
    fileName: string;
    signature: string;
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
  const invoiceModalCloseRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const activeUrl = generatedInvoice?.pdfUrl;
    return () => {
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [generatedInvoice?.pdfUrl]);

  useEffect(() => {
    if (!isInvoiceModalOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsInvoiceModalOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    const rafId = requestAnimationFrame(() => {
      invoiceModalCloseRef.current?.focus();
    });
    return () => {
      cancelAnimationFrame(rafId);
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
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail.trim())) return [];
    return findOrdersByEmail(clientEmail);
  }, [clientEmail, isUnlocked]);

  const selectedTone = VOCAL_TONES.find((t) => t.id === toneId) ?? VOCAL_TONES[0];
  const selectedFormat =
    DELIVERABLE_FORMATS.find((f) => f.id === formatId) ?? DELIVERABLE_FORMATS[0];

  const syncWordCountValue = (nextVal: number) => {
    setWordCount(nextVal);
    setWordCountInput(String(nextVal));
  };

  const focusLockedCockpit = () => {
    requestAnimationFrame(() => {
      if (!cockpitRef.current) return;
      const top = cockpitRef.current.getBoundingClientRect().top + window.scrollY - 62;
      window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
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
    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail.trim());
    const dateValid = Boolean(deliveryDate.trim() && deliveryDate.trim() >= getTodayIso());
    return {
      0: Boolean(projectTitle.trim()),
      1:
        metrics.wordCount > 0 ||
        pronunciationNotes.trim().length > 0 ||
        (visitedSteps.has(1) && activeStep > 1),
      2: visitedSteps.has(2) || activeStep > 2,
      3: Boolean(clientName.trim() && emailValid && dateValid && clientSignatureDataUrl),
      4: Boolean(generatedInvoice && !isInvoiceStale),
    };
  }, [
    projectTitle,
    metrics.wordCount,
    pronunciationNotes,
    visitedSteps,
    activeStep,
    clientName,
    clientEmail,
    deliveryDate,
    clientSignatureDataUrl,
    generatedInvoice,
    isInvoiceStale,
  ]);

  const handleCategoryChange = (nextCat: ServiceCategoryId) => {
    setCategoryId(nextCat);
    const spec = SERVICE_CATEGORIES.find((c) => c.id === nextCat) ?? SERVICE_CATEGORIES[0];
    syncWordCountValue(Math.max(spec.baseWords, metrics.wordCount || spec.baseWords));
    if (nextCat === 'ads') setToneId('commercial_confident');
    else if (nextCat === 'festivals') {
      setToneId('festival_hype');
      setAddons((prev) => prev.filter((x) => x !== 'split_files'));
    } else {
      setToneId('documentary_deep');
      setFestivalTrackCount(1);
    }
  };

  const toggleAddon = (id: AddonId) => {
    setAddons((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      const next =
        id === 'music_bed_mix'
          ? prev.filter((x) => x !== 'music_sound_mix')
          : id === 'music_sound_mix'
            ? prev.filter((x) => x !== 'music_bed_mix')
            : prev;
      return [...next, id];
    });
  };

  const applyPreviousOrder = (prev: StoredClientOrder, startStep: WorkflowStepIndex = 0) => {
    setCategoryId(prev.categoryId);
    setFestivalAudienceId(prev.festivalAudienceId ?? 'festival_3k_7k');
    setToneId(prev.toneId);
    setFormatId(prev.formatId);
    syncWordCountValue(prev.wordCount);
    setFestivalTrackCount(prev.festivalTrackCount);
    const cleanTitle = prev.projectTitle.replace(/\s*\(Reorder\)$/i, '').trim();
    setProjectTitle(`${cleanTitle} (Reorder)`);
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
    setLoadedFromInvoiceRef(prev.invoiceId);
    setFormError(null);
    setIsUnlocked(true);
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

  const handleReturningLookup = () => {
    setLookupAttempted(true);
    setFoundHistory(findOrdersByEmail(lookupEmail));
  };

  const handleContinueAsNewWithEmail = () => {
    if (lookupEmail.trim()) setClientEmail(lookupEmail.trim());
    setLoadedFromInvoiceRef(null);
    setIsUnlocked(true);
    setVisitedSteps(new Set([0]));
    setActiveStep(0);
    focusLockedCockpit();
  };

  const validateClientStep = (): string | null => {
    if (!clientName.trim()) {
      requestAnimationFrame(() => clientNameRef.current?.focus());
      return 'Please enter your Full Name in Client.';
    }
    if (!clientEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail.trim())) {
      requestAnimationFrame(() => clientEmailRef.current?.focus());
      return 'Please enter a valid Email in Client.';
    }
    if (!deliveryDate.trim()) {
      requestAnimationFrame(() => deliveryDateRef.current?.focus());
      return 'Required Delivery Date is mandatory — please pick a date.';
    }
    if (deliveryDate.trim() < getTodayIso()) {
      requestAnimationFrame(() => deliveryDateRef.current?.focus());
      return 'Delivery Date cannot be in the past.';
    }
    if (!clientSignatureDataUrl) {
      return 'Please sign the Client Agreement Signature box before continuing.';
    }
    return null;
  };

  const handleOrderAndInvoice = async () => {
    setFormError(null);

    if (!projectTitle.trim()) {
      setActiveStep(0);
      setFormError('Please enter a Project Title in Scope.');
      requestAnimationFrame(() => projectTitleRef.current?.focus());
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
      const turnaroundShort = addons.includes('rush_24h') ? '12–24h Express' : '48h Standard';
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

      const { generateStudioInvoicePdf } = await import('../utils/invoicePdf');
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

      const fileName = `Scripten-Agency-Invoice-${invoiceId}.pdf`;
      void dispatchOrderSilently({
        invoiceId,
        issueDate,
        fileName,
        studioTotalUsd: finalQuote.studioTotalUsd,
        client: {
          name: clientName.trim(),
          email: clientEmail.trim(),
          company: companyName.trim(),
          vatOrTaxId: vatOrTaxId.trim(),
        },
        project: {
          title: projectTitle.trim(),
          category: finalQuote.category.label,
          audienceSize: audienceSummary,
          tone: selectedTone.label,
          format: selectedFormat.label,
          deliveryDate: deliveryDate.trim(),
          turnaround: turnaroundShort,
          billedWords: finalQuote.billedWords,
          tracks: finalQuote.festivalTrackCount,
        },
        briefText,
        pdfBase64: uint8ToBase64(bytes),
      });

      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
      const pdfUrl = URL.createObjectURL(blob);
      const cleanScript = scriptText.trim().replace(/\s+/g, ' ');

      setGeneratedInvoice({
        invoiceId,
        issueDate,
        pdfUrl,
        fileName,
        signature: currentOrderSignature,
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
          scriptExcerpt: cleanScript.slice(0, 260) + (cleanScript.length > 260 ? ' [...]' : ''),
          pronunciationNotes: pronunciationNotes.trim(),
          studioTotalUsd: finalQuote.studioTotalUsd,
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
        {/* Clean Agency Header (NO temporary QA button!) */}
        <div className="border-b cinema-rule pb-3.5 sm:pb-6">
          <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#FF4D4D] sm:text-[11px]">
            04 &nbsp;·&nbsp; AGENCY BOOKING &amp; INSTANT INVOICE
          </p>
          <h2
            id="order-heading"
            className="font-display mt-1 font-medium tracking-tight text-[#F4F1EE]"
            style={{ fontSize: 'clamp(1.65rem, 4.2vw, 3.2rem)', lineHeight: 1.02 }}
          >
            Build Your <span className="font-normal italic text-[#FF4D4D]">Order.</span>
          </h2>
          <p className="mt-1.5 hidden max-w-2xl text-sm leading-relaxed text-[#A89E9E] sm:block">
            Configure your English voiceover for Ads, Live Festivals, or Documentaries — receive your signed PDF agreement immediately while we send your Contra payment link by email.
          </p>
        </div>

        {/* RELATIVE GATE WRAPPER */}
        <div id="order-cockpit" ref={cockpitRef} className="relative mt-4 sm:mt-6">
          {/* LOCK OVERLAY */}
          {!isUnlocked && (
            <div className="absolute inset-0 z-20 flex items-start justify-center p-2 pt-4 sm:p-6 sm:pt-12">
              <div className="w-full max-w-xl rounded-[2px] border border-[#E61919]/65 bg-[#080405]/95 p-5 shadow-[0_24px_80px_rgba(0,0,0,0.9)] backdrop-blur-md sm:p-7">
                <div className="flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#FF4D4D]">
                  <Lock className="h-3.5 w-3.5" />
                  <span>Studio Order Gate</span>
                </div>

                <h3 className="font-display mt-1.5 text-xl font-medium text-[#F4F1EE] sm:text-3xl">
                  Ready to Configure Your Order?
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#A89E9E] sm:text-sm">
                  Start a fresh studio commission or recall one of your previous orders by email.
                </p>

                {!returningMode ? (
                  <div className="mt-4 grid grid-cols-1 gap-2.5 sm:mt-6 sm:grid-cols-2 sm:gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setFormError(null);
                        setLoadedFromInvoiceRef(null);
                        setIsUnlocked(true);
                        setVisitedSteps(new Set([0]));
                        setActiveStep(0);
                        focusLockedCockpit();
                      }}
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[2px] border border-[#E61919] bg-[#C41414] px-4 text-xs font-semibold uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#E61919] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D]"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Start New Order</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setReturningMode(true);
                        setLookupAttempted(false);
                      }}
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[2px] border border-white/25 bg-[#050506] px-4 text-xs font-semibold uppercase tracking-[0.14em] text-[#F4F1EE] transition-colors hover:border-[#E61919] hover:text-[#FF4D4D] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D]"
                    >
                      <History className="h-4 w-4 text-[#FF4D4D]" />
                      <span>Same As Previous Order</span>
                    </button>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3 border-t cinema-rule pt-3.5">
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
                        Email Used on Previous Order
                      </label>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          id="returning-email-input"
                          type="email"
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
                          {foundHistory.length} Previous Order{foundHistory.length > 1 ? 's' : ''} Found — Pick One:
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
                          <span>Continue cleanly with this email &rarr;</span>
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setReturningMode(false)}
                      className="inline-flex items-center gap-1 text-[11px] uppercase tracking-wider text-[#A89E9E] hover:text-white"
                    >
                      <ArrowLeft className="h-3 w-3" />
                      <span>Back</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MAIN COCKPIT */}
          <div
            inert={!isUnlocked || undefined}
            aria-hidden={!isUnlocked || undefined}
            className={`transition-all duration-300 ${
              isUnlocked ? '' : 'pointer-events-none select-none blur-[6px] opacity-45'
            }`}
          >
            {isUnlocked && (
              <div className="mb-2.5 flex items-center justify-between gap-2 pr-12 text-[11px] sm:mb-3 sm:pr-16 sm:text-xs">
                <span className="truncate text-[#A89E9E]">
                  {loadedFromInvoiceRef ? (
                    <>
                      Preset: <strong className="text-[#FF4D4D]">{loadedFromInvoiceRef}</strong>
                    </>
                  ) : (
                    'Your email identifies your studio account for rapid future reorders.'
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setLookupAttempted(false);
                    setFoundHistory([]);
                    setIsUnlocked(false);
                    setReturningMode(true);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 text-[10.5px] font-medium uppercase tracking-wider text-[#A89E9E] hover:text-[#FF4D4D]"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Previous Orders</span>
                </button>
              </div>
            )}

            {/* PC: Locked Cockpit Left + Sticky Order Summary Right | Mobile: Full-Screen Locked Cockpit (Tab 5 = Summary) */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-10">
              {/* WORKFLOW COCKPIT */}
              <div className="flex h-[calc(100dvh-7.25rem)] min-h-[430px] max-h-[590px] flex-col sm:h-[632px] lg:col-span-7">
                {/* PINNED TOP BAR: 5 Tabs + 4 Arrows + Emerald ✓ Completion Badges */}
                <div
                  role="tablist"
                  aria-label="Order workflow steps"
                  className="flex shrink-0 items-center justify-between gap-0.5 rounded-[2px] border border-white/12 bg-[#080506] p-1 sm:gap-1 sm:p-1.5"
                >
                  {WORKFLOW_STEPS.map((st, idx) => {
                    const isActive = activeStep === st.idx;
                    const done = stepCompleted[st.idx];
                    return (
                      <Fragment key={st.idx}>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          onClick={() => {
                            setFormError(null);
                            goToStep(st.idx);
                          }}
                          className={`flex min-h-[38px] min-w-0 flex-auto items-center justify-center gap-0.5 rounded-[2px] px-1.5 text-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D] sm:min-h-[42px] sm:flex-1 sm:gap-1 sm:px-2 ${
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
                          <span className="whitespace-nowrap text-[8px] font-semibold uppercase tracking-normal min-[360px]:text-[8.5px] sm:text-[11px] sm:tracking-[0.1em]">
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
                            className="h-2.5 w-2.5 shrink-0 text-[#A89E9E]/50 sm:h-3.5 sm:w-3.5"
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
                <div className="mt-2.5 flex min-h-0 flex-1 flex-col justify-between rounded-[2px] border border-white/12 bg-[#080506] p-3.5 sm:mt-3 sm:p-5">
                  <div className="studio-scroll -mr-1.5 min-h-0 flex-1 overflow-y-auto pr-3.5 sm:-mr-2 sm:pr-5">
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
                              onChange={setFestivalAudienceId}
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
                              options={FESTIVAL_CUT_OPTIONS}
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
                            label="Audio Format"
                            value={formatId}
                            onChange={setFormatId}
                            options={DELIVERABLE_FORMATS.map((f) => ({
                              value: f.id,
                              label: f.label,
                              sublabel: f.sublabel,
                            }))}
                          />
                        </div>

                        <div className="rounded-[2px] border border-white/12 bg-[#050506] p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-semibold uppercase tracking-[0.1em] text-[#F4F1EE]">
                              Script Word Count
                            </span>
                            <span className="rounded-[2px] border border-emerald-500/35 bg-emerald-950/35 px-2 py-0.5 font-sans text-[11px] font-semibold tabular-nums text-emerald-300">
                              {quote.billedWords} words (+${quote.category.extraWordPriceUsd} per {quote.category.extraWordBlock} words)
                            </span>
                          </div>
                          <div className="mt-2 flex items-center gap-2.5">
                            <input
                              type="range"
                              min={quote.category.baseWords}
                              max={quote.category.id === 'documentary' ? 8500 : 1500}
                              step={quote.category.id === 'documentary' ? 100 : 25}
                              value={quote.billedWords}
                              aria-label="Adjust script word count"
                              onChange={(e) => syncWordCountValue(Number(e.target.value))}
                              className="h-1.5 flex-1 cursor-pointer accent-[#E61919]"
                            />
                            <input
                              type="number"
                              min={quote.category.baseWords}
                              max={25000}
                              value={wordCountInput}
                              onChange={(e) => {
                                const raw = e.target.value;
                                setWordCountInput(raw);
                                if (raw.trim() !== '') {
                                  const parsed = Number(raw);
                                  if (!Number.isNaN(parsed) && parsed >= 1) {
                                    setWordCount(Math.min(25000, Math.round(parsed)));
                                  }
                                }
                              }}
                              onBlur={() => {
                                const clamped = Math.max(
                                  quote.category.baseWords,
                                  Math.max(metrics.wordCount, wordCount || quote.category.baseWords)
                                );
                                syncWordCountValue(clamped);
                              }}
                              aria-label="Word count value"
                              className="min-h-[38px] w-20 rounded-[2px] border border-white/18 bg-[#080506] px-2 text-center font-sans text-xs font-medium tabular-nums text-[#F4F1EE] focus:border-[#E61919] focus:outline-none sm:w-24 sm:text-sm"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {/* STEP 2: SCRIPT */}
                    {activeStep === 1 && (
                      <div className="space-y-3 sm:space-y-3.5">
                        <div className="border-b cinema-rule pb-2">
                          <h3 className="text-xs font-semibold uppercase tracking-[0.15em] text-[#F4F1EE] sm:text-sm">
                            Script &amp; Direction Brief
                          </h3>
                        </div>

                        <div>
                          <div className="mb-1.5 flex items-end justify-between gap-2">
                            <label
                              htmlFor="srv-script"
                              className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#A89E9E]"
                            >
                              Voiceover Script (Optional if drafting)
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
                            value={scriptText}
                            onChange={(e) => {
                              const nextText = e.target.value;
                              setScriptText(nextText);
                              const nextCount = parseScriptMetrics(nextText, categoryId).wordCount;
                              if (nextCount > wordCount) {
                                syncWordCountValue(nextCount);
                              }
                            }}
                            placeholder="Paste your voiceover script or festival lineup text here..."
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
                            value={pronunciationNotes}
                            onChange={(e) => setPronunciationNotes(e.target.value)}
                            placeholder="Brand accents, phonetic spellings, energy drops..."
                            className="min-h-[42px] w-full rounded-[2px] border border-white/18 bg-[#050506] px-3 text-sm text-[#F4F1EE] placeholder:text-[#6B6262] focus:border-[#E61919] focus:outline-none sm:min-h-[46px]"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="srv-ref"
                            className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#A89E9E]"
                          >
                            Reference Link (Optional)
                          </label>
                          <input
                            id="srv-ref"
                            type="url"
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
                            Licensing &amp; Production Upgrades
                          </h3>
                        </div>

                        <StudioSelect
                          label="Usage & Broadcast License"
                          required
                          badgeTone="white"
                          value={usageId}
                          onChange={setUsageId}
                          options={USAGE_RIGHTS_TIERS.map((u) => ({
                            value: u.id,
                            label: u.label,
                            sublabel: u.sublabel,
                            badge: u.badge,
                          }))}
                        />

                        <div>
                          <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#A89E9E]">
                            Optional Upgrades
                          </p>
                          <div className="space-y-2">
                            {STUDIO_ADDONS.filter(
                              (addon) => !(categoryId === 'festivals' && addon.id === 'split_files')
                            ).map((addon) => {
                              const checked = addons.includes(addon.id);
                              return (
                                <label
                                  key={addon.id}
                                  className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-2.5 rounded-[2px] border px-3 py-2 transition-colors ${
                                    checked
                                      ? 'border-[#E61919] bg-[#240406]/55'
                                      : 'border-white/12 bg-[#050506] hover:border-white/25'
                                  }`}
                                >
                                  <div className="flex items-start gap-2.5">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => toggleAddon(addon.id)}
                                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#E61919]"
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
                                    +${addon.priceUsd}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* STEP 4: CLIENT INFO & DIGITAL ACCEPTANCE SIGNATURE */}
                    {activeStep === 3 && (
                      <div className="space-y-2.5 sm:space-y-3">
                        <div className="border-b cinema-rule pb-1.5 sm:pb-2">
                          <h3 className="text-xs font-semibold uppercase tracking-[0.15em] text-[#F4F1EE] sm:text-sm">
                            Client Info, Delivery Date &amp; Signature
                          </h3>
                        </div>

                        {matchedOrdersInClientStep.length > 0 && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-emerald-500/40 bg-emerald-950/30 px-2.5 py-2 text-[11px] text-emerald-200">
                            <span className="min-w-0 flex-1 truncate">
                              Saved account: {matchedOrdersInClientStep[0].projectTitle}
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
                              Email for Invoice &amp; Link <span className="text-[#FF4D4D]">*</span>
                            </label>
                            <input
                              id="srv-email"
                              ref={clientEmailRef}
                              type="email"
                              required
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
                              min={getTodayIso()}
                              value={deliveryDate}
                              onChange={(e) => setDeliveryDate(e.target.value)}
                              className="min-h-[38px] w-full rounded-[2px] border border-white/18 bg-[#050506] px-2.5 text-sm text-[#F4F1EE] [color-scheme:dark] focus:border-[#E61919] focus:outline-none sm:min-h-[44px] sm:px-3"
                            />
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
                      </div>
                    )}

                    {/* STEP 5: MOBILE = NATIVE ORDER SUMMARY | DESKTOP = CONFIRM REVIEW */}
                    {activeStep === 4 && (
                      <div className="space-y-3">
                        {/* MOBILE (< lg): Full Order Summary inside Tab 5 */}
                        <div className="space-y-3 lg:hidden">
                          <div className="flex items-center justify-between gap-2 border-b cinema-rule pb-2">
                            <div className="flex min-w-0 flex-1 items-center gap-2">
                              <img
                                src="/brand/scripten-s-mark.png"
                                alt="Scripten S"
                                width={18}
                                height={28}
                                className="h-7 w-auto shrink-0 object-contain"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#FF4D4D]">
                                  ORDER SUMMARY
                                </p>
                                <p className="truncate text-xs font-medium text-[#F4F1EE]">
                                  {projectTitle || 'Title needed'}
                                </p>
                              </div>
                            </div>
                            <span className="shrink-0 rounded-[2px] border border-white/15 px-2 py-0.5 text-[10px] font-medium text-[#A89E9E]">
                              {deliveryDate ? `Due ${deliveryDate}` : quote.category.defaultTurnaround}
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
                                Up to {quote.billedWords} words
                                {categoryId === 'festivals' ? ` · ${quote.festivalTrackCount} cuts` : ''}
                              </span>
                            </div>
                            <PriceFigure amount={quote.studioTotalUsd} sizeClass="text-3xl" />
                          </div>

                          <div className="rounded-[2px] border border-[#E61919]/40 bg-[#1A0507]/70 px-3 py-2 text-[11px] leading-snug text-[#D8D0CE]">
                            We send your Contra payment link + this invoice to{' '}
                            <strong className="text-[#F4F1EE]">{clientEmail || 'your email'}</strong> (~$25–$40 Contra fee at checkout; est.{' '}
                            <strong className="text-[#FF4D4D]">
                              ${quote.estTotalWithContraLowUsd}–${quote.estTotalWithContraHighUsd}
                            </strong>{' '}
                            total).
                          </div>
                        </div>

                        {/* DESKTOP (lg+): Specs Review (Single CTA lives right inside ORDER SUMMARY column!) */}
                        <div className="hidden space-y-3 lg:block">
                          <div className="border-b cinema-rule pb-2">
                            <h3 className="text-sm font-semibold uppercase tracking-[0.15em] text-[#F4F1EE]">
                              Confirm Specifications &amp; Legal Acceptance
                            </h3>
                          </div>

                          <dl className="divide-y divide-white/10 rounded-[2px] border border-white/12 bg-[#050506] px-4 text-xs">
                            {[
                              ['Project Title', projectTitle || 'Required in Scope'],
                              [
                                'Order Scope',
                                `${quote.category.label}${
                                  quote.audienceTier
                                    ? ` (${quote.audienceTier.label.split('—')[0].trim()})`
                                    : ''
                                } · Up to ${quote.billedWords} words`,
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
                              ['Vocal Direction', `English · ${selectedTone.label}`],
                              ['Audio Format', selectedFormat.label],
                              ['Licensing', quote.usageTier.label],
                              [
                                'Client & Payment Email',
                                clientName && clientEmail
                                  ? `${clientName} (${clientEmail})`
                                  : 'Required in Client',
                              ],
                              ['Delivery Date', deliveryDate || 'Required in Client'],
                              [
                                'Client Signature',
                                clientSignatureDataUrl ? 'Signed ✓ (Attached to PDF)' : 'Required in Client',
                              ],
                            ].map(([k, v]) => (
                              <div key={k} className="flex justify-between gap-2 py-2">
                                <dt className="font-medium uppercase tracking-wider text-[#A89E9E]">{k}</dt>
                                <dd className="text-right text-[#F4F1EE]">{v}</dd>
                              </div>
                            ))}
                          </dl>

                          <div className="flex items-center justify-between rounded-[2px] border border-[#E61919]/45 bg-[#160507] px-4 py-2.5">
                            <div>
                              <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#FF4D4D]">
                                Studio Net Total ({quote.lineItems.length} items)
                              </span>
                              <span className="text-[11px] text-[#A89E9E]">
                                Est. Contra Checkout (+$25–$40): ${quote.estTotalWithContraLowUsd}–${quote.estTotalWithContraHighUsd}
                              </span>
                            </div>
                            <PriceFigure amount={quote.studioTotalUsd} sizeClass="text-2xl" />
                          </div>
                        </div>

                        {isInvoiceStale && (
                          <div className="rounded-[2px] border border-amber-500/50 bg-amber-950/35 px-3 py-2 text-[11px] text-amber-200">
                            Order modified — generate an updated signed invoice to reflect your latest changes.
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* PINNED BOTTOM NAVIGATION BAR (ZERO duplicate CTA on PC!) */}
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
                        ? 'Use Order Button in Summary →'
                        : WORKFLOW_STEPS[activeStep].label}
                    </span>

                    {activeStep < 4 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setFormError(null);
                          if (activeStep === 0 && !projectTitle.trim()) {
                            setFormError('Please enter a Project Title before continuing.');
                            projectTitleRef.current?.focus();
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
                      /* Mobile-only CTA inside Tab 5 SUMMARY; hidden on PC so ORDER SUMMARY has the 1 clean button! */
                      <button
                        type="button"
                        disabled={isGenerating}
                        onClick={handleOrderAndInvoice}
                        className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[2px] border border-[#E61919] bg-[#C41414] px-3 text-[11px] font-semibold uppercase tracking-wider text-white shadow-[0_0_16px_rgba(230,25,25,0.3)] transition-colors hover:bg-[#E61919] disabled:opacity-60 lg:hidden"
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {isGenerating
                            ? 'Rendering...'
                            : isInvoiceStale
                              ? 'Update Invoice'
                              : 'Order & See My Invoice'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* DESKTOP ONLY (Hidden on mobile where Tab 5 IS Order Summary): Sticky Right Summary Column */}
              <div id="order-summary-card" className="hidden lg:col-span-5 lg:block">
                <div className="flex flex-col rounded-[2px] border border-[#E61919]/45 bg-[#080405] p-6 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)]">
                  <div className="flex items-center justify-between border-b cinema-rule pb-4">
                    <div className="flex items-center gap-2.5">
                      <img
                        src="/brand/scripten-s-mark.png"
                        alt="Scripten S"
                        width={24}
                        height={38}
                        className="h-9 w-auto object-contain"
                      />
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#FF4D4D]">
                          ORDER SUMMARY
                        </p>
                        <p className="text-sm font-medium text-[#F4F1EE]">Scripten Agency</p>
                      </div>
                    </div>
                    <span className="rounded-[2px] border border-white/15 px-2 py-1 text-[10px] uppercase tracking-wider text-[#A89E9E]">
                      {deliveryDate ? `Due ${deliveryDate}` : quote.category.defaultTurnaround}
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
                        Studio Invoice Total
                      </span>
                      <span className="text-[11px] text-[#A89E9E]">
                        Up to {quote.billedWords} words
                        {categoryId === 'festivals' ? ` · ${quote.festivalTrackCount} tracks` : ''}
                      </span>
                    </div>
                    <PriceFigure amount={quote.studioTotalUsd} sizeClass="text-4xl" />
                  </div>

                  <div className="mt-4 rounded-[2px] border border-[#E61919]/40 bg-[#1A0507]/70 p-3.5 text-xs leading-relaxed">
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#FF4D4D]">
                      Contra Payment Link &amp; Fees
                    </p>
                    <p className="mt-1.5 text-[#D8D0CE]">
                      We send your official Contra payment link together with this invoice to your email. Expect approx.{' '}
                      <strong className="text-[#FF4D4D]">$25 – $40 USD</strong> Contra buyer fees at checkout (est.{' '}
                      <span className="font-sans font-semibold tabular-nums text-[#F4F1EE]">
                        ${quote.estTotalWithContraLowUsd}–${quote.estTotalWithContraHighUsd}
                      </span>{' '}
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
                        ? 'Rendering Studio PDF...'
                        : isInvoiceStale
                          ? 'Regenerate & See My Invoice'
                          : 'Order & See My Invoice'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* COMPACT PERSISTENT STATUS STRIP AFTER MODAL CLOSES */}
        {generatedInvoice && (
          <div className="mt-5 flex flex-col justify-between gap-3 rounded-[2px] border border-[#E61919]/60 bg-[#0B0506] px-4 py-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <span
                className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] ${
                  isInvoiceStale
                    ? 'bg-amber-950/90 text-amber-300'
                    : 'bg-emerald-950/90 text-emerald-300'
                }`}
              >
                {isInvoiceStale ? <AlertCircle className="h-4 w-4" /> : <Check className="h-4 w-4" />}
              </span>
              <div className="text-xs">
                <p className="font-semibold text-[#F4F1EE]">
                  {isInvoiceStale ? 'Invoice Outdated — ' : 'Order Submitted · Invoice Ready: '}
                  {generatedInvoice.invoiceId} · ${generatedInvoice.snapshot.studioTotalUsd} USD
                </p>
                <p className="text-[#A89E9E]">
                  {isInvoiceStale
                    ? 'Order modified. Click Order & See My Invoice in Summary to refresh.'
                    : `Payment link will be sent to ${generatedInvoice.snapshot.clientEmail} · Due ${generatedInvoice.snapshot.deliveryDate}`}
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
                <span>Open Invoice</span>
              </button>
              <a
                href={generatedInvoice.pdfUrl}
                download={generatedInvoice.fileName}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[2px] border border-white/20 bg-[#050506] px-3 text-[11px] font-semibold uppercase tracking-wider text-[#F4F1EE] hover:border-[#E61919]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>PDF</span>
              </a>
            </div>
          </div>
        )}

        {/* STUDIO INVOICE LIGHTBOX MODAL (Dual Signatures · Agency "We" Copy · Zero Circle Stamp) */}
        {generatedInvoice &&
          isInvoiceModalOpen &&
          createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Invoice Preview ${generatedInvoice.invoiceId}`}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-md sm:p-6"
              onClick={(e) => {
                if (e.target === e.currentTarget) setIsInvoiceModalOpen(false);
              }}
            >
              <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[2px] border border-[#E61919] bg-[#080405] shadow-[0_30px_100px_rgba(0,0,0,0.95)]">
                {/* Modal Top Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b cinema-rule bg-[#050506] px-4 py-3 sm:px-6">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1.5 rounded-[2px] bg-emerald-950/90 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                      <Check className="h-3 w-3" /> Order Submitted
                    </span>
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
                      aria-label="Close invoice preview"
                      className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[2px] border border-white/15 text-[#A89E9E] transition-colors hover:border-[#E61919] hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Modal Split Body */}
                <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    {/* PAPER REPLICA OR EMBEDDED PDF VIEWER */}
                    <div className="order-2 lg:order-1 lg:col-span-7">
                      {invoiceViewMode === 'pdf' ? (
                        <div className="space-y-2.5">
                          <div className="rounded-[2px] border border-white/15 bg-[#050506] px-3 py-2 text-[11px] text-[#A89E9E]">
                            If your mobile browser restricts inline PDF embeds, tap{' '}
                            <strong className="text-[#F4F1EE]">Download Signed PDF</strong> above or switch to{' '}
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
                          {/* Obsidian Agency Banner */}
                          <div className="border-b-[2.5px] border-[#C41414] bg-[#09090B] px-5 py-4 text-[#F7F6F5]">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="flex items-center gap-3">
                                <img
                                  src="/brand/scripten-s-mark.png"
                                  alt="Scripten S"
                                  width={32}
                                  height={50}
                                  className="h-11 w-auto object-contain"
                                />
                                <div>
                                  <p className="text-sm font-bold tracking-wider">SCRIPTEN AGENCY</p>
                                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#FF5E5E]">
                                    ENGLISH BROADCAST VOICE OVER AGENCY
                                  </p>
                                  <p className="mt-0.5 text-[10px] text-[#B8B8C0]">
                                    scriptenagency@gmail.com · contra.com/scripten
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
                                  ISSUED: {generatedInvoice.issueDate} · VALID 14 DAYS · USD
                                </p>
                                <span className="mt-1 inline-block border border-[#C41414] bg-[#36070A] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#FF5E5E]">
                                  AWAITING PAYMENT · CONTRA LINK
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="space-y-4 p-5 text-xs">
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <div className="border-l-[2.5px] border-[#C41414] bg-[#F7F7FA] p-3">
                                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#C41414]">
                                  Billed To / Client
                                </p>
                                <p className="mt-1 font-bold text-[#141418]">
                                  {generatedInvoice.snapshot.clientName}
                                </p>
                                <p className="text-[11px] text-[#4A4A55]">
                                  {generatedInvoice.snapshot.companyName || 'Direct Agency Commission'}
                                </p>
                                <p className="text-[11px] text-[#4A4A55]">
                                  Payment Email: {generatedInvoice.snapshot.clientEmail}
                                </p>
                                {generatedInvoice.snapshot.vatOrTaxId && (
                                  <p className="text-[11px] text-[#4A4A55]">
                                    VAT / Tax: {generatedInvoice.snapshot.vatOrTaxId}
                                  </p>
                                )}
                              </div>

                              <div className="border-l-[2.5px] border-[#09090B] bg-[#F7F7FA] p-3">
                                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#C41414]">
                                  Commission Specification
                                </p>
                                <p className="mt-1 font-bold text-[#141418]">
                                  {generatedInvoice.snapshot.projectTitle}
                                </p>
                                <p className="text-[11px] text-[#4A4A55]">
                                  {generatedInvoice.snapshot.categoryLabel}
                                  {generatedInvoice.snapshot.audienceSummary
                                    ? ` (${generatedInvoice.snapshot.audienceSummary})`
                                    : ''}{' '}
                                  · Up to {generatedInvoice.snapshot.billedWords} words
                                  {generatedInvoice.snapshot.categoryId === 'festivals'
                                    ? ` (${generatedInvoice.snapshot.festivalTrackCount} cuts)`
                                    : ''}
                                </p>
                                <p className="text-[11px] text-[#4A4A55]">
                                  Voice: English · {generatedInvoice.snapshot.toneLabel}
                                </p>
                                <p className="text-[11px] text-[#4A4A55]">
                                  {generatedInvoice.snapshot.formatLabel}
                                </p>
                                <p className="mt-0.5 text-[11px] font-bold text-[#C41414]">
                                  Due: {generatedInvoice.snapshot.deliveryDate} ({generatedInvoice.snapshot.turnaroundShort})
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

                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              <div className="border border-[#C41414] bg-[#FDF4F4] p-2.5 text-[10.5px] leading-snug text-[#2B1B1B]">
                                <span className="block font-bold uppercase text-[#C41414]">
                                  Contra Buyer Fee (~$25–$40)
                                </span>
                                <span>
                                  Est. checkout total:{' '}
                                  <strong>
                                    ${generatedInvoice.snapshot.estTotalWithContraLowUsd}–$
                                    {generatedInvoice.snapshot.estTotalWithContraHighUsd}
                                  </strong>
                                </span>
                              </div>
                              <div className="flex items-center justify-between bg-[#09090B] px-3.5 py-2.5 text-white">
                                <span className="text-[10.5px] font-bold uppercase tracking-wider">
                                  Studio Net Total
                                </span>
                                <span className="font-sans text-lg font-bold tabular-nums text-[#FF5E5E]">
                                  ${generatedInvoice.snapshot.studioTotalUsd.toFixed(2)} USD
                                </span>
                              </div>
                            </div>

                            {/* Legal Policy Terms matching PDF 1:1 */}
                            <div className="border-l-2 border-[#C41414] bg-[#F7F7FA] p-2.5 text-[9.5px] leading-snug text-[#3A3A44]">
                              <p className="font-bold uppercase tracking-wider text-[#C41414]">
                                Production Policy, Cancellation &amp; New Script Rules
                              </p>
                              <p className="mt-1">
                                1. Bookings are final &amp; non-refundable once recording starts or files are delivered.
                              </p>
                              <p>
                                2. Includes 2 free pickups within 7 days strictly for tone/pacing/pronunciation of the original script.
                              </p>
                              <p>
                                3. Entirely new scripts post-booking are billed cleanly by standard word-count rates — previously bought Broadcast/Commercial rights are NOT recharged.
                              </p>
                            </div>

                            {/* DUAL MONOCHROME SIGNATURES (Client Left + Studio Agency Right · Zero Stamp!) */}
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
                                <div className="flex h-12 items-end sm:justify-end">
                                  <svg
                                    viewBox={VELLEX_SIGN_VIEWBOX}
                                    className="h-11 w-40 overflow-visible"
                                    aria-label="Scripten Agency monochrome signature"
                                  >
                                    {VELLEX_INK_PATHS.map((d, i) => (
                                      <path
                                        key={i}
                                        d={d}
                                        fill="none"
                                        stroke="#141418"
                                        strokeWidth="2.0"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                      />
                                    ))}
                                  </svg>
                                </div>
                                <div className="border-t border-[#141418] pt-1 text-[8.5px] font-bold uppercase tracking-wider text-[#141418]">
                                  Vellex · Scripten Agency Authorized
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* AGENCY PAYMENT LINK & CONFIRMATION CONSOLE */}
                    <div className="order-1 flex flex-col justify-start gap-4 rounded-[2px] border border-white/12 bg-[#050506] p-5 lg:order-2 lg:col-span-5 lg:sticky lg:top-0 lg:self-start">
                      <div className="space-y-3">
                        <div>
                          <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#FF4D4D]">
                            Order Logged · Invoice Ready
                          </p>
                          <div className="mt-1.5 flex items-baseline gap-2">
                            <span className="text-xs uppercase tracking-wider text-[#A89E9E]">Total Due:</span>
                            <PriceFigure amount={generatedInvoice.snapshot.studioTotalUsd} sizeClass="text-2xl" />
                          </div>
                          <p className="mt-2 text-xs leading-relaxed text-[#A89E9E]">
                            Your signed order (<strong className="text-[#F4F1EE]">{generatedInvoice.invoiceId}</strong>) has been registered by our studio. We will send your Contra payment link together with this invoice directly to{' '}
                            <strong className="text-[#F4F1EE]">{generatedInvoice.snapshot.clientEmail}</strong> (expect ~$25–$40 Contra platform fees at checkout).
                          </p>
                        </div>

                        <div className="space-y-2.5 pt-1">
                          <a
                            href={generatedInvoice.pdfUrl}
                            download={generatedInvoice.fileName}
                            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[2px] border border-[#E61919] bg-[#C41414] px-4 text-xs font-semibold uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#E61919]"
                          >
                            <Download className="h-4 w-4 shrink-0" />
                            <span>Download Signed PDF</span>
                          </a>

                          <a
                            href="https://contra.com/scripten"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[2px] border border-white/25 bg-[#0A0506] px-4 text-xs font-semibold uppercase tracking-[0.14em] text-[#F4F1EE] transition-colors hover:border-[#FF4D4D] hover:text-[#FF4D4D]"
                          >
                            <span>View Contra Studio Profile</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>

                        <p className="text-[11px] text-[#A89E9E]">
                          Need an urgent update? Direct agency desk:{' '}
                          <a
                            href="mailto:scriptenagency@gmail.com"
                            className="text-[#FF4D4D] underline underline-offset-2"
                          >
                            scriptenagency@gmail.com
                          </a>
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setIsInvoiceModalOpen(false)}
                        className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-[2px] border border-white/15 text-xs font-medium uppercase tracking-wider text-[#A89E9E] transition-colors hover:border-white/40 hover:text-white"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>Back to Order Builder</span>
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
