import { useEffect, useState } from 'react';

export type NavSectionId = 'top' | 'work' | 'voice' | 'reviews' | 'order' | 'project';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(x: number): number {
  const k = 1 - clamp01(x);
  return 1 - k * k * k;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-4, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function measureSectionProgress(el: HTMLElement | null): number {
  if (!el) return 0;
  const rect = el.getBoundingClientRect();
  const vh = window.innerHeight || 1;
  return clamp01((vh - rect.top) / Math.max(1, rect.height + vh));
}

function measureSectionEntry(el: HTMLElement | null): number {
  if (!el) return 1;
  const rect = el.getBoundingClientRect();
  const vh = window.innerHeight || 1;
  return clamp01((vh * 0.96 - rect.top) / Math.max(140, vh * 0.42));
}

/**
 * Bidirectional scroll choreography + sleek top-aligned Hero-to-Right-Navbar S Dock
 * + far-left Nav Tab swipe + end-of-page collision bounce.
 */
export function useScrollDrivers(emblemElRef: React.RefObject<HTMLDivElement | null>): {
  activeSection: NavSectionId;
  brandDissolved: boolean;
} {
  const [activeSection, setActiveSection] = useState<NavSectionId>('top');
  const [brandDissolved, setBrandDissolved] = useState(false);

  useEffect(() => {
    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const root = document.documentElement;

    const cur = {
      page: 0,
      hero: 0,
      dock: 0,
      dissolve: 0,
      swipe: 0,
      refuse: 0,
      work: 0,
      workIn: 1,
      voice: 0,
      voiceIn: 1,
      reviews: 0,
      reviewsIn: 1,
      deal: 0,
    };
    const tgt = { ...cur };
    let refuseVel = 0;
    let raf = 0;

    const geom = {
      heroLeft: 860,
      heroTop: 180,
      heroW: 256,
      heroH: 400,
      dockLeft: 1120,
      dockTop: 28,
      dockW: 52,
      dockH: 82,
    };
    let maxScroll = 2400;
    let dockScrollSpan = 280;

    const measureBounds = () => {
      const vw = window.innerWidth || 1280;
      const desktopSlot = document.getElementById('hero-logo-slot');
      const mobileSlot = document.getElementById('hero-logo-slot-mobile');
      const desktopRect = desktopSlot?.getBoundingClientRect();
      const slot = desktopRect && desktopRect.width > 12 ? desktopSlot : mobileSlot;

      maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);

      if (slot) {
        const sr = slot.getBoundingClientRect();
        if (sr.width > 12 && sr.height > 12) {
          const heroOffsetY = slot === mobileSlot ? cur.hero * 28 : 0;
          geom.heroLeft = sr.left;
          geom.heroTop = sr.top + window.scrollY + heroOffsetY;
          geom.heroW = sr.width;
          geom.heroH = sr.height;
        }
      }

      const headerBar = document.getElementById('masthead-bar');
      const headerInner = document.getElementById('masthead-inner');
      const brandEl = document.getElementById('masthead-brand');
      const navEl = document.getElementById('masthead-nav');
      const firstLabelEl = navEl?.querySelector<HTMLElement>('.nav-tab-label') ?? null;

      const headerRect = headerBar?.getBoundingClientRect();
      const headerTop = headerRect ? headerRect.top : 0;
      const headerH = headerRect ? headerRect.height : 56;
      const isDesktopOrTablet = vw >= 640;

      // Measure actual cap-line top of the Nav Tab labels relative to header top (`lfo9 dyal texts TABS`)
      let tabCapOffset = isDesktopOrTablet ? 15 : 17;
      if (firstLabelEl) {
        const lr = firstLabelEl.getBoundingClientRect();
        const fs = parseFloat(getComputedStyle(firstLabelEl).fontSize) || (isDesktopOrTablet ? 13 : 11);
        tabCapOffset = Math.max(8, lr.top - headerTop + fs * 0.14);
      }

      // Proportionate sleek dock: visible top of S sits dead level with Tab texts (~72-75% up bar)
      // while scaled slightly slimmer (~98px Desktop, ~78px Mobile) for razor-clean headroom!
      const barSpan = Math.max(32, headerH - tabCapOffset);
      geom.dockH = Math.round(barSpan / (isDesktopOrTablet ? 0.41 : 0.49));
      geom.dockW = geom.dockH * (409 / 640);
      // Compensate 5/640 top transparent PNG margin so red bevel Ink top hits tabCapOffset at 0.0px error
      geom.dockTop = tabCapOffset - geom.dockH * (5 / 640);

      let rightAnchor = vw - (isDesktopOrTablet ? 32 : 12);
      if (headerInner) {
        const hr = headerInner.getBoundingClientRect();
        const padR = parseFloat(getComputedStyle(headerInner).paddingRight) || (isDesktopOrTablet ? 32 : 12);
        rightAnchor = hr.right - padR;
      }
      geom.dockLeft = Math.round(rightAnchor - geom.dockW);

      // Swipe tabs ALL THE WAY TO FAR LEFT (`A9SA LYASAR`) into the exact X slot vacated by SCRIPTEN wordmark!
      let swipeDist = vw >= 1024 ? 640 : 0;
      if (vw >= 1024 && brandEl && navEl) {
        swipeDist = Math.max(0, Math.round(navEl.offsetLeft - brandEl.offsetLeft));
      }
      const barMaxW = Math.max(48, Math.round(geom.dockLeft - 10));
      const dockRightPx = Math.round(geom.dockLeft + geom.dockW);
      root.style.setProperty('--nav-swipe-px', `${-swipeDist}px`);
      root.style.setProperty('--bar-max-px', `${barMaxW}px`);
      root.style.setProperty('--dock-left-px', `${Math.round(geom.dockLeft)}px`);
      root.style.setProperty('--dock-right-px', `${dockRightPx}px`);

      dockScrollSpan = Math.max(180, Math.min(340, geom.heroTop * 0.9 + geom.heroH * 0.35));
    };

    const applyEmblemTransform = () => {
      const el = emblemElRef.current;
      if (!el) return;

      const t = easeOutCubic(cur.dock);
      const scale = 1 + (geom.dockW / Math.max(1, geom.heroW) - 1) * t;
      const sy = window.scrollY;

      const naturalHeroTop = geom.heroTop - sy;
      const curLeft = geom.heroLeft + (geom.dockLeft - geom.heroLeft) * t;
      const curTop = naturalHeroTop + (geom.dockTop - naturalHeroTop) * t;

      const refuseX = cur.refuse * 9;
      const refuseY = cur.refuse * -1.5;
      const refuseRot = cur.refuse * 4.5;

      el.style.width = `${geom.heroW}px`;
      el.style.height = `${geom.heroH}px`;
      el.style.transform = `translate3d(${(curLeft + refuseX).toFixed(2)}px, ${(
        curTop + refuseY
      ).toFixed(2)}px, 0) scale(${scale.toFixed(4)}) rotate(${refuseRot.toFixed(2)}deg)`;
    };

    const applyVars = () => {
      const emblemSolid = smoothstep(0.1, 0.86, cur.dock);
      root.style.setProperty('--page-p', cur.page.toFixed(4));
      root.style.setProperty('--hero-p', cur.hero.toFixed(4));
      root.style.setProperty('--dock-p', cur.dock.toFixed(4));
      root.style.setProperty('--emblem-solid', emblemSolid.toFixed(4));
      root.style.setProperty('--nav-dissolve', cur.dissolve.toFixed(4));
      root.style.setProperty('--nav-swipe', cur.swipe.toFixed(4));
      root.style.setProperty('--refuse-p', cur.refuse.toFixed(4));
      root.style.setProperty('--work-p', cur.work.toFixed(4));
      root.style.setProperty('--work-in', cur.workIn.toFixed(4));
      root.style.setProperty('--voice-p', cur.voice.toFixed(4));
      root.style.setProperty('--voice-in', cur.voiceIn.toFixed(4));
      root.style.setProperty('--reviews-p', cur.reviews.toFixed(4));
      root.style.setProperty('--reviews-in', cur.reviewsIn.toFixed(4));
      root.style.setProperty('--deal-p', cur.deal.toFixed(4));
    };

    const updateScrollSpy = () => {
      const ids: NavSectionId[] = ['top', 'work', 'voice', 'reviews', 'order', 'project'];
      const probeY = window.innerHeight * 0.34;
      let matched: NavSectionId = 'top';
      for (const id of ids) {
        const el = document.getElementById(id);
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (r.top <= probeY) matched = id;
      }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 28) {
        matched = 'project';
      }
      setActiveSection((prev) => (prev === matched ? prev : matched));
    };

    const computeTargets = () => {
      updateScrollSpy();
      const sy = window.scrollY;
      maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      tgt.page = clamp01(sy / maxScroll);

      if (motionMq.matches) {
        cur.page = tgt.page;
        cur.hero = 0;
        cur.dock = 0;
        cur.dissolve = 0;
        cur.swipe = 0;
        cur.refuse = 0;
        cur.work = 0.5;
        cur.workIn = 1;
        cur.voice = 0.5;
        cur.voiceIn = 1;
        cur.reviews = 0.5;
        cur.reviewsIn = 1;
        cur.deal = 1;
        setBrandDissolved(false);
        applyVars();
        applyEmblemTransform();
        return;
      }

      const heroEl = document.getElementById('top');
      const heroRect = heroEl?.getBoundingClientRect();
      tgt.hero = heroRect
        ? clamp01(-heroRect.top / Math.max(200, heroRect.height * 0.8))
        : 0;

      const isDesktopDock = window.innerWidth >= 1024;
      tgt.dock = isDesktopDock ? clamp01(sy / dockScrollSpan) : 0;
      tgt.dissolve = isDesktopDock ? clamp01((tgt.dock - 0.34) / 0.52) : 0;
      tgt.swipe = isDesktopDock ? clamp01((tgt.dock - 0.28) / 0.62) : 0;

      if (tgt.page >= 0.992 && refuseVel < 0.05 && cur.page < 0.985) {
        refuseVel = 0.85;
      }

      const workEl = document.getElementById('work');
      const voiceEl = document.getElementById('voice');
      const revEl = document.getElementById('reviews');
      const dealEl = document.getElementById('project');

      tgt.work = measureSectionProgress(workEl);
      tgt.workIn = measureSectionEntry(workEl);
      tgt.voice = measureSectionProgress(voiceEl);
      tgt.voiceIn = measureSectionEntry(voiceEl);
      tgt.reviews = measureSectionProgress(revEl);
      tgt.reviewsIn = measureSectionEntry(revEl);
      tgt.deal = measureSectionProgress(dealEl);
    };

    let lastTickMs = performance.now();
    const tick = (nowMs = performance.now()) => {
      raf = 0;
      if (motionMq.matches) return;
      const dt = Math.min(0.12, Math.max(0.008, (nowMs - lastTickMs) * 0.001));
      lastTickMs = nowMs;
      // Frame-rate independent wall-clock convergence (~180ms settle across 20Hz..120Hz displays)
      const ease = 1 - Math.exp(-dt * 19.5);
      let diff = 0;
      for (const k of Object.keys(cur) as (keyof typeof cur)[]) {
        if (k === 'refuse') continue;
        const delta = tgt[k] - cur[k];
        if (Math.abs(delta) < 0.0015) {
          cur[k] = tgt[k];
        } else {
          cur[k] += delta * ease;
          diff += Math.abs(tgt[k] - cur[k]);
        }
      }

      const refuseEase = 1 - Math.exp(-dt * 24.0);
      cur.refuse += (refuseVel - cur.refuse) * refuseEase;
      refuseVel *= Math.exp(-dt * 11.0);
      if (refuseVel < 0.008) refuseVel = 0;
      diff += Math.abs(refuseVel) + Math.abs(cur.refuse);

      const nowDissolved = window.innerWidth >= 1024 && cur.dissolve >= 0.72;
      setBrandDissolved((prev) => (prev === nowDissolved ? prev : nowDissolved));
      applyVars();
      applyEmblemTransform();

      if (diff > 0.001) {
        raf = requestAnimationFrame(tick);
      } else {
        cur.refuse = 0;
        const settledDissolved = window.innerWidth >= 1024 && cur.dissolve >= 0.72;
        setBrandDissolved((prev) => (prev === settledDissolved ? prev : settledDissolved));
        applyVars();
        applyEmblemTransform();
      }
    };

    const onScroll = () => {
      computeTargets();
      if (!raf && !motionMq.matches) {
        lastTickMs = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };

    const triggerRefuseBounce = () => {
      if (motionMq.matches) return;
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 16) {
        refuseVel = 1.0;
        if (!raf) {
          lastTickMs = performance.now();
          raf = requestAnimationFrame(tick);
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (e.deltaY > 0) triggerRefuseBounce();
    };

    let touchStartY = 0;
    const onTouchStart = (e: TouchEvent) => {
      touchStartY = e.touches[0]?.clientY ?? 0;
    };
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY ?? 0;
      if (touchStartY - y > 10) triggerRefuseBounce();
    };

    const onResize = () => {
      measureBounds();
      onScroll();
    };

    measureBounds();
    computeTargets();
    Object.assign(cur, tgt);
    applyVars();
    applyEmblemTransform();

    const bodyRo = new ResizeObserver(onResize);
    bodyRo.observe(document.body);
    const navElObs = document.getElementById('masthead-nav');
    const hdrElObs = document.getElementById('masthead-inner');
    if (navElObs) bodyRo.observe(navElObs);
    if (hdrElObs) bodyRo.observe(hdrElObs);
    void document.fonts?.ready.then(onResize);

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    motionMq.addEventListener('change', onResize);

    return () => {
      if (raf) cancelAnimationFrame(raf);
      bodyRo.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      motionMq.removeEventListener('change', onResize);
    };
  }, [emblemElRef]);

  return { activeSection, brandDissolved };
}
