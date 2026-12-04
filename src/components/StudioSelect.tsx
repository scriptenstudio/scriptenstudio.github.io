import { useEffect, useId, useRef, useState } from 'react';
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

const BADGE_CLASSES: Record<StudioBadgeTone, string> = {
  green: 'border border-emerald-500/40 bg-emerald-950/45 text-emerald-300',
  white: 'border border-white/25 bg-white/10 text-white',
  red: 'border border-[#E61919]/45 bg-[#240406] text-[#FF4D4D]',
};

/**
 * Studio selector opening a centered blurred-backdrop dialog with full keyboard navigation
 * (Escape, ArrowUp/ArrowDown, Tab trap) and instant selection.
 */
export function StudioSelect<T extends string>({
  label,
  value,
  options,
  onChange,
  required = false,
  badgeTone = 'green',
}: StudioSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const dialogCardRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const btnId = useId();
  const titleId = useId();

  const selected = options.find((o) => o.value === value) ?? options[0];
  const badgeStyle = BADGE_CLASSES[badgeTone];

  const closeModal = () => {
    setOpen(false);
    triggerRef.current?.focus?.({ preventScroll: true });
  };

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const releaseInert = acquireStageInert();

    const selectedIdx = Math.max(
      0,
      options.findIndex((o) => o.value === value)
    );
    const focusTimer = window.setTimeout(() => {
      optionRefs.current[selectedIdx]?.focus();
    }, 25);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus?.({ preventScroll: true });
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
      releaseInert();
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, options, value]);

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
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={`flex min-h-[42px] w-full items-center justify-between gap-2.5 rounded-[2px] border px-3 py-2 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D] sm:min-h-[46px] sm:px-3.5 ${
          open
            ? 'border-[#E61919] bg-[#160507]'
            : 'border-white/18 bg-[#050506] hover:border-[#E61919]/70'
        }`}
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-xs font-medium text-[#F4F1EE] sm:text-sm">
              {selected.label}
            </span>
            {selected.badge && (
              <span
                className={`shrink-0 rounded-[2px] px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider ${badgeStyle}`}
              >
                {selected.badge}
              </span>
            )}
          </span>
          {selected.sublabel && (
            <span className="mt-0.5 hidden truncate text-[10.5px] text-[#A89E9E] sm:block">
              {selected.sublabel}
            </span>
          )}
        </span>

        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#FF4D4D] transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            data-studio-select-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) closeModal();
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          >
            <div
              ref={dialogCardRef}
              className="flex max-h-[84dvh] w-full max-w-lg flex-col overflow-hidden rounded-[2px] border border-[#E61919]/65 bg-[#080405] shadow-[0_24px_80px_rgba(0,0,0,0.95)]"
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
                        className={`flex w-full items-start justify-between gap-3 rounded-[2px] border px-3.5 py-3 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D] ${
                          isSelected
                            ? 'border-[#E61919] bg-[#240406]/70 text-white'
                            : 'border-white/10 bg-[#050506] text-[#D8D0CE] hover:border-white/30 hover:bg-white/[0.04] hover:text-white'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-[#F4F1EE]">{opt.label}</span>
                            {opt.badge && (
                              <span
                                className={`rounded-[2px] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${badgeStyle}`}
                              >
                                {opt.badge}
                              </span>
                            )}
                          </div>
                          {opt.sublabel && (
                            <p className="mt-1 text-xs leading-snug text-[#A89E9E]">
                              {opt.sublabel}
                            </p>
                          )}
                        </div>

                        {isSelected && (
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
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
