import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Eraser, Keyboard, PenLine, X } from 'lucide-react';
import { trapTabInsideContainer } from '../utils/focusTrap';
import { acquireStageInert } from '../utils/modalInert';

interface SignatureCanvasProps {
  signerName: string;
  valueDataUrl: string | null;
  onChange: (dataUrl: string | null) => void;
}

type SignMode = 'draw' | 'type';

/** Render a typed legal signature cleanly onto a transparent dark-ink PNG data URL */
function renderTypedSignaturePng(nameText: string): string | null {
  const clean = nameText.trim().slice(0, 48);
  if (!clean) return null;
  const offscreen = document.createElement('canvas');
  offscreen.width = 640;
  offscreen.height = 180;
  const ctx = offscreen.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, offscreen.width, offscreen.height);
  ctx.fillStyle = '#141418';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';

  let fontSize = 54;
  do {
    ctx.font = `italic 500 ${fontSize}px "Cormorant Garamond", Georgia, "Times New Roman", serif`;
    if (ctx.measureText(clean).width <= offscreen.width - 48) break;
    fontSize -= 2;
  } while (fontSize >= 26);

  ctx.fillText(clean, offscreen.width / 2, offscreen.height / 2, offscreen.width - 40);
  return offscreen.toDataURL('image/png');
}

/**
 * Compact Client Signature trigger inside Step 4 that opens a centered blurred popup
 * allowing clients to either draw freely by hand/mouse or type their name.
 */
export function SignatureCanvas({
  signerName,
  valueDataUrl,
  onChange,
}: SignatureCanvasProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [mode, setMode] = useState<SignMode>('draw');
  const [typedName, setTypedName] = useState(signerName.slice(0, 48));
  const [hasDrawnInk, setHasDrawnInk] = useState(false);

  const dialogCardRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const typedInputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const drawingRef = useRef(false);
  const userEditedTypedRef = useRef(false);

  useEffect(() => {
    if (!userEditedTypedRef.current) {
      setTypedName(signerName.slice(0, 48));
    }
  }, [signerName]);

  useEffect(() => {
    if (!modalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const releaseInert = acquireStageInert();

    if (!userEditedTypedRef.current && signerName.trim()) {
      setTypedName(signerName.slice(0, 48));
    }

    const focusTimer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 30);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModalOpen(false);
        triggerRef.current?.focus?.({ preventScroll: true });
      } else {
        trapTabInsideContainer(e, dialogCardRef.current);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(focusTimer);
      releaseInert();
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [modalOpen, signerName]);

  // Repaint existing signature bitmap safely whenever draw canvas mounts
  useEffect(() => {
    if (!modalOpen || mode !== 'draw') return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    let cancelled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (valueDataUrl) {
      const img = new Image();
      img.onload = () => {
        if (cancelled) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setHasDrawnInk(true);
      };
      img.onerror = () => {
        if (!cancelled) setHasDrawnInk(false);
      };
      img.src = valueDataUrl;
    } else {
      setHasDrawnInk(false);
    }

    return () => {
      cancelled = true;
    };
  }, [modalOpen, mode, valueDataUrl]);

  const closeModal = () => {
    setModalOpen(false);
    triggerRef.current?.focus?.({ preventScroll: true });
  };

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * canvas.width) / Math.max(1, rect.width),
      y: ((e.clientY - rect.top) * canvas.height) / Math.max(1, rect.height),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const { x, y } = getCoords(e);

    ctx.strokeStyle = '#141418';
    ctx.lineWidth = 3.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    if (!hasDrawnInk) setHasDrawnInk(true);
  };

  const stopStroke = () => {
    drawingRef.current = false;
  };

  const handleClearDraw = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasDrawnInk(false);
  };

  const handleApplySignature = () => {
    if (mode === 'draw') {
      if (!hasDrawnInk || !canvasRef.current) return;
      let pngUrl = canvasRef.current.toDataURL('image/png');
      if (pngUrl.length > 82000) {
        const tmp = document.createElement('canvas');
        tmp.width = 480;
        tmp.height = 135;
        const tctx = tmp.getContext('2d');
        if (tctx) {
          tctx.drawImage(canvasRef.current, 0, 0, tmp.width, tmp.height);
          pngUrl = tmp.toDataURL('image/png');
        }
      }
      onChange(pngUrl);
      closeModal();
      return;
    }

    const png = renderTypedSignaturePng(typedName);
    if (!png) return;
    onChange(png);
    closeModal();
  };

  const canApply =
    mode === 'draw' ? hasDrawnInk : typedName.trim().length >= 2;

  return (
    <>
      <div className="rounded-[2px] border border-white/18 bg-[#050506] p-2.5 sm:p-3">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#A89E9E]">
            <PenLine className="h-3 w-3 shrink-0 text-[#FF4D4D]" />
            <span className="sm:hidden">Signature</span>
            <span className="hidden sm:inline">Booking Signature</span>
            <span className="text-[#FF4D4D]">*</span>
          </span>

          {valueDataUrl && (
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
                <Check className="h-3 w-3" /> Signed
              </span>
              <button
                type="button"
                onClick={() => {
                  userEditedTypedRef.current = false;
                  onChange(null);
                }}
                className="inline-flex items-center gap-1 rounded-[2px] border border-white/15 px-2 py-0.5 text-[10px] text-[#A89E9E] hover:border-[#FF4D4D] hover:text-white"
              >
                <Eraser className="h-2.5 w-2.5" />
                <span>Clear</span>
              </button>
            </div>
          )}
        </div>

        <button
          ref={triggerRef}
          type="button"
          data-signature-trigger="true"
          onClick={() => setModalOpen(true)}
          className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-[2px] border px-2.5 py-1.5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4D] sm:min-h-[54px] sm:px-3 sm:py-2 ${
            valueDataUrl
              ? 'border-emerald-500/45 bg-[#F4F1EE]'
              : 'border-dashed border-white/25 bg-[#080506] hover:border-[#E61919]'
          }`}
        >
          {valueDataUrl ? (
            <>
              <img
                src={valueDataUrl}
                alt="Your saved signature"
                className="h-8 w-auto max-w-[66%] object-contain sm:h-10"
              />
              <span className="shrink-0 rounded-[2px] bg-[#09090B] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-white">
                Edit Signature
              </span>
            </>
          ) : (
            <>
              <span className="text-[11px] font-medium text-[#D8D0CE] sm:text-xs">
                Tap to Sign (Draw or Type Name)
              </span>
              <span className="shrink-0 rounded-[2px] border border-[#E61919] bg-[#240406] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-white">
                Sign Here →
              </span>
            </>
          )}
        </button>
      </div>

      {modalOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Digital Acceptance Signature"
            data-signature-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) closeModal();
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          >
            <div
              ref={dialogCardRef}
              className="w-full max-w-lg overflow-hidden rounded-[2px] border border-[#E61919]/65 bg-[#080405] shadow-[0_24px_80px_rgba(0,0,0,0.95)]"
            >
              <div className="flex items-center justify-between border-b cinema-rule bg-[#0B0506] px-4 py-3 sm:px-5">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#FF4D4D]">
                    Booking Confirmation
                  </p>
                  <h4 className="text-sm font-semibold text-[#F4F1EE] sm:text-base">
                    Sign Booking Statement &amp; Terms
                  </h4>
                </div>
                <button
                  ref={closeBtnRef}
                  type="button"
                  onClick={closeModal}
                  aria-label="Close signature dialog"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-[2px] border border-white/15 bg-[#050506] text-[#A89E9E] hover:border-[#E61919] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4 p-4 sm:p-5">
                <div
                  role="tablist"
                  aria-label="Signature input method"
                  className="grid grid-cols-2 gap-1.5 rounded-[2px] border border-white/12 bg-[#050506] p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'draw'}
                    onClick={() => setMode('draw')}
                    className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-[2px] text-xs font-semibold uppercase tracking-wider transition-colors ${
                      mode === 'draw'
                        ? 'bg-[#C41414] text-white'
                        : 'text-[#A89E9E] hover:text-white'
                    }`}
                  >
                    <PenLine className="h-3.5 w-3.5" />
                    <span>Draw Signature</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'type'}
                    onClick={() => setMode('type')}
                    className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-[2px] text-xs font-semibold uppercase tracking-wider transition-colors ${
                      mode === 'type'
                        ? 'bg-[#C41414] text-white'
                        : 'text-[#A89E9E] hover:text-white'
                    }`}
                  >
                    <Keyboard className="h-3.5 w-3.5" />
                    <span>Type Name</span>
                  </button>
                </div>

                {mode === 'draw' ? (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-xs text-[#A89E9E]">
                      <span>Sign by hand using finger, stylus, or mouse</span>
                      {hasDrawnInk && (
                        <button
                          type="button"
                          onClick={handleClearDraw}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#FF4D4D] hover:text-white"
                        >
                          <Eraser className="h-3 w-3" />
                          <span>Clear Ink</span>
                        </button>
                      )}
                    </div>
                    <div className="relative overflow-hidden rounded-[2px] border border-white/25 bg-[#F4F1EE]">
                      {!hasDrawnInk && (
                        <span className="pointer-events-none absolute inset-0 flex items-center justify-center px-4 text-center text-xs font-medium text-[#7A7A85]">
                          Draw your signature across this area
                        </span>
                      )}
                      <canvas
                        ref={canvasRef}
                        width={640}
                        height={180}
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={stopStroke}
                        onPointerCancel={stopStroke}
                        aria-label="Draw your agreement signature"
                        style={{ aspectRatio: '32 / 9' }}
                        className="block w-full cursor-crosshair touch-none"
                      />
                      <div className="pointer-events-none mx-6 mb-3 border-t border-black/20" />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <label
                        htmlFor="typed-sig-input"
                        className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#A89E9E]"
                      >
                        Full Name for Signature (Max 48 Chars)
                      </label>
                      <input
                        ref={typedInputRef}
                        id="typed-sig-input"
                        type="text"
                        maxLength={48}
                        value={typedName}
                        onChange={(e) => {
                          const next = e.target.value;
                          userEditedTypedRef.current = next.trim().length > 0;
                          setTypedName(next);
                        }}
                        placeholder="e.g. Jordan Taylor"
                        className="min-h-[44px] w-full rounded-[2px] border border-white/20 bg-[#050506] px-3 text-sm text-[#F4F1EE] placeholder:text-[#6B6262] focus:border-[#E61919] focus:outline-none"
                      />
                    </div>
                    <div className="flex h-[112px] flex-col items-center justify-center rounded-[2px] border border-white/25 bg-[#F4F1EE] px-4">
                      <span className="font-display max-w-full truncate text-3xl font-medium italic text-[#141418] sm:text-4xl">
                        {typedName.trim() || 'Your Signature Preview'}
                      </span>
                      <div className="mt-2 w-4/5 border-t border-black/20" />
                    </div>
                  </div>
                )}

                <p className="text-[11px] leading-snug text-[#A89E9E]">
                  By applying your signature, you confirm session scope, target deadline, and studio non-refundable terms on the generated PDF statement.
                </p>

                <div className="flex items-center justify-end gap-2.5 border-t cinema-rule pt-3">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="inline-flex min-h-[42px] items-center justify-center rounded-[2px] border border-white/20 px-4 text-xs font-semibold uppercase tracking-wider text-[#A89E9E] hover:border-white/45 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!canApply}
                    onClick={handleApplySignature}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[2px] border border-emerald-500/50 bg-emerald-600 px-5 text-xs font-semibold uppercase tracking-wider text-white transition-colors hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Apply Signature</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
