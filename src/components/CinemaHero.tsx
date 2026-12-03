import { useEffect, useRef, useState } from 'react';
import { ArrowDownRight, Play } from 'lucide-react';
import { PORTFOLIO_REELS, type VideoReelItem } from '../data/videoReels';

interface CinemaHeroProps {
  onPlayFeatured: (reel: VideoReelItem, triggerBtn: HTMLButtonElement) => void;
  isModalOpen?: boolean;
}

export function CinemaHero({ onPlayFeatured, isModalOpen = false }: CinemaHeroProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const bgVideoRef = useRef<HTMLVideoElement>(null);
  const [heroVisible, setHeroVisible] = useState(true);
  const shouldPlayRef = useRef(true);

  const featuredReel =
    PORTFOLIO_REELS.find((r) => r.kind === 'youtube') ?? PORTFOLIO_REELS[0];

  // Observe whether Hero is in viewport so offscreen H.264 decoding stops completely
  useEffect(() => {
    const sec = sectionRef.current;
    if (!sec || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      ([entry]) => {
        setHeroVisible(Boolean(entry?.isIntersecting));
      },
      { threshold: 0.01 },
    );
    io.observe(sec);
    return () => io.disconnect();
  }, []);

  // Immediately deactivate Hero background decode when modal opens, offscreen, tab hidden, or reduced-motion
  useEffect(() => {
    const vid = bgVideoRef.current;
    if (!vid) return;

    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncPlayback = () => {
      const shouldPlay =
        !isModalOpen && heroVisible && !document.hidden && !motionMq.matches;
      shouldPlayRef.current = shouldPlay;
      if (shouldPlay) {
        if (vid.paused) void vid.play().catch(() => {});
      } else if (!vid.paused) {
        vid.pause();
      }
    };

    const guardLateAutoplay = () => {
      if (!shouldPlayRef.current && !vid.paused) {
        vid.pause();
      }
    };

    syncPlayback();
    vid.addEventListener('play', guardLateAutoplay);
    document.addEventListener('visibilitychange', syncPlayback);
    motionMq.addEventListener('change', syncPlayback);
    return () => {
      vid.removeEventListener('play', guardLateAutoplay);
      document.removeEventListener('visibilitychange', syncPlayback);
      motionMq.removeEventListener('change', syncPlayback);
    };
  }, [isModalOpen, heroVisible]);

  const isBgPaused = isModalOpen || !heroVisible;

  return (
    <section
      ref={sectionRef}
      id="top"
      className="relative isolate flex items-center overflow-hidden border-b cinema-rule bg-[#050506] pb-8 pt-6 sm:min-h-[72svh] sm:py-16"
    >
      {/* Muted Monochrome Live Stage Footage over Pure Obsidian Void (`#050506`), paused when modal open or offscreen */}
      <div
        id="hero-stage-bg"
        aria-hidden="true"
        data-paused={isBgPaused ? 'true' : 'false'}
        className="pointer-events-none absolute inset-0 z-[1] overflow-hidden mix-blend-screen will-change-[opacity]"
        style={{
          opacity: 'calc(1 - min(1, var(--hero-p, 0) * 1.45))',
          maskImage:
            'linear-gradient(to bottom, rgba(0,0,0,0.4) 0%, black 18%, black 80%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(to bottom, rgba(0,0,0,0.4) 0%, black 18%, black 80%, transparent 100%)',
        }}
      >
        <video
          ref={bgVideoRef}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          poster="/posters/hero-stage-bg.webp"
          src="/video/hero-stage-bg.mp4"
          className="h-full w-full object-cover object-center opacity-[0.46] grayscale"
        />
      </div>

      {/* Subtle left-edge readability feather so display headline pops at high contrast over crowd lights */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[2] bg-gradient-to-r from-[#050506]/55 via-transparent to-transparent"
      />

      <div className="relative z-10 mx-auto grid w-full max-w-[1200px] grid-cols-1 items-center gap-6 px-4 sm:gap-10 sm:px-8 lg:grid-cols-12">
        <div
          className="lg:col-span-7 will-change-transform"
          style={{
            transform: 'translate3d(0, calc(var(--hero-p, 0) * -28px), 0)',
          }}
        >
          {/* Unified Balanced Mobile & Desktop Top Composition */}
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#A89E9E] sm:text-[11px]">
                VELLEX &nbsp;·&nbsp; SCRIPTEN AGENCY &nbsp;·&nbsp; DEEP MALE ENGLISH VOICE OVER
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
                  A Voice Built for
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
            </div>

            {/* Mobile S Resting Anchor (matches desktop right-balanced hero layout!) */}
            <div id="hero-mobile-slot-anchor" className="shrink-0 lg:hidden">
              <div
                id="hero-logo-slot-mobile"
                aria-hidden="true"
                className="h-[146px] w-[93px] sm:h-[220px] sm:w-[140px]"
              />
            </div>
          </div>

          <p className="mt-5 hidden max-w-xl text-base leading-relaxed text-[#A89E9E] sm:block">
            English broadcast voiceovers for brand ads, long-form documentaries, and live festival
            stages — delivered edit-ready in 48kHz / 24-bit WAV.
          </p>

          <div
            className="mt-4 flex flex-wrap items-center gap-3 will-change-transform sm:mt-8 sm:gap-5"
            style={{
              transform: 'translate3d(0, calc(var(--hero-p, 0) * 14px), 0)',
            }}
          >
            <button
              type="button"
              onClick={(e) => onPlayFeatured(featuredReel, e.currentTarget)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[2px] border border-[#E61919] bg-[#240406]/55 px-4 py-2.5 text-[11px] font-medium uppercase tracking-[0.13em] text-[#F4F1EE] transition-colors duration-300 hover:border-[#FF1A1A] hover:bg-[#C41414] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D] sm:px-5 sm:py-3 sm:text-xs"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Hear The Voice</span>
            </button>

            <a
              href="#order"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[2px] border border-white/20 bg-[#050506]/65 px-3.5 py-2.5 text-[11px] font-medium uppercase tracking-[0.13em] text-[#F4F1EE] transition-colors hover:border-[#E61919] hover:text-[#FF4D4D] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D] sm:px-4 sm:py-3 sm:text-xs"
            >
              <span>Order Voice</span>
              <ArrowDownRight className="h-3.5 w-3.5 text-[#E61919]" />
            </a>

            <a
              href="#work"
              className="hidden min-h-[44px] items-center gap-1.5 text-xs font-medium uppercase tracking-[0.15em] text-[#A89E9E] transition-colors hover:text-[#F4F1EE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D] md:inline-flex"
            >
              <span>Explore Reels</span>
            </a>
          </div>

          <p className="mt-6 hidden flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-medium uppercase tracking-[0.18em] text-[#A89E9E]/85 sm:flex">
            <span className="text-[#F4F1EE]/90">English Broadcast Voice</span>
            <span aria-hidden="true" className="text-[#E61919]">·</span>
            <span>Ads, Festivals &amp; Documentary</span>
            <span aria-hidden="true" className="text-[#E61919]">·</span>
            <span>48kHz / 24-Bit WAV</span>
            <span aria-hidden="true" className="text-[#E61919]">·</span>
            <span>24–48h Delivery</span>
          </p>
        </div>

        {/* Desktop Hero Wireframe S Anchor aligned close and vertically level beside Hero Typography */}
        <div className="hidden items-center justify-center lg:col-span-5 lg:flex lg:justify-start lg:pl-12">
          <div
            id="hero-logo-slot"
            aria-hidden="true"
            className="h-[310px] w-[198px] xl:h-[360px] xl:w-[230px]"
          />
        </div>
      </div>
    </section>
  );
}