import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, X } from 'lucide-react';
import { trapTabInsideContainer } from '../utils/focusTrap';
import { acquireStageInert } from '../utils/modalInert';

export interface StudioSelectOption<T extends string = string> {
  value: T;
  label: string;
  sublabel?: string;
  badge?: string;
}

export type StudioBadgeTone = 'green' | 'white' | 'red';

interface StudioSelectProps<T extends string> {
  label: string;
  value: T;
  options: StudioSelectOption<T>[];
  onChange: (value: T) => void;
  required?: boolean;
  badgeTone?: StudioBadgeTone;
}

type ModalPhase = 'closed' | 'entering' | 'open' | 'closing';

function renderStructuredPriceBadge(badge: string, tone: StudioBadgeTone, compact = false) {
  const clean = badge.trim();
  const isIncluded = /^included$/i.test(clean);
  if (isIncluded) {
    return (
      <div className="flex flex-col items-center justify-center text-center leading-none">
        <span
          className={`font-sans font-bold tracking-tight tabular-nums text-emerald-400 ${
            compact ? 'text-sm' : 'text-lg sm:text-xl'
          }`}
        >
          $0
        </span>
        <span className="mt-0.5 text-[8.5px] font-semibold uppercase tracking-[0.14em] text-emerald-300/85">
          Included
        </span>
      </div>
    );
  }

  const fromMatch = /^from\s+(.+)$/i.exec(clean);
  const priceToken = fromMatch ? fromMatch[1] : clean;
  const priceMatch = /^([+-]?\$?)(\d[\d,]*)(.*)$/.exec(priceToken);

  const toneColor =
    tone === 'green' ? 'text-emerald-300' : tone === 'red' ? 'text-[#FF4D4D]' : 'text-[#F4F1EE]';

  if (priceMatch) {
    const [, prefix, digits, suffix] = priceMatch;
    return (
      <div className="flex flex-col items-center justify-center text-center leading-none">
        {fromMatch && (
          <span className="mb-0.5 text-[8.5px] font-semibold uppercase tracking-[0.14em] text-[#A89E9E]">
            From
          </span>
        )}
        <span
          className={`inline-flex items-baseline gap-0.5 font-sans font-bold tracking-tight tabular-nums ${toneColor} ${
            compact ? 'text-sm sm:text-base' : 'text-lg sm:text-xl'
          }`}
        >
          {prefix && (
            <span className={compact ? 'text-[11px] font-semibold' : 'text-xs sm:text-sm font-semibold opacity-85'}>
              {prefix}
            </span>
          )}
          <span>{digits}</span>
          {suffix && <span className="text-[10px] font-semibold opacity-80">{suffix}</span>}
        </span>
      </div>
    );
  }

  return (
    <span className={`font-sans text-xs font-bold uppercase tracking-wider tabular-nums ${toneColor}`}>
      {clean}
    </span>
  );
}

/**
 * Studio selector opening as an origin-morphed centered window-dropdown (GPU FLIP transform
 * from the exact trigger rect -> center screen, and smooth reverse shrink back on close).
 */
export function StudioSelect<T extends string>({
  label,
  value,
  options,
  onChange,
  required = false,
  badgeTone = 'green',
}: StudioSelectProps<T>) {
  const [phase, setPhase] = useState<ModalPhase>('closed');
  const [backdropVisible, setBackdropVisible] = useState(false);
  const dialogCardRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const originRectRef = useRef<DOMRect | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const btnId = useId();
  const titleId = useId();

  const selected = options.find((o) => o.value === value) ?? options[0];
  const isMounted = phase !== 'closed';
  const isInteractiveOpen = phase === 'entering' || phase === 'open';

  const getMorphVector = useCallback(() => {
    const card = dialogCardRef.current;
    const origin = originRectRef.current ?? triggerRef.current?.getBoundingClientRect() ?? null;
    if (!card || !origin) return null;
    const cardRect = card.getBoundingClientRect();
    if (cardRect.width <= 0 || cardRect.height <= 0) return null;
    const dx = origin.left + origin.width / 2 - (cardRect.left + cardRect.width / 2);
    const dy = origin.top + origin.height / 2 - (cardRect.top + cardRect.height / 2);
    const sx = Math.max(0.28, Math.min(1, origin.width / cardRect.width));
    const sy = Math.max(0.11, Math.min(0.45, origin.height / cardRect.height));
    return { dx, dy, sx, sy };
  }, []);

  const openModal = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    originRectRef.current = triggerRef.current?.getBoundingClientRect() ?? null;
    setBackdropVisible(false);
    setPhase('entering');
  };

  const closeModal = useCallback(() => {
    if (phase === 'closed' || phase === 'closing') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || !dialogCardRef.current) {
      setBackdropVisible(false);
      setPhase('closed');
      triggerRef.current?.focus?.({ preventScroll: true });
      return;
    }

    originRectRef.current = triggerRef.current?.getBoundingClientRect() ?? originRectRef.current;
    const card = dialogCardRef.current;

    // Reset card to committed open layout transform BEFORE animating back so inverse morph never skips
    card.style.transition = 'none';
    card.style.transform = 'translate3d(0, 0, 0) scale(1, 1)';
    card.style.opacity = '1';
    void card.offsetWidth;

    const vec = getMorphVector();
    setPhase('closing');

    requestAnimationFrame(() => {
      if (!dialogCardRef.current) return;
      setBackdropVisible(false);
      dialogCardRef.current.style.transition =
        'transform 250ms cubic-bezier(0.32, 0.72, 0, 1), opacity 210ms cubic-bezier(0.4, 0, 1, 1)';
      if (vec) {
        dialogCardRef.current.style.transform = `translate3d(${vec.dx}px, ${vec.dy}px, 0) scale(${vec.sx}, ${vec.sy})`;
      } else {
        dialogCardRef.current.style.transform = 'translate3d(0, 16px, 0) scale(0.92)';
      }
      dialogCardRef.current.style.opacity = '0';
    });

    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setPhase('closed');
      window.setTimeout(() => {
        triggerRef.current?.focus?.({ preventScroll: true });
      }, 0);
    }, 265);
  }, [getMorphVector, phase]);

  useLayoutEffect(() => {
    if (phase !== 'entering' || !dialogCardRef.current) return;
    const card = dialogCardRef.current;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      card.style.transition = '';
      card.style.transform = 'translate3d(0, 0, 0) scale(1)';
      card.style.opacity = '1';
      setBackdropVisible(true);
      setPhase('open');
      return;
    }

    const vec = getMorphVector();
    card.style.transition = 'none';
    if (vec) {
      card.style.transform = `translate3d(${vec.dx}px, ${vec.dy}px, 0) scale(${vec.sx}, ${vec.sy})`;
    } else {
      card.style.transform = 'translate3d(0, 16px, 0) scale(0.9)';
    }
    card.style.opacity = '0.18';
    void card.offsetWidth;

    const rafId = requestAnimationFrame(() => {
      if (!dialogCardRef.current) return;
      dialogCardRef.current.style.transition =
        'transform 290ms cubic-bezier(0.16, 1, 0.3, 1), opacity 210ms ease-out';
      dialogCardRef.current.style.transform = 'translate3d(0, 0, 0) scale(1, 1)';
      dialogCardRef.current.style.opacity = '1';
      setBackdropVisible(true);
      setPhase('open');
    });

    return () => cancelAnimationFrame(rafId);
  }, [getMorphVector, phase]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isMounted) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const releaseInert = acquireStageInert();
    return () => {
      releaseInert();
      document.body.style.overflow = prevOverflow;
    };
  }, [isMounted]);

  useEffect(() => {
    if (!isInteractiveOpen) return;
    const selectedIdx = Math.max(
      0,
      options.findIndex((o) => o.value === value)
    );
    const focusTimer = window.setTimeout(() => {
      optionRefs.current[selectedIdx]?.focus();
    }, 35);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeModal();
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const list = optionRefs.current.filter(Boolean) as HTMLButtonElement[];
        if (list.length === 0) return;
        e.preventDefault();
        const activeIdx = list.findIndex((el) => el === document.activeElement);
        const curIdx = activeIdx >= 0 ? activeIdx : selectedIdx;
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        const nextIdx = (curIdx + delta + list.length) % list.length;
        list[nextIdx]?.focus();
        return;
      }
      trapTabInsideContainer(e, dialogCardRef.current);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKey);
    };
  }, [closeModal, isInteractiveOpen, options, value]);

  return (
    <div className="relative">
      <label
        htmlFor={btnId}
        className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#A89E9E]"
      >
        {label} {required && <span className="text-[#FF4D4D]">*</span>}
      </label>

      <button
        ref={triggerRef}
        id={btnId}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={isInteractiveOpen}
        onClick={openModal}
        className={`flex min-h-[44px] w-full items-center justify-between gap-2.5 rounded-[2px] border px-3 py-2 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D] sm:min-h-[48px] sm:px-3.5 ${
          isInteractiveOpen
            ? 'border-[#E61919] bg-[#160507]'
            : 'border-white/18 bg-[#050506] hover:border-[#E61919]/75'
        }`}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-medium leading-snug text-[#F4F1EE] sm:text-sm">
            {selected.label}
          </span>
          {selected.sublabel && (
            <span className="mt-0.5 hidden text-[10.5px] leading-snug text-[#A89E9E] sm:block sm:line-clamp-1">
              {selected.sublabel}
            </span>
          )}
        </span>

        {selected.badge && (
          <span className="shrink-0 border-l border-white/15 pl-3 pr-0.5">
            {renderStructuredPriceBadge(selected.badge, badgeTone, true)}
          </span>
        )}

        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#FF4D4D] transition-transform duration-200 ${
            isInteractiveOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isMounted &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            data-studio-select-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) closeModal();
            }}
            style={{
              opacity: backdropVisible ? 1 : 0,
              transition: 'opacity 220ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          >
            <div
              ref={dialogCardRef}
              style={{ transformOrigin: 'center center', willChange: 'transform, opacity' }}
              className="flex max-h-[84dvh] w-full max-w-xl flex-col overflow-hidden rounded-[2px] border border-[#E61919]/70 bg-[#080405] shadow-[0_28px_90px_rgba(0,0,0,0.96)]"
            >
              <div className="flex shrink-0 items-center justify-between border-b cinema-rule bg-[#0B0506] px-4 py-3 sm:px-5">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#FF4D4D]">
                    Select Option
                  </p>
                  <h4 id={titleId} className="text-sm font-semibold text-[#F4F1EE] sm:text-base">
                    {label}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  aria-label={`Close ${label} selector`}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-[2px] border border-white/15 bg-[#050506] text-[#A89E9E] transition-colors hover:border-[#E61919] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <ul
                role="listbox"
                aria-labelledby={titleId}
                className="studio-scroll min-h-0 flex-1 space-y-2 overflow-y-auto p-3.5 sm:p-4"
              >
                {options.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  return (
                    <li key={opt.value} role="option" aria-selected={isSelected}>
                      <button
                        ref={(el) => {
                          optionRefs.current[idx] = el;
                        }}
                        type="button"
                        onClick={() => {
                          onChange(opt.value);
                          closeModal();
                        }}
                        className={`flex w-full items-stretch justify-between overflow-hidden rounded-[2px] border text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D] ${
                          isSelected
                            ? 'border-[#E61919] bg-[#240406]/70 text-white'
                            : 'border-white/12 bg-[#050506] text-[#D8D0CE] hover:border-white/30 hover:bg-white/[0.03] hover:text-white'
                        }`}
                      >
                        <div className="min-w-0 flex-1 px-3.5 py-3">
                          <div className="flex items-center gap-2">
                            {isSelected && (
                              <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                            )}
                            <span className="text-sm font-medium text-[#F4F1EE]">{opt.label}</span>
                          </div>
                          {opt.sublabel && (
                            <p className="mt-1 text-xs leading-snug text-[#A89E9E]">
                              {opt.sublabel}
                            </p>
                          )}
                        </div>

                        {opt.badge && (
                          <div
                            className={`flex w-[92px] shrink-0 items-center justify-center border-l px-2.5 py-3 sm:w-[112px] ${
                              isSelected
                                ? 'border-[#E61919]/50 bg-[#140304]/80'
                                : 'border-white/12 bg-white/[0.02]'
                            }`}
                          >
                            {renderStructuredPriceBadge(opt.badge, badgeTone, false)}
                          </div>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
