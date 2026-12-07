export function VoicePresence() {
  return (
    <section
      id="voice"
      aria-labelledby="voice-heading"
      className="overflow-x-clip border-b cinema-rule bg-[#050506] py-16 sm:py-28"
    >
      <div className="mx-auto grid max-w-[1200px] grid-cols-1 items-center gap-10 px-4 sm:gap-14 sm:px-8 lg:grid-cols-12">
        {/* Authentic Vellex Crimson Studio Photograph with Scroll-Driven Aperture Parallax */}
        <div className="lg:col-span-5">
          <div className="relative mx-auto aspect-square w-full max-w-[440px] overflow-hidden border cinema-rule bg-[#0A0304]">
            <img
              src="/brand/vellex-highlights.jpg"
              alt="Vellex portrait under crimson studio lighting"
              width={768}
              height={768}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover object-top will-change-transform"
              style={{
                transform:
                  'scale(calc(1.11 - var(--voice-p, 0.5) * 0.11)) translate3d(0, calc((var(--voice-p, 0.5) - 0.5) * -14px), 0)',
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050506] via-transparent to-transparent opacity-60"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-[2px] origin-bottom bg-[#E61919] will-change-transform"
              style={{
                transform: 'scaleY(var(--voice-in, 1))',
              }}
            />
          </div>
        </div>

        <div className="lg:col-span-6 lg:col-start-7">
          <div
            className="will-change-transform"
            style={{
              transform: 'translate3d(0, calc((var(--voice-p, 0.5) - 0.5) * -18px), 0)',
            }}
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#FF4D4D]">
              02 &nbsp;·&nbsp; VOCAL PROFILE &amp; SPECS &nbsp;·&nbsp; VELLEX
            </p>

            <h2
              id="voice-heading"
              className="font-display mt-3 font-medium tracking-tight text-[#F4F1EE]"
              style={{ fontSize: 'clamp(1.9rem, 3.8vw, 3.25rem)', lineHeight: 1.05 }}
            >
              Clean Isolated Voice.
              <span className="mt-1 block font-normal italic text-[#A89E9E]">
                Ready to Drop Straight Onto Your Edit.
              </span>
            </h2>
          </div>

          <div
            aria-hidden="true"
            className="mt-5 h-[1px] w-full origin-left bg-[#E61919] will-change-transform"
            style={{
              transform: 'scaleX(calc(0.18 + var(--voice-p, 0.5) * 0.82))',
            }}
          />

          <p className="mt-6 text-sm leading-relaxed text-[#A89E9E] sm:text-base">
            The video reels above showcase Vellex inside finished festival, commercial, and film
            productions. Every studio session delivers the pure isolated Neutral / Transatlantic
            English vocal track only — cleaned, de-breathed, and mastered in Adobe Audition with
            zero music beds or SFX baked in (optional timed sync to your video cut available).
          </p>

          <dl className="mt-8 border-t cinema-rule">
            {[
              [
                'Accent & Vocal Profile',
                'Neutral / Transatlantic International English · Deep natural baritone',
              ],
              [
                'Core Studio Delivery',
                'Treated vocal booth · Adobe Audition cleanup & leveling · 48kHz / 24-bit WAV + 320kbps MP3 (Raw booth WAV optional)',
              ],
              [
                'Turnaround & Pickups',
                '48h standard delivery (≤1,000 words) · 24h priority option · scaled long-form SLA · 2 pickups included',
              ],
              [
                'Rights & AI Clause',
                'Commercial & Paid Broadcast licensing available · Strictly excluded from AI voice cloning or model training',
              ],
            ].map(([term, value], idx) => (
              <div
                key={term}
                className="flex flex-col justify-between gap-2 border-b cinema-rule py-4 will-change-transform sm:flex-row sm:items-baseline sm:py-5"
                style={{
                  transform: `translate3d(calc((var(--voice-p, 0.5) - 0.5) * ${
                    idx % 2 === 0 ? -12 : 12
                  }px), 0, 0)`,
                }}
              >
                <dt className="shrink-0 text-xs font-medium uppercase tracking-[0.15em] text-[#F4F1EE]">
                  {term}
                </dt>
                <dd className="text-sm text-[#A89E9E] sm:text-right">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
