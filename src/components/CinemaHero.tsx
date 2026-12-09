import { ArrowDownRight, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PORTFOLIO_REELS, type VideoReelItem } from '../data/videoReels';

interface CinemaHeroProps {
  onPlayFeatured: (reel: VideoReelItem, triggerBtn: HTMLButtonElement) => void;
  isModalOpen: boolean;
}

export function CinemaHero({ onPlayFeatured, isModalOpen }: CinemaHeroProps) {
  const featuredReel =
    PORTFOLIO_REELS.find((r) => r.id === 'uf-aftermovie-opener') ?? PORTFOLIO_REELS[0];
  const bgVideoRef = useRef<HTMLVideoElement>(null);
  const [allowBgMotion, setAllowBgMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const saveData = Boolean(
      (navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData
    );
    return !reduced && !saveData;
  });

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => {
      const saveData = Boolean(
        (navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData
      );
      setAllowBgMotion(!mq.matches && !saveData);
    };
    mq.addEventListener('change', syncMotion);
    return () => mq.removeEventListener('change', syncMotion);
  }, []);

  useEffect(() => {
    const vid = bgVideoRef.current;
    if (!vid) return;

    if (!allowBgMotion || isModalOpen) {
      vid.pause();
    } else {
      void vid.play().catch(() => {});
    }
  }, [isModalOpen, allowBgMotion]);

  return (
    <section
      id="top"
      aria-label="Vellex Scripten Studio Voice Over Showcase"
      className="relative flex min-h-[54dvh] sm:min-h-[68dvh] items-center overflow-x-clip border-b cinema-rule pb-8 pt-6 sm:pb-12 sm:pt-10"
    >
      {/* Atmospheric Masked Festival Stage Background Video (zero bloat download on reduced-motion / Save-Data) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden bg-[#050506]"
        style={{
          maskImage:
            'linear-gradient(to bottom, rgba(0,0,0,0.4) 0%, black 18%, black 80%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(to bottom, rgba(0,0,0,0.4) 0%, black 18%, black 80%, transparent 100%)',
        }}
      >
        {allowBgMotion ? (
          <video
            ref={bgVideoRef}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            poster="/posters/hero-stage-bg.webp"
            src="/video/hero-stage-bg.mp4"
            className="h-full w-full object-cover object-center opacity-[0.68] contrast-[1.06]"
          />
        ) : (
          <img
            src="/posters/hero-stage-bg.webp"
            alt=""
            className="h-full w-full object-cover object-center opacity-[0.68] contrast-[1.06]"
          />
        )}
      </div>

      {/* Balanced optical scrim: rich deep blacks above/below text while preserving crisp crowd depth */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[2] bg-gradient-to-b from-[#050506]/82 via-[#050506]/36 to-[#050506]/95"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[2] bg-gradient-to-r from-[#050506]/68 via-[#050506]/24 to-transparent"
      />

      <div className="relative z-10 mx-auto grid w-full max-w-[1200px] grid-cols-1 items-center gap-6 px-4 sm:gap-10 sm:px-8 lg:grid-cols-12">
        <div
          className="lg:col-span-7 will-change-transform"
          style={{
            transform: 'translate3d(0, calc(var(--hero-p, 0) * -28px), 0)',
          }}
        >
          <div className="min-w-0">
            <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#A89E9E] sm:text-[11px]">
              VELLEX &nbsp;·&nbsp; SCRIPTEN STUDIO
            </p>

              <h1
                className="font-display mt-2.5 font-medium tracking-[-0.025em] text-[#F4F1EE] sm:mt-4"
                style={{ fontSize: 'clamp(2.05rem, 5.5vw, 4.9rem)', lineHeight: 0.96 }}
              >
                <span
                  className="inline-block will-change-transform"
                  style={{
                    transform: 'translate3d(calc(var(--hero-p, 0) * -14px), 0, 0)',
                  }}
                >
                  Deep English Voice for
                </span>
                <span
                  className="mt-0.5 block font-normal italic text-[#F4F1EE] will-change-transform"
                  style={{
                    transform: 'translate3d(calc(var(--hero-p, 0) * 14px), 0, 0)',
                  }}
                >
                  Ads, Documentaries <span className="text-[#E61919]">&amp;</span> Mainstage Intros.
                </span>
              </h1>

            <div id="hero-mobile-slot-anchor" className="hidden" aria-hidden="true">
              <div id="hero-logo-slot-mobile" className="h-0 w-0" />
            </div>
          </div>

          <p className="mt-4 max-w-xl text-[13px] leading-relaxed text-[#B8AEAC] sm:mt-5 sm:text-base">
            Isolated studio voice tracks recorded in a warm, rounded deep English baritone and
            mastered in Adobe Audition (48kHz / 24-bit WAV &amp; MP3). Delivered pure voice-only —
            zero baked-in music or sound effects, ready for your editor or live stage PA.
          </p>

          <div
            className="mt-5 flex flex-wrap items-center gap-2.5 will-change-transform sm:mt-8 sm:gap-4"
            style={{
              transform: 'translate3d(0, calc(var(--hero-p, 0) * 14px), 0)',
            }}
          >
            <button
              type="button"
              onClick={(e) => onPlayFeatured(featuredReel, e.currentTarget)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[2px] border border-[#E61919] bg-[#240406]/55 px-3 py-2.5 text-[10px] font-medium uppercase tracking-[0.1em] text-[#F4F1EE] transition-colors duration-300 hover:border-[#FF1A1A] hover:bg-[#C41414] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D] sm:gap-2 sm:px-5 sm:py-3 sm:text-xs sm:tracking-[0.13em]"
            >
              <Play className="h-3 w-3 fill-current sm:h-3.5 sm:w-3.5" />
              <span>Play Stage Opener</span>
            </button>

            <a
              href="#order"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[2px] border border-white/20 bg-[#050506]/65 px-3 py-2.5 text-[10px] font-medium uppercase tracking-[0.1em] text-[#F4F1EE] transition-colors hover:border-[#E61919] hover:text-[#FF4D4D] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D] sm:px-4 sm:py-3 sm:text-xs sm:tracking-[0.13em]"
            >
              <span>Book a Session</span>
              <ArrowDownRight className="h-3 w-3 text-[#E61919] sm:h-3.5 sm:w-3.5" />
            </a>
          </div>

          <p className="mt-5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] font-medium uppercase tracking-[0.16em] text-[#A89E9E]/90 sm:mt-6 sm:text-[11px]">
            <span className="text-[#F4F1EE]/90">Rounded Deep Baritone</span>
            <span aria-hidden="true" className="text-[#E61919]">·</span>
            <span>Pure Voice (Audition Clean)</span>
            <span aria-hidden="true" className="text-[#E61919]">·</span>
            <span>48kHz / 24-Bit WAV</span>
            <span aria-hidden="true" className="text-[#E61919]">·</span>
            <span>48h Standard · 24h Priority</span>
          </p>
        </div>

        <div className="hidden items-center justify-center lg:col-span-5 lg:flex lg:justify-end">
          <div
            id="hero-logo-slot"
            aria-hidden="true"
            className="h-[340px] w-[217px] xl:h-[390px] xl:w-[249px]"
          />
        </div>
      </div>
    </section>
  );
}
