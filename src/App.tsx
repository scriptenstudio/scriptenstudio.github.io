import { useCallback, useEffect, useRef, useState } from 'react';
import { Masthead } from './components/Masthead';
import { CinemaHero } from './components/CinemaHero';
import { VideoPortfolioGrid } from './components/VideoPortfolioGrid';
import { VoicePresence } from './components/VoicePresence';
import { ReviewsPullQuotes } from './components/ReviewsPullQuotes';
import { ServiceOrderStudio } from './components/ServiceOrderStudio';
import { ProjectDealFooter } from './components/ProjectDealFooter';
import { CinemaVideoModal } from './components/CinemaVideoModal';
import { FloatingBrandEmblem } from './components/FloatingBrandEmblem';
import { useScrollDrivers } from './hooks/useScrollDrivers';
import type { VideoReelItem } from './data/videoReels';

export function App() {
  const emblemRef = useRef<HTMLDivElement>(null);
  const [activeReel, setActiveReel] = useState<VideoReelItem | null>(null);
  const activeSection = useScrollDrivers(emblemRef);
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
      {/* Scrollable site stage blurred & GTA-wave distorted strictly in viewport bounds behind modal */}
      <div
        id="cinema-stage-world"
        ref={stageWorldRef}
        inert={Boolean(activeReel)}
        aria-hidden={Boolean(activeReel) || undefined}
        className="min-h-screen overflow-x-clip will-change-transform"
      >
        <Masthead activeSection={activeSection} />

        <main>
          <CinemaHero onPlayFeatured={handleOpenReel} isModalOpen={Boolean(activeReel)} />
          <VideoPortfolioGrid onSelectReel={handleOpenReel} />
          <VoicePresence />
          <ReviewsPullQuotes />
          <ServiceOrderStudio />
        </main>

        <ProjectDealFooter />
      </div>

      {/* Simple clean Hero-to-Navbar S Emblem (z-45 strictly behind z-48 modal blur scrim & dialog!) */}
      <FloatingBrandEmblem emblemRef={emblemRef} isModalOpen={Boolean(activeReel)} />

      <CinemaVideoModal
        reel={activeReel}
        onClose={handleCloseModal}
        onNavigate={handleNavigateModal}
        stageRef={stageWorldRef}
        emblemRef={emblemRef}
      />
    </div>
  );
}
export default App;