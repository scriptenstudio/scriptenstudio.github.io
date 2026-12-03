import { useRef, useState } from 'react';
import { ExternalLink, Play } from 'lucide-react';
import {
  PORTFOLIO_REELS,
  REEL_CATEGORIES,
  type ReelCategory,
  type VideoReelItem,
} from '../data/videoReels';

interface VideoPortfolioGridProps {
  onSelectReel: (reel: VideoReelItem, triggerBtn: HTMLButtonElement) => void;
  isModalOpen?: boolean;
}

export function VideoPortfolioGrid({ onSelectReel }: VideoPortfolioGridProps) {
  const [category, setCategory] = useState<ReelCategory>('All');
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const visibleReels =
    category === 'All'
      ? PORTFOLIO_REELS
      : PORTFOLIO_REELS.filter((item) => item.category === category);

  const handleTabKey = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let next: number | null = null;
    if (e.key === 'ArrowRight') next = (idx + 1) % REEL_CATEGORIES.length;
    else if (e.key === 'ArrowLeft')
      next = (idx - 1 + REEL_CATEGORIES.length) % REEL_CATEGORIES.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = REEL_CATEGORIES.length - 1;
    if (next !== null) {
      e.preventDefault();
      setCategory(REEL_CATEGORIES[next]);
      tabRefs.current[next]?.focus();
    }
  };

  return (
    <section
      id="work"
      aria-labelledby="work-heading"
      className="border-b cinema-rule bg-[#050506] py-14 sm:py-24"
    >
      <div className="mx-auto max-w-[1200px] px-4 sm:px-8">
        <div className="flex flex-col justify-between gap-4 pb-8 sm:gap-5 sm:pb-10 md:flex-row md:items-end">
          <div
            className="will-change-transform"
            style={{
              opacity: 'calc(0.4 + var(--work-in, 1) * 0.6)',
              transform: 'translate3d(0, calc((1 - var(--work-in, 1)) * 18px), 0)',
            }}
          >
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#A89E9E]">
              01 &nbsp;·&nbsp; VOICE &amp; STAGE REELS
            </p>
            <h2
              id="work-heading"
              className="font-display mt-2 font-medium tracking-tight text-[#F4F1EE]"
              style={{ fontSize: 'clamp(1.85rem, 3.6vw, 3rem)', lineHeight: 1.05 }}
            >
              Stage Intros, Commercials &amp; Film
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Filter video reels by category"
            className="flex flex-wrap items-center gap-2 pb-1"
          >
            {REEL_CATEGORIES.map((tab, idx) => {
              const active = category === tab;
              return (
                <button
                  key={tab}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  id={`reel-tab-${idx}`}
                  type="button"
                  role="tab"
                  tabIndex={active ? 0 : -1}
                  aria-selected={active}
                  aria-controls="reel-panel"
                  onKeyDown={(e) => handleTabKey(e, idx)}
                  onClick={() => setCategory(tab)}
                  className={`inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center whitespace-nowrap rounded-[2px] border px-3.5 text-xs font-medium tracking-wide transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D] ${
                    active
                      ? 'border-[#FF1A1A] bg-[#C41414] text-white shadow-[0_0_16px_rgba(230,25,25,0.28)]'
                      : 'border-white/15 bg-[#080405] text-[#A89E9E] hover:border-[#E61919]/60 hover:text-[#F4F1EE]'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scroll-Drawn Hairline Rule */}
        <div
          aria-hidden="true"
          className="mb-8 h-[1px] w-full origin-left bg-gradient-to-r from-[#E61919]/70 via-[#E61919]/20 to-transparent will-change-transform"
          style={{
            transform: 'scaleX(calc(0.25 + var(--work-in, 1) * 0.75))',
          }}
        />

        {/* Strict 2-by-2 Grid on Mobile -> 3 Columns on Desktop with Reversible Column Depth Parallax */}
        <div
          id="reel-panel"
          role="tabpanel"
          aria-labelledby={`reel-tab-${REEL_CATEGORIES.indexOf(category)}`}
          className="grid grid-cols-2 gap-3.5 sm:gap-6 lg:grid-cols-3"
        >
          {visibleReels.map((reel, idx) => {
            const desktopPhase = idx % 3 === 1 ? -14 : 9;
            return (
              <article
                key={reel.id}
                className="group flex flex-col border-b cinema-rule pb-2 will-change-transform sm:pb-3"
                style={{
                  transform: `translate3d(0, calc((var(--work-p, 0.5) - 0.5) * ${desktopPhase}px), 0)`,
                }}
              >
                <div className="flex flex-1 flex-col">
                  <button
                    type="button"
                    data-reel-id={reel.id}
                    onClick={(e) => onSelectReel(reel, e.currentTarget)}
                    aria-label={`Play reel ${reel.number}: ${reel.title}`}
                    className="flex w-full flex-col text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D]"
                  >
                    <div className="relative aspect-video w-full overflow-hidden rounded-[2px] border cinema-rule bg-[#0A0304] transition-colors duration-300 group-hover:border-[#E61919]">
                      <div className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.05]">
                        <img
                          src={reel.posterSrc}
                          alt={`${reel.title} — ${reel.subtitle}`}
                          width={640}
                          height={360}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover opacity-88 transition-opacity duration-500 ease-out will-change-transform group-hover:opacity-100"
                          style={{
                            transform: 'scale(calc(1.06 - var(--work-in, 1) * 0.04))',
                          }}
                        />
                      </div>
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-[#050506]/85 via-[#240406]/15 to-transparent"
                      />

                      <span
                        className={`absolute left-2 top-2 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] sm:left-3 sm:top-3 sm:text-[10px] ${
                          reel.isLiveYouTube
                            ? 'bg-[#C41414]/90 text-white'
                            : 'bg-[#050506]/80 text-[#F4F1EE]'
                        }`}
                      >
                        {reel.durationLabel}
                      </span>

                      <span className="absolute inset-0 flex items-center justify-center">
                        <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E61919] bg-[#050506]/75 text-[#F4F1EE] transition duration-300 group-hover:scale-105 group-hover:bg-[#C41414] group-hover:text-white sm:h-11 sm:w-11">
                          <Play className="ml-0.5 h-3.5 w-3.5 fill-current sm:h-4 sm:w-4" />
                        </span>
                      </span>
                    </div>

                    <div className="mt-2 flex w-full items-start justify-between gap-2 sm:mt-3">
                      <div className="min-w-0 flex-1 py-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="tabular-nums text-[10px] font-medium text-[#FF4D4D]">
                            {reel.number}
                          </span>
                          <span className="truncate text-[9px] uppercase tracking-[0.12em] text-[#A89E9E] sm:text-[10px]">
                            {reel.tagLabel}
                          </span>
                        </div>
                        <h3 className="mt-0.5 truncate text-xs font-medium tracking-tight text-[#F4F1EE] transition-colors group-hover:text-[#FF4D4D] sm:text-[15px]">
                          {reel.title}
                        </h3>
                        <p className="hidden truncate text-xs text-[#A89E9E] sm:block">
                          {reel.subtitle}
                        </p>
                      </div>
                    </div>
                  </button>

                  {reel.youtubeUrl && (
                    <div className="mt-1 flex justify-end">
                      <a
                        href={reel.youtubeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Watch ${reel.title} on YouTube`}
                        className="inline-flex min-h-[32px] items-center gap-1 text-[10px] uppercase tracking-[0.12em] text-[#A89E9E] transition-colors hover:text-[#FF4D4D] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D]"
                      >
                        <span>YouTube</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
