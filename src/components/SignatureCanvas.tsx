import { useEffect, useRef, useState } from 'react';
import { Check, Eraser, PenLine } from 'lucide-react';

interface SignatureCanvasProps {
  signerName: string;
  valueDataUrl: string | null;
  onChange: (dataUrl: string | null) => void;
}

/**
 * Interactive single-ink signature pad outputting crisp transparent dark-ink PNG data URL
 * for direct embedding on both Visual Invoice Sheet and signed PDF Agreement.
 */
export function SignatureCanvas({
  signerName,
  valueDataUrl,
  onChange,
}: SignatureCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const hasStrokeRef = useRef(Boolean(valueDataUrl));
  const [hasInk, setHasInk] = useState(Boolean(valueDataUrl));

  useEffect(() => {
    setHasInk(Boolean(valueDataUrl));
    hasStrokeRef.current = Boolean(valueDataUrl);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    if (!valueDataUrl) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = valueDataUrl;
  }, [valueDataUrl]);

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

    // Draw dark ink (#141418) so exported PNG renders razor-sharp on the light invoice paper
    ctx.strokeStyle = '#141418';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;

    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    hasStrokeRef.current = true;
    if (!hasInk) setHasInk(true);
  };

  const commitStroke = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (hasStrokeRef.current && canvasRef.current) {
      onChange(canvasRef.current.toDataURL('image/png'));
    }
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    hasStrokeRef.current = false;
    setHasInk(false);
    onChange(null);
  };

  const handleAdoptInitials = () => {
    const clean = signerName.trim();
    if (!clean || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#141418';
    ctx.font = 'italic 600 34px Georgia, "Times New Roman", serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(clean.slice(0, 28), 24, canvas.height / 2);
    hasStrokeRef.current = true;
    setHasInk(true);
    onChange(canvas.toDataURL('image/png'));
  };

  return (
    <div className="rounded-[2px] border border-white/18 bg-[#050506] p-3">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#A89E9E]">
          <PenLine className="h-3 w-3 text-[#FF4D4D]" />
          Client Agreement Signature <span className="text-[#FF4D4D]">*</span>
        </span>

        <div className="flex items-center gap-2">
          {!hasInk && signerName.trim().length > 1 && (
            <button
              type="button"
              onClick={handleAdoptInitials}
              className="rounded-[2px] border border-white/15 px-2 py-0.5 text-[10px] font-medium text-[#A89E9E] hover:border-[#E61919] hover:text-white"
            >
              Auto-Sign Name
            </button>
          )}
          {hasInk && (
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1 rounded-[2px] border border-white/15 px-2 py-0.5 text-[10px] font-medium text-[#A89E9E] hover:border-[#FF4D4D] hover:text-white"
            >
              <Eraser className="h-2.5 w-2.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* High-contrast crisp signing strip matching light paper ink */}
      <div className="relative overflow-hidden rounded-[2px] border border-white/20 bg-[#F4F1EE]">
        {!hasInk && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] font-medium tracking-wide text-[#7A7A85]">
            Sign here with finger or mouse to accept invoice terms
          </span>
        )}
        <canvas
          ref={canvasRef}
          width={560}
          height={120}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={commitStroke}
          onPointerCancel={commitStroke}
          aria-label="Draw your agreement signature"
          className="block h-[66px] w-full cursor-crosshair touch-none sm:h-[74px]"
        />
        <div className="pointer-events-none mx-4 mb-2 border-t border-black/20" />
      </div>

      <div className="mt-1.5 flex items-center justify-between text-[10px] text-[#A89E9E]">
        <span>Appears directly on your signed PDF agreement alongside agency sign-off.</span>
        {hasInk && (
          <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
            <Check className="h-3 w-3" /> Signed
          </span>
        )}
      </div>
    </div>
  );
}
