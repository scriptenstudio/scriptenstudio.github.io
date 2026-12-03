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
          <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#A89E9E]">
            02 &nbsp;·&nbsp; STUDIO VOICE &amp; DELIVERY
          </p>
          <h2 className="sr-only">Vellex — Studio Voice Specs &amp; Production Rules</h2>
        </div>

        <div className="lg:col-span-8">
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
            Vellex records deep Neutral / Transatlantic English voiceovers from an acoustically
            treated vocal booth. Files are cleaned, de-breathed, and leveled in Adobe Audition so
            the voice matches the samples above — isolated vocals with zero music, SFX, or heavy
            mastering baked in. Optional background music mixing and video sync are available on
            request.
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
                '24–48h standard delivery (12–24h rush option) · 2 tone or pacing pickups included within 7 days',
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
