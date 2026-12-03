import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface StudioSelectOption<T extends string = string> {
  value: T;
  label: string;
  sublabel?: string;
  badge?: string;
}

interface StudioSelectProps<T extends string> {
  label: string;
  value: T;
  options: StudioSelectOption<T>[];
  onChange: (value: T) => void;
  required?: boolean;
}

export function StudioSelect<T extends string>({
  label,
  value,
  options,
  onChange,
  required = false,
}: StudioSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const btnId = useId();
  const listId = useId();

  const selected = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <label
        htmlFor={btnId}
        className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#A89E9E]"
      >
        {label} {required && <span className="text-[#FF4D4D]">*</span>}
      </label>

      <button
        id={btnId}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((prev) => !prev)}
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
              <span className="shrink-0 rounded-[2px] bg-[#240406] px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-[#FF4D4D]">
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

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-labelledby={btnId}
          className="absolute left-0 right-0 z-30 mt-1.5 max-h-72 overflow-auto rounded-[2px] border border-[#E61919]/65 bg-[#090506] p-1 shadow-[0_14px_38px_rgba(0,0,0,0.85)]"
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <li key={opt.value} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`flex w-full items-start justify-between gap-2.5 rounded-[2px] px-3 py-2.5 text-left transition-colors ${
                    isSelected
                      ? 'bg-[#240406] text-white'
                      : 'text-[#D8D0CE] hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-sm font-medium">
                      <span>{opt.label}</span>
                      {opt.badge && (
                        <span className="rounded-[2px] bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#FF4D4D]">
                          {opt.badge}
                        </span>
                      )}
                    </span>
                    {opt.sublabel && (
                      <span className="mt-0.5 block text-[11px] leading-snug text-[#A89E9E]">
                        {opt.sublabel}
                      </span>
                    )}
                  </span>

                  {isSelected && <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#FF4D4D]" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
