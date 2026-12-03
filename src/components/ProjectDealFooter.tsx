import { useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';

function InstagramGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-4 w-4 fill-none stroke-current"
      strokeWidth="1.8"
    >
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" className="fill-current stroke-none" />
    </svg>
  );
}

function ContraGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-current">
      <path d="M12 2c.6 5.1 4.9 9.4 10 10-5.1.6-9.4 4.9-10 10-.6-5.1-4.9-9.4-10-10 5.1-.6 9.4-4.9 10-10z" />
    </svg>
  );
}

export function ProjectDealFooter() {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopyEmail = async () => {
    const email = 'scriptenagency@gmail.com';
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(email);
        ok = true;
      }
    } catch {
      ok = false;
    }

    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = email;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }

    setCopyState(ok ? 'copied' : 'failed');
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setCopyState('idle');
      timerRef.current = null;
    }, 2200);
  };

  return (
    <footer
      id="project"
      aria-labelledby="project-heading"
      className="relative overflow-hidden bg-[#050506] pb-16 pt-20 sm:pb-24 sm:pt-32"
    >
      {/* Rising Crimson Curtain Illumination Controlled by --deal-p */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-80 bg-[radial-gradient(ellipse_at_50%_100%,rgba(90,6,6,0.45),transparent_70%)] will-change-transform"
        style={{
          opacity: 'calc(0.35 + var(--deal-p, 0.5) * 0.65)',
          transform: 'scaleY(calc(0.85 + var(--deal-p, 0.5) * 0.25))',
        }}
      />

      <div className="relative z-10 mx-auto max-w-[1200px] px-4 sm:px-8">
        <div className="max-w-2xl">
          <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#A89E9E]">
            05 &nbsp;·&nbsp; DIRECT DISPATCH &amp; CONTRA SETTLEMENT
          </p>
          <h2
            id="project-heading"
            className="font-display mt-3 font-medium tracking-tight text-[#F4F1EE] will-change-transform"
            style={{
              fontSize: 'clamp(2.2rem, 5vw, 4.25rem)',
              lineHeight: 0.98,
              opacity: 'calc(0.55 + var(--deal-p, 0.5) * 0.45)',
              transform: 'translate3d(0, calc((1 - min(1, var(--deal-p, 0.5) * 2.2)) * 16px), 0)',
            }}
          >
            Ready for <span className="font-normal italic text-[#FF4D4D]">Showtime.</span>
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-[#A89E9E] sm:text-base">
            Direct English voiceover production across{' '}
            <strong className="font-medium text-[#F4F1EE]">Europe &amp; worldwide</strong> for
            ads and commercials, documentary narration, and live festival events. Configure your scope inside the{' '}
            <a href="#order" className="text-[#FF4D4D] underline underline-offset-4 hover:text-white">
              Order Builder
            </a>{' '}
            or connect via email or Contra (~$25–$40 Contra platform fee applies at buyer checkout).
          </p>
        </div>

        {/* Crisp Action Row: Copyable Email, Email Link, Hire on Contra & IG */}
        <div className="mt-10 grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:items-center sm:gap-4">
          <div className="flex w-full items-stretch sm:w-auto">
            <a
              href="mailto:scriptenagency@gmail.com?subject=Voiceover%20Booking%20Inquiry%20%E2%80%94%20Scripten%20Studio"
              className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 border border-white/20 bg-[#080405] px-4 py-2.5 text-xs font-medium tracking-wide text-[#F4F1EE] transition-colors hover:border-[#E61919] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D]"
            >
              <span className="break-all">scriptenagency@gmail.com</span>
            </a>
            <button
              type="button"
              onClick={handleCopyEmail}
              aria-label="Copy contact email scriptenagency@gmail.com"
              className="inline-flex min-h-[46px] shrink-0 items-center justify-center border border-l-0 border-white/20 bg-[#080405] px-3.5 text-xs text-[#A89E9E] transition-colors hover:border-[#E61919] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D]"
            >
              {copyState === 'copied' ? (
                <Check className="h-3.5 w-3.5 text-[#FF4D4D]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          <a
            href="https://contra.com/scripten"
            target="_blank"
            rel="noopener noreferrer"
            className="cinema-cta-crimson inline-flex min-h-[46px] w-full items-center justify-center gap-2.5 border border-[#E61919] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D] sm:w-auto"
          >
            <ContraGlyph />
            <span>Hire on Contra</span>
            <ExternalLink className="h-3.5 w-3.5 opacity-85" />
          </a>

          <a
            href="https://www.instagram.com/scripten.agency/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2.5 border border-white/20 bg-[#080405] px-5 py-2.5 text-xs font-medium tracking-wide text-[#F4F1EE] transition-colors hover:border-[#E61919] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D] sm:w-auto"
          >
            <InstagramGlyph />
            <span>scripten.agency</span>
            <ExternalLink className="h-3.5 w-3.5 text-[#A89E9E]" />
          </a>
        </div>

        {/* Minimal Colophon */}
        <div className="mt-16 flex flex-col items-start justify-between gap-4 border-t cinema-rule pt-8 text-[11px] uppercase tracking-[0.14em] text-[#A89E9E] sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <img
              src="/brand/scripten-s-mark.png"
              alt=""
              width={14}
              height={22}
              className="h-5 w-auto opacity-85"
            />
            <span>SCRIPTEN STUDIO · VELLEX VOICE PORTFOLIO</span>
          </div>
          <span>ENGLISH BROADCAST VOICE OVER · DIRECT &amp; CONTRA SETTLEMENT</span>
        </div>
      </div>
    </footer>
  );
}
