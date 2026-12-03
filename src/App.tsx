import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Masthead } from './components/Masthead';
import { CinemaHero } from './components/CinemaHero';
import { VideoPortfolioGrid } from './components/VideoPortfolioGrid';
import { VoicePresence } from './components/VoicePresence';
import { ReviewsPullQuotes } from './components/ReviewsPullQuotes';
import { ProjectDealFooter } from './components/ProjectDealFooter';
import { FloatingBrandEmblem } from './components/FloatingBrandEmblem';
import { useScrollDrivers } from './hooks/useScrollDrivers';
import type { VideoReelItem } from './data/videoReels';

const ServiceOrderStudio = lazy(() =>
  import('./components/ServiceOrderStudio').then((m) => ({ default: m.ServiceOrderStudio }))
);
const CinemaVideoModal = lazy(() =>
  import('./components/CinemaVideoModal').then((m) => ({ default: m.CinemaVideoModal }))
);

export function App() {
  const emblemRef = useRef<HTMLDivElement>(null);
  const [activeReel, setActiveReel] = useState<VideoReelItem | null>(null);
  const { activeSection, brandDissolved } = useScrollDrivers(emblemRef);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);
  const stageWorldRef = useRef<HTMLDivElement>(null);

  // YouTube rejects raw IP loopback Referers (`127.0.0.1`); upgrade transparently to `localhost` in dev
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hostname === '127.0.0.1') {
      window.location.replace(window.location.href.replace('://127.0.0.1', '://localhost'));
    }
  }, []);

  const handleOpenReel = useCallback((reel: VideoReelItem, triggerBtn: HTMLButtonElement) => {
    lastTriggerRef.current = triggerBtn;
    setActiveReel(reel);
  }, []);

  const handleCloseModal = useCallback(() => {
    setActiveReel(null);
    window.requestAnimationFrame(() => {
      lastTriggerRef.current?.focus({ preventScroll: true });
    });
  }, []);

  const handleNavigateModal = useCallback((next: VideoReelItem) => {
    setActiveReel(next);
  }, []);

  return (
    <div className="min-h-screen overflow-x-clip bg-[#050506] text-[#F4F1EE]">
      <div
        id="cinema-stage-world"
        ref={stageWorldRef}
        inert={Boolean(activeReel)}
        aria-hidden={Boolean(activeReel) || undefined}
        className="min-h-screen overflow-x-clip will-change-transform"
      >
        <Masthead activeSection={activeSection} brandDissolved={brandDissolved} />

        <main>
          <CinemaHero onPlayFeatured={handleOpenReel} isModalOpen={Boolean(activeReel)} />
          <VideoPortfolioGrid onSelectReel={handleOpenReel} />
          <VoicePresence />
          <ReviewsPullQuotes />
          <Suspense
            fallback={
              <section id="order" className="min-h-[420px] border-b cinema-rule bg-[#050506]" />
            }
          >
            <ServiceOrderStudio />
          </Suspense>
        </main>

        <ProjectDealFooter />
      </div>

      <FloatingBrandEmblem emblemRef={emblemRef} isModalOpen={Boolean(activeReel)} />

      {activeReel && (
        <Suspense fallback={null}>
          <CinemaVideoModal
            reel={activeReel}
            onClose={handleCloseModal}
            onNavigate={handleNavigateModal}
            stageRef={stageWorldRef}
            emblemRef={emblemRef}
          />
        </Suspense>
      )}
    </div>
  );
}
export default App;
