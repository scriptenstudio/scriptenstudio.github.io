export function VoicePresence() {
  return (
    <section
      id="voice"
      aria-labelledby="voice-heading"
      className="border-b cinema-rule bg-[#050506] py-16 sm:py-28"
    >
      <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-10 px-4 sm:gap-12 sm:px-8 lg:grid-cols-12">
        <div
          className="lg:col-span-4 will-change-transform"
          style={{
            opacity: 'calc(0.45 + var(--voice-in, 1) * 0.55)',
            transform: 'translate3d(0, calc((1 - var(--voice-in, 1)) * 16px), 0)',
          }}
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#FF4D4D]">
            02 &nbsp;·&nbsp; VOCAL PROFILE &amp; SPECS &nbsp;·&nbsp; VELLEX
          </p>

          <figure className="group relative mt-6 max-w-[300px] overflow-hidden border border-[#2A1416] bg-[#0B0B0D] lg:max-w-none">
            <div className="relative aspect-square w-full overflow-hidden">
              <img
                src="/brand/vellex-highlights.jpg"
                alt="Vellex — Principal Voice Artist at Vellex · Scripten Studio"
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.03]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050506]/90 via-[#050506]/10 to-transparent"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/[0.06]"
              />
            </div>

            <figcaption className="border-t border-[#2A1416] bg-[#08080A] px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#F4F1EE]">
                  VELLEX
                </span>
                <span className="text-[10px] font-medium uppercase tracking-[0.16em] text-[#FF4D4D]">
                  PRINCIPAL VOICE
                </span>
              </div>
              <p className="mt-1 text-[11px] tracking-[0.04em] text-[#A89E9E]">
                Neutral English · 48kHz / 24-Bit Studio Master
              </p>
            </figcaption>
          </figure>
        </div>

        <div className="lg:col-span-8">
          <div
            className="will-change-transform"
            style={{
              transform: 'translate3d(0, calc((var(--voice-p, 0.5) - 0.5) * -18px), 0)',
            }}
          >
            <h2
              id="voice-heading"
              className="font-display font-medium tracking-tight text-[#F4F1EE]"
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
