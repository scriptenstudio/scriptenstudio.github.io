import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Maximize2,
  Pause,
  Play,
  RotateCw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { PORTFOLIO_REELS, type VideoReelItem } from '../data/videoReels';
import { YOUTUBE_INTRO_META } from '../data/youtubeIntros';
import { speechBus } from '../audio/speechReactiveBus';
import { loadYouTubeIframeApi, type YTPlayerInstance } from '../utils/ytApi';

interface CinemaVideoModalProps {
  reel: VideoReelItem | null;
  onClose: () => void;
  onNavigate: (reel: VideoReelItem) => void;
  stageRef: React.RefObject<HTMLDivElement | null>;
  emblemRef?: React.RefObject<HTMLDivElement | null>;
}

function buildSmoothGlassWaveField(): string {
  if (typeof document === 'undefined') return '';
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const twoPi = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    const v = (y / size) * twoPi * 2.5;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * twoPi * 2.5;
      const wx =
        Math.sin(u * 0.85 + 0.55 * Math.sin(v * 0.95)) * 0.55 +
        Math.cos(u * 1.618 - v * 0.73) * 0.30 +
        Math.sin(u * 2.41 + v * 1.32) * 0.15;
      const wy =
        Math.cos(v * 0.9 + 0.55 * Math.cos(u * 0.88)) * 0.55 +
        Math.sin(v * 1.618 + u * 0.77) * 0.30 +
        Math.cos(v * 2.27 - u * 1.18) * 0.15;
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(128 + wx * 118);
      data[idx + 1] = Math.round(128 + wy * 118);
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

function isTouchOrWebKitDevice(): boolean {
  if (typeof window === 'undefined') return true;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const safariOrIos =
    /AppleWebKit/i.test(navigator.userAgent) && !/Chrome|Chromium|Edg|OPR/i.test(navigator.userAgent);
  return coarse || safariOrIos;
}

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const s = Math.floor(sec);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function CinemaVideoModal({
  reel,
  onClose,
  onNavigate,
  stageRef,
  emblemRef,
}: CinemaVideoModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const ytHostRef = useRef<HTMLDivElement>(null);
  const scrubFillRef = useRef<HTMLDivElement>(null);
  const timeLabelRef = useRef<HTMLSpanElement>(null);

  const svgFilterRef = useRef<SVGFilterElement>(null);
  const svgBlurRef = useRef<SVGFEGaussianBlurElement>(null);
  const svgWaveImgRef = useRef<SVGFEImageElement>(null);
  const svgDispRef = useRef<SVGFEDisplacementMapElement>(null);

  const embFilterRef = useRef<SVGFilterElement>(null);
  const embBlurRef = useRef<SVGFEGaussianBlurElement>(null);
  const embWaveImgRef = useRef<SVGFEImageElement>(null);
  const embDispRef = useRef<SVGFEDisplacementMapElement>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const connectedVideoRef = useRef<HTMLVideoElement | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const fftRef = useRef<Uint8Array<ArrayBuffer>>(new Uint8Array(256));
  const prevFftRef = useRef<Uint8Array<ArrayBuffer>>(new Uint8Array(256));

  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const ytPlayingRef = useRef(false);
  const ytTimeBaseRef = useRef(0);
  const ytSyncAtRef = useRef(0);
  const ytLastPollRef = useRef(0);
  const ytPrevEnvRef = useRef(0);

  const reelRef = useRef<VideoReelItem | null>(reel);
  reelRef.current = reel;

  const [introLoop, setIntroLoop] = useState(true);
  const introLoopRef = useRef(introLoop);
  introLoopRef.current = introLoop;

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;

  const [ytFallbackControls, setYtFallbackControls] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [scrubPct, setScrubPct] = useState(0);
  const [waveFieldUri, setWaveFieldUri] = useState('');
  const wasOpenRef = useRef(false);
  const exitTimerRef = useRef<number | null>(null);
  const exitingRef = useRef(false);
  const exitStartedAtRef = useRef(0);
  const kickFnRef = useRef<() => void>(() => {});
  const lastTimeTextRef = useRef('');
  const ytFallbackRef = useRef(false);

  const isOpen = Boolean(reel);
  const skipStageSvgFilter = isTouchOrWebKitDevice();

  useEffect(() => {
    if (!isOpen || waveFieldUri || skipStageSvgFilter) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setWaveFieldUri(buildSmoothGlassWaveField());
  }, [isOpen, waveFieldUri, skipStageSvgFilter]);

  useEffect(() => {
    exitingRef.current = false;
    setExiting(false);
    setMediaError(null);
    setYtFallbackControls(false);
    ytFallbackRef.current = false;
    setScrubPct(0);
    setIntroLoop(true);
    setIsPlaying(false);
    setIsMuted(false);
    if (scrubFillRef.current) scrubFillRef.current.style.transform = 'scaleX(0)';
    lastTimeTextRef.current = '';
    if (timeLabelRef.current && reel) {
      const introMeta = reel.kind === 'youtube' ? YOUTUBE_INTRO_META[reel.id] : undefined;
      timeLabelRef.current.textContent = `00:00 / ${introMeta ? fmtTime(introMeta.endSec) : reel.durationLabel}`;
    }
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    kickFnRef.current();
  }, [reel?.id]);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
    };
  }, []);

  const clearStageStyles = useCallback(() => {
    if (stageRef.current) {
      stageRef.current.style.filter = '';
      stageRef.current.style.transform = '';
      stageRef.current.style.transformOrigin = '';
    }
    if (emblemRef?.current) {
      emblemRef.current.style.filter = '';
      emblemRef.current.style.opacity = '';
      const inner = emblemRef.current.firstElementChild as HTMLElement | null;
      if (inner) inner.style.transform = '';
    }
  }, [emblemRef, stageRef]);

  const triggerExit = useCallback(() => {
    if (exitingRef.current || !reelRef.current) return;
    exitingRef.current = true;
    exitStartedAtRef.current = performance.now();
    setExiting(true);
    try {
      videoRef.current?.pause();
      ytPlayerRef.current?.pauseVideo();
    } catch {
      // Safe guard
    }
    ytPlayingRef.current = false;
    kickFnRef.current();
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      exitingRef.current = false;
      speechBus.reset();
      clearStageStyles();
      setExiting(false);
      onClose();
    }, 310);
  }, [clearStageStyles, onClose]);

  const togglePlayPause = useCallback(() => {
    const active = reelRef.current;
    if (!active) return;
    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume().catch(() => {});
    }
    if (active.kind === 'youtube') {
      const p = ytPlayerRef.current;
      if (!p) {
        // If YouTube IFrame API is still initializing/stalled when tapped, expose native embed controls immediately
        const frame = ytHostRef.current?.querySelector('iframe');
        const meta = YOUTUBE_INTRO_META[active.id];
        if (frame && active.youtubeId) {
          const orig =
            typeof window !== 'undefined' && window.location.protocol.startsWith('http')
              ? `&origin=${encodeURIComponent(window.location.origin)}`
              : '';
          frame.src = `https://www.youtube-nocookie.com/embed/${active.youtubeId}?autoplay=1&controls=1&modestbranding=1&start=${meta?.startSec ?? 0}&rel=0&playsinline=1${orig}`;
          ytFallbackRef.current = true;
          setYtFallbackControls(true);
        }
        return;
      }
      try {
        if (p.getPlayerState() === 1) {
          p.pauseVideo();
          ytPlayingRef.current = false;
          setIsPlaying(false);
        } else {
          p.playVideo();
          ytPlayingRef.current = true;
          setIsPlaying(true);
          kickFnRef.current();
        }
      } catch {
        // Ignore unready toggle
      }
    } else {
      const v = videoRef.current;
      if (!v) return;
      if (v.paused) {
        void v.play().catch(() => {});
        setIsPlaying(true);
      } else {
        v.pause();
        setIsPlaying(false);
      }
    }
  }, []);

  const toggleMute = useCallback(() => {
    const active = reelRef.current;
    if (!active) return;
    if (active.kind === 'youtube') {
      const p = ytPlayerRef.current;
      if (!p) return;
      try {
        const nextMuted = !p.isMuted();
        if (nextMuted) p.mute();
        else {
          p.unMute();
          p.setVolume(100);
        }
        setIsMuted(nextMuted);
      } catch {
        setIsMuted((m) => !m);
      }
    } else {
      const v = videoRef.current;
      if (!v) return;
      v.muted = !v.muted;
      setIsMuted(v.muted);
    }
  }, []);

  const handleFullscreen = useCallback(() => {
    const host = cardRef.current;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
      return;
    }
    if (host?.requestFullscreen) {
      void host.requestFullscreen().catch(() => {});
      return;
    }
    const iosVid = videoRef.current as
      | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
      | null;
    try {
      iosVid?.webkitEnterFullscreen?.();
    } catch {
      // Safe iOS guard
    }
  }, []);

  const handleScrub = useCallback((clientX: number, target: HTMLElement) => {
    const active = reelRef.current;
    if (!active) return;
    const rect = target.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));

    if (active.kind === 'youtube') {
      const p = ytPlayerRef.current;
      const meta = YOUTUBE_INTRO_META[active.id];
      if (!p) return;
      try {
        const maxDur =
          introLoopRef.current && meta
            ? meta.endSec
            : Math.max(meta?.endSec ?? 60, p.getDuration() || 60);
        const start = introLoopRef.current && meta ? meta.startSec : 0;
        const seekSec = start + ratio * Math.max(1, maxDur - start);
        p.seekTo(seekSec, true);
        ytTimeBaseRef.current = seekSec;
        ytSyncAtRef.current = performance.now();
        kickFnRef.current();
      } catch {
        // Ignore unready seek
      }
    } else {
      const v = videoRef.current;
      if (!v || !Number.isFinite(v.duration) || v.duration <= 0) return;
      v.currentTime = ratio * v.duration;
      kickFnRef.current();
    }
  }, []);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      window.requestAnimationFrame(() =>
        closeBtnRef.current?.focus({ preventScroll: true }),
      );
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  // Strict Viewport Scroll Lock + Keyboard Shortcuts
  useEffect(() => {
    if (!reel) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        triggerExit();
        return;
      }
      if (e.key === ' ' && document.activeElement?.tagName !== 'BUTTON') {
        e.preventDefault();
        togglePlayPause();
        return;
      }
      if (e.target instanceof HTMLElement && e.target.getAttribute('role') === 'slider') {
        return;
      }
      if (e.key === 'ArrowRight') {
        const idx = PORTFOLIO_REELS.findIndex((r) => r.id === reel.id);
        if (idx >= 0) onNavigate(PORTFOLIO_REELS[(idx + 1) % PORTFOLIO_REELS.length]);
      } else if (e.key === 'ArrowLeft') {
        const idx = PORTFOLIO_REELS.findIndex((r) => r.id === reel.id);
        if (idx >= 0)
          onNavigate(PORTFOLIO_REELS[(idx - 1 + PORTFOLIO_REELS.length) % PORTFOLIO_REELS.length]);
      } else if (e.key === 'Tab' && dialogRef.current) {
        const nodes = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], iframe, video, [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((node) => node.getClientRects().length > 0);
        if (nodes.length === 0) return;
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [reel, onNavigate, triggerExit, togglePlayPause]);

  useEffect(() => {
    return () => {
      speechBus.reset();
      clearStageStyles();
      try {
        sourceNodeRef.current?.disconnect();
        analyserRef.current?.disconnect();
      } catch {
        // Safe cleanup
      }
      sourceNodeRef.current = null;
      connectedVideoRef.current = null;
      analyserRef.current = null;
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [clearStageStyles]);

  // YouTube IFrame Player API: custom controls=0 + 00:00 intro auto-loop + max volume + synced waveforms!
  useEffect(() => {
    if (!reel || reel.kind !== 'youtube' || !reel.youtubeId) {
      ytPlayingRef.current = false;
      try {
        ytPlayerRef.current?.destroy();
      } catch {
        // Safe cleanup
      }
      ytPlayerRef.current = null;
      return;
    }

    const hostEl = ytHostRef.current;
    if (!hostEl) return;

    let cancelled = false;
    const intro = YOUTUBE_INTRO_META[reel.id];
    const startSec = intro?.startSec ?? 0;
    const orig =
      typeof window !== 'undefined' && window.location.protocol.startsWith('http')
        ? `&origin=${encodeURIComponent(window.location.origin)}`
        : '';

    hostEl.innerHTML = '';
    const iframe = document.createElement('iframe');
    iframe.id = `yt-frame-${reel.id}`;
    iframe.title = reel.title;
    iframe.className = 'h-full w-full border-0';
    iframe.allow =
      'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    iframe.allowFullscreen = true;
    iframe.src = `https://www.youtube-nocookie.com/embed/${reel.youtubeId}?autoplay=1&controls=0&modestbranding=1&iv_load_policy=3&start=${startSec}&rel=0&playsinline=1&enablejsapi=1${orig}`;
    hostEl.appendChild(iframe);

    void loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled || ytFallbackRef.current) return;
        const player = new YT.Player(iframe, {
          events: {
            onReady: (e) => {
              if (cancelled) return;
              setMediaError(null);
              ytTimeBaseRef.current = startSec;
              ytSyncAtRef.current = performance.now();
              try {
                e.target.setVolume(100);
                if (e.target.getPlayerState() !== 1) e.target.playVideo();
                if (e.target.getPlayerState() === 1) {
                  ytPlayingRef.current = true;
                  setIsPlaying(true);
                }
              } catch {
                // Safe guard
              }
              kickFnRef.current();
            },
            onError: () => {
              if (cancelled) return;
              ytPlayingRef.current = false;
              setIsPlaying(false);
              setMediaError('YouTube stream could not load inside this player.');
            },
            onStateChange: (e) => {
              if (cancelled) return;
              if (e.data === 1) {
                ytPlayingRef.current = true;
                setIsPlaying(true);
                try {
                  e.target.setVolume(100);
                  ytTimeBaseRef.current = e.target.getCurrentTime();
                } catch {
                  ytTimeBaseRef.current = startSec;
                }
                ytSyncAtRef.current = performance.now();
                kickFnRef.current();
              } else if (e.data === 2 || e.data === -1 || e.data === 5) {
                ytPlayingRef.current = false;
                setIsPlaying(false);
              } else if (e.data === 0) {
                ytPlayingRef.current = false;
                if (introLoopRef.current) {
                  e.target.seekTo(startSec, true);
                  e.target.playVideo();
                } else {
                  setIsPlaying(false);
                }
              }
            },
          },
        });
        ytPlayerRef.current = player;
      })
      .catch(() => {
        if (cancelled) return;
        // Fallback to native YouTube controls when external iframe_api is blocked or stalls
        setYtFallbackControls(true);
        iframe.src = `https://www.youtube-nocookie.com/embed/${reel.youtubeId}?autoplay=1&controls=1&modestbranding=1&start=${startSec}&rel=0&playsinline=1${orig}`;
      });

    return () => {
      cancelled = true;
      ytPlayingRef.current = false;
      try {
        ytPlayerRef.current?.destroy();
      } catch {
        // Safe cleanup
      }
      ytPlayerRef.current = null;
      hostEl.innerHTML = '';
    };
  }, [reel]);

  // Attach multi-band AnalyserNode per local reel switch WITHOUT resetting WebGL
  useEffect(() => {
    if (!reel || reel.kind !== 'local') {
      try {
        sourceNodeRef.current?.disconnect();
        analyserRef.current?.disconnect();
      } catch {
        // Safe cleanup
      }
      sourceNodeRef.current = null;
      connectedVideoRef.current = null;
      analyserRef.current = null;
      speechBus.reset();
      kickFnRef.current();
      return;
    }

    const vid = videoRef.current;
    if (!vid) return;

    let cancelled = false;

    const connectAnalyserIfRunning = (ctx: AudioContext) => {
      if (cancelled || ctx.state !== 'running' || connectedVideoRef.current === vid) return;
      try {
        sourceNodeRef.current?.disconnect();
        analyserRef.current?.disconnect();
        const src = ctx.createMediaElementSource(vid);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.72;
        src.connect(analyser);
        analyser.connect(ctx.destination);
        sourceNodeRef.current = src;
        connectedVideoRef.current = vid;
        analyserRef.current = analyser;
        const bins = analyser.frequencyBinCount;
        fftRef.current = new Uint8Array(bins);
        prevFftRef.current = new Uint8Array(bins);
      } catch {
        // Preserve native HTMLVideoElement audio output on restrictive mobile browsers
      }
    };

    const ensureAnalyser = () => {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;

      if (!audioCtxRef.current) {
        audioCtxRef.current = new Ctx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'running') {
        connectAnalyserIfRunning(ctx);
      } else if (ctx.state === 'suspended') {
        void ctx
          .resume()
          .then(() => connectAnalyserIfRunning(ctx))
          .catch(() => {});
      }
    };

    const kick = () => kickFnRef.current();
    const onPlay = () => {
      setIsPlaying(true);
      setMediaError(null);
      ensureAnalyser();
      kick();
    };
    const onPause = () => {
      setIsPlaying(false);
      kick();
    };

    vid.addEventListener('play', onPlay);
    vid.addEventListener('pause', onPause);
    vid.addEventListener('ended', kick);
    vid.addEventListener('seeked', kick);
    vid.addEventListener('volumechange', kick);
    if (!vid.paused) onPlay();

    return () => {
      cancelled = true;
      vid.removeEventListener('play', onPlay);
      vid.removeEventListener('pause', onPause);
      vid.removeEventListener('ended', kick);
      vid.removeEventListener('seeked', kick);
      vid.removeEventListener('volumechange', kick);
      speechBus.decayToCalm();
    };
  }, [reel]);

  // Persistent Single-Mount WebGL2 Aperiodic Crimson Glass Caustics + High-Res Liquid Water Glass Filter
  useEffect(() => {
    if (!isOpen) return;

    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reduced = motionMq.matches;
    const useSvgWaves = !isTouchOrWebKitDevice();

    let raf = 0;
    let lastMs = performance.now();

    let wordAngle = 0.7;
    let seedPhase = 0.0;
    let wanderX = 0.0;
    let wanderY = 0.0;
    let lastImpulseMs = 0;
    let curSway = 0;
    let curSkew = 0;
    let curScale = 1;
    let prevGeomKey = '';
    let prevStageTf = '';
    let prevBlurVal = '';
    let prevScrimBlur = '';
    let settledIdleFrames = 0;

    const applyStageOptics = (
      t: number,
      dt: number,
      energy: number,
      bass: number,
      flux: number,
      exitBlend: number,
    ) => {
      const stage = stageRef.current;
      const emb = emblemRef?.current ?? null;
      const scrim = scrimRef.current;
      if (!stage) return;
      if (reduced) {
        stage.style.filter = '';
        stage.style.transform = '';
        if (emb) {
          emb.style.filter = '';
          emb.style.opacity = '0.78';
        }
        return;
      }

      const activeEnergy = energy * exitBlend;
      const activeBass = bass * exitBlend;
      const activeFlux = flux * exitBlend;

      // Ambient + speech-driven drunk glass optics visible immediately on open and intensifying on speech
      const blurStd = (6.0 + activeEnergy * 5.2 + activeBass * 2.8) * exitBlend;
      const dispScale = (6.5 + activeEnergy * 44.0 + activeBass * 24.0 + activeFlux * 18.0) * exitBlend;

      if (useSvgWaves) {
        if (stage.style.filter !== 'url(#gta-drunk-waves)') {
          stage.style.filter = 'url(#gta-drunk-waves)';
        }

        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 800;
        const sy = window.scrollY;
        const pad = 64;
        const fw = vw + pad * 2;
        const fh = vh + pad * 2;
        const fieldSide = Math.max(fw, fh) * 1.5;
        const geomKey = `${fw}|${fh}|${Math.round(sy)}`;

        if (geomKey !== prevGeomKey) {
          prevGeomKey = geomKey;
          const fieldSideStr = fieldSide.toFixed(1);
          if (svgFilterRef.current) {
            svgFilterRef.current.setAttribute('x', String(-pad));
            svgFilterRef.current.setAttribute('y', String(Math.round(sy - pad)));
            svgFilterRef.current.setAttribute('width', String(fw));
            svgFilterRef.current.setAttribute('height', String(fh));
          }
          if (embFilterRef.current) {
            embFilterRef.current.setAttribute('x', String(-pad));
            embFilterRef.current.setAttribute('y', String(-pad));
            embFilterRef.current.setAttribute('width', String(fw));
            embFilterRef.current.setAttribute('height', String(fh));
          }
          if (svgWaveImgRef.current) {
            svgWaveImgRef.current.setAttribute('width', fieldSideStr);
            svgWaveImgRef.current.setAttribute('height', fieldSideStr);
          }
          if (embWaveImgRef.current) {
            embWaveImgRef.current.setAttribute('width', fieldSideStr);
            embWaveImgRef.current.setAttribute('height', fieldSideStr);
          }
          stage.style.transformOrigin = `50% ${Math.round(sy + vh * 0.5)}px`;
        }

        const now = performance.now();
        if (flux > 0.14 && now - lastImpulseMs > 170) {
          lastImpulseMs = now;
          wordAngle = (wordAngle + 2.39996 + (Math.random() - 0.5) * 0.95) % (Math.PI * 2);
          seedPhase += 1.61803 + Math.random() * 0.7;
        }

        const velMag = 0.42 + energy * 3.8 + flux * 2.6;
        wanderX = (wanderX + Math.cos(wordAngle) * dt * velMag) % (Math.PI * 2);
        wanderY = (wanderY + Math.sin(wordAngle * 1.17) * dt * velMag) % (Math.PI * 2);

        const amp = (fieldSide - Math.max(fw, fh)) * 0.4;
        const waveOffX = Math.sin(wanderX + Math.sin(t * 0.7) * 0.4) * amp;
        const waveOffY = Math.cos(wanderY + Math.cos(t * 0.53) * 0.4) * amp;

        if (svgWaveImgRef.current) {
          const cx = vw * 0.5 + waveOffX;
          const cy = sy + vh * 0.5 + waveOffY;
          svgWaveImgRef.current.setAttribute('x', (cx - fieldSide * 0.5).toFixed(1));
          svgWaveImgRef.current.setAttribute('y', (cy - fieldSide * 0.5).toFixed(1));
        }

        if (embWaveImgRef.current) {
          const cx = vw * 0.5 + waveOffX;
          const cy = vh * 0.5 + waveOffY;
          embWaveImgRef.current.setAttribute('x', (cx - fieldSide * 0.5).toFixed(1));
          embWaveImgRef.current.setAttribute('y', (cy - fieldSide * 0.5).toFixed(1));
        }

        const blurStr = blurStd.toFixed(1);
        if (blurStr !== prevBlurVal) {
          prevBlurVal = blurStr;
          svgBlurRef.current?.setAttribute('stdDeviation', blurStr);
          embBlurRef.current?.setAttribute('stdDeviation', blurStr);
        }
        svgDispRef.current?.setAttribute('scale', dispScale.toFixed(1));
        embDispRef.current?.setAttribute('scale', (dispScale * 0.85).toFixed(1));
      } else {
        // Touch / Safari / WebKit: GPU-composited drunk blur + liquid stage sway (120 FPS, never crashes WebKit)
        const vh = window.innerHeight || 800;
        const sy = window.scrollY;
        const gk = `${vh}|${Math.round(sy)}`;
        if (gk !== prevGeomKey) {
          prevGeomKey = gk;
          stage.style.transformOrigin = `50% ${Math.round(sy + vh * 0.5)}px`;
        }
        if (scrim) {
          const scrimBlurPx = (8.0 + activeEnergy * 5.0 + activeBass * 3.0) * exitBlend;
          const blurCss = `blur(${scrimBlurPx.toFixed(1)}px)`;
          if (blurCss !== prevScrimBlur) {
            prevScrimBlur = blurCss;
            scrim.style.backdropFilter = blurCss;
            scrim.style.setProperty('-webkit-backdrop-filter', blurCss);
          }
        }
      }

      if (emb) {
        if (useSvgWaves && blurStd > 0.08) {
          if (emb.style.filter !== 'url(#gta-drunk-waves-fixed)') {
            emb.style.filter = 'url(#gta-drunk-waves-fixed)';
          }
        } else if (emb.style.filter) {
          emb.style.filter = '';
        }
        emb.style.opacity = exitBlend < 0.99 ? String(0.76 + 0.24 * (1 - exitBlend)) : '0.76';
      }

      const tgtSway = Math.sin(t * 1.45 + seedPhase * 0.3) * (0.28 + activeBass * 1.15) * exitBlend;
      const tgtSkew = Math.cos(t * 1.9 + wordAngle) * (0.3 + activeEnergy * 1.35) * exitBlend;
      const tgtScale = 1 + (0.018 + activeBass * 0.024 + activeEnergy * 0.012) * exitBlend;

      const damp = exitingRef.current ? 0.25 : 0.12;
      curSway += (tgtSway - curSway) * damp;
      curSkew += (tgtSkew - curSkew) * damp;
      curScale += (tgtScale - curScale) * damp;

      const embInner = emb?.firstElementChild as HTMLElement | null;
      if (Math.abs(curSway) < 0.002 && Math.abs(curSkew) < 0.002 && Math.abs(curScale - 1) < 0.0004) {
        if (prevStageTf !== '') {
          prevStageTf = '';
          stage.style.transform = '';
          if (embInner) embInner.style.transform = '';
        }
      } else {
        const tfStr = `scale(${curScale.toFixed(4)}) rotate(${curSway.toFixed(
          3,
        )}deg) skewX(${curSkew.toFixed(3)}deg)`;
        if (tfStr !== prevStageTf) {
          prevStageTf = tfStr;
          stage.style.transform = tfStr;
          if (embInner) embInner.style.transform = tfStr;
        }
      }
    };

    const syncTimelineUi = (cur: number, total: number) => {
      if (scrubFillRef.current) {
        const pct = total > 0 ? Math.max(0, Math.min(1, cur / total)) : 0;
        scrubFillRef.current.style.transform = `scaleX(${pct.toFixed(4)})`;
        const rounded = Math.round(pct * 100);
        setScrubPct((prev) => (prev === rounded ? prev : rounded));
      }
      const txt = `${fmtTime(cur)} / ${fmtTime(total)}`;
      if (timeLabelRef.current && lastTimeTextRef.current !== txt) {
        lastTimeTextRef.current = txt;
        timeLabelRef.current.textContent = txt;
      }
    };

    const tick = (nowMs: number) => {
      raf = 0;
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) * 0.001));
      lastMs = nowMs;
      const t = (nowMs * 0.001) % 628.3185;
      const vid = videoRef.current;
      const activeReel = reelRef.current;

      const exitBlend = exitingRef.current
        ? Math.max(0, 1 - (nowMs - exitStartedAtRef.current) / 280)
        : 1;

      if (reduced) {
        const vid = videoRef.current;
        const activeReel = reelRef.current;
        if (activeReel?.kind === 'youtube') {
          const meta = YOUTUBE_INTRO_META[activeReel.id];
          const player = ytPlayerRef.current;
          if (player && nowMs - ytLastPollRef.current > 200) {
            ytLastPollRef.current = nowMs;
            try {
              const pTime = player.getCurrentTime();
              if (player.getPlayerState() === 1 && meta && introLoopRef.current && pTime >= meta.endSec) {
                player.seekTo(meta.startSec, true);
              }
              const total =
                introLoopRef.current && meta ? meta.endSec : Math.max(meta?.endSec ?? 0, player.getDuration() || 0);
              syncTimelineUi(pTime, total);
            } catch {}
          }
        } else if (vid) {
          syncTimelineUi(vid.currentTime || 0, vid.duration || 0);
        }
        speechBus.reset();
        applyStageOptics(t, dt, 0, 0, 0, exitBlend);
        if (!exitingRef.current && (ytPlayingRef.current || (vid && !vid.paused && !vid.ended))) {
          raf = requestAnimationFrame(tick);
        }
        return;
      }

      const isYouTube = activeReel?.kind === 'youtube';
      const isLocalPlaying = Boolean(vid && !vid.paused && !vid.ended);
      const isLocalAudible = Boolean(isLocalPlaying && !vid?.muted);

      if (isYouTube && activeReel) {
        const meta = YOUTUBE_INTRO_META[activeReel.id];
        const player = ytPlayerRef.current;

        if (player && nowMs - ytLastPollRef.current > 150) {
          ytLastPollRef.current = nowMs;
          try {
            const state = player.getPlayerState();
            const playingNow = state === 1;
            ytPlayingRef.current = playingNow;
            const pTime = player.getCurrentTime();
            ytTimeBaseRef.current = pTime;
            ytSyncAtRef.current = nowMs;

            if (playingNow && meta && introLoopRef.current && pTime >= meta.endSec) {
              player.seekTo(meta.startSec, true);
              ytTimeBaseRef.current = meta.startSec;
              ytSyncAtRef.current = nowMs;
            }
            const total =
              introLoopRef.current && meta
                ? meta.endSec
                : Math.max(meta?.endSec ?? 0, player.getDuration() || 0);
            syncTimelineUi(pTime, total);
          } catch {
            // Player initializing
          }
        }

        if (ytPlayingRef.current && !isMutedRef.current && meta && meta.env.length > 0) {
          const curTime = ytTimeBaseRef.current + (nowMs - ytSyncAtRef.current) * 0.001;
          const idxF = curTime * meta.hz;
          const i0 = Math.max(0, Math.min(meta.env.length - 1, Math.floor(idxF)));
          const i1 = Math.max(0, Math.min(meta.env.length - 1, i0 + 1));
          const frac = idxF - Math.floor(idxF);
          const rawEnv = (meta.env[i0] * (1 - frac) + meta.env[i1] * frac) / 100;
          const rawBass = (meta.bass[i0] * (1 - frac) + meta.bass[i1] * frac) / 100;
          const flux = Math.max(0, rawEnv - ytPrevEnvRef.current) * 4.2;
          ytPrevEnvRef.current = rawEnv;
          speechBus.setSpectrum(rawEnv, rawBass, flux);
        } else {
          speechBus.decayToCalm();
        }
      } else if (!isYouTube && vid) {
        syncTimelineUi(vid.currentTime || 0, vid.duration || 0);
        if (isLocalAudible && analyserRef.current) {
          const fft = fftRef.current;
          const prev = prevFftRef.current;
          analyserRef.current.getByteFrequencyData(fft);

          let bassSum = 0;
          for (let i = 1; i <= 4; i++) bassSum += fft[i];
          const rawBass = Math.min(1, bassSum / (4 * 205));

          let midSum = 0;
          for (let i = 4; i <= 28; i++) midSum += fft[i];
          const rawEnergy = Math.min(1, midSum / (25 * 170));

          let fluxSum = 0;
          for (let i = 2; i <= 36; i++) {
            const d = fft[i] - prev[i];
            if (d > 0) fluxSum += d;
            prev[i] = fft[i];
          }
          const rawFlux = Math.min(1, fluxSum / (35 * 26));
          speechBus.setSpectrum(rawEnergy, rawBass, rawFlux);
        } else {
          speechBus.decayToCalm();
        }
      } else {
        speechBus.decayToCalm();
      }

      const { energy, bass, flux } = speechBus.read();
      applyStageOptics(t, dt, energy, bass, flux, exitBlend);

      const isActivelyAnimating =
        ytPlayingRef.current || (Boolean(vid && !vid.paused && !vid.ended)) || energy > 0.002;
      if (isActivelyAnimating) {
        settledIdleFrames = 0;
      } else {
        settledIdleFrames += 1;
      }

      const keepRunning =
        !document.hidden &&
        ((exitingRef.current && exitBlend > 0.01) ||
          (!exitingRef.current && !reduced && (isActivelyAnimating || settledIdleFrames < 24)));

      if (keepRunning) {
        raf = requestAnimationFrame(tick);
      }
    };

    const kick = () => {
      settledIdleFrames = 0;
      if (!raf && !document.hidden) {
        lastMs = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };
    kickFnRef.current = kick;

    const onMotionChange = (e: MediaQueryListEvent) => {
      reduced = e.matches;
      if (!reduced && !skipStageSvgFilter && !waveFieldUri) {
        setWaveFieldUri(buildSmoothGlassWaveField());
      }
      kick();
    };
    const onResize = () => {
      kick();
    };
    const onVisibilityChange = () => {
      if (!document.hidden) kick();
    };

    motionMq.addEventListener('change', onMotionChange);
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibilityChange);

    kick();

    return () => {
      kickFnRef.current = () => {};
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      motionMq.removeEventListener('change', onMotionChange);
    };
  }, [emblemRef, isOpen, skipStageSvgFilter, stageRef, waveFieldUri]);

  if (!reel) return null;

  const idx = PORTFOLIO_REELS.findIndex((r) => r.id === reel.id);
  const prevReel = PORTFOLIO_REELS[(idx - 1 + PORTFOLIO_REELS.length) % PORTFOLIO_REELS.length];
  const nextReel = PORTFOLIO_REELS[(idx + 1) % PORTFOLIO_REELS.length];
  const ytIntro = reel.kind === 'youtube' ? YOUTUBE_INTRO_META[reel.id] : undefined;

  return (
    <>
      <svg aria-hidden="true" className="pointer-events-none fixed h-0 w-0 overflow-hidden">
        <defs>
          <filter
            ref={svgFilterRef}
            id="gta-drunk-waves"
            filterUnits="userSpaceOnUse"
            primitiveUnits="userSpaceOnUse"
            x="-64"
            y="-64"
            width="1408"
            height="928"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur ref={svgBlurRef} in="SourceGraphic" stdDeviation="4.8" result="softBg" />
            <feImage
              ref={svgWaveImgRef}
              href={waveFieldUri}
              x="-320"
              y="-320"
              width="2080"
              height="2080"
              preserveAspectRatio="none"
              result="waveField"
            />
            <feDisplacementMap
              ref={svgDispRef}
              in="softBg"
              in2="waveField"
              scale="6"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>

          <filter
            ref={embFilterRef}
            id="gta-drunk-waves-fixed"
            filterUnits="userSpaceOnUse"
            primitiveUnits="userSpaceOnUse"
            x="-64"
            y="-64"
            width="1408"
            height="928"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur ref={embBlurRef} in="SourceGraphic" stdDeviation="4.8" result="softEmb" />
            <feImage
              ref={embWaveImgRef}
              href={waveFieldUri}
              x="-320"
              y="-320"
              width="2080"
              height="2080"
              preserveAspectRatio="none"
              result="embWaveField"
            />
            <feDisplacementMap
              ref={embDispRef}
              in="softEmb"
              in2="embWaveField"
              scale="5"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      {/* Drunk Blurry Backdrop Layer (z-48) strictly BELOW crisp unblurred FloatingBrandEmblem (z-49) with zero red glow */}
      <div
        aria-hidden="true"
        onClick={triggerExit}
        className="fixed inset-0 z-[48]"
      >
        <div
          ref={scrimRef}
          className={`fixed inset-0 transition-opacity duration-300 ${
            skipStageSvgFilter ? 'bg-[#050506]/42 backdrop-blur-[9px]' : 'bg-[#050506]/20'
          } ${exiting ? 'opacity-0' : 'opacity-100'}`}
        />
      </div>

      {/* Modal Interactive Card Layer (z-55) strictly ABOVE FloatingBrandEmblem (z-49) with zero backdrop blur */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-reel-title"
        ref={dialogRef}
        onClick={(e) => {
          if (e.target === e.currentTarget) triggerExit();
        }}
        className="fixed inset-0 z-[55] flex items-center justify-center p-2 sm:p-4"
      >
        <div
          ref={cardRef}
          className={`cinema-modal-card relative z-10 flex flex-col border cinema-rule-crimson bg-[#050506] p-2.5 shadow-[0_32px_120px_rgba(0,0,0,0.92)] sm:p-4 ${
            exiting ? 'modal-exit' : 'modal-enter'
          }`}
        >
          <div
            aria-hidden="true"
            className="modal-iris-sweep pointer-events-none absolute inset-x-0 top-0 h-[1.5px] origin-left bg-[#FF1A1A]"
          />

          {/* Modal Title & Top Action Bar */}
          <div className="mb-2 flex shrink-0 items-center justify-between gap-2.5 border-b cinema-rule pb-2 sm:mb-3 sm:pb-2.5">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="tabular-nums text-[11px] font-medium text-[#FF4D4D]">
                  {reel.number}
                </span>
                <span className="truncate text-[10px] uppercase tracking-[0.16em] text-[#A89E9E]">
                  {reel.category} &nbsp;·&nbsp; {reel.tagLabel}
                </span>
              </div>
              <h2
                id="modal-reel-title"
                className="truncate text-sm font-semibold text-[#F4F1EE] sm:text-base"
              >
                {reel.title}
              </h2>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <div className="cinema-modal-desktop-controls items-center gap-1.5 sm:gap-2">
                {ytIntro && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = !introLoop;
                      setIntroLoop(next);
                      if (next) ytPlayerRef.current?.seekTo(ytIntro.startSec, true);
                    }}
                    aria-pressed={introLoop}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 border px-2.5 text-[10px] uppercase tracking-wider transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D] sm:text-[11px] ${
                      introLoop
                        ? 'border-[#E61919] bg-[#240406]/70 text-[#F4F1EE]'
                        : 'border-white/15 text-[#A89E9E] hover:border-[#E61919] hover:text-[#F4F1EE]'
                    }`}
                  >
                    <RotateCw className="h-3.5 w-3.5 text-[#FF4D4D]" />
                    <span>{introLoop ? 'Intro Loop' : 'Full Set'}</span>
                  </button>
                )}
                {reel.youtubeUrl && (
                  <a
                    href={reel.youtubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open ${reel.title} on YouTube`}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 border border-white/15 px-2.5 text-[10px] uppercase tracking-wider text-[#A89E9E] transition-colors hover:border-[#E61919] hover:text-[#F4F1EE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D] sm:text-[11px]"
                  >
                    <span className="hidden md:inline">YouTube</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate(prevReel)}
                  aria-label={`Previous reel: ${prevReel.title}`}
                  className="flex h-11 w-11 items-center justify-center border border-white/15 text-[#A89E9E] transition-colors hover:border-[#E61919] hover:text-[#F4F1EE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(nextReel)}
                  aria-label={`Next reel: ${nextReel.title}`}
                  className="flex h-11 w-11 items-center justify-center border border-white/15 text-[#A89E9E] transition-colors hover:border-[#E61919] hover:text-[#F4F1EE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <button
                ref={closeBtnRef}
                type="button"
                onClick={triggerExit}
                aria-label="Close video player"
                className="flex h-11 w-11 items-center justify-center border border-[#E61919]/60 bg-[#240406] text-[#F4F1EE] transition-colors hover:bg-[#C41414] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Video Screen Stage */}
          <div className="relative aspect-video w-full shrink-0 overflow-hidden bg-black">
            {reel.kind === 'youtube' && reel.youtubeId ? (
              <div ref={ytHostRef} className="h-full w-full" />
            ) : (
              <video
                ref={videoRef}
                key={reel.id}
                src={reel.videoSrc}
                poster={reel.posterSrc}
                onClick={togglePlayPause}
                onError={() => {
                  setIsPlaying(false);
                  setMediaError('Could not play this MP4 reel in your browser.');
                }}
                autoPlay
                loop
                playsInline
                className="h-full w-full cursor-pointer object-contain"
              />
            )}

            {!isPlaying && !mediaError && !ytFallbackControls && (
              <button
                type="button"
                onClick={togglePlayPause}
                aria-label={`Play ${reel.title}`}
                className="absolute inset-0 z-10 flex items-center justify-center bg-black/35 transition-colors hover:bg-black/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D]"
              >
                <span className="flex h-16 w-16 items-center justify-center rounded-full border border-[#E61919] bg-[#240406]/85 text-[#F4F1EE] shadow-[0_0_24px_rgba(230,25,25,0.45)]">
                  <Play className="ml-1 h-7 w-7 fill-current" />
                </span>
              </button>
            )}

            {mediaError && (
              <div
                role="alert"
                className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-[#050506]/90 p-6 text-center"
              >
                <p className="text-sm font-medium text-[#F4F1EE]">{mediaError}</p>
                {reel.youtubeUrl ? (
                  <a
                    href={reel.youtubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-[2px] border border-[#E61919] bg-[#C41414] px-4 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#E61919]"
                  >
                    <span>Watch Directly on YouTube</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMediaError(null);
                      videoRef.current?.load();
                      void videoRef.current?.play().catch(() => {});
                    }}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-[2px] border border-[#E61919] bg-[#240406] px-4 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#C41414]"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    <span>Retry Playback</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Unified Scripten Brand-Matched Custom Control Bar */}
          {!ytFallbackControls && (
          <div
            aria-label="Custom video transport controls"
            className="mt-2 flex shrink-0 items-center gap-2 border-t cinema-rule pt-2 sm:mt-2.5 sm:gap-3 sm:pt-2.5"
          >
            <button
              type="button"
              onClick={togglePlayPause}
              aria-label={isPlaying ? 'Pause video' : 'Play video'}
              className="flex h-11 w-11 shrink-0 items-center justify-center border border-[#E61919]/60 bg-[#240406]/55 text-[#F4F1EE] transition-colors hover:border-[#FF1A1A] hover:bg-[#C41414] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D]"
            >
              {isPlaying ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="ml-0.5 h-4 w-4 fill-current" />
              )}
            </button>

            <span
              ref={timeLabelRef}
              className="tabular-nums shrink-0 text-[11px] font-medium tracking-wider text-[#A89E9E]"
            >
              00:00 / {ytIntro ? fmtTime(ytIntro.endSec) : reel.durationLabel}
            </span>

            {/* Interactive Crimson Scrubber Track */}
            <div
              role="slider"
              tabIndex={0}
              aria-label="Seek video timeline"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={scrubPct}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
                e.preventDefault();
                e.stopPropagation();
                const stepRatio = e.key === 'ArrowRight' ? 0.08 : -0.08;
                const rect = e.currentTarget.getBoundingClientRect();
                const targetPct = Math.max(0, Math.min(100, scrubPct + stepRatio * 100));
                handleScrub(rect.left + (targetPct / 100) * rect.width, e.currentTarget);
              }}
              onClick={(e) => handleScrub(e.clientX, e.currentTarget)}
              onPointerDown={(e) => {
                const target = e.currentTarget;
                target.setPointerCapture(e.pointerId);
                handleScrub(e.clientX, target);
              }}
              onPointerMove={(e) => {
                if (e.buttons & 1) handleScrub(e.clientX, e.currentTarget);
              }}
              className="group relative flex h-11 min-w-0 flex-1 cursor-pointer items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D]"
            >
              <div className="relative h-[3px] w-full overflow-hidden bg-white/15 transition-all group-hover:h-[5px]">
                <div
                  ref={scrubFillRef}
                  className="cinema-tab-line h-full w-full origin-left will-change-transform"
                  style={{ transform: 'scaleX(0)' }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-11 w-11 shrink-0 items-center justify-center border border-white/15 text-[#A89E9E] transition-colors hover:border-[#E61919] hover:text-[#F4F1EE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D]"
            >
              {isMuted ? <VolumeX className="h-4 w-4 text-[#FF4D4D]" /> : <Volume2 className="h-4 w-4" />}
            </button>

            {(typeof document === 'undefined' ||
              Boolean(document.documentElement.requestFullscreen) ||
              reel.kind === 'local') && (
              <button
                type="button"
                onClick={handleFullscreen}
                aria-label="Toggle fullscreen player"
                className="flex h-11 w-11 shrink-0 items-center justify-center border border-white/15 text-[#A89E9E] transition-colors hover:border-[#E61919] hover:text-[#F4F1EE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D]"
              >
                <Maximize2 className="h-4 w-4" />
              </button>
            )}
          </div>
          )}

          {/* Mobile Portrait Navigation Row (Prev | Loop/Index | Next) */}
          <div className="cinema-modal-mobile-bar mt-2 shrink-0 items-center justify-between gap-2 border-t cinema-rule pt-2">
            <button
              type="button"
              onClick={() => onNavigate(prevReel)}
              aria-label={`Previous reel mobile: ${prevReel.title}`}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 border border-white/15 px-3 text-[11px] uppercase tracking-wider text-[#A89E9E] transition-colors hover:border-[#E61919] hover:text-[#F4F1EE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D]"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Prev</span>
            </button>

            {ytIntro ? (
              <button
                type="button"
                onClick={() => {
                  const next = !introLoop;
                  setIntroLoop(next);
                  if (next) ytPlayerRef.current?.seekTo(ytIntro.startSec, true);
                }}
                aria-pressed={introLoop}
                className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 border px-3 text-[10px] uppercase tracking-wider transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D] ${
                  introLoop
                    ? 'border-[#E61919] bg-[#240406]/70 text-[#F4F1EE]'
                    : 'border-white/15 text-[#A89E9E]'
                }`}
              >
                <RotateCw className="h-3.5 w-3.5 text-[#FF4D4D]" />
                <span>{introLoop ? 'Intro Loop' : 'Full Set'}</span>
              </button>
            ) : (
              <span className="tabular-nums text-[11px] uppercase tracking-[0.18em] text-[#A89E9E]">
                {reel.number} / {String(PORTFOLIO_REELS.length).padStart(2, '0')}
              </span>
            )}

            <button
              type="button"
              onClick={() => onNavigate(nextReel)}
              aria-label={`Next reel mobile: ${nextReel.title}`}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 border border-white/15 px-3 text-[11px] uppercase tracking-wider text-[#A89E9E] transition-colors hover:border-[#E61919] hover:text-[#F4F1EE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D]"
            >
              <span>Next</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
